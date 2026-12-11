import type { ConversionHomologationRoundStatus } from "@/integrations/supabase/types";

export type ConversionQueueStatusKey =
  | "pending"
  | "in_progress"
  | "awaiting_homologation"
  | "homologation"
  | "homologation_issues"
  | "partially_approved"
  | "approved"
  | "done"
  | "cancelled";

export interface ConversionStatusMeta {
  label: string;
  shortLabel: string;
  badgeClass: string;
  borderClass: string;
  dotClass: string;
}

export const CONVERSION_QUEUE_STATUS_META: Record<
  ConversionQueueStatusKey,
  ConversionStatusMeta
> = {
  pending: {
    label: "Aguardando",
    shortLabel: "Aguardando",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300",
    borderClass: "border-l-amber-500",
    dotClass: "bg-amber-500",
  },
  in_progress: {
    label: "Em Andamento",
    shortLabel: "Andamento",
    badgeClass:
      "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/30 dark:text-blue-300",
    borderClass: "border-l-blue-500",
    dotClass: "bg-blue-500",
  },
  awaiting_homologation: {
    label: "Aguardando Homologação",
    shortLabel: "Ag. Homologação",
    badgeClass:
      "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800/60 dark:bg-indigo-950/30 dark:text-indigo-300",
    borderClass: "border-l-indigo-500",
    dotClass: "bg-indigo-500",
  },
  homologation: {
    label: "Em Homologação",
    shortLabel: "Homologando",
    badgeClass:
      "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800/60 dark:bg-violet-950/30 dark:text-violet-300",
    borderClass: "border-l-violet-500",
    dotClass: "bg-violet-500",
  },
  homologation_issues: {
    label: "Com Inconsistências",
    shortLabel: "Inconsistências",
    badgeClass:
      "border-red-200 bg-red-50 text-red-800 dark:border-red-800/60 dark:bg-red-950/30 dark:text-red-300",
    borderClass: "border-l-red-500",
    dotClass: "bg-red-500",
  },
  partially_approved: {
    label: "Parcialmente Aprovada",
    shortLabel: "Parcial",
    badgeClass:
      "border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-800/60 dark:bg-orange-950/30 dark:text-orange-300",
    borderClass: "border-l-orange-500",
    dotClass: "bg-orange-500",
  },
  approved: {
    label: "Aprovada",
    shortLabel: "Aprovada",
    badgeClass:
      "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800/60 dark:bg-teal-950/30 dark:text-teal-300",
    borderClass: "border-l-teal-500",
    dotClass: "bg-teal-500",
  },
  done: {
    label: "Concluída",
    shortLabel: "Concluída",
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300",
    borderClass: "border-l-emerald-500",
    dotClass: "bg-emerald-500",
  },
  cancelled: {
    label: "Cancelada",
    shortLabel: "Cancelada",
    badgeClass:
      "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300",
    borderClass: "border-l-slate-400",
    dotClass: "bg-slate-400",
  },
};

export const HOMOLOGATION_ROUND_STATUS_META: Record<
  ConversionHomologationRoundStatus,
  { label: string; badgeClass: string }
> = {
  awaiting_homologation: {
    label: "Aguardando Homologação",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300",
  },
  in_review: {
    label: "Em Validação",
    badgeClass:
      "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800/60 dark:bg-violet-950/30 dark:text-violet-300",
  },
  returned_issues: {
    label: "Devolvida com Pendências",
    badgeClass:
      "border-red-200 bg-red-50 text-red-800 dark:border-red-800/60 dark:bg-red-950/30 dark:text-red-300",
  },
  partially_approved: {
    label: "Aprovada Parcialmente",
    badgeClass:
      "border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-800/60 dark:bg-orange-950/30 dark:text-orange-300",
  },
  approved: {
    label: "Aprovada",
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300",
  },
};

export const CONVERSION_PRIORITY_META: Record<
  number,
  { label: string; badgeClass: string }
> = {
  1: {
    label: "Urgente",
    badgeClass:
      "border-red-200 bg-red-50 text-red-700 dark:border-red-800/60 dark:bg-red-950/30 dark:text-red-300",
  },
  2: {
    label: "Alta",
    badgeClass:
      "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800/60 dark:bg-orange-950/30 dark:text-orange-300",
  },
  3: {
    label: "Média",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300",
  },
  4: {
    label: "Baixa",
    badgeClass:
      "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/30 dark:text-blue-300",
  },
  5: {
    label: "Normal",
    badgeClass:
      "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300",
  },
};

/**
 * A fila de conversão possui ciclo próprio e desacoplado do status de encerramento
 * do projeto ou da etapa de conversão. Nunca força "done" a partir de projects.
 */
export function resolveConversionQueueStatus(
  queueStatus: string | null | undefined,
  _projectConversionStatus?: string | null | undefined,
): ConversionQueueStatusKey {
  if (!queueStatus) return "pending";
  if (queueStatus in CONVERSION_QUEUE_STATUS_META) {
    return queueStatus as ConversionQueueStatusKey;
  }
  return "pending";
}

export function getConversionQueueStatusMeta(
  status: string | null | undefined,
  homologationStatus?: string | null,
): ConversionStatusMeta {
  if (status === "homologation_issues" && homologationStatus === "partially_approved") {
    return CONVERSION_QUEUE_STATUS_META.partially_approved;
  }
  const key = resolveConversionQueueStatus(status);
  return CONVERSION_QUEUE_STATUS_META[key];
}

export function isConversionQueueActiveStatus(status: string | null | undefined): boolean {
  const normalized = resolveConversionQueueStatus(status);
  return normalized !== "done" && normalized !== "cancelled";
}

export function isProjectClosedWithActiveConversion(
  projectGlobalStatus: string | null | undefined,
  projectConversionStatus: string | null | undefined,
  queueStatus: string | null | undefined,
): boolean {
  const projectFinished =
    projectGlobalStatus === "done" || projectConversionStatus === "done";
  return projectFinished && isConversionQueueActiveStatus(queueStatus);
}

export type CanonicalProjectHomologationStatus =
  | "Adequado"
  | "Parcialmente Adequado"
  | "Inadequado"
  | "Aguardando Adequação";

export function normalizeProjectHomologationStatus(
  raw: string | null | undefined,
): CanonicalProjectHomologationStatus | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  switch (trimmed) {
    case "Adequado":
    case "approved":
      return "Adequado";
    case "Parcialmente Adequado":
    case "partially_approved":
      return "Parcialmente Adequado";
    case "Inadequado":
    case "with_issues":
    case "issues_found":
      return "Inadequado";
    case "Aguardando Adequação":
    case "pending":
    case "in_review":
      return "Aguardando Adequação";
    default:
      return undefined;
  }
}

/**
 * Formata datas YYYY-MM-DD sem deslocamento de fuso horário (evita voltar -1 dia em BRT).
 */
export function formatDateOnlyPtBr(
  value: string | Date | null | undefined,
  fallback = "—",
): string {
  if (!value) return fallback;
  if (typeof value === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    if (match) {
      return `${match[3]}/${match[2]}/${match[1]}`;
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() === 0) return fallback;
    const dd = String(parsed.getDate()).padStart(2, "0");
    const mm = String(parsed.getMonth() + 1).padStart(2, "0");
    const yyyy = parsed.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  if (Number.isNaN(value.getTime()) || value.getTime() === 0) return fallback;
  const dd = String(value.getDate()).padStart(2, "0");
  const mm = String(value.getMonth() + 1).padStart(2, "0");
  const yyyy = value.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Formata nomes de responsáveis, convertendo e-mails corporativos (ex.: `ademar.souza@siplan.com.br`)
 * em nomes legíveis (`Ademar Souza`) para exibição limpa nos cards.
 */
export function formatConversionPersonName(value?: string | null): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (!trimmed) return "";

  if (trimmed.includes("@")) {
    const localPart = trimmed.split("@")[0] || trimmed;
    const words = localPart
      .split(/[._-]+/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (words.length === 0) return trimmed;
    return words
      .map((w) => w.charAt(0).toLocaleUpperCase("pt-BR") + w.slice(1).toLocaleLowerCase("pt-BR"))
      .join(" ");
  }

  return trimmed.replace(/\s+/g, " ");
}

/**
 * Extrai até 2 iniciais para avatares compactos nos cards da fila.
 */
export function getConversionInitials(name?: string | null): string {
  const formatted = formatConversionPersonName(name);
  if (!formatted) return "?";
  const parts = formatted.split(" ").filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase("pt-BR");
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toLocaleUpperCase("pt-BR");
}

/**
 * Calcula dias decorridos sem risco de NaN ou valores negativos.
 */
export function computeSafeDaysElapsed(
  value?: Date | string | null,
  nowMs: number = Date.now(),
): number {
  if (!value) return 0;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  if (Number.isNaN(ms) || ms <= 0) return 0;
  return Math.max(0, Math.floor((nowMs - ms) / (1000 * 60 * 60 * 24)));
}
