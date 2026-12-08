# Ponte Automática Sem Entra ID — Backlog Comercial (Aba `Orion`)

Esta ponte sincroniza automaticamente a planilha comercial do SharePoint/OneDrive com o workflow **`Siplan HUB - Sincronizar Backlog Comercial Orion`** (`QtuZkOWDLN9zUrcc`, `v1.7`, publicado e ativo) no n8n **sem exigir registro de App no Microsoft Entra ID (Azure AD)**, **sem licença Power Automate Premium** e preservando integralmente o princípio **Zero-Storage Financeiro (ADR-0002)**.

---

## Solução Oficial: OneDrive Desktop + Windows Task Scheduler

### Pré-requisitos e Permissões
1. **SharePoint / OneDrive:** conta logada no OneDrive Desktop com permissão **Leitura (`Visitantes Intranet`)** na pasta do SharePoint onde a planilha comercial está salva.
2. **Sincronização local:** pasta sincronizada no Explorer via OneDrive (ex.: `C:\Users\<usuario>\OneDrive - Siplan\Comercial - 2026\Backlog com valores de implantação Orion 2026.xlsx`).
3. **Acesso de rede ao n8n:** a máquina precisa alcançar `http://n8n.siplan.com.br:5678/webhook/sync-commercial-backlog` (rede interna / VPN).
4. **Credencial Header Auth no n8n:** header **`x-webhook-secret`** vinculado à credencial dedicada no nó `Webhook - Receber Planilha Orion`.

### Instalação em 1 comando (PowerShell)
```powershell
cd C:\Users\marcu\Desktop\Projects\siplan-hub\scripts\commercial-backlog-bridge
powershell -ExecutionPolicy Bypass -File .\install-scheduled-task.ps1 -TestNow
```
O instalador irá:
1. Solicitar o caminho local do `.xlsx` sincronizado pelo OneDrive;
2. Solicitar o segredo do webhook com `Read-Host -AsSecureString` e salvá-lo criptografado via **Windows DPAPI** em `%LOCALAPPDATA%\SiplanHub\backlog-bridge.secret.dpapi`;
3. Criar a tarefa agendada **`SiplanHub-Sync-Commercial-Backlog`** (seg–sex, 07:30 às 19:30, a cada 15 minutos);
4. Executar um teste imediato (`-TestNow`) validando o retorno `HTTP 200` (`zeroStorage: true`).

### Garantias de Segurança e Operação
- **Nunca trava o Excel:** a cópia para `%TEMP%` usa `FileShare.ReadWrite`.
- **Nomes com acento suportados:** o nome enviado no multipart é normalizado para ASCII limpo (`Backlog_com_valores_de_implantacao_Orion_2026.xlsx`), evitando codificação RFC 2047 do `.NET Framework`.
- **Idempotência por SHA-256:** se a planilha não mudou desde o último envio, o script sai imediatamente sem chamar o n8n.
- **Zero-Storage nos logs:** o log `%LOCALAPPDATA%\SiplanHub\sync-orion-backlog.log` rotaciona em 2 MB e mascara qualquer cifra `R$` acidental.
