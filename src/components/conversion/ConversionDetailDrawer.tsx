import { useEffect, useMemo, useRef, useState } from "react";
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
  ExternalLink,
  Send,
  UserPlus,
  ArrowRightLeft,
  Cog,
  Trash2,
  CheckCircle2,
  History,
  MessageSquare,
  Layers,
  Link2,
  Loader2,
  AlertTriangle,
  Copy,
} from "lucide-react";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import { ConversionPostFeed } from "@/components/conversion/ConversionPostFeed";
import { NewPostForm } from "@/components/conversion/NewPostForm";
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
import {
  CONVERSION_PRIORITY_META,
  formatDateOnlyPtBr,
  getConversionQueueStatusMeta,
  HOMOLOGATION_ROUND_STATUS_META,
  isProjectClosedWithActiveConversion,
} from "@/utils/conversion-queue-status";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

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
  onUpdateStatus: (queueId: string, status: string) => Promise<boolean>;
  onUpdatePriority: (queueId: string, priority: number) => Promise<boolean>;
  onUpdateNotes: (queueId: string, notes: string) => Promise<boolean>;
  onRemoveFromQueue: (queueId: string, projectId: string) => Promise<boolean>;
  onOpenSendHomologation: (item: ConversionQueueItem) => void;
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
  onUpdateNotes,
  onRemoveFromQueue,
  onOpenSendHomologation,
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

  const [activeTab, setActiveTab] = useState("details");
  const [notesDraft, setNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const notesTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedNotesRef = useRef("");

  // Painéis inline (sem nested modal!)
  const [inlineAction, setInlineAction] = useState<"none" | "transfer" | "engine">(
    "none",
  );
  const [transferUserId, setTransferUserId] = useState("");
  const [transferNotes, setTransferNotes] = useState("");
  const [transferring, setTransferring] = useState(false);
  const [engineNotes, setEngineNotes] = useState("");
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [removing, setRemoving] = useState(false);

  const itemId = item?.id ?? null;
  const itemNotes = item?.notes || "";
  const itemEngineNotes = item?.engineNotes || "";

  useEffect(() => {
    if (!itemId) return;
    setNotesDraft(itemNotes);
    lastSavedNotesRef.current = itemNotes;
    setInlineAction("none");
    setTransferUserId("");
    setTransferNotes("");
    setEngineNotes(itemEngineNotes);
  }, [itemId, itemNotes, itemEngineNotes]);

  useEffect(() => {
    return () => {
      if (notesTimerRef.current) clearTimeout(notesTimerRef.current);
    };
  }, []);

  const conversionMembers = useMemo(() => {
    const conv = members.filter((m) => m.area === "conversion");
    return conv.length > 0 ? conv : members;
  }, [members]);

  if (!item) return null;

  const statusMeta = getConversionQueueStatusMeta(
    item.queueStatus,
    item.homologationStatus,
  );
  const priorityMeta = CONVERSION_PRIORITY_META[item.priority] || CONVERSION_PRIORITY_META[3];
  const closedWithActive = isProjectClosedWithActiveConversion(
    item.projectGlobalStatus,
    item.projectConversionStatus,
    item.queueStatus,
  );
  const canSendRound =
    canWrite &&
    item.queueStatus !== "awaiting_homologation" &&
    item.queueStatus !== "homologation" &&
    item.queueStatus !== "done" &&
    item.queueStatus !== "cancelled";
  const isResendCandidate =
    item.queueStatus === "homologation_issues" ||
    item.homologationStatus === "partially_approved";

  const handleNotesChange = (value: string) => {
    setNotesDraft(value);
    if (!canWrite) return;
    if (notesTimerRef.current) clearTimeout(notesTimerRef.current);
    notesTimerRef.current = setTimeout(async () => {
      const previous = lastSavedNotesRef.current;
      if (value === previous) return;
      setSavingNotes(true);
      const ok = await onUpdateNotes(item.id, value);
      setSavingNotes(false);
      if (ok) {
        lastSavedNotesRef.current = value;
      } else {
        setNotesDraft(previous);
        toast.error("Não foi possível salvar as observações. Alteração revertida.");
      }
    }, 700);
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

  const handleConfirmRemove = async () => {
    setRemoving(true);
    const ok = await onRemoveFromQueue(item.id, item.projectId);
    setRemoving(false);
    setConfirmRemoveOpen(false);
    if (ok && !item.assignedTo) {
      onOpenChange(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          data-testid="conversion-detail-drawer"
          className="flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-4xl flex-col overflow-hidden p-0 sm:h-[85dvh] sm:max-h-[820px]"
        >
          {/* Cabeçalho */}
          <div className="border-b bg-muted/20 p-4 sm:px-6">
            <DialogHeader className="space-y-1.5 text-left">
              <div className="flex flex-wrap items-center gap-1.5 pr-7">
                <Badge variant="outline" className={cn("text-xs", statusMeta.badgeClass)}>
                  {statusMeta.label}
                </Badge>
                <Badge variant="outline" className={cn("text-xs", priorityMeta.badgeClass)}>
                  Prioridade: {priorityMeta.label}
                </Badge>
                {item.currentRoundNumber ? (
                  <Badge variant="secondary" className="text-xs">
                    Rodada #{item.currentRoundNumber}
                  </Badge>
                ) : null}
                {closedWithActive && (
                  <Badge
                    variant="outline"
                    className="border-amber-300 bg-amber-50 text-xs text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                  >
                    Projeto Finalizado · Conversão Ativa
                  </Badge>
                )}
              </div>

              <DialogTitle className="break-words text-base font-bold sm:text-lg">
                {item.clientName || "Projeto"}
              </DialogTitle>

              <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                {item.ticketNumber && (
                  <EllevoTicketLink ticketNumber={item.ticketNumber} />
                )}
                {item.systemType && <span>Destino: <strong>{item.systemType}</strong></span>}
                {item.legacySystem && <span>Origem: <strong>{item.legacySystem}</strong></span>}
                {item.deploymentDate && (
                  <span>
                    Prev. Implantação: <strong>{formatDateOnlyPtBr(item.deploymentDate)}</strong>
                  </span>
                )}
              </DialogDescription>
            </DialogHeader>
          </div>

          {/* Abas */}
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="border-b px-4 py-2 sm:px-6">
              <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-4">
                <TabsTrigger value="details" className="min-h-9 gap-1.5 text-xs">
                  <Layers className="h-3.5 w-3.5" />
                  Detalhes
                </TabsTrigger>
                <TabsTrigger value="rounds" className="min-h-9 gap-1.5 text-xs">
                  <Send className="h-3.5 w-3.5" />
                  Rodadas ({rounds.length})
                </TabsTrigger>
                <TabsTrigger value="feed" className="min-h-9 gap-1.5 text-xs">
                  <MessageSquare className="h-3.5 w-3.5" />
                  Feed ({posts.length})
                </TabsTrigger>
                <TabsTrigger value="history" className="min-h-9 gap-1.5 text-xs">
                  <History className="h-3.5 w-3.5" />
                  Histórico ({events.length})
                </TabsTrigger>
              </TabsList>
            </div>

            {/* ABA 1: DETALHES & AÇÕES */}
            <TabsContent
              value="details"
              className="mt-0 min-h-0 flex-1 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6"
            >
              <div className="space-y-4">
                {/* Barra de ações principais */}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-10 gap-1.5 text-xs sm:h-9"
                    onClick={() => {
                      onOpenChange(false);
                      navigate(`/projects/${item.projectId}`);
                    }}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir Projeto
                  </Button>

                  {canWrite && !item.assignedTo && item.queueStatus === "pending" && (
                    <Button
                      type="button"
                      size="sm"
                      className="h-10 gap-1.5 text-xs sm:h-9"
                      onClick={() => onAssignToMe(item)}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Assumir Conversão
                    </Button>
                  )}

                  {canSendRound && (
                    <Button
                      type="button"
                      size="sm"
                      className="h-10 gap-1.5 bg-indigo-600 text-xs text-white hover:bg-indigo-700 sm:h-9"
                      onClick={() => {
                        onOpenChange(false);
                        onOpenSendHomologation(item);
                      }}
                    >
                      <Send className="h-3.5 w-3.5" />
                      {isResendCandidate
                        ? `Retomar / Reenviar Rodada #${(item.currentRoundNumber || 0) + 1}`
                        : "Enviar para Homologação"}
                    </Button>
                  )}

                  {canWrite && item.queueStatus !== "done" && item.queueStatus !== "cancelled" && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-10 gap-1.5 text-xs sm:h-9"
                        onClick={() =>
                          setInlineAction(inlineAction === "transfer" ? "none" : "transfer")
                        }
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                        Transferir
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-10 gap-1.5 text-xs sm:h-9"
                        onClick={() =>
                          setInlineAction(inlineAction === "engine" ? "none" : "engine")
                        }
                      >
                        <Cog className="h-3.5 w-3.5" />
                        Solicitar Motor
                      </Button>
                    </>
                  )}

                  {(canDelete || (canWrite && Boolean(item.assignedTo))) &&
                    item.queueStatus !== "done" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-10 gap-1.5 text-xs text-destructive hover:bg-destructive/10 sm:h-9"
                        onClick={() => setConfirmRemoveOpen(true)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {item.assignedTo ? "Devolver p/ Fila" : "Remover da Fila"}
                      </Button>
                    )}
                </div>

                {/* Painel inline: Transferir */}
                {inlineAction === "transfer" && (
                  <div className="space-y-3 rounded-lg border bg-muted/25 p-3">
                    <p className="text-xs font-semibold">Transferir Responsável</p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <Select value={transferUserId} onValueChange={setTransferUserId}>
                        <SelectTrigger className="h-11 text-base sm:h-9 sm:text-sm">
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
                        placeholder="Motivo / observação da transferência (opcional)"
                        className="h-11 text-base sm:h-9 sm:text-sm"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setInlineAction("none")}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={transferring || !transferUserId}
                        onClick={handleTransferSubmit}
                      >
                        {transferring && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                        Confirmar Transferência
                      </Button>
                    </div>
                  </div>
                )}

                {/* Painel inline: Solicitar Motor */}
                {inlineAction === "engine" && (
                  <div className="space-y-3 rounded-lg border bg-muted/25 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold">
                        Solicitar Criação / Ajuste de Motor de Conversão
                      </p>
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
                      className="text-base sm:text-sm"
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setInlineAction("none")}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={isRequesting}
                        onClick={handleRequestEngineSubmit}
                      >
                        {isRequesting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                        Enviar Solicitação
                      </Button>
                    </div>
                  </div>
                )}

                {/* Metadados + Controles Inline */}
                <div className="grid grid-cols-1 gap-3 rounded-lg border p-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Status da Fila
                    </Label>
                    <Select
                      value={item.queueStatus}
                      disabled={!canWrite}
                      onValueChange={(val) => onUpdateStatus(item.id, val)}
                    >
                      <SelectTrigger className="h-10 text-base sm:h-9 sm:text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pending">Aguardando</SelectItem>
                        <SelectItem value="in_progress">Em Andamento</SelectItem>
                        <SelectItem value="awaiting_homologation">Aguardando Homologação</SelectItem>
                        <SelectItem value="homologation">Em Homologação</SelectItem>
                        <SelectItem value="homologation_issues">Com Inconsistências</SelectItem>
                        <SelectItem value="approved">Aprovada</SelectItem>
                        <SelectItem value="done">Concluída</SelectItem>
                        <SelectItem value="cancelled">Cancelada</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Prioridade
                    </Label>
                    <Select
                      value={String(item.priority)}
                      disabled={!canWrite}
                      onValueChange={(val) => onUpdatePriority(item.id, Number(val))}
                    >
                      <SelectTrigger className="h-10 text-base sm:h-9 sm:text-xs">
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
                    <span className="block text-[11px] text-muted-foreground">
                      Responsáveis
                    </span>
                    <p>
                      Conversão:{" "}
                      <strong>{item.assignedToName || "Não atribuído"}</strong>
                    </p>
                    <p>
                      Homologação:{" "}
                      <strong>{item.homologationAnalystName || "Em aberto"}</strong>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Na fila desde {formatDateOnlyPtBr(item.sentAt)}
                    </p>
                  </div>
                </div>

                {/* Observações inline com debounce + rollback */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="drawer-notes" className="text-xs font-medium">
                      Observações Técnicas da Conversão
                    </Label>
                    {savingNotes && (
                      <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Salvando...
                      </span>
                    )}
                  </div>
                  <Textarea
                    id="drawer-notes"
                    value={notesDraft}
                    onChange={(e) => handleNotesChange(e.target.value)}
                    disabled={!canWrite}
                    rows={4}
                    placeholder="Anotações sobre backup, scripts, tabelas pendentes ou particularidades do cartório..."
                    className="text-base sm:text-sm"
                  />
                </div>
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
                <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                  Nenhuma rodada de homologação enviada ainda.
                </div>
              ) : (
                <div className="space-y-3">
                  {rounds.map((round) => {
                    const rMeta = HOMOLOGATION_ROUND_STATUS_META[round.status];
                    return (
                      <div key={round.id} className="space-y-2.5 rounded-lg border bg-card p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold">
                              Rodada #{round.round_number}
                            </span>
                            <Badge variant="outline" className={cn("text-xs", rMeta.badgeClass)}>
                              {rMeta.label}
                            </Badge>
                            <Badge variant="secondary" className="text-xs">
                              {round.scope_label}
                            </Badge>
                          </div>
                          <span className="text-xs text-muted-foreground">
                            Enviada em {format(new Date(round.sent_at), "dd/MM/yyyy HH:mm", { locale: ptBR })} por{" "}
                            <strong>{round.sent_by_name}</strong>
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          {round.assigned_analyst_name && (
                            <span>
                              Implantador: <strong>{round.assigned_analyst_name}</strong>
                            </span>
                          )}
                          {round.ellevo_os_number && (
                            <span>
                              OS Ellevo: <strong>#{round.ellevo_os_number}</strong>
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
                                Portal de Homologação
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
                        </div>

                        {round.delivery_notes && (
                          <p className="rounded bg-muted/40 p-2 text-xs text-foreground">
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
                          <div className="space-y-1 rounded-md border bg-muted/20 p-2.5">
                            <p className="text-[11px] font-semibold text-muted-foreground">
                              Parecer de {round.reviewed_by_name || "Implantador"}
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
                                className="flex items-start justify-between gap-2 rounded border px-2.5 py-1.5 text-xs"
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

            {/* ABA 3: FEED & NOTAS */}
            <TabsContent
              value="feed"
              className="mt-0 min-h-0 flex-1 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6"
            >
              <div className="space-y-4">
                {canWrite && (
                  <NewPostForm
                    onSubmit={(params) =>
                      createPost({ ...params, queueId: item.id })
                    }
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
              </div>
            </TabsContent>

            {/* ABA 4: HISTÓRICO */}
            <TabsContent
              value="history"
              className="mt-0 min-h-0 flex-1 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6"
            >
              {eventsLoading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              ) : events.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Nenhum evento registrado.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {events.map((ev) => (
                    <div key={ev.id} className="rounded-lg border bg-card p-3 text-xs">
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

      {/* Confirmação de remoção / devolução (substitui confirm() nativo) */}
      <AlertDialog open={confirmRemoveOpen} onOpenChange={setConfirmRemoveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              {item.assignedTo
                ? "Devolver conversão para Aguardando?"
                : "Remover projeto da fila de conversão?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {item.assignedTo
                ? `O projeto ${item.clientName} voltará para a fila de Aguardando sem analista atribuído.`
                : `O projeto ${item.clientName} será removido da fila de conversão e a etapa voltará para A Fazer.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmRemove}
              disabled={removing}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {removing ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="mr-1.5 h-4 w-4" />
              )}
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
