import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CheckCircle2,
  Clock,
  Search,
  UserCheck,
  UserPlus,
  UserMinus,
  BookOpen,
  ExternalLink,
  History,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import {
  useConversionQueue,
  type ConversionQueueItem,
} from "@/hooks/useConversionQueue";
import { useHomologationRounds } from "@/hooks/useHomologationRounds";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import { HomologationWorkspace } from "@/components/conversion/HomologationWorkspace";
import {
  formatConversionPersonName,
  formatDateOnlyPtBr,
  getConversionQueueStatusMeta,
} from "@/utils/conversion-queue-status";

function computeSafeDaysWaiting(date: Date | null | undefined): number {
  if (!date || Number.isNaN(date.getTime()) || date.getTime() <= 0) return 0;
  return Math.max(0, Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24)));
}

export default function ImplantadoresHomologation() {
  const { user, role } = useAuth();
  const { hasPermission } = usePermissions();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // RBAC puro (sem gate legado team === "implementation")
  const canExecuteHomologation = hasPermission("conversion_homologation", "execute");
  const isAdmin = role === "admin";
  const currentUserId = user?.id || "";

  const { queue, loading } = useConversionQueue({ userId: currentUserId });
  const { assumeRound, releaseRound } = useHomologationRounds(null, null);

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [systemFilter, setSystemFilter] = useState("all");
  const [activeTab, setActiveTab] = useState<string>(() =>
    canExecuteHomologation ? "my-queue" : "general-queue",
  );

  // Deep-link via URL (?projectId=...)
  useEffect(() => {
    const projectIdParam = searchParams.get("projectId");
    if (projectIdParam && queue.length > 0) {
      const found = queue.find((item) => item.projectId === projectIdParam);
      if (found) setSelectedItemId(found.id);
    }
  }, [searchParams, queue]);

  const selectedItem = useMemo(
    () => queue.find((i) => i.id === selectedItemId) || null,
    [queue, selectedItemId],
  );

  const systemTypes = useMemo(() => {
    const set = new Set<string>();
    queue.forEach((item) => {
      if (item.systemType) set.add(item.systemType);
    });
    return Array.from(set).sort();
  }, [queue]);

  const matchesFilters = useCallback(
    (item: ConversionQueueItem) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.clientName?.toLowerCase().includes(q) ||
        item.ticketNumber?.toLowerCase().includes(q) ||
        item.legacySystem?.toLowerCase().includes(q);
      const matchesSystem =
        systemFilter === "all" || item.systemType === systemFilter;
      return matchesSearch && matchesSystem;
    },
    [searchQuery, systemFilter],
  );

  // Fila ativa de homologação
  const activeHomologations = useMemo(
    () =>
      queue.filter(
        (item) =>
          (item.queueStatus === "awaiting_homologation" ||
            item.queueStatus === "homologation") &&
          matchesFilters(item),
      ),
    [queue, matchesFilters],
  );

  const myQueue = useMemo(
    () =>
      activeHomologations.filter(
        (item) => item.homologationAnalyst === currentUserId,
      ),
    [activeHomologations, currentUserId],
  );

  const historyQueue = useMemo(
    () =>
      queue
        .filter(
          (item) =>
            (item.queueStatus === "homologation_issues" ||
              item.queueStatus === "approved" ||
              (item.queueStatus === "done" && Boolean(item.homologationStatus))) &&
            matchesFilters(item),
        )
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()),
    [queue, matchesFilters],
  );

  const stats = useMemo(() => {
    const allActive = queue.filter(
      (i) =>
        i.queueStatus === "awaiting_homologation" ||
        i.queueStatus === "homologation",
    );
    return {
      total: allActive.length,
      unassigned: allActive.filter((i) => !i.homologationAnalyst).length,
      mine: allActive.filter((i) => i.homologationAnalyst === currentUserId).length,
      returned: queue.filter((i) => i.queueStatus === "homologation_issues").length,
    };
  }, [queue, currentUserId]);

  const openWorkspace = (item: ConversionQueueItem) => {
    setSelectedItemId(item.id);
    const next = new URLSearchParams(searchParams);
    next.set("projectId", item.projectId);
    setSearchParams(next, { replace: true });
  };

  const closeWorkspace = () => {
    setSelectedItemId(null);
    if (searchParams.has("projectId")) {
      const next = new URLSearchParams(searchParams);
      next.delete("projectId");
      setSearchParams(next, { replace: true });
    }
  };

  const handleAssume = async (item: ConversionQueueItem) => {
    if (!canExecuteHomologation || !item.currentRoundId) return;
    await assumeRound.mutateAsync(item.currentRoundId);
  };

  const handleRelease = async (item: ConversionQueueItem) => {
    if (!canExecuteHomologation || !item.currentRoundId) return;
    await releaseRound.mutateAsync(item.currentRoundId);
  };

  if (selectedItem) {
    return (
      <div className="min-w-0 px-4 py-3 sm:px-6 sm:py-4">
        <HomologationWorkspace
          item={selectedItem}
          currentUserId={currentUserId}
          canExecute={canExecuteHomologation}
          isAdmin={isAdmin}
          onBack={closeWorkspace}
        />
      </div>
    );
  }

  const renderCard = (item: ConversionQueueItem, isHistory = false) => {
    const isMine = item.homologationAnalyst === currentUserId;
    const isUnassigned = !item.homologationAnalyst;
    // SLA calculado pela data de envio da rodada atual (homologationSentAt)
    const slaRef = item.homologationSentAt || item.sentAt;
    const daysWaiting = computeSafeDaysWaiting(slaRef);
    const statusMeta = getConversionQueueStatusMeta(
      item.queueStatus,
      item.homologationStatus,
    );

    return (
      <Card
        key={item.id}
        className={cn(
          "min-w-0 overflow-hidden border-l-4 transition-shadow hover:shadow-md",
          isHistory
            ? statusMeta.borderClass
            : isUnassigned
              ? "border-l-amber-500"
              : isMine
                ? "border-l-primary"
                : "border-l-slate-300 dark:border-l-slate-700",
        )}
      >
        <CardContent className="flex min-w-0 flex-col justify-between gap-3 p-3 sm:p-4 md:flex-row md:items-center">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="break-words text-sm font-bold text-foreground sm:text-base">
                {item.clientName}
              </h3>
              {item.systemType && (
                <Badge variant="secondary" className="text-[11px]">
                  {item.systemType}
                </Badge>
              )}
              {item.currentRoundNumber ? (
                <Badge variant="outline" className="text-[11px]">
                  Rodada #{item.currentRoundNumber}
                </Badge>
              ) : null}
              {isHistory && (
                <Badge variant="outline" className={cn("text-[11px]", statusMeta.badgeClass)}>
                  {statusMeta.label}
                </Badge>
              )}
              {item.legacySystem && (
                <span className="text-xs text-muted-foreground">
                  ← {item.legacySystem}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {item.ticketNumber && (
                <EllevoTicketLink
                  ticketNumber={item.ticketNumber}
                  showIcon={false}
                  className="rounded bg-muted px-1.5 py-0.5 font-mono"
                />
              )}
              {slaRef && !Number.isNaN(slaRef.getTime()) && slaRef.getTime() > 0 && (
                <span>
                  Enviado{" "}
                  {formatDistanceToNow(slaRef, { addSuffix: true, locale: ptBR })}
                </span>
              )}
              <span>
                Conversão:{" "}
                <strong>{formatConversionPersonName(item.assignedToName) || "Sem analista"}</strong>
              </span>
              {item.lastHomologationScope && (
                <span>
                  Escopo: <strong>{item.lastHomologationScope}</strong>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {item.homologationAnalystName ? (
                <Badge
                  variant="outline"
                  className="gap-1 border-emerald-200 bg-emerald-50 text-[11px] text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
                >
                  <UserCheck className="h-3 w-3" />
                  Implantador: {formatConversionPersonName(item.homologationAnalystName)}
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="gap-1 border-amber-200 bg-amber-50 text-[11px] text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
                >
                  <Clock className="h-3 w-3" />
                  Em Aberto (Fila Geral)
                </Badge>
              )}
              {item.deploymentDate && (
                <span className="text-[11px] text-muted-foreground">
                  Prev. Implantação:{" "}
                  <strong>{formatDateOnlyPtBr(item.deploymentDate)}</strong>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t pt-2.5 md:shrink-0 md:border-l md:border-t-0 md:pl-4 md:pt-0">
            {!isHistory && (
              <span className="mr-1 text-xs font-medium text-muted-foreground">
                {daysWaiting}d aguardando
              </span>
            )}

            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => navigate(`/projects/${item.projectId}`)}
              className="h-10 gap-1.5 text-xs sm:h-9"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Projeto
            </Button>

            {isHistory ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openWorkspace(item)}
                className="h-10 gap-1.5 text-xs sm:h-9"
              >
                <History className="h-3.5 w-3.5" />
                Ver Rodadas
              </Button>
            ) : isUnassigned ? (
              canExecuteHomologation && item.currentRoundId ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={assumeRound.isPending}
                  onClick={() => handleAssume(item)}
                  className="h-10 gap-1.5 bg-amber-500 text-xs font-semibold text-white hover:bg-amber-600 sm:h-9"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Assumir Homologação
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => openWorkspace(item)}
                  className="h-10 gap-1.5 text-xs sm:h-9"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Visualizar
                </Button>
              )
            ) : isMine || isAdmin ? (
              <>
                {canExecuteHomologation &&
                  item.queueStatus === "homologation" &&
                  item.currentRoundId && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={releaseRound.isPending}
                      onClick={() => handleRelease(item)}
                      className="h-10 gap-1.5 text-xs sm:h-9"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                      Devolver
                    </Button>
                  )}
                <Button
                  type="button"
                  size="sm"
                  onClick={() => openWorkspace(item)}
                  className="h-10 gap-1.5 text-xs font-semibold sm:h-9"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Validar
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openWorkspace(item)}
                className="h-10 gap-1.5 text-xs sm:h-9"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Ver ({item.homologationAnalystName?.split(" ")[0]})
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div
      data-testid="implantadores-homologation-mobile-layout"
      className="min-w-0 space-y-3 overflow-x-hidden px-4 py-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4"
    >
      {/* Header */}
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold sm:text-xl">
          <CheckCircle2 className="h-5 w-5 text-primary" />
          Homologação de Conversões
        </h1>
        <p className="text-xs text-muted-foreground">
          Assuma bases convertidas, valide rodadas e emita parecer integrado com a equipe de Conversão
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Card className="border-l-[3px] border-l-primary">
          <CardContent className="p-2.5 sm:p-3">
            <p className="text-lg font-bold">{stats.mine}</p>
            <p className="text-[11px] text-muted-foreground">Na Minha Fila</p>
          </CardContent>
        </Card>
        <Card className="border-l-[3px] border-l-amber-500">
          <CardContent className="p-2.5 sm:p-3">
            <p className="text-lg font-bold">{stats.unassigned}</p>
            <p className="text-[11px] text-muted-foreground">Em Aberto (Fila Geral)</p>
          </CardContent>
        </Card>
        <Card className="border-l-[3px] border-l-indigo-500">
          <CardContent className="p-2.5 sm:p-3">
            <p className="text-lg font-bold">{stats.total}</p>
            <p className="text-[11px] text-muted-foreground">Total Aguardando / Em Validação</p>
          </CardContent>
        </Card>
        <Card className="border-l-[3px] border-l-red-500">
          <CardContent className="flex items-center justify-between p-2.5 sm:p-3">
            <div>
              <p className="text-lg font-bold">{stats.returned}</p>
              <p className="text-[11px] text-muted-foreground">Devolvidas à Conversão</p>
            </div>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </CardContent>
        </Card>
      </div>

      {/* Filtros */}
      <div className="flex flex-col gap-2 rounded-lg border bg-muted/20 p-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1 sm:max-w-md">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar cartório, OS ou sistema legado..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-10 pl-8 text-base sm:h-9 sm:text-xs"
          />
        </div>
        <Select value={systemFilter} onValueChange={setSystemFilter}>
          <SelectTrigger className="h-10 w-full text-xs sm:h-9 sm:w-[190px]">
            <SelectValue placeholder="Filtrar sistema" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os Sistemas</SelectItem>
            {systemTypes.map((sys) => (
              <SelectItem key={sys} value={sys}>
                {sys}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-3">
        <TabsList className="grid h-auto w-full grid-cols-3 sm:w-auto">
          <TabsTrigger value="my-queue" className="min-h-9 gap-1.5 text-xs">
            Minha Fila
            <Badge variant="secondary" className="h-4 px-1 text-[10px]">
              {myQueue.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="general-queue" className="min-h-9 gap-1.5 text-xs">
            Fila Geral
            <Badge variant="secondary" className="h-4 px-1 text-[10px]">
              {activeHomologations.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="history" className="min-h-9 gap-1.5 text-xs">
            Devolvidas & Histórico
            <Badge variant="secondary" className="h-4 px-1 text-[10px]">
              {historyQueue.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
          </div>
        ) : (
          <>
            <TabsContent value="my-queue" className="space-y-2.5">
              {myQueue.length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    Nenhuma homologação atribuída a você no momento. Confira a aba{" "}
                    <strong>Fila Geral</strong> para assumir uma base.
                  </CardContent>
                </Card>
              ) : (
                myQueue.map((item) => renderCard(item, false))
              )}
            </TabsContent>

            <TabsContent value="general-queue" className="space-y-2.5">
              {activeHomologations.length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    Nenhuma base aguardando homologação no momento.
                  </CardContent>
                </Card>
              ) : (
                activeHomologations.map((item) => renderCard(item, false))
              )}
            </TabsContent>

            <TabsContent value="history" className="space-y-2.5">
              {historyQueue.length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    Nenhum registro devolvido ou concluído encontrado.
                  </CardContent>
                </Card>
              ) : (
                historyQueue.map((item) => renderCard(item, true))
              )}
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}
