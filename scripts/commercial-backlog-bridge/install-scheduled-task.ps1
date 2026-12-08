<#
.SYNOPSIS
    Instala e configura a Tarefa Agendada do Windows para a Ponte Automática do Backlog Comercial.

.DESCRIPTION
    - Salva o segredo do webhook do n8n criptografado com DPAPI (%LOCALAPPDATA%\SiplanHub\backlog-bridge.secret.dpapi).
    - Cria/atualiza a tarefa 'SiplanHub-Sync-Commercial-Backlog' no Agendador de Tarefas do Windows
      rodando a cada 15 minutos, de segunda a sexta, das 07:30 às 19:30.
    - Opcionalmente executa um teste imediato (-TestNow).
#>
[CmdletBinding()]
param(
    [string]$ExcelPath,
    [string]$WebhookUrl = "http://n8n.siplan.com.br:5678/webhook/sync-commercial-backlog",
    [string]$SecretHeaderName = "x-webhook-secret",
    [switch]$TestNow
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$SyncScriptPath = Join-Path $ScriptDir "sync-orion-backlog.ps1"
if (-not (Test-Path -LiteralPath $SyncScriptPath)) {
    throw "Script sync-orion-backlog.ps1 não encontrado em '$SyncScriptPath'."
}

if ([string]::IsNullOrWhiteSpace($ExcelPath)) {
    $ExcelPath = Read-Host "Informe o caminho completo da planilha .xlsx sincronizada pelo OneDrive (ex: C:\Users\seu.usuario\Siplan\Intranet - Documentos\Backlog_Orion.xlsx)"
}
$ExcelPath = $ExcelPath.Trim().Trim('"')

if (-not (Test-Path -LiteralPath $ExcelPath)) {
    Write-Warning "Arquivo não encontrado agora em '$ExcelPath'. A tarefa será criada mesmo assim, mas valide o caminho antes de testar."
}

$StateDir = Join-Path $env:LOCALAPPDATA "SiplanHub"
if (-not (Test-Path -LiteralPath $StateDir)) {
    New-Item -ItemType Directory -Path $StateDir -Force | Out-Null
}
$SecretDpapiPath = Join-Path $StateDir "backlog-bridge.secret.dpapi"

Write-Host ""
Write-Host "Informe o segredo da credencial 'Siplan HUB - Webhook Secret' do n8n (será salvo criptografado via Windows DPAPI):" -ForegroundColor Cyan
$secureSecret = Read-Host -AsSecureString "Webhook Secret"
$encryptedString = ConvertFrom-SecureString -SecureString $secureSecret
Set-Content -LiteralPath $SecretDpapiPath -Value $encryptedString -Encoding ASCII -NoNewline

$TaskName = "SiplanHub-Sync-Commercial-Backlog"
$Arguments = @(
    "-NoProfile",
    "-NonInteractive",
    "-WindowStyle", "Hidden",
    "-ExecutionPolicy", "Bypass",
    "-File", "`"$SyncScriptPath`"",
    "-ExcelPath", "`"$ExcelPath`"",
    "-WebhookUrl", "`"$WebhookUrl`"",
    "-SecretHeaderName", "`"$SecretHeaderName`"",
    "-SecretDpapiPath", "`"$SecretDpapiPath`""
) -join " "

$Action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument $Arguments
$Trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At "07:30"
$Trigger.Repetition = (New-ScheduledTaskTrigger -Once -At "07:30" -RepetitionInterval (New-TimeSpan -Minutes 15) -RepetitionDuration (New-TimeSpan -Hours 12)).Repetition

$Settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -MultipleInstances IgnoreNew `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 3)

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $Action `
    -Trigger $Trigger `
    -Settings $Settings `
    -Description "Sincroniza automaticamente a aba Orion da planilha comercial com o Siplan HUB (Zero-Storage Financeiro)." `
    -Force | Out-Null

Write-Host ""
Write-Host "Tarefa agendada '$TaskName' instalada com sucesso!" -ForegroundColor Green
Write-Host "  - Frequência : a cada 15 min (Seg-Sex, 07:30 às 19:30)"
Write-Host "  - Planilha   : $ExcelPath"
Write-Host "  - Webhook    : $WebhookUrl"
Write-Host "  - Log        : $(Join-Path $StateDir 'sync-orion-backlog.log')"

if ($TestNow) {
    Write-Host ""
    Write-Host "Executando teste imediato (-Force)..." -ForegroundColor Yellow
    & $SyncScriptPath `
        -ExcelPath $ExcelPath `
        -WebhookUrl $WebhookUrl `
        -SecretHeaderName $SecretHeaderName `
        -SecretDpapiPath $SecretDpapiPath `
        -Force `
        -Verbose
}
