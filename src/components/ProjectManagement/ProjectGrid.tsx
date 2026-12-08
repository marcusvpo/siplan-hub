import { useState, useMemo, useEffect, useRef } from "react";
import { useProjectsList } from "@/hooks/useProjectsList";
import { useConversionQueue } from "@/hooks/useConversionQueue";
import { useProjectsV2 } from "@/hooks/useProjectsV2";
import { ProjectCardV3 } from "./ProjectCardV3";
import { ProjectModal } from "./ProjectModal";
import { ProjectV2 } from "@/types/ProjectV2";
import { Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AdvancedFilters } from "./AdvancedFilters";
import {
  ProjectNotesSearchDialog,
  NotesSearchSelection,
} from "./ProjectNotesSearchDialog";
import { useFilterStore } from "@/stores/filterStore";
import { cn, normalizeText } from "@/lib/utils";
import { matchesProjectStageFilter } from "@/lib/project-stage-filters";
import { MAIN_SYSTEMS } from "@/utils/projectSpecialty";
import { usePermissions } from "@/hooks/usePermissions";
import { useCommercialBacklogByProjectMap } from "@/hooks/useCommercialBacklog";
import {
  compareProjectsByCommercialPriority,
  hasCommercialAlerts,
} from "@/utils/commercial-priority-farol";
import type { CommercialBacklogEntryRow } from "@/integrations/supabase/types";

export function ProjectGrid() {
  const {
    searchQuery,
    viewPreset,
    healthScore,
    currentStage,
    stageStatus,
    projectLeader,
    systemType,
    commercialFarol,
    sortOrder,
    dateFrom,
    dateTo,
  } = useFilterStore();

  const { hasPermission } = usePermissions();
  const canViewCommercialPriority =
    typeof hasPermission === "function"
      ? hasPermission("commercial_prioritization", "view")
      : false;

  const { data: commercialBacklogMap } = useCommercialBacklogByProjectMap(
    canViewCommercialPriority,
  );
  const emptyCommercialMap = useMemo(
    () => new Map<string, CommercialBacklogEntryRow>(),
    [],
  );
  const commercialMap = commercialBacklogMap ?? emptyCommercialMap;

  const {
    projects,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useProjectsList(searchQuery, viewPreset);

  const { updateProject, deleteProject } = useProjectsV2();
  const { getItemByProjectId, removeFromQueue } = useConversionQueue();
  const [selectedProject, setSelectedProject] =
    useState<Partial<ProjectV2> | null>(null);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [modalInitialTab, setModalInitialTab] = useState<string | undefined>(undefined);
  const [modalInitialStepId, setModalInitialStepId] = useState<string | undefined>(undefined);
  const [notesSearchOpen, setNotesSearchOpen] = useState(false);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Pagination State
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const closedIdRef = useRef<string | null>(null);

  // Reset to page 1 on filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    viewPreset,
    healthScore,
    currentStage,
    stageStatus,
    projectLeader,
    systemType,
    commercialFarol,
    sortOrder,
    dateFrom,
    dateTo,
  ]);

  // Open project from URL if present
  useEffect(() => {
    const projectId = searchParams.get("id") || searchParams.get("project");
    const tabParam = searchParams.get("tab") || undefined;
    if (!projectId) {
      closedIdRef.current = null;
      return;
    }

    // Do not re-open if user explicitly closed this project modal
    if (closedIdRef.current === projectId) {
      return;
    }

    if (projectId !== selectedProject?.id) {
      const foundInList = projects.find((p) => p.id === projectId);
      setModalInitialTab(tabParam);
      setSelectedProject(foundInList || ({ id: projectId } as Partial<ProjectV2>));
    }
  }, [searchParams, projects, selectedProject]);

  const handleCloseModal = () => {
    const currentId = searchParams.get("id") || searchParams.get("project");
    if (currentId) {
      closedIdRef.current = currentId;
      const newParams = new URLSearchParams(searchParams);
      newParams.delete("id");
      newParams.delete("project");
      newParams.delete("tab");
      setSearchParams(newParams, { replace: true });
    }
    setModalInitialTab(undefined);
    setModalInitialStepId(undefined);
    setSelectedProject(null);
  };

  // Extract unique values for filter dropdowns
  const uniqueLeaders = useMemo(() => {
    const leaders = new Set<string>();
    projects.forEach((p) => {
      if (p.projectLeader) leaders.add(p.projectLeader);
    });
    return Array.from(leaders).sort();
  }, [projects]);

  const uniqueSystemTypes = useMemo(() => {
    const types = new Set<string>(MAIN_SYSTEMS);
    projects.forEach((p) => {
      if (p.systemType) types.add(p.systemType);
    });
    return Array.from(types).sort();
  }, [projects]);

  // Filter and Sort Logic
  const filteredAndSortedProjects = useMemo(() => {
    const normQuery = normalizeText(searchQuery);

    let result = projects.filter((project) => {
      // Search filter
      const clientName = project.clientName || "";
      const ticketNumber = project.ticketNumber || "";
      const matchesSearch =
        !normQuery ||
        normalizeText(clientName).includes(normQuery) ||
        normalizeText(ticketNumber).includes(normQuery);

      // View preset (status) filter
      let matchesPreset = true;
      const isPostInProgress = project.stages?.post?.status === "in-progress";

      if (viewPreset === "post") {
        matchesPreset = isPostInProgress;
      } else if (viewPreset === "active") {
        matchesPreset =
          project.globalStatus === "in-progress" &&
          !isPostInProgress;
      } else if (viewPreset === "paused") {
        matchesPreset = project.globalStatus === "blocked" && !isPostInProgress;
      } else if (viewPreset === "done") {
        matchesPreset =
          (project.globalStatus === "done" ||
            project.globalStatus === "archived") &&
          !isPostInProgress;
      }

      // Health score filter
      const matchesHealth =
        healthScore === "all" || project.healthScore === healthScore;

      // Current stage filter
      const matchesStage = matchesProjectStageFilter(
        project,
        currentStage,
        stageStatus,
      );

      // Project leader filter
      const matchesLeader =
        !projectLeader || project.projectLeader === projectLeader;

      // System type filter
      const matchesSystemType =
        !systemType || project.systemType === systemType;

      // Commercial priority farol filter
      let matchesCommercialFarol = true;
      if (canViewCommercialPriority && commercialFarol !== "all") {
        const commercialEntry = commercialMap.get(project.id) ?? null;
        if (commercialFarol === "with_alerts") {
          matchesCommercialFarol = hasCommercialAlerts(commercialEntry);
        } else {
          matchesCommercialFarol = commercialEntry?.priority_level === commercialFarol;
        }
      }

      // Date range filter
      let matchesDateRange = true;
      if (dateFrom) {
        const projectDate = new Date(project.createdAt);
        const fromDate = new Date(dateFrom);
        matchesDateRange = projectDate >= fromDate;
      }
      if (dateTo && matchesDateRange) {
        const projectDate = new Date(project.createdAt);
        const toDate = new Date(dateTo);
        toDate.setHours(23, 59, 59, 999);
        matchesDateRange = projectDate <= toDate;
      }

      return (
        matchesSearch &&
        matchesPreset &&
        matchesHealth &&
        matchesStage &&
        matchesLeader &&
        matchesSystemType &&
        matchesCommercialFarol &&
        matchesDateRange
      );
    });

    // Sort
    result = [...result].sort((a, b) => {
      switch (sortOrder) {
        case "commercial-priority":
          if (canViewCommercialPriority) {
            return compareProjectsByCommercialPriority(a, b, commercialMap);
          }
          return (
            new Date(b.lastUpdatedAt).getTime() -
            new Date(a.lastUpdatedAt).getTime()
          );
        case "alpha-asc":
          return (a.clientName || "").localeCompare(b.clientName || "");
        case "alpha-desc":
          return (b.clientName || "").localeCompare(a.clientName || "");
        case "uat-desc": {
          const diff =
            new Date(b.lastUpdatedAt).getTime() -
            new Date(a.lastUpdatedAt).getTime();
          if (diff !== 0) return diff;
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        }
        case "uat-asc": {
          const diff =
            new Date(a.lastUpdatedAt).getTime() -
            new Date(b.lastUpdatedAt).getTime();
          if (diff !== 0) return diff;
          return (
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
        }
        case "created-desc":
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        case "created-asc":
          return (
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
        case "progress-desc":
          return (b.overallProgress || 0) - (a.overallProgress || 0);
        case "progress-asc":
          return (a.overallProgress || 0) - (b.overallProgress || 0);
        default:
          return 0;
      }
    });

    return result;
  }, [
    projects,
    searchQuery,
    viewPreset,
    healthScore,
    currentStage,
    stageStatus,
    projectLeader,
    systemType,
    commercialFarol,
    canViewCommercialPriority,
    commercialMap,
    sortOrder,
    dateFrom,
    dateTo,
  ]);

  const totalItems = filteredAndSortedProjects.length;
  const totalPages = Math.ceil(totalItems / pageSize);

  const paginatedProjects = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredAndSortedProjects.slice(
      startIndex,
      startIndex + pageSize
    );
  }, [filteredAndSortedProjects, currentPage, pageSize]);

  const toggleSelection = (id: string, selected: boolean) => {
    if (selected) {
      if (selectedProjectIds.length >= 3) return;
      setSelectedProjectIds([...selectedProjectIds, id]);
    } else {
      setSelectedProjectIds(selectedProjectIds.filter((pid) => pid !== id));
    }
  };

  const handleSelectFromNotesSearch = (selection: NotesSearchSelection) => {
    const foundInList = projects.find((p) => p.id === selection.projectId);
    setModalInitialTab(selection.targetTab);
    setModalInitialStepId(selection.targetStepId);
    setSelectedProject(
      foundInList || ({ id: selection.projectId } as Partial<ProjectV2>),
    );
  };

  const handleCompare = () => {
    if (selectedProjectIds.length < 2) return;
    navigate(`/compare?ids=${selectedProjectIds.join(",")}`);
  };

  return (
    <div className="min-w-0 space-y-4 overflow-x-hidden" data-testid="projects-grid">
      {/* Advanced Filters */}
      <AdvancedFilters
        leaders={uniqueLeaders}
        systemTypes={uniqueSystemTypes}
        onCompare={handleCompare}
        selectedCount={selectedProjectIds.length}
        onOpenNotesSearch={() => setNotesSearchOpen(true)}
        showCommercialPriority={canViewCommercialPriority}
      />

      {/* Content Area */}
      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {/* Results Count */}
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5 text-xs text-muted-foreground sm:text-sm">
            <span>
              {filteredAndSortedProjects.length} projeto
              {filteredAndSortedProjects.length !== 1 ? "s" : ""} encontrado
              {filteredAndSortedProjects.length !== 1 ? "s" : ""}
            </span>
            {selectedProjectIds.length > 0 && (
              <span className="text-primary font-medium">
                {selectedProjectIds.length} selecionado
                {selectedProjectIds.length !== 1 ? "s" : ""}
              </span>
            )}
          </div>

          {/* List of Projects with Pagination */}
          {paginatedProjects.length > 0 ? (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col justify-between">
              <div className="min-w-0 space-y-4 px-0.5 pt-1 sm:space-y-3 sm:pr-2">
                {paginatedProjects.map((project) => (
                  <ProjectCardV3
                    key={project.id}
                    project={project as ProjectV2}
                    onClick={() => {
                      setModalInitialTab(undefined);
                      setModalInitialStepId(undefined);
                      setSelectedProject(project);
                    }}
                    selected={selectedProjectIds.includes(project.id)}
                    onSelect={(selected) =>
                      toggleSelection(project.id, selected)
                    }
                    engineStatus={
                      getItemByProjectId(project.id)?.engineStatus
                    }
                    commercialEntry={
                      canViewCommercialPriority
                        ? commercialMap.get(project.id) ?? null
                        : null
                    }
                    onAction={(action, project) => {
                      if (action === "openSecondaryProducts") {
                        setModalInitialTab("secondary_products");
                        setSelectedProject(project);
                        return;
                      }
                      if (action === "delete") {
                        if (
                          confirm(
                            `Tem certeza que deseja excluir o projeto "${project.clientName}"?\n\nEsta ação é irreversível e apagará TODOS os dados relacionados a este projeto permanentemente.`,
                          )
                        ) {

                          (deleteProject as any).mutate(project.id);
                        }
                      } else if (action === "removeFromQueue") {
                        if (
                          confirm(
                            `Tem certeza que deseja remover o projeto "${project.clientName}" da fila de conversão?`,
                          )
                        ) {
                          const queueItem = getItemByProjectId(project.id);
                          if (queueItem) {
                            removeFromQueue(queueItem.id, project.id);
                          } else {
                            console.error(
                              "Queue item not found for project:",
                              project.id,
                            );
                          }
                        }
                      }
                    }}
                  />
                ))}
              </div>

              {/* Pagination Controls */}
              {totalItems > 0 && (
                <div className="mt-6 flex min-w-0 flex-col items-stretch justify-between gap-4 border-t pt-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-col items-center gap-2 text-xs text-muted-foreground min-[380px]:flex-row min-[380px]:flex-wrap min-[380px]:justify-center sm:gap-x-6">
                    <span>
                      Mostrando <span className="font-medium">{totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1}</span> a{" "}
                      <span className="font-medium">
                        {Math.min(currentPage * pageSize, totalItems)}
                      </span>{" "}
                      de <span className="font-medium">{totalItems}</span> projetos
                    </span>
                    
                    <div className="flex items-center gap-1.5">
                      <span>Itens por página:</span>
                      <Select
                        value={String(pageSize)}
                        onValueChange={(val) => {
                          setPageSize(Number(val));
                          setCurrentPage(1);
                        }}
                      >
                        <SelectTrigger className="h-7 w-[64px] text-xs">
                          <SelectValue placeholder={String(pageSize)} />
                        </SelectTrigger>
                        <SelectContent>
                          {[3, 5, 10, 50, 100].map((size) => (
                            <SelectItem key={size} value={String(size)} className="text-xs">
                              {size}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {totalPages > 1 && (
                    <div className="flex flex-wrap items-center justify-center gap-1.5" aria-label="Paginação de projetos">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                        disabled={currentPage === 1}
                        className="h-8 w-8 p-0"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      
                      {Array.from({ length: totalPages }).map((_, idx) => {
                        const pageNum = idx + 1;
                        if (
                          pageNum === 1 ||
                          pageNum === totalPages ||
                          (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)
                        ) {
                          return (
                            <Button
                              key={pageNum}
                              variant={currentPage === pageNum ? "default" : "outline"}
                              size="sm"
                              onClick={() => setCurrentPage(pageNum)}
                              className="h-8 w-8 text-xs p-0"
                            >
                              {pageNum}
                            </Button>
                          );
                        } else if (
                          pageNum === currentPage - 2 ||
                          pageNum === currentPage + 2
                        ) {
                          return <span key={pageNum} className="px-1 text-xs text-muted-foreground">...</span>;
                        }
                        return null;
                      })}

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                        disabled={currentPage === totalPages}
                        className="h-8 w-8 p-0"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-20">
              <div className="text-6xl mb-4">🔍</div>
              <h3 className="text-lg font-semibold text-muted-foreground mb-2">
                Nenhum projeto encontrado
              </h3>
              <p className="text-sm text-muted-foreground">
                Tente ajustar os filtros ou realizar uma nova busca
              </p>
            </div>
          )}
        </>
      )}

      {/* Free-text Notes Search Dialog */}
      <ProjectNotesSearchDialog
        open={notesSearchOpen}
        onOpenChange={setNotesSearchOpen}
        onSelectProject={handleSelectFromNotesSearch}
      />

      {/* Modal */}
      <ProjectModal
        project={selectedProject as ProjectV2}
        open={!!selectedProject}
        initialTab={modalInitialTab}
        initialStepId={modalInitialStepId}
        commercialEntry={
          canViewCommercialPriority && selectedProject?.id
            ? commercialMap.get(selectedProject.id) ?? null
            : null
        }
        onOpenChange={(open) => !open && handleCloseModal()}
        onUpdate={(updatedProject) => {
          updateProject.mutate({
            projectId: updatedProject.id,
            updates: {
              ...updatedProject,
            },
          });
        }}
      />
    </div>
  );
}
