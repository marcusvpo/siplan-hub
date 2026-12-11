import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  useConversionQueue,
  type ConversionQueueItem,
} from "@/hooks/useConversionQueue";
import { useConversionIssues } from "@/hooks/useConversionIssues";
import { useTeamAreas } from "@/hooks/useTeamAreas";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { useIsMobile } from "@/hooks/use-mobile";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowRight,
  Cog,
  Columns3,
  Database,
  List,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import { ConversionQueueBoard } from "@/components/conversion/ConversionQueueBoard";
import {
  ConversionTeamBar,
  type ConversionAssigneeFilter,
} from "@/components/conversion/ConversionTeamBar";
import { ConversionHomologationsTab } from "@/components/conversion/ConversionHomologationsTab";
import { ConversionIssuesTab } from "@/components/conversion/ConversionIssuesTab";
import { ConversionFinishedTab } from "@/components/conversion/ConversionFinishedTab";
import { ConversionDetailDrawer } from "@/components/conversion/ConversionDetailDrawer";
import { SendHomologationRoundDialog } from "@/components/conversion/SendHomologationRoundDialog";
import {
  buildFinishedGroups,
  countOpenIssuesByProject,
  getConversionBaton,
  getConversionWorkStageLabel,
  isActiveConversionQueueItem,
  type ConversionWorkStage,
} from "@/utils/conversion-queue-status";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const TABS = ["queue", "homologations", "issues", "finished"] as const;
const ASSIGNEE_PARAM = "analista";

function matchesAssignee(
  assignedTo: string | null | undefined,
  filter: ConversionAssigneeFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "unassigned") return !assignedTo;
  return assignedTo === filter;
}

export default function Conversion() {
  const { user, fullName, teams, permissionsLoaded } = useAuth();
  const { hasPermission } = usePermissions();
  const isMobile = useIsMobile();
  const [searchParams, setSearchParams] = useSearchParams();

  const currentUserId = user?.id || "";
  const currentUserName =
    fullName || user?.user_metadata?.full_name || user?.email || "Analista";

  // RBAC puro (sem gates legados de team === "conversion")
  const canEdit = hasPermission("conversion_home", "edit");
  const canExecute = hasPermission("conversion_home", "execute");
  const canWrite = canEdit || canExecute;
  const canViewEngines = hasPermission("conversion_engines", "view");

  const {
    queue,
    loading,
    assignToMe,
    transferTo,
    updateQueueStatus,
    updatePriority,
    updateWorkStage,
    removeFromQueue,
    refetch,
  } = useConversionQueue({ userId: currentUserId });

  const { issues = [] } = useConversionIssues();
  const { members = [] } = useTeamAreas();

  const initialTab = searchParams.get("tab") || "queue";
  const [activeTab, setActiveTab] = useState<string>(
    (TABS as readonly string[]).includes(initialTab) ? initialTab : "queue",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [systemFilter, setSystemFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [sendRoundItem, setSendRoundItem] = useState<ConversionQueueItem | null>(
    null,
  );

  const isConversionMember = Array.isArray(teams) && teams.includes("conversion");

  // Filtro por responsável sincronizado com ?analista= (sempre por id / assignedTo).
  // "all" é gravado explicitamente na URL para não reativar a visão padrão do analista.
  const assigneeFilter: ConversionAssigneeFilter =
    searchParams.get(ASSIGNEE_PARAM) || "all";

  const handleAssigneeChange = (next: ConversionAssigneeFilter) => {
    const params = new URLSearchParams(searchParams);
    params.set(ASSIGNEE_PARAM, next);
    setSearchParams(params, { replace: true });
  };

  // Visão padrão: quem é da Conversão abre direto na própria fila (uma vez por montagem)
  const defaultAssigneeAppliedRef = useRef(false);
  useEffect(() => {
    if (defaultAssigneeAppliedRef.current) return;
    // Aguarda o perfil (teams) carregar antes de decidir a visão padrão
    if (!currentUserId || permissionsLoaded === false) return;
    defaultAssigneeAppliedRef.current = true;
    if (searchParams.has(ASSIGNEE_PARAM) || !isConversionMember) return;
    const params = new URLSearchParams(searchParams);
    params.set(ASSIGNEE_PARAM, currentUserId);
    setSearchParams(params, { replace: true });
  }, [currentUserId, isConversionMember, permissionsLoaded, searchParams, setSearchParams]);

  // Deep-link via URL (?projectId=... & ?tab=...)
  useEffect(() => {
    const urlTab = searchParams.get("tab");
    if (urlTab && (TABS as readonly string[]).includes(urlTab)) {
      setActiveTab(urlTab);
    }
    const urlProjectId = searchParams.get("projectId");
    if (urlProjectId && queue.length > 0) {
      const match = queue.find((q) => q.projectId === urlProjectId);
      if (match) {
        setSelectedItemId(match.id);
      }
    }
  }, [searchParams, queue]);

  const selectedItem = useMemo(
    () => queue.find((item) => item.id === selectedItemId) || null,
    [queue, selectedItemId],
  );

  const teamMembers = useMemo(
    () =>
      members
        .filter((member) => member.area === "conversion")
        .map((member) => ({ id: member.id, name: member.name })),
    [members],
  );

  const nonCancelledQueue = useMemo(
    () => queue.filter((item) => item.queueStatus !== "cancelled"),
    [queue],
  );

  const systemOptions = useMemo(() => {
    const set = new Set<string>();
    nonCancelledQueue.forEach((item) => {
      if (item.systemType) set.add(item.systemType);
    });
    return Array.from(set).sort();
  }, [nonCancelledQueue]);

  // Itens não cancelados filtrados por responsável, busca e sistema (base de Fila e Homologações)
  const filteredQueue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return nonCancelledQueue.filter((item) => {
      if (!matchesAssignee(item.assignedTo, assigneeFilter)) return false;
      if (systemFilter !== "all" && item.systemType !== systemFilter) return false;
      if (!q) return true;
      return [
        item.clientName,
        item.ticketNumber,
        item.legacySystem,
        item.systemType,
        item.assignedToName,
        item.homologationAnalystName,
        getConversionWorkStageLabel(item.workStage),
      ].some((value) => value?.toLowerCase().includes(q));
    });
  }, [nonCancelledQueue, searchQuery, systemFilter, assigneeFilter]);

  // Fila: só o trabalho ativo da Conversão (sem pendentes pausadas ou com Implantação iniciada)
  const queueCount = useMemo(
    () => filteredQueue.filter((item) => isActiveConversionQueueItem(item)).length,
    [filteredQueue],
  );

  const finishedWithIssuesCount = useMemo(
    () =>
      buildFinishedGroups(filteredQueue, countOpenIssuesByProject(issues)).withIssues
        .length,
    [filteredQueue, issues],
  );

  const withImplementerCount = useMemo(
    () =>
      filteredQueue.filter(
        (item) => getConversionBaton(item.queueStatus).holder === "implementation",
      ).length,
    [filteredQueue],
  );

  const activeIssuesCount = useMemo(
    () =>
      issues.filter(
        (issue) =>
          (issue.status === "open" || issue.status === "in_progress") &&
          matchesAssignee(issue.assignedTo, assigneeFilter),
      ).length,
    [issues, assigneeFilter],
  );

  const handleTabChange = (nextTab: string) => {
    setActiveTab(nextTab);
    const next = new URLSearchParams(searchParams);
    next.set("tab", nextTab);
    setSearchParams(next, { replace: true });
  };

  const handleOpenDetails = (item: ConversionQueueItem) => {
    setSelectedItemId(item.id);
    const next = new URLSearchParams(searchParams);
    next.set("projectId", item.projectId);
    setSearchParams(next, { replace: true });
  };

  const handleCloseDetails = (open: boolean) => {
    if (!open) {
      setSelectedItemId(null);
      if (searchParams.has("projectId")) {
        const next = new URLSearchParams(searchParams);
        next.delete("projectId");
        setSearchParams(next, { replace: true });
      }
    }
  };

  const handleAssignToMe = async (item: ConversionQueueItem) => {
    if (!canWrite) {
      toast.error("Você não tem permissão para assumir conversões.");
      return;
    }
    const ok = await assignToMe(
      item.id,
      currentUserId,
      currentUserName,
      item.projectId,
    );
    if (ok) toast.success(`Conversão de ${item.clientName} assumida!`);
  };

  const handleUpdateWorkStage = async (
    item: ConversionQueueItem,
    stage: ConversionWorkStage | null,
  ) => {
    if (!canWrite) {
      toast.error("Você não tem permissão para alterar a etapa da conversão.");
      return;
    }
    const ok = await updateWorkStage(item.id, stage);
    if (ok) {
      toast.success(
        stage
          ? `Etapa atualizada: ${getConversionWorkStageLabel(stage)}`
          : "Etapa da conversão removida",
      );
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refetch();
    } finally {
      setIsRefreshing(false);
    }
  };

  const showFilters =
    activeTab === "queue" || activeTab === "homologations" || activeTab === "finished";

  return (
    <div
      data-testid="conversion-activities-page"
      data-viewport={isMobile ? "mobile" : "desktop"}
      className="flex min-w-0 flex-1 flex-col gap-3 px-4 py-3 sm:px-6 sm:py-4 md:h-full md:max-h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] md:min-h-0 md:overflow-hidden"
    >
      {/* Cabeçalho compacto */}
      <div className="flex min-w-0 shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight sm:text-xl">
            <Database className="h-5 w-5 shrink-0 text-primary" />
            <span className="truncate">Gestão de Conversão</span>
          </h1>
          <p className="text-xs text-muted-foreground">
            Fila da equipe, homologações e pendências
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isRefreshing}
            onClick={handleRefresh}
            className="h-9 gap-1.5 text-xs sm:h-8"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")} />
            <span className="hidden sm:inline">Atualizar</span>
          </Button>

          {canViewEngines && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 gap-1.5 text-xs sm:h-8"
            >
              <Link to="/conversion/engines">
                <Cog className="h-3.5 w-3.5" />
                Motores
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Carga por pessoa: cada card filtra Fila, Homologações e Pendências */}
      <ConversionTeamBar
        items={nonCancelledQueue}
        members={teamMembers}
        currentUserId={currentUserId}
        value={assigneeFilter}
        onChange={handleAssigneeChange}
        isConversionMember={isConversionMember}
      />

      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        className="flex min-h-0 flex-1 flex-col gap-2.5"
      >
        <div className="flex shrink-0 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <TabsList className="grid h-auto w-full grid-cols-4 sm:w-auto">
            <TabsTrigger value="queue" className="min-h-8 gap-1.5 px-3 text-xs">
              Fila
              <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                {queueCount}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="homologations" className="min-h-8 gap-1.5 px-3 text-xs">
              Homologações
              <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                {withImplementerCount}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="issues" className="min-h-8 gap-1.5 px-3 text-xs">
              Pendências
              <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                {activeIssuesCount}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="finished" className="min-h-8 gap-1.5 px-3 text-xs">
              Finalizadas
              {finishedWithIssuesCount > 0 && (
                <Badge
                  variant="outline"
                  title="Finalizadas com pendência aberta"
                  className="h-4 border-amber-500/40 bg-amber-500/10 px-1.5 text-[10px] text-amber-800 dark:text-amber-300"
                >
                  {finishedWithIssuesCount}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          {showFilters && (
            <div
              data-testid="conversion-activities-filters"
              className="flex flex-1 flex-col gap-1.5 sm:flex-row sm:items-center lg:justify-end"
            >
              <div className="relative min-w-0 flex-1 sm:max-w-xs">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  aria-label="Buscar atividades"
                  placeholder="Buscar cartório, nº chamado, legado ou analista..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-10 pl-8 text-base sm:h-8 sm:text-xs"
                />
              </div>

              <Select value={systemFilter} onValueChange={setSystemFilter}>
                <SelectTrigger
                  aria-label="Filtrar atividades por sistema"
                  className="h-10 w-full text-xs sm:h-8 sm:w-[160px]"
                >
                  <SelectValue placeholder="Sistema" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os sistemas</SelectItem>
                  {systemOptions.map((sys) => (
                    <SelectItem key={sys} value={sys}>
                      {sys}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {activeTab === "queue" && (
                <div
                  role="group"
                  aria-label="Modo de visualização"
                  className="inline-flex h-10 shrink-0 items-center self-start rounded-md border bg-muted/40 p-0.5 sm:h-8 sm:self-auto"
                >
                  <Button
                    type="button"
                    size="sm"
                    variant={viewMode === "kanban" ? "secondary" : "ghost"}
                    className="h-full gap-1 px-2 text-xs sm:h-7"
                    onClick={() => setViewMode("kanban")}
                    aria-pressed={viewMode === "kanban"}
                  >
                    <Columns3 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Kanban</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={viewMode === "list" ? "secondary" : "ghost"}
                    className="h-full gap-1 px-2 text-xs sm:h-7"
                    onClick={() => setViewMode("list")}
                    aria-pressed={viewMode === "list"}
                  >
                    <List className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Lista</span>
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <TabsContent
            value="queue"
            className="mt-0 flex min-h-0 flex-1 flex-col gap-2 data-[state=inactive]:hidden"
          >
            {loading ? (
              <div className="flex flex-1 items-center justify-center py-12">
                <Loader2 className="h-7 w-7 animate-spin text-primary" />
              </div>
            ) : (
              <>
                {withImplementerCount > 0 && (
                  <button
                    type="button"
                    data-testid="conversion-with-implementer-link"
                    onClick={() => handleTabChange("homologations")}
                    className="inline-flex shrink-0 items-center gap-1 self-start text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {withImplementerCount}{" "}
                    {withImplementerCount === 1
                      ? "conversão com o implantador"
                      : "conversões com o implantador"}
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-0.5 font-medium text-indigo-700 dark:text-indigo-300">
                      Ver Homologações
                      <ArrowRight className="h-3 w-3" />
                    </span>
                  </button>
                )}
                <ConversionQueueBoard
                  items={filteredQueue}
                  viewMode={viewMode}
                  canWrite={canWrite}
                  onSelectItem={handleOpenDetails}
                  onAssignToMe={handleAssignToMe}
                  onOpenSendHomologation={(item) => setSendRoundItem(item)}
                  onUpdateWorkStage={handleUpdateWorkStage}
                  currentUserId={currentUserId}
                  isGeneralView={assigneeFilter === "all"}
                />
              </>
            )}
          </TabsContent>

          <TabsContent
            value="homologations"
            forceMount
            data-testid="conversion-homologations-panel"
            className="mt-0 min-h-0 flex-1 overflow-y-auto pr-1 data-[state=inactive]:hidden"
          >
            <ConversionHomologationsTab
              items={filteredQueue}
              canWrite={canWrite}
              onOpenDetails={handleOpenDetails}
              onResendRound={(item) => setSendRoundItem(item)}
              currentUserId={currentUserId}
            />
          </TabsContent>

          <TabsContent
            value="issues"
            forceMount
            data-testid="conversion-issues-panel"
            className="mt-0 min-h-0 flex-1 overflow-y-auto pr-1 data-[state=inactive]:hidden"
          >
            <ConversionIssuesTab
              currentUserId={currentUserId}
              currentUserName={currentUserName}
              assigneeFilter={assigneeFilter}
            />
          </TabsContent>

          <TabsContent
            value="finished"
            data-testid="conversion-finished-panel"
            className="mt-0 min-h-0 flex-1 overflow-y-auto pr-1 data-[state=inactive]:hidden"
          >
            <ConversionFinishedTab
              items={filteredQueue}
              canWrite={canWrite}
              currentUserId={currentUserId}
              onOpenDetails={handleOpenDetails}
            />
          </TabsContent>
        </div>
      </Tabs>

      {/* Drawer unificado de detalhe */}
      <ConversionDetailDrawer
        open={Boolean(selectedItem)}
        onOpenChange={handleCloseDetails}
        item={selectedItem}
        currentUserId={currentUserId}
        currentUserName={currentUserName}
        onAssignToMe={handleAssignToMe}
        onTransfer={transferTo}
        onUpdateStatus={updateQueueStatus}
        onUpdatePriority={updatePriority}
        onUpdateWorkStage={updateWorkStage}
        onRemoveFromQueue={removeFromQueue}
        onOpenSendHomologation={(item) => setSendRoundItem(item)}
      />

      {/* Modal 1-passo para enviar / reenviar rodada de homologação */}
      <SendHomologationRoundDialog
        open={Boolean(sendRoundItem)}
        onOpenChange={(open) => !open && setSendRoundItem(null)}
        item={sendRoundItem}
      />
    </div>
  );
}
