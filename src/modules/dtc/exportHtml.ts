import type { ProjectV2 } from "@/types/ProjectV2";
import {
  escapeHtml,
  formatDateBr,
  formatPeriodBr,
  lexicalToSafeHtml,
} from "./formatters";
import { DTC_SATISFACTION_LABELS, getPostSpecialistsBySystem } from "./presets";
import { deriveKeyUsersFromTeam } from "./sync";
import {
  DTC_ATTACHMENT_CATEGORY_LABELS,
  type DtcSignedAttachment,
  type KnowledgeTransitionDocument,
} from "./types";

export interface BuildTransitionHtmlOptions {
  signedAttachments?: DtcSignedAttachment[];
  postSpecialists?: string[];
}

function formatAttachmentBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "";
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function renderSignedAttachmentsHtml(attachments?: DtcSignedAttachment[]): string {
  if (!attachments || attachments.length === 0) return "";
  const items = attachments
    .map((att) => {
      const catLabel = DTC_ATTACHMENT_CATEGORY_LABELS[att.category] || "Documento";
      const displayName = (att.label || att.name || "Documento").trim();
      const sizeStr = formatAttachmentBytes(att.size);
      const dateStr = att.uploadedAt ? formatDateBr(att.uploadedAt) : "";
      const meta = [catLabel, sizeStr, dateStr].filter(Boolean).join(" · ");
      return `<div class="d-ic">
        <div class="d-ik">${escapeHtml(catLabel)}</div>
        <div class="d-iv">${escapeHtml(displayName)}</div>
        <div style="font-size:11px;color:var(--mu);margin-top:2px;">${escapeHtml(att.name)}${meta ? ` · ${escapeHtml(meta)}` : ""}</div>
      </div>`;
    })
    .join("");

  return `<section class="doc-sec">
    <div class="sec-head"><div class="sec-num">📎</div><div class="sec-title">Documentos Assinados Anexados</div></div>
    <div class="d-ig">${items}</div>
  </section>`;
}

function renderAccessCardsHtml(doc: KnowledgeTransitionDocument): string {
  if (!doc.accessCards || doc.accessCards.length === 0) {
    return `<p class="d-empty">Nenhum acesso cadastrado para este projeto.</p>`;
  }

  return `<div class="d-cg">${doc.accessCards
    .map((card) => {
      const rowsHtml = card.rows
        .map((row) => {
          const isSecret = Boolean(row.isSecret);
          const safeVal = escapeHtml(row.value || "");
          const safeLabel = escapeHtml(row.label || "");

          if (isSecret) {
            return `<div class="d-cr">
              <span class="d-cl">${safeLabel}</span>
              <span class="d-cv" data-copy="${safeVal}">
                <span class="d-cv-val" data-secret="${safeVal}" data-open="0">••••••••</span>
                <span class="d-cv-actions">
                  <button type="button" class="d-eye-btn" data-open="0" title="Mostrar ou ocultar" aria-label="Mostrar ou ocultar">👁</button>
                  <span class="d-ci">⎘</span>
                </span>
              </span>
            </div>`;
          }

          return `<div class="d-cr">
            <span class="d-cl">${safeLabel}</span>
            <span class="d-cv" data-copy="${safeVal}">
              <span class="d-cv-val">${safeVal || "—"}</span>
              <span class="d-ci">⎘</span>
            </span>
          </div>`;
        })
        .join("");

      return `<div class="d-cb"><div class="d-ch">${escapeHtml(card.title)}</div>${rowsHtml}</div>`;
    })
    .join("")}</div>`;
}

function renderSituationHtml(doc: KnowledgeTransitionDocument): string {
  if (!doc.situationTopics || doc.situationTopics.length === 0) {
    return `<p class="d-empty">Nenhum tópico registrado.</p>`;
  }

  const logsHtml =
    (doc.dailyLogs || []).length > 0
      ? `<div class="d-callout" style="margin-top:12px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--mu);margin-bottom:6px;">Acompanhamento Diário</div>
          ${doc.dailyLogs
            .map(
              (log) =>
                `<div style="margin-bottom:4px;"><strong>${escapeHtml(log.date ? formatDateBr(log.date) : "Sem data")}:</strong> ${escapeHtml(log.description).replace(/\n/g, "<br>")}</div>`,
            )
            .join("")}
        </div>`
      : "";

  return `<div class="d-tl">${doc.situationTopics
    .map((topic) => {
      const bodyHtml = lexicalToSafeHtml(topic.content) || `<p class="d-empty">Sem detalhamento registrado.</p>`;
      return `<div class="d-ti">
        <div class="d-tla"><div class="d-tld"></div><div class="d-tll"></div></div>
        <div class="d-tlr">
          <div class="d-tlt">${escapeHtml(topic.title)}</div>
          <div class="d-tld2">${bodyHtml}</div>
        </div>
      </div>`;
    })
    .join("")}</div>${logsHtml}`;
}

function renderMovementsHtml(doc: KnowledgeTransitionDocument): string {
  const cards = (doc.movementsMetrics || [])
    .map((m) => {
      const cls = m.variant === "dark" ? "blk" : m.variant === "muted" ? "gry" : "red";
      return `<div class="d-sc ${cls}">
        <div class="d-sn">${Number(m.value) || 0}</div>
        <div class="d-sl">${escapeHtml(m.label)}</div>
      </div>`;
    })
    .join("");

  const periodStr = formatPeriodBr(doc.movementsPeriodStart, doc.movementsPeriodEnd);
  const periodHtml = periodStr
    ? `<p class="d-period">Período: <strong>${escapeHtml(periodStr)}</strong></p>`
    : "";
  const notesHtml = doc.movementsNotes?.trim()
    ? `<div class="d-callout">${escapeHtml(doc.movementsNotes).replace(/\n/g, "<br>")}</div>`
    : "";

  return `<div class="d-sw">${cards}</div>${periodHtml}${notesHtml}`;
}

function renderTeamHtml(doc: KnowledgeTransitionDocument): string {
  if (!doc.localTeam || doc.localTeam.length === 0) {
    return `<p class="d-empty">Nenhum colaborador local registrado.</p>`;
  }

  return `<div class="d-tg">${doc.localTeam
    .map((member) => {
      const keyBadge = member.isKeyUser ? `<span class="d-ku">Key User</span>` : "";
      const roleLine = [member.role || "Equipe Local", member.department, member.phone]
        .filter(Boolean)
        .join(" · ");
      return `<div class="d-tc">
        <div class="d-tc-bar"></div>
        <div class="d-tn-row">
          <div class="d-tn">${escapeHtml(member.name || "Colaborador")}</div>
          ${keyBadge}
        </div>
        <div class="d-tr">${escapeHtml(roleLine)}</div>
        <div class="d-td">${escapeHtml(member.description || "")}</div>
      </div>`;
    })
    .join("")}</div>`;
}

function renderPositivesHtml(doc: KnowledgeTransitionDocument): string {
  const valid = (doc.positivePoints || []).filter((item) => item && item.trim());
  const gains = doc.operationalGains || [];
  if (valid.length === 0 && gains.length === 0) {
    return `<p class="d-empty">Nenhum ponto positivo ou ganho operacional registrado.</p>`;
  }

  const posHtml = valid
    .map(
      (item) => `<div class="d-pos-item">
        <div class="d-pos-ico"><svg viewBox="0 0 16 16"><polyline points="3 8 6.5 12 13 4"></polyline></svg></div>
        <div class="d-pos-txt">${escapeHtml(item).replace(/\n/g, "<br>")}</div>
      </div>`,
    )
    .join("");

  const gainsHtml = gains
    .map((gain) => {
      const meta = [gain.product, gain.department].filter(Boolean).join(" · ");
      const descHtml = lexicalToSafeHtml(gain.description);
      return `<div class="d-pos-item" style="align-items:flex-start;">
        <div class="d-pos-ico"><svg viewBox="0 0 16 16"><polyline points="3 8 6.5 12 13 4"></polyline></svg></div>
        <div class="d-pos-txt">
          <strong>${escapeHtml(gain.title || "Ganho Operacional")}</strong>${meta ? ` <span style="font-size:11px;color:var(--mu);">(${escapeHtml(meta)})</span>` : ""}
          ${descHtml ? `<div style="margin-top:4px;color:var(--mu);">${descHtml}</div>` : ""}
        </div>
      </div>`;
    })
    .join("");

  return `<div class="d-pos">${posHtml}${gainsHtml}</div>`;
}

function renderOperationalBlocksHtml(doc: KnowledgeTransitionDocument): string {
  const pendings = doc.pendingItems || [];
  const suggestions = doc.improvementSuggestions || [];
  const tickets = doc.pendingTickets || [];
  if (pendings.length === 0 && suggestions.length === 0 && tickets.length === 0) {
    return "";
  }

  const pendHtml =
    pendings.length > 0
      ? `<div style="margin-bottom:14px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--mu);margin-bottom:8px;">Pendências da Implantação (${pendings.length})</div>
          ${pendings
            .map((p) => {
              const meta = [p.status || "Pendente", p.product, p.department, p.assignedTo ? `Resp.: ${p.assignedTo}` : ""]
                .filter(Boolean)
                .join(" · ");
              const desc = lexicalToSafeHtml(p.description);
              return `<div class="d-callout" style="margin-bottom:8px;border-left-color:#d97706;">
                <div style="font-weight:700;color:var(--tx);">${escapeHtml(p.title || "Pendência")} <span style="font-size:11px;font-weight:600;color:#b45309;">[${escapeHtml(meta)}]</span></div>
                ${desc ? `<div style="margin-top:4px;">${desc}</div>` : ""}
              </div>`;
            })
            .join("")}
        </div>`
      : "";

  const suggHtml =
    suggestions.length > 0
      ? `<div style="margin-bottom:14px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--mu);margin-bottom:8px;">Sugestões de Melhoria (${suggestions.length})</div>
          ${suggestions
            .map((s) => {
              const meta = [s.product, s.department].filter(Boolean).join(" · ");
              const desc = lexicalToSafeHtml(s.description);
              return `<div class="d-callout" style="margin-bottom:8px;border-left-color:#2563eb;">
                <div style="font-weight:700;color:var(--tx);">${escapeHtml(s.title || "Sugestão")}${meta ? ` <span style="font-size:11px;color:var(--mu);">(${escapeHtml(meta)})</span>` : ""}</div>
                ${desc ? `<div style="margin-top:4px;">${desc}</div>` : ""}
              </div>`;
            })
            .join("")}
        </div>`
      : "";

  const ticketsHtml =
    tickets.length > 0
      ? `<div>
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--mu);margin-bottom:8px;">Chamados Pendentes no 0800 (${tickets.length})</div>
          <div class="d-ig">
            ${tickets
              .map((t) => {
                const stLabel = t.status === "closed" ? "Resolvido" : t.status === "in_progress" ? "Em Tratativa" : "Aberto";
                return `<div class="d-ic">
                  <div class="d-ik">Chamado #${escapeHtml(t.number || "N/A")} · ${stLabel}</div>
                  <div class="d-iv" style="font-weight:500;">${escapeHtml(t.description || "Sem descrição")}</div>
                </div>`;
              })
              .join("")}
          </div>
        </div>`
      : "";

  return `<section class="doc-sec">
    <div class="sec-head"><div class="sec-num">08</div><div class="sec-title">Pendências, Sugestões &amp; Chamados (0800)</div></div>
    ${pendHtml}${suggHtml}${ticketsHtml}
  </section>`;
}

function renderCustomSectionsHtml(doc: KnowledgeTransitionDocument, startIndex: number): string {
  if (!doc.customSections || doc.customSections.length === 0) return "";
  return doc.customSections
    .map((sec, idx) => {
      const num = String(startIndex + idx).padStart(2, "0");
      const contentHtml = lexicalToSafeHtml(sec.content) || `<p class="d-empty">Sem conteúdo.</p>`;
      return `<div class="doc-sec">
        <div class="sec-head">
          <div class="sec-num">${num}</div>
          <div class="sec-title">${escapeHtml(sec.title || "Seção Complementar")}</div>
        </div>
        <div class="d-fin">${contentHtml}</div>
      </div>`;
    })
    .join("");
}

/**
 * Gera o HTML interativo standalone (autocontido) com o layout corporativo Siplan
 * e botões funcionais de copiar credenciais e revelar/ocultar senhas.
 */
export function buildTransitionInteractiveHtml(
  doc: KnowledgeTransitionDocument,
  project: ProjectV2,
  options?: BuildTransitionHtmlOptions,
): string {
  const serventia = (project.clientName || "").trim() || "Serventia";
  const systemBase = (project.systemType || "Sistema").trim();
  const submodule = (doc.submodule || "").trim();
  const systemFull = submodule ? `${systemBase} — ${submodule}` : systemBase;
  const responsible = (
    project.stages?.implementation?.phase1?.responsible ||
    project.responsibleImplementation ||
    project.projectLeader ||
    "Não definido"
  ).trim();
  const deliveryBr = formatDateBr(doc.deliveryDate) || "Não informada";
  const postPeriod = formatPeriodBr(doc.postStartDate, doc.postEndDate) || "Não definido";
  const derivedKeyUsers = deriveKeyUsersFromTeam(doc.localTeam) || "Não definido";
  const specialists =
    options?.postSpecialists && options.postSpecialists.length > 0
      ? options.postSpecialists
      : getPostSpecialistsBySystem(project.systemType);
  const signedAttachmentsSection = renderSignedAttachmentsHtml(options?.signedAttachments);
  const channelText = specialists.length > 0
    ? `Help Desk (0800) · Especialistas: ${specialists.join(", ")}`
    : "Help Desk (0800)";
  const finalHtml = lexicalToSafeHtml(doc.finalConsiderations) || `<p class="d-empty">Sem considerações registradas.</p>`;
  const generatedToday = new Date().toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(systemBase)} — Transição de Conhecimento · ${escapeHtml(serventia)}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{--p:#881337;--bg:#f8fafc;--br:#e2e8f0;--tx:#0f172a;--mu:#64748b;--pl:#fff1f2}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
body{font-family:"Inter",sans-serif;background:#f1f5f9;color:var(--tx);font-size:14px;line-height:1.55}
.doc-page{max-width:920px;margin:0 auto;padding:32px 20px 72px}
.doc-cover{background:#fff;border-radius:16px;overflow:hidden;margin-bottom:34px;box-shadow:0 2px 16px rgba(15,23,42,.06);border:1px solid var(--br)}
.cover-top{padding:28px 32px 22px;display:flex;justify-content:space-between;align-items:flex-start;gap:20px;flex-wrap:wrap}
.cover-label{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.14em;color:var(--p);margin-bottom:8px}
.cover-title{font-size:26px;font-weight:800;color:var(--tx);line-height:1.15}
.cover-title span{color:var(--p)}
.cover-sub{font-size:13px;color:var(--mu);margin-top:6px}
.cover-date-box{text-align:right;flex-shrink:0}
.cover-date-label{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.1em;color:var(--p);margin-bottom:3px}
.cover-date-val{font-size:20px;font-weight:700;color:var(--tx)}
.cover-meta{background:var(--p);padding:14px 32px;display:flex;gap:28px;flex-wrap:wrap}
.c-chip{display:flex;flex-direction:column;gap:2px}
.cc-k{font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.1em;color:rgba(255,255,255,.65)}
.cc-v{font-size:13px;font-weight:600;color:#fff}
.doc-sec{margin-bottom:30px}
.sec-head{display:flex;align-items:center;gap:10px;margin-bottom:16px;padding-bottom:10px;border-bottom:2px solid var(--br)}
.sec-num{width:28px;height:28px;background:var(--p);border-radius:7px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#fff;flex-shrink:0}
.sec-title{font-size:15px;font-weight:700;color:var(--tx)}
.d-ig{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
.d-ic{padding:12px 14px;background:#fff;border:1px solid var(--br);border-radius:10px;border-left:3px solid var(--p)}
.d-ik{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--mu);margin-bottom:3px}
.d-iv{font-size:13px;font-weight:600;color:var(--tx);line-height:1.4;word-break:break-word}
.d-cg{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}
.d-cb{border:1px solid var(--br);border-radius:10px;overflow:hidden;background:#fff}
.d-ch{padding:9px 14px;background:var(--p);font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#fff}
.d-cr{display:grid;grid-template-columns:86px 1fr;align-items:center;padding:6px 14px;gap:8px;border-bottom:1px solid var(--br)}
.d-cr:last-child{border-bottom:none}
.d-cl{font-size:11px;color:var(--mu);font-weight:600}
.d-cv{font-family:"JetBrains Mono",monospace;font-size:11.5px;color:var(--tx);background:var(--bg);padding:4px 8px;border-radius:6px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0;user-select:none}
.d-cv:hover{background:#e2e8f0}
.d-cv.cop{background:var(--pl);color:var(--p)}
.d-cv-val{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.d-cv-actions{display:inline-flex;align-items:center;gap:6px;flex-shrink:0}
.d-eye-btn{border:none;background:transparent;cursor:pointer;font-size:12px;line-height:1;padding:2px;opacity:.7}
.d-eye-btn:hover{opacity:1}
.d-ci{font-size:11px;opacity:.45}
.d-tl{display:flex;flex-direction:column}
.d-ti{display:grid;grid-template-columns:24px 1fr;gap:0}
.d-tla{display:flex;flex-direction:column;align-items:center;padding-right:12px}
.d-tld{width:11px;height:11px;border-radius:50%;background:var(--p);flex-shrink:0;margin-top:5px}
.d-tll{width:2px;flex:1;background:rgba(136,19,55,.22);margin:5px 0;min-height:16px}
.d-ti:last-child .d-tll{display:none}
.d-tlr{padding-bottom:20px;min-width:0}
.d-tlt{font-size:14px;font-weight:700;color:var(--tx);margin-bottom:6px}
.d-tld2{font-size:13px;color:#334155;line-height:1.7}
.d-tld2 p{margin-bottom:8px}
.d-tld2 p:last-child{margin-bottom:0}
.d-tld2 ul,.d-tld2 ol{margin:6px 0 8px 20px}
.d-tld2 li{margin-bottom:4px}
.d-sw{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-bottom:12px}
.d-sc{border-radius:12px;padding:18px 16px}
.d-sc.red{background:var(--p);color:#fff}
.d-sc.blk{background:#1e293b;color:#fff}
.d-sc.gry{background:#475569;color:#fff}
.d-sn{font-size:38px;font-weight:800;line-height:1;margin-bottom:4px}
.d-sl{font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:rgba(255,255,255,.82)}
.d-period{font-size:13px;color:var(--mu);margin-top:6px}
.d-period strong{color:var(--tx)}
.d-callout{margin-top:10px;background:#fff;border:1px solid var(--br);border-left:3px solid var(--p);border-radius:8px;padding:10px 14px;font-size:12.5px;color:#334155}
.d-tg{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
.d-tc{border:1px solid var(--br);border-radius:10px;padding:14px 16px;background:#fff}
.d-tc-bar{width:30px;height:3px;background:var(--p);border-radius:2px;margin-bottom:8px}
.d-tn-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:2px}
.d-tn{font-size:13.5px;font-weight:700;color:var(--tx)}
.d-ku{font-size:10px;font-weight:700;text-transform:uppercase;padding:2px 8px;border-radius:999px;background:var(--pl);color:var(--p);border:1px solid #fecdd3}
.d-tr{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--p);margin-bottom:6px}
.d-td{font-size:12.5px;color:#475569;line-height:1.6}
.d-pos{display:flex;flex-direction:column;gap:8px}
.d-pos-item{display:flex;align-items:flex-start;gap:12px;padding:12px 14px;background:#fff;border:1px solid var(--br);border-radius:10px;border-left:3px solid var(--p)}
.d-pos-ico{width:22px;height:22px;background:var(--pl);border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;margin-top:1px}
.d-pos-ico svg{width:11px;height:11px;stroke:var(--p);fill:none;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round}
.d-pos-txt{font-size:13px;color:#334155;line-height:1.6}
.d-fin{background:#fff;border-radius:12px;padding:20px 24px;border:1px solid var(--br);border-left:4px solid var(--p);font-size:13px;line-height:1.75;color:#334155}
.d-fin p{margin-bottom:10px}
.d-fin p:last-child{margin-bottom:0}
.d-fin ul,.d-fin ol{margin:6px 0 10px 20px}
.d-empty{font-size:12.5px;color:var(--mu);font-style:italic}
.d-foot{margin-top:40px;padding-top:16px;border-top:2px solid var(--p);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;font-size:12px;color:var(--mu)}
.d-fn{font-weight:700;color:var(--tx)}
.toast{position:fixed;bottom:20px;right:20px;background:var(--tx);color:#fff;padding:10px 16px;border-radius:8px;font-size:12.5px;font-weight:600;border-left:3px solid var(--p);opacity:0;transform:translateY(8px);transition:all .2s;pointer-events:none;z-index:9999}
.toast.show{opacity:1;transform:translateY(0)}
@media(max-width:640px){.doc-page{padding:16px 12px 56px}.cover-top,.cover-meta{padding:18px}.cover-date-box{text-align:left}.d-ig,.d-cg,.d-tg{grid-template-columns:1fr}.d-sw{grid-template-columns:1fr 1fr}.d-cr{grid-template-columns:1fr}}
</style>
</head>
<body>
<div class="doc-page">
  <header class="doc-cover">
    <div class="cover-top">
      <div>
        <div class="cover-label">Documento de Transição de Conhecimento — Implantação / Pós &amp; Help Desk (0800)</div>
        <h1 class="cover-title">${escapeHtml(systemBase)}${submodule ? `<br><span>${escapeHtml(submodule)}</span>` : ""}</h1>
        <div class="cover-sub">${escapeHtml(serventia)}${project.ticketNumber ? ` · Chamado #${escapeHtml(project.ticketNumber)}` : ""}</div>
      </div>
      <div class="cover-date-box">
        <div class="cover-date-label">Data de Entrega</div>
        <div class="cover-date-val">${escapeHtml(deliveryBr)}</div>
      </div>
    </div>
    <div class="cover-meta">
      <div class="c-chip"><span class="cc-k">Responsável</span><span class="cc-v">${escapeHtml(responsible)}</span></div>
      <div class="c-chip"><span class="cc-k">Apoio</span><span class="cc-v">${escapeHtml(doc.supportTeam || "—")}</span></div>
      <div class="c-chip"><span class="cc-k">Pós-Implantação (10 dias úteis)</span><span class="cc-v">${escapeHtml(postPeriod)}</span></div>
    </div>
  </header>

  ${signedAttachmentsSection}

  <section class="doc-sec">
    <div class="sec-head"><div class="sec-num">01</div><div class="sec-title">Dados Complementares &amp; Sistema</div></div>
    <div class="d-ig">
      <div class="d-ic"><div class="d-ik">Sistema Implantado</div><div class="d-iv">${escapeHtml(systemFull)}</div></div>
      <div class="d-ic"><div class="d-ik">Versão Instalada</div><div class="d-iv">${escapeHtml(doc.installedVersion || "Não informada")}</div></div>
      <div class="d-ic"><div class="d-ik">Conversão de Dados</div><div class="d-iv">${escapeHtml(doc.conversionSummary || "Não informada")}</div></div>
      <div class="d-ic"><div class="d-ik">Período Pós-Implantação</div><div class="d-iv">${escapeHtml(postPeriod)}</div></div>
    </div>
  </section>

  <section class="doc-sec">
    <div class="sec-head"><div class="sec-num">02</div><div class="sec-title">Dados do Cliente</div></div>
    <div class="d-ig">
      <div class="d-ic"><div class="d-ik">Serventia</div><div class="d-iv">${escapeHtml(serventia)}</div></div>
      <div class="d-ic"><div class="d-ik">Oficial</div><div class="d-iv">${escapeHtml(doc.clientOficial || "Não informado")}</div></div>
      ${doc.clientResponsible ? `<div class="d-ic"><div class="d-ik">Contato Principal</div><div class="d-iv">${escapeHtml(doc.clientResponsible)}${doc.clientResponsiblePhone ? ` · ${escapeHtml(doc.clientResponsiblePhone)}` : ""}</div></div>` : ""}
      <div class="d-ic"><div class="d-ik">Telefone</div><div class="d-iv">${escapeHtml(doc.clientPhone || "Não informado")}</div></div>
      <div class="d-ic"><div class="d-ik">E-mail</div><div class="d-iv">${escapeHtml(doc.clientEmail || "Não informado")}</div></div>
      <div class="d-ic" style="grid-column:1 / -1;"><div class="d-ik">Key Users</div><div class="d-iv">${escapeHtml(derivedKeyUsers)}</div></div>
    </div>
  </section>

  <section class="doc-sec">
    <div class="sec-head"><div class="sec-num">03</div><div class="sec-title">Acessos &amp; Credenciais</div></div>
    ${renderAccessCardsHtml(doc)}
  </section>

  <section class="doc-sec">
    <div class="sec-head"><div class="sec-num">04</div><div class="sec-title">Situação da Implantação</div></div>
    ${renderSituationHtml(doc)}
  </section>

  <section class="doc-sec">
    <div class="sec-head"><div class="sec-num">05</div><div class="sec-title">Movimentações Pós-Virada</div></div>
    ${renderMovementsHtml(doc)}
  </section>

  <section class="doc-sec">
    <div class="sec-head"><div class="sec-num">06</div><div class="sec-title">Equipe Local da Serventia</div></div>
    ${renderTeamHtml(doc)}
  </section>

  <section class="doc-sec">
    <div class="sec-head"><div class="sec-num">07</div><div class="sec-title">Pontos Positivos &amp; Ganhos Operacionais</div></div>
    ${renderPositivesHtml(doc)}
  </section>

  ${renderOperationalBlocksHtml(doc)}

  <section class="doc-sec">
    <div class="sec-head"><div class="sec-num">${(doc.pendingItems?.length || doc.improvementSuggestions?.length || doc.pendingTickets?.length) ? "09" : "08"}</div><div class="sec-title">Considerações Finais</div></div>
    ${
      typeof doc.clientSatisfactionScore === "number" && doc.clientSatisfactionScore > 0
        ? `<div class="d-callout" style="margin-bottom:12px;"><strong>Satisfação do Cliente:</strong> ${"★".repeat(doc.clientSatisfactionScore)}${"☆".repeat(5 - doc.clientSatisfactionScore)} (${doc.clientSatisfactionScore}/5 — ${escapeHtml(DTC_SATISFACTION_LABELS[doc.clientSatisfactionScore] || "")})</div>`
        : ""
    }
    <div class="d-fin">${finalHtml}</div>
    <div class="d-ig" style="margin-top:12px;">
      <div class="d-ic"><div class="d-ik">Período Pós-Implantação (10 dias úteis)</div><div class="d-iv">${escapeHtml(postPeriod)}</div></div>
      <div class="d-ic"><div class="d-ik">Canal Pós-Período</div><div class="d-iv">${escapeHtml(channelText)}</div></div>
    </div>
  </section>

  ${renderCustomSectionsHtml(doc, (doc.pendingItems?.length || doc.improvementSuggestions?.length || doc.pendingTickets?.length) ? 10 : 9)}

  <footer class="d-foot">
    <div class="d-fn">${escapeHtml(systemBase)} · ${escapeHtml(serventia)}</div>
    <div>Gerado em ${escapeHtml(generatedToday)} · Pós ${escapeHtml(postPeriod)} → Help Desk (0800)</div>
  </footer>
</div>
<div class="toast" id="t"></div>
<script>
document.addEventListener("click",function(e){
  var eye=e.target.closest(".d-eye-btn");
  if(eye){
    e.stopPropagation();
    var cv=eye.closest(".d-cv");
    var valEl=cv&&cv.querySelector(".d-cv-val");
    if(!valEl)return;
    var open=eye.getAttribute("data-open")==="1";
    if(open){
      valEl.textContent="••••••••";
      eye.setAttribute("data-open","0");
    }else{
      valEl.textContent=valEl.getAttribute("data-secret")||"";
      eye.setAttribute("data-open","1");
    }
    return;
  }
  var el=e.target.closest(".d-cv");
  if(!el||!el.dataset.copy)return;
  navigator.clipboard.writeText(el.dataset.copy).then(function(){
    el.classList.add("cop");
    setTimeout(function(){el.classList.remove("cop")},1400);
    var t=document.getElementById("t");
    t.textContent="Valor copiado para a área de transferência";
    t.classList.add("show");
    setTimeout(function(){t.classList.remove("show")},2000);
  });
});
</script>
</body>
</html>`;
}

/** Dispara o download do HTML interativo no navegador. */
export function downloadTransitionInteractiveHtml(
  doc: KnowledgeTransitionDocument,
  project: ProjectV2,
  options?: BuildTransitionHtmlOptions,
): void {
  const html = buildTransitionInteractiveHtml(doc, project, options);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const slug = (project.clientName || "Cartorio")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w-]+/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 60);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `DTC_${slug}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
