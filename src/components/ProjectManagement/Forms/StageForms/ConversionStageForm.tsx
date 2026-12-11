import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ConversionStageV2, StageStatus } from "@/types/ProjectV2";
import { Label } from "@/components/ui/label";
import { SafeDateInput } from "@/components/ui/safe-date-input";
import { ConversionQueueItem } from "@/hooks/useConversionQueue";
import { useConversionIssues } from "@/hooks/useConversionIssues";
import { usePermissions } from "@/hooks/usePermissions";
import {
  HOMOLOGATION_ROUND_STATUS_META,
  formatConversionPersonName,
  formatDateOnlyPtBr,
  getConversionQueueStatusMeta,
  getConversionWorkStageLabel,
  getHomologationDeadline,
  normalizeProjectHomologationStatus,
} from "@/utils/conversion-queue-status";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RefreshCw, CheckCircle2, Calendar, Send, ExternalLink, X, Link2 } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { AutocompleteInput } from "@/components/ui/autocomplete-input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { StatusType } from "./types";

interface ConversionStageFormProps {
  stage: ConversionStageV2;
  canEditProjects: boolean;
  isInConversionQueue: boolean;
  sendingToConversion: boolean;
  queueLoading?: boolean;
  conversionItem: ConversionQueueItem | undefined;
  projectId: string;
  systemType?: string;
  onUpdate: (updates: Partial<ConversionStageV2>) => void;
  onSendToConversion: (priority: number) => void;
  onRemoveFromQueue: (itemId: string, projectId: string) => Promise<boolean>;
}

export function ConversionStageForm({
  stage,
  canEditProjects,
  isInConversionQueue,
  sendingToConversion,
  queueLoading = false,
  conversionItem,
  projectId,
  systemType,
  onUpdate,
  onSendToConversion,
  onRemoveFromQueue,
}: ConversionStageFormProps) {
  const [selectedPriority, setSelectedPriority] = useState<number>(3); // 3: Normal, 2: Média, 1: Alta
  const { hasPermission } = usePermissions();
  const canDeleteQueue = hasPermission("conversion_home", "delete");
  const { issues: projectIssues = [] } = useConversionIssues(projectId);
  const openIssuesCount = projectIssues.filter(
    (issue) => issue.status === "open" || issue.status === "in_progress",
  ).length;
  const queueStatusMeta = conversionItem
    ? getConversionQueueStatusMeta(
        conversionItem.queueStatus,
        conversionItem.homologationStatus,
      )
    : null;
  const normalizedHomologationStatus =
    normalizeProjectHomologationStatus(stage.homologationStatus) || "";
  // Com item na fila, os campos de homologação passam a ser mantidos pelo banco
  // (trigger de sincronização Conversão → Etapa 3) e ficam somente leitura.
  const isSyncedFromConversion = Boolean(conversionItem);
  const workStageLabel = getConversionWorkStageLabel(conversionItem?.workStage);
  const roundNumber = conversionItem?.currentRoundNumber ?? 0;
  const rawRoundStatus =
    conversionItem?.homologationStatus || stage.homologationWorkflowStatus || null;
  const roundStatusLabel = rawRoundStatus
    ? (HOMOLOGATION_ROUND_STATUS_META as Record<string, { label: string } | undefined>)[
        rawRoundStatus
      ]?.label ?? null
    : null;
  const homologationResponsibleName = formatConversionPersonName(
    stage.homologationResponsible || conversionItem?.homologationAnalystName,
  );
  const implantadorLabel =
    homologationResponsibleName ||
    (roundNumber > 0
      ? `Todos implantadores do sistema ${systemType || conversionItem?.systemType || ""}`.trim()
      : "—");
  const homologationDeadline = getHomologationDeadline(conversionItem?.deploymentDate);
  const canRemoveQueueItem =
    Boolean(conversionItem) &&
    (canDeleteQueue || (canEditProjects && Boolean(conversionItem?.assignedTo)));

  return (
    <>
      <div className="col-span-full mb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant={isInConversionQueue ? "outline" : "default"}
                size="sm"
                disabled={queueLoading || sendingToConversion || isInConversionQueue || !canEditProjects}
                className={cn(
                  "w-full md:w-auto font-bold shadow-sm h-8 text-xs",
                  isInConversionQueue
                    ? "border-primary/30 text-primary hover:bg-primary/5"
                    : "bg-primary hover:bg-primary/90 text-primary-foreground",
                )}
              >
                {queueLoading && !isInConversionQueue ? (
                  <>
                    <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Verificando fila...
                  </>
                ) : isInConversionQueue ? (
                  <>
                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                    Na Fila de Conversão
                  </>
                ) : (
                  <>
                    <Send className="mr-1.5 h-3.5 w-3.5" />
                    {sendingToConversion
                      ? "Enviando..."
                      : "Enviar para Conversão"}
                  </>
                )}
              </Button>
            </AlertDialogTrigger>
            {!isInConversionQueue && (
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Enviar para Conversão</AlertDialogTitle>
                  <div className="space-y-4 text-sm text-muted-foreground mt-2">
                    <p>
                      Deseja enviar este projeto para a fila de conversão? A
                      equipe de conversão será notificada e o projeto aparecerá no
                      dashboard deles.
                    </p>
                    <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                      <Label className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">
                        Defina a Prioridade da Conversão:
                      </Label>
                      <Select
                        value={selectedPriority.toString()}
                        onValueChange={(val) => setSelectedPriority(Number(val))}
                      >
                        <SelectTrigger className="w-full h-8 border text-xs">
                          <SelectValue placeholder="Selecione a prioridade..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="3">💤 Normal</SelectItem>
                          <SelectItem value="2">⚡ Média</SelectItem>
                          <SelectItem value="1">🚨 Alta</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </AlertDialogHeader>
                <AlertDialogFooter className="mt-4">
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={() => onSendToConversion(selectedPriority)}>
                    Confirmar Envio
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            )}
          </AlertDialog>

          {isInConversionQueue && conversionItem && canRemoveQueueItem && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 w-8 p-0 border-red-200 text-red-500 hover:bg-red-50 hover:text-red-600 hover:border-red-300 transition-colors"
                  title="Remover da fila de conversão"
                  aria-label="Remover da fila de conversão"
                  onClick={(e) => e.stopPropagation()}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                <AlertDialogHeader>
                  <AlertDialogTitle>Remover da fila de conversão?</AlertDialogTitle>
                  <AlertDialogDescription>
                    O projeto será retirado da fila e o estágio volta para "A fazer".
                    Você pode reenviá-lo depois, se necessário.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-red-600 hover:bg-red-700"
                    onClick={async () => {
                      const success = await onRemoveFromQueue(
                        conversionItem.id,
                        projectId,
                      );
                      if (success) {
                        onUpdate({
                          sentAt: undefined,
                          status: "todo" as StageStatus,
                          homologationStatus: undefined,
                          homologationResponsible: undefined,
                        });
                      }
                    }}
                  >
                    Remover
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>

        {conversionItem && queueStatusMeta ? (
          <section
            aria-label="Resumo da Conversão"
            data-testid="conversion-summary"
            className="mt-2.5 rounded-lg border border-border bg-muted/30 px-3 py-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                Resumo da Conversão
              </span>
              <Link
                to={`/conversion/atividades?projectId=${projectId}`}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
              >
                <ExternalLink className="h-3 w-3" />
                Abrir na Conversão
              </Link>
            </div>
            <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
              <SummaryRow label="Status da fila">
                <Badge variant="outline" className={cn("text-[11px]", queueStatusMeta.badgeClass)}>
                  {queueStatusMeta.label}
                </Badge>
              </SummaryRow>
              <SummaryRow label="Analista">
                {formatConversionPersonName(conversionItem.assignedToName) || "Não atribuído"}
              </SummaryRow>
              {workStageLabel && <SummaryRow label="Subetapa">{workStageLabel}</SummaryRow>}
              <SummaryRow label="Homologação">
                {roundNumber > 0
                  ? `Rodada #${roundNumber}${roundStatusLabel ? ` · ${roundStatusLabel}` : ""}`
                  : "Nenhuma rodada enviada"}
              </SummaryRow>
              <SummaryRow label="Implantador">{implantadorLabel}</SummaryRow>
              <SummaryRow label="Prazo da homologação">
                <span className={homologationDeadline.textClass}>{homologationDeadline.label}</span>
              </SummaryRow>
              <SummaryRow label="Pendências abertas">
                {openIssuesCount > 0 ? (
                  <Link
                    to={`/conversion/atividades?tab=issues&projectId=${projectId}`}
                    className="font-semibold text-amber-700 hover:underline dark:text-amber-400"
                  >
                    {openIssuesCount}
                  </Link>
                ) : (
                  "0"
                )}
              </SummaryRow>
            </dl>
          </section>
        ) : openIssuesCount > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Link
              to={`/conversion/atividades?tab=issues&projectId=${projectId}`}
              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
            >
              {openIssuesCount}{" "}
              {openIssuesCount === 1
                ? "pendência de conversão aberta"
                : "pendências de conversão abertas"}
            </Link>
          </div>
        ) : null}
      </div>

      <div className="space-y-2.5">
        <SyncedFieldLabel
          icon={<RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />}
          synced={isSyncedFromConversion}
        >
          Status Homologação
        </SyncedFieldLabel>
        {isSyncedFromConversion ? (
          <ReadOnlyValue testId="homologation-status-readonly">
            {normalizedHomologationStatus ? (
              <span className="flex items-center gap-2">
                <span
                  className={cn(
                    "h-2.5 w-2.5 rounded-full",
                    HOMOLOGATION_STATUS_DOT[normalizedHomologationStatus] ?? "bg-gray-500",
                  )}
                />
                {normalizedHomologationStatus}
              </span>
            ) : (
              <span className="text-muted-foreground">Sem homologação</span>
            )}
          </ReadOnlyValue>
        ) : (
          <Select
            value={normalizedHomologationStatus}
            onValueChange={(v) =>
              onUpdate({ homologationStatus: v as StatusType })
            }
          >
            <SelectTrigger
              aria-label="Status Homologação"
              className="h-9 border border-input bg-background text-xs font-medium text-foreground hover:bg-neutral-50/50 dark:hover:bg-neutral-900/50 transition-all duration-200"
            >
              <SelectValue placeholder="Selecione..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Adequado" className="text-green-600 dark:text-emerald-400 font-medium">
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-2.5 rounded-full bg-green-500" />
                  Adequado
                </div>
              </SelectItem>
              <SelectItem
                value="Parcialmente Adequado"
                className="text-orange-600 dark:text-orange-400 font-medium"
              >
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-2.5 rounded-full bg-orange-500" />
                  Parcialmente Adequado
                </div>
              </SelectItem>
              <SelectItem value="Inadequado" className="text-red-600 dark:text-red-400 font-medium">
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-2.5 rounded-full bg-red-500" />
                  Inadequado
                </div>
              </SelectItem>
              <SelectItem
                value="Aguardando Adequação"
                className="text-gray-600 dark:text-neutral-400 font-medium"
              >
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-2.5 rounded-full bg-gray-500" />
                  Aguardando Adequação
                </div>
              </SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>
      <div className="space-y-2.5">
        <SyncedFieldLabel
          icon={<CheckCircle2 className="h-3.5 w-3.5 text-muted-foreground" />}
          synced={isSyncedFromConversion}
        >
          Responsável Homolog.
        </SyncedFieldLabel>
        {isSyncedFromConversion ? (
          <ReadOnlyValue testId="homologation-responsible-readonly">
            {implantadorLabel}
          </ReadOnlyValue>
        ) : (
          <AutocompleteInput
            value={stage.homologationResponsible || ""}
            onChange={(v) =>
              onUpdate({ homologationResponsible: v })
            }
            stageContext={{ role: "homologation", systemType }}
            className="h-9 border border-input bg-background text-foreground hover:bg-neutral-50/50 dark:hover:bg-neutral-900/50 focus-visible:ring-1 focus-visible:ring-ring text-xs"
          />
        )}
      </div>

      <div className="space-y-2.5">
        <SyncedFieldLabel
          icon={<Calendar className="h-3.5 w-3.5 text-muted-foreground" />}
          synced={isSyncedFromConversion}
        >
          Prazo da homologação
        </SyncedFieldLabel>
        {isSyncedFromConversion ? (
          <ReadOnlyValue testId="homologation-deadline-readonly">
            {formatDateOnlyPtBr(stage.homologationDate ?? stage.homologationFinishedAt, "Sem prazo definido")}
          </ReadOnlyValue>
        ) : (
          <SafeDateInput
            aria-label="Prazo da homologação"
            value={stage.homologationDate ?? stage.homologationFinishedAt}
            onDateChange={(date) =>
              onUpdate({ homologationDate: date, homologationFinishedAt: date })
            }
            className="h-9 border border-input bg-background text-foreground hover:bg-neutral-50/50 dark:hover:bg-neutral-900/50 focus-visible:ring-1 focus-visible:ring-ring font-medium text-xs"
          />
        )}
      </div>
    </>
  );
}

const HOMOLOGATION_STATUS_DOT: Record<string, string> = {
  Adequado: "bg-green-500",
  "Parcialmente Adequado": "bg-orange-500",
  Inadequado: "bg-red-500",
  "Aguardando Adequação": "bg-gray-500",
};

function SummaryRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline gap-1.5">
      <dt className="shrink-0 text-muted-foreground">{label}:</dt>
      <dd className="min-w-0 truncate font-medium text-foreground">{children}</dd>
    </div>
  );
}

function SyncedFieldLabel({
  icon,
  synced,
  children,
}: {
  icon: ReactNode;
  synced: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
        {icon}
        {children}
      </Label>
      {synced && (
        <TooltipProvider delayDuration={200}>
          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={0} className="inline-flex cursor-help rounded-md">
                <Badge
                  variant="outline"
                  className="h-5 gap-1 px-1.5 text-[10px] font-medium text-muted-foreground"
                >
                  <Link2 className="h-3 w-3" />
                  Sincronizado da Conversão
                </Badge>
              </span>
            </TooltipTrigger>
            <TooltipContent className="max-w-[240px] text-xs">
              Atualizado automaticamente pela Gestão de Conversão e pela Homologação
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}
    </div>
  );
}

function ReadOnlyValue({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <div
      data-testid={testId}
      aria-readonly="true"
      className="flex h-9 items-center rounded-md border border-dashed border-input bg-muted/40 px-3 text-xs font-medium text-foreground"
    >
      <span className="truncate">{children}</span>
    </div>
  );
}
