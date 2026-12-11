import {
  ProjectV2,
  InfraStageV2,
  AdherenceStageV2,
  EnvironmentStageV2,
  ConversionStageV2,
  ModelosEditorStageV2,
  ImplementationStageV2,
  PostStageV2,
  ImplementationPhase,
  StageStatus,
  AttachedFile,
} from "@/types/ProjectV2";
import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ModelosEditorWorkspace, ModelosMetrics } from "../ModelosEditor/ModelosEditorWorkspace";
import { format, differenceInDays } from "date-fns";
import { useProjectForm } from "@/hooks/useProjectForm";
import { useConversionQueue } from "@/hooks/useConversionQueue";
import { useQueryClient } from "@tanstack/react-query";
import { stripConversionSyncedFields } from "@/utils/project-transformers";
import { useProjectFiles } from "@/hooks/useProjectFiles";
import { StageCard } from "@/components/ProjectManagement/Forms/StageCard";
import { PostObservations } from "@/components/ProjectManagement/Forms/PostObservations";
import { PostChamados0800 } from "@/components/ProjectManagement/Forms/PostChamados0800";
import { checkPosCriticosAbertos } from "@/hooks/useChamados0800";
import { toast as sonnerToast } from "sonner";
import { EnvironmentScreenshots } from "@/components/ProjectManagement/Forms/EnvironmentScreenshots";
import { OrionAdminSection } from "@/components/ProjectManagement/Forms/OrionAdminSection";
import { ObservationsWithAI } from "@/components/ProjectManagement/Forms/ObservationsWithAI";
import { CollapsibleFieldSection } from "@/components/ProjectManagement/Forms/CollapsibleFieldSection";
import { isConversionQueueActiveStatus } from "@/utils/conversion-queue-status";
import { InfraStageForm, AdherenceStageForm, EnvironmentStageForm, ConversionStageForm, ImplementationStageForm } from "../Forms/StageForms";
import { Accordion } from "@/components/ui/accordion";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  Server,
  Megaphone,
  CheckCircle2,
  Database,
  RefreshCw,
  Rocket,
  Power,
  Send,
  ExternalLink,
  Calendar,
  X,
  FileEdit,
  UploadCloud,
  FileText,
  Trash2,
  Download,
  Loader2,
  Eye,
  User,
  AlertTriangle,
  PackageCheck,
} from "lucide-react";
import { AutocompleteInput } from "@/components/ui/autocomplete-input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { convertBlocksToTiptap } from "@/lib/editor-utils";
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
import {
  getStageReadiness,
  identifyBottleneck,
} from "@/lib/predictability-utils";
import {
  applyPhase1UpdatesWithAutomation,
  applyPhase2UpdatesWithAutomation,
} from "@/utils/implementation-phase1";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/hooks/useAuth";

interface TabProps {
  project: ProjectV2;
  onUpdate: (project: ProjectV2) => void;
  activeStepId?: string;
  onStepClick?: (stepId: string) => void;
}

type StatusType =
  | "Adequado"
  | "Parcialmente Adequado"
  | "Inadequado"
  | "Aguardando Adequação";

export function StepsTab({
  project,
  onUpdate,
  activeStepId,
  onStepClick,
}: TabProps) {
  const { sendToConversion, getItemByProjectId, removeFromQueue, loading: queueLoading } =
    useConversionQueue();
  // Check if project is currently active in conversion queue (desacoplado de sentAt antigo)
  const conversionItem = getItemByProjectId(project.id);
  // Com item na fila, os campos de homologação da Etapa 3 são mantidos pelo banco
  // (sincronização Conversão → projeto); o autosave não deve regravá-los com valor antigo.
  const { data, updateStage, saveState } = useProjectForm(project, (next) =>
    onUpdate(conversionItem ? stripConversionSyncedFields(next) : next),
  );
  const { toast } = useToast();
  const { canEditProjects } = usePermissions();
  const [notifying, setNotifying] = useState(false);
  const [sendingToConversion, setSendingToConversion] = useState(false);
  const queryClient = useQueryClient();

  // Atualização ao vivo da Etapa 3: quando o item da fila muda (status, rodada, analista...),
  // recarrega os detalhes do projeto para refletir o que o trigger gravou em `projects`.
  // Evita refetch duplicado logo após a carga inicial do modal.
  const conversionSyncSignature = conversionItem
    ? [
        conversionItem.id,
        conversionItem.queueStatus,
        conversionItem.homologationStatus ?? "",
        conversionItem.currentRoundNumber ?? 0,
        conversionItem.assignedTo ?? "",
        conversionItem.workStage ?? "",
        conversionItem.updatedAt instanceof Date ? conversionItem.updatedAt.getTime() : "",
      ].join("|")
    : null;
  useEffect(() => {
    if (!conversionSyncSignature) return;
    const detailsKey = ["projectDetails", project.id];
    const state = queryClient.getQueryState(detailsKey);
    if (!state) return;
    if (Date.now() - state.dataUpdatedAt < 5_000) return;
    void queryClient.invalidateQueries({ queryKey: detailsKey, exact: true });
  }, [conversionSyncSignature, project.id, queryClient]);
  const { user } = useAuth();
  const currentUserId = user?.id || "";
  const currentUserName =
    user?.user_metadata?.full_name || user?.email || "Usuário";

  // Scroll into view when activeStepId changes
  useEffect(() => {
    if (activeStepId) {
      // Small timeout to ensure the accordion has started expanding
      const timer = setTimeout(() => {
        const element = document.querySelector(`[data-stage-id="${activeStepId}"]`);
        if (element) {
          element.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [activeStepId]);

  const stagesData = data.stages;

  const isInConversionQueue = Boolean(
    conversionItem && isConversionQueueActiveStatus(conversionItem.queueStatus),
  );

  const isOrionTN =
    project.systemType === "Orion TN" ||
    project.systemType === "Modelos TN" ||
    project.products?.includes("Orion TN") ||
    project.products?.includes("OrionTN");

  const isModelosTN = project.systemType === "Modelos TN";

  // Predictability: Calculate stage readiness
  const stageReadiness = getStageReadiness(data);
  const bottleneck = identifyBottleneck(data);

  const handleSendToConversion = async (priority: number) => {
    if (isInConversionQueue) {
      toast({
        title: "Aviso",
        description: "Este projeto já está na fila de conversão.",
        variant: "destructive",
      });
      return;
    }

    setSendingToConversion(true);
    try {
      const result = await sendToConversion(
        project.id,
        currentUserName,
        currentUserId,
        priority,
      );

      if (result) {
        // Update the conversion stage with the sent date
        updateStage("conversion", {
          sentAt: new Date(),
          status: "in-progress" as StageStatus,
        });

        toast({
          title: "Sucesso",
          description: "Projeto enviado para a fila de conversão!",
          className: "bg-green-500 text-white border-green-600",
        });
      } else {
        throw new Error("Falha ao adicionar à fila");
      }
    } catch (error) {
      toast({
        title: "Erro",
        description: "Falha ao enviar para conversão.",
        variant: "destructive",
      });
    } finally {
      setSendingToConversion(false);
    }
  };

  const handleNotifyComercial = async () => {
    setNotifying(true);
    try {
      const webhookUrl = import.meta.env.VITE_N8N_WEBHOOK_URL;

      if (!webhookUrl) {
        throw new Error("Webhook URL not configured");
      }

      await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id: project.id }),
      });
      toast({
        title: "Sucesso",
        description: "Comercial notificado com sucesso!",
        className: "bg-green-500 text-white border-green-600",
      });
    } catch (error) {
      toast({
        title: "Erro",
        description: "Falha ao notificar comercial.",
        variant: "destructive",
      });
    } finally {
      setNotifying(false);
    }
  };

  // Special handling for Implementation Phases
  const updatePhase = (
    phase: "phase1" | "phase2",
    updates: Partial<ImplementationPhase>,
  ) => {
    const currentImpl = stagesData.implementation;
    if (phase === "phase1") {
      const nextImpl = applyPhase1UpdatesWithAutomation({
        currentStage: currentImpl,
        phaseUpdates: updates,
        globalStatus: data.globalStatus ?? project.globalStatus,
        systemType: data.systemType ?? project.systemType,
      });

      if (
        !isModelosTN &&
        updates.status === "done" &&
        !nextImpl.phase1?.startDate &&
        !nextImpl.phase1?.endDate
      ) {
        sonnerToast.warning(
          "Atenção: a Fase 1 foi marcada como finalizada sem datas de início e término definidas.",
          { duration: 6000 }
        );
      }

      if (
        updates.status === "done" &&
        (project.secondaryTicketsPendingCount || 0) > 0
      ) {
        sonnerToast.warning(
          `Lembrete: este projeto possui ${project.secondaryTicketsPendingCount} produto(s) secundário(s) ainda pendente(s) de conclusão ou trâmite no 0800. Confira a aba "Produtos Secundários".`,
          { duration: 7000 }
        );
      }

      updateStage("implementation", nextImpl);
      return;
    }

    const nextImpl = applyPhase2UpdatesWithAutomation({
      currentStage: currentImpl,
      phaseUpdates: updates,
      globalStatus: data.globalStatus ?? project.globalStatus,
      systemType: data.systemType ?? project.systemType,
    });

    updateStage("implementation", nextImpl);
  };


  // Modelos Editor logic moved to @/components/ProjectManagement/ModelosEditor/ModelosEditorWorkspace.tsx

  return (
    <div className="space-y-4 w-full">
      {/* Feedback Visual do Autosave */}
      <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-16 z-50 md:right-4">
        <AnimatePresence mode="wait">
          {saveState.status === "saving" && (
            <motion.div
              key="saving"
              initial={{ opacity: 0, y: 15, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
            >
              <Badge variant="secondary" className="animate-pulse shadow-md border border-muted/50 backdrop-blur-sm bg-secondary/80 flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                Salvando...
              </Badge>
            </motion.div>
          )}
          {saveState.status === "success" && (
            <motion.div
              key="success"
              initial={{ opacity: 0, y: 15, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
            >
              <Badge
                variant="outline"
                className="bg-emerald-50/90 text-emerald-700 border-emerald-200 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border-emerald-900/50 shadow-md backdrop-blur-sm flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                {saveState.message}
              </Badge>
            </motion.div>
          )}
          {saveState.status === "error" && (
            <motion.div
              key="error"
              initial={{ opacity: 0, y: 15, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
            >
              <Badge variant="destructive" className="shadow-md backdrop-blur-sm flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full">
                <X className="h-3.5 w-3.5" />
                {saveState.message}
              </Badge>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <Accordion
        type="single"
        collapsible
        className="w-full space-y-2.5"
        value={activeStepId || ""}
        onValueChange={onStepClick}
      >
        {!isModelosTN && (
          <>
            <div data-stage-id="infra">
              <StageCard
                id="infra"
                projectId={project.id}
                systemType={project.systemType}
                requestedBy={currentUserName}
                label="1. Análise de Infraestrutura"
                icon={Server}
                status={stagesData.infra.status}
                responsible={stagesData.infra.responsible}
                startDate={stagesData.infra.startDate}
                endDate={stagesData.infra.endDate}
                observations={stagesData.infra.observations}
                onUpdate={(u) => updateStage("infra", u)}
                isReadyToStart={
                  stageReadiness.find((r) => r.stageId === "infra")?.isReady
                }
                readinessReason={
                  stageReadiness.find((r) => r.stageId === "infra")?.reason
                }
                canEditProjects={canEditProjects}
                dispatchDone={stagesData.infra.infraDispatchDone ?? project.infraDispatchDone}
                dispatchedAt={stagesData.infra.infraDispatchedAt ?? project.infraDispatchedAt}
                dispatchedBy={stagesData.infra.infraDispatchedBy ?? project.infraDispatchedBy}
                extraHeaderField={
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
                    <User className="h-3 w-3 text-muted-foreground" />
                    Responsável Serventia
                  </Label>
                  <Input
                    value={stagesData.infra.clientResponsible || ""}
                    onChange={(e) => updateStage("infra", { clientResponsible: e.target.value })}
                    disabled={!canEditProjects}
                    placeholder="Nome do responsável..."
                    className="h-9 border border-input bg-background text-foreground hover:bg-slate-50/50 dark:hover:bg-slate-900/50 focus-visible:ring-1 focus-visible:ring-ring text-xs"
                  />
                </div>
              }
            >
              <InfraStageForm stage={stagesData.infra} canEditProjects={canEditProjects} notifying={notifying} onUpdate={(u) => updateStage("infra", u)} onNotifyComercial={handleNotifyComercial} projectId={project.id} lastUpdatedBy={project.lastUpdatedBy} clientName={project.clientName} />
            </StageCard>
          </div>

            <div data-stage-id="adherence">
              <StageCard
                id="adherence"
                projectId={project.id}
                systemType={project.systemType}
                requestedBy={currentUserName}
                label="2. Análise de Aderência"
                icon={CheckCircle2}
                status={stagesData.adherence.status}
                responsible={stagesData.adherence.responsible}
                startDate={stagesData.adherence.startDate}
                endDate={stagesData.adherence.endDate}
                observations={stagesData.adherence.observations}
                onUpdate={(u) => updateStage("adherence", u)}
                isReadyToStart={
                  stageReadiness.find((r) => r.stageId === "adherence")?.isReady
                }
                readinessReason={
                  stageReadiness.find((r) => r.stageId === "adherence")?.reason
                }
                canEditProjects={canEditProjects}
                dispatchDone={stagesData.adherence.adherenceDispatchDone ?? project.adherenceDispatchDone}
                dispatchedAt={stagesData.adherence.adherenceDispatchedAt ?? project.adherenceDispatchedAt}
                dispatchedBy={stagesData.adherence.adherenceDispatchedBy ?? project.adherenceDispatchedBy}
              >
                <AdherenceStageForm projectId={project.id} systemType={project.systemType} stage={stagesData.adherence} canEditProjects={canEditProjects} onUpdate={(u) => updateStage("adherence", u)} />
              </StageCard>
            </div>

            <div data-stage-id="conversion">
              <StageCard
                id="conversion"
                projectId={project.id}
                systemType={project.systemType}
                requestedBy={currentUserName}
                label="3. Conversão de Dados"
                icon={RefreshCw}
                status={stagesData.conversion.status}
                responsible={stagesData.conversion.responsible}
                startDate={stagesData.conversion.startDate}
                endDate={stagesData.conversion.endDate}
                observations={stagesData.conversion.observations}
                onUpdate={(u) => updateStage("conversion", u)}
                isReadyToStart={
                  stageReadiness.find((r) => r.stageId === "conversion")?.isReady
                }
                readinessReason={
                  stageReadiness.find((r) => r.stageId === "conversion")?.reason
                }
                canEditProjects={canEditProjects}
                dispatchDone={stagesData.conversion.conversionDispatchDone ?? project.conversionDispatchDone}
                dispatchedAt={stagesData.conversion.conversionDispatchedAt ?? project.conversionDispatchedAt}
                dispatchedBy={stagesData.conversion.conversionDispatchedBy ?? project.conversionDispatchedBy}
              >
                <ConversionStageForm stage={stagesData.conversion} canEditProjects={canEditProjects} isInConversionQueue={isInConversionQueue} sendingToConversion={sendingToConversion} queueLoading={queueLoading} conversionItem={conversionItem} projectId={project.id} systemType={project.systemType} onUpdate={(u) => updateStage("conversion", u)} onSendToConversion={handleSendToConversion} onRemoveFromQueue={removeFromQueue} />
              </StageCard>
            </div>

            <div data-stage-id="environment">
              <StageCard
                id="environment"
              projectId={project.id}
              systemType={project.systemType}
              requestedBy={currentUserName}
              label="4. Preparação de Ambiente"
                icon={Database}
                status={stagesData.environment.status}
                responsible={stagesData.environment.responsible}
                startDate={stagesData.environment.startDate}
                endDate={stagesData.environment.endDate}
                observations={stagesData.environment.observations}
                onUpdate={(u) => updateStage("environment", u)}
                isReadyToStart={
                  stageReadiness.find((r) => r.stageId === "environment")?.isReady
                }
                readinessReason={
                  stageReadiness.find((r) => r.stageId === "environment")?.reason
                }
                canEditProjects={canEditProjects}
                specificFieldsTitle="Dados de conexão"
                collapsibleSpecificFields={true}
                dispatchDone={stagesData.environment?.environmentDispatchDone ?? project.environmentDispatchDone}
                dispatchedAt={stagesData.environment?.environmentDispatchedAt ?? project.environmentDispatchedAt}
                dispatchedBy={stagesData.environment?.environmentDispatchedBy ?? project.environmentDispatchedBy}
                beforeObservations={
                  <OrionAdminSection
                    stage={stagesData.environment}
                    project={project}
                    canEdit={canEditProjects}
                    currentUserName={currentUserName}
                    onUpdate={(u) => updateStage("environment", u)}
                  />
                }
                afterObservations={
                  <EnvironmentScreenshots
                    projectId={project.id}
                    screenshots={stagesData.environment.screenshots}
                    onChange={(next) => updateStage("environment", { screenshots: next })}
                    canEdit={canEditProjects}
                    uploadedBy={currentUserName}
                  />
                }
              >
                <EnvironmentStageForm
                  stage={stagesData.environment} 
                  canEditProjects={canEditProjects} 
                  onUpdate={(u) => updateStage("environment", u)} 
                  infraServers={data.stages.infra?.servers}
                  projectId={project.id}
                />
              </StageCard>
            </div>
          </>
        )}

        {isOrionTN && (
        <div data-stage-id="modelosEditor">
          <StageCard
            id="modelosEditor"
            projectId={project.id}
            requestedBy={currentUserName}
            label={isModelosTN ? "1. Modelos Editor" : "5. Modelos Editor"}
            icon={FileEdit}
            status={stagesData.modelosEditor?.status || "todo"}
            responsible={stagesData.modelosEditor?.responsible || ""}
            hideResponsible={true}
            startDate={stagesData.modelosEditor?.startDate}
            endDate={stagesData.modelosEditor?.endDate}
            observations={stagesData.modelosEditor?.observations}
            onUpdate={(u) => updateStage("modelosEditor", u)}
            extraHeaderField={<ModelosMetrics stage={stagesData.modelosEditor} />}
            canEditProjects={canEditProjects}
          >
            <ModelosEditorWorkspace project={project} onUpdate={(u) => updateStage("modelosEditor", u)} />
          </StageCard>
        </div>
        )}

        <div data-stage-id="implementation">
          <StageCard
            id="implementation"
            projectId={project.id}
            requestedBy={currentUserName}
            label={isModelosTN ? "2. Implantação & Treinamento" : `${isOrionTN ? "6" : "5"}. Implantação & Treinamento`}
            icon={Rocket}
            status={stagesData.implementation.status}
            responsible={stagesData.implementation.responsible || ""}
            hideResponsible={true}
            // Phase 1 dates are used as the main dates for the implementation stage
            // These are synced automatically when phase 1 dates are updated
            startDate={
              isModelosTN
                ? stagesData.implementation.phase1?.startDate ||
                  stagesData.implementation.startDate
                : stagesData.implementation.phase1?.startDate
            }
            endDate={
              isModelosTN
                ? stagesData.implementation.phase1?.endDate ||
                  stagesData.implementation.endDate
                : stagesData.implementation.phase1?.endDate
            }
            observations={stagesData.implementation.observations}
            hideDates={true} // Hide main dates - will be managed by Phase 1 and Phase 2
            beforeObservations={
              (project.secondaryTicketsPendingCount || 0) > 0 ? (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="min-w-0 space-y-1">
                    <p className="font-bold text-amber-900 dark:text-amber-200">
                      Produtos Secundários Pendentes ({project.secondaryTicketsPendingCount})
                    </p>
                    <p className="text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                      Este cartório possui chamado(s) complementar(es) vinculado(s)
                      {project.secondaryProductsNames?.length
                        ? ` (${project.secondaryProductsNames.join(", ")})`
                        : ""}
                      . Ao finalizar a implantação, atualize o status na aba{" "}
                      <strong>Produtos Secundários</strong> e encaminhe os chamados correspondentes no 0800.
                    </p>
                  </div>
                </div>
              ) : undefined
            }
            isReadyToStart={
              stageReadiness.find((r) => r.stageId === "implementation")?.isReady
            }
            readinessReason={
              stageReadiness.find((r) => r.stageId === "implementation")?.reason
            }
            onUpdate={(u) => {
              // Sync phase 1 dates and status with main stage updates
              const updates: Record<string, unknown> = { ...u };
              const currentPhase1 = stagesData.implementation.phase1;
              if (currentPhase1) {
                const phase1Updates: Record<string, unknown> = {};
                if (u.startDate !== undefined) {
                  phase1Updates.startDate = u.startDate;
                }
                if (u.endDate !== undefined) {
                  phase1Updates.endDate = u.endDate;
                }
                if (u.status !== undefined) {
                  phase1Updates.status = u.status;
                }
                if (Object.keys(phase1Updates).length > 0) {
                  updates.phase1 = {
                    ...currentPhase1,
                    ...phase1Updates,
                  };
                }
              }
              if (
                !isModelosTN &&
                u.status === "done" &&
                !stagesData.implementation.phase1?.startDate &&
                !stagesData.implementation.phase1?.endDate
              ) {
                sonnerToast.warning(
                  "Atenção: a implantação foi marcada como finalizada sem datas definidas na Fase 1.",
                  { duration: 6000 }
                );
              }
              if (u.status === "done" && (project.secondaryTicketsPendingCount || 0) > 0) {
                sonnerToast.warning(
                  `Lembrete: este projeto possui ${project.secondaryTicketsPendingCount} produto(s) secundário(s) ainda pendente(s) de conclusão ou trâmite no 0800. Confira a aba "Produtos Secundários".`,
                  { duration: 7000 }
                );
              }
              updateStage("implementation", updates);
            }}
            canEditProjects={canEditProjects}
          >
            <ImplementationStageForm stage={stagesData.implementation} canEditProjects={canEditProjects} systemType={project.systemType} onUpdatePhase={updatePhase} />
          </StageCard>
        </div>

        {!isModelosTN && (
          <div data-stage-id="post">
            <StageCard
              id="post"
              systemType={project.systemType}
            label={`${isOrionTN ? "7" : "6"}. Pós-Implantação`}
            icon={Power}
            status={stagesData.post.status}
            responsible={stagesData.post.responsible}
            startDate={stagesData.post.startDate}
            endDate={stagesData.post.endDate}
            observations={stagesData.post.observations}
            onUpdate={(u) => {
              // Aviso suave: concluir o pos com chamado CRITICO do cliente ainda
              // em aberto merece um alerta (nao bloqueia a conclusao).
              if (u.status === "done") {
                void checkPosCriticosAbertos(
                  project.ticketNumber,
                  project.systemType,
                  stagesData.post.startDate
                ).then(({ total, numeros }) => {
                  if (total > 0) {
                    sonnerToast.warning(
                      `Pós concluído com ${total} chamado${total === 1 ? "" : "s"} CRÍTICO${total === 1 ? "" : "S"} em aberto no 0800 (${numeros
                        .slice(0, 3)
                        .map((n) => `#${n}`)
                        .join(", ")}${total > 3 ? "…" : ""}). Confira a aba Análise Pós-Implantação.`,
                      { duration: 10000 }
                    );
                  }
                });
              }
              updateStage("post", u);
            }}
            isReadyToStart={
              stageReadiness.find((r) => r.stageId === "post")?.isReady
            }
            readinessReason={
              stageReadiness.find((r) => r.stageId === "post")?.reason
            }
            canEditProjects={canEditProjects}
            observationsSlot={
              <div className="space-y-4">
                <PostObservations
                  observations={stagesData.post.observations}
                  onChange={(obs) => updateStage("post", { observations: obs })}
                  canEdit={canEditProjects}
                  projectId={project.id}
                  requestedBy={currentUserName}
                  reportMeta={{
                    clientName: project.clientName,
                    ticket: project.ticketNumber,
                    systemType: project.systemType,
                    responsible: stagesData.post.responsible,
                    status: stagesData.post.status,
                    startDate: stagesData.post.startDate,
                    endDate: stagesData.post.endDate,
                  }}
                />
                <PostChamados0800
                  ticketNumber={project.ticketNumber}
                  startDate={stagesData.post.startDate}
                  endDate={stagesData.post.endDate}
                  postStatus={stagesData.post.status}
                  systemType={project.systemType}
                />
              </div>
            }
          />
        </div>
        )}
      </Accordion>
    </div>
  );
}
