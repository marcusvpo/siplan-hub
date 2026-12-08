# Automação n8n: Siplan HUB - Sincronizar Backlog Comercial Orion (Zero-Storage)

## Status em Produção
- **Workflow ID no n8n:** `QtuZkOWDLN9zUrcc`
- **Nome no n8n:** `Siplan HUB - Sincronizar Backlog Comercial Orion`
- **Status:** **Publicado e Ativo** (`active: true`, `activeVersionId: bfc8b901-1d02-4f71-a15b-fee641f5b543` — `v1.7`)
- **Acesso MCP:** habilitado (`availableInMCP: true`)
- **Tags:** `siplan-hub`, `comercial`, `priorizacao`
- **Production URL (DNS Siplan / Edge Functions):** `http://n8n.siplan.com.br:5678/webhook/sync-commercial-backlog`
- **Production URL (IP interno da instância):** `http://10.0.21.109:5678/webhook/sync-commercial-backlog`
- **Método & Auth:** `POST` (`multipart/form-data`, campo binário `file`) com Header Auth **`x-webhook-secret`** (credencial `Siplan HUB - Webhook Secret`, id `naW974krRk6xMKu8`)

---

## Visão Geral
O workflow [`n8n-workflow-sync-commercial-backlog.json`](./n8n-workflow-sync-commercial-backlog.json) (espelho exato da versão publicada no n8n) ingere a planilha Excel comercial (`.xlsx`), lê **estritamente a aba `Orion`** (ignorando `IA`, `Outros Sistemas` e demais abas), correlaciona os registros com o Siplan HUB, calcula os **5 Faróis Humanos** e **descarta 100% dos valores em R$ em memória volátil** antes de persistir no Supabase (ADR-0002).

## Arquitetura do Fluxo (11 nós + 2 Node Groups)
1. **`Webhook - Receber Planilha Orion`** (`n8n-nodes-base.webhook` v2.2): recebe `POST /webhook/sync-commercial-backlog` (`binaryPropertyName: "file"`) protegido por Header Auth `x-webhook-secret` (`naW974krRk6xMKu8`).
2. **Grupo `Validacao de Entrada`**:
   - **`Validate Upload Input`** (`n8n-nodes-base.set` v3.5, `options.stripBinary = false` para preservar o binário `.xlsx`): identifica a chave binária, valida extensão `.xlsx` e tamanho `<= 10 MB`, extrai `sync_source` e `triggered_by`.
   - **`Check Valid Spreadsheet`** (`n8n-nodes-base.if` v2.4): se inválido, encerra em **`Respond 400 Validation Error`** (`HTTP 400`).
3. **`Hash Spreadsheet SHA-256`** (`n8n-nodes-base.crypto` v2): calcula o hash `SHA-256` do arquivo `.xlsx` para auditoria em `commercial_backlog_sync_runs`.
4. **`Fetch HUB Sync Context`** (`n8n-nodes-base.httpRequest` v4.5): chama a RPC `get_commercial_backlog_sync_context` com a credencial **`Supabase Siplan HUB`** (`xHsaYah1jaanhiNt`), `retryOnFail: true` (3x / 5s) e `onError: continueErrorOutput` → `Respond 5xx Sanitized Error`.
5. **Grupo `Motor Zero-Storage (Aba Orion)`**:
   - **`Combine File and HUB Context`** (`n8n-nodes-base.merge` v3.2, `combineByPosition`, input 0 = binário+hash, input 1 = contexto HUB).
   - **`Parse Orion and Compute Farois`** (`n8n-nodes-base.code` v2, `onError: continueErrorOutput`): JS puro zero-deps externas usando `zlib` nativo do Node.js para ler o ZIP do `.xlsx`, detectar linhas amarelas via `xl/styles.xml` (`awaiting_billing`), explodir combos multi-sistema, correlacionar em 3 níveis, calcular os **5 Faróis Humanos**, provocações e conflitos de agenda/férias/feriados, e executar a assertiva Zero-Storage Financeiro antes do retorno.
6. **`Persist Backlog to Supabase`** (`n8n-nodes-base.httpRequest` v4.5): chama a RPC `apply_commercial_backlog_sync` com **`Supabase Siplan HUB`** (`xHsaYah1jaanhiNt`), `retryOnFail: true` (3x / 5s) e `onError: continueErrorOutput` → `Respond 5xx Sanitized Error`.
7. **`Respond 200 Success`** / **`Respond 5xx Sanitized Error`**: respostas JSON estruturadas (qualquer `R$` acidental em erros é mascarado por regex antes da saída).

## Garantia Zero-Storage no n8n
- `settings.saveDataSuccessExecution = "none"`: o binário `.xlsx` e os dados em memória **nunca** ficam gravados no histórico de execuções bem-sucedidas do n8n.
- `settings.saveDataErrorExecution = "all"` + sanitização em `Respond 5xx Sanitized Error`.

## Validação & Testes
- **Validação SDK (`validate_workflow`):** aprovado (`valid: true`).
- **Teste ao vivo no n8n (`test_workflow`, `executionId: 4912`):** validou o fluxo de rejeição `HTTP 400` (`Webhook` → `Validate Upload Input` → `Check Valid Spreadsheet` → `Respond 400 Validation Error`).
- **Teste automatizado do `jsCode` real publicado (`src/test/commercial-backlog-engine.test.ts`):** executa o `jsCode` extraído diretamente deste JSON contra um `.xlsx` sintético real (abas `IA`, `Orion` e `Outros Sistemas`, amarelo em `styles.xml`, combo multi-sistema, `"não priorizar"` e assertiva Zero-Storage Financeiro).

## Roteamento opcional do upload manual do HUB pelo n8n
Enquanto as chaves abaixo não forem inseridas em `public.internal_integration_secrets` no Supabase, o botão **Sincronizar Planilha (.xlsx)** em `/commercial/priorizacao` continua operando no modo `edge_direct` (Zero-Storage dentro da Edge Function `sync-commercial-backlog`). Para roteá-lo também pelo workflow `QtuZkOWDLN9zUrcc` no n8n, cadastre em `public.internal_integration_secrets`:
- `commercial_backlog_n8n_url` = `http://n8n.siplan.com.br:5678/webhook/sync-commercial-backlog`
- `commercial_backlog_n8n_header` = `x-webhook-secret`
- `commercial_backlog_n8n_secret` = valor do segredo da credencial `Siplan HUB - Webhook Secret`
