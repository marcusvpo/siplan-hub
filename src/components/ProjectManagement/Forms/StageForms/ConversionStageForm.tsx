import { useState } from "react";
import { Link } from "react-router-dom";
import { ConversionStageV2, StageStatus } from "@/types/ProjectV2";
import { Label } from "@/components/ui/label";
import { SafeDateInput } from "@/components/ui/safe-date-input";
import { ConversionQueueItem } from "@/hooks/useConversionQueue";
import { useConversionIssues } from "@/hooks/useConversionIssues";
import { usePermissions } from "@/hooks/usePermissions";
import {
  getConversionQueueStatusMeta,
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
import { RefreshCw, CheckCircle2, Calendar, Send, ExternalLink, X } from "lucide-react";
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

          {isInConversionQueue && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
            >
              <Link to={`/conversion/atividades?projectId=${projectId}`}>
                <ExternalLink className="h-3.5 w-3.5" />
                Abrir na Fila
              </Link>
            </Button>
          )}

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

        {(isInConversionQueue && conversionItem && queueStatusMeta) || openIssuesCount > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {isInConversionQueue && conversionItem && queueStatusMeta && (
              <>
                <span>
                  Fila:
                  <Badge variant="outline" className={cn("ml-1.5 text-[11px]", queueStatusMeta.badgeClass)}>
                    {queueStatusMeta.label}
                  </Badge>
                </span>
                {conversionItem.currentRoundNumber ? (
                  <Badge variant="secondary" className="text-[11px]">
                    Rodada #{conversionItem.currentRoundNumber}
                  </Badge>
                ) : null}
                {conversionItem.assignedToName && (
                  <span>
                    Responsável: <strong>{conversionItem.assignedToName}</strong>
                  </span>
                )}
              </>
            )}
            {openIssuesCount > 0 && (
              <Link
                to={`/conversion/atividades?tab=issues&projectId=${projectId}`}
                className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
              >
                {openIssuesCount}{" "}
                {openIssuesCount === 1
                  ? "pendência de conversão aberta"
                  : "pendências de conversão abertas"}
              </Link>
            )}
          </div>
        ) : null}
      </div>

      <div className="space-y-2.5">
        <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
          <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
          Status Homologação
        </Label>
        <Select
          value={normalizedHomologationStatus}
          onValueChange={(v) =>
            onUpdate({ homologationStatus: v as StatusType })
          }
        >
          <SelectTrigger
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
      </div>
      <div className="space-y-2.5">
        <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
          <CheckCircle2 className="h-3.5 w-3.5 text-muted-foreground" />
          Responsável Homolog.
        </Label>
        <AutocompleteInput
          value={stage.homologationResponsible || ""}
          onChange={(v) =>
            onUpdate({ homologationResponsible: v })
          }
          stageContext={{ role: "homologation", systemType }}
          className="h-9 border border-input bg-background text-foreground hover:bg-neutral-50/50 dark:hover:bg-neutral-900/50 focus-visible:ring-1 focus-visible:ring-ring text-xs"
        />
      </div>

      <div className="space-y-2.5">
        <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
          <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
          Agendado Para (Homolog.)
        </Label>
        <SafeDateInput
          value={stage.homologationDate ?? stage.homologationFinishedAt}
          onDateChange={(date) =>
            onUpdate({ homologationDate: date, homologationFinishedAt: date })
          }
          className="h-9 border border-input bg-background text-foreground hover:bg-neutral-50/50 dark:hover:bg-neutral-900/50 focus-visible:ring-1 focus-visible:ring-ring font-medium text-xs"
        />
      </div>
    </>
  );
}
