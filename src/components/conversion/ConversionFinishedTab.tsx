import { useMemo, useState, type KeyboardEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, ChevronDown, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import { useConversionIssues } from "@/hooks/useConversionIssues";
import {
  buildFinishedGroups,
  countOpenIssuesByProject,
  formatConversionPersonName,
  formatDateOnlyPtBr,
  resolveConversionQueueStatus,
  STALE_PENDING_REASON_LABEL,
} from "@/utils/conversion-queue-status";
import { cn } from "@/lib/utils";
import { ConversionIssueFormDialog } from "./ConversionIssueFormDialog";

const PAGE_SIZE = 20;

interface ConversionFinishedTabProps {
  /** Itens não cancelados, já filtrados por analista, busca e sistema. */
  items: ConversionQueueItem[];
  canWrite: boolean;
  currentUserId?: string;
  onOpenDetails: (item: ConversionQueueItem) => void;
}

export function ConversionFinishedTab({
  items,
  canWrite,
  currentUserId,
  onOpenDetails,
}: ConversionFinishedTabProps) {
  const queryClient = useQueryClient();
  const { issues = [] } = useConversionIssues();
  const [finalizedOpen, setFinalizedOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [issueTarget, setIssueTarget] = useState<ConversionQueueItem | null>(null);

  const openIssuesByProject = useMemo(() => countOpenIssuesByProject(issues), [issues]);
  const groups = useMemo(
    () => buildFinishedGroups(items, openIssuesByProject),
    [items, openIssuesByProject],
  );

  const visibleFinalized = groups.finalized.slice(0, visibleCount);
  const remaining = groups.finalized.length - visibleFinalized.length;

  const renderCard = (
    item: ConversionQueueItem,
    tag: { label: string; className: string } | null,
  ) => {
    const mine = Boolean(currentUserId) && item.assignedTo === currentUserId;
    const responsible = formatConversionPersonName(item.assignedToName);
    const isDone = resolveConversionQueueStatus(item.queueStatus) === "done";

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
        data-testid="conversion-finished-card"
        data-item-id={item.id}
        data-mine={mine ? "true" : undefined}
        onClick={() => onOpenDetails(item)}
        onKeyDown={handleKeyDown}
        className={cn(
          "flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-xl border bg-card p-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          mine && "border-l-2 border-l-primary",
        )}
      >
        {tag && (
          <span
            className={cn(
              "self-start rounded px-1.5 text-[11px] font-medium leading-5",
              tag.className,
            )}
          >
            {tag.label}
          </span>
        )}

        <h4 className="line-clamp-2 break-words text-sm font-semibold text-foreground">
          {item.clientName || "Cartório sem nome"}
        </h4>

        {(item.legacySystem || item.systemType) && (
          <p className="flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground">
            {item.legacySystem && <span className="min-w-0 truncate">{item.legacySystem}</span>}
            {item.legacySystem && item.systemType && (
              <ArrowRight className="h-3 w-3 shrink-0 opacity-70" />
            )}
            {item.systemType && (
              <span className="min-w-0 truncate font-medium text-foreground/80">
                {item.systemType}
              </span>
            )}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            {responsible || "Sem responsável"}
            {mine && (
              <span className="rounded bg-primary/10 px-1 text-[10px] font-medium leading-4 text-primary">
                Minha
              </span>
            )}
          </span>
          {isDone && item.completedAt && (
            <span>Concluída em {formatDateOnlyPtBr(item.completedAt)}</span>
          )}
        </div>

        {canWrite && (
          <div className="pt-0.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
              onClick={(event) => {
                event.stopPropagation();
                setIssueTarget(item);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar pendência
            </Button>
          </div>
        )}
      </div>
    );
  };

  const hasTopGroups = groups.withIssues.length > 0 || groups.outOfQueue.length > 0;

  return (
    <div className="space-y-3 pb-4" data-testid="conversion-finished-tab">
      {groups.withIssues.length > 0 && (
        <section data-testid="conversion-finished-with-issues" className="space-y-2">
          <h3 className="text-sm font-semibold text-foreground">
            Finalizadas com pendência{" "}
            <span className="font-normal text-muted-foreground">
              ({groups.withIssues.length})
            </span>
          </h3>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {groups.withIssues.map((item) =>
              renderCard(item, {
                label: `Pendência · ${openIssuesByProject[item.projectId] || 0}`,
                className:
                  "bg-amber-500/10 text-amber-800 dark:text-amber-300",
              }),
            )}
          </div>
        </section>
      )}

      {groups.outOfQueue.length > 0 && (
        <section data-testid="conversion-finished-out-of-queue" className="space-y-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Fora da fila{" "}
              <span className="font-normal text-muted-foreground">
                ({groups.outOfQueue.length})
              </span>
            </h3>
            <p className="text-[11px] text-muted-foreground">
              Ainda pendentes na Conversão, mas o projeto pausou ou a Implantação já começou.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {groups.outOfQueue.map(({ item, reason }) =>
              renderCard(item, {
                label: STALE_PENDING_REASON_LABEL[reason],
                className: "bg-muted text-muted-foreground",
              }),
            )}
          </div>
        </section>
      )}

      {!hasTopGroups && (
        <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
          Nenhuma conversão finalizada com pendência aberta.
        </p>
      )}

      <section data-testid="conversion-finished-collapsible" className="space-y-2">
        <button
          type="button"
          aria-expanded={finalizedOpen}
          onClick={() => setFinalizedOpen((prev) => !prev)}
          className="flex w-full items-center justify-between rounded-xl border border-dashed border-emerald-500/30 bg-emerald-500/5 p-2.5 text-emerald-800 transition-colors hover:bg-emerald-500/10 dark:text-emerald-300"
        >
          <span className="flex items-center gap-2 text-xs font-semibold">
            <CheckCircle2 className="h-4 w-4" />
            100% finalizadas ({groups.finalized.length})
          </span>
          {finalizedOpen ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
        </button>

        {finalizedOpen && (
          <div data-testid="conversion-finished-finalized-list" className="space-y-2">
            {groups.finalized.length === 0 ? (
              <p className="py-3 text-center text-xs text-muted-foreground">
                Nenhuma conversão 100% finalizada nesta visualização.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                {visibleFinalized.map((item) => renderCard(item, null))}
              </div>
            )}
            {remaining > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 w-full text-xs text-muted-foreground"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
              >
                Mostrar mais ({remaining})
              </Button>
            )}
          </div>
        )}
      </section>

      {issueTarget && (
        <ConversionIssueFormDialog
          open={Boolean(issueTarget)}
          onOpenChange={(open) => {
            if (!open) setIssueTarget(null);
          }}
          projectId={issueTarget.projectId}
          projectName={issueTarget.clientName}
          queueId={issueTarget.id}
          defaultAssigneeId={issueTarget.assignedTo}
          onCreated={() => {
            void queryClient.invalidateQueries({ queryKey: ["conversionIssues"] });
            void queryClient.invalidateQueries({ queryKey: ["conversionQueue"] });
          }}
        />
      )}
    </div>
  );
}
