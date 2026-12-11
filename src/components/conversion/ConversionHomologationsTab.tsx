import { useMemo, useState, type KeyboardEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import {
  computeSafeDaysElapsed,
  formatConversionPersonName,
  getHomologationDeadline,
  HOMOLOGATION_DEADLINE_TOOLTIP,
  type HomologationDeadlineInfo,
} from "@/utils/conversion-queue-status";
import { cn } from "@/lib/utils";

interface ConversionHomologationsTabProps {
  /** Todos os itens não-cancelados da fila (já filtrados por analista/busca/sistema). */
  items: ConversionQueueItem[];
  canWrite: boolean;
  onOpenDetails: (item: ConversionQueueItem) => void;
  onResendRound: (item: ConversionQueueItem) => void;
  /** Id do usuário logado: destaca as conversões dele com a etiqueta "Minha". */
  currentUserId?: string;
}

type LaneKey = "implementation" | "adjustments" | "approved";

const RECENT_APPROVED_WINDOW_DAYS = 30;
const DAY_MS = 86_400_000;

const LANE_META: Record<
  LaneKey,
  { title: string; baton: string; empty: string; borderClass: string; batonClass: string }
> = {
  implementation: {
    title: "Com o implantador",
    baton: "Vez do implantador",
    empty: "Nenhuma conversão com implantadores agora",
    borderClass: "border-l-violet-500",
    batonClass: "text-violet-700 dark:text-violet-300",
  },
  adjustments: {
    title: "Devolvidas para ajustes",
    baton: "Vez da Conversão",
    empty: "Nenhuma conversão devolvida para ajustes",
    borderClass: "border-l-red-500",
    batonClass: "text-red-700 dark:text-red-300",
  },
  approved: {
    title: "Aprovadas · prontas p/ virada",
    baton: "Pronta para a virada",
    empty: "Nenhuma homologação aprovada recentemente",
    borderClass: "border-l-emerald-500",
    batonClass: "text-emerald-700 dark:text-emerald-300",
  },
};

export const CONVERSION_PENDING_ROUND_ITEMS_COUNT_QUERY_KEY = [
  "conversionPendingRoundItemsCount",
] as const;

/** Contagem de apontamentos pendentes (conversion_round_items) por projeto. */
function usePendingRoundItemsCount() {
  return useQuery({
    queryKey: CONVERSION_PENDING_ROUND_ITEMS_COUNT_QUERY_KEY,
    staleTime: 30_000,
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await supabase
        .from("conversion_round_items")
        .select("project_id, status")
        .in("status", ["pending"]);
      if (error) throw error;
      const counts: Record<string, number> = {};
      ((data || []) as Array<{ project_id: string | null }>).forEach((row) => {
        if (!row.project_id) return;
        counts[row.project_id] = (counts[row.project_id] || 0) + 1;
      });
      return counts;
    },
  });
}

function getApprovalTime(item: ConversionQueueItem): number {
  return (item.completedAt ?? item.updatedAt)?.getTime?.() || 0;
}

function compareByDeadline(a: ConversionQueueItem, b: ConversionQueueItem): number {
  const dA = getHomologationDeadline(a.deploymentDate).deadline?.getTime();
  const dB = getHomologationDeadline(b.deploymentDate).deadline?.getTime();
  if (dA == null && dB == null) return 0;
  if (dA == null) return 1;
  if (dB == null) return -1;
  return dA - dB;
}

function getImplementationSubtext(item: ConversionQueueItem): string {
  const implementer = formatConversionPersonName(item.homologationAnalystName);
  if (item.queueStatus === "homologation") {
    return implementer ? `Homologando · ${implementer}` : "Homologando";
  }
  if (!item.homologationAnalyst) return "Aguardando implantador assumir";
  return `Vinculada a ${implementer || "implantador"}, não iniciada`;
}

export function ConversionHomologationsTab({
  items,
  canWrite,
  onOpenDetails,
  onResendRound,
  currentUserId,
}: ConversionHomologationsTabProps) {
  const [showHistory, setShowHistory] = useState(false);
  const { data: pendingCounts = {} } = usePendingRoundItemsCount();

  const lanes = useMemo(() => {
    const now = Date.now();
    const implementation: ConversionQueueItem[] = [];
    const adjustments: ConversionQueueItem[] = [];
    const approved: ConversionQueueItem[] = [];
    const history: ConversionQueueItem[] = [];

    items.forEach((item) => {
      switch (item.queueStatus) {
        case "awaiting_homologation":
        case "homologation":
          implementation.push(item);
          break;
        case "homologation_issues":
          adjustments.push(item);
          break;
        case "approved":
          approved.push(item);
          break;
        case "done":
          if (item.homologationStatus !== "approved") break;
          if (now - getApprovalTime(item) <= RECENT_APPROVED_WINDOW_DAYS * DAY_MS) {
            approved.push(item);
          } else {
            history.push(item);
          }
          break;
        default:
          break;
      }
    });

    implementation.sort(compareByDeadline);
    adjustments.sort(compareByDeadline);
    const byApprovalDesc = (a: ConversionQueueItem, b: ConversionQueueItem) =>
      getApprovalTime(b) - getApprovalTime(a);
    approved.sort(byApprovalDesc);
    history.sort(byApprovalDesc);

    return { implementation, adjustments, approved, history };
  }, [items]);

  const renderCard = (item: ConversionQueueItem, lane: LaneKey) => {
    const deadline = getHomologationDeadline(item.deploymentDate);
    const highlightDeadline =
      lane !== "approved" && (deadline.tone === "danger" || deadline.tone === "overdue");
    const roundNumber = item.currentRoundNumber || 0;
    const conversionName = formatConversionPersonName(item.assignedToName);
    const implementerName = formatConversionPersonName(item.homologationAnalystName);
    const sentDays = item.homologationSentAt
      ? computeSafeDaysElapsed(item.homologationSentAt)
      : null;
    const pendingCount = pendingCounts[item.projectId] || 0;
    const isPartial = item.homologationStatus === "partially_approved";
    const canResend = lane === "adjustments" && canWrite;
    const mine = Boolean(currentUserId) && item.assignedTo === currentUserId;

    const badges: Array<{ label: string; className: string }> = [];
    if (lane === "adjustments") {
      badges.push(
        isPartial
          ? {
              label: "Aprovada parcialmente",
              className:
                "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
            }
          : {
              label: "Devolvida para ajustes",
              className:
                "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300",
            },
      );
    }
    if (lane === "approved") {
      badges.push(
        item.queueStatus === "done"
          ? {
              label: "Concluída",
              className:
                "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
            }
          : {
              label: "Aprovada",
              className:
                "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
            },
      );
    }
    if (item.systemType) {
      badges.push({ label: item.systemType, className: "text-muted-foreground" });
    }

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.target !== event.currentTarget) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onOpenDetails(item);
      }
    };

    return (
      <div
        key={item.id}
        role="button"
        tabIndex={0}
        data-testid={`conversion-homologation-card-${item.id}`}
        data-mine={mine ? "true" : undefined}
        onClick={() => onOpenDetails(item)}
        onKeyDown={handleKeyDown}
        className={cn(
          "min-w-0 cursor-pointer space-y-1.5 rounded-xl border bg-card p-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          mine ? "border-l-2 border-l-primary" : cn("border-l-[3px]", LANE_META[lane].borderClass),
        )}
      >
        {badges.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            {badges.slice(0, 2).map((badge) => (
              <Badge
                key={badge.label}
                variant="outline"
                className={cn("px-1.5 py-0 text-[11px] font-medium", badge.className)}
              >
                {badge.label}
              </Badge>
            ))}
          </div>
        )}

        <h4 className="line-clamp-2 break-words text-sm font-semibold text-foreground">
          {item.clientName || "Cartório sem nome"}
        </h4>

        {roundNumber > 0 && (
          <p className="text-[11px] text-muted-foreground">
            R#{roundNumber}
            {item.lastHomologationScope ? ` · ${item.lastHomologationScope}` : ""}
          </p>
        )}

        {lane === "implementation" && (
          <p className="text-xs text-violet-700 dark:text-violet-300">
            {getImplementationSubtext(item)}
          </p>
        )}

        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            Conversão: {conversionName || "não atribuída"}
            {mine && (
              <span
                data-testid="conversion-mine-tag"
                className="rounded bg-primary/10 px-1 text-[10px] font-medium leading-4 text-primary"
              >
                Minha
              </span>
            )}
          </span>
          {lane !== "implementation" && implementerName && (
            <span>Implantador: {implementerName}</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
          {sentDays !== null && <span>Enviada há {sentDays}d</span>}
          {lane === "approved" ? (
            <ApprovedSince item={item} />
          ) : (
            <DeadlineLabel deadline={deadline} highlight={highlightDeadline} />
          )}
          {lane === "adjustments" && pendingCount > 0 && (
            <span className="font-medium text-red-700 dark:text-red-300">
              {pendingCount} {pendingCount === 1 ? "apontamento" : "apontamentos"}
            </span>
          )}
        </div>

        {canResend && (
          <div className="pt-1">
            <Button
              type="button"
              size="sm"
              className="h-10 gap-1.5 text-xs sm:h-8"
              onClick={(event) => {
                event.stopPropagation();
                onResendRound(item);
              }}
            >
              <Send className="h-3.5 w-3.5" />
              Reenviar R#{roundNumber + 1}
            </Button>
          </div>
        )}
      </div>
    );
  };

  const renderLane = (lane: LaneKey, laneItems: ConversionQueueItem[]) => {
    const meta = LANE_META[lane];
    const historyItems = lane === "approved" ? lanes.history : [];
    return (
      <section
        data-testid={`conversion-homologation-lane-${lane}`}
        className="flex min-w-0 flex-col gap-2 rounded-xl border bg-muted/20 p-2.5"
      >
        <header className="flex items-baseline justify-between gap-2 px-0.5">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground">
              {meta.title}{" "}
              <span className="font-normal text-muted-foreground">({laneItems.length})</span>
            </h3>
            <p className={cn("text-[11px]", meta.batonClass)}>{meta.baton}</p>
          </div>
        </header>

        {laneItems.length === 0 ? (
          <p className="px-0.5 py-3 text-xs text-muted-foreground">{meta.empty}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {laneItems.map((item) => renderCard(item, lane))}
          </div>
        )}

        {historyItems.length > 0 && (
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-10 justify-start px-1 text-xs text-muted-foreground sm:h-8"
              onClick={() => setShowHistory((prev) => !prev)}
            >
              {showHistory
                ? "Ocultar histórico"
                : `Mostrar histórico (${historyItems.length})`}
            </Button>
            {showHistory && historyItems.map((item) => renderCard(item, lane))}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-2.5 pb-4" data-testid="conversion-homologations-tab">
      <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
        <span>Conversão envia</span>
        <ArrowRight className="h-3 w-3" aria-hidden="true" />
        <span>Implantador homologa</span>
        <ArrowRight className="h-3 w-3" aria-hidden="true" />
        <span>Aprovada ou devolvida para ajustes</span>
      </p>

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
        {renderLane("implementation", lanes.implementation)}
        {renderLane("adjustments", lanes.adjustments)}
        {renderLane("approved", lanes.approved)}
      </div>
    </div>
  );
}

function DeadlineLabel({
  deadline,
  highlight,
}: {
  deadline: HomologationDeadlineInfo;
  highlight: boolean;
}) {
  return (
    <span
      className={cn(deadline.textClass, highlight && "font-semibold")}
      title={HOMOLOGATION_DEADLINE_TOOLTIP}
    >
      {deadline.deadline ? `Prazo ${deadline.label}` : deadline.label}
    </span>
  );
}

function ApprovedSince({ item }: { item: ConversionQueueItem }) {
  const ref = item.completedAt ?? item.updatedAt;
  if (!ref) return null;
  const days = computeSafeDaysElapsed(ref);
  return <span>Aprovada há {days}d</span>;
}
