import { useEffect, useMemo, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
  ArrowLeft,
  Bold,
  Italic,
  Underline,
  List,
  Image as ImageIcon,
  Upload,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  Link2,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
  UserMinus,
  History,
  FileText,
} from "lucide-react";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import {
  openConversionArtifact,
  uploadHomologationDocument,
  useHomologationRounds,
} from "@/hooks/useHomologationRounds";
import { useConversionPosts } from "@/hooks/useConversionPosts";
import { useHomologationEvents } from "@/hooks/useHomologationEvents";
import type {
  ConversionArtifactInput,
  HomologationVerdict,
  HomologationVerdictItemInput,
} from "@/integrations/supabase/types";
import {
  formatDateOnlyPtBr,
  HOMOLOGATION_ROUND_STATUS_META,
} from "@/utils/conversion-queue-status";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface HomologationWorkspaceProps {
  item: ConversionQueueItem;
  currentUserId: string;
  canExecute: boolean;
  isAdmin: boolean;
  onBack: () => void;
}

interface DraftRoutineItem {
  routine_name: string;
  description: string;
}

function extractPlainTextFromHtml(html: string): string {
  if (!html) return "";
  const div = document.createElement("div");
  div.innerHTML = DOMPurify.sanitize(html);
  return (div.textContent || div.innerText || "")
    .replace(/\u200B/g, "")
    .replace(/\u00A0/g, " ")
    .trim();
}

export function HomologationWorkspace({
  item,
  currentUserId,
  canExecute,
  isAdmin,
  onBack,
}: HomologationWorkspaceProps) {
  const {
    rounds,
    currentRound,
    isLoading: roundsLoading,
    assumeRound,
    releaseRound,
    submitVerdict,
  } = useHomologationRounds(item.projectId, item.id);
  const { posts } = useConversionPosts(item.projectId);
  const { events } = useHomologationEvents(item.projectId);

  const editorRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  const [hasUnsavedDraft, setHasUnsavedDraft] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);

  // Blocos opcionais colapsáveis
  const [itemsSectionOpen, setItemsSectionOpen] = useState(true);
  const [attachmentsSectionOpen, setAttachmentsSectionOpen] = useState(false);
  const [historySectionOpen, setHistorySectionOpen] = useState(false);

  // Novos apontamentos por rotina
  const [newItems, setNewItems] = useState<DraftRoutineItem[]>([]);
  const [routineName, setRoutineName] = useState("");
  const [routineDescription, setRoutineDescription] = useState("");

  // Reavaliação de itens 'fixed' de rodadas anteriores
  const [revalidations, setRevalidations] = useState<
    Record<string, { status: "validated" | "pending"; resolution_note: string }>
  >({});

  // Anexos / links do parecer
  const [verdictArtifacts, setVerdictArtifacts] = useState<ConversionArtifactInput[]>([]);
  const [linkLabel, setLinkLabel] = useState("");
  const [linkUrl, setLinkUrl] = useState("");

  // Modal de confirmação de veredito
  const [verdictDialog, setVerdictDialog] = useState<HomologationVerdict | null>(null);
  const [approvedScopeNotes, setApprovedScopeNotes] = useState("");
  const [keepEnvironmentActive, setKeepEnvironmentActive] = useState(false);

  // Reset de estado ao trocar de projeto/rodada
  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = "";
    }
    setHasUnsavedDraft(false);
    setShowPassword(false);
    setNewItems([]);
    setRoutineName("");
    setRoutineDescription("");
    setRevalidations({});
    setVerdictArtifacts([]);
    setLinkLabel("");
    setLinkUrl("");
    setVerdictDialog(null);
    setApprovedScopeNotes("");
    setKeepEnvironmentActive(false);
  }, [item.id, currentRound?.id]);

  // Itens 'fixed' ou 'pending' de rodadas anteriores
  const previousOpenItems = useMemo(() => {
    return rounds.flatMap((r) =>
      r.items
        .filter((it) => it.status === "fixed" || it.status === "pending")
        .map((it) => ({ ...it, roundNumber: r.round_number })),
    );
  }, [rounds]);

  const isCurrentRoundActionable =
    Boolean(currentRound) &&
    (currentRound?.status === "awaiting_homologation" ||
      currentRound?.status === "in_review");

  const isAssignedToMe = currentRound?.assigned_analyst_id === currentUserId;
  const canEditVerdict =
    canExecute &&
    isCurrentRoundActionable &&
    (currentRound?.status === "awaiting_homologation" ||
      isAssignedToMe ||
      isAdmin);

  const canRelease =
    canExecute &&
    currentRound?.status === "in_review" &&
    (isAssignedToMe || isAdmin);

  const canRevealPassword = canExecute || isAdmin;

  const handleRequestBack = () => {
    if (hasUnsavedDraft) {
      setConfirmLeaveOpen(true);
    } else {
      onBack();
    }
  };

  // Upload de imagem inline (cola Ctrl+V ou botão)
  const uploadInlineImage = async (file: File): Promise<string | null> => {
    const maxImageBytes = 5 * 1024 * 1024; // 5 MB
    if (!file.type.startsWith("image/")) {
      toast.error("Envie apenas imagens válidas (PNG, JPG, WebP ou GIF).");
      return null;
    }
    if (file.size > maxImageBytes) {
      toast.error("Imagem acima de 5 MB. Reduza o tamanho antes de colar.");
      return null;
    }

    setIsUploadingImage(true);
    try {
      const ext =
        (file.name && file.name.includes(".")
          ? file.name.split(".").pop()
          : file.type.split("/").pop()) || "png";
      const filePath = `${item.projectId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage
        .from("conversion-posts")
        .upload(filePath, file, {
          contentType: file.type || "image/png",
          upsert: false,
        });
      if (error) throw error;
      const { data } = supabase.storage
        .from("conversion-posts")
        .getPublicUrl(filePath);
      return data.publicUrl;
    } catch (err) {
      console.error("Error uploading inline print:", err);
      toast.error("Erro ao enviar imagem.");
      return null;
    } finally {
      setIsUploadingImage(false);
    }
  };

  const insertHtmlAtCursor = (html: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    const sel = window.getSelection();
    let range: Range | null = null;
    if (sel && sel.rangeCount > 0) {
      const activeRange = sel.getRangeAt(0);
      if (editor.contains(activeRange.commonAncestorContainer)) {
        range = activeRange;
      }
    }
    if (!range) {
      range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
    range.deleteContents();
    const temp = document.createElement("div");
    temp.innerHTML = DOMPurify.sanitize(html);
    const frag = document.createDocumentFragment();
    let node: ChildNode | null;
    let lastNode: ChildNode | null = null;
    while ((node = temp.firstChild)) {
      lastNode = frag.appendChild(node);
    }
    range.insertNode(frag);
    if (lastNode) {
      const nextRange = range.cloneRange();
      nextRange.setStartAfter(lastNode);
      nextRange.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(nextRange);
    }
    setHasUnsavedDraft(true);
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const clipboard = e.clipboardData;
    if (!clipboard) return;
    const files: File[] = [];
    if (clipboard.files?.length) {
      for (let i = 0; i < clipboard.files.length; i++) {
        if (clipboard.files[i].type.startsWith("image/")) {
          files.push(clipboard.files[i]);
        }
      }
    } else if (clipboard.items?.length) {
      for (let i = 0; i < clipboard.items.length; i++) {
        const it = clipboard.items[i];
        if (it.kind === "file" && it.type.startsWith("image/")) {
          const f = it.getAsFile();
          if (f) files.push(f);
        }
      }
    }
    if (files.length === 0) return;

    e.preventDefault();
    for (const file of files) {
      toast.loading("Enviando print colado...", { id: "homolog-paste" });
      const url = await uploadInlineImage(file);
      if (url) {
        insertHtmlAtCursor(
          `<img src="${url}" class="max-w-full my-2 rounded border border-border shadow-sm" alt="Print de evidência" />`,
        );
        toast.success("Print anexado ao parecer!", { id: "homolog-paste" });
      } else {
        toast.error("Falha ao enviar print.", { id: "homolog-paste" });
      }
    }
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    toast.loading("Enviando imagem...", { id: "homolog-img" });
    const url = await uploadInlineImage(file);
    if (url) {
      insertHtmlAtCursor(
        `<img src="${url}" class="max-w-full my-2 rounded border border-border shadow-sm" alt="Print de evidência" />`,
      );
      toast.success("Imagem inserida no parecer!", { id: "homolog-img" });
    } else {
      toast.error("Erro ao enviar imagem.", { id: "homolog-img" });
    }
    e.target.value = "";
  };

  const handleDocFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingDoc(true);
    const artifact = await uploadHomologationDocument(
      file,
      item.projectId,
      "inconsistencies_doc",
    );
    setIsUploadingDoc(false);
    if (artifact) {
      setVerdictArtifacts((prev) => [...prev, artifact]);
      setHasUnsavedDraft(true);
      toast.success(`Arquivo "${file.name}" anexado!`);
    }
    e.target.value = "";
  };

  const handleAddExternalLink = () => {
    const label = linkLabel.trim();
    const url = linkUrl.trim();
    if (!label || !url) {
      toast.error("Informe o título e a URL do link.");
      return;
    }
    if (!/^https?:\/\//i.test(url)) {
      toast.error("A URL deve começar com http:// ou https://.");
      return;
    }
    setVerdictArtifacts((prev) => [
      ...prev,
      { kind: "evidence_link", label, url },
    ]);
    setLinkLabel("");
    setLinkUrl("");
    setHasUnsavedDraft(true);
  };

  const handleAddRoutineItem = () => {
    if (!routineDescription.trim()) {
      toast.error("Descreva o apontamento da rotina.");
      return;
    }
    setNewItems((prev) => [
      ...prev,
      {
        routine_name: routineName.trim() || "Geral",
        description: routineDescription.trim(),
      },
    ]);
    setRoutineName("");
    setRoutineDescription("");
    setHasUnsavedDraft(true);
  };

  const formatDoc = (cmd: string) => {
    document.execCommand(cmd, false, "");
    editorRef.current?.focus();
    setHasUnsavedDraft(true);
  };

  const handleOpenVerdict = (verdict: HomologationVerdict) => {
    const rawHtml = editorRef.current?.innerHTML || "";
    const plainText = extractPlainTextFromHtml(rawHtml);
    const hasImages = /<img\b/i.test(rawHtml);

    if (verdict !== "approved" && !plainText && !hasImages && newItems.length === 0) {
      toast.error("Descreva o parecer no editor ou adicione apontamentos antes de enviar.");
      return;
    }

    setVerdictDialog(verdict);
  };

  const handleConfirmVerdict = async () => {
    if (!currentRound || !verdictDialog || submitVerdict.isPending) return;

    const rawHtml = editorRef.current?.innerHTML || "";
    const sanitizedHtml = DOMPurify.sanitize(rawHtml);
    const plainText = extractPlainTextFromHtml(sanitizedHtml);

    const effectiveHtml =
      plainText || /<img\b/i.test(sanitizedHtml)
        ? sanitizedHtml
        : verdictDialog === "approved"
          ? "<p>Homologação aprovada sem ressalvas.</p>"
          : "<p>Inconsistências apontadas nos itens abaixo.</p>";
    const effectiveText =
      plainText ||
      (verdictDialog === "approved"
        ? "Homologação aprovada sem ressalvas."
        : "Inconsistências apontadas nos itens abaixo.");

    // Monta p_items: reavaliações de itens anteriores + novos itens
    const payloadItems: HomologationVerdictItemInput[] = [];

    Object.entries(revalidations).forEach(([id, rev]) => {
      payloadItems.push({
        id,
        status: rev.status,
        resolution_note: rev.resolution_note.trim() || null,
      });
    });

    newItems.forEach((it) => {
      payloadItems.push({
        routine_name: it.routine_name || null,
        description: it.description,
        evidence_urls: [],
      });
    });

    // Garante cumprimento do constraint da RPC `issues_required` quando o implantador
    // devolve com inconsistências usando apenas o editor WYSIWYG.
    const hasExistingPending = previousOpenItems.some((it) => {
      const rev = revalidations[it.id];
      if (rev) return rev.status === "pending";
      return it.status === "pending";
    });
    if (
      verdictDialog === "issues_found" &&
      newItems.length === 0 &&
      !hasExistingPending
    ) {
      payloadItems.push({
        routine_name: "Parecer Geral",
        description: effectiveText.slice(0, 500),
        evidence_urls: [],
      });
    }

    try {
      await submitVerdict.mutateAsync({
        p_round_id: currentRound.id,
        p_verdict: verdictDialog,
        p_review_summary_html: effectiveHtml,
        p_review_summary_text: effectiveText,
        p_keep_environment_active:
          verdictDialog === "partially_approved" ? keepEnvironmentActive : false,
        p_approved_scope_notes:
          verdictDialog === "partially_approved"
            ? approvedScopeNotes.trim() || null
            : null,
        p_items: payloadItems,
        p_artifacts: verdictArtifacts,
        p_finalize_queue: verdictDialog === "approved",
      });
      setHasUnsavedDraft(false);
      setVerdictDialog(null);
      onBack();
    } catch {
      // Toast já exibido pelo hook
    }
  };

  return (
    <div className="space-y-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      {/* Topbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRequestBack}
            className="h-10 gap-1.5 sm:h-9"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </Button>
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold sm:text-lg">
              {item.clientName}
            </h2>
            <p className="text-xs text-muted-foreground">
              {item.systemType || "Sistema"}
              {item.legacySystem ? ` ← ${item.legacySystem}` : ""}
              {currentRound ? ` · Rodada #${currentRound.round_number}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentRound && (
            <Badge
              variant="outline"
              className={cn(
                "text-xs",
                HOMOLOGATION_ROUND_STATUS_META[currentRound.status].badgeClass,
              )}
            >
              {HOMOLOGATION_ROUND_STATUS_META[currentRound.status].label}
            </Badge>
          )}
          {canExecute && currentRound?.status === "awaiting_homologation" && (
            <Button
              type="button"
              size="sm"
              disabled={assumeRound.isPending}
              onClick={() => assumeRound.mutate(currentRound.id)}
              className="h-10 bg-amber-500 text-white hover:bg-amber-600 sm:h-9"
            >
              {assumeRound.isPending && (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              )}
              Assumir Homologação
            </Button>
          )}
          {canRelease && currentRound && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={releaseRound.isPending}
              onClick={async () => {
                await releaseRound.mutateAsync(currentRound.id);
                onBack();
              }}
              className="h-10 gap-1.5 sm:h-9"
            >
              {releaseRound.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserMinus className="h-4 w-4" />
              )}
              Devolver p/ Fila Geral
            </Button>
          )}
        </div>
      </div>

      {roundsLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
        </div>
      ) : !currentRound ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Nenhuma rodada estruturada encontrada para este item. Peça à Conversão para enviar uma rodada pelo novo fluxo.
          </CardContent>
        </Card>
      ) : (
        /* Grid 2 colunas responsivo (no mobile empilha naturalmente) */
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* COLUNA ESQUERDA: CONTEXTO */}
          <div className="space-y-4 lg:col-span-5">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-sm">
                  <span>Dados da Rodada #{currentRound.round_number}</span>
                  <Badge variant="secondary" className="text-[11px]">
                    {currentRound.scope_label}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-muted-foreground">OS Ellevo</span>
                    <div className="mt-0.5 font-medium">
                      {currentRound.ellevo_os_number || item.ticketNumber ? (
                        <EllevoTicketLink
                          ticketNumber={
                            currentRound.ellevo_os_number || item.ticketNumber || ""
                          }
                        />
                      ) : (
                        "—"
                      )}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Prev. Implantação</span>
                    <p className="mt-0.5 font-medium">
                      {formatDateOnlyPtBr(item.deploymentDate)}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Enviada por</span>
                    <p className="mt-0.5 font-medium">{currentRound.sent_by_name}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Enviada em</span>
                    <p className="mt-0.5 font-medium">
                      {format(new Date(currentRound.sent_at), "dd/MM/yyyy HH:mm", {
                        locale: ptBR,
                      })}
                    </p>
                  </div>
                </div>

                {/* Portal URL */}
                {currentRound.portal_url && (
                  <div className="rounded-md border bg-muted/25 p-2.5">
                    <span className="block text-[11px] font-medium text-muted-foreground">
                      Portal de Homologação
                    </span>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <a
                        href={currentRound.portal_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-w-0 items-center gap-1 truncate font-medium text-primary hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{currentRound.portal_url}</span>
                      </a>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        onClick={() => {
                          navigator.clipboard.writeText(currentRound.portal_url || "");
                          toast.success("URL copiada!");
                        }}
                        aria-label="Copiar URL"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}

                {/* Credenciais mascaradas */}
                {(currentRound.homologation_username ||
                  currentRound.homologation_password) && (
                  <div className="space-y-1.5 rounded-md border bg-muted/25 p-2.5">
                    <span className="block text-[11px] font-medium text-muted-foreground">
                      Credenciais de Acesso
                    </span>
                    {currentRound.homologation_username && (
                      <div className="flex items-center justify-between gap-2">
                        <span>
                          Usuário: <strong>{currentRound.homologation_username}</strong>
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => {
                            navigator.clipboard.writeText(
                              currentRound.homologation_username || "",
                            );
                            toast.success("Usuário copiado!");
                          }}
                          aria-label="Copiar usuário"
                        >
                          <Copy className="h-3 w-3" />
                        </Button>
                      </div>
                    )}
                    {currentRound.homologation_password && (
                      <div className="flex items-center justify-between gap-2">
                        <span>
                          Senha:{" "}
                          <strong className="font-mono">
                            {showPassword && canRevealPassword
                              ? currentRound.homologation_password
                              : "••••••••"}
                          </strong>
                        </span>
                        {canRevealPassword && (
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => setShowPassword((prev) => !prev)}
                              aria-label={showPassword ? "Ocultar senha" : "Revelar senha"}
                            >
                              {showPassword ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => {
                                navigator.clipboard.writeText(
                                  currentRound.homologation_password || "",
                                );
                                toast.success("Senha copiada!");
                              }}
                              aria-label="Copiar senha"
                            >
                              <Copy className="h-3 w-3" />
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Observações de entrega */}
                {currentRound.delivery_notes && (
                  <div className="rounded-md border bg-muted/20 p-2.5">
                    <span className="block text-[11px] font-medium text-muted-foreground">
                      Notas da Conversão
                    </span>
                    <p className="mt-1 whitespace-pre-wrap break-words text-foreground">
                      {currentRound.delivery_notes}
                    </p>
                  </div>
                )}

                {/* Links da Base / SharePoint / OneDrive */}
                {currentRound.artifacts.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-medium text-muted-foreground">
                      Links e Anexos da Rodada
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {currentRound.artifacts.map((art) => (
                        <Button
                          key={art.id}
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-9 gap-1.5 text-xs"
                          onClick={() => openConversionArtifact(art)}
                        >
                          <Link2 className="h-3.5 w-3.5 text-primary" />
                          <span className="max-w-[200px] truncate">{art.label}</span>
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Histórico de rodadas anteriores e timeline */}
            <Card>
              <CardHeader className="pb-2">
                <button
                  type="button"
                  onClick={() => setHistorySectionOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between text-left text-sm font-semibold"
                >
                  <span className="flex items-center gap-1.5">
                    <History className="h-4 w-4 text-primary" />
                    Histórico de Rodadas ({rounds.length}) & Notas ({posts.length + events.length})
                  </span>
                  {historySectionOpen ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
              </CardHeader>
              {historySectionOpen && (
                <CardContent className="max-h-96 space-y-2.5 overflow-y-auto text-xs">
                  {rounds.map((r) => (
                    <div key={r.id} className="space-y-1 rounded-md border p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">
                          Rodada #{r.round_number} · {r.scope_label}
                        </span>
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px]",
                            HOMOLOGATION_ROUND_STATUS_META[r.status].badgeClass,
                          )}
                        >
                          {HOMOLOGATION_ROUND_STATUS_META[r.status].label}
                        </Badge>
                      </div>
                      {r.review_summary_html && (
                        <div
                          className="prose prose-sm max-w-none break-words text-xs dark:prose-invert"
                          dangerouslySetInnerHTML={{
                            __html: DOMPurify.sanitize(r.review_summary_html),
                          }}
                        />
                      )}
                    </div>
                  ))}
                  {posts.slice(0, 5).map((p) => (
                    <div key={p.id} className="rounded-md border bg-muted/20 p-2">
                      <div className="flex justify-between text-[11px] text-muted-foreground">
                        <strong>{p.authorName}</strong>
                        <span>{format(p.createdAt, "dd/MM HH:mm")}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap break-words">{p.content}</p>
                    </div>
                  ))}
                </CardContent>
              )}
            </Card>
          </div>

          {/* COLUNA DIREITA: PARECER & VEREDITO */}
          <div className="space-y-4 lg:col-span-7">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-primary" />
                    Parecer de Homologação (Editor WYSIWYG com Ctrl+V de prints)
                  </span>
                  {isUploadingImage && (
                    <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Enviando print...
                    </span>
                  )}
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-4">
                {!canEditVerdict && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                    {!isCurrentRoundActionable
                      ? "Esta rodada já foi finalizada (somente leitura)."
                      : !canExecute
                        ? "Seu perfil possui acesso somente leitura na homologação."
                        : "Esta rodada está atribuída a outro implantador."}
                  </div>
                )}

                {/* Toolbar do editor */}
                {canEditVerdict && (
                  <div className="flex flex-wrap items-center gap-1 rounded-md border bg-muted/30 p-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 sm:h-8 sm:w-8"
                      onClick={() => formatDoc("bold")}
                      aria-label="Negrito"
                    >
                      <Bold className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 sm:h-8 sm:w-8"
                      onClick={() => formatDoc("italic")}
                      aria-label="Itálico"
                    >
                      <Italic className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 sm:h-8 sm:w-8"
                      onClick={() => formatDoc("underline")}
                      aria-label="Sublinhado"
                    >
                      <Underline className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 sm:h-8 sm:w-8"
                      onClick={() => formatDoc("insertUnorderedList")}
                      aria-label="Lista com marcadores"
                    >
                      <List className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-9 gap-1.5 text-xs sm:h-8"
                      onClick={() => imageInputRef.current?.click()}
                      disabled={isUploadingImage}
                    >
                      <ImageIcon className="h-4 w-4" />
                      Inserir Print
                    </Button>
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleImageFileChange}
                    />
                  </div>
                )}

                {/* Área editável */}
                <div
                  ref={editorRef}
                  contentEditable={canEditVerdict}
                  onPaste={canEditVerdict ? handlePaste : undefined}
                  onInput={() => setHasUnsavedDraft(true)}
                  data-placeholder="Descreva os testes realizados, divergências encontradas ou cole prints diretamente com Ctrl+V..."
                  className={cn(
                    "min-h-[180px] w-full rounded-md border bg-background p-3 text-base leading-relaxed focus:outline-none focus:ring-2 focus:ring-primary/40 sm:text-sm",
                    "empty:before:pointer-events-none empty:before:text-muted-foreground empty:before:content-[attr(data-placeholder)]",
                    !canEditVerdict && "cursor-not-allowed opacity-70",
                  )}
                />

                {/* Bloco opcional 1: Apontamentos por rotina & revalidação */}
                <div className="rounded-lg border">
                  <button
                    type="button"
                    onClick={() => setItemsSectionOpen((p) => !p)}
                    className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-semibold"
                  >
                    <span>
                      Apontamentos por Rotina ({newItems.length} novos
                      {previousOpenItems.length > 0
                        ? ` · ${previousOpenItems.length} de rodadas anteriores`
                        : ""}
                      )
                    </span>
                    {itemsSectionOpen ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>

                  {itemsSectionOpen && (
                    <div className="space-y-3 border-t p-3">
                      {/* Revalidação de itens de rodadas anteriores */}
                      {previousOpenItems.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-[11px] font-semibold text-muted-foreground">
                            Revalidar itens corrigidos/pendentes de rodadas anteriores:
                          </p>
                          {previousOpenItems.map((prevItem) => {
                            const currentRev = revalidations[prevItem.id];
                            const effectiveStatus =
                              currentRev?.status ||
                              (prevItem.status === "fixed" ? "validated" : "pending");
                            return (
                              <div
                                key={prevItem.id}
                                className="space-y-1.5 rounded-md border bg-muted/20 p-2 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <Badge variant="outline" className="mr-1.5 text-[10px]">
                                      R#{prevItem.roundNumber}
                                    </Badge>
                                    {prevItem.routine_name && (
                                      <strong className="mr-1">{prevItem.routine_name}:</strong>
                                    )}
                                    <span>{prevItem.description}</span>
                                  </div>
                                  {canEditVerdict && (
                                    <div className="flex gap-1">
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant={
                                          effectiveStatus === "validated"
                                            ? "default"
                                            : "outline"
                                        }
                                        className="h-7 px-2 text-[11px]"
                                        onClick={() =>
                                          setRevalidations((prev) => ({
                                            ...prev,
                                            [prevItem.id]: {
                                              status: "validated",
                                              resolution_note:
                                                prev[prevItem.id]?.resolution_note || "",
                                            },
                                          }))
                                        }
                                      >
                                        Validado
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant={
                                          effectiveStatus === "pending"
                                            ? "destructive"
                                            : "outline"
                                        }
                                        className="h-7 px-2 text-[11px]"
                                        onClick={() =>
                                          setRevalidations((prev) => ({
                                            ...prev,
                                            [prevItem.id]: {
                                              status: "pending",
                                              resolution_note:
                                                prev[prevItem.id]?.resolution_note || "",
                                            },
                                          }))
                                        }
                                      >
                                        Ainda Pendente
                                      </Button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Novos apontamentos */}
                      {newItems.length > 0 && (
                        <div className="space-y-1.5">
                          {newItems.map((it, idx) => (
                            <div
                              key={`${it.routine_name}-${idx}`}
                              className="flex items-start justify-between gap-2 rounded-md border bg-background px-2.5 py-2 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <span className="font-semibold">{it.routine_name}:</span>{" "}
                                <span className="break-words">{it.description}</span>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 shrink-0 text-destructive"
                                onClick={() =>
                                  setNewItems((prev) =>
                                    prev.filter((_, i) => i !== idx),
                                  )
                                }
                                aria-label="Remover apontamento"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}

                      {canEditVerdict && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                          <div className="sm:col-span-4">
                            <Input
                              value={routineName}
                              onChange={(e) => setRoutineName(e.target.value)}
                              placeholder="Rotina (ex.: Livros, Notas)"
                              className="h-10 text-base sm:h-9 sm:text-xs"
                            />
                          </div>
                          <div className="flex gap-1.5 sm:col-span-8">
                            <Input
                              value={routineDescription}
                              onChange={(e) => setRoutineDescription(e.target.value)}
                              placeholder="Descreva a divergência encontrada..."
                              className="h-10 flex-1 text-base sm:h-9 sm:text-xs"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-10 w-10 shrink-0 sm:h-9 sm:w-9"
                              onClick={handleAddRoutineItem}
                              aria-label="Adicionar apontamento"
                            >
                              <Plus className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Bloco opcional 2: Anexar .docx / .pdf ou link */}
                <div className="rounded-lg border">
                  <button
                    type="button"
                    onClick={() => setAttachmentsSectionOpen((p) => !p)}
                    className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-semibold"
                  >
                    <span>
                      Anexar Documento (.docx / .pdf) ou Link ({verdictArtifacts.length})
                    </span>
                    {attachmentsSectionOpen ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>

                  {attachmentsSectionOpen && (
                    <div className="space-y-3 border-t p-3">
                      {verdictArtifacts.length > 0 && (
                        <div className="space-y-1.5">
                          {verdictArtifacts.map((art, idx) => (
                            <div
                              key={`${art.url}-${idx}`}
                              className="flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs"
                            >
                              <span className="truncate font-medium">{art.label}</span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-destructive"
                                onClick={() =>
                                  setVerdictArtifacts((prev) =>
                                    prev.filter((_, i) => i !== idx),
                                  )
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}

                      {canEditVerdict && (
                        <div className="space-y-2">
                          <div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isUploadingDoc}
                              onClick={() => docInputRef.current?.click()}
                              className="h-10 gap-1.5 text-xs sm:h-9"
                            >
                              {isUploadingDoc ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Upload className="h-3.5 w-3.5" />
                              )}
                              Enviar .docx / .pdf (máx. 15 MB)
                            </Button>
                            <input
                              ref={docInputRef}
                              type="file"
                              accept=".docx,.pdf"
                              className="hidden"
                              onChange={handleDocFileChange}
                            />
                          </div>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                            <Input
                              value={linkLabel}
                              onChange={(e) => setLinkLabel(e.target.value)}
                              placeholder="Título do link (ex.: Planilha OneDrive)"
                              className="h-10 text-base sm:col-span-5 sm:h-9 sm:text-xs"
                            />
                            <div className="flex gap-1.5 sm:col-span-7">
                              <Input
                                value={linkUrl}
                                onChange={(e) => setLinkUrl(e.target.value)}
                                placeholder="https://..."
                                className="h-10 flex-1 text-base sm:h-9 sm:text-xs"
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-10 w-10 shrink-0 sm:h-9 sm:w-9"
                                onClick={handleAddExternalLink}
                                aria-label="Adicionar link"
                              >
                                <Plus className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Botões de veredito */}
                {canEditVerdict && (
                  <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row sm:flex-wrap sm:justify-end">
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={submitVerdict.isPending}
                      onClick={() => handleOpenVerdict("issues_found")}
                      className="h-11 gap-1.5 sm:h-9"
                    >
                      <AlertCircle className="h-4 w-4" />
                      Devolver com Inconsistências
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={submitVerdict.isPending}
                      onClick={() => handleOpenVerdict("partially_approved")}
                      className="h-11 gap-1.5 border-orange-300 text-orange-700 hover:bg-orange-50 dark:border-orange-800 dark:text-orange-300 dark:hover:bg-orange-950/30 sm:h-9"
                    >
                      <AlertTriangle className="h-4 w-4" />
                      Aprovar Parcialmente
                    </Button>
                    <Button
                      type="button"
                      disabled={submitVerdict.isPending}
                      onClick={() => handleOpenVerdict("approved")}
                      className="h-11 gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 sm:h-9"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Aprovar Total
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Modal de Confirmação do Veredito */}
      <Dialog
        open={Boolean(verdictDialog)}
        onOpenChange={(open) => !open && setVerdictDialog(null)}
      >
        <DialogContent className="w-[calc(100vw-1rem)] max-w-md">
          <DialogHeader>
            <DialogTitle>
              {verdictDialog === "approved"
                ? "Confirmar Aprovação Total?"
                : verdictDialog === "partially_approved"
                  ? "Confirmar Aprovação Parcial?"
                  : "Devolver com Inconsistências?"}
            </DialogTitle>
            <DialogDescription>
              {verdictDialog === "approved"
                ? "A base convertida será marcada como Adequada, a etapa de conversão concluída e o e-mail de aprovação disparado."
                : verdictDialog === "partially_approved"
                  ? "Informe o escopo aprovado e se o ambiente deve permanecer ativo enquanto a Conversão trata o restante."
                  : "A rodada será devolvida à equipe de Conversão com os apontamentos e e-mail automático."}
            </DialogDescription>
          </DialogHeader>

          {verdictDialog === "partially_approved" && (
            <div className="space-y-3 py-1">
              <div className="space-y-1.5">
                <Label htmlFor="approved-scope-notes" className="text-xs font-medium">
                  O que já está aprovado / liberado?
                </Label>
                <Textarea
                  id="approved-scope-notes"
                  value={approvedScopeNotes}
                  onChange={(e) => setApprovedScopeNotes(e.target.value)}
                  rows={3}
                  placeholder="Ex.: Cadastro de pessoas e livros de notas aprovados; pendente apenas acervo de procurações."
                  className="text-base sm:text-sm"
                />
              </div>
              <div className="flex items-center justify-between gap-3 rounded-md border p-2.5">
                <div className="text-xs">
                  <p className="font-medium">Manter ambiente de homologação ativo</p>
                  <p className="text-[11px] text-muted-foreground">
                    Permite continuar usando o ambiente enquanto as pendências restantes são ajustadas.
                  </p>
                </div>
                <Switch
                  checked={keepEnvironmentActive}
                  onCheckedChange={setKeepEnvironmentActive}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitVerdict.isPending}
              onClick={() => setVerdictDialog(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={submitVerdict.isPending}
              onClick={handleConfirmVerdict}
              className={cn(
                verdictDialog === "approved" &&
                  "bg-emerald-600 text-white hover:bg-emerald-700",
                verdictDialog === "issues_found" &&
                  "bg-destructive text-destructive-foreground hover:bg-destructive/90",
              )}
            >
              {submitVerdict.isPending && (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              )}
              Confirmar Envio
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação ao sair com rascunho não salvo */}
      <AlertDialog open={confirmLeaveOpen} onOpenChange={setConfirmLeaveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Descartar rascunho do parecer?</AlertDialogTitle>
            <AlertDialogDescription>
              Você tem alterações não enviadas no parecer desta rodada. Deseja sair mesmo assim?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmLeaveOpen(false);
                setHasUnsavedDraft(false);
                onBack();
              }}
            >
              Sair sem enviar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
