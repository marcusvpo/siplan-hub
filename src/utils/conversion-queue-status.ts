import type { ConversionHomologationRoundStatus } from "@/integrations/supabase/types";
import { WEEKDAY_HOLIDAYS_2026_2028 } from "@/lib/calendar-holidays";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";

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
    label: "Nova conversão",
    shortLabel: "Nova",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300",
    borderClass: "border-l-amber-500",
    dotClass: "bg-amber-500",
  },
  in_progress: {
    label: "Em andamento",
    shortLabel: "Andamento",
    badgeClass:
      "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/30 dark:text-blue-300",
    borderClass: "border-l-blue-500",
    dotClass: "bg-blue-500",
  },
  awaiting_homologation: {
    label: "Aguardando implantador",
    shortLabel: "Ag. Implantador",
    badgeClass:
      "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800/60 dark:bg-indigo-950/30 dark:text-indigo-300",
    borderClass: "border-l-indigo-500",
    dotClass: "bg-indigo-500",
  },
  homologation: {
    label: "Homologando",
    shortLabel: "Homologando",
    badgeClass:
      "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800/60 dark:bg-violet-950/30 dark:text-violet-300",
    borderClass: "border-l-violet-500",
    dotClass: "bg-violet-500",
  },
  homologation_issues: {
    label: "Devolvida para ajustes",
    shortLabel: "Ajustes",
    badgeClass:
      "border-red-200 bg-red-50 text-red-800 dark:border-red-800/60 dark:bg-red-950/30 dark:text-red-300",
    borderClass: "border-l-red-500",
    dotClass: "bg-red-500",
  },
  partially_approved: {
    label: "Aprovada parcialmente",
    shortLabel: "Parcial",
    badgeClass:
      "border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-800/60 dark:bg-orange-950/30 dark:text-orange-300",
    borderClass: "border-l-orange-500",
    dotClass: "bg-orange-500",
  },
  approved: {
    label: "Aprovada · pronta p/ virada",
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
    label: "Aguardando implantador",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300",
  },
  in_review: {
    label: "Homologando",
    badgeClass:
      "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800/60 dark:bg-violet-950/30 dark:text-violet-300",
  },
  returned_issues: {
    label: "Devolvida para ajustes",
    badgeClass:
      "border-red-200 bg-red-50 text-red-800 dark:border-red-800/60 dark:bg-red-950/30 dark:text-red-300",
  },
  partially_approved: {
    label: "Aprovada parcialmente",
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

// ---------------------------------------------------------------------------
// Subetapa operacional da Conversão (o que a equipe está fazendo agora)
// ---------------------------------------------------------------------------

export type ConversionWorkStage = "contact" | "collecting" | "converting";

export const CONVERSION_WORK_STAGES: ReadonlyArray<{
  key: ConversionWorkStage;
  label: string;
  description: string;
}> = [
  {
    key: "contact",
    label: "Contato / Termo",
    description: "Contato com o cliente e envio do termo para assinatura.",
  },
  {
    key: "collecting",
    label: "Coleta da base",
    description: "Aguardando ou recebendo a base de dados do sistema atual.",
  },
  {
    key: "converting",
    label: "Convertendo",
    description: "Base recebida; conversão para o sistema novo em execução.",
  },
];

export function normalizeConversionWorkStage(
  value: string | null | undefined,
): ConversionWorkStage | null {
  if (value === "contact" || value === "collecting" || value === "converting") {
    return value;
  }
  return null;
}

export function getConversionWorkStageLabel(value: string | null | undefined): string | null {
  const key = normalizeConversionWorkStage(value);
  if (!key) return null;
  return CONVERSION_WORK_STAGES.find((stage) => stage.key === key)?.label ?? null;
}

// ---------------------------------------------------------------------------
// Bastão: com quem está a conversão agora (Conversão × Implantador)
// ---------------------------------------------------------------------------

export type ConversionBatonHolder = "conversion" | "implementation" | "finished";

export interface ConversionBatonInfo {
  holder: ConversionBatonHolder;
  /** Rótulo curto de quem está com a vez (ex.: "Com a Conversão"). */
  label: string;
}

export function getConversionBaton(
  status: string | null | undefined,
): ConversionBatonInfo {
  const key = resolveConversionQueueStatus(status);
  switch (key) {
    case "awaiting_homologation":
    case "homologation":
      return { holder: "implementation", label: "Com o Implantador" };
    case "approved":
    case "done":
    case "cancelled":
      return { holder: "finished", label: "Encerrada na Conversão" };
    default:
      return { holder: "conversion", label: "Com a Conversão" };
  }
}

/** Itens que pertencem ao trabalho ativo da equipe de Conversão (aba Fila). */
export function isConversionTeamWorkStatus(status: string | null | undefined): boolean {
  return getConversionBaton(status).holder === "conversion";
}

// ---------------------------------------------------------------------------
// Prazo da homologação: último dia útil antes do início da Implantação (Fase 1)
// ---------------------------------------------------------------------------

export type HomologationDeadlineTone = "none" | "ok" | "warning" | "danger" | "overdue";

export interface HomologationDeadlineInfo {
  deadline: Date | null;
  daysRemaining: number | null;
  tone: HomologationDeadlineTone;
  /** Ex.: "até 04/12 (Sex)", "vencido em 04/12" ou "Sem data de implantação". */
  label: string;
  textClass: string;
}

export const HOMOLOGATION_DEADLINE_TOOLTIP =
  "Prazo da homologação: último dia útil antes do início da Implantação (Fase 1)";

const DEADLINE_TONE_CLASS: Record<HomologationDeadlineTone, string> = {
  none: "text-muted-foreground",
  ok: "text-muted-foreground",
  warning: "text-amber-700 dark:text-amber-400",
  danger: "text-red-600 dark:text-red-400",
  overdue: "text-red-700 dark:text-red-400 font-semibold",
};

const WEEKDAY_SHORT_PT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;

const HOLIDAY_ISO_SET = new Set(WEEKDAY_HOLIDAYS_2026_2028.map((holiday) => holiday.date));

function toLocalIsoDate(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Normaliza a data de início para um Date local ao meio-dia (sem deslocamento de fuso).
 * "YYYY-MM-DD" é lido como data local; ISO com hora usa a data local do navegador (São Paulo).
 */
function normalizeStartDate(start: string | Date | null | undefined): Date | null {
  if (!start) return null;
  if (typeof start === "string") {
    const trimmed = start.trim();
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (dateOnly) {
      return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 12);
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 12);
  }
  if (Number.isNaN(start.getTime())) return null;
  return new Date(start.getFullYear(), start.getMonth(), start.getDate(), 12);
}

/**
 * Último dia útil antes da data informada: volta 1 dia e segue voltando enquanto
 * cair em sábado, domingo ou feriado nacional em dia útil. Mesma regra da função
 * SQL `public.conversion_homologation_deadline`.
 */
export function getLastBusinessDayBefore(
  start: string | Date | null | undefined,
): Date | null {
  const base = normalizeStartDate(start);
  if (!base) return null;
  const cursor = new Date(base);
  do {
    cursor.setDate(cursor.getDate() - 1);
  } while (
    cursor.getDay() === 0 ||
    cursor.getDay() === 6 ||
    HOLIDAY_ISO_SET.has(toLocalIsoDate(cursor))
  );
  return cursor;
}

/**
 * A homologação precisa estar aprovada até o último dia útil antes do início
 * da Implantação (Fase 1).
 */
export function getHomologationDeadline(
  deploymentDate: string | Date | null | undefined,
  nowMs: number = Date.now(),
): HomologationDeadlineInfo {
  const deadline = getLastBusinessDayBefore(deploymentDate ?? null);
  if (!deadline) {
    return {
      deadline: null,
      daysRemaining: null,
      tone: "none",
      label: "Sem data de implantação",
      textClass: DEADLINE_TONE_CLASS.none,
    };
  }

  const today = new Date(nowMs);
  today.setHours(12, 0, 0, 0);
  const target = new Date(deadline);
  target.setHours(12, 0, 0, 0);
  const daysRemaining = Math.round((target.getTime() - today.getTime()) / 86_400_000);

  let tone: HomologationDeadlineTone = "ok";
  if (daysRemaining < 0) tone = "overdue";
  else if (daysRemaining <= 6) tone = "danger";
  else if (daysRemaining <= 13) tone = "warning";

  const dd = String(target.getDate()).padStart(2, "0");
  const mm = String(target.getMonth() + 1).padStart(2, "0");
  const weekday = WEEKDAY_SHORT_PT[target.getDay()];

  return {
    deadline: target,
    daysRemaining,
    tone,
    label: daysRemaining < 0 ? `vencido em ${dd}/${mm}` : `até ${dd}/${mm} (${weekday})`,
    textClass: DEADLINE_TONE_CLASS[tone],
  };
}

// ---------------------------------------------------------------------------
// "Novas Conversões": pendentes cujo projeto já seguiu sem a Conversão
// ---------------------------------------------------------------------------

export type StalePendingReason = "paused" | "implementation_started";

export interface StalePendingCandidate {
  queueStatus: string;
  projectGlobalStatus?: string | null;
  projectImplementationStatus?: string | null;
  projectPostStatus?: string | null;
}

const STARTED_STAGE_STATUSES = new Set(["in-progress", "done"]);

/**
 * Itens `pending` cujo projeto está pausado (`global_status = 'blocked'`) ou cuja
 * Implantação/Pós-Implantação já começou saem da coluna "Novas Conversões" e das
 * contagens da Fila (vão para a aba Finalizadas, grupo "Fora da fila").
 */
export function getStalePendingReason(
  item: StalePendingCandidate,
): StalePendingReason | null {
  if (resolveConversionQueueStatus(item.queueStatus) !== "pending") return null;
  if (item.projectGlobalStatus === "blocked") return "paused";
  if (
    item.projectGlobalStatus === "done" ||
    STARTED_STAGE_STATUSES.has(item.projectImplementationStatus ?? "") ||
    STARTED_STAGE_STATUSES.has(item.projectPostStatus ?? "")
  ) {
    return "implementation_started";
  }
  return null;
}

export const STALE_PENDING_REASON_LABEL: Record<StalePendingReason, string> = {
  paused: "Projeto pausado",
  implementation_started: "Implantação já iniciada",
};

/** Itens que contam como trabalho ativo da Conversão (Fila): bastão na Conversão e não "fora da fila". */
export function isActiveConversionQueueItem(item: StalePendingCandidate): boolean {
  return (
    getConversionBaton(item.queueStatus).holder === "conversion" &&
    getStalePendingReason(item) === null
  );
}

// ---------------------------------------------------------------------------
// Aba Finalizadas: com pendência, fora da fila e 100% finalizadas
// ---------------------------------------------------------------------------

const OPEN_ISSUE_STATUSES = new Set(["open", "in_progress"]);

/** Conta pendências abertas (open / in_progress) por projeto. */
export function countOpenIssuesByProject(
  issues: Array<{ projectId: string | null | undefined; status: string }>,
): Record<string, number> {
  const counts: Record<string, number> = {};
  issues.forEach((issue) => {
    if (!issue.projectId || !OPEN_ISSUE_STATUSES.has(issue.status)) return;
    counts[issue.projectId] = (counts[issue.projectId] || 0) + 1;
  });
  return counts;
}

export interface FinishedGroups {
  /** Concluídas com pendência aberta (sempre visíveis no topo). */
  withIssues: ConversionQueueItem[];
  /** Pendentes cujo projeto pausou ou cuja Implantação já começou. */
  outOfQueue: Array<{ item: ConversionQueueItem; reason: StalePendingReason }>;
  /** Concluídas sem pendência aberta (seção retrátil). */
  finalized: ConversionQueueItem[];
}

function getFinishedCompletedTime(item: ConversionQueueItem): number {
  return (item.completedAt ?? item.updatedAt)?.getTime?.() || 0;
}

/** Separa os itens da aba Finalizadas nos três grupos. */
export function buildFinishedGroups(
  items: ConversionQueueItem[],
  openIssuesByProject: Record<string, number>,
): FinishedGroups {
  const withIssues: ConversionQueueItem[] = [];
  const outOfQueue: FinishedGroups["outOfQueue"] = [];
  const finalized: ConversionQueueItem[] = [];

  items.forEach((item) => {
    const status = resolveConversionQueueStatus(item.queueStatus);
    if (status === "done") {
      if ((openIssuesByProject[item.projectId] || 0) > 0) withIssues.push(item);
      else finalized.push(item);
      return;
    }
    const reason = getStalePendingReason(item);
    if (reason) outOfQueue.push({ item, reason });
  });

  const byCompletedDesc = (a: ConversionQueueItem, b: ConversionQueueItem) =>
    getFinishedCompletedTime(b) - getFinishedCompletedTime(a);
  withIssues.sort(byCompletedDesc);
  finalized.sort(byCompletedDesc);

  return { withIssues, outOfQueue, finalized };
}
