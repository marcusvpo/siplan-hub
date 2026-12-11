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
import { Card, CardContent } from "@/components/ui/card";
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
} from "lucide-react";
import { ConversionQueueBoard } from "@/components/conversion/ConversionQueueBoard";
import { ConversionHomologationsTab } from "@/components/conversion/ConversionHomologationsTab";
import { ConversionIssuesTab } from "@/components/conversion/ConversionIssuesTab";
import { ConversionDetailDrawer } from "@/components/conversion/ConversionDetailDrawer";
import { SendHomologationRoundDialog } from "@/components/conversion/SendHomologationRoundDialog";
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
        item.assignedToName?.toLowerCase().includes(q);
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
        (i) => i.queueStatus !== "done" && i.queueStatus !== "cancelled",
      ).length,
    [filteredQueue],
  );

  const hasFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== "all" ||
    systemFilter !== "all" ||
    onlyMine;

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

  return (
    <div
      data-testid="conversion-activities-page"
      data-viewport={isMobile ? "mobile" : "desktop"}
      className="flex h-full min-w-0 flex-col gap-2.5 overflow-x-hidden overflow-y-auto py-1 sm:gap-3 sm:py-2 md:h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] md:overflow-hidden"
    >
      {/* Header */}
      <div className="flex min-w-0 shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="flex items-center gap-1.5 text-lg font-bold sm:text-xl">
            <Database className="h-5 w-5 shrink-0 text-primary" />
            Gestão de Conversão
          </h1>
          <p className="text-[11px] text-muted-foreground sm:text-xs">
            Fila de migração, rodadas de homologação e pendências pós-GoLive
          </p>
        </div>

        <div className="flex items-center gap-2">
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

      {/* KPIs */}
      <div
        data-testid="conversion-activities-kpis"
        className="grid shrink-0 grid-cols-2 gap-1.5 sm:gap-2 lg:grid-cols-5"
      >
        <Card className="border-l-[3px] border-l-primary">
          <CardContent className="flex items-center gap-2 p-2 sm:p-2.5">
            <Database className="h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="text-base font-bold leading-5 sm:text-lg">
                {kpis.activeInQueue ?? kpis.totalInQueue}
              </p>
              <p className="truncate text-[10px] text-muted-foreground sm:text-[11px]">
                Ativos na Fila
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-[3px] border-l-amber-500">
          <CardContent className="flex items-center gap-2 p-2 sm:p-2.5">
            <Clock className="h-4 w-4 shrink-0 text-amber-500" />
            <div className="min-w-0">
              <p className="text-base font-bold leading-5 sm:text-lg">{kpis.pending}</p>
              <p className="truncate text-[10px] text-muted-foreground sm:text-[11px]">
                Aguardando
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-[3px] border-l-blue-500">
          <CardContent className="flex items-center gap-2 p-2 sm:p-2.5">
            <PlayCircle className="h-4 w-4 shrink-0 text-blue-500" />
            <div className="min-w-0">
              <p className="text-base font-bold leading-5 sm:text-lg">
                {kpis.inProgress}
              </p>
              <p className="truncate text-[10px] text-muted-foreground sm:text-[11px]">
                Em Andamento
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-[3px] border-l-indigo-500">
          <CardContent className="flex items-center gap-2 p-2 sm:p-2.5">
            <Send className="h-4 w-4 shrink-0 text-indigo-500" />
            <div className="min-w-0">
              <p className="text-base font-bold leading-5 sm:text-lg">
                {(kpis.awaitingHomologation ?? 0) + (kpis.inHomologation ?? 0)}
              </p>
              <p className="truncate text-[10px] text-muted-foreground sm:text-[11px]">
                Em Homologação
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="col-span-2 border-l-[3px] border-l-emerald-500 lg:col-span-1">
          <CardContent className="flex items-center justify-between gap-2 p-2 sm:p-2.5">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              <div className="min-w-0">
                <p className="text-base font-bold leading-5 sm:text-lg">
                  {kpis.completed}
                </p>
                <p className="truncate text-[10px] text-muted-foreground sm:text-[11px]">
                  Concluídas
                </p>
              </div>
            </div>
            {(kpis.homologationIssues ?? 0) > 0 && (
              <Badge
                variant="outline"
                className="gap-1 border-red-200 bg-red-50 text-[10px] text-red-700 dark:bg-red-950/30 dark:text-red-300"
              >
                <AlertTriangle className="h-3 w-3" />
                {kpis.homologationIssues}
              </Badge>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Tabs principais */}
      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        className="flex min-h-0 flex-1 flex-col gap-2"
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <TabsList className="grid h-auto w-full grid-cols-3 sm:w-auto">
            <TabsTrigger value="queue" className="min-h-8 gap-1.5 text-xs">
              Fila
              <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                {activeQueueVisibleCount}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="homologations" className="min-h-8 gap-1.5 text-xs">
              Homologações
              <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                {homologationQueue.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="issues" className="min-h-8 gap-1.5 text-xs">
              Pendências
              <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                {activeIssuesCount}
              </Badge>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Filtros da Fila */}
        {activeTab === "queue" && (
          <div
            data-testid="conversion-activities-filters"
            className="flex shrink-0 flex-col gap-1.5 rounded-lg border bg-muted/20 p-1.5 sm:flex-row sm:items-center"
          >
            <div className="relative min-w-0 flex-1 sm:max-w-sm">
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
                className="h-10 w-full text-xs sm:h-8 sm:w-[175px]"
              >
                <SelectValue placeholder="Status" />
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
                className="h-10 w-full text-xs sm:h-8 sm:w-[165px]"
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

            <Button
              type="button"
              size="sm"
              variant={onlyMine ? "default" : "outline"}
              className="h-10 text-xs sm:h-8"
              onClick={() => setOnlyMine((prev) => !prev)}
            >
              Minha Fila ({kpis.myQueueCount})
            </Button>

            {hasFilters && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-10 gap-1 text-xs sm:h-8"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("all");
                  setSystemFilter("all");
                  setOnlyMine(false);
                }}
              >
                <X className="h-3.5 w-3.5" />
                Limpar
              </Button>
            )}
          </div>
        )}

        {/* Área de conteúdo */}
        <div className="relative min-h-0 flex-1">
          <TabsContent
            value="queue"
            className="mt-0 flex h-full min-h-0 flex-col data-[state=inactive]:hidden"
          >
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-7 w-7 animate-spin text-primary" />
              </div>
            ) : (
              <ConversionQueueBoard
                items={filteredQueue}
                statusFilter={statusFilter}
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
            className="mt-0 data-[state=inactive]:hidden md:absolute md:inset-0 md:overflow-y-auto md:pr-1"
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
            className="mt-0 data-[state=inactive]:hidden md:absolute md:inset-0 md:overflow-y-auto md:pr-1"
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
