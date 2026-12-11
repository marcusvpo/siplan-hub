import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import {
  Clock,
  PlayCircle,
  Send,
  AlertTriangle,
  CheckCircle2,
  UserPlus,
  Cog,
  Calendar,
} from "lucide-react";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import {
  findMatchingCatalogEngine,
  type EngineCatalogSummary,
} from "@/hooks/useConversionEngines";
import {
  CONVERSION_PRIORITY_META,
  formatDateOnlyPtBr,
  getConversionQueueStatusMeta,
  isProjectClosedWithActiveConversion,
} from "@/utils/conversion-queue-status";
import { cn } from "@/lib/utils";

interface KanbanColumnDef {
  id: string;
  testId: string;
  filterKey: string;
  title: string;
  icon: React.ElementType;
  headerClass: string;
  match: (item: ConversionQueueItem) => boolean;
}

const KANBAN_COLUMNS: KanbanColumnDef[] = [
  {
    id: "pending",
    testId: "conversion-kanban-column-pending",
    filterKey: "pending",
    title: "Aguardando",
    icon: Clock,
    headerClass: "text-amber-700 dark:text-amber-300",
    match: (item) => item.queueStatus === "pending",
  },
  {
    id: "in_progress",
    testId: "conversion-kanban-column-in-progress",
    filterKey: "in_progress",
    title: "Em Andamento",
    icon: PlayCircle,
    headerClass: "text-blue-700 dark:text-blue-300",
    match: (item) => item.queueStatus === "in_progress",
  },
  {
    id: "homologation",
    testId: "conversion-kanban-column-homologation",
    filterKey: "homologation",
    title: "Em Homologação",
    icon: Send,
    headerClass: "text-indigo-700 dark:text-indigo-300",
    match: (item) =>
      item.queueStatus === "awaiting_homologation" ||
      item.queueStatus === "homologation",
  },
  {
    id: "homologation_issues",
    testId: "conversion-kanban-column-issues",
    filterKey: "homologation_issues",
    title: "Inconsistências",
    icon: AlertTriangle,
    headerClass: "text-red-700 dark:text-red-300",
    match: (item) => item.queueStatus === "homologation_issues",
  },
  {
    id: "done",
    testId: "conversion-kanban-column-done",
    filterKey: "done",
    title: "Concluídas",
    icon: CheckCircle2,
    headerClass: "text-emerald-700 dark:text-emerald-300",
    match: (item) =>
      item.queueStatus === "done" || item.queueStatus === "approved",
  },
];

interface ConversionQueueBoardProps {
  items: ConversionQueueItem[];
  statusFilter: string;
  engineCatalog: EngineCatalogSummary[];
  canWrite: boolean;
  onSelectItem: (item: ConversionQueueItem) => void;
  onAssignToMe: (item: ConversionQueueItem) => Promise<void>;
  onOpenSendHomologation: (item: ConversionQueueItem) => void;
}

export function ConversionQueueBoard({
  items,
  statusFilter,
  engineCatalog,
  canWrite,
  onSelectItem,
  onAssignToMe,
  onOpenSendHomologation,
}: ConversionQueueBoardProps) {
  const isSingleColumn = statusFilter !== "all" && statusFilter !== "active";

  return (
    <div
      data-testid="conversion-mobile-kanban"
      data-filter-transition="smooth"
      className={cn(
        "grid min-w-0 gap-2 transition-all duration-200 xl:min-h-0 xl:flex-1",
        isSingleColumn
          ? "grid-cols-1 xl:grid-cols-1"
          : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 xl:items-stretch",
      )}
    >
      {KANBAN_COLUMNS.map((col) => {
        const colItems = items.filter(col.match);
        const isVisible =
          statusFilter === "all" ||
          (statusFilter === "active" && col.id !== "done") ||
          statusFilter === col.filterKey ||
          (statusFilter === "awaiting_homologation" && col.id === "homologation");

        const Icon = col.icon;

        return (
          <section
            key={col.id}
            data-testid={col.testId}
            className={cn(
              "min-w-0 flex-col rounded-lg border bg-muted/20 p-2 xl:min-h-0",
              isVisible ? "flex xl:flex" : "hidden",
            )}
          >
            <header className="mb-2 flex items-center justify-between gap-2 px-1">
              <div className={cn("flex min-w-0 items-center gap-1.5 text-xs font-semibold", col.headerClass)}>
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{col.title}</span>
              </div>
              <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                {colItems.length}
              </Badge>
            </header>

            <div
              data-testid="conversion-kanban-lane"
              className={cn(
                "grid min-w-0 grid-cols-1 content-start gap-1.5 xl:flex-1 xl:overflow-y-auto xl:pr-0.5",
                isSingleColumn && "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
              )}
            >
              {!isVisible ? null : colItems.length === 0 ? (
                <div className="rounded-md border border-dashed py-6 text-center text-[11px] text-muted-foreground">
                  Nenhum item
                </div>
              ) : (
                colItems.map((item) => {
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

                  return (
                    <Card
                      key={item.id}
                      data-testid="conversion-queue-card"
                      onClick={() => onSelectItem(item)}
                      className={cn(
                        "cursor-pointer min-w-0 overflow-hidden border-l-[3px] border-border bg-card text-card-foreground transition-shadow hover:shadow-md",
                        statusMeta.borderClass,
                      )}
                    >
                      <CardContent className="space-y-1.5 p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <Badge
                            variant="outline"
                            className={cn("h-4 px-1 text-[10px]", priorityMeta.badgeClass)}
                          >
                            {priorityMeta.label}
                          </Badge>
                          <div className="flex items-center gap-1">
                            {item.currentRoundNumber ? (
                              <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                                R#{item.currentRoundNumber}
                              </Badge>
                            ) : null}
                            {item.ticketNumber && (
                              <span onClick={(e) => e.stopPropagation()}>
                                <EllevoTicketLink
                                  ticketNumber={item.ticketNumber}
                                  showIcon={false}
                                  className="rounded bg-muted px-1 py-0.5 font-mono text-[10px]"
                                />
                              </span>
                            )}
                          </div>
                        </div>

                        <h3 className="line-clamp-2 min-w-0 break-words text-xs font-semibold leading-4 text-foreground">
                          {item.clientName || "Projeto"}
                        </h3>

                        <div className="flex flex-wrap items-center gap-1 text-[10px] text-muted-foreground">
                          {item.systemType && (
                            <span className="truncate font-medium text-foreground/80">
                              {item.systemType}
                            </span>
                          )}
                          {item.legacySystem && (
                            <span className="truncate">← {item.legacySystem}</span>
                          )}
                        </div>

                        {/* Badges operacionais: projeto encerrado + motor */}
                        <div className="flex flex-wrap gap-1">
                          {closedWithActive && (
                            <Badge
                              variant="outline"
                              className="h-auto border-amber-300 bg-amber-50 px-1 py-0 text-[9px] text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                            >
                              Projeto Finalizado · Conversão Ativa
                            </Badge>
                          )}

                          {item.homologationStatus === "partially_approved" && (
                            <Badge
                              variant="outline"
                              className="h-auto border-orange-200 bg-orange-50 px-1 py-0 text-[9px] text-orange-800 dark:border-orange-800 dark:bg-orange-950/30 dark:text-orange-300"
                            >
                              Aprovada Parcialmente
                            </Badge>
                          )}

                          {item.engineStatus && item.engineStatus !== "engine_ready" ? (
                            <Badge
                              variant="outline"
                              className="h-auto gap-0.5 border-blue-200 bg-blue-50 px-1 py-0 text-[9px] text-blue-700 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-300"
                            >
                              <Cog className="h-2.5 w-2.5 animate-spin" />
                              Motor em desenv.
                            </Badge>
                          ) : matchedEngine ? (
                            <Badge
                              variant="outline"
                              className={cn(
                                "h-auto gap-0.5 px-1 py-0 text-[9px]",
                                matchedEngine.status === "finished"
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
                                  : "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-300",
                              )}
                            >
                              <Cog className="h-2.5 w-2.5" />
                              {matchedEngine.status === "finished"
                                ? "Motor disponível"
                                : "Motor no catálogo"}
                            </Badge>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1 border-t pt-1.5 text-[10px] text-muted-foreground">
                          <span className="truncate">
                            {item.assignedToName || "Sem analista"}
                          </span>
                          {item.deploymentDate && (
                            <span className="inline-flex shrink-0 items-center gap-0.5">
                              <Calendar className="h-2.5 w-2.5" />
                              {formatDateOnlyPtBr(item.deploymentDate)}
                            </span>
                          )}
                        </div>

                        {/* Ações rápidas */}
                        {canWrite && (
                          <div
                            className="flex flex-wrap gap-1 pt-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {!item.assignedTo && item.queueStatus === "pending" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                className="h-8 flex-1 gap-1 px-2 text-[11px] sm:h-7"
                                onClick={() => onAssignToMe(item)}
                              >
                                <UserPlus className="h-3 w-3" />
                                Assumir
                              </Button>
                            )}
                            {(item.queueStatus === "in_progress" || isResend) && (
                              <Button
                                type="button"
                                size="sm"
                                variant={isResend ? "default" : "outline"}
                                className={cn(
                                  "h-8 flex-1 gap-1 px-2 text-[11px] sm:h-7",
                                  isResend && "bg-indigo-600 text-white hover:bg-indigo-700",
                                )}
                                onClick={() => onOpenSendHomologation(item)}
                              >
                                <Send className="h-3 w-3" />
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
                })
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
