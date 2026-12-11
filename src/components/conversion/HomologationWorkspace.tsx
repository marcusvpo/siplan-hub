import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import DOMPurify from "dompurify";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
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
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Italic,
  List,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import {
  formatSentAgo,
  getHomologationRoundStatusView,
  openConversionArtifact,
  uploadHomologationDocument,
  useHomologationRounds,
} from "@/hooks/useHomologationRounds";
import { useConversionPosts } from "@/hooks/useConversionPosts";
import type {
  ConversionArtifactInput,
  ConversionArtifactKind,
  ConversionRoundItemStatus,
  HomologationVerdict,
  HomologationVerdictItemInput,
} from "@/integrations/supabase/types";
import {
  computeSafeDaysElapsed,
  formatConversionPersonName,
  formatDateOnlyPtBr,
  getHomologationDeadline,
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
  evidence_urls: string[];
}

type Revalidation = { status: "validated" | "pending"; resolution_note: string };

const ARTIFACT_KIND_LABEL: Record<ConversionArtifactKind, string> = {
  converted_base_link: "Base convertida",
  legacy_backup_link: "Backup do sistema legado",
  inconsistencies_doc: "Documento",
  evidence_link: "Link de evidência",
  other: "Arquivo",
};

const ITEM_STATUS_LABEL: Record<ConversionRoundItemStatus, { label: string; textClass: string }> = {
  pending: { label: "Não corrigido", textClass: "text-amber-700 dark:text-amber-400" },
  fixed: { label: "Corrigido pela Conversão", textClass: "text-blue-700 dark:text-blue-400" },
  validated: { label: "Validado", textClass: "text-emerald-700 dark:text-emerald-400" },
};

const VERDICT_OPTIONS: ReadonlyArray<{
  value: HomologationVerdict;
  title: string;
  hint: string;
  activeClass: string;
}> = [
  {
    value: "approved",
    title: "Aprovar · pronta p/ virada",
    hint: "Base validada. Conclui a conversão.",
    activeClass: "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30",
  },
  {
    value: "partially_approved",
    title: "Aprovar parcialmente",
    hint: "Parte liberada (ex.: um módulo); o restante volta para ajustes.",
    activeClass: "border-amber-500 bg-amber-50 dark:bg-amber-950/30",
  },
  {
    value: "issues_found",
    title: "Devolver para ajustes",
    hint: "Volta para a Conversão com os apontamentos.",
    activeClass: "border-red-500 bg-red-50 dark:bg-red-950/30",
  },
];

const VERDICT_CONFIRM_COPY: Record<HomologationVerdict, { title: string; description: string }> = {
  approved: {
    title: "Aprovar · pronta p/ virada?",
    description:
      "A conversão será concluída, o projeto marcado como Adequado e o e-mail de aprovação enviado.",
  },
  partially_approved: {
    title: "Aprovar parcialmente?",
    description:
      "O escopo aprovado fica registrado e a rodada volta para a Conversão ajustar o restante. O e-mail é enviado.",
  },
  issues_found: {
    title: "Devolver para ajustes?",
    description: "A rodada volta para a Conversão com os apontamentos. O e-mail é enviado.",
  },
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function extractPlainTextFromHtml(html: string): string {
  if (!html) return "";
  const div = document.createElement("div");
  div.innerHTML = DOMPurify.sanitize(html);
  return (div.textContent || div.innerText || "")
    .replace(/\u200B/g, "")
    .replace(/\u00A0/g, " ")
    .trim();
}

/** Só gera href para http(s); endereço sem protocolo vira http://. Outros esquemas não viram link. */
function toSafeHref(raw: string | null | undefined): string | null {
  const value = (raw || "").trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(value)) return null;
  return `http://${value}`;
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

function getClipboardImages(clipboard: DataTransfer | null): File[] {
  if (!clipboard) return [];
  const files: File[] = [];
  if (clipboard.files?.length) {
    for (let i = 0; i < clipboard.files.length; i++) {
      if (clipboard.files[i].type.startsWith("image/")) files.push(clipboard.files[i]);
    }
  } else if (clipboard.items?.length) {
    for (let i = 0; i < clipboard.items.length; i++) {
      const entry = clipboard.items[i];
      if (entry.kind === "file" && entry.type.startsWith("image/")) {
        const file = entry.getAsFile();
        if (file) files.push(file);
      }
    }
  }
  return files;
}

async function copyToClipboard(value: string, successMessage: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(successMessage);
  } catch {
    toast.error("Não foi possível copiar. Selecione e copie manualmente.");
  }
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return format(date, "dd/MM HH:mm");
}

function WorkspaceSection({
  title,
  description,
  aside,
  children,
}: {
  title: string;
  description?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-xl border bg-card">
      <header className="flex items-start justify-between gap-2 border-b px-3 py-2.5">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{title}</h3>
          {description ? (
            <p className="mt-0.5 text-[11px] text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {aside ? <div className="shrink-0">{aside}</div> : null}
      </header>
      <div className="min-w-0 space-y-3 p-3 text-xs">{children}</div>
    </section>
  );
}

function EvidenceThumbs({
  urls,
  onRemove,
}: {
  urls: string[];
  onRemove?: (index: number) => void;
}) {
  const safe = urls.filter(isHttpUrl);
  if (safe.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {safe.map((url, idx) => (
        <div key={`${url}-${idx}`} className="relative">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="block h-14 w-20 overflow-hidden rounded-md border bg-muted/30"
            title="Abrir print"
          >
            <img src={url} alt={`Evidência ${idx + 1}`} className="h-full w-full object-cover" />
          </a>
          {onRemove && (
            <button
              type="button"
              onClick={() => onRemove(idx)}
              className="absolute -right-1.5 -top-1.5 rounded-full border bg-background p-0.5 text-muted-foreground hover:text-destructive"
              aria-label={`Remover print ${idx + 1}`}
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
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

  const editorRef = useRef<HTMLDivElement>(null);
  const summaryImageInputRef = useRef<HTMLInputElement>(null);
  const evidenceInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  const [hasUnsavedDraft, setHasUnsavedDraft] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [confirmReleaseOpen, setConfirmReleaseOpen] = useState(false);
  const [confirmVerdictOpen, setConfirmVerdictOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState<boolean | null>(null);

  // (c) Revalidação de apontamentos anteriores
  const [revalidations, setRevalidations] = useState<Record<string, Revalidation>>({});

  // (d) Apontamentos desta rodada
  const [newItems, setNewItems] = useState<DraftRoutineItem[]>([]);
  const [routineName, setRoutineName] = useState("");
  const [routineDescription, setRoutineDescription] = useState("");
  const [draftEvidence, setDraftEvidence] = useState<string[]>([]);

  // (e) Parecer
  const [verdict, setVerdict] = useState<HomologationVerdict | null>(null);
  const [summaryHasContent, setSummaryHasContent] = useState(false);
  const [approvedScopeNotes, setApprovedScopeNotes] = useState("");
  const [keepEnvironmentActive, setKeepEnvironmentActive] = useState(false);
  const [verdictArtifacts, setVerdictArtifacts] = useState<ConversionArtifactInput[]>([]);
  const [linkLabel, setLinkLabel] = useState("");
  const [linkUrl, setLinkUrl] = useState("");

  // Reset ao trocar de projeto/rodada
  useEffect(() => {
    if (editorRef.current) editorRef.current.innerHTML = "";
    setHasUnsavedDraft(false);
    setShowPassword(false);
    setRevalidations({});
    setNewItems([]);
    setRoutineName("");
    setRoutineDescription("");
    setDraftEvidence([]);
    setVerdict(null);
    setSummaryHasContent(false);
    setApprovedScopeNotes("");
    setKeepEnvironmentActive(false);
    setVerdictArtifacts([]);
    setLinkLabel("");
    setLinkUrl("");
    setConfirmVerdictOpen(false);
    setHistoryOpen(null);
  }, [item.id, currentRound?.id]);

  const roundStatus = currentRound?.status ?? null;
  const isAssignedToMe =
    Boolean(currentUserId) && currentRound?.assigned_analyst_id === currentUserId;
  const isCurrentRoundOpen =
    roundStatus === "awaiting_homologation" || roundStatus === "in_review";

  // Parecer só depois de assumir (status "Homologando"), pelo responsável ou admin.
  const canEditVerdict =
    canExecute && roundStatus === "in_review" && (isAssignedToMe || isAdmin);
  const canAssume =
    canExecute &&
    roundStatus === "awaiting_homologation" &&
    (!currentRound?.assigned_analyst_id || isAssignedToMe || isAdmin);
  const canRelease = canExecute && roundStatus === "in_review" && (isAssignedToMe || isAdmin);
  const canRevealPassword = canExecute || isAdmin;

  // Apontamentos ainda abertos (não corrigidos ou corrigidos aguardando revalidação)
  const openItems = useMemo(
    () =>
      rounds.flatMap((round) =>
        round.items
          .filter((it) => it.status === "fixed" || it.status === "pending")
          .map((it) => ({ ...it, roundNumber: round.round_number })),
      ),
    [rounds],
  );

  const reviewedRounds = useMemo(
    () =>
      rounds.filter(
        (round) => round.status !== "awaiting_homologation" && round.status !== "in_review",
      ),
    [rounds],
  );

  const isHistoryOpen = historyOpen ?? !isCurrentRoundOpen;
  const isDirty =
    hasUnsavedDraft || routineDescription.trim().length > 0 || draftEvidence.length > 0;

  const assignedName = formatConversionPersonName(
    currentRound?.assigned_analyst_name || item.homologationAnalystName,
  );
  const sentByName =
    formatConversionPersonName(currentRound?.sent_by_name || item.assignedToName) || "Conversão";
  const sentDays = computeSafeDaysElapsed(currentRound?.sent_at || item.homologationSentAt);
  const deadline = getHomologationDeadline(item.deploymentDate);
  const roundView = currentRound ? getHomologationRoundStatusView(currentRound.status) : null;
  const portalHref = toSafeHref(currentRound?.portal_url);

  const handleRequestBack = () => {
    if (isDirty) setConfirmLeaveOpen(true);
    else onBack();
  };

  const handleAssume = async () => {
    if (!currentRound || !canAssume || assumeRound.isPending) return;
    try {
      await assumeRound.mutateAsync(currentRound.id);
    } catch {
      // Toast já exibido pelo hook.
    }
  };

  const handleConfirmRelease = async () => {
    if (!currentRound || !canRelease) return;
    try {
      await releaseRound.mutateAsync(currentRound.id);
      setConfirmReleaseOpen(false);
      setHasUnsavedDraft(false);
      onBack();
    } catch {
      setConfirmReleaseOpen(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Uploads de prints (fluxo existente: bucket conversion-posts)
  // ---------------------------------------------------------------------------
  const uploadImage = async (file: File): Promise<string | null> => {
    if (!file.type.startsWith("image/")) {
      toast.error("Envie apenas imagens (PNG, JPG, WebP ou GIF).");
      return null;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error("Imagem acima de 5 MB. Reduza o tamanho antes de enviar.");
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
        .upload(filePath, file, { contentType: file.type || "image/png", upsert: false });
      if (error) throw error;
      const { data } = supabase.storage.from("conversion-posts").getPublicUrl(filePath);
      return data.publicUrl;
    } catch (err) {
      console.error("Error uploading homologation print:", err);
      toast.error("Erro ao enviar imagem.");
      return null;
    } finally {
      setIsUploadingImage(false);
    }
  };

  const addEvidenceFiles = async (files: File[]) => {
    for (const file of files) {
      const url = await uploadImage(file);
      if (url) {
        setDraftEvidence((prev) => [...prev, url]);
        setHasUnsavedDraft(true);
      }
    }
  };

  const handleDescriptionPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = getClipboardImages(e.clipboardData);
    if (files.length === 0) return;
    e.preventDefault();
    void addEvidenceFiles(files);
  };

  const handleEvidenceFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length > 0) await addEvidenceFiles(files);
  };

  const syncSummaryState = () => {
    const rawHtml = editorRef.current?.innerHTML || "";
    setSummaryHasContent(Boolean(extractPlainTextFromHtml(rawHtml)) || /<img\b/i.test(rawHtml));
    setHasUnsavedDraft(true);
  };

  const insertHtmlAtCursor = (html: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    const sel = window.getSelection();
    let range: Range | null = null;
    if (sel && sel.rangeCount > 0) {
      const activeRange = sel.getRangeAt(0);
      if (editor.contains(activeRange.commonAncestorContainer)) range = activeRange;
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
    while ((node = temp.firstChild)) lastNode = frag.appendChild(node);
    range.insertNode(frag);
    if (lastNode) {
      const nextRange = range.cloneRange();
      nextRange.setStartAfter(lastNode);
      nextRange.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(nextRange);
    }
    syncSummaryState();
  };

  const insertSummaryImage = async (file: File) => {
    const url = await uploadImage(file);
    if (url) {
      insertHtmlAtCursor(
        `<img src="${encodeURI(url)}" class="max-w-full my-2 rounded border" alt="Print de evidência" />`,
      );
    }
  };

  const handleSummaryPaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const files = getClipboardImages(e.clipboardData);
    if (files.length === 0) return;
    e.preventDefault();
    for (const file of files) await insertSummaryImage(file);
  };

  const handleSummaryImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) await insertSummaryImage(file);
  };

  const formatDoc = (cmd: string) => {
    document.execCommand(cmd, false, "");
    editorRef.current?.focus();
    syncSummaryState();
  };

  const handleDocFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsUploadingDoc(true);
    const artifact = await uploadHomologationDocument(file, item.projectId, "inconsistencies_doc");
    setIsUploadingDoc(false);
    if (artifact) {
      setVerdictArtifacts((prev) => [...prev, artifact]);
      setHasUnsavedDraft(true);
      toast.success(`Arquivo "${file.name}" anexado.`);
    }
  };

  const handleAddExternalLink = () => {
    const label = linkLabel.trim();
    const url = linkUrl.trim();
    if (!label || !url) {
      toast.error("Informe o título e a URL do link.");
      return;
    }
    if (!isHttpUrl(url)) {
      toast.error("A URL deve começar com http:// ou https://.");
      return;
    }
    setVerdictArtifacts((prev) => [...prev, { kind: "evidence_link", label, url }]);
    setLinkLabel("");
    setLinkUrl("");
    setHasUnsavedDraft(true);
  };

  const handleAddRoutineItem = () => {
    if (!routineDescription.trim()) {
      toast.error("Descreva o apontamento.");
      return;
    }
    setNewItems((prev) => [
      ...prev,
      {
        routine_name: routineName.trim() || "Geral",
        description: routineDescription.trim(),
        evidence_urls: draftEvidence,
      },
    ]);
    setRoutineName("");
    setRoutineDescription("");
    setDraftEvidence([]);
    setHasUnsavedDraft(true);
  };

  const toggleRevalidation = (itemId: string, status: Revalidation["status"]) => {
    setRevalidations((prev) => {
      const next = { ...prev };
      if (next[itemId]?.status === status) delete next[itemId];
      else next[itemId] = { status, resolution_note: prev[itemId]?.resolution_note || "" };
      return next;
    });
    setHasUnsavedDraft(true);
  };

  // Itens que continuarão em aberto após o parecer (bloqueiam a aprovação total).
  const stillPendingCount = openItems.filter((it) => {
    const rev = revalidations[it.id];
    return rev ? rev.status === "pending" : it.status === "pending";
  }).length;
  const reopenedCount = Object.values(revalidations).filter((r) => r.status === "pending").length;
  const validatedCount = Object.values(revalidations).filter((r) => r.status === "validated").length;

  const getVerdictBlocker = (): string | null => {
    if (!verdict) return "Escolha uma opção de parecer.";
    if (routineDescription.trim() || draftEvidence.length > 0) {
      return "Há um apontamento preenchido e não adicionado. Clique em “Adicionar apontamento” ou limpe o formulário.";
    }
    if (verdict === "approved") {
      if (newItems.length > 0) {
        return "Há apontamentos nesta rodada. Use “Aprovar parcialmente” ou “Devolver para ajustes”.";
      }
      if (stillPendingCount > 0) {
        return `${stillPendingCount} apontamento(s) continuam em aberto. Valide-os ou use “Aprovar parcialmente”.`;
      }
      return null;
    }
    if (!summaryHasContent && newItems.length === 0 && reopenedCount === 0) {
      return "Escreva o resumo ou registre ao menos um apontamento.";
    }
    return null;
  };

  const handleOpenVerdict = () => {
    const blocker = getVerdictBlocker();
    if (blocker) {
      toast.error(blocker);
      return;
    }
    setConfirmVerdictOpen(true);
  };

  const handleConfirmVerdict = async () => {
    if (!currentRound || !verdict || submitVerdict.isPending) return;

    const sanitizedHtml = DOMPurify.sanitize(editorRef.current?.innerHTML || "");
    const plainText = extractPlainTextFromHtml(sanitizedHtml);
    const fallbackText =
      verdict === "approved"
        ? "Homologação aprovada sem ressalvas."
        : verdict === "partially_approved"
          ? "Homologação aprovada parcialmente."
          : "Inconsistências apontadas nos itens abaixo.";
    const effectiveHtml =
      plainText || /<img\b/i.test(sanitizedHtml) ? sanitizedHtml : `<p>${fallbackText}</p>`;
    const effectiveText = plainText || fallbackText;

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
        evidence_urls: it.evidence_urls,
      });
    });

    // A RPC exige ao menos uma pendência para "Devolver para ajustes".
    if (verdict === "issues_found" && newItems.length === 0 && stillPendingCount === 0) {
      payloadItems.push({
        routine_name: "Parecer geral",
        description: effectiveText.slice(0, 500),
        evidence_urls: [],
      });
    }

    try {
      await submitVerdict.mutateAsync({
        p_round_id: currentRound.id,
        p_verdict: verdict,
        p_review_summary_html: effectiveHtml,
        p_review_summary_text: effectiveText,
        p_keep_environment_active: verdict === "approved" ? false : keepEnvironmentActive,
        p_approved_scope_notes:
          verdict === "partially_approved" ? approvedScopeNotes.trim() || null : null,
        p_items: payloadItems,
        p_artifacts: verdictArtifacts,
        p_finalize_queue: verdict === "approved",
      });
      setHasUnsavedDraft(false);
      setConfirmVerdictOpen(false);
      onBack();
    } catch {
      // Toast já exibido pelo hook.
    }
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  const readOnlyNotice = (() => {
    if (!currentRound || canEditVerdict) return null;
    if (!isCurrentRoundOpen) {
      return `Rodada encerrada (${roundView?.label ?? ""}). Somente consulta.`;
    }
    if (!canExecute) return "Seu perfil tem acesso somente de consulta à homologação.";
    if (roundStatus === "awaiting_homologation") {
      if (canAssume) {
        return "Assuma a rodada para registrar apontamentos e emitir o parecer.";
      }
      return `Rodada direcionada a ${assignedName || "outro implantador"}.`;
    }
    return `Em homologação com ${assignedName || "outro implantador"}. Somente consulta.`;
  })();

  const verdictBlocker = canEditVerdict ? getVerdictBlocker() : null;

  return (
    <div className="min-w-0 space-y-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-2 border-b pb-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleRequestBack}
            className="h-10 w-10 shrink-0 sm:h-8 sm:w-8"
            aria-label="Voltar para a lista"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <h2 className="break-words text-base font-semibold sm:text-lg">
              {currentRound
                ? `Rodada #${currentRound.round_number} · ${item.clientName || "Cartório"}`
                : item.clientName || "Homologação"}
            </h2>
            {currentRound && (
              <p className="text-[11px] text-muted-foreground">
                Enviada por {sentByName} {formatSentAgo(sentDays)} ·{" "}
                <span className={deadline.textClass}>
                  {deadline.deadline ? `prazo ${deadline.label}` : "sem data de implantação"}
                </span>
              </p>
            )}
            <p className="break-words text-[11px] text-muted-foreground">
              {[
                currentRound?.scope_label,
                item.systemType
                  ? `${item.systemType}${
                      currentRound?.legacy_system || item.legacySystem
                        ? ` ← ${currentRound?.legacy_system || item.legacySystem}`
                        : ""
                    }`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pl-12 sm:pl-0">
          {roundView && (
            <Badge variant="outline" className={cn("text-[11px] font-medium", roundView.badgeClass)}>
              {roundView.label}
            </Badge>
          )}
          {canRelease && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={releaseRound.isPending}
              onClick={() => setConfirmReleaseOpen(true)}
              className="h-10 text-xs sm:h-8"
            >
              Liberar para a fila
            </Button>
          )}
          {canAssume && (
            <Button
              type="button"
              size="sm"
              disabled={assumeRound.isPending}
              onClick={handleAssume}
              className="h-10 text-xs sm:h-8"
            >
              {assumeRound.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Assumir
            </Button>
          )}
        </div>
      </div>

      {roundsLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : !currentRound ? (
        <div className="rounded-xl border border-dashed bg-muted/20 px-4 py-10 text-center text-xs text-muted-foreground">
          Nenhuma rodada registrada para este item. Peça à Conversão para enviar a base pelo HUB
          (Enviar p/ homologação).
        </div>
      ) : (
        <>
          {readOnlyNotice && (
            <div className="rounded-xl border border-l-[3px] border-l-amber-500 bg-card px-3 py-2 text-xs text-muted-foreground">
              {readOnlyNotice}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Coluna de contexto: (a) acesso e (b) base */}
            <div className="min-w-0 space-y-4 lg:col-span-5">
              <WorkspaceSection title="Acesso ao ambiente">
                {portalHref || currentRound.portal_url ? (
                  <div className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground">URL</span>
                    <div className="flex min-w-0 items-center gap-1">
                      {portalHref ? (
                        <a
                          href={portalHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-w-0 flex-1 items-center gap-1 font-medium text-primary hover:underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{currentRound.portal_url}</span>
                        </a>
                      ) : (
                        <span className="min-w-0 flex-1 truncate font-medium">
                          {currentRound.portal_url}
                        </span>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-10 w-10 shrink-0 sm:h-8 sm:w-8"
                        onClick={() => copyToClipboard(currentRound.portal_url || "", "URL copiada.")}
                        aria-label="Copiar URL"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ) : null}

                {currentRound.homologation_username && (
                  <div className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground">Usuário</span>
                    <div className="flex min-w-0 items-center gap-1">
                      <span className="min-w-0 flex-1 truncate font-mono font-medium">
                        {currentRound.homologation_username}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-10 w-10 shrink-0 sm:h-8 sm:w-8"
                        onClick={() =>
                          copyToClipboard(currentRound.homologation_username || "", "Usuário copiado.")
                        }
                        aria-label="Copiar usuário"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}

                {currentRound.homologation_password && (
                  <div className="space-y-0.5">
                    <span className="text-[11px] text-muted-foreground">Senha</span>
                    <div className="flex min-w-0 items-center gap-1">
                      <span className="min-w-0 flex-1 truncate font-mono font-medium">
                        {showPassword && canRevealPassword
                          ? currentRound.homologation_password
                          : "••••••••"}
                      </span>
                      {canRevealPassword && (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-10 w-10 shrink-0 sm:h-8 sm:w-8"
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
                            className="h-10 w-10 shrink-0 sm:h-8 sm:w-8"
                            onClick={() =>
                              copyToClipboard(currentRound.homologation_password || "", "Senha copiada.")
                            }
                            aria-label="Copiar senha"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {!currentRound.portal_url &&
                  !currentRound.homologation_username &&
                  !currentRound.homologation_password && (
                    <p className="text-muted-foreground">
                      A Conversão não informou dados de acesso nesta rodada.
                    </p>
                  )}

                <div className="grid grid-cols-2 gap-2 border-t pt-2.5">
                  <div className="min-w-0">
                    <span className="text-[11px] text-muted-foreground">Nº Chamado</span>
                    <div className="truncate font-medium">
                      {currentRound.ellevo_os_number || item.ticketNumber ? (
                        <EllevoTicketLink
                          ticketNumber={currentRound.ellevo_os_number || item.ticketNumber || ""}
                        />
                      ) : (
                        "—"
                      )}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] text-muted-foreground">Implantação (Fase 1)</span>
                    <p className="font-medium">{formatDateOnlyPtBr(item.deploymentDate)}</p>
                  </div>
                </div>

                {currentRound.delivery_notes && (
                  <div className="border-t pt-2.5">
                    <span className="text-[11px] text-muted-foreground">Observações da Conversão</span>
                    <p className="mt-0.5 whitespace-pre-wrap break-words">
                      {currentRound.delivery_notes}
                    </p>
                  </div>
                )}
              </WorkspaceSection>

              <WorkspaceSection title="Base e arquivos">
                {currentRound.artifacts.length === 0 ? (
                  <p className="text-muted-foreground">Nenhum arquivo ou link nesta rodada.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {currentRound.artifacts.map((art) => (
                      <li key={art.id}>
                        <button
                          type="button"
                          onClick={() => openConversionArtifact(art)}
                          className="flex min-h-10 w-full min-w-0 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left hover:bg-muted/40 sm:min-h-8"
                        >
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{art.label}</span>
                            <span className="block text-[11px] text-muted-foreground">
                              {ARTIFACT_KIND_LABEL[art.kind] ?? "Arquivo"}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </WorkspaceSection>
            </div>

            {/* Coluna de trabalho: (c) revalidar, (d) apontamentos, (e) parecer */}
            <div className="min-w-0 space-y-4 lg:col-span-7">
              {openItems.length > 0 && (
                <WorkspaceSection
                  title={canEditVerdict ? "Itens a revalidar" : "Apontamentos em aberto"}
                  description={
                    canEditVerdict
                      ? "Apontamentos de rodadas anteriores. Ao aprovar, os corrigidos que não forem reabertos são validados."
                      : undefined
                  }
                  aside={
                    canEditVerdict ? (
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {validatedCount + reopenedCount}/{openItems.length} revisados
                      </span>
                    ) : null
                  }
                >
                  <ul className="space-y-2">
                    {openItems.map((prevItem) => {
                      const rev = revalidations[prevItem.id];
                      const statusMeta = ITEM_STATUS_LABEL[prevItem.status];
                      return (
                        <li key={prevItem.id} className="space-y-1.5 rounded-lg border p-2.5">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] text-muted-foreground">
                                R#{prevItem.roundNumber}
                                {prevItem.routine_name ? ` · ${prevItem.routine_name}` : ""} ·{" "}
                                <span className={statusMeta.textClass}>{statusMeta.label}</span>
                              </p>
                              <p className="break-words">{prevItem.description}</p>
                            </div>
                            {canEditVerdict && (
                              <div className="flex shrink-0 gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={rev?.status === "validated" ? "default" : "outline"}
                                  className={cn(
                                    "h-10 px-2.5 text-xs sm:h-8",
                                    rev?.status === "validated" &&
                                      "bg-emerald-600 text-white hover:bg-emerald-700",
                                  )}
                                  aria-pressed={rev?.status === "validated"}
                                  onClick={() => toggleRevalidation(prevItem.id, "validated")}
                                >
                                  {rev?.status === "validated" ? "Validado" : "Validar"}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={rev?.status === "pending" ? "destructive" : "outline"}
                                  className="h-10 px-2.5 text-xs sm:h-8"
                                  aria-pressed={rev?.status === "pending"}
                                  onClick={() => toggleRevalidation(prevItem.id, "pending")}
                                >
                                  {rev?.status === "pending" ? "Reaberto" : "Reabrir"}
                                </Button>
                              </div>
                            )}
                          </div>
                          <EvidenceThumbs urls={prevItem.evidence_urls || []} />
                          {canEditVerdict && rev?.status === "pending" && (
                            <Input
                              value={rev.resolution_note}
                              onChange={(e) =>
                                setRevalidations((prev) => ({
                                  ...prev,
                                  [prevItem.id]: { status: "pending", resolution_note: e.target.value },
                                }))
                              }
                              placeholder="O que ainda está errado? (opcional)"
                              className="h-10 text-base sm:h-8 sm:text-xs"
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </WorkspaceSection>
              )}

              {canEditVerdict && (
                <WorkspaceSection
                  title="Apontamentos desta rodada"
                  description="Um por rotina: o que diverge entre a origem e o Orion, com prints."
                  aside={
                    <span className="text-[11px] tabular-nums text-muted-foreground">
                      {newItems.length}
                    </span>
                  }
                >
                  {newItems.length > 0 && (
                    <ul className="space-y-1.5">
                      {newItems.map((it, idx) => (
                        <li
                          key={`${it.routine_name}-${idx}`}
                          className="flex items-start gap-2 rounded-lg border px-2.5 py-2"
                        >
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <p className="break-words">
                              <span className="font-semibold">{it.routine_name}:</span>{" "}
                              {it.description}
                            </p>
                            <EvidenceThumbs urls={it.evidence_urls} />
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-10 w-10 shrink-0 text-muted-foreground hover:text-destructive sm:h-8 sm:w-8"
                            onClick={() => setNewItems((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label="Remover apontamento"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="space-y-2 rounded-lg bg-muted/20 p-2.5">
                    <Input
                      value={routineName}
                      onChange={(e) => setRoutineName(e.target.value)}
                      placeholder="Rotina / módulo (ex.: Firmas, Notas, Livros)"
                      className="h-10 text-base sm:h-8 sm:text-xs"
                    />
                    <Textarea
                      value={routineDescription}
                      onChange={(e) => setRoutineDescription(e.target.value)}
                      onPaste={handleDescriptionPaste}
                      rows={3}
                      placeholder="O que está divergente? Cole os prints aqui (Ctrl+V): origem SQL e tela do Orion."
                      className="min-h-[72px] text-base sm:text-xs"
                    />
                    <EvidenceThumbs
                      urls={draftEvidence}
                      onRemove={(index) =>
                        setDraftEvidence((prev) => prev.filter((_, i) => i !== index))
                      }
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isUploadingImage}
                        onClick={() => evidenceInputRef.current?.click()}
                        className="h-10 gap-1.5 text-xs sm:h-8"
                      >
                        {isUploadingImage ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ImageIcon className="h-3.5 w-3.5" />
                        )}
                        Anexar print
                      </Button>
                      <input
                        ref={evidenceInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={handleEvidenceFileChange}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isUploadingImage || !routineDescription.trim()}
                        onClick={handleAddRoutineItem}
                        className="h-10 gap-1.5 text-xs sm:h-8"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Adicionar apontamento
                      </Button>
                    </div>
                  </div>
                </WorkspaceSection>
              )}

              {canEditVerdict && (
                <WorkspaceSection title="Parecer">
                  <div role="radiogroup" aria-label="Parecer" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {VERDICT_OPTIONS.map((option) => {
                      const selected = verdict === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => {
                            setVerdict(option.value);
                            setHasUnsavedDraft(true);
                          }}
                          className={cn(
                            "min-h-10 rounded-lg border p-2.5 text-left transition-colors hover:bg-muted/40",
                            selected && option.activeClass,
                          )}
                        >
                          <span className="block text-xs font-semibold">{option.title}</span>
                          <span className="mt-0.5 block text-[11px] text-muted-foreground">
                            {option.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <Label className="text-xs font-medium">Resumo</Label>
                      <div className="flex items-center gap-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-10 w-10 sm:h-8 sm:w-8"
                          onClick={() => formatDoc("bold")}
                          aria-label="Negrito"
                        >
                          <Bold className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-10 w-10 sm:h-8 sm:w-8"
                          onClick={() => formatDoc("italic")}
                          aria-label="Itálico"
                        >
                          <Italic className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-10 w-10 sm:h-8 sm:w-8"
                          onClick={() => formatDoc("insertUnorderedList")}
                          aria-label="Lista com marcadores"
                        >
                          <List className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-10 w-10 sm:h-8 sm:w-8"
                          disabled={isUploadingImage}
                          onClick={() => summaryImageInputRef.current?.click()}
                          aria-label="Inserir print no resumo"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                        </Button>
                        <input
                          ref={summaryImageInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleSummaryImageChange}
                        />
                      </div>
                    </div>
                    <div
                      ref={editorRef}
                      contentEditable
                      role="textbox"
                      aria-multiline="true"
                      aria-label="Resumo do parecer"
                      onPaste={handleSummaryPaste}
                      onInput={syncSummaryState}
                      data-placeholder="O que foi testado e o resultado. Pode colar prints (Ctrl+V)."
                      className={cn(
                        "min-h-[120px] w-full rounded-lg border bg-background p-2.5 text-base leading-relaxed focus:outline-none focus:ring-2 focus:ring-ring sm:text-xs",
                        "empty:before:pointer-events-none empty:before:text-muted-foreground empty:before:content-[attr(data-placeholder)]",
                      )}
                    />
                  </div>

                  {verdict === "partially_approved" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="approved-scope-notes" className="text-xs font-medium">
                        O que já está aprovado?
                      </Label>
                      <Textarea
                        id="approved-scope-notes"
                        value={approvedScopeNotes}
                        onChange={(e) => {
                          setApprovedScopeNotes(e.target.value);
                          setHasUnsavedDraft(true);
                        }}
                        rows={2}
                        placeholder="Ex.: Firmas aprovado; Notas com ajustes pendentes."
                        className="text-base sm:text-xs"
                      />
                    </div>
                  )}

                  {(verdict === "partially_approved" || verdict === "issues_found") && (
                    <label className="flex cursor-pointer items-start gap-2 rounded-lg border p-2.5">
                      <Checkbox
                        checked={keepEnvironmentActive}
                        onCheckedChange={(checked) => {
                          setKeepEnvironmentActive(checked === true);
                          setHasUnsavedDraft(true);
                        }}
                        className="mt-0.5"
                      />
                      <span>
                        <span className="block font-medium">Manter ambiente ativo</span>
                        <span className="block text-[11px] text-muted-foreground">
                          O ambiente de homologação fica congelado para a próxima rodada.
                        </span>
                      </span>
                    </label>
                  )}

                  {/* Anexos opcionais do parecer */}
                  <div className="rounded-lg border">
                    <button
                      type="button"
                      onClick={() => setAttachmentsOpen((prev) => !prev)}
                      className="flex min-h-10 w-full items-center justify-between px-2.5 py-2 text-left text-xs font-medium sm:min-h-8"
                      aria-expanded={attachmentsOpen}
                    >
                      <span>Anexar documento ou link ({verdictArtifacts.length})</span>
                      {attachmentsOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                    {attachmentsOpen && (
                      <div className="space-y-2 border-t p-2.5">
                        {verdictArtifacts.map((art, idx) => (
                          <div
                            key={`${art.url}-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-md border px-2.5 py-1"
                          >
                            <span className="min-w-0 truncate font-medium">{art.label}</span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-10 w-10 shrink-0 text-muted-foreground hover:text-destructive sm:h-8 sm:w-8"
                              onClick={() =>
                                setVerdictArtifacts((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label={`Remover anexo ${art.label}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ))}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isUploadingDoc}
                          onClick={() => docInputRef.current?.click()}
                          className="h-10 gap-1.5 text-xs sm:h-8"
                        >
                          {isUploadingDoc ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          Enviar .docx / .pdf (até 15 MB)
                        </Button>
                        <input
                          ref={docInputRef}
                          type="file"
                          accept=".docx,.pdf"
                          className="hidden"
                          onChange={handleDocFileChange}
                        />
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                          <Input
                            value={linkLabel}
                            onChange={(e) => setLinkLabel(e.target.value)}
                            placeholder="Título (ex.: Planilha OneDrive)"
                            className="h-10 text-base sm:h-8 sm:text-xs"
                          />
                          <div className="flex gap-1.5">
                            <Input
                              value={linkUrl}
                              onChange={(e) => setLinkUrl(e.target.value)}
                              placeholder="https://..."
                              className="h-10 min-w-0 flex-1 text-base sm:h-8 sm:text-xs"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-10 w-10 shrink-0 sm:h-8 sm:w-8"
                              onClick={handleAddExternalLink}
                              aria-label="Adicionar link"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-[11px] text-muted-foreground">
                      {verdictBlocker && verdict ? (
                        <span className="text-amber-700 dark:text-amber-400">{verdictBlocker}</span>
                      ) : (
                        "O e-mail para a Conversão é enviado automaticamente."
                      )}
                    </p>
                    <Button
                      type="button"
                      disabled={!verdict || submitVerdict.isPending || isUploadingImage}
                      onClick={handleOpenVerdict}
                      className="h-10 text-xs sm:h-8"
                    >
                      Enviar parecer
                    </Button>
                  </div>
                </WorkspaceSection>
              )}
            </div>
          </div>

          {/* Rodadas anteriores e notas */}
          {(reviewedRounds.length > 0 || posts.length > 0) && (
            <section className="min-w-0 rounded-xl border bg-card">
              <button
                type="button"
                onClick={() => setHistoryOpen(!isHistoryOpen)}
                className="flex min-h-10 w-full items-center justify-between px-3 py-2.5 text-left text-sm font-semibold"
                aria-expanded={isHistoryOpen}
              >
                <span>
                  Rodadas anteriores ({reviewedRounds.length})
                  {posts.length > 0 ? ` · notas (${Math.min(posts.length, 5)})` : ""}
                </span>
                {isHistoryOpen ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {isHistoryOpen && (
                <div className="space-y-2 border-t p-3 text-xs">
                  {reviewedRounds.map((round) => {
                    const view = getHomologationRoundStatusView(round.status);
                    return (
                      <article
                        key={round.id}
                        className={cn("space-y-1.5 rounded-lg border border-l-[3px] p-2.5", view.borderClass)}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold">
                            Rodada #{round.round_number} · {round.scope_label}
                          </span>
                          <Badge variant="outline" className={cn("text-[11px]", view.badgeClass)}>
                            {view.label}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Enviada por {formatConversionPersonName(round.sent_by_name) || "Conversão"} em{" "}
                          {formatDateTime(round.sent_at)}
                          {round.reviewed_by_name
                            ? ` · parecer de ${formatConversionPersonName(round.reviewed_by_name)} em ${formatDateTime(round.reviewed_at)}`
                            : ""}
                          {round.keep_environment_active ? " · ambiente mantido ativo" : ""}
                        </p>
                        {round.approved_scope_notes && (
                          <p className="break-words">
                            <span className="font-medium">Aprovado:</span> {round.approved_scope_notes}
                          </p>
                        )}
                        {round.review_summary_html ? (
                          <div
                            className="prose prose-sm max-w-none break-words text-xs dark:prose-invert [&_img]:max-w-full"
                            dangerouslySetInnerHTML={{
                              __html: DOMPurify.sanitize(round.review_summary_html),
                            }}
                          />
                        ) : round.review_summary_text ? (
                          <p className="whitespace-pre-wrap break-words">{round.review_summary_text}</p>
                        ) : null}
                        {round.items.length > 0 && (
                          <ul className="space-y-1 border-t pt-1.5">
                            {round.items.map((roundItem) => (
                              <li key={roundItem.id} className="break-words">
                                {roundItem.routine_name ? (
                                  <span className="font-medium">{roundItem.routine_name}: </span>
                                ) : null}
                                {roundItem.description}{" "}
                                <span className={ITEM_STATUS_LABEL[roundItem.status].textClass}>
                                  · {ITEM_STATUS_LABEL[roundItem.status].label}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </article>
                    );
                  })}

                  {posts.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-medium text-muted-foreground">Notas da Conversão</p>
                      {posts.slice(0, 5).map((post) => (
                        <div key={post.id} className="rounded-lg bg-muted/20 p-2">
                          <div className="flex justify-between gap-2 text-[11px] text-muted-foreground">
                            <span className="font-medium">{post.authorName}</span>
                            <span>{format(post.createdAt, "dd/MM HH:mm")}</span>
                          </div>
                          <p className="mt-0.5 whitespace-pre-wrap break-words">{post.content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Confirmação do parecer */}
      <Dialog open={confirmVerdictOpen} onOpenChange={setConfirmVerdictOpen}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-md">
          <DialogHeader>
            <DialogTitle>{verdict ? VERDICT_CONFIRM_COPY[verdict].title : ""}</DialogTitle>
            <DialogDescription>
              {verdict ? VERDICT_CONFIRM_COPY[verdict].description : ""}
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-1 rounded-lg bg-muted/20 p-2.5 text-xs">
            <li>Apontamentos novos: {newItems.length}</li>
            {openItems.length > 0 && (
              <li>
                Itens anteriores: {validatedCount} validado(s), {reopenedCount} reaberto(s)
              </li>
            )}
            {verdict !== "approved" && (
              <li>Manter ambiente ativo: {keepEnvironmentActive ? "sim" : "não"}</li>
            )}
            {verdictArtifacts.length > 0 && <li>Anexos: {verdictArtifacts.length}</li>}
          </ul>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={submitVerdict.isPending}
              onClick={() => setConfirmVerdictOpen(false)}
              className="h-10 text-xs sm:h-8"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={submitVerdict.isPending}
              onClick={handleConfirmVerdict}
              className={cn(
                "h-10 text-xs sm:h-8",
                verdict === "approved" && "bg-emerald-600 text-white hover:bg-emerald-700",
                verdict === "issues_found" &&
                  "bg-destructive text-destructive-foreground hover:bg-destructive/90",
              )}
            >
              {submitVerdict.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Confirmar e enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação: liberar para a fila */}
      <AlertDialog open={confirmReleaseOpen} onOpenChange={setConfirmReleaseOpen}>
        <AlertDialogContent className="w-[calc(100vw-1rem)] max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Liberar para a fila?</AlertDialogTitle>
            <AlertDialogDescription>
              A rodada volta para a Fila aberta, sem implantador. Ela não volta para a Conversão.
              {isDirty ? " O rascunho do parecer será descartado." : ""}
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

      {/* Confirmação ao sair com rascunho */}
      <AlertDialog open={confirmLeaveOpen} onOpenChange={setConfirmLeaveOpen}>
        <AlertDialogContent className="w-[calc(100vw-1rem)] max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Descartar rascunho?</AlertDialogTitle>
            <AlertDialogDescription>
              Os apontamentos e o parecer desta rodada ainda não foram enviados.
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
