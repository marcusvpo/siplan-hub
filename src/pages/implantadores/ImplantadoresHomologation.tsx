import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ExternalLink, Loader2, Search } from "lucide-react";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import {
  useConversionQueue,
  type ConversionQueueItem,
} from "@/hooks/useConversionQueue";
import {
  formatSentAgo,
  getHomologationQueueStatusView,
  useHomologationRounds,
} from "@/hooks/useHomologationRounds";
import { HomologationWorkspace } from "@/components/conversion/HomologationWorkspace";
import {
  computeSafeDaysElapsed,
  formatConversionPersonName,
  formatDateOnlyPtBr,
  getHomologationDeadline,
} from "@/utils/conversion-queue-status";
import { getImplantadorSpecialties } from "@/constants/implantadorSpecialties";
import { normalizeSystemType } from "@/utils/projectSpecialty";

type HomologationTab = "mine" | "open" | "history";

const HISTORY_PAGE_SIZE = 20;

const isOpenHomologationStatus = (status: string) =>
  status === "awaiting_homologation" || status === "homologation";

const isHistoryStatus = (item: ConversionQueueItem) =>
  item.queueStatus === "homologation_issues" ||
  item.queueStatus === "approved" ||
  (item.queueStatus === "done" && Boolean(item.homologationStatus));

/** Ordena pelo prazo (último dia útil antes do início da Implantação Fase 1); sem data de implantação vai para o fim. */
function compareByDeadline(a: ConversionQueueItem, b: ConversionQueueItem): number {
  const da = getHomologationDeadline(a.deploymentDate).deadline?.getTime() ?? Infinity;
  const db = getHomologationDeadline(b.deploymentDate).deadline?.getTime() ?? Infinity;
  if (da !== db) return da - db;
  const sa = (a.homologationSentAt || a.sentAt)?.getTime() || 0;
  const sb = (b.homologationSentAt || b.sentAt)?.getTime() || 0;
  return sa - sb;
}

export default function ImplantadoresHomologation() {
  const { user, fullName, isAdmin } = useAuth();
  const { hasPermission } = usePermissions();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // RBAC puro: assumir/liberar/emitir parecer exigem conversion_homologation:execute.
  const canExecute = hasPermission("conversion_homologation", "execute");
  const currentUserId = user?.id || "";

  const { queue, loading } = useConversionQueue({ userId: currentUserId });
  const { assumeRound, releaseRound } = useHomologationRounds(null, null);

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [systemFilter, setSystemFilter] = useState("all");
  const [chosenTab, setChosenTab] = useState<HomologationTab | null>(null);
  const [historyLimit, setHistoryLimit] = useState(HISTORY_PAGE_SIZE);
  const [releaseTarget, setReleaseTarget] = useState<ConversionQueueItem | null>(null);
  const [assumingId, setAssumingId] = useState<string | null>(null);

  // Deep-link via URL (?projectId=...) — usado pelo e-mail da rodada.
  useEffect(() => {
    const projectIdParam = searchParams.get("projectId");
    if (!projectIdParam || queue.length === 0) return;
    const candidates = queue.filter((item) => item.projectId === projectIdParam);
    const found =
      candidates.find((item) => isOpenHomologationStatus(item.queueStatus)) ||
      candidates.find((item) => item.queueStatus !== "cancelled") ||
      candidates[0];
    if (found) setSelectedItemId(found.id);
  }, [searchParams, queue]);

  const selectedItem = useMemo(
    () => queue.find((i) => i.id === selectedItemId) || null,
    [queue, selectedItemId],
  );

  const mySystems = useMemo(() => getImplantadorSpecialties(fullName), [fullName]);
  const isMySystem = useCallback(
    (item: ConversionQueueItem) =>
      mySystems.length > 0 && mySystems.includes(normalizeSystemType(item.systemType)),
    [mySystems],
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
        item.legacySystem?.toLowerCase().includes(q) ||
        item.lastHomologationScope?.toLowerCase().includes(q);
      const matchesSystem = systemFilter === "all" || item.systemType === systemFilter;
      return matchesSearch && matchesSystem;
    },
    [searchQuery, systemFilter],
  );

  const openRounds = useMemo(
    () => queue.filter((item) => isOpenHomologationStatus(item.queueStatus) && matchesFilters(item)),
    [queue, matchesFilters],
  );

  const mineList = useMemo(
    () =>
      openRounds
        .filter((item) => Boolean(currentUserId) && item.homologationAnalyst === currentUserId)
        .sort(compareByDeadline),
    [openRounds, currentUserId],
  );

  // Fila aberta: sem implantador; do meu sistema primeiro, depois pelo prazo.
  const openList = useMemo(
    () =>
      openRounds
        .filter((item) => !item.homologationAnalyst)
        .sort((a, b) => {
          const sysDiff = Number(isMySystem(b)) - Number(isMySystem(a));
          return sysDiff !== 0 ? sysDiff : compareByDeadline(a, b);
        }),
    [openRounds, isMySystem],
  );

  // Rodadas abertas já atribuídas a outro implantador (somente consulta).
  const othersList = useMemo(
    () =>
      openRounds
        .filter((item) => item.homologationAnalyst && item.homologationAnalyst !== currentUserId)
        .sort(compareByDeadline),
    [openRounds, currentUserId],
  );

  const historyList = useMemo(
    () =>
      queue
        .filter((item) => isHistoryStatus(item) && matchesFilters(item))
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()),
    [queue, matchesFilters],
  );

  // Aba padrão: "Para mim" quando houver rodada minha; senão a fila aberta.
  const activeTab: HomologationTab =
    chosenTab ?? (mineList.length > 0 ? "mine" : "open");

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
    if (!canExecute || !item.currentRoundId || assumeRound.isPending) return;
    setAssumingId(item.id);
    try {
      await assumeRound.mutateAsync(item.currentRoundId);
      setChosenTab("mine");
      openWorkspace(item);
    } catch {
      // Toast já exibido pelo hook.
    } finally {
      setAssumingId(null);
    }
  };

  const handleConfirmRelease = async () => {
    const target = releaseTarget;
    if (!target || !canExecute || !target.currentRoundId) return;
    try {
      await releaseRound.mutateAsync(target.currentRoundId);
    } catch {
      // Toast já exibido pelo hook.
    } finally {
      setReleaseTarget(null);
    }
  };

  if (selectedItem) {
    return (
      <div className="min-w-0 overflow-x-hidden px-4 py-3 sm:px-6 sm:py-4">
        <HomologationWorkspace
          item={selectedItem}
          currentUserId={currentUserId}
          canExecute={canExecute}
          isAdmin={isAdmin}
          onBack={closeWorkspace}
        />
      </div>
    );
  }

  const renderCard = (item: ConversionQueueItem, variant: HomologationTab | "others") => {
    const isHistory = variant === "history";
    const isMine = item.homologationAnalyst === currentUserId;
    const status = getHomologationQueueStatusView(item.queueStatus, item.homologationStatus);
    const sentDays = computeSafeDaysElapsed(item.homologationSentAt || item.sentAt);
    const deadline = getHomologationDeadline(item.deploymentDate);
    const converter = formatConversionPersonName(item.assignedToName) || "Conversão";
    const implantador = formatConversionPersonName(item.homologationAnalystName);
    // Assumir: rodada aguardando implantador, livre ou direcionada a mim (admin pode redistribuir).
    const showAssume =
      !isHistory &&
      canExecute &&
      item.queueStatus === "awaiting_homologation" &&
      (!item.homologationAnalyst || isMine || isAdmin);
    const canAssume = showAssume && Boolean(item.currentRoundId);
    const canRelease =
      canExecute &&
      Boolean(item.currentRoundId) &&
      item.queueStatus === "homologation" &&
      (isMine || isAdmin);

    return (
      <div
        key={item.id}
        className={cn(
          "flex min-w-0 flex-col gap-3 rounded-xl border border-l-[3px] bg-card p-3 md:flex-row md:items-center",
          status.borderClass,
        )}
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <h3 className="min-w-0 break-words text-sm font-semibold text-foreground">
              {item.clientName || "Cartório sem nome"}
            </h3>
            <Badge variant="outline" className={cn("text-[11px] font-medium", status.badgeClass)}>
              {status.label}
            </Badge>
          </div>

          <p className="break-words text-xs text-foreground">
            {item.currentRoundNumber ? `R#${item.currentRoundNumber}` : "Sem rodada"}
            {item.lastHomologationScope ? ` · ${item.lastHomologationScope}` : ""}
            {item.systemType ? (
              <span className="text-muted-foreground">
                {" "}
                · {item.systemType}
                {item.legacySystem ? ` ← ${item.legacySystem}` : ""}
              </span>
            ) : null}
          </p>

          <p className="flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
            {isHistory ? (
              <>
                {implantador && <span>Parecer de {implantador}</span>}
                <span>Atualizada em {formatDateOnlyPtBr(item.updatedAt)}</span>
              </>
            ) : (
              <>
                <span>
                  Enviada por {converter} {formatSentAgo(sentDays)}
                </span>
                <span aria-hidden>·</span>
                <span className={deadline.textClass}>
                  {deadline.deadline ? `Prazo ${deadline.label}` : deadline.label}
                </span>
                {variant === "others" && implantador && (
                  <>
                    <span aria-hidden>·</span>
                    <span>Com {implantador}</span>
                  </>
                )}
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 md:shrink-0 md:justify-end">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={() => navigate(`/projects/${item.projectId}`)}
            className="h-10 w-10 sm:h-8 sm:w-8"
            aria-label="Abrir projeto"
            title="Abrir projeto"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>

          {canRelease && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={releaseRound.isPending}
              onClick={() => setReleaseTarget(item)}
              className="h-10 text-xs sm:h-8"
            >
              Liberar para a fila
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            variant={showAssume || isHistory || variant === "others" ? "outline" : "default"}
            onClick={() => openWorkspace(item)}
            className="h-10 text-xs sm:h-8"
          >
            {isHistory
              ? "Ver rodadas"
              : isMine && item.queueStatus === "homologation"
                ? "Homologar"
                : "Abrir"}
          </Button>

          {showAssume && (
            <Button
              type="button"
              size="sm"
              disabled={!canAssume || assumeRound.isPending}
              onClick={() => handleAssume(item)}
              className="h-10 text-xs sm:h-8"
              title={
                item.currentRoundId
                  ? undefined
                  : "Item sem rodada registrada. Peça à Conversão para reenviar pelo HUB."
              }
            >
              {assumingId === item.id && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Assumir
            </Button>
          )}
        </div>
      </div>
    );
  };

  const renderEmpty = (text: string) => (
    <div className="rounded-xl border border-dashed bg-muted/20 px-4 py-10 text-center text-xs text-muted-foreground">
      {text}
    </div>
  );

  return (
    <div
      data-testid="implantadores-homologation-mobile-layout"
      className="min-w-0 space-y-3 overflow-x-hidden px-4 py-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4"
    >
      <div>
        <h1 className="text-base font-semibold sm:text-lg">Homologação de conversões</h1>
        <p className="text-xs text-muted-foreground">
          Receba a base convertida, homologue e devolva o parecer à Conversão. Prazo: último dia útil
          antes do início da Implantação.
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar cartório, Nº Chamado, sistema legado ou escopo"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-10 pl-8 text-base sm:h-8 sm:text-xs"
          />
        </div>
        <Select value={systemFilter} onValueChange={setSystemFilter}>
          <SelectTrigger className="h-10 w-full text-xs sm:h-8 sm:w-[180px]">
            <SelectValue placeholder="Sistema" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os sistemas</SelectItem>
            {systemTypes.map((sys) => (
              <SelectItem key={sys} value={sys}>
                {sys}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => setChosenTab(value as HomologationTab)}
        className="space-y-3"
      >
        <TabsList className="grid h-auto w-full grid-cols-3 sm:inline-grid sm:w-auto">
          <TabsTrigger value="mine" className="min-h-9 gap-1 text-xs">
            Para mim
            <span className="tabular-nums text-muted-foreground">{mineList.length}</span>
          </TabsTrigger>
          <TabsTrigger value="open" className="min-h-9 gap-1 text-xs">
            Fila aberta
            <span className="tabular-nums text-muted-foreground">{openList.length}</span>
          </TabsTrigger>
          <TabsTrigger value="history" className="min-h-9 gap-1 text-xs">
            Histórico
            <span className="tabular-nums text-muted-foreground">{historyList.length}</span>
          </TabsTrigger>
        </TabsList>

        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            <TabsContent value="mine" className="mt-0 space-y-2">
              {mineList.length === 0
                ? renderEmpty("Nenhuma rodada com você agora. Veja a Fila aberta para assumir uma base.")
                : mineList.map((item) => renderCard(item, "mine"))}
            </TabsContent>

            <TabsContent value="open" className="mt-0 space-y-2">
              {mySystems.length > 0 && openList.length > 0 && (
                <p className="text-[11px] text-muted-foreground">
                  Rodadas de {mySystems.join(" / ")} aparecem primeiro.
                </p>
              )}
              {!canExecute && openList.length > 0 && (
                <p className="text-[11px] text-muted-foreground">
                  Seu perfil não pode assumir homologações (somente consulta).
                </p>
              )}
              {openList.length === 0
                ? renderEmpty("Nenhuma rodada sem implantador no momento.")
                : openList.map((item) => renderCard(item, "open"))}

              {othersList.length > 0 && (
                <div className="space-y-2 pt-2">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Com outros implantadores ({othersList.length})
                  </p>
                  {othersList.map((item) => renderCard(item, "others"))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="history" className="mt-0 space-y-2">
              {historyList.length === 0
                ? renderEmpty("Nenhuma rodada com parecer ainda.")
                : historyList.slice(0, historyLimit).map((item) => renderCard(item, "history"))}
              {historyList.length > historyLimit && (
                <div className="flex justify-center pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setHistoryLimit((prev) => prev + HISTORY_PAGE_SIZE)}
                    className="h-10 text-xs sm:h-8"
                  >
                    Mostrar mais ({historyList.length - historyLimit})
                  </Button>
                </div>
              )}
            </TabsContent>
          </>
        )}
      </Tabs>

      <AlertDialog
        open={Boolean(releaseTarget)}
        onOpenChange={(open) => !open && setReleaseTarget(null)}
      >
        <AlertDialogContent className="w-[calc(100vw-1rem)] max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Liberar para a fila?</AlertDialogTitle>
            <AlertDialogDescription>
              {releaseTarget
                ? `A Rodada #${releaseTarget.currentRoundNumber || "?"} de ${releaseTarget.clientName || "este cartório"} volta para a Fila aberta, sem implantador. Ela não volta para a Conversão.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={releaseRound.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={releaseRound.isPending}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmRelease();
              }}
            >
              {releaseRound.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Liberar para a fila
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
