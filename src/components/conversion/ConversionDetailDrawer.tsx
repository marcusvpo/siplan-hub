import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import DOMPurify from "dompurify";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowRightLeft,
  Ban,
  CheckCircle2,
  ChevronDown,
  Cog,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  Layers,
  Link2,
  Loader2,
  AlertTriangle,
  Send,
  Trash2,
  Undo2,
  UserPlus,
} from "lucide-react";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import { ConversionPostFeed } from "@/components/conversion/ConversionPostFeed";
import { NewPostForm } from "@/components/conversion/NewPostForm";
import { CompleteConversionDialog } from "@/components/conversion/CompleteConversionDialog";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import { useConversionPosts } from "@/hooks/useConversionPosts";
import { useHomologationEvents } from "@/hooks/useHomologationEvents";
import {
  openConversionArtifact,
  useHomologationRounds,
} from "@/hooks/useHomologationRounds";
import { useRequestConversionEngine } from "@/hooks/useConversionEngines";
import { useTeamAreas } from "@/hooks/useTeamAreas";
import { usePermissions } from "@/hooks/usePermissions";
import type { ConversionHomologationRoundStatus } from "@/integrations/supabase/types";
import {
  CONVERSION_PRIORITY_META,
  CONVERSION_WORK_STAGES,
  formatConversionPersonName,
  formatDateOnlyPtBr,
  getConversionBaton,
  getConversionQueueStatusMeta,
  getConversionWorkStageLabel,
  getHomologationDeadline,
  HOMOLOGATION_ROUND_STATUS_META,
  isProjectClosedWithActiveConversion,
  normalizeConversionWorkStage,
  type ConversionWorkStage,
} from "@/utils/conversion-queue-status";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

/** Vocabulário único das rodadas (implantador). */
const ROUND_STATUS_LABELS: Record<ConversionHomologationRoundStatus, string> = {
  awaiting_homologation: "Aguardando implantador",
  in_review: "Homologando",
  returned_issues: "Devolvida para ajustes",
  partially_approved: "Aprovada parcialmente",
  approved: "Aprovada",
};

const REMOVE_BLOCKED_HINT = "Conversão com rodadas de homologação não pode ser removida";

type ConfirmAction = "return" | "remove" | "cancel";

const DRAWER_TABS = ["details", "rounds", "history"] as const;
type DrawerTab = (typeof DRAWER_TABS)[number];

/** A antiga aba "feed" agora é uma seção dentro de "Detalhes". */
function normalizeDrawerTab(tab: string | null | undefined): DrawerTab {
  return (DRAWER_TABS as readonly string[]).includes(tab ?? "") ? (tab as DrawerTab) : "details";
}

interface ConversionDetailDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: ConversionQueueItem | null;
  currentUserId: string;
  currentUserName: string;
  onAssignToMe: (item: ConversionQueueItem) => Promise<void>;
  onTransfer: (
    queueId: string,
    newUserId: string,
    newUserName: string,
    projectId: string,
    notes?: string,
  ) => Promise<boolean>;
  /** Usado apenas para ações explícitas e seguras (cancelar). */
  onUpdateStatus: (queueId: string, status: string) => Promise<boolean>;
  onUpdatePriority: (queueId: string, priority: number) => Promise<boolean>;
  onRemoveFromQueue: (queueId: string, projectId: string) => Promise<boolean>;
  onOpenSendHomologation: (item: ConversionQueueItem) => void;
  /** Atualiza a subetapa operacional da Conversão (Contato/Termo · Coleta · Convertendo). */
  onUpdateWorkStage?: (
    queueId: string,
    stage: ConversionWorkStage | null,
  ) => Promise<boolean>;
}

export function ConversionDetailDrawer({
  open,
  onOpenChange,
  item,
  currentUserId,
  currentUserName,
  onAssignToMe,
  onTransfer,
  onUpdateStatus,
  onUpdatePriority,
  onRemoveFromQueue,
  onOpenSendHomologation,
  onUpdateWorkStage,
}: ConversionDetailDrawerProps) {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission("conversion_home", "edit");
  const canExecute = hasPermission("conversion_home", "execute");
  const canDelete = hasPermission("conversion_home", "delete");
  const canWrite = canEdit || canExecute;

  const { members } = useTeamAreas();
  const { requestEngine, isRequesting } = useRequestConversionEngine();

  const activeProjectId = open ? item?.projectId || null : null;
  const activeQueueId = open ? item?.id || null : null;

  const { posts, loading: postsLoading, createPost, deletePost, uploadImage } =
    useConversionPosts(activeProjectId);
  const { events, loading: eventsLoading } = useHomologationEvents(activeProjectId);
  const { rounds, isLoading: roundsLoading } = useHomologationRounds(
    activeProjectId,
    activeQueueId,
  );

  const [activeTab, setActiveTab] = useState<DrawerTab>("details");
  const [completeOpen, setCompleteOpen] = useState(false);

  // Painéis inline (sem nested modal!)
  const [inlineAction, setInlineAction] = useState<"none" | "transfer" | "engine">(
    "none",
  );
  const [transferUserId, setTransferUserId] = useState("");
  const [transferNotes, setTransferNotes] = useState("");
  const [transferring, setTransferring] = useState(false);
  const [engineNotes, setEngineNotes] = useState("");
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [stageDraft, setStageDraft] = useState<ConversionWorkStage | null>(null);
  const [savingStage, setSavingStage] = useState(false);
  const [revealedPasswords, setRevealedPasswords] = useState<Set<string>>(
    () => new Set(),
  );

  const itemId = item?.id ?? null;
  const itemEngineNotes = item?.engineNotes || "";
  const itemWorkStage = normalizeConversionWorkStage(item?.workStage ?? null);

  useEffect(() => {
    if (!itemId) return;
    setInlineAction("none");
    setTransferUserId("");
    setTransferNotes("");
    setEngineNotes(itemEngineNotes);
  }, [itemId, itemEngineNotes]);

  useEffect(() => {
    setRevealedPasswords(new Set());
  }, [itemId]);

  useEffect(() => {
    setStageDraft(itemWorkStage);
  }, [itemId, itemWorkStage]);

  const conversionMembers = useMemo(() => {
    const conv = members.filter((m) => m.area === "conversion");
    return conv.length > 0 ? conv : members;
  }, [members]);

  if (!item) return null;

  const status = item.queueStatus;
  const roundNumber = item.currentRoundNumber || 0;
  const hasRounds = roundNumber > 0 || rounds.length > 0;
  const isClosed = status === "done" || status === "cancelled";

  const statusMeta = getConversionQueueStatusMeta(status, item.homologationStatus);
  const priorityMeta = CONVERSION_PRIORITY_META[item.priority] || CONVERSION_PRIORITY_META[3];
  const closedWithActive = isProjectClosedWithActiveConversion(
    item.projectGlobalStatus,
    item.projectConversionStatus,
    status,
  );
  const deadline = getHomologationDeadline(item.deploymentDate);
  const baton = getConversionBaton(status);
  const conversionAnalyst = formatConversionPersonName(item.assignedToName);
  const implementerName = formatConversionPersonName(item.homologationAnalystName);
  const workStageLabel = getConversionWorkStageLabel(stageDraft);

  const batonText =
    baton.holder === "conversion"
      ? `Vez da Conversão · ${conversionAnalyst || "ninguém assumiu"}${
          workStageLabel && status !== "pending" ? ` · ${workStageLabel}` : ""
        }`
      : baton.holder === "implementation"
        ? `Vez do implantador · ${implementerName || "em aberto"}${
            roundNumber ? ` (R#${roundNumber})` : ""
          }`
        : status === "approved"
          ? `Aprovada pelo implantador${implementerName ? ` · ${implementerName}` : ""}`
          : statusMeta.label;
  const batonDotClass =
    baton.holder === "conversion"
      ? "bg-blue-500"
      : baton.holder === "implementation"
        ? "bg-violet-500"
        : status === "cancelled"
          ? "bg-slate-400"
          : "bg-emerald-500";

  // Ações disponíveis por estado
  const canAssume = canWrite && !item.assignedTo && status === "pending";
  const canSendRound =
    canWrite && (status === "in_progress" || status === "homologation_issues");
  const canComplete = canWrite && status === "approved";
  const showWorkStage =
    (status === "in_progress" || status === "homologation_issues") &&
    canWrite &&
    Boolean(onUpdateWorkStage);
  const canTransfer = canWrite && !isClosed;
  const canReturnToPending =
    canWrite && status === "in_progress" && Boolean(item.assignedTo) && !hasRounds;
  const canSeeRemove = canDelete && !item.assignedTo && !isClosed;
  const removeBlocked = roundNumber > 0;
  const canCancel = canWrite && !isClosed;
  const hasMoreActions =
    canTransfer || canReturnToPending || canSeeRemove || canCancel;

  const sendLabel = roundNumber > 0 ? `Reenviar R#${roundNumber + 1}` : "Enviar p/ homologação";

  const handleStageClick = async (stage: ConversionWorkStage) => {
    if (!onUpdateWorkStage || savingStage) return;
    const previous = stageDraft;
    const next = previous === stage ? null : stage;
    setStageDraft(next);
    setSavingStage(true);
    const ok = await onUpdateWorkStage(item.id, next);
    setSavingStage(false);
    if (!ok) setStageDraft(previous);
  };

  const handleTransferSubmit = async () => {
    if (!transferUserId) {
      toast.error("Selecione o analista de destino.");
      return;
    }
    const targetMember = conversionMembers.find((m) => m.id === transferUserId);
    if (!targetMember) return;
    setTransferring(true);
    const ok = await onTransfer(
      item.id,
      targetMember.id,
      targetMember.name,
      item.projectId,
      transferNotes,
    );
    setTransferring(false);
    if (ok) {
      toast.success(`Conversão transferida para ${targetMember.name}.`);
      setInlineAction("none");
      setTransferUserId("");
      setTransferNotes("");
    }
  };

  const handleRequestEngineSubmit = async () => {
    const ok = await requestEngine(item.id, engineNotes, currentUserName);
    if (ok) {
      setInlineAction("none");
    }
  };

  const handleConfirm = async () => {
    if (!confirmAction) return;
    setConfirming(true);
    let ok = false;
    switch (confirmAction) {
      case "return":
        // removeFromQueue com analista atribuído = devolve para Novas Conversões
        ok = await onRemoveFromQueue(item.id, item.projectId);
        break;
      case "remove":
        if (removeBlocked) {
          toast.error(REMOVE_BLOCKED_HINT);
          break;
        }
        ok = await onRemoveFromQueue(item.id, item.projectId);
        if (ok) onOpenChange(false);
        break;
      case "cancel":
        ok = await onUpdateStatus(item.id, "cancelled");
        if (ok) toast.success("Conversão cancelada.");
        else toast.error("Não foi possível cancelar a conversão.");
        break;
    }
    setConfirming(false);
    setConfirmAction(null);
  };

  const togglePassword = (roundId: string) => {
    setRevealedPasswords((prev) => {
      const next = new Set(prev);
      if (next.has(roundId)) next.delete(roundId);
      else next.add(roundId);
      return next;
    });
  };

  const confirmCopy: Record<ConfirmAction, { title: string; description: string; label: string }> = {
    return: {
      title: "Voltar conversão para Novas Conversões?",
      description: `O projeto ${item.clientName} voltará para Novas Conversões, sem analista atribuído.`,
      label: "Voltar para Novas Conversões",
    },
    remove: {
      title: "Remover projeto da fila de conversão?",
      description: `O projeto ${item.clientName} será removido da fila de conversão e a etapa voltará para A Fazer.`,
      label: "Remover da fila",
    },
    cancel: {
      title: "Cancelar esta conversão?",
      description: `A conversão de ${item.clientName} será marcada como cancelada e sairá da fila ativa. Rodadas e histórico são preservados.`,
      label: "Cancelar conversão",
    },
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          data-testid="conversion-detail-drawer"
          className="flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:h-[85dvh] sm:max-h-[820px] sm:p-0"
        >
          {/* Cabeçalho */}
          <div className="shrink-0 space-y-3 border-b bg-muted/20 p-4 sm:px-6">
            <DialogHeader className="space-y-1.5 text-left">
              <div className="flex flex-wrap items-center gap-1.5 pr-10">
                <Badge variant="outline" className={cn("text-[11px]", statusMeta.badgeClass)}>
                  {statusMeta.label}
                </Badge>
                {closedWithActive ? (
                  <Badge
                    variant="outline"
                    className="border-amber-300 bg-amber-50 text-[11px] text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                  >
                    Projeto finalizado · conversão ativa
                  </Badge>
                ) : item.priority <= 2 ? (
                  <Badge variant="outline" className={cn("text-[11px]", priorityMeta.badgeClass)}>
                    Prioridade {priorityMeta.label}
                  </Badge>
                ) : null}
              </div>

              <DialogTitle className="break-words pr-10 text-base font-semibold">
                {item.clientName || "Projeto"}
              </DialogTitle>

              <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                {item.ticketNumber && <EllevoTicketLink ticketNumber={item.ticketNumber} />}
                {(item.systemType || item.legacySystem) && (
                  <span>
                    <strong className="text-foreground">{item.systemType || "—"}</strong>
                    {" ← "}
                    {item.legacySystem || "legado não informado"}
                  </span>
                )}
                <span>
                  Implantação:{" "}
                  <strong className="text-foreground">
                    {item.deploymentDate ? formatDateOnlyPtBr(item.deploymentDate) : "—"}
                  </strong>
                  {item.deploymentDate && !isClosed && (
                    <span className={cn("ml-1", deadline.textClass)}>
                      · homologação {deadline.label}
                    </span>
                  )}
                </span>
              </DialogDescription>
            </DialogHeader>

            <p
              data-testid="conversion-baton"
              className="flex items-center gap-2 text-xs font-medium text-foreground"
            >
              <span className={cn("h-2 w-2 shrink-0 rounded-full", batonDotClass)} />
              {batonText}
            </p>

            {/* Barra de ações: 1 primária + Mais ações */}
            <div className="flex flex-wrap items-center gap-2">
              {canAssume && (
                <Button
                  type="button"
                  size="sm"
                  className="h-10 gap-1.5 text-xs sm:h-8"
                  onClick={() => onAssignToMe(item)}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Assumir
                </Button>
              )}

              {!canAssume && canSendRound && (
                <Button
                  type="button"
                  size="sm"
                  className="h-10 gap-1.5 text-xs sm:h-8"
                  onClick={() => {
                    onOpenChange(false);
                    onOpenSendHomologation(item);
                  }}
                >
                  <Send className="h-3.5 w-3.5" />
                  {sendLabel}
                </Button>
              )}

              {!canAssume && !canSendRound && canComplete && (
                <Button
                  type="button"
                  size="sm"
                  className="h-10 gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700 sm:h-8"
                  onClick={() => setCompleteOpen(true)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Concluir conversão
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 gap-1.5 text-xs sm:h-8"
                onClick={() => {
                  onOpenChange(false);
                  navigate(`/projects/${item.projectId}`);
                }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Abrir projeto
              </Button>

              {hasMoreActions && (
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-10 gap-1.5 text-xs sm:h-8"
                    >
                      Mais ações
                      <ChevronDown className="h-3.5 w-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56">
                    {canTransfer && (
                      <DropdownMenuItem
                        className="gap-2 text-xs"
                        onSelect={() => {
                          setActiveTab("details");
                          setInlineAction("transfer");
                        }}
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                        Transferir
                      </DropdownMenuItem>
                    )}
                    {canTransfer && (
                      <DropdownMenuItem
                        className="gap-2 text-xs"
                        onSelect={() => {
                          setActiveTab("details");
                          setInlineAction("engine");
                        }}
                      >
                        <Cog className="h-3.5 w-3.5" />
                        Solicitar motor
                      </DropdownMenuItem>
                    )}
                    {canReturnToPending && (
                      <DropdownMenuItem
                        className="gap-2 text-xs"
                        onSelect={() => setConfirmAction("return")}
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                        Voltar para Novas Conversões
                      </DropdownMenuItem>
                    )}
                    {canSeeRemove &&
                      (removeBlocked ? (
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="block" title={REMOVE_BLOCKED_HINT}>
                                <DropdownMenuItem
                                  disabled
                                  className="gap-2 text-xs"
                                  data-testid="remove-from-queue-action"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Remover da fila
                                </DropdownMenuItem>
                              </span>
                            </TooltipTrigger>
                            <TooltipContent side="left" className="max-w-[220px] text-xs">
                              {REMOVE_BLOCKED_HINT}
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      ) : (
                        <DropdownMenuItem
                          className="gap-2 text-xs text-destructive focus:text-destructive"
                          data-testid="remove-from-queue-action"
                          onSelect={() => setConfirmAction("remove")}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remover da fila
                        </DropdownMenuItem>
                      ))}
                    {canCancel && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="gap-2 text-xs text-destructive focus:text-destructive"
                          onSelect={() => setConfirmAction("cancel")}
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Cancelar conversão
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>

          {/* Abas */}
          <Tabs
            value={activeTab}
            onValueChange={(tab) => setActiveTab(normalizeDrawerTab(tab))}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="shrink-0 border-b px-4 py-2 sm:px-6">
              <TabsList className="grid h-auto w-full grid-cols-3 gap-1">
                <TabsTrigger value="details" className="min-h-9 gap-1.5 text-xs">
                  <Layers className="h-3.5 w-3.5" />
                  Detalhes
                </TabsTrigger>
                <TabsTrigger value="rounds" className="min-h-9 gap-1.5 text-xs">
                  <Send className="h-3.5 w-3.5" />
                  Rodadas ({rounds.length})
                </TabsTrigger>
                <TabsTrigger value="history" className="min-h-9 gap-1.5 text-xs">
                  <History className="h-3.5 w-3.5" />
                  Histórico ({events.length})
                </TabsTrigger>
              </TabsList>
            </div>

            {/* ABA 1: DETALHES */}
            <TabsContent
              value="details"
              className="mt-0 min-h-0 flex-1 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6"
            >
              <div className="space-y-4">
                {/* Painel inline: Transferir */}
                {inlineAction === "transfer" && (
                  <div className="space-y-3 rounded-xl border bg-muted/25 p-3">
                    <p className="text-sm font-semibold">Transferir responsável</p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <Select value={transferUserId} onValueChange={setTransferUserId}>
                        <SelectTrigger className="h-10 text-base sm:h-8 sm:text-xs">
                          <SelectValue placeholder="Selecione o analista" />
                        </SelectTrigger>
                        <SelectContent>
                          {conversionMembers
                            .filter((m) => m.id !== item.assignedTo)
                            .map((m) => (
                              <SelectItem key={m.id} value={m.id}>
                                {m.name}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                      <Input
                        value={transferNotes}
                        onChange={(e) => setTransferNotes(e.target.value)}
                        placeholder="Motivo da transferência (opcional)"
                        className="h-10 text-base sm:h-8 sm:text-xs"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => setInlineAction("none")}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs"
                        disabled={transferring || !transferUserId}
                        onClick={handleTransferSubmit}
                      >
                        {transferring && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                        Confirmar transferência
                      </Button>
                    </div>
                  </div>
                )}

                {/* Painel inline: Solicitar Motor */}
                {inlineAction === "engine" && (
                  <div className="space-y-3 rounded-xl border bg-muted/25 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">Solicitar criação / ajuste de motor</p>
                      <Link
                        to="/conversion/engines"
                        className="text-xs text-primary hover:underline"
                      >
                        Ver catálogo de motores
                      </Link>
                    </div>
                    <Textarea
                      value={engineNotes}
                      onChange={(e) => setEngineNotes(e.target.value)}
                      placeholder="Descreva banco de origem, tabelas críticas ou necessidades do motor..."
                      rows={3}
                      className="text-base sm:text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => setInlineAction("none")}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs"
                        disabled={isRequesting}
                        onClick={handleRequestEngineSubmit}
                      >
                        {isRequesting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                        Enviar solicitação
                      </Button>
                    </div>
                  </div>
                )}

                {/* Etapa da conversão (subetapa operacional) */}
                {showWorkStage && (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-muted-foreground">Etapa da conversão</span>
                      {savingStage && (
                        <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                      )}
                    </div>
                    <div
                      role="radiogroup"
                      aria-label="Etapa da conversão"
                      data-testid="conversion-work-stage"
                      className="grid grid-cols-3 gap-1 rounded-lg border bg-muted/30 p-1 sm:inline-grid"
                    >
                      {CONVERSION_WORK_STAGES.map((stage) => {
                        const active = stageDraft === stage.key;
                        return (
                          <button
                            key={stage.key}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            title={stage.description}
                            disabled={savingStage}
                            onClick={() => handleStageClick(stage.key)}
                            className={cn(
                              "h-10 rounded-md px-3 text-xs transition-colors disabled:opacity-60 sm:h-8",
                              active
                                ? "bg-background font-semibold text-foreground shadow-sm ring-1 ring-blue-500/40"
                                : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
                            )}
                          >
                            {stage.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Metadados */}
                <div className="grid grid-cols-1 gap-3 rounded-xl border bg-card p-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Prioridade</Label>
                    <Select
                      value={String(item.priority)}
                      disabled={!canWrite || isClosed}
                      onValueChange={(val) => onUpdatePriority(item.id, Number(val))}
                    >
                      <SelectTrigger className="h-10 text-base sm:h-8 sm:text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">1 - Urgente</SelectItem>
                        <SelectItem value="2">2 - Alta</SelectItem>
                        <SelectItem value="3">3 - Média</SelectItem>
                        <SelectItem value="4">4 - Baixa</SelectItem>
                        <SelectItem value="5">5 - Normal</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 text-xs">
                    <span className="block text-[11px] text-muted-foreground">Na fila desde</span>
                    <p className="font-medium">{formatDateOnlyPtBr(item.sentAt)}</p>
                  </div>
                  <div className="space-y-1 text-xs">
                    <span className="block text-[11px] text-muted-foreground">
                      Homologação
                    </span>
                    <p className="font-medium">
                      {roundNumber > 0 ? `Rodada #${roundNumber}` : "Nenhuma rodada enviada"}
                      {item.lastHomologationScope ? (
                        <span className="text-muted-foreground"> · {item.lastHomologationScope}</span>
                      ) : null}
                    </p>
                  </div>
                </div>

                {/* Feed da conversão (antiga aba "Feed") */}
                <section data-testid="conversion-feed-section" className="space-y-3 pt-1">
                  <p className="text-xs font-medium">
                    Feed da conversão{" "}
                    <span className="font-normal text-muted-foreground">({posts.length})</span>
                  </p>
                  {canWrite && (
                    <NewPostForm
                      onSubmit={(params) => createPost({ ...params, queueId: item.id })}
                      uploadImage={uploadImage}
                      authorName={currentUserName}
                      queueId={item.id}
                    />
                  )}
                  <ConversionPostFeed
                    posts={posts}
                    loading={postsLoading}
                    onDelete={canWrite ? deletePost : undefined}
                    currentUserId={currentUserId}
                    readOnly={!canWrite}
                  />
                </section>
              </div>
            </TabsContent>

            {/* ABA 2: RODADAS DE HOMOLOGAÇÃO */}
            <TabsContent
              value="rounds"
              className="mt-0 min-h-0 flex-1 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6"
            >
              {roundsLoading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              ) : rounds.length === 0 ? (
                <div className="rounded-xl border border-dashed p-8 text-center text-xs text-muted-foreground">
                  Nenhuma rodada de homologação enviada ainda.
                </div>
              ) : (
                <div className="space-y-3">
                  {rounds.map((round) => {
                    const rMeta = HOMOLOGATION_ROUND_STATUS_META[round.status];
                    const revealed = revealedPasswords.has(round.id);
                    return (
                      <div key={round.id} className="space-y-2.5 rounded-xl border bg-card p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold">
                              Rodada #{round.round_number}
                            </span>
                            <Badge variant="outline" className={cn("text-[11px]", rMeta?.badgeClass)}>
                              {ROUND_STATUS_LABELS[round.status] ?? rMeta?.label ?? round.status}
                            </Badge>
                            <span className="text-[11px] text-muted-foreground">
                              {round.scope_label}
                            </span>
                          </div>
                          <span className="text-[11px] text-muted-foreground">
                            Enviada em{" "}
                            {format(new Date(round.sent_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}{" "}
                            por <strong>{formatConversionPersonName(round.sent_by_name)}</strong>
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span>
                            Implantador:{" "}
                            <strong>
                              {formatConversionPersonName(round.assigned_analyst_name) ||
                                "fila geral"}
                            </strong>
                          </span>
                          {round.ellevo_os_number && (
                            <span>
                              Nº Chamado: <strong>#{round.ellevo_os_number}</strong>
                            </span>
                          )}
                          {round.portal_url && (
                            <span className="inline-flex items-center gap-1">
                              <a
                                href={round.portal_url}
                                target="_blank"
                                rel="noreferrer"
                                className="font-medium text-primary hover:underline"
                              >
                                Portal de homologação
                              </a>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(round.portal_url || "");
                                  toast.success("URL copiada!");
                                }}
                                aria-label="Copiar URL do portal"
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                            </span>
                          )}
                          {round.homologation_username && (
                            <span>
                              Usuário: <strong>{round.homologation_username}</strong>
                            </span>
                          )}
                          {round.homologation_password && (
                            <span className="inline-flex items-center gap-1">
                              Senha:{" "}
                              <strong
                                className="font-mono"
                                data-testid={`round-password-${round.id}`}
                              >
                                {revealed ? round.homologation_password : "••••••"}
                              </strong>
                              <button
                                type="button"
                                onClick={() => togglePassword(round.id)}
                                aria-label={revealed ? "Ocultar senha" : "Revelar senha"}
                                className="text-muted-foreground hover:text-foreground"
                              >
                                {revealed ? (
                                  <EyeOff className="h-3 w-3" />
                                ) : (
                                  <Eye className="h-3 w-3" />
                                )}
                              </button>
                            </span>
                          )}
                        </div>

                        {round.delivery_notes && (
                          <p className="whitespace-pre-wrap rounded-lg bg-muted/40 p-2 text-xs text-foreground">
                            <strong>Entrega:</strong> {round.delivery_notes}
                          </p>
                        )}

                        {round.artifacts.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {round.artifacts.map((art) => (
                              <Button
                                key={art.id}
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 gap-1.5 text-xs"
                                onClick={() => openConversionArtifact(art)}
                              >
                                <Link2 className="h-3 w-3" />
                                {art.label}
                              </Button>
                            ))}
                          </div>
                        )}

                        {round.review_summary_html && (
                          <div className="space-y-1 rounded-lg border bg-muted/20 p-2.5">
                            <p className="text-[11px] font-semibold text-muted-foreground">
                              Parecer de{" "}
                              {formatConversionPersonName(round.reviewed_by_name) || "implantador"}
                              {round.reviewed_at
                                ? ` (${format(new Date(round.reviewed_at), "dd/MM/yyyy HH:mm", { locale: ptBR })})`
                                : ""}
                            </p>
                            <div
                              className="prose prose-sm max-w-none break-words text-xs dark:prose-invert"
                              dangerouslySetInnerHTML={{
                                __html: DOMPurify.sanitize(round.review_summary_html),
                              }}
                            />
                            {round.approved_scope_notes && (
                              <p className="pt-1 text-xs text-emerald-700 dark:text-emerald-400">
                                <strong>Escopo aprovado:</strong> {round.approved_scope_notes}
                              </p>
                            )}
                          </div>
                        )}

                        {round.items.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[11px] font-semibold text-muted-foreground">
                              Apontamentos ({round.items.length})
                            </p>
                            {round.items.map((it) => (
                              <div
                                key={it.id}
                                className="flex items-start justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                              >
                                <div className="min-w-0 flex-1">
                                  {it.routine_name && (
                                    <span className="mr-1.5 font-semibold">{it.routine_name}:</span>
                                  )}
                                  <span className="break-words">{it.description}</span>
                                </div>
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "shrink-0 text-[10px]",
                                    it.status === "validated" &&
                                      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300",
                                    it.status === "fixed" &&
                                      "border-blue-200 bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300",
                                    it.status === "pending" &&
                                      "border-red-200 bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300",
                                  )}
                                >
                                  {it.status === "validated"
                                    ? "Validado"
                                    : it.status === "fixed"
                                      ? "Corrigido"
                                      : "Pendente"}
                                </Badge>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </TabsContent>

            {/* ABA 3: HISTÓRICO */}
            <TabsContent
              value="history"
              className="mt-0 min-h-0 flex-1 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6"
            >
              {eventsLoading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              ) : events.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Nenhum evento registrado.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {events.map((ev) => (
                    <div key={ev.id} className="rounded-xl border bg-card p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          {ev.performedByName}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {format(ev.timestamp, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px]">
                          {getConversionQueueStatusMeta(ev.fromStatus).shortLabel}
                        </Badge>
                        <span>→</span>
                        <Badge variant="outline" className="text-[10px]">
                          {getConversionQueueStatusMeta(ev.toStatus).shortLabel}
                        </Badge>
                      </div>
                      {ev.notes && (
                        <div
                          className="prose prose-sm mt-2 max-w-none break-words text-xs text-muted-foreground dark:prose-invert"
                          dangerouslySetInnerHTML={{
                            __html: DOMPurify.sanitize(ev.notes),
                          }}
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      <CompleteConversionDialog
        open={completeOpen}
        onOpenChange={setCompleteOpen}
        item={item}
      />

      {/* Confirmação das ações sensíveis (substitui confirm() nativo) */}
      <AlertDialog
        open={confirmAction !== null}
        onOpenChange={(next) => {
          if (!next && !confirming) setConfirmAction(null);
        }}
      >
        <AlertDialogContent>
          {confirmAction && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-destructive" />
                  {confirmCopy[confirmAction].title}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {confirmCopy[confirmAction].description}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={confirming}>Voltar</AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault();
                    void handleConfirm();
                  }}
                  disabled={confirming}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {confirming && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                  {confirmCopy[confirmAction].label}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
