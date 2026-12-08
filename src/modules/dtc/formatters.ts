import { plainTextToLexicalJson } from "@/lib/lexical";

/** Escapa caracteres especiais HTML para renderização segura. */
export function escapeHtml(text: string): string {
  return (text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Formata telefone brasileiro com DDD: (XX) XXXX-XXXX ou (XX) XXXXX-XXXX. */
export function formatPhoneBr(value: string): string {
  const digits = (value || "").replace(/\D/g, "").slice(0, 11);
  if (!digits) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/** Converte Date ou string ISO em YYYY-MM-DD preservando a data local sem desvio UTC. */
export function toDateInputValue(date?: Date | string | null): string {
  if (!date) return "";
  if (typeof date === "string") {
    const trimmed = date.trim();
    const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
    const brMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (brMatch) return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return "";
    return formatLocalIso(parsed);
  }
  if (Number.isNaN(date.getTime())) return "";
  return formatLocalIso(date);
}

function formatLocalIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Faz parse de YYYY-MM-DD em Date local ao meio-dia, evitando shifts de fuso. */
export function parseIsoDateLocal(isoDate?: string | null): Date | null {
  if (!isoDate) return null;
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

/** Formata YYYY-MM-DD para DD/MM/AAAA. */
export function formatDateBr(isoDate?: string | null): string {
  if (!isoDate) return "";
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/** Formata um intervalo YYYY-MM-DD..YYYY-MM-DD como "DD/MM/AAAA a DD/MM/AAAA". */
export function formatPeriodBr(startIso?: string | null, endIso?: string | null): string {
  const start = formatDateBr(startIso);
  const end = formatDateBr(endIso);
  if (start && end) return `${start} a ${end}`;
  return start || end || "";
}

/** Garante inteiro não-negativo para métricas numéricas. */
export function sanitizeNonNegativeInt(raw: string | number): number {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return 0;
    return Math.max(0, Math.trunc(raw));
  }
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

/** Validação simples de e-mail para feedback visual. */
export function isValidEmail(email: string): boolean {
  const trimmed = (email || "").trim();
  if (!trimmed) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

type LexicalNode = Record<string, unknown>;

const FORMAT_BOLD = 1;
const FORMAT_ITALIC = 2;
const FORMAT_STRIKETHROUGH = 4;
const FORMAT_UNDERLINE = 8;
const FORMAT_CODE = 16;

function renderLexicalNodes(nodes: unknown): string {
  if (!Array.isArray(nodes)) return "";
  return nodes.map(renderLexicalNode).join("");
}

function renderLexicalNode(rawNode: unknown): string {
  if (!rawNode || typeof rawNode !== "object") return "";
  const node = rawNode as LexicalNode;

  if (node.type === "mention" && typeof node.label === "string") {
    const prefix = node.mentionKind === "analyst" ? "@" : "#";
    return `<strong>${escapeHtml(`${prefix}${node.label}`)}</strong>`;
  }

  if (node.type === "text") {
    let text = escapeHtml(typeof node.text === "string" ? node.text : "");
    const format = typeof node.format === "number" ? node.format : 0;
    if (format & FORMAT_BOLD) text = `<strong>${text}</strong>`;
    if (format & FORMAT_ITALIC) text = `<em>${text}</em>`;
    if (format & FORMAT_UNDERLINE) text = `<u>${text}</u>`;
    if (format & FORMAT_STRIKETHROUGH) text = `<s>${text}</s>`;
    if (format & FORMAT_CODE) text = `<code>${text}</code>`;
    return text;
  }

  if (node.type === "linebreak") return "<br>";
  if (node.type === "tab") return "&nbsp;&nbsp;&nbsp;&nbsp;";

  const childrenHtml = renderLexicalNodes(node.children);

  if (node.type === "link" || node.type === "autolink") {
    const rawUrl = typeof node.url === "string" ? node.url : "#";
    const safeUrl = /^https?:\/\//i.test(rawUrl) ? escapeHtml(rawUrl) : "#";
    return `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${childrenHtml || safeUrl}</a>`;
  }

  if (node.type === "paragraph") {
    return childrenHtml.trim() ? `<p>${childrenHtml}</p>` : "";
  }

  if (node.type === "heading") {
    const allowedTags = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
    const tag = typeof node.tag === "string" && allowedTags.has(node.tag) ? node.tag : "h4";
    return `<${tag}>${childrenHtml}</${tag}>`;
  }

  if (node.type === "list") {
    const tag = node.listType === "number" || node.tag === "ol" ? "ol" : "ul";
    return `<${tag}>${childrenHtml}</${tag}>`;
  }

  if (node.type === "listitem") {
    return `<li>${childrenHtml}</li>`;
  }

  if (node.type === "quote") {
    return `<blockquote>${childrenHtml}</blockquote>`;
  }

  return childrenHtml;
}

/**
 * Converte conteúdo serializado do Lexical (RichTextEditor) ou texto legado para HTML limpo e seguro,
 * evitando que marcações Markdown cruas vazem para o documento final.
 */
export function lexicalToSafeHtml(value?: string | null): string {
  if (!value || !value.trim()) return "";
  const trimmed = value.trim();

  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as { root?: { children?: unknown[] } };
      if (parsed?.root && Array.isArray(parsed.root.children)) {
        return renderLexicalNodes(parsed.root.children);
      }
    } catch {
      // Segue para fallback texto legado
    }
  }

  const normalizedLexical = plainTextToLexicalJson(trimmed);
  try {
    const parsed = JSON.parse(normalizedLexical) as { root?: { children?: unknown[] } };
    if (parsed?.root && Array.isArray(parsed.root.children)) {
      return renderLexicalNodes(parsed.root.children);
    }
  } catch {
    // Fallback direto
  }

  return `<p>${escapeHtml(trimmed).replace(/\n/g, "<br>")}</p>`;
}
