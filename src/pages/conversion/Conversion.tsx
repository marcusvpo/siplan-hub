import { useEffect, useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  useConversionQueue,
  type ConversionQueueItem,
} from "@/hooks/useConversionQueue";
import { useConversionIssues } from "@/hooks/useConversionIssues";
import { useConversionEnginesCatalogSummary } from "@/hooks/useConversionEngines";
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
  Database,
  Search,
  Clock,
  PlayCircle,
  Send,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Cog,
  X,
  RefreshCw,
  Columns3,
  List,
  Layers,
} from "lucide-react";
import { ConversionQueueBoard } from "@/components/conversion/ConversionQueueBoard";
import { ConversionHomologationsTab } from "@/components/conversion/ConversionHomologationsTab";
import { ConversionIssuesTab } from "@/components/conversion/ConversionIssuesTab";
import { ConversionDetailDrawer } from "@/components/conversion/ConversionDetailDrawer";
import { SendHomologationRoundDialog } from "@/components/conversion/SendHomologationRoundDialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export default function Conversion() {
  const { user, fullName } = useAuth();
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
    homologationQueue,
    kpis,
    loading,
    assignToMe,
    transferTo,
    updateQueueStatus,
    updatePriority,
    updateNotes,
    removeFromQueue,
    refetch,
  } = useConversionQueue({ userId: currentUserId });

  const { issues = [] } = useConversionIssues();
  const { catalog: engineCatalog } = useConversionEnginesCatalogSummary();

  const initialTab = searchParams.get("tab") || "queue";
  const [activeTab, setActiveTab] = useState(
    ["queue", "homologations", "issues"].includes(initialTab)
      ? initialTab
      : "queue",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [systemFilter, setSystemFilter] = useState("all");
  const [onlyMine, setOnlyMine] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [sendRoundItem, setSendRoundItem] = useState<ConversionQueueItem | null>(
    null,
  );

  // Deep-link via URL (?projectId=... & ?tab=...)
  useEffect(() => {
    const urlTab = searchParams.get("tab");
    if (urlTab && ["queue", "homologations", "issues"].includes(urlTab)) {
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

  const systemOptions = useMemo(() => {
    const set = new Set<string>();
    queue.forEach((item) => {
      if (item.systemType) set.add(item.systemType);
    });
    return Array.from(set).sort();
  }, [queue]);

  const filteredQueue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return queue.filter((item) => {
      if (item.queueStatus === "cancelled") return false;
      if (onlyMine && item.assignedTo !== currentUserId) return false;
      const matchesSystem =
        systemFilter === "all" || item.systemType === systemFilter;
      const matchesSearch =
        !q ||
        item.clientName?.toLowerCase().includes(q) ||
        item.ticketNumber?.toLowerCase().includes(q) ||
        item.legacySystem?.toLowerCase().includes(q) ||
        item.assignedToName?.toLowerCase().includes(q) ||
        item.homologationAnalystName?.toLowerCase().includes(q);
      return matchesSystem && matchesSearch;
    });
  }, [queue, searchQuery, systemFilter, onlyMine, currentUserId]);

  const activeIssuesCount = useMemo(
    () =>
      issues.filter((i) => i.status === "open" || i.status === "in_progress")
        .length,
    [issues],
  );

  const activeQueueVisibleCount = useMemo(
    () =>
      filteredQueue.filter(
        (i) =>
          i.queueStatus !== "done" &&
          i.queueStatus !== "approved" &&
          i.queueStatus !== "cancelled",
      ).length,
    [filteredQueue],
  );

  const completedVisibleCount = useMemo(
    () =>
      filteredQueue.filter(
        (i) => i.queueStatus === "done" || i.queueStatus === "approved",
      ).length,
    [filteredQueue],
  );

  const hasFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== "all" ||
    systemFilter !== "all" ||
    onlyMine ||
    showCompleted;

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

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refetch();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleKpiSelect = (targetStatus: string) => {
    if (activeTab !== "queue") {
      handleTabChange("queue");
    }
    if (targetStatus === "all") {
      setStatusFilter("all");
      setShowCompleted(false);
      return;
    }
    setStatusFilter((prev) => (prev === targetStatus ? "all" : targetStatus));
  };

  const kpiCards = [
    {
      key: "all",
      label: "Ativos na Fila",
      value: kpis.activeInQueue ?? kpis.totalInQueue,
      icon: Layers,
      accentBorder: "border-l-primary",
      iconClass: "text-primary",
      active: activeTab === "queue" && statusFilter === "all" && !showCompleted,
    },
    {
      key: "pending",
      label: "Aguardando",
      value: kpis.pending,
      icon: Clock,
      accentBorder: "border-l-amber-500",
      iconClass: "text-amber-500",
      active: activeTab === "queue" && statusFilter === "pending",
    },
    {
      key: "in_progress",
      label: "Em Andamento",
      value: kpis.inProgress,
      icon: PlayCircle,
      accentBorder: "border-l-blue-500",
      iconClass: "text-blue-500",
      active: activeTab === "queue" && statusFilter === "in_progress",
    },
    {
      key: "homologation",
      label: "Em Homologação",
      value: (kpis.awaitingHomologation ?? 0) + (kpis.inHomologation ?? 0),
      icon: Send,
      accentBorder: "border-l-indigo-500",
      iconClass: "text-indigo-500",
      active: activeTab === "queue" && statusFilter === "homologation",
    },
    {
      key: "homologation_issues",
      label: "Inconsistências",
      value: kpis.homologationIssues ?? 0,
      icon: AlertTriangle,
      accentBorder: "border-l-red-500",
      iconClass: "text-red-500",
      active: activeTab === "queue" && statusFilter === "homologation_issues",
    },
    {
      key: "done",
      label: "Concluídas",
      value: kpis.completed,
      icon: CheckCircle2,
      accentBorder: "border-l-emerald-500",
      iconClass: "text-emerald-500",
      active: activeTab === "queue" && statusFilter === "done",
    },
  ];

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
            Fila de migração, rodadas de homologação e pendências pós-GoLive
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

      {/* Faixa de KPIs clicáveis (filtram a etapa diretamente) */}
      <div
        data-testid="conversion-activities-kpis"
        className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6"
      >
        {kpiCards.map((kpi) => {
          const KpiIcon = kpi.icon;
          return (
            <button
              key={kpi.key}
              type="button"
              onClick={() => handleKpiSelect(kpi.key)}
              aria-pressed={kpi.active}
              className={cn(
                "flex min-w-0 items-center justify-between gap-2 rounded-xl border border-l-[3px] px-3 py-2 text-left transition-all hover:bg-card hover:shadow-sm",
                kpi.accentBorder,
                kpi.active
                  ? "border-primary/50 bg-primary/5 ring-1 ring-primary/40"
                  : "border-border/70 bg-card/70",
              )}
            >
              <div className="min-w-0">
                <p className="text-base font-bold leading-5 tabular-nums sm:text-lg">
                  {kpi.value}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {kpi.label}
                </p>
              </div>
              <KpiIcon className={cn("h-4 w-4 shrink-0 opacity-85", kpi.iconClass)} />
            </button>
          );
        })}
      </div>

      {/* Tabs + barra de filtros */}
      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        className="flex min-h-0 flex-1 flex-col gap-2.5"
      >
        <div className="flex shrink-0 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <TabsList className="grid h-auto w-full grid-cols-3 sm:w-auto">
            <TabsTrigger value="queue" className="min-h-8 gap-1.5 px-3 text-xs">
              Fila
              <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                {activeQueueVisibleCount}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="homologations" className="min-h-8 gap-1.5 px-3 text-xs">
              Homologações
              <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                {homologationQueue.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="issues" className="min-h-8 gap-1.5 px-3 text-xs">
              Pendências
              <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                {activeIssuesCount}
              </Badge>
            </TabsTrigger>
          </TabsList>

          {activeTab === "queue" && (
            <div
              data-testid="conversion-activities-filters"
              className="flex flex-1 flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end"
            >
              <div className="relative min-w-0 flex-1 sm:max-w-xs">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  aria-label="Buscar atividades"
                  placeholder="Buscar por cartório, OS, legado ou analista..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-10 pl-8 text-base sm:h-8 sm:text-xs"
                />
              </div>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger
                  aria-label="Filtrar atividades por status"
                  className="h-10 w-full text-xs sm:h-8 sm:w-[165px]"
                >
                  <SelectValue placeholder="Etapa" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as Etapas</SelectItem>
                  <SelectItem value="active">Apenas Ativas</SelectItem>
                  <SelectItem value="pending">Aguardando</SelectItem>
                  <SelectItem value="in_progress">Em Andamento</SelectItem>
                  <SelectItem value="homologation">Em Homologação</SelectItem>
                  <SelectItem value="homologation_issues">Com Inconsistências</SelectItem>
                  <SelectItem value="done">Concluídas</SelectItem>
                </SelectContent>
              </Select>

              <Select value={systemFilter} onValueChange={setSystemFilter}>
                <SelectTrigger
                  aria-label="Filtrar atividades por sistema"
                  className="h-10 w-full text-xs sm:h-8 sm:w-[150px]"
                >
                  <SelectValue placeholder="Sistema" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os Sistemas</SelectItem>
                  {systemOptions.map((sys) => (
                    <SelectItem key={sys} value={sys}>
                      {sys}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={onlyMine ? "default" : "outline"}
                  className="h-9 shrink-0 whitespace-nowrap text-xs sm:h-8"
                  onClick={() => setOnlyMine((prev) => !prev)}
                >
                  Minha Fila ({kpis.myQueueCount})
                </Button>

                {statusFilter === "all" && completedVisibleCount > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant={showCompleted ? "secondary" : "outline"}
                    className="h-9 shrink-0 whitespace-nowrap gap-1 text-xs sm:h-8"
                    onClick={() => setShowCompleted((prev) => !prev)}
                    aria-pressed={showCompleted}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    Concluídas ({completedVisibleCount})
                  </Button>
                )}

                <div
                  role="group"
                  aria-label="Modo de visualização"
                  className="inline-flex h-9 items-center rounded-md border bg-muted/40 p-0.5 sm:h-8"
                >
                  <Button
                    type="button"
                    size="sm"
                    variant={viewMode === "kanban" ? "secondary" : "ghost"}
                    className="h-7 gap-1 px-2 text-xs"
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
                    className="h-7 gap-1 px-2 text-xs"
                    onClick={() => setViewMode("list")}
                    aria-pressed={viewMode === "list"}
                  >
                    <List className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Lista</span>
                  </Button>
                </div>

                {hasFilters && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-9 gap-1 text-xs sm:h-8"
                    onClick={() => {
                      setSearchQuery("");
                      setStatusFilter("all");
                      setSystemFilter("all");
                      setOnlyMine(false);
                      setShowCompleted(false);
                    }}
                  >
                    <X className="h-3.5 w-3.5" />
                    Limpar
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Área de conteúdo com flex-1 min-h-0 real (sem md:absolute hacks) */}
        <div className="flex min-h-0 flex-1 flex-col">
          <TabsContent
            value="queue"
            className="mt-0 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
          >
            {loading ? (
              <div className="flex flex-1 items-center justify-center py-12">
                <Loader2 className="h-7 w-7 animate-spin text-primary" />
              </div>
            ) : (
              <ConversionQueueBoard
                items={filteredQueue}
                statusFilter={statusFilter}
                viewMode={viewMode}
                showCompleted={showCompleted}
                engineCatalog={engineCatalog}
                canWrite={canWrite}
                onSelectItem={handleOpenDetails}
                onAssignToMe={handleAssignToMe}
                onOpenSendHomologation={(item) => setSendRoundItem(item)}
              />
            )}
          </TabsContent>

          <TabsContent
            value="homologations"
            forceMount
            data-testid="conversion-homologations-panel"
            className="mt-0 min-h-0 flex-1 overflow-y-auto pr-1 data-[state=inactive]:hidden"
          >
            <ConversionHomologationsTab
              items={homologationQueue}
              canWrite={canWrite}
              onOpenDetails={handleOpenDetails}
              onResendRound={(item) => setSendRoundItem(item)}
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
        onUpdateNotes={updateNotes}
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
