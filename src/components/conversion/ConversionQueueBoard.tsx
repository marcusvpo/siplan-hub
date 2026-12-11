import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import { ArrowRight, Check, ChevronDown, Send, UserPlus } from "lucide-react";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import {
  CONVERSION_PRIORITY_META,
  CONVERSION_WORK_STAGES,
  computeSafeDaysElapsed,
  formatConversionPersonName,
  formatDateOnlyPtBr,
  getConversionInitials,
  getConversionQueueStatusMeta,
  getConversionWorkStageLabel,
  getHomologationDeadline,
  HOMOLOGATION_DEADLINE_TOOLTIP,
  isActiveConversionQueueItem,
  isProjectClosedWithActiveConversion,
  normalizeConversionWorkStage,
  type ConversionWorkStage,
} from "@/utils/conversion-queue-status";
import { cn } from "@/lib/utils";

type ColumnId = "pending" | "in_progress";

interface KanbanColumnDef {
  id: ColumnId;
  testId: string;
  title: string;
  headerClass: string;
  dotClass: string;
  match: (item: ConversionQueueItem) => boolean;
}

const KANBAN_COLUMNS: KanbanColumnDef[] = [
  {
    id: "pending",
    testId: "conversion-kanban-column-pending",
    title: "Novas Conversões",
    headerClass: "text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
    match: (item) => item.queueStatus === "pending",
  },
  {
    id: "in_progress",
    testId: "conversion-kanban-column-in-progress",
    title: "Em andamento",
    headerClass: "text-blue-700 dark:text-blue-300",
    dotClass: "bg-blue-500",
    match: (item) =>
      item.queueStatus === "in_progress" || item.queueStatus === "homologation_issues",
  },
];

const ENGINE_PENDING_STATUSES = new Set(["pending_engine", "engine_in_development"]);

function isReturnedItem(item: ConversionQueueItem): boolean {
  return item.queueStatus === "homologation_issues";
}

/**
 * Devolvidas primeiro; na Fila geral, as do usuário logado vêm em seguida
 * (só em "Em andamento"); o restante mantém a ordem da fila (prioridade + chegada).
 */
function sortColumnItems(
  items: ConversionQueueItem[],
  mineFirstUserId: string | null,
): ConversionQueueItem[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const ra = isReturnedItem(a.item) ? 0 : 1;
      const rb = isReturnedItem(b.item) ? 0 : 1;
      if (ra !== rb) return ra - rb;
      if (mineFirstUserId) {
        const ma = a.item.assignedTo === mineFirstUserId ? 0 : 1;
        const mb = b.item.assignedTo === mineFirstUserId ? 0 : 1;
        if (ma !== mb) return ma - mb;
      }
      return a.index - b.index;
    })
    .map(({ item }) => item);
}

function getReturnedLabel(item: ConversionQueueItem): string | null {
  if (!isReturnedItem(item)) return null;
  if (item.homologationStatus === "partially_approved") return "Aprovada parcialmente";
  return item.currentRoundNumber
    ? `Devolvida na R#${item.currentRoundNumber}`
    : "Devolvida para ajustes";
}

function getSendLabel(item: ConversionQueueItem): string {
  const round = item.currentRoundNumber || 0;
  return round > 0 ? `Reenviar R#${round + 1}` : "Enviar p/ homologação";
}

function formatShortDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const formatted = formatDateOnlyPtBr(value, "");
  return formatted ? formatted.slice(0, 5) : null;
}

interface ConversionQueueBoardProps {
  /** Itens já filtrados (responsável, busca, sistema). O board mostra só os da vez da Conversão. */
  items: ConversionQueueItem[];
  viewMode: "kanban" | "list";
  canWrite: boolean;
  onSelectItem: (item: ConversionQueueItem) => void;
  onAssignToMe: (item: ConversionQueueItem) => Promise<void>;
  onOpenSendHomologation: (item: ConversionQueueItem) => void;
  onUpdateWorkStage: (
    item: ConversionQueueItem,
    stage: ConversionWorkStage | null,
  ) => void | Promise<void>;
  /** Id do usuário logado: destaca os cards dele com a etiqueta "Minha". */
  currentUserId?: string;
  /** Fila geral selecionada: ordena as do usuário primeiro em "Em andamento". */
  isGeneralView?: boolean;
}

function MineTag() {
  return (
    <span
      data-testid="conversion-mine-tag"
      className="shrink-0 rounded bg-primary/10 px-1 text-[10px] font-medium leading-4 text-primary"
    >
      Minha
    </span>
  );
}

export function ConversionQueueBoard({
  items,
  viewMode,
  canWrite,
  onSelectItem,
  onAssignToMe,
  onOpenSendHomologation,
  onUpdateWorkStage,
  currentUserId,
  isGeneralView = false,
}: ConversionQueueBoardProps) {
  const [mobileColumnId, setMobileColumnId] = useState<ColumnId>("pending");

  const teamItems = useMemo(
    () => items.filter((item) => isActiveConversionQueueItem(item)),
    [items],
  );

  const isMine = (item: ConversionQueueItem) =>
    Boolean(currentUserId) && item.assignedTo === currentUserId;

  const columns = useMemo(
    () =>
      KANBAN_COLUMNS.map((col) => ({
        ...col,
        items: sortColumnItems(
          teamItems.filter(col.match),
          isGeneralView && col.id === "in_progress" && currentUserId ? currentUserId : null,
        ),
      })),
    [teamItems, isGeneralView, currentUserId],
  );

  const listItems = useMemo(
    () => [...columns[1].items, ...columns[0].items],
    [columns],
  );

  const renderWorkStageChip = (item: ConversionQueueItem) => {
    if (item.queueStatus !== "in_progress") return null;
    const currentStage = normalizeConversionWorkStage(item.workStage);
    const stageLabel = getConversionWorkStageLabel(currentStage);

    if (!canWrite) {
      if (!stageLabel) return null;
      return (
        <span className="inline-flex h-6 items-center rounded-md bg-blue-500/10 px-2 text-[11px] font-medium text-blue-700 dark:text-blue-300">
          {stageLabel}
        </span>
      );
    }

    return (
      <div onClick={(e) => e.stopPropagation()} className="inline-flex">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Etapa da conversão: ${stageLabel || "não definida"}`}
              className={cn(
                "inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors",
                stageLabel
                  ? "bg-blue-500/10 text-blue-700 hover:bg-blue-500/15 dark:text-blue-300"
                  : "border border-dashed border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {stageLabel || "Definir etapa"}
              <ChevronDown className="h-3 w-3 opacity-70" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
              Etapa da conversão
            </DropdownMenuLabel>
            {CONVERSION_WORK_STAGES.map((stage) => (
              <DropdownMenuItem
                key={stage.key}
                className="gap-2 text-xs"
                onSelect={() => {
                  if (stage.key !== currentStage) void onUpdateWorkStage(item, stage.key);
                }}
              >
                <Check
                  className={cn(
                    "h-3.5 w-3.5",
                    stage.key === currentStage ? "opacity-100" : "opacity-0",
                  )}
                />
                {stage.label}
              </DropdownMenuItem>
            ))}
            {currentStage && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="gap-2 text-xs text-muted-foreground"
                  onSelect={() => void onUpdateWorkStage(item, null)}
                >
                  <span className="h-3.5 w-3.5" />
                  Limpar etapa
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  };

  const renderAction = (item: ConversionQueueItem, compact = false) => {
    if (!canWrite) return null;
    if (item.queueStatus === "pending") {
      return (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className={cn("gap-1.5 px-2.5 text-xs font-medium", compact ? "h-7" : "h-8 w-full")}
          onClick={(e) => {
            e.stopPropagation();
            void onAssignToMe(item);
          }}
        >
          <UserPlus className="h-3.5 w-3.5" />
          Assumir
        </Button>
      );
    }
    if (item.queueStatus === "in_progress" || item.queueStatus === "homologation_issues") {
      const isResend = (item.currentRoundNumber || 0) > 0;
      return (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className={cn(
            "gap-1.5 px-2.5 text-xs font-medium",
            compact ? "h-7" : "h-8 w-full",
            isResend &&
              "border-indigo-500/40 text-indigo-700 hover:bg-indigo-500/10 dark:text-indigo-300",
          )}
          onClick={(e) => {
            e.stopPropagation();
            onOpenSendHomologation(item);
          }}
        >
          <Send className="h-3.5 w-3.5" />
          {getSendLabel(item)}
        </Button>
      );
    }
    return null;
  };

  const renderDeadline = (item: ConversionQueueItem) => {
    const implementationDate = formatShortDate(item.deploymentDate);
    if (!implementationDate) {
      return <span className="text-muted-foreground/80">Sem data de implantação</span>;
    }
    const deadline = getHomologationDeadline(item.deploymentDate);
    return (
      <span className="tabular-nums">
        Implantação {implementationDate}
        <span className="text-muted-foreground/60"> · </span>
        <span className={deadline.textClass} title={HOMOLOGATION_DEADLINE_TOOLTIP}>
          prazo {deadline.label}
        </span>
      </span>
    );
  };

  const renderCard = (item: ConversionQueueItem) => {
    const statusMeta = getConversionQueueStatusMeta(
      item.queueStatus,
      item.homologationStatus,
    );
    const priorityMeta =
      item.priority === 1 || item.priority === 2
        ? CONVERSION_PRIORITY_META[item.priority]
        : null;
    const enginePending = Boolean(
      item.engineStatus && ENGINE_PENDING_STATUSES.has(item.engineStatus),
    );
    const closedWithActive = isProjectClosedWithActiveConversion(
      item.projectGlobalStatus,
      item.projectConversionStatus,
      item.queueStatus,
    );
    const returnedLabel = getReturnedLabel(item);
    const responsible = formatConversionPersonName(item.assignedToName);
    const daysInQueue = computeSafeDaysElapsed(item.sentAt);
    const action = renderAction(item, true);
    const stageChip = renderWorkStageChip(item);
    const mine = isMine(item);

    return (
      <article
        key={item.id}
        data-testid="conversion-queue-card"
        data-mine={mine ? "true" : undefined}
        tabIndex={0}
        aria-label={`Abrir detalhes: ${item.clientName || "Projeto"}`}
        onClick={() => onSelectItem(item)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelectItem(item);
          }
        }}
        className={cn(
          "shrink-0 min-w-0 cursor-pointer space-y-2 overflow-hidden rounded-xl border border-border/70 bg-card p-3 text-card-foreground transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          mine ? "border-l-2 border-l-primary" : cn("border-l-[3px]", statusMeta.borderClass),
        )}
      >
        {(returnedLabel || priorityMeta || enginePending) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {returnedLabel && (
              <span className="text-[11px] font-medium text-red-600 dark:text-red-400">
                {returnedLabel}
              </span>
            )}
            {priorityMeta && (
              <Badge
                variant="outline"
                className={cn("h-5 px-1.5 text-[10px] font-medium", priorityMeta.badgeClass)}
              >
                {priorityMeta.label}
              </Badge>
            )}
            {enginePending && (
              <Badge
                variant="outline"
                className="h-5 px-1.5 text-[10px] font-medium text-muted-foreground"
              >
                Motor pendente
              </Badge>
            )}
          </div>
        )}

        <div className="min-w-0 space-y-0.5">
          <h3 className="line-clamp-2 min-w-0 break-words text-sm font-semibold leading-snug text-foreground">
            {item.clientName || "Projeto"}
          </h3>
          {(item.legacySystem || item.systemType) && (
            <p className="flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground">
              {item.legacySystem && (
                <span className="min-w-0 truncate" title={item.legacySystem}>
                  {item.legacySystem}
                </span>
              )}
              {item.legacySystem && item.systemType && (
                <ArrowRight className="h-3 w-3 shrink-0 opacity-70" />
              )}
              {item.systemType && (
                <span className="min-w-0 truncate font-medium text-foreground/80" title={item.systemType}>
                  {item.systemType}
                </span>
              )}
            </p>
          )}
          {closedWithActive && (
            <p className="text-[11px] text-amber-700 dark:text-amber-400">Projeto finalizado</p>
          )}
        </div>

        {stageChip}

        <div className="space-y-1 border-t border-border/50 pt-2 text-[11px] text-muted-foreground">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold",
                  responsible ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                )}
              >
                {responsible ? getConversionInitials(responsible) : "—"}
              </span>
              <span className={cn("truncate", responsible && "font-medium text-foreground/85")}>
                {responsible || "Sem responsável"}
              </span>
              {mine && <MineTag />}
            </div>
            <span className="shrink-0 tabular-nums" title="Dias desde a entrada na fila">
              {daysInQueue}d na fila
            </span>
          </div>
          <div className="flex min-h-8 items-center justify-between gap-2">
            <div className="min-w-0 truncate">{renderDeadline(item)}</div>
            {action && (
              <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                {action}
              </div>
            )}
          </div>
        </div>
      </article>
    );
  };

  const emptyState = (message: string) => (
    <div className="flex h-28 items-center justify-center rounded-lg border border-dashed border-border/60 px-3 text-center text-xs text-muted-foreground">
      {message}
    </div>
  );

  if (viewMode === "list") {
    return (
      <div
        data-testid="conversion-list-view"
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card"
      >
        {listItems.length === 0 ? (
          <div className="flex flex-1 items-center justify-center p-10 text-center text-xs text-muted-foreground">
            Nenhuma conversão com a equipe para os filtros aplicados.
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto">
            <div className="hidden md:block">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-muted/80 backdrop-blur-sm">
                  <TableRow>
                    <TableHead className="w-[30%] text-xs">Cartório / Nº Chamado</TableHead>
                    <TableHead className="text-xs">Migração</TableHead>
                    <TableHead className="text-xs">Etapa</TableHead>
                    <TableHead className="text-xs">Responsável</TableHead>
                    <TableHead className="text-xs">Implantação / prazo</TableHead>
                    <TableHead className="text-right text-xs">Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listItems.map((item) => {
                    const returnedLabel = getReturnedLabel(item);
                    const responsible = formatConversionPersonName(item.assignedToName);
                    const stageLabel =
                      item.queueStatus === "pending"
                        ? "Nova conversão"
                        : returnedLabel ||
                          getConversionWorkStageLabel(item.workStage) ||
                          "Em andamento";

                    return (
                      <TableRow
                        key={item.id}
                        onClick={() => onSelectItem(item)}
                        className="cursor-pointer hover:bg-muted/40"
                      >
                        <TableCell className="py-2 align-middle">
                          <p className="line-clamp-1 text-xs font-semibold text-foreground">
                            {item.clientName || "Projeto"}
                          </p>
                          {item.ticketNumber && (
                            <span
                              onClick={(e) => e.stopPropagation()}
                              className="text-[11px] text-muted-foreground"
                            >
                              <EllevoTicketLink
                                ticketNumber={item.ticketNumber}
                                showIcon={false}
                                className="font-mono text-[11px]"
                              />
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="py-2 align-middle text-[11px] text-muted-foreground">
                          <span className="flex items-center gap-1">
                            {item.legacySystem && (
                              <span className="max-w-[130px] truncate">{item.legacySystem}</span>
                            )}
                            {item.legacySystem && item.systemType && (
                              <ArrowRight className="h-3 w-3 shrink-0" />
                            )}
                            {item.systemType && (
                              <span className="font-medium text-foreground/80">
                                {item.systemType}
                              </span>
                            )}
                          </span>
                        </TableCell>
                        <TableCell className="py-2 align-middle">
                          <span
                            className={cn(
                              "text-xs",
                              returnedLabel
                                ? "font-medium text-red-600 dark:text-red-400"
                                : item.queueStatus === "pending"
                                  ? "text-amber-700 dark:text-amber-400"
                                  : "text-blue-700 dark:text-blue-300",
                            )}
                          >
                            {stageLabel}
                          </span>
                        </TableCell>
                        <TableCell className="py-2 align-middle text-xs">
                          <span className="inline-flex items-center gap-1.5">
                            {responsible || (
                              <span className="text-muted-foreground">Sem responsável</span>
                            )}
                            {isMine(item) && <MineTag />}
                          </span>
                        </TableCell>
                        <TableCell className="py-2 align-middle text-[11px] text-muted-foreground">
                          {renderDeadline(item)}
                        </TableCell>
                        <TableCell
                          className="py-2 text-right align-middle"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {renderAction(item, true)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="flex flex-col gap-2.5 p-2.5 md:hidden">
              {listItems.map(renderCard)}
            </div>
          </div>
        )}
      </div>
    );
  }

  const activeMobileColumnId = mobileColumnId;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5">
      {/* Seletor de coluna por pílulas no mobile (< md) */}
      <div
        data-testid="conversion-mobile-stage-pills"
        className="flex shrink-0 gap-1.5 overflow-x-auto pb-0.5 md:hidden"
      >
        {columns.map((col) => {
          const isSelected = col.id === activeMobileColumnId;
          return (
            <button
              key={col.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setMobileColumnId(col.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                isSelected
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border/60 bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <span className={cn("h-2 w-2 rounded-full", col.dotClass)} />
              <span>{col.title}</span>
              <span className="rounded-full bg-muted px-1.5 text-[10px] font-semibold">
                {col.items.length}
              </span>
            </button>
          );
        })}
      </div>

      <div
        data-testid="conversion-mobile-kanban"
        className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 md:flex-row"
      >
        {columns.map((col) => {
          const isMobileActive = col.id === activeMobileColumnId;
          return (
            <section
              key={col.id}
              data-testid={col.testId}
              className={cn(
                "min-w-0 flex-col overflow-hidden rounded-xl border bg-muted/20 md:flex md:h-full md:min-h-0 md:flex-1",
                isMobileActive ? "flex" : "hidden md:flex",
              )}
            >
              <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border/50 px-3 py-2">
                <div className={cn("flex min-w-0 items-center gap-2 text-sm font-semibold", col.headerClass)}>
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", col.dotClass)} />
                  <span className="truncate">{col.title}</span>
                </div>
                <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                  {col.items.length}
                </span>
              </header>

              <div
                data-testid="conversion-kanban-lane"
                className="min-h-0 flex-1 p-2.5 md:overflow-y-auto"
              >
                {col.items.length === 0 ? (
                  emptyState(
                    col.id === "pending"
                      ? "Nenhuma conversão nova"
                      : "Nenhuma conversão em andamento",
                  )
                ) : (
                  <div className="grid auto-rows-max grid-cols-1 gap-2.5 2xl:grid-cols-2">
                    {col.items.map(renderCard)}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
