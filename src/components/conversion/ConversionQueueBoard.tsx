import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Cog,
  PlayCircle,
  Send,
  UserPlus,
} from "lucide-react";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import {
  findMatchingCatalogEngine,
  type EngineCatalogSummary,
} from "@/hooks/useConversionEngines";
import {
  CONVERSION_PRIORITY_META,
  computeSafeDaysElapsed,
  formatConversionPersonName,
  formatDateOnlyPtBr,
  getConversionInitials,
  getConversionQueueStatusMeta,
  isProjectClosedWithActiveConversion,
} from "@/utils/conversion-queue-status";
import { cn } from "@/lib/utils";

interface KanbanColumnDef {
  id: string;
  testId: string;
  filterKey: string;
  title: string;
  shortTitle: string;
  icon: React.ElementType;
  headerClass: string;
  dotClass: string;
  badgeClass: string;
  match: (item: ConversionQueueItem) => boolean;
}

const KANBAN_COLUMNS: KanbanColumnDef[] = [
  {
    id: "pending",
    testId: "conversion-kanban-column-pending",
    filterKey: "pending",
    title: "Aguardando",
    shortTitle: "Aguardando",
    icon: Clock,
    headerClass: "text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
    badgeClass:
      "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
    match: (item) => item.queueStatus === "pending",
  },
  {
    id: "in_progress",
    testId: "conversion-kanban-column-in-progress",
    filterKey: "in_progress",
    title: "Em Andamento",
    shortTitle: "Andamento",
    icon: PlayCircle,
    headerClass: "text-blue-700 dark:text-blue-300",
    dotClass: "bg-blue-500",
    badgeClass:
      "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
    match: (item) => item.queueStatus === "in_progress",
  },
  {
    id: "homologation",
    testId: "conversion-kanban-column-homologation",
    filterKey: "homologation",
    title: "Em Homologação",
    shortTitle: "Homologação",
    icon: Send,
    headerClass: "text-indigo-700 dark:text-indigo-300",
    dotClass: "bg-indigo-500",
    badgeClass:
      "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
    match: (item) =>
      item.queueStatus === "awaiting_homologation" ||
      item.queueStatus === "homologation",
  },
  {
    id: "homologation_issues",
    testId: "conversion-kanban-column-issues",
    filterKey: "homologation_issues",
    title: "Inconsistências",
    shortTitle: "Inconsist.",
    icon: AlertTriangle,
    headerClass: "text-red-700 dark:text-red-300",
    dotClass: "bg-red-500",
    badgeClass:
      "bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/20",
    match: (item) => item.queueStatus === "homologation_issues",
  },
  {
    id: "done",
    testId: "conversion-kanban-column-done",
    filterKey: "done",
    title: "Concluídas",
    shortTitle: "Concluídas",
    icon: CheckCircle2,
    headerClass: "text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
    badgeClass:
      "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
    match: (item) =>
      item.queueStatus === "done" || item.queueStatus === "approved",
  },
];

interface ConversionQueueBoardProps {
  items: ConversionQueueItem[];
  statusFilter: string;
  viewMode: "kanban" | "list";
  showCompleted: boolean;
  engineCatalog: EngineCatalogSummary[];
  canWrite: boolean;
  onSelectItem: (item: ConversionQueueItem) => void;
  onAssignToMe: (item: ConversionQueueItem) => Promise<void>;
  onOpenSendHomologation: (item: ConversionQueueItem) => void;
}

export function ConversionQueueBoard({
  items,
  statusFilter,
  viewMode,
  showCompleted,
  engineCatalog,
  canWrite,
  onSelectItem,
  onAssignToMe,
  onOpenSendHomologation,
}: ConversionQueueBoardProps) {
  const [mobileColumnId, setMobileColumnId] = useState<string>("pending");

  const isSingleColumn = statusFilter !== "all" && statusFilter !== "active";

  const visibleColumns = useMemo(() => {
    if (isSingleColumn) {
      return KANBAN_COLUMNS.filter(
        (col) =>
          col.filterKey === statusFilter ||
          (statusFilter === "awaiting_homologation" && col.id === "homologation"),
      );
    }
    if (statusFilter === "active" || !showCompleted) {
      return KANBAN_COLUMNS.filter((col) => col.id !== "done");
    }
    return KANBAN_COLUMNS;
  }, [isSingleColumn, statusFilter, showCompleted]);

  const activeMobileColumnId = visibleColumns.some((c) => c.id === mobileColumnId)
    ? mobileColumnId
    : (visibleColumns[0]?.id ?? "pending");

  const listItems = useMemo(() => {
    if (statusFilter === "done") {
      return items.filter(
        (item) => item.queueStatus === "done" || item.queueStatus === "approved",
      );
    }
    if (statusFilter === "active" || (statusFilter === "all" && !showCompleted)) {
      return items.filter(
        (item) => item.queueStatus !== "done" && item.queueStatus !== "approved",
      );
    }
    if (statusFilter === "all") return items;
    if (statusFilter === "homologation" || statusFilter === "awaiting_homologation") {
      return items.filter(
        (item) =>
          item.queueStatus === "awaiting_homologation" ||
          item.queueStatus === "homologation",
      );
    }
    return items.filter((item) => item.queueStatus === statusFilter);
  }, [items, statusFilter, showCompleted]);

  const renderCard = (item: ConversionQueueItem) => {
    const statusMeta = getConversionQueueStatusMeta(
      item.queueStatus,
      item.homologationStatus,
    );
    const priorityMeta =
      CONVERSION_PRIORITY_META[item.priority] || CONVERSION_PRIORITY_META[3];
    const matchedEngine = findMatchingCatalogEngine(
      engineCatalog,
      item.legacySystem,
      item.systemType,
    );
    const closedWithActive = isProjectClosedWithActiveConversion(
      item.projectGlobalStatus,
      item.projectConversionStatus,
      item.queueStatus,
    );
    const isResend =
      item.queueStatus === "homologation_issues" ||
      item.homologationStatus === "partially_approved";
    const isDone = item.queueStatus === "done" || item.queueStatus === "approved";

    const slaSourceDate =
      item.queueStatus === "awaiting_homologation" ||
      item.queueStatus === "homologation"
        ? item.homologationSentAt || item.sentAt
        : item.sentAt;
    const daysElapsed = computeSafeDaysElapsed(slaSourceDate);

    const isHomologationStage =
      item.queueStatus === "awaiting_homologation" ||
      item.queueStatus === "homologation";
    const responsibleRaw = isHomologationStage
      ? item.homologationAnalystName || item.assignedToName
      : item.assignedToName;
    const responsibleLabel = formatConversionPersonName(responsibleRaw);
    const initials = getConversionInitials(responsibleLabel);

    const hasAlerts =
      closedWithActive ||
      item.homologationStatus === "partially_approved" ||
      Boolean(item.engineStatus && item.engineStatus !== "engine_ready") ||
      Boolean(matchedEngine);

    const canShowAssign = canWrite && !item.assignedTo && item.queueStatus === "pending";
    const canShowHomologate = canWrite && (item.queueStatus === "in_progress" || isResend);

    return (
      <Card
        key={item.id}
        data-testid="conversion-queue-card"
        onClick={() => onSelectItem(item)}
        className={cn(
          "shrink-0 cursor-pointer min-w-0 overflow-hidden rounded-xl border border-border/70 border-l-[3px] bg-card text-card-foreground shadow-sm transition-all duration-150 hover:border-primary/40 hover:shadow-md",
          statusMeta.borderClass,
        )}
      >
        <CardContent className="space-y-2 p-2.5">
          {/* Topo: Prioridade + Rodada + SLA + Chamado Ellevo */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1">
              <Badge
                variant="outline"
                className={cn("h-5 px-1.5 text-[10px] font-medium", priorityMeta.badgeClass)}
              >
                {priorityMeta.label}
              </Badge>
              {item.currentRoundNumber ? (
                <Badge variant="secondary" className="h-5 px-1.5 text-[10px] font-semibold">
                  R#{item.currentRoundNumber}
                </Badge>
              ) : null}
              {!isDone && daysElapsed > 0 && (
                <span
                  className={cn(
                    "inline-flex h-5 items-center rounded-md px-1.5 text-[10px] font-medium tabular-nums",
                    daysElapsed > 10
                      ? "bg-red-500/10 text-red-700 dark:text-red-300"
                      : daysElapsed > 5
                        ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        : "bg-muted text-muted-foreground",
                  )}
                  title={`${daysElapsed} dias nesta fila`}
                >
                  {daysElapsed}d
                </span>
              )}
            </div>

            {item.ticketNumber && (
              <span onClick={(e) => e.stopPropagation()} className="shrink-0">
                <EllevoTicketLink
                  ticketNumber={item.ticketNumber}
                  showIcon={false}
                  className="inline-flex h-5 items-center rounded-md border border-border/60 bg-muted/60 px-1.5 font-mono text-[10px] font-medium hover:bg-muted"
                />
              </span>
            )}
          </div>

          {/* Título do cartório */}
          <h3 className="line-clamp-2 min-w-0 break-words text-[13px] font-semibold leading-snug text-foreground">
            {item.clientName || "Projeto"}
          </h3>

          {/* Trajeto de migração: Legado → Sistema Destino */}
          {(item.legacySystem || item.systemType) && (
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 rounded-lg bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground">
              {item.legacySystem && (
                <span className="max-w-[140px] truncate" title={item.legacySystem}>
                  {item.legacySystem}
                </span>
              )}
              {item.legacySystem && item.systemType && (
                <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground/70" />
              )}
              {item.systemType && (
                <span className="truncate font-semibold text-foreground/90">
                  {item.systemType}
                </span>
              )}
            </div>
          )}

          {/* Badges operacionais (somente quando existem) */}
          {hasAlerts && (
            <div className="flex flex-wrap gap-1">
              {closedWithActive && (
                <Badge
                  variant="outline"
                  className="h-auto border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-300"
                >
                  Projeto Finalizado · Conversão Ativa
                </Badge>
              )}

              {item.homologationStatus === "partially_approved" && (
                <Badge
                  variant="outline"
                  className="h-auto border-orange-200 bg-orange-50 px-1.5 py-0.5 text-[10px] font-medium text-orange-800 dark:border-orange-800/70 dark:bg-orange-950/30 dark:text-orange-300"
                >
                  Aprovada Parcialmente
                </Badge>
              )}

              {item.engineStatus && item.engineStatus !== "engine_ready" ? (
                <Badge
                  variant="outline"
                  className="h-auto gap-1 border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/30 dark:text-blue-300"
                >
                  <Cog className="h-2.5 w-2.5 animate-spin" />
                  Motor em desenv.
                </Badge>
              ) : matchedEngine ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "h-auto gap-1 px-1.5 py-0.5 text-[10px] font-medium",
                    matchedEngine.status === "finished"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/30 dark:text-emerald-300"
                      : "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/30 dark:text-blue-300",
                  )}
                >
                  <Cog className="h-2.5 w-2.5" />
                  {matchedEngine.status === "finished"
                    ? "Motor disponível"
                    : "Motor no catálogo"}
                </Badge>
              ) : null}
            </div>
          )}

          {/* Rodapé: Responsável + Data prevista */}
          <div className="flex items-center justify-between gap-2 border-t border-border/50 pt-1.5 text-[11px] text-muted-foreground">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold",
                  responsibleLabel
                    ? "bg-primary/15 text-primary"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {responsibleLabel ? initials : "—"}
              </span>
              <span className="truncate font-medium text-foreground/85">
                {responsibleLabel || "Sem analista"}
              </span>
            </div>

            {item.deploymentDate && (
              <span
                className="inline-flex shrink-0 items-center gap-1 tabular-nums text-[10px]"
                title="Previsão de implantação"
              >
                <Calendar className="h-3 w-3 text-muted-foreground/70" />
                {formatDateOnlyPtBr(item.deploymentDate)}
              </span>
            )}
          </div>

          {/* Ação rápida contextual */}
          {(canShowAssign || canShowHomologate) && (
            <div
              className="flex gap-1.5 pt-0.5"
              onClick={(e) => e.stopPropagation()}
            >
              {canShowAssign && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-8 flex-1 gap-1.5 px-2.5 text-xs font-medium"
                  onClick={() => onAssignToMe(item)}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Assumir
                </Button>
              )}
              {canShowHomologate && (
                <Button
                  type="button"
                  size="sm"
                  variant={isResend ? "default" : "outline"}
                  className={cn(
                    "h-8 flex-1 gap-1.5 px-2.5 text-xs font-medium",
                    isResend && "bg-indigo-600 text-white hover:bg-indigo-700",
                  )}
                  onClick={() => onOpenSendHomologation(item)}
                >
                  <Send className="h-3.5 w-3.5" />
                  {isResend
                    ? `Reenviar R#${(item.currentRoundNumber || 0) + 1}`
                    : "Homologar"}
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  if (viewMode === "list") {
    return (
      <div
        data-testid="conversion-list-view"
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border/60 bg-card/60"
      >
        {listItems.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center p-10 text-center text-sm text-muted-foreground">
            Nenhum item encontrado para os filtros aplicados.
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto">
            {/* Desktop / Tablet Table */}
            <div className="hidden md:block">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-muted/90 backdrop-blur-sm">
                  <TableRow>
                    <TableHead className="w-[30%] text-xs">Cartório / OS</TableHead>
                    <TableHead className="text-xs">Migração</TableHead>
                    <TableHead className="text-xs">Etapa & Rodada</TableHead>
                    <TableHead className="text-xs">Responsável</TableHead>
                    <TableHead className="text-xs">SLA / Implantação</TableHead>
                    <TableHead className="text-right text-xs">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listItems.map((item) => {
                    const statusMeta = getConversionQueueStatusMeta(
                      item.queueStatus,
                      item.homologationStatus,
                    );
                    const priorityMeta =
                      CONVERSION_PRIORITY_META[item.priority] || CONVERSION_PRIORITY_META[3];
                    const isResend =
                      item.queueStatus === "homologation_issues" ||
                      item.homologationStatus === "partially_approved";
                    const isDone =
                      item.queueStatus === "done" || item.queueStatus === "approved";
                    const daysElapsed = computeSafeDaysElapsed(
                      item.homologationSentAt || item.sentAt,
                    );
                    const responsible = formatConversionPersonName(
                      item.queueStatus === "awaiting_homologation" ||
                        item.queueStatus === "homologation"
                        ? item.homologationAnalystName || item.assignedToName
                        : item.assignedToName,
                    );

                    return (
                      <TableRow
                        key={item.id}
                        onClick={() => onSelectItem(item)}
                        className="cursor-pointer hover:bg-muted/40"
                      >
                        <TableCell className="align-middle">
                          <div className="min-w-0 space-y-1">
                            <p className="line-clamp-1 font-semibold text-foreground">
                              {item.clientName || "Projeto"}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {item.ticketNumber && (
                                <span onClick={(e) => e.stopPropagation()}>
                                  <EllevoTicketLink
                                    ticketNumber={item.ticketNumber}
                                    showIcon={false}
                                    className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]"
                                  />
                                </span>
                              )}
                              <Badge
                                variant="outline"
                                className={cn("h-5 px-1.5 text-[10px]", priorityMeta.badgeClass)}
                              >
                                {priorityMeta.label}
                              </Badge>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="align-middle text-xs text-muted-foreground">
                          <div className="flex items-center gap-1">
                            {item.legacySystem && (
                              <span className="max-w-[130px] truncate">
                                {item.legacySystem}
                              </span>
                            )}
                            {item.legacySystem && item.systemType && (
                              <ArrowRight className="h-3 w-3 shrink-0" />
                            )}
                            {item.systemType && (
                              <span className="font-medium text-foreground">
                                {item.systemType}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="align-middle">
                          <div className="flex flex-wrap items-center gap-1">
                            <Badge
                              variant="outline"
                              className={cn("text-[11px]", statusMeta.badgeClass)}
                            >
                              {statusMeta.label}
                            </Badge>
                            {item.currentRoundNumber ? (
                              <Badge variant="secondary" className="text-[10px]">
                                R#{item.currentRoundNumber}
                              </Badge>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="align-middle text-xs">
                          {responsible || (
                            <span className="text-muted-foreground">Sem analista</span>
                          )}
                        </TableCell>
                        <TableCell className="align-middle text-xs tabular-nums text-muted-foreground">
                          <div className="space-y-0.5">
                            {!isDone && <div>{daysElapsed}d na fila</div>}
                            {item.deploymentDate && (
                              <div className="text-[11px]">
                                Impl: {formatDateOnlyPtBr(item.deploymentDate)}
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell
                          className="text-right align-middle"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canWrite && !item.assignedTo && item.queueStatus === "pending" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                className="h-8 gap-1 text-xs"
                                onClick={() => onAssignToMe(item)}
                              >
                                <UserPlus className="h-3.5 w-3.5" />
                                Assumir
                              </Button>
                            )}
                            {canWrite && (item.queueStatus === "in_progress" || isResend) && (
                              <Button
                                type="button"
                                size="sm"
                                variant={isResend ? "default" : "outline"}
                                className="h-8 gap-1 text-xs"
                                onClick={() => onOpenSendHomologation(item)}
                              >
                                <Send className="h-3.5 w-3.5" />
                                {isResend ? "Reenviar" : "Homologar"}
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Mobile stacked cards */}
            <div className="flex flex-col gap-2.5 p-2.5 md:hidden">
              {listItems.map(renderCard)}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Modo Kanban de coluna única (quando uma etapa específica foi selecionada no filtro ou KPI)
  if (isSingleColumn) {
    const activeCol = visibleColumns[0];
    const colItems = activeCol ? items.filter(activeCol.match) : [];
    const Icon = activeCol?.icon || Clock;

    return (
      <div
        data-testid="conversion-mobile-kanban"
        data-filter-transition="smooth"
        className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border/60 bg-muted/20"
      >
        {activeCol && (
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border/50 bg-card/70 px-4 py-2.5">
            <div className={cn("flex items-center gap-2 text-xs font-semibold", activeCol.headerClass)}>
              <span className={cn("h-2 w-2 rounded-full", activeCol.dotClass)} />
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{activeCol.title}</span>
            </div>
            <Badge variant="outline" className={cn("h-5 px-2 text-[11px]", activeCol.badgeClass)}>
              {colItems.length}
            </Badge>
          </header>
        )}

        <div
          data-testid="conversion-kanban-lane"
          className="min-h-0 flex-1 overflow-y-auto p-3"
        >
          {colItems.length === 0 ? (
            <div className="flex h-40 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">
              Nenhum item nesta etapa
            </div>
          ) : (
            <div className="grid auto-rows-max grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {colItems.map(renderCard)}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Modo Kanban multi-colunas
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5">
      {/* Seletor de coluna por pílulas no mobile (< md) */}
      <div
        data-testid="conversion-mobile-stage-pills"
        className="flex shrink-0 gap-1.5 overflow-x-auto pb-0.5 md:hidden"
      >
        {visibleColumns.map((col) => {
          const count = items.filter(col.match).length;
          const isSelected = col.id === activeMobileColumnId;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => setMobileColumnId(col.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                isSelected
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border/60 bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <span className={cn("h-2 w-2 rounded-full", col.dotClass)} />
              <span>{col.shortTitle}</span>
              <span className="rounded-full bg-muted px-1.5 py-0 text-[10px] font-semibold">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Colunas com scroll vertical independente em cada raia e altura travada pelo viewport no desktop */}
      <div
        data-testid="conversion-mobile-kanban"
        data-filter-transition="smooth"
        className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 md:flex-row md:overflow-x-auto md:pb-1"
      >
        {visibleColumns.map((col) => {
          const colItems = items.filter(col.match);
          const Icon = col.icon;
          const isMobileActive = col.id === activeMobileColumnId;

          return (
            <section
              key={col.id}
              data-testid={col.testId}
              className={cn(
                "min-w-0 flex-col overflow-hidden rounded-xl border border-border/70 bg-muted/25 md:flex md:h-full md:min-h-0 md:w-[280px] md:shrink-0 xl:w-auto xl:min-w-[235px] xl:flex-1",
                isMobileActive ? "flex" : "hidden md:flex",
              )}
            >
              <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border/50 bg-card/75 px-3.5 py-2.5">
                <div className={cn("flex min-w-0 items-center gap-2 text-xs font-semibold", col.headerClass)}>
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", col.dotClass)} />
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{col.title}</span>
                </div>
                <Badge variant="outline" className={cn("h-5 px-2 text-[11px] font-semibold", col.badgeClass)}>
                  {colItems.length}
                </Badge>
              </header>

              <div
                data-testid="conversion-kanban-lane"
                className="min-h-0 flex-1 p-2.5 md:overflow-y-auto"
              >
                {colItems.length === 0 ? (
                  <div className="flex h-28 items-center justify-center rounded-lg border border-dashed border-border/60 px-3 text-center text-xs text-muted-foreground">
                    Nenhum item
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {colItems.map(renderCard)}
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
