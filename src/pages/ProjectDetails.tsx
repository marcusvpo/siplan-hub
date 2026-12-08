import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { useProjectDetails } from "@/hooks/useProjectDetails";
import { useProjectsV2 } from "@/hooks/useProjectsV2";
import { usePermissions } from "@/hooks/usePermissions";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Pencil, X, PackageCheck, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";
import { GeneralInfoTab } from "@/components/ProjectManagement/Tabs/GeneralInfoTab";
import { StepsTab } from "@/components/ProjectManagement/Tabs/StepsTab";
import { FilesTab } from "@/components/ProjectManagement/Tabs/FilesTab";
import { LogsTab } from "@/components/ProjectManagement/Tabs/LogsTab";
import { RoadmapManager } from "@/components/ProjectManagement/RoadmapManager";
import { EditProjectTab } from "@/components/ProjectManagement/Tabs/EditProjectTab";
import { Chamado0800Tab } from "@/components/ProjectManagement/Tabs/Chamado0800Tab"; // Tab 0800
import { PosImplantacaoTab } from "@/components/ProjectManagement/Tabs/PosImplantacaoTab";
import { SecondaryProductsTab } from "@/components/ProjectManagement/Tabs/SecondaryProductsTab";
import { ProjectTransitionTab } from "@/components/ProjectManagement/Tabs/ProjectTransitionTab";
import { ProjectV2 } from "@/types/ProjectV2";
import { useQueryClient } from "@tanstack/react-query";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import { cn } from "@/lib/utils";
import { OrionAdminAnimatedButton } from "@/components/ProjectManagement/OrionAdminAnimatedButton";
import { SiplanSkillsHeaderButton } from "@/components/ProjectManagement/SiplanSkillsHeaderButton";
import { recordProjectButtonLog, recordProjectViewLog } from "@/services/projectLogService";

export default function ProjectDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  const [activeTab, setActiveTab] = useState(() => searchParams.get("tab") || "general");
  const [targetSecondaryProduct, setTargetSecondaryProduct] = useState<string | null>(null);
  const [activeStepId, setActiveStepId] = useState<string | undefined>(undefined);
  const { canEditProjects } = usePermissions();
  const { updateProject } = useProjectsV2();

  const handleProductBadgeClick = (productName: string) => {
    setTargetSecondaryProduct(productName);
    setActiveTab("secondary_products");
    if (id) {
      void recordProjectButtonLog({
        projectId: id,
        category: "secondary_products",
        tabLabel: "Cabeçalho do Projeto",
        buttonLabel: `Atalho Produto Secundário (${productName})`,
        message: `Atalho do produto secundário "${productName}" acionado no cabeçalho da página`,
        queryClient,
      });
    }
  };

  const handleOpenOrionAdmin = () => {
    setActiveTab("steps");
    setActiveStepId("environment");
    if (id) {
      void recordProjectButtonLog({
        projectId: id,
        category: "stages",
        tabLabel: "Cabeçalho do Projeto",
        stageId: "environment",
        stageLabel: "4. Preparação de Ambiente",
        buttonLabel: "Orion Admin",
        message: 'Botão "Orion Admin" acionado no cabeçalho da página do projeto',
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

  useEffect(() => {
    const requestedTab = searchParams.get("tab");
    if (requestedTab) {
      setActiveTab(requestedTab);
    }
  }, [searchParams]);

  const { project, isLoading, error } = useProjectDetails(id || null);

  useEffect(() => {
    if (id) {
      void recordProjectViewLog(id, "page", queryClient);
    }
  }, [id, queryClient]);

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-[80vh] gap-4">
        <h2 className="text-2xl font-bold text-destructive">Erro ao carregar projeto</h2>
        <Button onClick={() => navigate("/projects")}>Voltar para Projetos</Button>
      </div>
    );
  }

  const handleUpdate = (updatedProject: ProjectV2) => {
    // Invalidate and refetch or set local data
    queryClient.setQueryData(["projectDetails", id], updatedProject);
    updateProject.mutate({
      projectId: updatedProject.id,
      updates: updatedProject
    });
  };

  return (
    <div className="flex flex-col flex-1 bg-background">
      {/* Header */}
      <div className="px-4 md:px-6 py-2.5 border-b flex flex-row items-start justify-between gap-4 sticky top-0 bg-background z-20">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <Button variant="ghost" size="icon" onClick={() => navigate("/projects")} className="shrink-0 h-8 w-8 mt-0.5">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          
          {isLoading ? (
            <Skeleton className="h-6 w-64" />
          ) : (
            <div className="flex flex-col min-w-0 flex-1 gap-1">
              <h1 className="text-lg font-bold tracking-tight text-foreground break-words leading-tight" title={project?.clientName}>
                {project?.clientName}
              </h1>
              
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <EllevoTicketLink
                  ticketNumber={project?.ticketNumber}
                  className="shrink-0 rounded-md border border-primary/20 bg-primary/10 px-2 py-0.5 text-[11px] font-extrabold text-primary"
                />
                <Badge variant="secondary" className="bg-slate-700 text-white hover:bg-slate-800 text-xs py-0.5 px-2 shrink-0">
                  {project?.systemType}
                </Badge>

                {project?.products?.map((product) => (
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

                {project?.relatedTickets && project.relatedTickets.length > 0 && (
                  <div className="hidden md:block h-3.5 w-px bg-border mx-0.5 shrink-0" />
                )}

                {project?.relatedTickets?.map((ticket, index) => (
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
              <p className="text-[11px] text-muted-foreground">Detalhes e gerenciamento do projeto.</p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 mt-0.5">
          <SiplanSkillsHeaderButton
            project={project}
          />
          <OrionAdminAnimatedButton
            project={project}
            onClick={handleOpenOrionAdmin}
          />

          {canEditProjects && !isLoading && (
            <Button
              variant={isEditing ? "destructive" : "outline"}
              size="sm"
              onClick={() => {
                const nextEditing = !isEditing;
                setIsEditing(nextEditing);
                if (id) {
                  void recordProjectButtonLog({
                    projectId: id,
                    category: "edit",
                    tabLabel: "Cabeçalho do Projeto",
                    buttonLabel: nextEditing ? "Editar Projeto" : "Cancelar Edição",
                    message: nextEditing
                      ? "Modo de edição cadastral do projeto aberto"
                      : "Modo de edição cadastral do projeto fechado",
                    queryClient,
                  });
                }
              }}
              className="gap-2 h-8 text-xs"
            >
              {isEditing ? (
                <>
                  <X className="h-3.5 w-3.5" /> Cancelar Edição
                </>
              ) : (
                <>
                  <Pencil className="h-3.5 w-3.5" /> Editar Projeto
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="p-6 space-y-8 max-w-[98%] mx-auto w-full">
          <Skeleton className="h-32 w-full rounded-xl" />
          <div className="grid grid-cols-12 gap-6">
            <Skeleton className="col-span-8 h-[400px] rounded-xl" />
            <Skeleton className="col-span-4 h-[400px] rounded-xl" />
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col">
          <Tabs
            value={activeTab}
            onValueChange={(val) => {
              setActiveTab(val);
              setIsEditing(false);
            }}
            className="flex-1"
          >
            <div className="border-b bg-muted/30 px-3 py-2 md:hidden">
              <label className="sr-only" htmlFor="project-detail-section">
                Seção do projeto
              </label>
              <select
                id="project-detail-section"
                value={activeTab}
                onChange={(event) => {
                  setActiveTab(event.target.value);
                  setIsEditing(false);
                }}
                className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm font-medium"
              >
                <option value="general">Informações Gerais</option>
                <option value="secondary_products">
                  Produtos Secundários
                  {(project?.secondaryTicketsCount || 0) > 0
                    ? ` (${project?.secondaryTicketsCount})`
                    : ""}
                </option>
                {project?.ticketNumber?.trim() && (
                  <option value="chamado_0800">Chamado 0800</option>
                )}
                <option value="steps">Etapas</option>
                <option value="files">Arquivos</option>
                <option value="logs">Logs</option>
                <option value="roadmap">Roadmap</option>
                <option value="pos_analysis">Análise Pós-Implantação</option>
                <option value="transition">Transição</option>
              </select>
            </div>
            <div className="hidden overflow-x-auto border-b bg-muted/30 px-4 scrollbar-none md:block md:px-6">
              <div className="mx-auto min-w-max max-w-[98%]">
                <TabsList className="h-12 bg-transparent p-0 gap-4 md:gap-8 flex-nowrap">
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
                    {(project?.secondaryTicketsCount || 0) > 0 && (
                      <span
                        className={cn(
                          "inline-flex h-4 min-w-[1.15rem] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none",
                          (project?.secondaryTicketsPendingCount || 0) > 0
                            ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40"
                            : "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40"
                        )}
                      >
                        {project?.secondaryTicketsCount}
                      </span>
                    )}
                  </TabsTrigger>
                  {project?.ticketNumber?.trim() && (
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
                </TabsList>
              </div>
            </div>

            <div className="p-3 sm:p-6">
              {isEditing && project ? (
                <div className="max-w-[98%] mx-auto">
                  <EditProjectTab project={project} onUpdate={handleUpdate} />
                </div>
              ) : project ? (
                <div className="max-w-[98%] mx-auto">
                  <TabsContent value="general" className="m-0 border-none p-0 outline-none">
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      <GeneralInfoTab 
                        project={project} 
                        onUpdate={handleUpdate}
                        onOpenSecondaryTab={() => setActiveTab("secondary_products")}
                        onStageClick={(id) => {
                          setActiveStepId(id);
                          setActiveTab("steps");
                        }}
                      />
                    </motion.div>
                  </TabsContent>
                  <TabsContent value="secondary_products" className="m-0 border-none p-0 outline-none">
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      <SecondaryProductsTab
                        project={project}
                        targetProduct={targetSecondaryProduct}
                        onTargetProductScrolled={() => setTargetSecondaryProduct(null)}
                      />
                    </motion.div>
                  </TabsContent>
                  <TabsContent value="steps" className="m-0 border-none p-0 outline-none">
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      <StepsTab 
                        project={project} 
                        onUpdate={handleUpdate} 
                        activeStepId={activeStepId}
                        onStepClick={(id) => setActiveStepId(id)}
                      />
                    </motion.div>
                  </TabsContent>
                  <TabsContent value="files" className="m-0 border-none p-0 outline-none">
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      <FilesTab project={project} onUpdate={handleUpdate} />
                    </motion.div>
                  </TabsContent>
                  <TabsContent value="logs" className="m-0 border-none p-0 outline-none">
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      <LogsTab project={project} />
                    </motion.div>
                  </TabsContent>
                  <TabsContent value="roadmap" className="m-0 border-none p-0 outline-none">
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      <RoadmapManager projectId={project.id} />
                    </motion.div>
                  </TabsContent>
                  <TabsContent value="pos_analysis" className="m-0 border-none p-0 outline-none">
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      <PosImplantacaoTab project={project} />
                    </motion.div>
                  </TabsContent>
                  <TabsContent value="transition" className="m-0 border-none p-0 outline-none">
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      <ProjectTransitionTab project={project} />
                    </motion.div>
                  </TabsContent>
                  {project?.ticketNumber?.trim() && (
                    <TabsContent value="chamado_0800" className="m-0 border-none p-0 outline-none">
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2 }}
                      >
                        <Chamado0800Tab project={project} />
                      </motion.div>
                    </TabsContent>
                  )}
                </div>
              ) : null}
            </div>
          </Tabs>
        </div>
      )}
    </div>
  );
}
