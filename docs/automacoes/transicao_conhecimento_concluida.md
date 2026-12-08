---
tipo: Manual
area: Siplan Hub
tags:
  - #manual
  - #automacao
  - #n8n
  - #transicao
  - #dtc
  - #email
  - #anexos
status_atual: #homologado_aguardando_ativacao_envio
---
# 🚀 Planejamento Técnico Milimétrico: Automação n8n — Disparo de Transição de Conhecimento (DTC)

> **Escopo deste documento:** Blueprint e registro de homologação do ramo de DTC no workflow **`Siplan HUB - Disparos de E-mail`** (`VAk1tzlGGFjETZuA`) na instância n8n (`http://n8n.siplan.com.br:5678`).
> **Status atual (2026-12-02):** Implementado e publicado na Faixa 9 do workflow `VAk1tzlGGFjETZuA` (`activeVersionId: 64972803-6f1f-467a-957c-d3c2f054488c`), com a trigger endurecida para `BEFORE INSERT OR UPDATE` na migration `20261202213000_operational_roles_insert_dispatch_and_cleanup.sql`. Homologado ponta a ponta sem disparo real (`#4821` e `#4822`). O nó final **`Email - Transição Concluída (DTC)`** permanece deliberadamente **`disabled: true`** até autorização explícita para ativação em produção.

---

## 📋 1. Visão Geral da Arquitetura (Fluxo Ponta a Ponta)

Quando o implantador finaliza o DTC em `/projects/:id/transition`:

1. O frontend gera e envia para o bucket privado `project-files`:
   - `transitions/<project_id>/DTC_<slug>.pdf` (PDF oficial via `@react-pdf/renderer`, sem censura)
   - `transitions/<project_id>/DTC_<slug>.html` (HTML interativo standalone com olho nas senhas e cópia rápida)
   - Todos os documentos físicos assinados e digitalizados anexados no topo do DTC (`transitions/<project_id>/attachments/<uuid>-<nome>`, ex.: RAT, Formalização de Migração / Catálogo de Conversão, Formalização de Treinamentos).
2. O `UPDATE` em `public.project_knowledge_transitions` para `status = 'completed'` dispara a trigger `BEFORE UPDATE` `trg_project_knowledge_transitions_dispatch` (`public.fn_handle_knowledge_transition_dispatch`).
3. A trigger garante **disparo único atômico** (verificando `OLD.email_dispatch_done`, `OLD.email_dispatched_at` e `public.automation_dispatches`), resolve os destinatários vivos pelo **Mapeamento Operacional** (`public.resolve_event_routing_recipients('dtc_completed', project_id, system_type)` + autor `NEW.submitted_by`), grava auditoria em `public.automation_dispatches` e dispara `POST http://n8n.siplan.com.br:5678/webhook/transicao-concluida`.
4. O ramo no n8n valida a trava única, baixa **dinamicamente todos os anexos** do Supabase Storage (`DTC.pdf`, `DTC.html` + `N` documentos assinados), agrega todos os binários em um único item preservando `fileName` e `mimeType`, renderiza o e-mail no **layout oficial Siplan HUB (`#0f172a` / `#ad0505`)** com os pontos principais + 3 botões diretos para o HUB e envia via SMTP (`ICu0FqM9qdJjuaC0`).

```mermaid
flowchart LR
    A["Trigger Supabase<br/>project_knowledge_transitions<br/>status = 'completed' (1ª vez)"] --> B["1. Webhook<br/>POST /webhook/transicao-concluida"]
    B --> C{"2. IF Trava Única<br/>status == completed<br/>old.email_dispatch_done != true"}
    C -- Não --> D["2b. NoOp (Ignorar duplicado)"]
    C -- Sim --> E["3. Code - Preparar Lista<br/>de Anexos (PDF + HTML + N Assinados)"]
    E --> F["4. HTTP Request (per-item)<br/>GET Storage /object/project-files/...<br/>Response: File · retryOnFail: 3x"]
    F --> G["5. Code (runOnceForAllItems)<br/>Mesclar N Binários (att_0..att_N)<br/>+ Montar HTML Corporativo + Trava Teste"]
    G --> H["6. Send Email (SMTP v2.1)<br/>To + CC + Reply-To<br/>+ Anexos Dinâmicos"]
```

---

## 📦 2. Contrato Exato do Payload Recebido no Webhook

Payload enviado por `public.fn_handle_knowledge_transition_dispatch()` no corpo JSON (`$json.body`):

```json
{
  "type": "UPDATE",
  "table": "project_knowledge_transitions",
  "schema": "public",
  "record": {
    "id": "uuid",
    "project_id": "uuid",
    "status": "completed",
    "pdf_storage_path": "transitions/<project_id>/DTC_Cartorio.pdf",
    "html_storage_path": "transitions/<project_id>/DTC_Cartorio.html",
    "signed_attachments": [
      {
        "id": "uuid",
        "name": "RAT_Assinado.pdf",
        "category": "rat",
        "storagePath": "transitions/<project_id>/attachments/<uuid>-RAT_Assinado.pdf",
        "mimeType": "application/pdf",
        "size": 412300,
        "uploadedAt": "2026-12-02T18:00:00.000Z",
        "uploadedBy": "Julio Araujo"
      }
    ],
    "document_data": { "...": "..." },
    "email_dispatch_done": true,
    "email_dispatched_at": "2026-12-02T18:05:00.000Z",
    "email_dispatched_by": "Julio Araujo",
    "submitted_by": "uuid"
  },
  "old_record": {
    "status": "draft",
    "email_dispatch_done": false,
    "email_dispatched_at": null
  },
  "project": {
    "id": "uuid",
    "client_name": "1º Tabelionato de Notas, Protesto e TD/PJ de Guarujá - SP",
    "system_type": "Orion REG",
    "specialty": "TDPJ",
    "ticket_number": "760753",
    "legacy_system": "WebTD"
  },
  "submitted_by_profile": {
    "id": "uuid",
    "full_name": "Julio Araujo",
    "email": "julio.araujo@siplan.com.br"
  },
  "to_emails": [
    "ana.queiroz@siplan.com.br",
    "bruno.fernandes@siplan.com.br",
    "erik.marques@siplan.com.br",
    "julio.araujo@siplan.com.br",
    "luiz.lucente@siplan.com.br",
    "marcus.vinicius@siplan.com.br",
    "romario.lima@siplan.com.br"
  ],
  "cc_emails": [
    "alex.silva@siplan.com.br",
    "bruno.rodrigues@siplan.com.br",
    "diego.ortiz@siplan.com.br",
    "leonardo.rigler@siplan.com.br",
    "luiz.werner@siplan.com.br",
    "marcos.ortiz@siplan.com.br"
  ],
  "recipients": ["..."],
  "attachments": [
    {
      "kind": "dtc_pdf",
      "category": "dtc",
      "name": "DTC_Cartorio.pdf",
      "label": "Documento de Transição (PDF Oficial)",
      "storagePath": "transitions/<project_id>/DTC_Cartorio.pdf",
      "mimeType": "application/pdf"
    },
    {
      "kind": "dtc_html",
      "category": "dtc",
      "name": "DTC_Cartorio.html",
      "label": "Documento de Transição (HTML Interativo)",
      "storagePath": "transitions/<project_id>/DTC_Cartorio.html",
      "mimeType": "text/html"
    },
    {
      "kind": "signed_document",
      "id": "uuid",
      "category": "rat",
      "name": "RAT_Assinado.pdf",
      "label": "RAT_Assinado.pdf",
      "storagePath": "transitions/<project_id>/attachments/<uuid>-RAT_Assinado.pdf",
      "mimeType": "application/pdf",
      "size": 412300
    }
  ],
  "summary": {
    "serventia": "1º Tabelionato de Notas, Protesto e TD/PJ de Guarujá - SP",
    "ticket_number": "760753",
    "system_type": "Orion REG",
    "submodule": "TDPJ",
    "installed_version": "03.07.01",
    "delivery_date": "2026-11-13",
    "post_start_date": "2026-11-16",
    "post_end_date": "2026-11-27",
    "implementer_name": "Julio Araujo",
    "submitted_by_name": "Julio Araujo",
    "submitted_by_email": "julio.araujo@siplan.com.br",
    "access_cards_count": 4,
    "movements_total": 142,
    "local_team_count": 5,
    "signed_attachments_count": 1,
    "signed_attachments_names": ["RAT_Assinado.pdf"],
    "hub_view_url": "https://hub.siplan.com.br/projects/<project_id>/transition?mode=view",
    "hub_pdf_url": "https://hub.siplan.com.br/projects/<project_id>/transition?mode=view&download=pdf",
    "hub_html_url": "https://hub.siplan.com.br/projects/<project_id>/transition?mode=view&download=html",
    "hub_project_url": "https://hub.siplan.com.br/projects/<project_id>"
  }
}
```

> **Fonte única de destinatários:** nunca faça lista fixa de e-mails no n8n. Todo `to_emails` e `cc_emails` já chega calculado dinamicamente do Mapeamento Operacional (`/admin/mapeamento` + `/admin/notifications` → regra `dtc_completed`), contemplando: Service Desk / Pós-Implantação do sistema, Líder Técnico, Backoffice (`implantacao_bko`), Implantador do projeto + Autor do DTC em **TO**, e Diretoria + Equipe de Produtos (`product_manager`, `produtos_dev` do sistema) + Apoio Técnico do projeto em **CC**, excluindo automaticamente contas desativadas (`is_active = false`).

---

## ⚙️ 3. Especificação Exata dos Nós no Workflow (`VAk1tzlGGFjETZuA`)

### Nó 1: `Webhook - Transição Concluída (DTC)`
- **Type:** `n8n-nodes-base.webhook` (`typeVersion: 2`)
- **Parameters:**
  - `httpMethod`: `"POST"`
  - `path`: `"transicao-concluida"`
  - `responseMode`: `"onReceived"`
  - `responseData`: `"firstEntryJson"`
  - `options`: `{}`

### Nó 2: `IF - Validar Conclusão e Trava Única (DTC)`
- **Type:** `n8n-nodes-base.if` (`typeVersion: 2.2`)
- **Combinator:** `"and"`
- **Conditions (todas explícitas com tipo correto para evitar erro `rightType`):**
  1. String: `={{ $json.body.record.status }}` **equals** `"completed"`
  2. String: `={{ $json.body.old_record.status ?? '' }}` **notEquals** `"completed"`
  3. Boolean: `={{ Boolean($json.body.old_record.email_dispatch_done) }}` **false**
  4. String: `={{ $json.body.old_record.email_dispatched_at ?? '' }}` **empty**
- **Branch False:** conectar em `NoOp - Ignorar DTC Duplicado` (`n8n-nodes-base.noOp`).
- **Branch True:** conectar no Nó 3.

### Nó 3: `Code - Expandir Lista de Anexos (DTC)`
- **Type:** `n8n-nodes-base.code` (`typeVersion: 2`, `mode: "runOnceForAllItems"`)
- **Objetivo:** transformar `body.attachments[]` em `N` itens (1 por arquivo) para que o Nó 4 (`HTTP Request`) baixe cada arquivo automaticamente via iteração padrão por item do n8n (sem precisar de `Loop Over Items`). Se não houver nenhum anexo (caso extremo), emite 1 item sentinela `{ _skipDownload: true }` para não encerrar o fluxo sem enviar o e-mail.
- **Código JavaScript:**
```javascript
const body = $input.first().json.body || {};
const attachments = Array.isArray(body.attachments) ? body.attachments : [];

if (attachments.length === 0) {
  return [{ json: { _skipDownload: true, storagePath: "", name: "", mimeType: "", kind: "none" } }];
}

return attachments
  .filter((a) => a && typeof a.storagePath === "string" && a.storagePath.trim() !== "")
  .map((att, index) => {
    const encodedPath = att.storagePath
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");
    return {
      json: {
        _skipDownload: false,
        index,
        kind: att.kind || "signed_document",
        category: att.category || "outro",
        name: att.name || `anexo_${index + 1}`,
        label: att.label || att.name || `Anexo ${index + 1}`,
        mimeType: att.mimeType || "application/octet-stream",
        size: Number(att.size || 0),
        storagePath: att.storagePath,
        downloadUrl: `https://okvufcwkophaadttmjwa.supabase.co/storage/v1/object/project-files/${encodedPath}`,
      },
    };
  });
```

### Nó 4: `HTTP - Baixar Anexos do Storage (DTC)`
- **Type:** `n8n-nodes-base.httpRequest` (`typeVersion: 4.2`)
- **Settings obrigatórios:**
  - `retryOnFail`: `true`
  - `maxTries`: `3`
  - `waitBetweenTries`: `3000`
  - `onError`: `"continueRegularOutput"` *(impede que a falha em 1 anexo secundário aborte o e-mail inteiro; o Nó 5 detecta e registra aviso caso algum anexo falhe)*
- **Credential:** usar a credencial HTTP Header Auth / Supabase Service Role já configurada na instância n8n (nunca hardcodar `service_role` em campo texto — consulte `list_credentials` / `n8n-credentials-and-security-official`).
- **Parameters:**
  - `method`: `"GET"`
  - `url`: `={{ $json._skipDownload ? 'https://okvufcwkophaadttmjwa.supabase.co/rest/v1/' : $json.downloadUrl }}`
  - `options.response.response.responseFormat`: `"file"`
  - `options.response.response.outputPropertyName`: `"downloaded_file"`

### Nó 5: `Code - Agregar Binários e Montar E-mail Corporativo (DTC)`
- **Type:** `n8n-nodes-base.code` (`typeVersion: 2`, `mode: "runOnceForAllItems"`)
- **Objetivo:**
  1. Consolidar todos os binários baixados em propriedades `att_0`, `att_1`, ..., `att_N` com `fileName` e `mimeType` exatos.
  2. Aplicar proteção de tamanho total SMTP (~22 MB — prioriza sempre `dtc_pdf` e `dtc_html` e inclui os documentos assinados até o limite seguro, listando os excedentes com aviso para download direto no HUB).
  3. Aplicar trava opcional **`TEST_OVERRIDE_EMAIL`** para testes seguros sem atingir nenhum colaborador.
  4. Renderizar o **HTML corporativo oficial Siplan HUB (`#0f172a` / `#ad0505`)** idêntico ao padrão de Análise de Aderência / Coleta de Infra / Preparação de Ambiente, com pontos principais, lista dos documentos assinados e **3 botões diretos para o HUB** (`Visualizar DTC Completo`, `Baixar PDF Oficial`, `Baixar HTML Interativo`).
- **Código JavaScript completo:**
```javascript
// =========================================================================
// MODO DE TESTE SEGURO:
// Durante homologação, preencha com seu e-mail (ex: "marcus.vinicius@siplan.com.br").
// Em produção, deixe como "" (string vazia) para usar to_emails e cc_emails reais.
// =========================================================================
const TEST_OVERRIDE_EMAIL = "";
const MAX_SMTP_BYTES = 22 * 1024 * 1024; // 22 MB (margem segura Gmail SMTP 25 MB)

const webhookBody = $("Webhook - Transição Concluída (DTC)").first().json.body || {};
const summary = webhookBody.summary || {};
const project = webhookBody.project || {};
const docData = (webhookBody.record && webhookBody.record.document_data) || {};
const downloadedItems = $input.all();

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const fmtDateBr = (iso) => {
  if (!iso || typeof iso !== "string") return "Não informada";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

const CATEGORY_LABELS = {
  dtc: "DTC Oficial",
  rat: "RAT Assinado",
  migracao_dados: "Migração / Catálogo de Conversão",
  treinamentos: "Formalização de Treinamentos",
  outro: "Outro Documento",
};

// 1. Mescla dinâmica de N binários com proteção de tamanho SMTP
const mergedBinary = {};
const attachedNames = [];
const skippedLargeNames = [];
let totalAttachedBytes = 0;
let binIndex = 0;

for (const item of downloadedItems) {
  const meta = item.json || {};
  if (meta._skipDownload) continue;
  const bin = item.binary && item.binary.downloaded_file;
  if (!bin || !bin.data) continue;

  const approxBytes = meta.size > 0 ? meta.size : Math.ceil((bin.data.length * 3) / 4);
  const isCoreDtc = meta.kind === "dtc_pdf" || meta.kind === "dtc_html";

  if (!isCoreDtc && totalAttachedBytes + approxBytes > MAX_SMTP_BYTES) {
    skippedLargeNames.push(meta.name || meta.label || "Documento");
    continue;
  }

  const key = `att_${binIndex++}`;
  mergedBinary[key] = {
    ...bin,
    fileName: meta.name || bin.fileName || `${key}.bin`,
    mimeType: meta.mimeType || bin.mimeType || "application/octet-stream",
  };
  totalAttachedBytes += approxBytes;
  attachedNames.push({
    name: meta.name || meta.label || "Arquivo",
    category: CATEGORY_LABELS[meta.category] || "Documento",
    kind: meta.kind,
  });
}

const attachmentBinaryKeys = Object.keys(mergedBinary).join(",");

// 2. Destinatários dinâmicos (com suporte a TEST_OVERRIDE_EMAIL)
const rawTo = Array.isArray(webhookBody.to_emails) ? webhookBody.to_emails : [];
const rawCc = Array.isArray(webhookBody.cc_emails) ? webhookBody.cc_emails : [];
const isTestMode = Boolean(TEST_OVERRIDE_EMAIL && TEST_OVERRIDE_EMAIL.trim() !== "");

const toEmail = isTestMode ? TEST_OVERRIDE_EMAIL.trim() : rawTo.join(", ");
const ccEmail = isTestMode ? "" : rawCc.join(", ");
const replyTo = summary.submitted_by_email || "";

// 3. Pontos principais do DTC para o corpo do e-mail
const serventia = summary.serventia || project.client_name || "Serventia";
const ticketNumber = summary.ticket_number || project.ticket_number || "";
const systemType = summary.system_type || project.system_type || "Sistema";
const submodule = summary.submodule || project.specialty || "";
const systemLabel = submodule ? `${systemType} (${submodule})` : systemType;
const implementerName = summary.implementer_name || "Não definido";
const submittedByName = summary.submitted_by_name || implementerName;
const deliveryBr = fmtDateBr(summary.delivery_date);
const postPeriod =
  summary.post_start_date && summary.post_end_date
    ? `${fmtDateBr(summary.post_start_date)} a ${fmtDateBr(summary.post_end_date)}`
    : "A definir (10 dias úteis)";
const installedVersion = summary.installed_version || "Não informada";

const localTeam = Array.isArray(docData.localTeam) ? docData.localTeam : [];
const keyUsers = localTeam
  .filter((m) => m && m.isKeyUser && m.name)
  .map((m) => m.name.trim())
  .join(", ") || "Não informado";

const metrics = Array.isArray(docData.movementsMetrics) ? docData.movementsMetrics : [];
const metricsRowsHtml = metrics
  .filter((m) => m && Number(m.value) > 0)
  .slice(0, 6)
  .map(
    (m) =>
      `<li style="margin-bottom:4px;"><strong style="color:#0f172a;">${Number(m.value)}</strong> — ${esc(m.label)}</li>`,
  )
  .join("");

const signedItems = attachedNames.filter((a) => a.kind === "signed_document");
const signedListHtml =
  signedItems.length > 0
    ? signedItems
        .map(
          (a) =>
            `<li style="margin-bottom:4px;"><strong style="color:#0f172a;">[${esc(a.category)}]</strong> ${esc(a.name)}</li>`,
        )
        .join("")
    : `<li style="color:#64748b;font-style:italic;">Nenhum documento físico adicional anexado.</li>`;

const testBannerHtml = isTestMode
  ? `<div style="background-color:#fef3c7;border:1px solid #f59e0b;border-radius:8px;padding:12px 16px;margin-bottom:20px;font-size:12px;color:#92400e;">
      <strong>MODO DE TESTE ATIVO</strong> — Destinatários reais suprimidos.<br/>
      <strong>TO real (${rawTo.length}):</strong> ${esc(rawTo.join(", "))}<br/>
      <strong>CC real (${rawCc.length}):</strong> ${esc(rawCc.join(", "))}
    </div>`
  : "";

const skippedNoticeHtml =
  skippedLargeNames.length > 0
    ? `<p style="font-size:12px;color:#b45309;background:#fffbeb;border:1px solid #fde68a;border-radius:6px;padding:10px 12px;margin-top:12px;">
        ⚠️ Alguns anexos excederam o limite de 22 MB do e-mail (${esc(skippedLargeNames.join(", "))}) e estão disponíveis para download direto no Siplan HUB.
      </p>`
    : "";

const hubViewUrl = summary.hub_view_url || `https://hub.siplan.com.br/projects/${project.id}/transition?mode=view`;
const hubPdfUrl = summary.hub_pdf_url || `https://hub.siplan.com.br/projects/${project.id}/transition?mode=view&download=pdf`;
const hubHtmlUrl = summary.hub_html_url || `https://hub.siplan.com.br/projects/${project.id}/transition?mode=view&download=html`;

const subjectPrefix = isTestMode ? "[TESTE] " : "";
const subject = `${subjectPrefix}📘 [SIPLAN HUB] Transição de Conhecimento (DTC) — ${systemLabel} — ${serventia}${ticketNumber ? ` (#${ticketNumber})` : ""}`;

const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Transição de Conhecimento — Siplan HUB</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:'Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,Helvetica,Arial,sans-serif;color:#1e293b;line-height:1.6;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:20px 16px;">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 10px 15px -3px rgba(15,23,42,0.05);border:1px solid #e2e8f0;max-width:650px;">
          <!-- Cabeçalho Padrão Siplan HUB -->
          <tr>
            <td style="background-color:#0f172a;padding:28px 36px;text-align:left;">
              <span style="color:#ad0505;font-size:11px;font-weight:bold;text-transform:uppercase;letter-spacing:2px;display:block;margin-bottom:4px;">TRANSIÇÃO DE CONHECIMENTO · IMPLANTAÇÃO</span>
              <h1 style="color:#ffffff;font-size:22px;margin:0;font-weight:800;letter-spacing:-0.5px;">SIPLAN <span style="color:#ad0505;">HUB</span></h1>
            </td>
          </tr>
          <tr>
            <td height="4" style="background-color:#ad0505;line-height:4px;font-size:4px;">&nbsp;</td>
          </tr>

          <!-- Corpo -->
          <tr>
            <td style="padding:36px;">
              ${testBannerHtml}

              <table border="0" cellspacing="0" cellpadding="0" style="margin-bottom:20px;">
                <tr>
                  <td>
                    <span style="background-color:#ecfdf5;color:#059669;border:1px solid #a7f3d0;padding:6px 14px;border-radius:50px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;display:inline-block;">
                      ✅ DOCUMENTO DE TRANSIÇÃO FINALIZADO
                    </span>
                  </td>
                </tr>
              </table>

              <h2 style="color:#0f172a;font-size:20px;margin:0 0 12px 0;font-weight:700;letter-spacing:-0.3px;">
                Passagem de Bastão — ${esc(serventia)}
              </h2>
              <p style="font-size:14px;color:#475569;margin:0 0 20px 0;">
                Olá equipe, o implantador <strong style="color:#0f172a;">${esc(submittedByName)}</strong> finalizou o <strong>Documento de Transição de Conhecimento (DTC)</strong> referente à implantação de <strong style="color:#ad0505;">${esc(systemLabel)}</strong>. O PDF oficial, o HTML interativo e os documentos assinados digitalizados seguem anexados neste e-mail e disponíveis no Siplan HUB.
              </p>

              <!-- Card de Resumo do Projeto -->
              <table width="100%" border="0" cellspacing="0" cellpadding="10" style="background-color:#f8fafc;border-radius:8px;margin:20px 0;border:1px solid #e2e8f0;border-left:4px solid #ad0505;font-size:13px;">
                <tr>
                  <td width="34%" style="font-weight:bold;color:#64748b;text-transform:uppercase;font-size:11px;">Serventia / Cliente:</td>
                  <td style="color:#0f172a;font-weight:700;">${esc(serventia)}</td>
                </tr>
                <tr>
                  <td style="font-weight:bold;color:#64748b;text-transform:uppercase;font-size:11px;">Nº Chamado:</td>
                  <td style="color:#1e293b;font-weight:600;">${ticketNumber ? `#${esc(ticketNumber)}` : "Não informado"}</td>
                </tr>
                <tr>
                  <td style="font-weight:bold;color:#64748b;text-transform:uppercase;font-size:11px;">Sistema / Versão:</td>
                  <td style="color:#ad0505;font-weight:bold;">${esc(systemLabel)} · v${esc(installedVersion)}</td>
                </tr>
                <tr>
                  <td style="font-weight:bold;color:#64748b;text-transform:uppercase;font-size:11px;">Implantador:</td>
                  <td style="color:#1e293b;font-weight:600;">${esc(implementerName)}</td>
                </tr>
                <tr>
                  <td style="font-weight:bold;color:#64748b;text-transform:uppercase;font-size:11px;">Entrega (Fim Fase 1):</td>
                  <td style="color:#1e293b;font-weight:600;">${esc(deliveryBr)}</td>
                </tr>
                <tr>
                  <td style="font-weight:bold;color:#64748b;text-transform:uppercase;font-size:11px;">Pós-Implantação (10d úteis):</td>
                  <td style="color:#0f172a;font-weight:700;">${esc(postPeriod)}</td>
                </tr>
                <tr>
                  <td style="font-weight:bold;color:#64748b;text-transform:uppercase;font-size:11px;">Key Users:</td>
                  <td style="color:#1e293b;font-weight:600;">${esc(keyUsers)}</td>
                </tr>
              </table>

              <!-- Pontos Principais -->
              <h3 style="color:#0f172a;font-size:14px;margin:24px 0 8px 0;font-weight:700;">📌 Resumo Operacional do DTC</h3>
              <ul style="margin:0 0 16px 0;padding-left:20px;color:#475569;font-size:13px;line-height:1.7;">
                <li><strong>Acessos &amp; Credenciais:</strong> ${Number(summary.access_cards_count || 0)} bloco(s) cadastrado(s).</li>
                <li><strong>Equipe Local Treinada:</strong> ${Number(summary.local_team_count || 0)} colaborador(es) mapeado(s).</li>
                ${metricsRowsHtml || `<li><strong>Movimentações Pós-Virada:</strong> ${Number(summary.movements_total || 0)} ato(s) registrado(s).</li>`}
              </ul>

              <!-- Documentos Assinados Anexados -->
              <h3 style="color:#0f172a;font-size:14px;margin:20px 0 8px 0;font-weight:700;">📎 Documentos Assinados Anexados (${signedItems.length})</h3>
              <ul style="margin:0 0 12px 0;padding-left:20px;color:#475569;font-size:13px;line-height:1.7;">
                ${signedListHtml}
              </ul>
              ${skippedNoticeHtml}

              <!-- Próximos Passos -->
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#fff5f5;border-radius:8px;border:1px dashed #feb2b2;margin-top:22px;padding:20px;text-align:left;">
                <tr>
                  <td>
                    <h3 style="color:#ad0505;font-size:13px;margin:0 0 10px 0;font-weight:bold;text-transform:uppercase;letter-spacing:0.5px;">
                      🎯 PRÓXIMOS PASSOS — PÓS-IMPLANTAÇÃO &amp; HELP DESK (0800):
                    </h3>
                    <ul style="margin:0;padding-left:18px;color:#475569;font-size:13px;line-height:1.7;">
                      <li style="margin-bottom:6px;"><strong>Pós-Implantação (${esc(postPeriod)}):</strong> acompanhamento próximo pelo grupo de WhatsApp durante as 2 semanas úteis.</li>
                      <li style="margin-bottom:0;"><strong>Após o período:</strong> atendimento segue oficialmente pelo <strong>Help Desk (0800)</strong> utilizando este DTC como referência técnica.</li>
                    </ul>
                  </td>
                </tr>
              </table>

              <!-- Botões de Ação Diretos no HUB -->
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top:28px;">
                <tr>
                  <td align="center" style="padding-bottom:10px;">
                    <a href="${esc(hubViewUrl)}" style="background-color:#ad0505;color:#ffffff;padding:13px 28px;text-decoration:none;border-radius:6px;font-weight:bold;font-size:13px;display:inline-block;text-transform:uppercase;letter-spacing:0.5px;">
                      Visualizar DTC Completo no HUB
                    </a>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-top:4px;">
                    <a href="${esc(hubPdfUrl)}" style="background-color:#0f172a;color:#ffffff;padding:9px 18px;text-decoration:none;border-radius:6px;font-weight:600;font-size:12px;display:inline-block;margin:4px;">
                      📄 Baixar PDF Oficial
                    </a>
                    <a href="${esc(hubHtmlUrl)}" style="background-color:#ffffff;color:#0f172a;border:1px solid #cbd5e1;padding:8px 18px;text-decoration:none;border-radius:6px;font-weight:600;font-size:12px;display:inline-block;margin:4px;">
                      🌐 Baixar HTML Interativo
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Rodapé -->
          <tr>
            <td style="background-color:#f8fafc;padding:22px 36px;text-align:center;font-size:11px;color:#94a3b8;border-top:1px solid #f1f5f9;">
              E-mail gerado automaticamente pelo Siplan HUB · Transição de Conhecimento (DTC).<br>
              Para dúvidas técnicas sobre esta implantação, responda para ${esc(replyTo || "o implantador responsável")}.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

return [
  {
    json: {
      toEmail,
      ccEmail,
      replyTo,
      subject,
      html,
      attachmentBinaryKeys,
      totalAttachments: Object.keys(mergedBinary).length,
      isTestMode,
    },
    binary: mergedBinary,
  },
];
```

### Nó 6: `Email - Transição Concluída (DTC)`
- **Type:** `n8n-nodes-base.emailSend` (`typeVersion: 2.1`)
- **Credential:** `SMTP account` (`ICu0FqM9qdJjuaC0`)
- **Settings:** `retryOnFail: true`, `maxTries: 3`, `waitBetweenTries: 5000`
- **Parameters:**
  - `fromEmail`: `"siplan.assistants@gmail.com"`
  - `toEmail`: `={{ $json.toEmail }}`
  - `subject`: `={{ $json.subject }}`
  - `emailFormat`: `"html"`
  - `html`: `={{ $json.html }}`
  - `options.ccEmail`: `={{ $json.ccEmail }}`
  - `options.replyTo`: `={{ $json.replyTo }}`
  - `options.fileAttachments`: `={{ $json.attachmentBinaryKeys }}` *(nota técnica: no `emailSend` v2.1, `options.fileAttachments` anexa arquivos regulares; `options.attachments` é exclusivo para imagens inline `cid:`)*
  - `options.appendAttribution`: `false`
  - **Estado atual:** `disabled: true` (trava de segurança ativa até liberação pelo gestor).

---

## ✅ 5. Registro de Homologação e Liberação em Produção (2026-12-02)

### Ajustes técnicos aplicados na implementação real (`VAk1tzlGGFjETZuA`)
1. **Compatibilidade com `binaryMode: "separate"` (`filesystem-v2`):** O Nó 5 (`Code - Agregar Binários e Montar E-mail (DTC)`) valida `bin.id || bin.data`, lê tamanhos via `bin.fileSize` / buffer e impõe teto de 22 MB antes de gerar `attachmentBinaryKeys`.
2. **Anexos regulares no `emailSend` v2.1:** Mapeados em `options.fileAttachments` (em vez de `options.attachments`).
3. **Destaques qualitativos sem vazamento de segredos:** O HTML renderiza **Pontos Positivos**, **Tópicos de Situação** (com parser seguro para JSON Lexical) e **Considerações Finais**, além dos 3 botões diretos em `https://hub.siplan.com.br` (`Visualizar DTC`, `Baixar PDF`, `Baixar HTML`), garantindo que nenhuma senha do projeto seja exposta no corpo do e-mail.
4. **Resiliência de download:** O Nó 4 (`HTTP - Baixar Anexos do Storage (DTC)`) usa a credencial Supabase `xHsaYah1jaanhiNt`, `retryOnFail` (3 tentativas) e `onError: continueRegularOutput`, reportando eventuais falhas em `failedAttachments` sem abortar o envio.

### Evidências dos Testes Seguros (0 e-mails enviados)
- **Teste A — Execução `#4821` (`status: success`):** Payload realista com 2 arquivos reais do bucket privado `project-files`. Ambos baixados com sucesso, agregados em `att_0` (`DTC_Sorocaba_Simulacao.png`, 28.8 kB) e `att_1` (`RAT_Assinado_Simulacao.png`, 58.8 kB), `failedAttachments: []`, 7 destinatários em `TO` + 5 em `CC`, HTML qualitativo + 3 botões `hub.siplan.com.br`, `hasSecretLeak: false`. Nó `Email - Transição Concluída (DTC)` com `executionTime: 0` e **nenhum envio SMTP**.
- **Teste B — Execução `#4822` (`status: success`, 28 ms):** Payload duplicado (`old_record.email_dispatch_done: true`) desviado imediatamente para `NoOp - Ignorar DTC Duplicado`.

### Como liberar em produção (1 clique)
1. Abrir o workflow **`Siplan HUB - Disparos de E-mail`** (`VAk1tzlGGFjETZuA`) no n8n.
2. Localizar a **Faixa 9 — Transição de Conhecimento (DTC)**.
3. Ativar o nó **`Email - Transição Concluída (DTC)`** (alterar de `disabled` para ativo) e clicar em **Publish**.

---

## 🧪 4. Protocolo de Implantação e Teste Seguro (Para a Próxima Conversa)

Ao executar este plano em uma conversa focada em n8n:

1. **Inspecionar antes de editar:**
   - Carregar o protocolo `using-n8n-skills-official` e as skills `n8n-workflow-lifecycle-official`, `n8n-node-configuration-official`, `n8n-binary-and-data-official`, `n8n-error-handling-official`.
   - Executar `n8n_get_workflow({ id: "VAk1tzlGGFjETZuA" })` para obter coordenadas livres no canvas e confirmar o ID exato da credencial HTTP/Supabase para o Nó 4.
   - Executar `n8n_get_node` para validar `typeVersion` e nomes de parâmetros de `emailSend`, `httpRequest`, `if` e `webhook`.
2. **Aplicar via `n8n_update_workflow_partial`:**
   - Adicionar os 6 nós + `NoOp`, posicionados em uma faixa dedicada no canvas com Sticky Note de documentação.
   - **Deixar `TEST_OVERRIDE_EMAIL` preenchido com o e-mail do responsável pelo teste** na primeira etapa.
   - Rodar `n8n_validate_workflow` e `n8n_get_workflow` para conferir todas as conexões.
3. **Homologar sem disparar para a equipe:**
   - Disparar um POST simulado para o webhook de teste (`/webhook-test/transicao-concluida` ou `n8n_trigger_webhook`) usando um payload de exemplo contendo `DTC.pdf`, `DTC.html` e 1+ anexo assinado real do Storage.
   - Conferir na caixa de entrada de teste:
     - Layout `#0f172a` / `#ad0505` idêntico aos demais disparos;
     - Banner de modo teste listando `TO real` e `CC real` esperados;
     - Presença de **todos os anexos** (PDF + HTML + RAT/Migração/Treinamentos) abrindo sem corrupção;
     - Funcionamento dos 3 botões (`Visualizar DTC Completo`, `Baixar PDF Oficial`, `Baixar HTML Interativo`).
4. **Liberar em produção:**
   - Somente após aprovação visual, zerar `TEST_OVERRIDE_EMAIL = ""` no Nó 5, validar novamente e ativar o workflow.
