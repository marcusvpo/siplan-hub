<#
.SYNOPSIS
    Ponte Automática Zero-Storage: envia a planilha comercial (.xlsx, aba Orion)
    sincronizada localmente via OneDrive/SharePoint para o webhook do n8n.

.DESCRIPTION
    - Não requer registro de aplicativo no Microsoft Entra ID (Azure AD).
    - Copia o .xlsx para %TEMP% em modo leitura compartilhada (não trava o Excel).
    - Só dispara o webhook se o hash SHA-256 do arquivo mudou desde o último envio (ou com -Force).
    - Descriptografa o segredo do webhook via Windows DPAPI (nunca em texto plano).
    - Registra log rotativo sanitizado (Zero-Storage: nunca grava cifras R$ nem segredos).
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$ExcelPath,

    [Parameter(Mandatory = $true)]
    [string]$WebhookUrl,

    [string]$SecretHeaderName = "x-webhook-secret",

    [string]$SecretDpapiPath = (Join-Path $env:LOCALAPPDATA "SiplanHub\backlog-bridge.secret.dpapi"),

    [string]$StateDir = (Join-Path $env:LOCALAPPDATA "SiplanHub"),

    [switch]$Force
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $StateDir)) {
    New-Item -ItemType Directory -Path $StateDir -Force | Out-Null
}

$LogPath = Join-Path $StateDir "sync-orion-backlog.log"
$HashFilePath = Join-Path $StateDir ".last-sync.sha256"
$MaxLogBytes = 2MB

function Write-BridgeLog {
    param(
        [string]$Level,
        [string]$Message
    )
    # Sanitização Zero-Storage: remove qualquer cifra R$ acidental
    $safeMsg = [regex]::Replace($Message, 'R\$\s*[\d.,]+', '[VALOR_OMITIDO]', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)
    $line = "{0} [{1}] {2}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Level, $safeMsg
    if ((Test-Path -LiteralPath $LogPath) -and ((Get-Item -LiteralPath $LogPath).Length -gt $MaxLogBytes)) {
        Move-Item -LiteralPath $LogPath -Destination "$LogPath.old" -Force
    }
    Add-Content -LiteralPath $LogPath -Value $line -Encoding UTF8
    if ($Level -eq "ERROR") {
        Write-Error $safeMsg
    } else {
        Write-Verbose $line
    }
}

function Get-WebhookSecretPlainText {
    if ($env:SIPLAN_BACKLOG_WEBHOOK_SECRET) {
        return $env:SIPLAN_BACKLOG_WEBHOOK_SECRET.Trim()
    }
    if (-not (Test-Path -LiteralPath $SecretDpapiPath)) {
        throw "Arquivo de segredo DPAPI não encontrado em '$SecretDpapiPath'. Execute install-scheduled-task.ps1 ou defina SIPLAN_BACKLOG_WEBHOOK_SECRET."
    }
    $encrypted = (Get-Content -LiteralPath $SecretDpapiPath -Raw).Trim()
    $secure = ConvertTo-SecureString -String $encrypted
    $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
        return [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    } finally {
        [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    }
}

function Copy-FileSharedRead {
    param(
        [string]$Source,
        [string]$Destination
    )
    $inStream = [System.IO.File]::Open(
        $Source,
        [System.IO.FileMode]::Open,
        [System.IO.FileAccess]::Read,
        [System.IO.FileShare]::ReadWrite
    )
    try {
        $outStream = [System.IO.File]::Create($Destination)
        try {
            $inStream.CopyTo($outStream)
        } finally {
            $outStream.Dispose()
        }
    } finally {
        $inStream.Dispose()
    }
}

$tempCopy = Join-Path $env:TEMP ("siplan-orion-sync-{0}.xlsx" -f ([guid]::NewGuid().ToString("N")))

try {
    if (-not (Test-Path -LiteralPath $ExcelPath)) {
        Write-BridgeLog -Level "WARN" -Message "Planilha não encontrada em '$ExcelPath'. Verifique se o OneDrive está sincronizado."
        exit 0
    }

    if (-not $ExcelPath.ToLowerInvariant().EndsWith(".xlsx")) {
        throw "O arquivo configurado precisa ter extensão .xlsx."
    }

    # Copia em modo leitura compartilhada para nunca travar o Excel aberto
    Copy-FileSharedRead -Source $ExcelPath -Destination $tempCopy

    $fileInfo = Get-Item -LiteralPath $tempCopy
    if ($fileInfo.Length -eq 0) {
        Write-BridgeLog -Level "WARN" -Message "Arquivo temporário está vazio (0 bytes). Sincronização ignorada."
        exit 0
    }
    if ($fileInfo.Length -gt 10MB) {
        throw "Planilha excede o limite de 10 MB."
    }

    $currentHash = (Get-FileHash -LiteralPath $tempCopy -Algorithm SHA256).Hash.ToLowerInvariant()
    $lastHash = if (Test-Path -LiteralPath $HashFilePath) { (Get-Content -LiteralPath $HashFilePath -Raw).Trim().ToLowerInvariant() } else { "" }

    if (-not $Force -and $currentHash -eq $lastHash) {
        Write-BridgeLog -Level "INFO" -Message "Sem alterações detectadas (SHA-256 $($currentHash.Substring(0, 12))...). Envio ignorado."
        exit 0
    }

    $secret = Get-WebhookSecretPlainText
    if ([string]::IsNullOrWhiteSpace($secret)) {
        throw "Segredo do webhook está vazio."
    }

    Add-Type -AssemblyName System.Net.Http

    $client = New-Object System.Net.Http.HttpClient
    $client.Timeout = [TimeSpan]::FromSeconds(60)
    $client.DefaultRequestHeaders.Add($SecretHeaderName, $secret)

    $multipart = New-Object System.Net.Http.MultipartFormDataContent
    $fileBytes = [System.IO.File]::ReadAllBytes($tempCopy)
    $byteContent = New-Object System.Net.Http.ByteArrayContent -ArgumentList (,$fileBytes)
    $byteContent.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

    $rawFileName = [System.IO.Path]::GetFileName($ExcelPath)
    # Normaliza para ASCII limpo: evita que o .NET Framework 4.8 codifique acentos em RFC 2047 (=?utf-8?B?...?=)
    $normalized = $rawFileName.Normalize([System.Text.NormalizationForm]::FormD)
    $sb = New-Object System.Text.StringBuilder
    foreach ($ch in $normalized.ToCharArray()) {
        if ([System.Globalization.CharUnicodeInfo]::GetUnicodeCategory($ch) -ne [System.Globalization.UnicodeCategory]::NonSpacingMark) {
            [void]$sb.Append($ch)
        }
    }
    $uploadFileName = [regex]::Replace($sb.ToString(), '[^A-Za-z0-9._-]', '_')
    if (-not $uploadFileName.ToLowerInvariant().EndsWith(".xlsx")) {
        $uploadFileName = "backlog_orion.xlsx"
    }
    $multipart.Add($byteContent, "file", $uploadFileName)
    $multipart.Add((New-Object System.Net.Http.StringContent("windows_sync")), "source")

    try {
        $response = $client.PostAsync($WebhookUrl, $multipart).GetAwaiter().GetResult()
        $respBody = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()

        if (-not $response.IsSuccessStatusCode) {
            throw "Webhook retornou HTTP $([int]$response.StatusCode): $($respBody.Substring(0, [Math]::Min(220, $respBody.Length)))"
        }

        Set-Content -LiteralPath $HashFilePath -Value $currentHash -Encoding ASCII -NoNewline
        Write-BridgeLog -Level "INFO" -Message "Sincronização concluída com sucesso (SHA-256 $($currentHash.Substring(0, 12))...). Resposta: $($respBody.Substring(0, [Math]::Min(220, $respBody.Length)))"
    } finally {
        $multipart.Dispose()
        $client.Dispose()
    }
} catch {
    Write-BridgeLog -Level "ERROR" -Message "Falha na ponte automática: $($_.Exception.Message)"
    exit 1
} finally {
    if (Test-Path -LiteralPath $tempCopy) {
        Remove-Item -LiteralPath $tempCopy -Force -ErrorAction SilentlyContinue
    }
}
