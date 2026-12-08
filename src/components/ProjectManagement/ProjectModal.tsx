import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ProjectV2 } from "@/types/ProjectV2";
import { GeneralInfoTab } from "./Tabs/GeneralInfoTab";
import { EditProjectTab } from "./Tabs/EditProjectTab";
import { StepsTab } from "./Tabs/StepsTab";
import { FilesTab } from "./Tabs/FilesTab";
import { LogsTab } from "./Tabs/LogsTab";
import { RoadmapManager } from "./RoadmapManager";
import { Chamado0800Tab } from "./Tabs/Chamado0800Tab";
import { PosImplantacaoTab } from "./Tabs/PosImplantacaoTab";
import { SecondaryProductsTab } from "./Tabs/SecondaryProductsTab";
import { ProjectTransitionTab } from "./Tabs/ProjectTransitionTab";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Pencil,
  X,
  Maximize2,
  PlayCircle,
  CheckCircle2,
  Calendar,
  PackageCheck,
  AlertCircle,
  AlertTriangle,
} from "lucide-react";
import { format } from "date-fns";
import { useContext, useEffect, useState } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { useProjectDetails } from "@/hooks/useProjectDetails";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/hooks/usePermissions";
import { useNavigate } from "react-router-dom";
import { PosSaudeBadge } from "@/components/ProjectManagement/PosSaudeBadge";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import { OrionAdminAnimatedButton } from "./OrionAdminAnimatedButton";
import { SiplanSkillsHeaderButton } from "./SiplanSkillsHeaderButton";
import { cn } from "@/lib/utils";
import { recordProjectButtonLog, recordProjectViewLog } from "@/services/projectLogService";
import { CommercialPriorityPanel } from "./CommercialPriorityPanel";
import { useProjectCommercialBacklog } from "@/hooks/useCommercialBacklog";
import type { CommercialBacklogEntryRow } from "@/integrations/supabase/types";
import { getPriorityFarolMeta, parseCriticalityFlags } from "@/utils/commercial-priority-farol";

interface ProjectModalProps {
  project: Partial<ProjectV2> | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdate: (project: ProjectV2) => void;
  initialTab?: string;
  initialStepId?: string;
  commercialEntry?: CommercialBacklogEntryRow | null;
}

export function ProjectModal({
  project: initialProject,
  open,
  onOpenChange,
  onUpdate,
  initialTab,
  initialStepId,
  commercialEntry: commercialEntryProp,
}: ProjectModalProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [activeTab, setActiveTab] = useState(initialTab || "general");
  const [activeStepId, setActiveStepId] = useState<string | undefined>(initialStepId);
  const [targetSecondaryProduct, setTargetSecondaryProduct] = useState<string | null>(null);
  const [isCommercialPopupOpen, setIsCommercialPopupOpen] = useState(false);
  const queryClient = useContext(QueryClientContext) ?? undefined;

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab || "general");
      setActiveStepId(initialStepId);
      setIsEditing(false);
      setTargetSecondaryProduct(null);
      setIsCommercialPopupOpen(false);
      if (initialProject?.id) {
        void recordProjectViewLog(initialProject.id, "modal", queryClient);
      }
    }
  }, [open, initialProject?.id, initialTab, initialStepId, queryClient]);

  const handleProductBadgeClick = (productName: string) => {
    setTargetSecondaryProduct(productName);
    setActiveTab("secondary_products");
    if (displayProject?.id) {
      void recordProjectButtonLog({
        projectId: displayProject.id,
        category: "secondary_products",
        tabLabel: "Cabeçalho do Modal",
        buttonLabel: `Atalho Produto Secundário (${productName})`,
        message: `Atalho do produto secundário "${productName}" acionado no cabeçalho do modal`,
        queryClient,
      });
    }
  };

  const handleOpenOrionAdmin = () => {
    setActiveTab("steps");
    setActiveStepId("environment");
    if (displayProject?.id) {
      void recordProjectButtonLog({
        projectId: displayProject.id,
        category: "stages",
        tabLabel: "Cabeçalho do Modal",
        stageId: "environment",
        stageLabel: "4. Preparação de Ambiente",
        buttonLabel: "Orion Admin",
        message: 'Botão "Orion Admin" acionado no cabeçalho do modal',
        queryClient,
      });
    }
    setTimeout(() => {
      const el = document.getElementById("orion-admin-stage-section");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("ring-2", "ring-primary", "transition-all", "duration-500");
        setTimeout(() => {
          el.classList.remove("ring-2", "ring-primary");
        }, 2500);
      }
    }, 280);
  };

  const handleOpenImplementationStage = () => {
    setActiveTab("steps");
    setActiveStepId("implementation");
    if (displayProject?.id) {
      void recordProjectButtonLog({
        projectId: displayProject.id,
        category: "stages",
        tabLabel: "Cabeçalho do Modal",
        stageId: "implementation",
        stageLabel: "5. Implantação & Treinamento",
        buttonLabel: "Tag de Previsão/Confirmação da Fase 1",
        message: "Tag de agendamento da Fase 1 clicada no cabeçalho do modal",
        queryClient,
      });
    }
    setTimeout(() => {
      const el = document.querySelector('[data-stage-id="implementation"]');
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("ring-2", "ring-primary", "transition-all", "duration-500");
        setTimeout(() => {
          el.classList.remove("ring-2", "ring-primary");
        }, 2500);
      }
    }, 280);
  };

  const { canEditProjects, hasPermission } = usePermissions();
  const canViewCommercial =
    typeof hasPermission === "function"
      ? hasPermission("commercial_prioritization", "view")
      : false;
  const canEditCommercial =
    typeof hasPermission === "function"
      ? hasPermission("commercial_prioritization", "edit")
      : false;
  const navigate = useNavigate();

  // Always fetch fresh full details
  const { project: fullProject, isLoading } = useProjectDetails(
    open && initialProject ? initialProject.id! : null,
  );

  const displayProject = fullProject || (initialProject as ProjectV2); // Fallback to initial for header if loading

  const { data: fetchedCommercialEntry } = useProjectCommercialBacklog(
    open && canViewCommercial ? displayProject?.id : null,
    open && canViewCommercial,
  );

  const rawCommercialEntry = canViewCommercial
    ? fetchedCommercialEntry !== undefined
      ? fetchedCommercialEntry
      : (commercialEntryProp ?? null)
    : null;
  const activeCommercialEntry =
    rawCommercialEntry && rawCommercialEntry.sheet_status !== "removed_from_sheet"
      ? rawCommercialEntry
      : null;
  const commercialFarolMeta = activeCommercialEntry
    ? getPriorityFarolMeta(activeCommercialEntry.priority_level)
    : null;
  const commercialFlags = activeCommercialEntry
    ? parseCriticalityFlags(activeCommercialEntry.criticality_flags)
    : [];
  const hasCommercialDanger = commercialFlags.some((flag) => flag.level === "danger");

  const isModelosTN = displayProject?.systemType === "Modelos TN";

  const isImplementationInProgress =
    !isModelosTN && displayProject?.stages?.implementation?.status === "in-progress";
  const isConfirmed =
    !isModelosTN && !!displayProject?.stages?.implementation?.phase1?.isConfirmed;
  const phase1 = displayProject?.stages?.implementation?.phase1;
  const startDate = phase1?.startDate;
  const endDate = phase1?.endDate;
  const hasForecastDates = Boolean(startDate && endDate);

  const isForecastScheduled =
    !isModelosTN && !isImplementationInProgress && !isConfirmed && hasForecastDates;
  const hasTopLeftTag =
    !isModelosTN && (isImplementationInProgress || isConfirmed || isForecastScheduled);

  const hasChamado0800 = Boolean(displayProject?.ticketNumber?.trim());

  const getGlobalStatusBadge = (status?: ProjectV2["globalStatus"]) => {
    switch (status) {
      case "done":
        return {
          label: "Finalizado",
          className: "bg-slate-700 hover:bg-slate-800 text-white border-slate-800",
        };
      case "blocked":
        return {
          label: "Pausado",
          className: "bg-amber-500 hover:bg-amber-600 text-white border-amber-600",
        };
      default: {
        let colorClass = "bg-[#0dcaf0] hover:bg-[#0bb5d8] text-white border-[#0dcaf0] font-extrabold shadow-[#0dcaf0]/20";
        if (isImplementationInProgress) {
          colorClass = "bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-blue-500/20";
        } else if (isConfirmed) {
          colorClass = "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-emerald-500/20";
        } else if (isForecastScheduled) {
          colorClass = "bg-slate-600 hover:bg-slate-700 dark:bg-slate-600 text-white border-slate-600 shadow-slate-600/20";
        }
        return {
          label: "Projeto Ativo",
          className: colorClass,
        };
      }
    }
  };

  const globalStatusBadge = getGlobalStatusBadge(displayProject?.globalStatus);



  if (!initialProject && !fullProject) return null;

  return (
    <>
    <Dialog
      open={open}
      onOpenChange={(val) => {
        onOpenChange(val);
        if (!val) {
          setIsEditing(false);
          setIsCommercialPopupOpen(false);
        }
      }}
    >
      <DialogContent data-testid="project-details-modal" className="flex h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-full flex-col gap-0 overflow-hidden p-0 sm:h-[90vh] sm:max-h-[90vh] sm:w-[90vw] sm:overflow-visible">
        {/* Top Left Tag - Floating over top border */}
        {hasTopLeftTag && (
          <div className="absolute -top-2.5 left-4 z-50 hidden sm:block">
            {isImplementationInProgress ? (
              <Badge className="text-[10px] px-2.5 py-0.5 font-bold shadow-lg border-2 border-background bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/20 flex items-center gap-1 w-fit">
                <PlayCircle className="w-3 h-3" />
                Implantação em Andamento
              </Badge>
            ) : isConfirmed ? (
              <Badge className="text-[10px] px-2.5 py-0.5 font-bold shadow-lg border-2 border-background bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/20 flex items-center gap-1 w-fit">
                <CheckCircle2 className="w-3 h-3" />
                Implantação Confirmada
              </Badge>
            ) : (
              <Badge className="text-[10px] px-2.5 py-0.5 font-bold shadow-lg border-2 border-background bg-slate-600 hover:bg-slate-700 dark:bg-slate-600 dark:hover:bg-slate-500 text-white shadow-slate-600/20 flex items-center gap-1 w-fit">
                <Calendar className="w-3 h-3 text-slate-200" />
                Previsão Agendada
              </Badge>
            )}
          </div>
        )}

        {/* Top Right Badges - Floating over top-right border */}
        <div className="absolute -top-2.5 right-12 z-50 hidden items-center gap-1.5 sm:flex">
          {displayProject?.id && <PosSaudeBadge projectId={displayProject.id} />}
          <Badge
            className={cn(
              "text-[10px] px-2.5 py-0.5 font-bold shadow-lg border-2 border-background",
              globalStatusBadge.className,
            )}
          >
            {globalStatusBadge.label}
          </Badge>
        </div>

        <DialogHeader className={cn("flex shrink-0 flex-col items-stretch gap-2 border-b px-3 py-3 text-left sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:px-6 sm:py-3.5", hasTopLeftTag && "sm:pt-6.5")}>
          <div className="flex flex-wrap items-center gap-1.5 pr-8 sm:hidden">
            {hasTopLeftTag && (
              <Badge className={cn(
                "flex w-fit items-center gap-1 px-2 py-0.5 text-[9px] font-bold text-white",
                isImplementationInProgress
                  ? "bg-blue-600 hover:bg-blue-700"
                  : isConfirmed
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-slate-600 hover:bg-slate-700",
              )}>
                {isImplementationInProgress ? <PlayCircle className="h-3 w-3" /> : isConfirmed ? <CheckCircle2 className="h-3 w-3" /> : <Calendar className="h-3 w-3" />}
                {isImplementationInProgress ? "Implantação em andamento" : isConfirmed ? "Implantação confirmada" : "Previsão agendada"}
              </Badge>
            )}
            {displayProject?.id && <PosSaudeBadge projectId={displayProject.id} />}
            <Badge className={cn("px-2 py-0.5 text-[9px] font-bold", globalStatusBadge.className)}>
              {globalStatusBadge.label}
            </Badge>
          </div>
          <div className={cn("flex flex-col gap-1 min-w-0 flex-1", hasTopLeftTag && "mt-1")}>
            {isLoading ? (
              <DialogTitle>
                <Skeleton className="h-6 w-48 sm:w-64" />
              </DialogTitle>
            ) : (
              <DialogTitle className="break-words pr-8 text-base font-bold leading-snug text-foreground sm:pr-0 sm:text-lg">
                {displayProject?.clientName}
              </DialogTitle>
            )}

            {!isLoading && (
              <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 text-xs mt-1">
                <EllevoTicketLink
                  ticketNumber={displayProject?.ticketNumber}
                  className="shrink-0 rounded-md border border-primary/20 bg-primary/10 px-2 py-0.5 text-[11px] font-extrabold text-primary"
                />

                <Badge
                  variant="default"
                  className="bg-slate-700 hover:bg-slate-800 text-xs shadow-sm"
                >
                  {displayProject?.systemType || "..."}
                </Badge>

                {commercialFarolMeta && (
                  <button
                    type="button"
                    data-testid="modal-header-farol-badge"
                    onClick={() => setIsCommercialPopupOpen(true)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold shadow-sm transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                      commercialFarolMeta.badgeClass,
                    )}
                    title="Clique para abrir Prioridade Comercial, Provocações e Acordo Comercial"
                  >
                    <span
                      className={cn("h-2 w-2 shrink-0 rounded-full", commercialFarolMeta.dotClass)}
                    />
                    <span>{commercialFarolMeta.label}</span>
                    {commercialFlags.length > 0 && (
                      <span
                        className={cn(
                          "inline-flex items-center gap-0.5 rounded px-1 py-0 text-[10px] font-bold",
                          hasCommercialDanger
                            ? "bg-rose-600/15 text-rose-700 dark:text-rose-300"
                            : "bg-amber-500/20 text-amber-800 dark:text-amber-300",
                        )}
                      >
                        {hasCommercialDanger ? (
                          <AlertCircle className="h-3 w-3 shrink-0" />
                        ) : (
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                        )}
                        {commercialFlags.length}
                      </span>
                    )}
                  </button>
                )}

                {displayProject?.products?.map((product) => (
                  <button
                    key={product}
                    type="button"
                    onClick={() => handleProductBadgeClick(product)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-800 bg-secondary/80 hover:bg-secondary text-secondary-foreground px-2 py-0.5 text-xs font-semibold shadow-sm transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    title={`Ver detalhes de "${product}" na aba Produtos Secundários`}
                  >
                    <PackageCheck className="h-3 w-3 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>{product}</span>
                  </button>
                ))}

                {displayProject?.relatedTickets &&
                  displayProject.relatedTickets.length > 0 && (
                    <div className="hidden md:block h-3.5 w-px bg-border mx-0.5" />
                  )}

                {displayProject?.relatedTickets?.map((ticket, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => handleProductBadgeClick(ticket.name || ticket.number)}
                    className="text-[11px] text-muted-foreground flex items-center gap-1 bg-muted/50 hover:bg-muted/80 px-2 py-0.5 rounded-md border border-border/50 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    title={`Ver chamado #${ticket.number} (${ticket.name}) na aba Produtos Secundários`}
                  >
                    <span className="font-medium uppercase opacity-70">
                      {ticket.name}:
                    </span>
                    <span className="font-semibold text-foreground/90">{ticket.number}</span>
                  </button>
                ))}
              </div>
            )}
            <DialogDescription className="text-[11px] text-muted-foreground">
              Detalhes e gerenciamento do projeto.
            </DialogDescription>
          </div>
          
          <div className="flex w-full shrink-0 flex-wrap items-center gap-1.5 sm:mr-8 sm:mt-0 sm:w-auto sm:gap-2">
            {displayProject?.id && (
              <>
                <SiplanSkillsHeaderButton
                  project={displayProject}
                />
                <OrionAdminAnimatedButton
                  project={displayProject}
                  onClick={handleOpenOrionAdmin}
                />
                <Phase1HeaderTag
                  project={displayProject}
                  onClick={handleOpenImplementationStage}
                />
                <Phase2HeaderTag
                  project={displayProject}
                  onClick={handleOpenImplementationStage}
                />
              </>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="ml-auto h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground sm:ml-0"
              onClick={() => {
                if (displayProject?.id) {
                  void recordProjectButtonLog({
                    projectId: displayProject.id,
                    category: "view",
                    tabLabel: "Cabeçalho do Modal",
                    buttonLabel: "Tela Cheia",
                    message: 'Botão "Tela Cheia" acionado no modal do projeto',
                    queryClient,
                  });
                  navigate(`/projects/${displayProject.id}`);
                  onOpenChange(false);
                }
              }}
              title="Tela Cheia"
            >
              <Maximize2 className="h-4 w-4" />
            </Button>
          </div>
        </DialogHeader>

        {isLoading ? (
          <div className="flex-1 space-y-4 overflow-y-auto p-3 sm:space-y-8 sm:p-6">
            {/* Skeleton Loading Improved containing the form structure */}
            <div className="w-full h-32 bg-muted/20 rounded-xl animate-pulse" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:gap-6">
              <div className="space-y-3 sm:col-span-5 sm:space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <Skeleton className="h-24 rounded-xl" />
                  <Skeleton className="h-24 rounded-xl" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <Skeleton className="h-24 rounded-xl" />
                  <Skeleton className="h-24 rounded-xl" />
                </div>
              </div>
              <div className="sm:col-span-4">
                <Skeleton className="h-full rounded-2xl" />
              </div>
              <div className="sm:col-span-3">
                <Skeleton className="h-full rounded-2xl" />
              </div>
            </div>
          </div>
        ) : (
          <Tabs
            value={activeTab}
            onValueChange={(val) => {
              setActiveTab(val);
              setIsEditing(false);
            }}
            className="flex-1 flex flex-col overflow-hidden"
          >
            <div className="flex items-center gap-2 border-b bg-muted/30 p-2 sm:hidden">
              <select
                aria-label="Seção do projeto"
                value={activeTab}
                onChange={(event) => {
                  setActiveTab(event.target.value);
                  setIsEditing(false);
                }}
                className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-xs font-medium text-foreground shadow-sm outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="general">Informações gerais</option>
                <option value="secondary_products">
                  Produtos secundários
                  {(displayProject?.secondaryTicketsCount || 0) > 0
                    ? ` (${displayProject?.secondaryTicketsCount})`
                    : ""}
                </option>
                {hasChamado0800 && <option value="chamado_0800">Chamado 0800</option>}
                <option value="steps">Etapas</option>
                <option value="files">Arquivos</option>
                <option value="logs">Logs</option>
                <option value="roadmap">Roadmap</option>
                <option value="pos_analysis">Análise pós-implantação</option>
                <option value="transition">Transição (DTC)</option>
              </select>
              {canEditProjects && (
                <Button
                  variant={isEditing ? "secondary" : "outline"}
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  aria-label={isEditing ? "Fechar edição" : "Editar projeto"}
                  onClick={() => {
                    const nextEditing = !isEditing;
                    setIsEditing(nextEditing);
                    if (displayProject?.id) {
                      void recordProjectButtonLog({
                        projectId: displayProject.id,
                        category: "edit",
                        tabLabel: "Cabeçalho do Modal",
                        buttonLabel: nextEditing ? "Editar Projeto" : "Fechar Edição",
                        message: nextEditing
                          ? "Modo de edição cadastral do projeto aberto"
                          : "Modo de edição cadastral do projeto fechado",
                        queryClient,
                      });
                    }
                  }}
                >
                  {isEditing ? <X className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                </Button>
              )}
            </div>
            <div className="hidden overflow-x-auto border-b bg-muted/30 px-6 scrollbar-none sm:block">
              <TabsList className="h-12 bg-transparent p-0 gap-6 min-w-max flex-nowrap">
                <TabsTrigger
                  value="general"
                  className="h-full rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-2 text-muted-foreground hover:text-primary/80 hover:border-border/50 data-[state=active]:text-foreground transition-all duration-200"
                >
                  Informações Gerais
                </TabsTrigger>
                <TabsTrigger
                  value="secondary_products"
                  className="h-full rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-2 text-muted-foreground hover:text-primary/80 hover:border-border/50 data-[state=active]:text-foreground transition-all duration-200 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Produtos Secundários</span>
                  {(displayProject?.secondaryTicketsCount || 0) > 0 && (
                    <span
                      className={cn(
                        "inline-flex h-4 min-w-[1.15rem] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none",
                        (displayProject?.secondaryTicketsPendingCount || 0) > 0
                          ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40"
                          : "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40"
                      )}
                      title={
                        (displayProject?.secondaryTicketsPendingCount || 0) > 0
                          ? `${displayProject?.secondaryTicketsPendingCount} produto(s) secundário(s) pendente(s)`
                          : "Todos os produtos secundários encaminhados/concluídos"
                      }
                    >
                      {displayProject?.secondaryTicketsCount}
                    </span>
                  )}
                </TabsTrigger>
                {hasChamado0800 && (
                  <TabsTrigger
                    value="chamado_0800"
                    className="h-full rounded-none border-b-2 border-transparent data-[state=active]:border-rose-500 data-[state=active]:text-rose-600 text-rose-500/80 font-medium data-[state=active]:bg-transparent px-2 flex items-center gap-1.5 transition-all duration-200 hover:text-rose-500 hover:border-rose-500/30"
                  >
                    Chamado 0800
                  </TabsTrigger>
                )}
                <TabsTrigger
                  value="steps"
                  className="h-full rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-2 text-muted-foreground hover:text-primary/80 hover:border-border/50 data-[state=active]:text-foreground transition-all duration-200"
                >
                  Etapas
                </TabsTrigger>
                <TabsTrigger
                  value="files"
                  className="h-full rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-2 text-muted-foreground hover:text-primary/80 hover:border-border/50 data-[state=active]:text-foreground transition-all duration-200"
                >
                  Arquivos
                </TabsTrigger>
                <TabsTrigger
                  value="logs"
                  className="h-full rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-2 text-muted-foreground hover:text-primary/80 hover:border-border/50 data-[state=active]:text-foreground transition-all duration-200"
                >
                  Logs
                </TabsTrigger>
                <TabsTrigger
                  value="roadmap"
                  className="h-full rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-2 text-muted-foreground hover:text-primary/80 hover:border-border/50 data-[state=active]:text-foreground transition-all duration-200"
                >
                  Roadmap
                </TabsTrigger>
                <TabsTrigger
                  value="pos_analysis"
                  className="h-full rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-2 text-muted-foreground hover:text-primary/80 hover:border-border/50 data-[state=active]:text-foreground transition-all duration-200 whitespace-nowrap"
                >
                  Análise Pós-Implantação
                </TabsTrigger>
                <TabsTrigger
                  value="transition"
                  className="h-full rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-2 text-muted-foreground hover:text-primary/80 hover:border-border/50 data-[state=active]:text-foreground transition-all duration-200 whitespace-nowrap"
                >
                  Transição (DTC)
                </TabsTrigger>
                <div className="flex items-center h-full ml-auto">
                  {canEditProjects && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={(e) => {
                      e.stopPropagation();
                      const nextEditing = !isEditing;
                      setIsEditing(nextEditing);
                      if (displayProject?.id) {
                        void recordProjectButtonLog({
                          projectId: displayProject.id,
                          category: "edit",
                          tabLabel: "Cabeçalho do Modal",
                          buttonLabel: nextEditing ? "Editar Projeto" : "Fechar Edição",
                          message: nextEditing
                            ? "Modo de edição cadastral do projeto aberto"
                            : "Modo de edição cadastral do projeto fechado",
                          queryClient,
                        });
                      }
                    }}
                  >
                    {isEditing ? (
                      <X className="h-5 w-5" />
                    ) : (
                      <Pencil className="h-5 w-5" />
                    )}
                  </Button>
                  )}
                </div>
              </TabsList>
            </div>

            <div className="min-w-0 flex-1 overflow-y-auto bg-background p-3 sm:p-6">
              {isEditing && fullProject ? (
                <EditProjectTab project={fullProject} onUpdate={onUpdate} />
              ) : fullProject ? (
                <>
                  <TabsContent value="general" className="m-0 h-full">
                    <GeneralInfoTab 
                      project={fullProject} 
                      onUpdate={onUpdate} 
                      onOpenSecondaryTab={() => setActiveTab("secondary_products")}
                      onStageClick={(id) => {
                        setActiveStepId(id);
                        setActiveTab("steps");
                      }}
                    />
                  </TabsContent>
                  <TabsContent value="secondary_products" className="m-0 h-full">
                    <SecondaryProductsTab
                      project={fullProject}
                      targetProduct={targetSecondaryProduct}
                      onTargetProductScrolled={() => setTargetSecondaryProduct(null)}
                    />
                  </TabsContent>
                  <TabsContent value="steps" className="m-0 h-full">
                    <StepsTab 
                      project={fullProject} 
                      onUpdate={onUpdate} 
                      activeStepId={activeStepId}
                      onStepClick={(id) => setActiveStepId(id)}
                    />
                  </TabsContent>
                  <TabsContent value="files" className="m-0 h-full">
                    <FilesTab project={fullProject} onUpdate={onUpdate} />
                  </TabsContent>
                  <TabsContent value="logs" className="m-0 h-full">
                    <LogsTab project={fullProject} />
                  </TabsContent>
                  <TabsContent value="roadmap" className="m-0 h-full">
                    <RoadmapManager projectId={fullProject.id} />
                  </TabsContent>
                  <TabsContent value="pos_analysis" className="m-0 h-full">
                    <PosImplantacaoTab project={fullProject} />
                  </TabsContent>
                  <TabsContent value="transition" className="m-0 h-full">
                    <ProjectTransitionTab
                      project={fullProject}
                      onNavigateAway={() => onOpenChange(false)}
                    />
                  </TabsContent>
                  {hasChamado0800 && (
                    <TabsContent value="chamado_0800" className="m-0 h-full">
                      <Chamado0800Tab project={fullProject} />
                    </TabsContent>
                  )}
                </>
              ) : null}
            </div>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>

    {activeCommercialEntry && (
      <Dialog open={isCommercialPopupOpen} onOpenChange={setIsCommercialPopupOpen}>
        <DialogContent
          data-testid="commercial-priority-popup"
          className="max-h-[90dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto p-4 sm:p-6"
        >
          <DialogHeader>
            <DialogTitle>Prioridade Comercial &amp; Provocações</DialogTitle>
            <DialogDescription className="break-words">
              {displayProject?.clientName} — classificação qualitativa e radar operacional (Zero-Storage Financeiro).
            </DialogDescription>
          </DialogHeader>
          <CommercialPriorityPanel
            entry={activeCommercialEntry}
            canEdit={canEditCommercial}
            onOpenPrioritizationPage={() => {
              setIsCommercialPopupOpen(false);
              onOpenChange(false);
              navigate("/commercial/priorizacao");
            }}
          />
        </DialogContent>
      </Dialog>
    )}
    </>
  );
}

interface Phase1HeaderTagProps {
  project?: ProjectV2 | null;
  onClick: () => void;
}

export function formatPhase1Date(dateVal?: Date | string | null): string {
  if (!dateVal) return "";
  try {
    if (typeof dateVal === "string") {
      const datePart = dateVal.split("T")[0];
      const parts = datePart.split("-");
      if (parts.length === 3) {
        const [yearRaw, month, day] = parts;
        const yearNum = Number(yearRaw);
        if (!Number.isInteger(yearNum) || yearNum < 1900 || yearNum > 2099) {
          return "";
        }
        return `${day.padStart(2, "0")}/${month.padStart(2, "0")}`;
      }
    }
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return "";
    const yearNum = d.getFullYear();
    if (yearNum < 1900 || yearNum > 2099) return "";
    return format(d, "dd/MM");
  } catch {
    return "";
  }
}

function PhaseTagButton({
  label,
  isConfirmed,
  variant = "phase1",
  onClick,
}: {
  label: string;
  isConfirmed: boolean;
  variant?: "phase1" | "phase2";
  onClick: () => void;
}) {
  const colorClasses = isConfirmed
    ? "bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
    : variant === "phase2"
      ? "bg-purple-500/15 hover:bg-purple-500/25 text-purple-800 dark:text-purple-300 border-purple-500/30"
      : "bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border-amber-500/30";
  const dotColor = isConfirmed
    ? "bg-emerald-500"
    : variant === "phase2"
      ? "bg-purple-500"
      : "bg-amber-500";

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold shadow-2xs transition-all duration-150 cursor-pointer hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0 max-w-full sm:max-w-md",
        colorClasses
      )}
      title="Clique para abrir a etapa 5. Implantação & Treinamento"
    >
      <span className={cn("h-2 w-2 rounded-full shrink-0", dotColor)} />
      <span className="truncate">{label}</span>
    </button>
  );
}

export function Phase1HeaderTag({ project, onClick }: Phase1HeaderTagProps) {
  if (!project) return null;

  const phase1 = project.stages?.implementation?.phase1;
  const implStage = project.stages?.implementation;

  const responsible =
    phase1?.responsible?.trim() ||
    implStage?.responsible?.trim() ||
    project.responsibleImplementation?.trim() ||
    "";

  // As datas de previsão/confirmação da Fase 1 devem vir EXCLUSIVAMENTE de phase1.startDate e phase1.endDate.
  // Se os campos "Início" e "Término" na Fase 1 foram limpos, não exibe tag com datas residuais da etapa pai.
  const formattedStart = formatPhase1Date(phase1?.startDate);
  const formattedEnd = formatPhase1Date(phase1?.endDate);

  // Se o projeto não tiver essas informações preenchidas na etapa, não deve aparecer nada
  if (!responsible || !formattedStart || !formattedEnd) {
    return null;
  }

  const isConfirmed = Boolean(phase1?.isConfirmed);
  const statusLabel = isConfirmed ? "confirmada" : "prevista";
  const label = `Implantação ${statusLabel} de ${formattedStart} a ${formattedEnd} - ${responsible}`;

  return (
    <PhaseTagButton
      label={label}
      isConfirmed={isConfirmed}
      variant="phase1"
      onClick={onClick}
    />
  );
}

export function Phase2HeaderTag({ project, onClick }: Phase1HeaderTagProps) {
  if (!project) return null;

  const phase2 = project.stages?.implementation?.phase2;
  const responsible = phase2?.responsible?.trim() || "";
  const formattedStart = formatPhase1Date(phase2?.startDate);
  const formattedEnd = formatPhase1Date(phase2?.endDate);

  if (!responsible || !formattedStart || !formattedEnd) {
    return null;
  }

  const isConfirmed = Boolean(phase2?.isConfirmed);
  const statusLabel = isConfirmed ? "confirmado" : "previsto";
  const label = `Retorno ${statusLabel} de ${formattedStart} a ${formattedEnd} - ${responsible}`;

  return (
    <PhaseTagButton
      label={label}
      isConfirmed={isConfirmed}
      variant="phase2"
      onClick={onClick}
    />
  );
}
