import { useMemo } from "react";
import { Layers, UserRound, UserX } from "lucide-react";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import {
  formatConversionPersonName,
  getConversionBaton,
  getConversionInitials,
  getStalePendingReason,
} from "@/utils/conversion-queue-status";
import { cn } from "@/lib/utils";

/** Filtro por responsável: fila geral, sem responsável ou id do analista (assignedTo). */
export type ConversionAssigneeFilter = "all" | "unassigned" | (string & {});

export interface ConversionTeamMember {
  id: string;
  name: string;
}

interface ConversionTeamBarProps {
  /** Itens não cancelados da fila (base para a carga de cada pessoa). */
  items: ConversionQueueItem[];
  /** Membros da equipe de Conversão (área "conversion"). */
  members: ConversionTeamMember[];
  currentUserId: string;
  value: ConversionAssigneeFilter;
  onChange: (value: ConversionAssigneeFilter) => void;
  /** Usuário logado é da equipe de Conversão (mostra o atalho "Minha fila"). */
  isConversionMember?: boolean;
}

interface WorkloadStats {
  waiting: number;
  inProgress: number;
  withImplementer: number;
}

const EMPTY_STATS: WorkloadStats = {
  waiting: 0,
  inProgress: 0,
  withImplementer: 0,
};

function accumulate(
  stats: WorkloadStats,
  item: ConversionQueueItem,
): WorkloadStats {
  const baton = getConversionBaton(item.queueStatus);
  if (baton.holder === "implementation") {
    return { ...stats, withImplementer: stats.withImplementer + 1 };
  }
  if (baton.holder !== "conversion") return stats;
  // Pendentes com projeto pausado ou Implantação iniciada ficam fora da Fila
  if (getStalePendingReason(item)) return stats;
  if (item.queueStatus === "pending") {
    return { ...stats, waiting: stats.waiting + 1 };
  }
  return { ...stats, inProgress: stats.inProgress + 1 };
}

interface StatPart {
  value: number;
  short: string;
  full: string;
}

function describeStats(
  stats: WorkloadStats,
  includeWaiting: boolean,
): StatPart[] {
  const parts: StatPart[] = [];
  if (includeWaiting || stats.waiting > 0) {
    parts.push({
      value: stats.waiting,
      short: "novas",
      full: "novas conversões",
    });
  }
  parts.push({
    value: stats.inProgress,
    short: "andam.",
    full: "em andamento",
  });
  parts.push({
    value: stats.withImplementer,
    short: "implant.",
    full: "c/ implantador",
  });
  return parts;
}

interface TeamCardDef {
  key: ConversionAssigneeFilter;
  name: string;
  stats: WorkloadStats;
  kind: "all" | "person" | "unassigned";
  isCurrentUser?: boolean;
}

export function ConversionTeamBar({
  items,
  members,
  currentUserId,
  value,
  onChange,
  isConversionMember = false,
}: ConversionTeamBarProps) {
  const cards = useMemo<TeamCardDef[]>(() => {
    const activeItems = items.filter(
      (item) => getConversionBaton(item.queueStatus).holder !== "finished",
    );

    const general = activeItems.reduce(accumulate, EMPTY_STATS);
    const unassigned = activeItems
      .filter((item) => !item.assignedTo)
      .reduce(accumulate, EMPTY_STATS);

    // Membros oficiais + qualquer responsável presente na fila que não esteja na lista
    const people = new Map<string, string>();
    members.forEach((member) => people.set(member.id, member.name));
    activeItems.forEach((item) => {
      if (item.assignedTo && !people.has(item.assignedTo)) {
        people.set(item.assignedTo, item.assignedToName || "Analista");
      }
    });
    // Garante o card do analista selecionado via URL, mesmo sem itens ativos
    if (value !== "all" && value !== "unassigned" && !people.has(value)) {
      const fromHistory = items.find((item) => item.assignedTo === value);
      people.set(value, fromHistory?.assignedToName || "Analista");
    }

    const personCards: TeamCardDef[] = Array.from(people.entries())
      .map(([id, name]) => ({
        key: id,
        name: formatConversionPersonName(name) || "Analista",
        stats: activeItems
          .filter((item) => item.assignedTo === id)
          .reduce(accumulate, EMPTY_STATS),
        kind: "person" as const,
        isCurrentUser: Boolean(currentUserId) && id === currentUserId,
      }))
      .sort((a, b) => {
        if (a.isCurrentUser !== b.isCurrentUser)
          return a.isCurrentUser ? -1 : 1;
        return a.name.localeCompare(b.name, "pt-BR");
      });

    return [
      { key: "all", name: "Fila geral", stats: general, kind: "all" },
      ...personCards,
      {
        key: "unassigned",
        name: "Sem responsável",
        stats: unassigned,
        kind: "unassigned",
      },
    ];
  }, [items, members, currentUserId, value]);

  const isWide = cards.length > 4;
  const showMyQueueShortcut =
    isConversionMember && Boolean(currentUserId) && value !== currentUserId;

  return (
    <div className="flex shrink-0 flex-col gap-1.5">
      <div
        data-testid="conversion-team-bar"
        role="group"
        aria-label="Filtrar por responsável"
        className={cn(
          "grid shrink-0 grid-cols-2 gap-2",
          isWide ? "sm:flex sm:overflow-x-auto sm:pb-0.5" : "sm:grid-cols-4",
        )}
      >
        {cards.map((card) => {
          const isActive = value === card.key;
          const unassignedAlert =
            card.kind === "unassigned" &&
            card.stats.waiting + card.stats.inProgress > 0;
          const parts = describeStats(card.stats, card.kind !== "person");
          const fullLine = parts
            .map((part) => `${part.value} ${part.full}`)
            .join(" · ");

          return (
            <button
              key={card.key}
              type="button"
              data-testid="conversion-team-card"
              data-assignee={card.key}
              aria-pressed={isActive}
              title={`${card.name}: ${fullLine}`}
              onClick={() =>
                onChange(isActive && card.key !== "all" ? "all" : card.key)
              }
              className={cn(
                "flex min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors",
                isWide && "sm:min-w-[200px] sm:flex-1",
                isActive
                  ? "border-primary/60 bg-primary/5 ring-1 ring-primary/40"
                  : card.isCurrentUser
                    ? "border-primary bg-card ring-1 ring-primary/30 hover:bg-primary/5"
                    : unassignedAlert
                      ? "border-amber-500/30 bg-amber-500/5 hover:bg-amber-500/10"
                      : "border-border/70 bg-card hover:bg-muted/40",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold",
                  card.kind === "all" && "bg-primary/10 text-primary",
                  card.kind === "person" &&
                    (card.isCurrentUser
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-foreground/80"),
                  card.kind === "unassigned" &&
                    (unassignedAlert
                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      : "bg-muted text-muted-foreground"),
                )}
              >
                {card.kind === "all" ? (
                  <Layers className="h-4 w-4" />
                ) : card.kind === "unassigned" ? (
                  <UserX className="h-4 w-4" />
                ) : (
                  getConversionInitials(card.name)
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-xs font-semibold text-foreground">
                    {card.name}
                  </span>
                  {card.isCurrentUser && (
                    <span
                      data-testid="conversion-team-card-you"
                      className="shrink-0 rounded bg-primary/10 px-1 text-[10px] font-medium leading-4 text-primary"
                    >
                      Você
                    </span>
                  )}
                </span>
                <span className="sr-only">{fullLine}</span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0 text-[11px] leading-4",
                    unassignedAlert
                      ? "text-amber-700 dark:text-amber-400"
                      : "text-muted-foreground",
                  )}
                >
                  {parts.map((part) => (
                    <span key={part.full} className="whitespace-nowrap">
                      <span className="font-semibold tabular-nums text-foreground/90">
                        {part.value}
                      </span>{" "}
                      {part.short}
                    </span>
                  ))}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {showMyQueueShortcut && (
        <button
          type="button"
          data-testid="conversion-my-queue-shortcut"
          onClick={() => onChange(currentUserId)}
          className="inline-flex items-center gap-1 self-start text-[11px] font-medium text-primary transition-colors hover:text-primary/80"
        >
          <UserRound className="h-3 w-3" />
          Minha fila
        </button>
      )}
    </div>
  );
}
