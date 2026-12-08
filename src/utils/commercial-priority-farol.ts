import type {
  CommercialBacklogEntryRow,
  CommercialPriorityLevel,
  CommercialSheetStatus,
} from "@/integrations/supabase/types";

export interface PriorityFarolMeta {
  level: CommercialPriorityLevel;
  label: string;
  shortLabel: string;
  description: string;
  dotClass: string;
  badgeClass: string;
  borderClass: string;
  order: number;
}

/**
 * 5 Faróis Humanos oficiais de Priorização Comercial (Zero siglas P0/P1/P2/P3/Override).
 * Respeita o tema Dark/Light do Siplan HUB e o princípio Zero-Storage Financeiro (ADR-0002).
 */
export const PRIORITY_FAROL_MAP: Record<CommercialPriorityLevel, PriorityFarolMeta> = {
  acordo_comercial: {
    level: "acordo_comercial",
    label: "Acordo Comercial",
    shortLabel: "Acordo Comercial",
    description: "Prioridade negociada diretamente pelo Comercial com o cliente.",
    dotClass: "bg-blue-600 dark:bg-blue-400",
    badgeClass:
      "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800",
    borderClass: "border-l-blue-600 dark:border-l-blue-400",
    order: 1,
  },
  maxima: {
    level: "maxima",
    label: "Prioridade Máxima",
    shortLabel: "Máxima",
    description: "Altíssimo impacto no faturamento mensal e de implantação.",
    dotClass: "bg-orange-600 dark:bg-orange-400",
    badgeClass:
      "bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-200 dark:border-orange-800",
    borderClass: "border-l-orange-600 dark:border-l-orange-400",
    order: 2,
  },
  alta: {
    level: "alta",
    label: "Prioridade Alta",
    shortLabel: "Alta",
    description: "Impacto financeiro relevante para a régua comercial.",
    dotClass: "bg-amber-500 dark:bg-amber-400",
    badgeClass:
      "bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800",
    borderClass: "border-l-amber-500 dark:border-l-amber-400",
    order: 3,
  },
  padrao: {
    level: "padrao",
    label: "Prioridade Padrão",
    shortLabel: "Padrão",
    description: "Fluxo cronológico normal ordenado pela Data de Venda.",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
    badgeClass:
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800",
    borderClass: "border-l-emerald-600 dark:border-l-emerald-400",
    order: 4,
  },
  aguardar: {
    level: "aguardar",
    label: "Aguardar / Pausado",
    shortLabel: "Aguardar",
    description: 'Marcado como "não priorizar" ou pausado aguardando retomada.',
    dotClass: "bg-slate-400 dark:bg-slate-500",
    badgeClass:
      "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700",
    borderClass: "border-l-slate-400 dark:border-l-slate-500",
    order: 5,
  },
};

export const PRIORITY_FAROL_LIST: PriorityFarolMeta[] = Object.values(PRIORITY_FAROL_MAP).sort(
  (a, b) => a.order - b.order,
);

export const SHEET_STATUS_LABELS: Record<CommercialSheetStatus, { label: string; className: string }> = {
  pending: {
    label: "A Implantar",
    className: "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800",
  },
  partial_delivered: {
    label: "Entregue Parcial",
    className:
      "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-200 dark:border-indigo-800",
  },
  awaiting_billing: {
    label: "Aguardando Faturamento",
    className:
      "bg-yellow-50 text-yellow-900 border-yellow-300 dark:bg-yellow-950/50 dark:text-yellow-200 dark:border-yellow-800",
  },
  do_not_prioritize: {
    label: "Não Priorizar",
    className:
      "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
  removed_from_sheet: {
    label: "Removido da Planilha",
    className: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800",
  },
};

export const MATCH_METHOD_LABELS: Record<string, string> = {
  sales_order: "Nº Pedido",
  cod_pn: "Cód. PN",
  fuzzy_name: "Nome do Cliente",
  unmatched: "Sem Vínculo no HUB",
};

export interface CommercialCriticalityFlag {
  level: "danger" | "warn";
  text: string;
}

export interface CommercialDivergenceItem {
  type: string;
  detail: string;
}

export function getPriorityFarolMeta(level: CommercialPriorityLevel | string | null | undefined): PriorityFarolMeta {
  if (level && level in PRIORITY_FAROL_MAP) {
    return PRIORITY_FAROL_MAP[level as CommercialPriorityLevel];
  }
  return PRIORITY_FAROL_MAP.padrao;
}

export function parseCriticalityFlags(raw: unknown): CommercialCriticalityFlag[] {
  if (!Array.isArray(raw)) return [];
  const flags: CommercialCriticalityFlag[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const text = typeof record.text === "string" ? record.text.trim() : "";
    if (!text) continue;
    const level: "danger" | "warn" = record.level === "danger" ? "danger" : "warn";
    flags.push({ level, text });
  }
  return flags;
}

export function parseCommercialDivergences(raw: unknown): CommercialDivergenceItem[] {
  if (!Array.isArray(raw)) return [];
  const items: CommercialDivergenceItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const type = typeof record.type === "string" ? record.type.trim() : "";
    const detail = typeof record.detail === "string" ? record.detail.trim() : "";
    if (!type && !detail) continue;
    items.push({ type: type || "Divergência", detail });
  }
  return items;
}

export function hasCommercialAlerts(
  entry: Pick<CommercialBacklogEntryRow, "criticality_flags" | "divergences"> | null | undefined,
): boolean {
  if (!entry) return false;
  return (
    parseCriticalityFlags(entry.criticality_flags).length > 0 ||
    parseCommercialDivergences(entry.divergences).length > 0
  );
}

export function compareProjectsByCommercialPriority<T extends { id?: string; clientName?: string }>(
  a: T,
  b: T,
  entryByProjectId: ReadonlyMap<string, Pick<CommercialBacklogEntryRow, "internal_rank_order" | "sale_date">>,
): number {
  const entryA = a.id ? entryByProjectId.get(a.id) : undefined;
  const entryB = b.id ? entryByProjectId.get(b.id) : undefined;

  if (entryA && !entryB) return -1;
  if (!entryA && entryB) return 1;

  if (entryA && entryB) {
    const rankDiff = (entryA.internal_rank_order ?? 400) - (entryB.internal_rank_order ?? 400);
    if (rankDiff !== 0) return rankDiff;

    const saleA = entryA.sale_date ? entryA.sale_date.slice(0, 10) : "9999-12-31";
    const saleB = entryB.sale_date ? entryB.sale_date.slice(0, 10) : "9999-12-31";
    const saleDiff = saleA.localeCompare(saleB);
    if (saleDiff !== 0) return saleDiff;
  }

  return (a.clientName || "").localeCompare(b.clientName || "", "pt-BR");
}

export function formatBacklogDateBr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const clean = iso.slice(0, 10);
  const parts = clean.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}
