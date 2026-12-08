import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  Globe,
  History,
  Info,
  Lightbulb,
  ListChecks,
  Loader2,
  MessageSquare,
  PackageCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  Undo,
  Users,
} from "lucide-react";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import { getOperationalSystemStyle } from "@/components/Operational/OperationalBadges";
import { StageDispatchBadge } from "@/components/ProjectManagement/StageDispatchBadge";
import { LogsTab } from "@/components/ProjectManagement/Tabs/LogsTab";
import { DtcContactsWhatsappMenu } from "@/components/Dtc/DtcContactsWhatsappMenu";
import {
  DtcOperationalGainsEditor,
  DtcPendingSuggestionsTicketsEditor,
} from "@/components/Dtc/DtcOperationalBlocksEditor";
import { DtcSignedAttachmentsCard } from "@/components/Dtc/DtcSignedAttachmentsCard";
import { DtcSpeechControls } from "@/components/Dtc/DtcSpeechControls";
import { TransitionDocumentViewer } from "@/components/Dtc/TransitionDocumentViewer";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { VoiceDictationButton } from "@/components/ui/voice-dictation-button";
import { useAuth } from "@/hooks/useAuth";
import { useDebounce } from "@/hooks/use-debounce";
import { useDtcAiJobs } from "@/hooks/useDtcAiJobs";
import { useModelWorkerStatus } from "@/hooks/useModelGenerationJobs";
import { usePreviewRoutingRecipients } from "@/hooks/useNotificationRoutingRules";
import { useSystemRecipientsPreview } from "@/hooks/useOperationalMapping";
import { usePermissions } from "@/hooks/usePermissions";
import { useProjectDetails } from "@/hooks/useProjectDetails";
import { useProjectSecondaryTickets } from "@/hooks/useSecondaryTickets";
import {
  downloadDtcFile,
  useCreateProjectKnowledgeTransition,
  useFinalizeProjectKnowledgeTransition,
  useProjectKnowledgeTransition,
  useReopenProjectKnowledgeTransition,
  useSaveProjectKnowledgeTransition,
} from "@/hooks/useProjectKnowledgeTransition";
import { plainTextToLexicalJson, richTextToPlainText } from "@/lib/lexical";
import {
  hasSecondary0800Divergence,
  SECONDARY_HUB_STATUS_MAP,
} from "@/lib/secondary-products";
import {
  DTC_DEPARTMENT_OPTIONS,
  DTC_SATISFACTION_LABELS,
  addBusinessDaysIso,
  calculatePostImplantationWindow,
  deriveKeyUsersFromTeam,
  downloadTransitionInteractiveHtml,
  extractHubContextSummary,
  formatDateBr,
  formatPeriodBr,
  formatPhoneBr,
  getMovementPresetForSystem,
  hasSubstantialLegacyDtc,
  isMovementPresetStandardized,
  isValidEmail,
  mergeHubSyncIntoDocument,
  normalizeTransitionDocument,
  openWhatsappDirectChat,
  sanitizeNonNegativeInt,
  type DtcAccessCard,
  type DtcAccessRow,
  type DtcMovementMetric,
  type KnowledgeTransitionDocument,
} from "@/modules/dtc";
import { downloadPdfDocument } from "@/modules/pdf";
import { KnowledgeTransitionReportTemplate } from "@/modules/pdf/templates/KnowledgeTransitionReportTemplate";
import type { DtcAiJob } from "@/types/ProjectV2";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type DraftSaveStatus = "idle" | "dirty" | "saving" | "saved" | "error";

const serializeDoc = (doc: KnowledgeTransitionDocument | null) =>
  JSON.stringify(doc ?? {});

export default function ProjectTransitionForm() {
  const { id: projectId } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, fullName } = useAuth();
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission("implantadores_transicao", "edit");
  const canExecuteAi = hasPermission("implantadores_transicao", "execute") || canEdit;

  const { project, isLoading: isLoadingProject } = useProjectDetails(projectId || null);
  const { data: secondaryTickets = [] } = useProjectSecondaryTickets(projectId || null);
  const { data: routingPreview } = usePreviewRoutingRecipients(
    "dtc_completed",
    project?.systemType,
    project?.id,
  );
  const { data: systemRecipients = [] } = useSystemRecipientsPreview(project?.systemType);
  const postSpecialists = useMemo(
    () =>
      systemRecipients
        .filter((r) => r.bucket === "pos_implantacao")
        .map((r) => r.full_name),
    [systemRecipients],
  );

  const {
    data: transition,
    isLoading: isLoadingTransition,
    refetch: refetchTransition,
  } = useProjectKnowledgeTransition(projectId || null);

  const createMutation = useCreateProjectKnowledgeTransition();
  const saveMutation = useSaveProjectKnowledgeTransition();
  const finalizeMutation = useFinalizeProjectKnowledgeTransition();
  const reopenMutation = useReopenProjectKnowledgeTransition();

  const [localDoc, setLocalDoc] = useState<KnowledgeTransitionDocument | null>(null);
  const [draftSaveStatus, setDraftSaveStatus] = useState<DraftSaveStatus>("idle");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [syncEpoch, setSyncEpoch] = useState(0);
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});
  const [exportingPdf, setExportingPdf] = useState(false);
  const [showSyncOverrides, setShowSyncOverrides] = useState(false);
  const [showDailyLogs, setShowDailyLogs] = useState(false);
  const [aiConfirmOpen, setAiConfirmOpen] = useState(false);
  const [aiEditorKey, setAiEditorKey] = useState(0);
  const [viewModeOverride, setViewModeOverride] = useState<
    "edit" | "view" | "history" | null
  >(() => {
    const m = searchParams.get("mode");
    if (m === "view") return "view";
    if (m === "history") return "history";
    return null;
  });

  const lastSavedSerializedRef = useRef<string>("");
  const latestDocRef = useRef<KnowledgeTransitionDocument | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const isTransitioningRef = useRef(false);
  const autoDownloadTriggeredRef = useRef<string | null>(null);

  const debouncedDoc = useDebounce(localDoc, 1000);

  // Hidrata estado local quando o registro do banco e o projeto carregarem
  useEffect(() => {
    if (!project || !transition) return;
    const normalized = normalizeTransitionDocument(transition.document_data, project);
    const serialized = serializeDoc(normalized);

    setLocalDoc((prev) => {
      if (prev && serializeDoc(prev) !== lastSavedSerializedRef.current) {
        return prev;
      }
      lastSavedSerializedRef.current = serialized;
      latestDocRef.current = normalized;
      return normalized;
    });
    setLastSavedAt(new Date(transition.updated_at));
  }, [project, transition]);

  useEffect(() => {
    latestDocRef.current = localDoc;
  }, [localDoc]);

  const isCompleted = transition?.status === "completed";
  const isLocked =
    isCompleted ||
    !canEdit ||
    finalizeMutation.isPending ||
    reopenMutation.isPending;

  const activeMode: "edit" | "view" | "history" =
    viewModeOverride !== null
      ? viewModeOverride
      : searchParams.get("mode") === "history"
        ? "history"
        : searchParams.get("mode") === "view" || isCompleted || !canEdit
          ? "view"
          : "edit";
  const isViewMode = activeMode === "view";
  const isHistoryMode = activeMode === "history";

  const setActiveMode = (mode: "edit" | "view" | "history") => {
    setViewModeOverride(mode);
    const nextParams = new URLSearchParams(searchParams);
    if (mode === "view" || mode === "history") {
      nextParams.set("mode", mode);
    } else {
      nextParams.delete("mode");
    }
    nextParams.delete("download");
    setSearchParams(nextParams, { replace: true });
  };

  const enqueueSave = useCallback(
    (docToSave: KnowledgeTransitionDocument) => {
      if (!projectId || !transition || isLocked || isTransitioningRef.current) {
        return Promise.resolve();
      }
      const serialized = serializeDoc(docToSave);
      if (serialized === lastSavedSerializedRef.current) {
        setDraftSaveStatus("saved");
        return Promise.resolve();
      }

      const run = saveQueueRef.current.then(async () => {
        if (isTransitioningRef.current) return;
        setDraftSaveStatus("saving");
        try {
          const saved = await saveMutation.mutateAsync({
            projectId,
            documentData: docToSave,
          });
          lastSavedSerializedRef.current = serialized;
          setLastSavedAt(new Date(saved.updated_at));
          setDraftSaveStatus(
            serializeDoc(latestDocRef.current) === serialized ? "saved" : "dirty",
          );
        } catch {
          setDraftSaveStatus("error");
        }
      });

      saveQueueRef.current = run.catch(() => {});
      return run;
    },
    [isLocked, projectId, saveMutation, transition],
  );

  // Autosave com debounce
  useEffect(() => {
    if (!debouncedDoc || !transition || isLocked) return;
    if (serializeDoc(debouncedDoc) === lastSavedSerializedRef.current) return;
    void enqueueSave(debouncedDoc);
  }, [debouncedDoc, enqueueSave, isLocked, transition]);

  const signedAttachments = useMemo(
    () => transition?.signed_attachments || [],
    [transition?.signed_attachments],
  );

  const handleExportPdf = useCallback(async () => {
    if (!project || !localDoc) return;
    try {
      setExportingPdf(true);
      const slug = (project.clientName || "Cartorio")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\w-]+/g, "_")
        .slice(0, 60);

      if (isCompleted && transition?.pdf_storage_path) {
        try {
          await downloadDtcFile(transition.pdf_storage_path, `DTC_${slug}.pdf`);
          toast.success("PDF oficial baixado.");
          return;
        } catch {
          // Fallback: regenera localmente se Storage falhar
        }
      }

      await downloadPdfDocument(
        <KnowledgeTransitionReportTemplate
          doc={localDoc}
          project={project}
          signedAttachments={signedAttachments}
          postSpecialists={postSpecialists}
        />,
        `DTC_${slug}.pdf`,
      );
      toast.success("PDF oficial exportado.");
    } catch (err) {
      console.error(err);
      toast.error("Erro ao gerar PDF oficial.");
    } finally {
      setExportingPdf(false);
    }
  }, [isCompleted, localDoc, postSpecialists, project, signedAttachments, transition?.pdf_storage_path]);

  const handleDownloadHtml = useCallback(async () => {
    if (!project || !localDoc) return;
    const slug = (project.clientName || "Cartorio")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\w-]+/g, "_")
      .slice(0, 60);

    if (isCompleted && transition?.html_storage_path) {
      try {
        await downloadDtcFile(transition.html_storage_path, `DTC_${slug}.html`);
        toast.success("HTML interativo baixado.");
        return;
      } catch {
        // Fallback: regenera localmente
      }
    }

    downloadTransitionInteractiveHtml(localDoc, project, {
      signedAttachments,
      postSpecialists,
    });
    toast.success("HTML interativo baixado.");
  }, [isCompleted, localDoc, postSpecialists, project, signedAttachments, transition?.html_storage_path]);

  // Suporta ?download=pdf ou ?download=html (acionado pelos botões do e-mail)
  useEffect(() => {
    const dl = searchParams.get("download");
    if (!dl || !project || !localDoc || !transition) return;
    const token = `${project.id}:${dl}`;
    if (autoDownloadTriggeredRef.current === token) return;
    autoDownloadTriggeredRef.current = token;

    if (dl === "pdf") {
      void handleExportPdf();
    } else if (dl === "html") {
      void handleDownloadHtml();
    }

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("download");
    setSearchParams(nextParams, { replace: true });
  }, [handleDownloadHtml, handleExportPdf, localDoc, project, searchParams, setSearchParams, transition]);

  const updateDoc = useCallback(
    (
      updater: (prev: KnowledgeTransitionDocument) => KnowledgeTransitionDocument,
      overrideFieldKey?: string,
    ) => {
      setLocalDoc((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (overrideFieldKey) {
          const set = new Set(next.overriddenFields || []);
          set.add(overrideFieldKey);
          next.overriddenFields = Array.from(set);
        }
        if (serializeDoc(next) !== lastSavedSerializedRef.current) {
          setDraftSaveStatus("dirty");
        }
        return next;
      });
    },
    [],
  );

  const handleSaveDraft = async () => {
    if (!localDoc || isLocked) return;
    await enqueueSave(localDoc);
    toast.success("Rascunho salvo.");
  };

  const handleResyncFromHub = () => {
    if (!localDoc || !project || isLocked) return;
    const { next, updatedCount } = mergeHubSyncIntoDocument(localDoc, project);
    setLocalDoc(next);
    setSyncEpoch((e) => e + 1);
    setDraftSaveStatus("dirty");
    if (updatedCount > 0) {
      toast.success(
        `${updatedCount} campo(s) atualizado(s) a partir das etapas do HUB. Edições manuais foram preservadas.`,
      );
    } else {
      toast.info("Todos os campos sincronizáveis já estão atualizados.");
    }
  };

  const handleFinalize = async () => {
    if (!project || !localDoc || !canEdit) return;
    if (localDoc.clientEmail && !isValidEmail(localDoc.clientEmail)) {
      toast.error("Informe um e-mail válido na seção Dados do Cliente.");
      return;
    }

    isTransitioningRef.current = true;
    try {
      await saveQueueRef.current;
      const finalDoc = latestDocRef.current || localDoc;
      const saved = await finalizeMutation.mutateAsync({
        project,
        documentData: finalDoc,
        signedAttachments,
        postSpecialists,
      });
      lastSavedSerializedRef.current = serializeDoc(saved.document_data);
      setLastSavedAt(new Date(saved.updated_at));
      setDraftSaveStatus("saved");
      await refetchTransition();
      setActiveMode("view");

      if (saved.email_dispatch_skipped) {
        toast.success(
          "Transição atualizada e arquivos regerados (registro legado mantido sem envio automático de e-mail).",
        );
      } else if (saved.email_dispatch_done && transition?.email_dispatch_done) {
        toast.success(
          "Transição atualizada e arquivos regerados (o e-mail automático já havia sido enviado anteriormente).",
        );
      } else {
        toast.success(
          "Documento de Transição finalizado! Arquivos PDF/HTML salvos e disparo único acionado.",
        );
      }
    } catch (err) {
      console.error(err);
      toast.error("Erro ao finalizar o Documento de Transição.");
    } finally {
      isTransitioningRef.current = false;
    }
  };

  const handleReopen = async () => {
    if (!projectId || !canEdit) return;
    isTransitioningRef.current = true;
    try {
      await reopenMutation.mutateAsync(projectId);
      await refetchTransition();
      setActiveMode("edit");
      toast.success(
        "Documento reaberto para edição. A trava anti-duplicidade do e-mail permanece ativa.",
      );
    } catch (err) {
      console.error(err);
      toast.error("Não foi possível reabrir o documento.");
    } finally {
      isTransitioningRef.current = false;
    }
  };

  const copySecretOrValue = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      toast.success("Copiado para a área de transferência.");
    } catch {
      toast.error("Não foi possível copiar.");
    }
  };

  const derivedKeyUsers = useMemo(
    () => deriveKeyUsersFromTeam(localDoc?.localTeam || []),
    [localDoc?.localTeam],
  );

  // Geração com IA das Considerações Finais (worker Codex/Ollama)
  const applyAiResult = useCallback(
    (job: DtcAiJob) => {
      const text = (job.resultText || "").trim();
      if (!text) return;
      const lexical = plainTextToLexicalJson(text);
      updateDoc((prev) => ({ ...prev, finalConsiderations: lexical }));
      setAiEditorKey((k) => k + 1);
    },
    [updateDoc],
  );
  const {
    enqueueJob: enqueueAiJob,
    activeJob: aiJob,
    cancelJob: cancelAiJob,
  } = useDtcAiJobs(projectId || undefined, applyAiResult);
  const { online: aiWorkerOnline } = useModelWorkerStatus();
  const aiRunning = aiJob?.status === "processing" || aiJob?.status === "pending";

  const aiHasEnough = useMemo(() => {
    if (!localDoc) return false;
    const topicsLen = (localDoc.situationTopics || []).reduce(
      (acc, t) => acc + richTextToPlainText(t.content).trim().length,
      0,
    );
    const listCount =
      (localDoc.operationalGains?.length || 0) +
      (localDoc.pendingItems?.length || 0) +
      (localDoc.improvementSuggestions?.length || 0) +
      (localDoc.positivePoints?.filter((p) => p.trim()).length || 0) +
      (localDoc.dailyLogs?.length || 0);
    return topicsLen >= 60 || listCount >= 2;
  }, [localDoc]);

  const aiHasExistingText =
    richTextToPlainText(localDoc?.finalConsiderations || "").trim().length > 0;

  const doEnqueueAi = () => {
    if (!canExecuteAi || isLocked) return;
    enqueueAiJob.mutate({ requestedBy: fullName });
  };

  const handleGenerateAi = () => {
    if (!canExecuteAi || isLocked) return;
    if (aiHasExistingText) setAiConfirmOpen(true);
    else doEnqueueAi();
  };

  const aiDisabledReason = !aiWorkerOnline
    ? "O gerador da IA está offline no momento"
    : !aiHasEnough
      ? "Preencha tópicos de Situação, ganhos ou pendências antes de gerar com IA"
      : "Gera um resumo profissional das Considerações Finais com base nas etapas e no DTC";

  const execSummary = useMemo(() => {
    const openPending = (localDoc?.pendingItems || []).filter((p) => {
      const st = (p.status || "").toLowerCase();
      return st !== "resolvido" && st !== "cancelado";
    }).length;
    const gains =
      (localDoc?.operationalGains?.length || 0) +
      (localDoc?.positivePoints?.filter((p) => p.trim()).length || 0);
    const suggestions = localDoc?.improvementSuggestions?.length || 0;
    const teamCount = localDoc?.localTeam?.length || 0;
    return { openPending, gains, suggestions, teamCount };
  }, [localDoc]);

  // Destinatários dinâmicos (TO e CC) via RPC oficial + usuário atual como autor
  const { toRecipientsDisplay, ccRecipientsDisplay } = useMemo(() => {
    const toList = [...(routingPreview?.to_emails || [])];
    const ccList = [...(routingPreview?.cc_emails || [])];
    const currentEmail = (user?.email || "").trim().toLowerCase();
    if (currentEmail && !toList.includes(currentEmail)) {
      toList.push(currentEmail);
    }
    const cleanCc = ccList.filter((e) => !toList.includes(e));

    const nameByEmail = new Map<string, { name: string; onVacation: boolean }>();
    for (const u of routingPreview?.inapp_users || []) {
      nameByEmail.set(u.email.toLowerCase(), {
        name: u.full_name,
        onVacation: u.on_vacation,
      });
    }
    if (currentEmail && !nameByEmail.has(currentEmail)) {
      nameByEmail.set(currentEmail, {
        name: fullName || currentEmail,
        onVacation: false,
      });
    }

    const toMapped = toList.map((email) => {
      const found = nameByEmail.get(email.toLowerCase());
      return {
        email,
        label: found?.name || email.split("@")[0],
        onVacation: Boolean(found?.onVacation),
      };
    });
    const ccMapped = cleanCc.map((email) => {
      const found = nameByEmail.get(email.toLowerCase());
      return {
        email,
        label: found?.name || email.split("@")[0],
        onVacation: Boolean(found?.onVacation),
      };
    });

    return { toRecipientsDisplay: toMapped, ccRecipientsDisplay: ccMapped };
  }, [fullName, routingPreview, user?.email]);

  if (isLoadingProject || isLoadingTransition) {
    return (
      <div className="container mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
        <Skeleton className="h-9 w-44" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-[420px] w-full rounded-xl" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex h-[75vh] flex-col items-center justify-center gap-4 p-4 text-center">
        <AlertCircle className="h-12 w-12 text-destructive" />
        <h2 className="text-xl font-bold text-destructive">Projeto não encontrado</h2>
        <Button onClick={() => navigate("/projects")}>Voltar para Projetos</Button>
      </div>
    );
  }

  if (!transition) {
    const hasLegacy = hasSubstantialLegacyDtc(project.customFields?.dtc);
    return (
      <div className="container mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate("/implantadores/transicao")}
            className="gap-1.5 text-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Biblioteca de DTCs
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(`/projects/${projectId}`)}
            className="gap-1.5 text-xs text-muted-foreground"
          >
            Ficha do Projeto
          </Button>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertCircle className="h-5 w-5 text-amber-500" />
              {hasLegacy
                ? "DTC Legado Encontrado — Pronto para Adaptação"
                : "Documento de Transição Não Inicializado"}
            </CardTitle>
            <CardDescription className="text-xs">
              {hasLegacy ? (
                <>
                  Encontramos um Documento de Transição preenchido na versão anterior
                  para <strong>{project.clientName}</strong>. Clique abaixo para
                  adaptar automaticamente todos os dados (relatos, ganhos, pendências,
                  sugestões, equipe e considerações finais) sem perder nada.
                </>
              ) : (
                <>
                  Inicialize o Documento de Transição para pré-carregar
                  automaticamente os dados e acessos cadastrados nas etapas de{" "}
                  <strong>{project.clientName}</strong>.
                </>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              onClick={() => createMutation.mutate(project)}
              disabled={!canEdit || createMutation.isPending}
              className="gap-2 text-xs font-semibold"
            >
              {createMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle className="h-4 w-4" />
              )}
              {hasLegacy
                ? "Adaptar e Abrir Documento de Transição (DTC)"
                : "Gerar Documento de Transição (DTC)"}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!localDoc) return null;

  const hubContext = extractHubContextSummary(project);
  const systemStyle = getOperationalSystemStyle(project.systemType);
  const postWindowBr = formatPeriodBr(localDoc.postStartDate, localDoc.postEndDate);
  const deliveryBr = formatDateBr(localDoc.deliveryDate);
  const isMovementsStandardized = isMovementPresetStandardized(project.systemType);
  const hasMissingSyncedEssentials = !localDoc.installedVersion || !localDoc.deliveryDate;

  const lastSavedTime = lastSavedAt?.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const draftSaveMessage =
    draftSaveStatus === "saving"
      ? "Salvando rascunho"
      : draftSaveStatus === "dirty"
        ? "Alterações pendentes"
        : draftSaveStatus === "error"
          ? "Falha ao salvar"
          : lastSavedTime
            ? `Rascunho salvo às ${lastSavedTime}`
            : "Rascunho salvo";

  const toggleReveal = (key: string) => {
    setRevealedSecrets((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleDeliveryDateChange = (newDate: string) => {
    updateDoc((prev) => {
      const overridden = new Set(prev.overriddenFields || []);
      const next: KnowledgeTransitionDocument = { ...prev, deliveryDate: newDate };
      if (!overridden.has("postStartDate") && !overridden.has("postEndDate")) {
        const win = calculatePostImplantationWindow(newDate);
        next.postStartDate = win.start;
        next.postEndDate = win.end;
      }
      if (!overridden.has("movementsPeriodEnd") && newDate) {
        next.movementsPeriodEnd = newDate;
      }
      return next;
    }, "deliveryDate");
  };

  const handlePostStartDateChange = (newStart: string) => {
    updateDoc((prev) => {
      const overridden = new Set(prev.overriddenFields || []);
      const next: KnowledgeTransitionDocument = { ...prev, postStartDate: newStart };
      if (!overridden.has("postEndDate") && newStart) {
        next.postEndDate = addBusinessDaysIso(newStart, 9);
      }
      return next;
    }, "postStartDate");
  };

  const addAccessCard = () => {
    const newCard: DtcAccessCard = {
      id: `manual-${crypto.randomUUID()}`,
      title: "Novo Servidor / Acesso",
      source: "manual",
      rows: [
        { id: crypto.randomUUID(), label: "Host / ID", value: "", kind: "text" },
        { id: crypto.randomUUID(), label: "Usuário", value: "", kind: "text" },
        {
          id: crypto.randomUUID(),
          label: "Senha",
          value: "",
          kind: "password",
          isSecret: true,
        },
      ],
    };
    updateDoc((prev) => ({ ...prev, accessCards: [...prev.accessCards, newCard] }));
  };

  const updateAccessRow = (
    cardId: string,
    rowId: string,
    patch: Partial<DtcAccessRow>,
  ) => {
    updateDoc(
      (prev) => ({
        ...prev,
        accessCards: prev.accessCards.map((card) =>
          card.id !== cardId
            ? card
            : {
                ...card,
                rows: card.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
              },
        ),
      }),
      `access:${cardId}`,
    );
  };

  const addAccessRow = (cardId: string, isSecret: boolean) => {
    const newRow: DtcAccessRow = {
      id: crypto.randomUUID(),
      label: isSecret ? "Senha" : "Campo",
      value: "",
      kind: isSecret ? "password" : "text",
      isSecret,
    };
    updateDoc(
      (prev) => ({
        ...prev,
        accessCards: prev.accessCards.map((card) =>
          card.id !== cardId ? card : { ...card, rows: [...card.rows, newRow] },
        ),
      }),
      `access:${cardId}`,
    );
  };

  const moveSituationTopic = (index: number, delta: -1 | 1) => {
    updateDoc((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.situationTopics.length) return prev;
      const list = [...prev.situationTopics];
      const [moved] = list.splice(index, 1);
      list.splice(target, 0, moved);
      return { ...prev, situationTopics: list };
    });
  };

  const handleInsertAdherenceGap = () => {
    const gapText = [
      hubContext.adherenceDevTicket
        ? `Gap registrado na Análise de Aderência (Chamado Dev #${hubContext.adherenceDevTicket}):`
        : "Gap registrado na Análise de Aderência:",
      hubContext.adherenceGapDescription || "Ver detalhes na etapa de Aderência.",
    ].join(" ");

    updateDoc((prev) => ({
      ...prev,
      situationTopics: [
        ...prev.situationTopics,
        {
          id: `sit-gap-${crypto.randomUUID()}`,
          title: `${prev.situationTopics.length + 1}. Gap de Aderência`,
          content: plainTextToLexicalJson(gapText),
        },
      ],
    }));
    setSyncEpoch((e) => e + 1);
    toast.success("Tópico de Gap de Aderência adicionado.");
  };

  const addMetric = () => {
    const variants: DtcMovementMetric["variant"][] = ["primary", "dark", "muted"];
    const nextVariant = variants[localDoc.movementsMetrics.length % variants.length];
    updateDoc((prev) => ({
      ...prev,
      movementsMetrics: [
        ...prev.movementsMetrics,
        {
          id: `metric-${crypto.randomUUID()}`,
          label: "Novo Indicador",
          value: 0,
          variant: nextVariant,
        },
      ],
    }));
  };

  const restoreSystemMetricsPreset = () => {
    const preset = getMovementPresetForSystem(project.systemType);
    updateDoc((prev) => ({
      ...prev,
      movementsMetrics: preset,
    }));
    toast.success(`Indicadores padrão de ${project.systemType} restaurados.`);
  };

  return (
    <div className="container mx-auto max-w-6xl space-y-4 px-3 py-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-4 md:py-4">
      {/* Header / Breadcrumb */}
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/implantadores/transicao")}
              className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Biblioteca de DTCs
            </Button>
            <span className="text-xs text-muted-foreground/50">/</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate(`/projects/${projectId}`)}
              className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              Ficha do Projeto
              <ExternalLink className="h-3 w-3" />
            </Button>
          </div>

          <div className="inline-flex rounded-lg border bg-muted/40 p-0.5">
            {canEdit && (
              <Button
                type="button"
                variant={activeMode === "edit" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setActiveMode("edit")}
                className="h-7 gap-1 px-2.5 text-xs"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edição
              </Button>
            )}
            <Button
              type="button"
              variant={isViewMode ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setActiveMode("view")}
              className="h-7 gap-1 px-2.5 text-xs"
            >
              <Eye className="h-3.5 w-3.5" />
              Visualização
            </Button>
            <Button
              type="button"
              variant={isHistoryMode ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setActiveMode("history")}
              className="h-7 gap-1 px-2.5 text-xs"
            >
              <History className="h-3.5 w-3.5" />
              Histórico
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-b pb-3 lg:flex-row lg:items-center lg:justify-between">
          <h1 className="min-w-0 bg-gradient-to-r from-primary to-orange-500 bg-clip-text text-xl font-black leading-tight tracking-tight text-transparent">
            Documento de Transição de Conhecimento
          </h1>

          <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap lg:justify-end">
            {isViewMode && (
              <>
                <DtcSpeechControls doc={localDoc} project={project} />
                <DtcContactsWhatsappMenu
                  doc={localDoc}
                  serventia={hubContext.serventia}
                />
              </>
            )}
            {!isLocked && !isViewMode && !isHistoryMode && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResyncFromHub}
                className="h-9 shrink-0 whitespace-nowrap gap-1.5 text-xs sm:h-8"
                title="Atualiza dados das etapas do projeto preservando campos editados manualmente"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Sincronizar HUB
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleDownloadHtml()}
              className="h-9 shrink-0 whitespace-nowrap gap-1.5 text-xs sm:h-8"
            >
              <Globe className="h-3.5 w-3.5" />
              HTML Interativo
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleExportPdf()}
              disabled={exportingPdf}
              className="h-9 shrink-0 whitespace-nowrap gap-1.5 border-primary/20 text-xs text-primary hover:bg-primary/5 sm:h-8"
            >
              {exportingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileDown className="h-3.5 w-3.5" />
              )}
              Baixar PDF
            </Button>

            {!isCompleted && canEdit && !isViewMode && (
              <span
                role="status"
                aria-live="polite"
                className={cn(
                  "flex items-center gap-1.5 text-xs",
                  draftSaveStatus === "error"
                    ? "text-destructive"
                    : draftSaveStatus === "dirty"
                      ? "text-amber-600 dark:text-amber-400"
                      : draftSaveStatus === "saved"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-muted-foreground",
                )}
              >
                {draftSaveStatus === "saving" ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : draftSaveStatus === "saved" ? (
                  <CheckCircle className="h-3.5 w-3.5" />
                ) : draftSaveStatus === "error" ? (
                  <AlertCircle className="h-3.5 w-3.5" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                {draftSaveMessage}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* MODO HISTÓRICO DO PROJETO */}
      {isHistoryMode ? (
        <Card className="border-muted/60 shadow-sm">
          <CardHeader className="border-b bg-muted/20 px-4 py-3">
            <CardTitle className="flex items-center gap-2 text-sm font-bold text-foreground">
              <History className="h-4 w-4 text-primary" />
              Histórico &amp; Linha do Tempo do Projeto
            </CardTitle>
            <CardDescription className="text-xs">
              Consulte todo o histórico de eventos, etapas e movimentações de{" "}
              <strong>{project.clientName}</strong> sem sair do DTC.
            </CardDescription>
          </CardHeader>
          <CardContent className="min-w-0 p-3 sm:p-4">
            <LogsTab project={project} />
          </CardContent>
        </Card>
      ) : isViewMode ? (
        <div className="space-y-4">
          <TransitionDocumentViewer
            doc={localDoc}
            project={project}
            signedAttachments={signedAttachments}
            postSpecialists={postSpecialists}
            status={transition.status}
          />

          {canEdit && (
            <Card className="border-muted/50 shadow-sm">
              <CardContent className="flex flex-col items-stretch justify-between gap-3 p-3 sm:flex-row sm:items-center">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {isCompleted ? (
                    <span>
                      Documento finalizado
                      {transition.submitted_at
                        ? ` em ${formatDateBr(transition.submitted_at)}`
                        : ""}
                      .
                    </span>
                  ) : (
                    <span>Visualização prévia do rascunho atual.</span>
                  )}
                  {transition.email_dispatch_skipped ? (
                    <Badge
                      variant="outline"
                      className="border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
                      title={
                        transition.email_dispatch_skip_reason ||
                        "Cadastro anterior migrado sem disparo automático de e-mail"
                      }
                    >
                      ✉️ Sem envio (Legado)
                    </Badge>
                  ) : (
                    <StageDispatchBadge
                      compact
                      stageId="transition"
                      dispatchDone={transition.email_dispatch_done}
                      dispatchedAt={transition.email_dispatched_at}
                      dispatchedBy={transition.email_dispatched_by ?? undefined}
                    />
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {isCompleted ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleReopen}
                      disabled={reopenMutation.isPending}
                      className="h-9 gap-1.5 text-xs font-semibold sm:h-8"
                    >
                      <Undo className="h-3.5 w-3.5" />
                      Reabrir para Edição
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setActiveMode("edit")}
                      className="h-9 gap-1.5 text-xs font-semibold sm:h-8"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Voltar para Edição
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      ) : (
        /* MODO EDIÇÃO LIMPO E SEM REDUNDÂNCIAS */
        <div className="space-y-4">
          {/* Resumo Executivo Rápido */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-amber-500/20 bg-amber-500/10 p-2.5 dark:border-amber-500/30 dark:bg-amber-500/5">
              <ListChecks className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Pendências abertas
                </p>
                <p className="text-lg font-black leading-tight text-amber-700 dark:text-amber-400">
                  {execSummary.openPending}
                </p>
              </div>
            </div>
            <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-2.5 dark:border-emerald-500/30 dark:bg-emerald-500/5">
              <TrendingUp className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Ganhos / Positivos
                </p>
                <p className="text-lg font-black leading-tight text-emerald-700 dark:text-emerald-400">
                  {execSummary.gains}
                </p>
              </div>
            </div>
            <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-blue-500/20 bg-blue-500/10 p-2.5 dark:border-blue-500/30 dark:bg-blue-500/5">
              <Lightbulb className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
              <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Sugestões
                </p>
                <p className="text-lg font-black leading-tight text-blue-700 dark:text-blue-400">
                  {execSummary.suggestions}
                </p>
              </div>
            </div>
            <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-purple-500/20 bg-purple-500/10 p-2.5 dark:border-purple-500/30 dark:bg-purple-500/5">
              <Users className="h-4 w-4 shrink-0 text-purple-600 dark:text-purple-400" />
              <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Equipe Local
                </p>
                <p className="text-lg font-black leading-tight text-purple-700 dark:text-purple-400">
                  {execSummary.teamCount}
                </p>
              </div>
            </div>
          </div>

          {/* Alerta não bloqueante de Produtos Secundários */}
          {secondaryTickets.length > 0 && (
            <div className="space-y-2.5 rounded-xl border border-amber-500/35 bg-amber-500/[0.07] p-3.5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-2">
                  <PackageCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground sm:text-sm">
                      Produtos Secundários Contratados ({secondaryTickets.length})
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Confira se todos os chamados complementares receberam trâmite final
                      no 0800 ou passagem para o SD antes de encerrar a transição.
                    </p>
                  </div>
                </div>
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="h-8 shrink-0 gap-1.5 text-xs font-semibold"
                >
                  <Link to={`/projects?id=${project.id}&tab=secondary_products`}>
                    Abrir no Projeto
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {secondaryTickets.map((st) => {
                  const meta = SECONDARY_HUB_STATUS_MAP[st.hub_status];
                  const div0800 = hasSecondary0800Divergence(st);
                  return (
                    <div
                      key={st.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background/90 px-2.5 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-bold text-foreground">
                          {st.product_name}
                        </span>
                        <EllevoTicketLink
                          ticketNumber={st.ticket_number}
                          className="shrink-0 rounded border border-primary/25 bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-primary"
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        <Badge
                          variant="outline"
                          className={cn("text-[10px] font-semibold", meta.badgeClass)}
                        >
                          {meta.shortLabel}
                        </Badge>
                        {div0800 && (
                          <span title="Falta tramitar ou encaminhar este chamado no 0800">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Faixa Resumo 100% Sincronizada do HUB */}
          <Card className="border-muted/70 bg-muted/15 shadow-sm">
            <CardContent className="space-y-3 p-3.5">
              <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs sm:grid-cols-3 lg:grid-cols-5">
                <div className="col-span-2 min-w-0 sm:col-span-2 lg:col-span-2">
                  <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Serventia / Projeto (HUB)
                  </span>
                  <strong className="block break-words text-xs leading-4 text-foreground">
                    {hubContext.serventia}
                  </strong>
                </div>

                <div>
                  <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Chamado
                  </span>
                  <EllevoTicketLink
                    ticketNumber={hubContext.ticketNumber}
                    className="text-xs font-bold text-foreground"
                    showIcon={false}
                  />
                </div>

                <div>
                  <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Sistema / Especialidade
                  </span>
                  <Badge
                    variant="outline"
                    className={cn("mt-0.5 text-[10px] font-bold", systemStyle.softClass)}
                  >
                    <span
                      className={cn(
                        "mr-1.5 h-1.5 w-1.5 rounded-full",
                        systemStyle.dotClass,
                      )}
                    />
                    {hubContext.systemType}
                    {localDoc.submodule ? ` (${localDoc.submodule})` : ""}
                  </Badge>
                </div>

                <div>
                  <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Status DTC
                  </span>
                  <Badge
                    className={cn(
                      "mt-0.5 rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                      isCompleted
                        ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                        : "border-slate-500/20 bg-slate-500/10 text-slate-600 dark:text-slate-300",
                    )}
                  >
                    {isCompleted ? "Finalizado" : "Rascunho"}
                  </Badge>
                </div>

                <div>
                  <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Implantador Líder
                  </span>
                  <strong className="block break-words text-xs text-foreground">
                    {hubContext.implementerName}
                  </strong>
                </div>

                <div>
                  <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Entrega (Fim Fase 1)
                  </span>
                  <strong className="text-xs text-foreground">
                    {deliveryBr || "Não definida no HUB"}
                  </strong>
                </div>

                <div>
                  <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Pós-Implantação (10d úteis)
                  </span>
                  <strong className="text-xs text-foreground">
                    {postWindowBr || "Calculado pela Entrega"}
                  </strong>
                </div>

                <div>
                  <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Versão Instalada
                  </span>
                  <strong className="font-mono text-xs text-foreground">
                    {localDoc.installedVersion || "Não informada"}
                  </strong>
                </div>

                <div>
                  <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Equipe de Apoio
                  </span>
                  <strong className="block break-words text-xs text-foreground">
                    {localDoc.supportTeam || "—"}
                  </strong>
                </div>
              </div>

              {(localDoc.conversionSummary ||
                hubContext.secondaryProducts.length > 0 ||
                hubContext.infraSummary) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-2 text-[11px] text-muted-foreground">
                  {localDoc.conversionSummary && (
                    <span>
                      <strong className="text-foreground">Conversão:</strong>{" "}
                      {localDoc.conversionSummary}
                    </span>
                  )}
                  {hubContext.infraSummary && (
                    <span>
                      <strong className="text-foreground">Infra:</strong>{" "}
                      {hubContext.infraSummary}
                    </span>
                  )}
                  {hubContext.secondaryProducts.length > 0 && (
                    <span>
                      <strong className="text-foreground">Secundários:</strong>{" "}
                      {hubContext.secondaryProducts.join(", ")}
                    </span>
                  )}
                </div>
              )}

              {/* Toggle discreto para ajustar exceções nos dados sincronizados */}
              {!isLocked && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                  <span className="text-[11px] text-muted-foreground">
                    {hasMissingSyncedEssentials
                      ? "Algum campo técnico (Versão ou Data de Entrega) ainda está vazio nas etapas do HUB."
                      : "Dados sincronizados automaticamente do projeto no HUB."}
                  </span>
                  <Button
                    type="button"
                    variant={hasMissingSyncedEssentials ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => setShowSyncOverrides((prev) => !prev)}
                    className="h-7 gap-1.5 px-2.5 text-[11px] font-semibold"
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    Ajustar dados sincronizados
                    {showSyncOverrides ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </Button>
                </div>
              )}

              {showSyncOverrides && !isLocked && (
                <div className="grid grid-cols-1 gap-3 border-t pt-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor="dtc-submodule" className="text-[11px] font-semibold">
                      Submódulo / Especialidade
                    </Label>
                    <Input
                      id="dtc-submodule"
                      value={localDoc.submodule}
                      onChange={(e) =>
                        updateDoc(
                          (p) => ({ ...p, submodule: e.target.value }),
                          "submodule",
                        )
                      }
                      placeholder="Ex.: TDPJ, Notas, Protesto"
                      className="h-8 bg-background text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="dtc-version" className="text-[11px] font-semibold">
                      Versão Instalada
                    </Label>
                    <Input
                      id="dtc-version"
                      value={localDoc.installedVersion}
                      onChange={(e) =>
                        updateDoc(
                          (p) => ({ ...p, installedVersion: e.target.value }),
                          "installedVersion",
                        )
                      }
                      placeholder="Ex.: 03.07.01"
                      className="h-8 bg-background font-mono text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="dtc-delivery" className="text-[11px] font-semibold">
                      Data de Entrega (Fim Fase 1)
                    </Label>
                    <Input
                      id="dtc-delivery"
                      type="date"
                      value={localDoc.deliveryDate}
                      onChange={(e) => handleDeliveryDateChange(e.target.value)}
                      className="h-8 bg-background text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="dtc-support" className="text-[11px] font-semibold">
                      Equipe de Apoio
                    </Label>
                    <Input
                      id="dtc-support"
                      value={localDoc.supportTeam}
                      onChange={(e) =>
                        updateDoc(
                          (p) => ({ ...p, supportTeam: e.target.value }),
                          "supportTeam",
                        )
                      }
                      placeholder="Analistas envolvidos nas etapas"
                      className="h-8 bg-background text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="dtc-post-start" className="text-[11px] font-semibold">
                      Início Pós-Implantação (1º dia útil)
                    </Label>
                    <Input
                      id="dtc-post-start"
                      type="date"
                      value={localDoc.postStartDate}
                      onChange={(e) => handlePostStartDateChange(e.target.value)}
                      className="h-8 bg-background text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="dtc-post-end" className="text-[11px] font-semibold">
                      Término Pós-Implantação (10d úteis)
                    </Label>
                    <Input
                      id="dtc-post-end"
                      type="date"
                      value={localDoc.postEndDate}
                      onChange={(e) =>
                        updateDoc(
                          (p) => ({ ...p, postEndDate: e.target.value }),
                          "postEndDate",
                        )
                      }
                      className="h-8 bg-background text-xs"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                    <Label htmlFor="dtc-conversion" className="text-[11px] font-semibold">
                      Conversão de Dados
                    </Label>
                    <Input
                      id="dtc-conversion"
                      value={localDoc.conversionSummary}
                      onChange={(e) =>
                        updateDoc(
                          (p) => ({ ...p, conversionSummary: e.target.value }),
                          "conversionSummary",
                        )
                      }
                      placeholder="Sistema legado, dados e imagens migrados"
                      className="h-8 bg-background text-xs"
                    />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* TOPO: Documentos Assinados Digitalizados (RAT, Migração, Treinamentos) */}
          <DtcSignedAttachmentsCard
            projectId={project.id}
            attachments={signedAttachments}
            readOnly={isLocked}
          />

          {/* 01. Dados do Cliente & Contato (Somente campos que não existem no HUB) */}
          <Card className="border-muted/60 shadow-sm">
            <CardHeader className="border-b bg-muted/20 px-4 py-3">
              <CardTitle className="text-sm font-bold text-foreground">
                01. Dados do Cliente &amp; Contato
              </CardTitle>
              <CardDescription className="text-xs">
                A serventia já vem sincronizada do projeto acima. Preencha apenas os
                dados de contato colhidos em campo.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <Label htmlFor="dtc-oficial" className="text-[11px] font-semibold">
                    Oficial / Tabelião
                  </Label>
                  <Input
                    id="dtc-oficial"
                    value={localDoc.clientOficial}
                    onChange={(e) =>
                      updateDoc((p) => ({ ...p, clientOficial: e.target.value }))
                    }
                    disabled={isLocked}
                    placeholder="Nome do Oficial"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="dtc-phone" className="text-[11px] font-semibold">
                    Telefone (DDD)
                  </Label>
                  <div className="relative flex items-center">
                    <Input
                      id="dtc-phone"
                      type="tel"
                      inputMode="tel"
                      maxLength={15}
                      value={localDoc.clientPhone}
                      onChange={(e) =>
                        updateDoc((p) => ({
                          ...p,
                          clientPhone: formatPhoneBr(e.target.value),
                        }))
                      }
                      disabled={isLocked}
                      placeholder="(13) 3308-3300"
                      className="h-9 pr-8 text-xs"
                    />
                    {localDoc.clientPhone && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => openWhatsappDirectChat(localDoc.clientPhone)}
                        className="absolute right-1 h-7 w-7 text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700"
                        title="Abrir no WhatsApp"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="dtc-email" className="text-[11px] font-semibold">
                    E-mail
                  </Label>
                  <Input
                    id="dtc-email"
                    type="email"
                    value={localDoc.clientEmail}
                    onChange={(e) =>
                      updateDoc((p) => ({ ...p, clientEmail: e.target.value }))
                    }
                    disabled={isLocked}
                    placeholder="cartorio@exemplo.com.br"
                    className={cn(
                      "h-9 text-xs",
                      localDoc.clientEmail &&
                        !isValidEmail(localDoc.clientEmail) &&
                        "border-destructive focus-visible:ring-destructive",
                    )}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold">
                    Key Users (via Equipe Local)
                  </Label>
                  <div className="flex h-9 items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 text-xs">
                    <span className="truncate font-medium text-foreground">
                      {derivedKeyUsers || "Marque na Seção 05"}
                    </span>
                    <a
                      href="#sec-equipe-local"
                      className="shrink-0 text-[11px] font-semibold text-primary hover:underline"
                    >
                      Editar
                    </a>
                  </div>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="dtc-client-resp" className="text-[11px] font-semibold">
                    Contato Principal / Responsável do Cartório
                  </Label>
                  <Input
                    id="dtc-client-resp"
                    value={localDoc.clientResponsible || ""}
                    onChange={(e) =>
                      updateDoc((p) => ({ ...p, clientResponsible: e.target.value }))
                    }
                    disabled={isLocked}
                    placeholder="Nome do responsável operacional no cartório"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="dtc-client-resp-phone" className="text-[11px] font-semibold">
                    WhatsApp / Celular do Contato Principal
                  </Label>
                  <div className="relative flex items-center">
                    <Input
                      id="dtc-client-resp-phone"
                      type="tel"
                      inputMode="tel"
                      maxLength={15}
                      value={localDoc.clientResponsiblePhone || ""}
                      onChange={(e) =>
                        updateDoc((p) => ({
                          ...p,
                          clientResponsiblePhone: formatPhoneBr(e.target.value),
                        }))
                      }
                      disabled={isLocked}
                      placeholder="(11) 99999-9999"
                      className="h-9 pr-8 text-xs"
                    />
                    {localDoc.clientResponsiblePhone && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          openWhatsappDirectChat(localDoc.clientResponsiblePhone)
                        }
                        className="absolute right-1 h-7 w-7 text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700"
                        title="Abrir no WhatsApp"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 02. Acessos & Credenciais (Censurado com *** e botão Olho) */}
          <Card className="border-muted/60 shadow-sm">
            <CardHeader className="flex flex-col gap-2 border-b bg-muted/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-sm font-bold text-foreground">
                  02. Acessos &amp; Credenciais
                </CardTitle>
                <CardDescription className="text-xs">
                  Sincronizado da Etapa 4 (Preparação de Ambiente) e Etapa 1. Senhas ficam
                  ocultas até clicar no ícone de olho.
                </CardDescription>
              </div>
              {!isLocked && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addAccessCard}
                  className="h-8 gap-1.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar Acesso
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-4">
              {localDoc.accessCards.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  Nenhum acesso cadastrado ainda. Clique em "Adicionar Acesso".
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {localDoc.accessCards.map((card) => (
                    <div
                      key={card.id}
                      className="overflow-hidden rounded-lg border bg-card shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
                        <Input
                          value={card.title}
                          onChange={(e) =>
                            updateDoc(
                              (prev) => ({
                                ...prev,
                                accessCards: prev.accessCards.map((c) =>
                                  c.id === card.id ? { ...c, title: e.target.value } : c,
                                ),
                              }),
                              `access:${card.id}`,
                            )
                          }
                          disabled={isLocked}
                          className="h-7 border-transparent bg-transparent px-1 text-xs font-bold focus-visible:border-input focus-visible:bg-background"
                        />
                        {!isLocked && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                            onClick={() =>
                              updateDoc(
                                (prev) => ({
                                  ...prev,
                                  accessCards: prev.accessCards.filter(
                                    (c) => c.id !== card.id,
                                  ),
                                }),
                                `access:${card.id}`,
                              )
                            }
                            title="Remover bloco"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>

                      <div className="space-y-2 p-3">
                        {card.rows.map((row) => {
                          const revealKey = `${card.id}:${row.id}`;
                          const isRevealed = Boolean(revealedSecrets[revealKey]);
                          const isSecret = Boolean(row.isSecret);
                          return (
                            <div
                              key={row.id}
                              className="grid grid-cols-[100px_1fr_auto] items-center gap-1.5"
                            >
                              <Input
                                value={row.label}
                                onChange={(e) =>
                                  updateAccessRow(card.id, row.id, {
                                    label: e.target.value,
                                    isSecret:
                                      row.isSecret ||
                                      /senha|pass|token|secret/i.test(e.target.value),
                                  })
                                }
                                disabled={isLocked}
                                className="h-8 text-[11px] font-semibold text-muted-foreground"
                              />

                              <div className="relative flex items-center">
                                <Input
                                  type={isSecret && !isRevealed ? "password" : "text"}
                                  inputMode={row.kind === "port" ? "numeric" : "text"}
                                  value={row.value}
                                  onChange={(e) =>
                                    updateAccessRow(card.id, row.id, {
                                      value:
                                        row.kind === "port"
                                          ? e.target.value.replace(/\D/g, "").slice(0, 5)
                                          : e.target.value,
                                    })
                                  }
                                  disabled={isLocked}
                                  placeholder={isSecret ? "•••" : "Valor"}
                                  className={cn(
                                    "h-8 font-mono text-xs",
                                    isSecret ? "pr-14" : "pr-8",
                                  )}
                                />
                                <div className="absolute right-1 flex items-center gap-0.5">
                                  {isSecret && (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                      onClick={() => toggleReveal(revealKey)}
                                      aria-label={
                                        isRevealed ? "Ocultar senha" : "Mostrar senha"
                                      }
                                      title={
                                        isRevealed ? "Ocultar senha" : "Mostrar senha"
                                      }
                                    >
                                      {isRevealed ? (
                                        <EyeOff className="h-3.5 w-3.5" />
                                      ) : (
                                        <Eye className="h-3.5 w-3.5" />
                                      )}
                                    </Button>
                                  )}
                                  {row.value && (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                      onClick={() => void copySecretOrValue(row.value)}
                                      aria-label="Copiar"
                                      title="Copiar"
                                    >
                                      <Copy className="h-3 w-3" />
                                    </Button>
                                  )}
                                </div>
                              </div>

                              {!isLocked && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                  onClick={() =>
                                    updateDoc(
                                      (prev) => ({
                                        ...prev,
                                        accessCards: prev.accessCards.map((c) =>
                                          c.id !== card.id
                                            ? c
                                            : {
                                                ...c,
                                                rows: c.rows.filter(
                                                  (r) => r.id !== row.id,
                                                ),
                                              },
                                        ),
                                      }),
                                      `access:${card.id}`,
                                    )
                                  }
                                  title="Remover linha"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              )}
                            </div>
                          );
                        })}

                        {!isLocked && (
                          <div className="flex gap-2 pt-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => addAccessRow(card.id, false)}
                            >
                              + Campo
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => addAccessRow(card.id, true)}
                            >
                              + Senha
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 03. Situação da Implantação */}
          <Card className="border-muted/60 shadow-sm">
            <CardHeader className="flex flex-col gap-2 border-b bg-muted/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-sm font-bold text-foreground">
                  03. Situação da Implantação
                </CardTitle>
                <CardDescription className="text-xs">
                  Organize os tópicos da implantação com formatação rica (listas, negritos
                  e parágrafos).
                </CardDescription>
              </div>
              {!isLocked && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    updateDoc((prev) => ({
                      ...prev,
                      situationTopics: [
                        ...prev.situationTopics,
                        {
                          id: `sit-${crypto.randomUUID()}`,
                          title: `${prev.situationTopics.length + 1}. Novo Tópico`,
                          content: "",
                        },
                      ],
                    }))
                  }
                  className="h-8 gap-1.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar Tópico
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-4 p-4">
              {hubContext.hasAdherenceGap && !isLocked && (
                <div className="flex flex-col justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs sm:flex-row sm:items-center">
                  <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Gap de Aderência registrado no projeto
                      {hubContext.adherenceDevTicket
                        ? ` (Dev #${hubContext.adherenceDevTicket})`
                        : ""}
                      .
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleInsertAdherenceGap}
                    className="h-7 shrink-0 text-[11px]"
                  >
                    Inserir como tópico
                  </Button>
                </div>
              )}

              {localDoc.situationTopics.map((topic, index) => (
                <div key={topic.id} className="space-y-2 rounded-lg border p-3">
                  <div className="flex items-center gap-2">
                    <Input
                      value={topic.title}
                      onChange={(e) =>
                        updateDoc((prev) => ({
                          ...prev,
                          situationTopics: prev.situationTopics.map((t) =>
                            t.id === topic.id ? { ...t, title: e.target.value } : t,
                          ),
                        }))
                      }
                      disabled={isLocked}
                      className="h-8 text-xs font-bold"
                    />
                    {!isLocked && (
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={index === 0}
                          onClick={() => moveSituationTopic(index, -1)}
                          title="Mover para cima"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={index === localDoc.situationTopics.length - 1}
                          onClick={() => moveSituationTopic(index, 1)}
                          title="Mover para baixo"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={() =>
                            updateDoc((prev) => ({
                              ...prev,
                              situationTopics: prev.situationTopics.filter(
                                (t) => t.id !== topic.id,
                              ),
                            }))
                          }
                          title="Remover tópico"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>

                  <RichTextEditor
                    key={`${topic.id}-${syncEpoch}`}
                    content={topic.content}
                    onChange={(content) =>
                      updateDoc((prev) => ({
                        ...prev,
                        situationTopics: prev.situationTopics.map((t) =>
                          t.id === topic.id ? { ...t, content } : t,
                        ),
                      }))
                    }
                    editable={!isLocked}
                    enableVoice={!isLocked}
                    projectId={project.id}
                    requestedBy={fullName}
                    placeholder="Descreva as atividades, ocorrências e observações deste tópico..."
                    compact
                  />
                </div>
              ))}

              {/* Sub-bloco colapsável: Acompanhamento Diário (Relatos por Data) */}
              <div className="space-y-2.5 border-t pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDailyLogs((v) => !v)}
                    className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"
                  >
                    {showDailyLogs || localDoc.dailyLogs.length > 0 ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    Acompanhamento Diário ({localDoc.dailyLogs.length})
                  </button>
                  {!isLocked && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setShowDailyLogs(true);
                        const today = new Date().toLocaleDateString("en-CA");
                        updateDoc((prev) => ({
                          ...prev,
                          dailyLogs: [
                            ...prev.dailyLogs,
                            {
                              id: `log-${crypto.randomUUID()}`,
                              date: today,
                              description: "",
                            },
                          ],
                        }));
                      }}
                      className="h-7 gap-1 px-2.5 text-[11px]"
                    >
                      <Plus className="h-3 w-3" />
                      Adicionar Relato por Data
                    </Button>
                  )}
                </div>

                {(showDailyLogs || localDoc.dailyLogs.length > 0) && (
                  <div className="space-y-2.5">
                    {localDoc.dailyLogs.length === 0 ? (
                      <p className="rounded-lg border border-dashed bg-muted/10 py-2.5 text-center text-xs text-muted-foreground">
                        Nenhum relato diário cadastrado.
                      </p>
                    ) : (
                      localDoc.dailyLogs.map((log) => (
                        <div
                          key={log.id}
                          className="space-y-2 rounded-lg border bg-muted/10 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Label className="text-[11px] font-semibold">Data:</Label>
                              <Input
                                type="date"
                                value={log.date}
                                onChange={(e) =>
                                  updateDoc((prev) => ({
                                    ...prev,
                                    dailyLogs: prev.dailyLogs.map((l) =>
                                      l.id === log.id ? { ...l, date: e.target.value } : l,
                                    ),
                                  }))
                                }
                                disabled={isLocked}
                                className="h-8 w-36 text-xs"
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              {!isLocked && (
                                <VoiceDictationButton
                                  projectId={project.id}
                                  requestedBy={fullName}
                                  onApply={(text, mode) =>
                                    updateDoc((prev) => ({
                                      ...prev,
                                      dailyLogs: prev.dailyLogs.map((l) =>
                                        l.id === log.id
                                          ? {
                                              ...l,
                                              description:
                                                mode === "append" && l.description
                                                  ? `${l.description}\n\n${text}`
                                                  : text,
                                            }
                                          : l,
                                      ),
                                    }))
                                  }
                                />
                              )}
                              {!isLocked && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                  onClick={() =>
                                    updateDoc((prev) => ({
                                      ...prev,
                                      dailyLogs: prev.dailyLogs.filter(
                                        (l) => l.id !== log.id,
                                      ),
                                    }))
                                  }
                                  title="Remover relato"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                          <Textarea
                            value={log.description}
                            onChange={(e) =>
                              updateDoc((prev) => ({
                                ...prev,
                                dailyLogs: prev.dailyLogs.map((l) =>
                                  l.id === log.id
                                    ? { ...l, description: e.target.value }
                                    : l,
                                ),
                              }))
                            }
                            disabled={isLocked}
                            rows={2}
                            placeholder="Atividades realizadas nesta data..."
                            className="text-xs"
                          />
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* 04. Movimentações Pós-Virada */}
          <Card className="border-muted/60 shadow-sm">
            <CardHeader className="flex flex-col gap-2 border-b bg-muted/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-sm font-bold text-foreground">
                  04. Movimentações Pós-Virada
                </CardTitle>
                <CardDescription className="text-xs">
                  {isMovementsStandardized ? (
                    <>
                      Indicadores padronizados para <strong>{project.systemType}</strong>.
                      Você pode ajustar rótulos ou adicionar novos campos.
                    </>
                  ) : (
                    <>
                      Estrutura preparada para <strong>{project.systemType}</strong>{" "}
                      (indicadores oficiais em definição; edite ou adicione conforme a
                      operação em campo).
                    </>
                  )}
                </CardDescription>
              </div>
              {!isLocked && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={restoreSystemMetricsPreset}
                    className="h-8 gap-1.5 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Padrão {project.systemType}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addMetric}
                    className="h-8 gap-1.5 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Indicador
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-4 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="dtc-mov-start" className="text-[11px] font-semibold">
                    Período — Início
                  </Label>
                  <Input
                    id="dtc-mov-start"
                    type="date"
                    value={localDoc.movementsPeriodStart}
                    onChange={(e) =>
                      updateDoc(
                        (p) => ({ ...p, movementsPeriodStart: e.target.value }),
                        "movementsPeriodStart",
                      )
                    }
                    disabled={isLocked}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="dtc-mov-end" className="text-[11px] font-semibold">
                    Período — Fim
                  </Label>
                  <Input
                    id="dtc-mov-end"
                    type="date"
                    value={localDoc.movementsPeriodEnd}
                    onChange={(e) =>
                      updateDoc(
                        (p) => ({ ...p, movementsPeriodEnd: e.target.value }),
                        "movementsPeriodEnd",
                      )
                    }
                    disabled={isLocked}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {localDoc.movementsMetrics.map((metric) => (
                  <div
                    key={metric.id}
                    className="flex flex-col gap-2 rounded-lg border bg-muted/10 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Input
                        value={metric.label}
                        onChange={(e) =>
                          updateDoc((prev) => ({
                            ...prev,
                            movementsMetrics: prev.movementsMetrics.map((m) =>
                              m.id === metric.id ? { ...m, label: e.target.value } : m,
                            ),
                          }))
                        }
                        disabled={isLocked}
                        className="h-7 border-transparent bg-transparent px-1 text-[11px] font-semibold focus-visible:border-input focus-visible:bg-background"
                      />
                      {!isLocked && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 shrink-0 text-muted-foreground hover:text-destructive"
                          onClick={() =>
                            updateDoc((prev) => ({
                              ...prev,
                              movementsMetrics: prev.movementsMetrics.filter(
                                (m) => m.id !== metric.id,
                              ),
                            }))
                          }
                          title="Remover indicador"
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      )}
                    </div>
                    <Input
                      type="number"
                      min={0}
                      step={1}
                      inputMode="numeric"
                      value={metric.value}
                      onChange={(e) =>
                        updateDoc((prev) => ({
                          ...prev,
                          movementsMetrics: prev.movementsMetrics.map((m) =>
                            m.id === metric.id
                              ? { ...m, value: sanitizeNonNegativeInt(e.target.value) }
                              : m,
                          ),
                        }))
                      }
                      disabled={isLocked}
                      className="h-10 font-mono text-lg font-bold"
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-1">
                <Label htmlFor="dtc-mov-notes" className="text-[11px] font-semibold">
                  Nota sobre o Período / Testes
                </Label>
                <Textarea
                  id="dtc-mov-notes"
                  value={localDoc.movementsNotes}
                  onChange={(e) =>
                    updateDoc((p) => ({ ...p, movementsNotes: e.target.value }))
                  }
                  disabled={isLocked}
                  rows={2}
                  placeholder="Ex.: Indique caso algum número tenha sido gerado em caráter de teste..."
                  className="text-xs"
                />
              </div>
            </CardContent>
          </Card>

          {/* 05. Equipe Local da Serventia */}
          <Card id="sec-equipe-local" className="border-muted/60 shadow-sm">
            <CardHeader className="flex flex-col gap-2 border-b bg-muted/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-sm font-bold text-foreground">
                  05. Equipe Local da Serventia
                </CardTitle>
                <CardDescription className="text-xs">
                  Colaboradores treinados no cartório. Marcar como{" "}
                  <strong>Key User</strong> sincroniza automaticamente na Seção 01 e no
                  documento final.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <DtcContactsWhatsappMenu doc={localDoc} serventia={hubContext.serventia} />
                {!isLocked && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      updateDoc((prev) => ({
                        ...prev,
                        localTeam: [
                          ...prev.localTeam,
                          {
                            id: `team-${crypto.randomUUID()}`,
                            name: "",
                            role: "Escrevente",
                            department: "",
                            phone: "",
                            isKeyUser: false,
                            description: "",
                          },
                        ],
                      }))
                    }
                    className="h-8 gap-1.5 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar Pessoa
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-4">
              {localDoc.localTeam.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  Nenhum colaborador local cadastrado. Clique em "Adicionar Pessoa".
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {localDoc.localTeam.map((member) => (
                    <div
                      key={member.id}
                      className={cn(
                        "space-y-2.5 rounded-lg border p-3",
                        member.isKeyUser && "border-primary/30 bg-primary/[0.02]",
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Switch
                            id={`ku-${member.id}`}
                            checked={member.isKeyUser}
                            onCheckedChange={(checked) =>
                              updateDoc((prev) => ({
                                ...prev,
                                localTeam: prev.localTeam.map((m) =>
                                  m.id === member.id ? { ...m, isKeyUser: checked } : m,
                                ),
                              }))
                            }
                            disabled={isLocked}
                          />
                          <Label
                            htmlFor={`ku-${member.id}`}
                            className="flex cursor-pointer items-center gap-1 text-[11px] font-semibold"
                          >
                            <Star
                              className={cn(
                                "h-3.5 w-3.5",
                                member.isKeyUser
                                  ? "fill-primary text-primary"
                                  : "text-muted-foreground",
                              )}
                            />
                            Key User
                          </Label>
                        </div>

                        {!isLocked && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            onClick={() =>
                              updateDoc((prev) => ({
                                ...prev,
                                localTeam: prev.localTeam.filter(
                                  (m) => m.id !== member.id,
                                ),
                              }))
                            }
                            title="Remover pessoa"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <Input
                          value={member.name}
                          onChange={(e) =>
                            updateDoc((prev) => ({
                              ...prev,
                              localTeam: prev.localTeam.map((m) =>
                                m.id === member.id ? { ...m, name: e.target.value } : m,
                              ),
                            }))
                          }
                          disabled={isLocked}
                          placeholder="Nome (ex.: Andrea)"
                          className="h-8 text-xs font-semibold"
                        />
                        <Input
                          value={member.role}
                          onChange={(e) =>
                            updateDoc((prev) => ({
                              ...prev,
                              localTeam: prev.localTeam.map((m) =>
                                m.id === member.id ? { ...m, role: e.target.value } : m,
                              ),
                            }))
                          }
                          disabled={isLocked}
                          placeholder="Cargo (ex.: Escrevente)"
                          className="h-8 text-xs"
                        />
                        <Select
                          value={member.department || "none"}
                          onValueChange={(val) =>
                            updateDoc((prev) => ({
                              ...prev,
                              localTeam: prev.localTeam.map((m) =>
                                m.id === member.id
                                  ? { ...m, department: val === "none" ? "" : val }
                                  : m,
                              ),
                            }))
                          }
                          disabled={isLocked}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder="Setor" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none" className="text-xs">
                              Setor não informado
                            </SelectItem>
                            {DTC_DEPARTMENT_OPTIONS.map((dep) => (
                              <SelectItem key={dep} value={dep} className="text-xs">
                                {dep}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <div className="relative flex items-center">
                          <Input
                            type="tel"
                            inputMode="tel"
                            maxLength={15}
                            value={member.phone || ""}
                            onChange={(e) =>
                              updateDoc((prev) => ({
                                ...prev,
                                localTeam: prev.localTeam.map((m) =>
                                  m.id === member.id
                                    ? { ...m, phone: formatPhoneBr(e.target.value) }
                                    : m,
                                ),
                              }))
                            }
                            disabled={isLocked}
                            placeholder="WhatsApp / Telefone"
                            className="h-8 pr-8 text-xs"
                          />
                          {member.phone && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => openWhatsappDirectChat(member.phone)}
                              className="absolute right-0.5 h-6 w-6 text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700"
                              title="Abrir no WhatsApp"
                            >
                              <MessageSquare className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </div>

                      <Textarea
                        value={member.description}
                        onChange={(e) =>
                          updateDoc((prev) => ({
                            ...prev,
                            localTeam: prev.localTeam.map((m) =>
                              m.id === member.id
                                ? { ...m, description: e.target.value }
                                : m,
                            ),
                          }))
                        }
                        disabled={isLocked}
                        rows={2}
                        placeholder="Rotinas e responsabilidades assumidas no sistema"
                        className="text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 06. Pontos Positivos & Ganhos Operacionais */}
          <Card className="border-muted/60 shadow-sm">
            <CardHeader className="border-b bg-muted/20 px-4 py-3">
              <CardTitle className="text-sm font-bold text-foreground">
                06. Pontos Positivos &amp; Ganhos Operacionais
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5 p-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Pontos Positivos Rápidos
                  </Label>
                  {!isLocked && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        updateDoc((prev) => ({
                          ...prev,
                          positivePoints: [...prev.positivePoints, ""],
                        }))
                      }
                      className="h-7 gap-1 px-2.5 text-[11px]"
                    >
                      <Plus className="h-3 w-3" />
                      Adicionar Ponto
                    </Button>
                  )}
                </div>

                {localDoc.positivePoints.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Nenhum ponto positivo rápido adicionado.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {localDoc.positivePoints.map((point, idx) => (
                      <div key={idx} className="flex items-start gap-2">
                        <Textarea
                          value={point}
                          onChange={(e) =>
                            updateDoc((prev) => ({
                              ...prev,
                              positivePoints: prev.positivePoints.map((p, i) =>
                                i === idx ? e.target.value : p,
                              ),
                            }))
                          }
                          disabled={isLocked}
                          rows={2}
                          placeholder="Descreva um ponto positivo observado na implantação..."
                          className="text-xs"
                        />
                        {!isLocked && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                            onClick={() =>
                              updateDoc((prev) => ({
                                ...prev,
                                positivePoints: prev.positivePoints.filter(
                                  (_, i) => i !== idx,
                                ),
                              }))
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <DtcOperationalGainsEditor
                gains={localDoc.operationalGains}
                onChange={(operationalGains) =>
                  updateDoc((prev) => ({ ...prev, operationalGains }))
                }
                disabled={isLocked}
                projectId={project.id}
                requestedBy={fullName}
                syncEpoch={syncEpoch}
              />
            </CardContent>
          </Card>

          {/* 07. Pendências, Sugestões de Melhoria & Chamados (0800) */}
          <DtcPendingSuggestionsTicketsEditor
            pendingItems={localDoc.pendingItems}
            suggestions={localDoc.improvementSuggestions}
            tickets={localDoc.pendingTickets}
            onChangePending={(pendingItems) =>
              updateDoc((prev) => ({ ...prev, pendingItems }))
            }
            onChangeSuggestions={(improvementSuggestions) =>
              updateDoc((prev) => ({ ...prev, improvementSuggestions }))
            }
            onChangeTickets={(pendingTickets) =>
              updateDoc((prev) => ({ ...prev, pendingTickets }))
            }
            disabled={isLocked}
            projectId={project.id}
            requestedBy={fullName}
            syncEpoch={syncEpoch}
          />

          {/* 08. Satisfação do Cliente, Considerações Finais & Seções Complementares */}
          <Card className="border-muted/60 shadow-sm">
            <CardHeader className="border-b bg-muted/20 px-4 py-3">
              <CardTitle className="text-sm font-bold text-foreground">
                08. Satisfação do Cliente &amp; Considerações Finais
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5 p-4">
              {/* Avaliação 1-5 estrelas */}
              <div className="flex flex-col items-start justify-between gap-3 rounded-lg border bg-muted/25 p-3 sm:flex-row sm:items-center">
                <div>
                  <Label className="text-xs font-bold text-foreground">
                    Satisfação do Cliente
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Avalie a recepção e satisfação percebida do cartório na virada.
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      disabled={isLocked}
                      onClick={() =>
                        updateDoc((prev) => ({
                          ...prev,
                          clientSatisfactionScore:
                            prev.clientSatisfactionScore === star ? 0 : star,
                        }))
                      }
                      className="transition-transform hover:scale-110 disabled:cursor-not-allowed disabled:opacity-60"
                      aria-label={`Nota ${star} de 5`}
                    >
                      <Star
                        className={cn(
                          "h-6 w-6 transition-colors",
                          (localDoc.clientSatisfactionScore ?? 0) >= star
                            ? "fill-amber-400 text-amber-400"
                            : "fill-none text-muted-foreground/40 hover:text-amber-300",
                        )}
                      />
                    </button>
                  ))}
                  {(localDoc.clientSatisfactionScore ?? 0) > 0 && (
                    <span className="ml-2 text-xs font-bold text-amber-600 dark:text-amber-400">
                      {DTC_SATISFACTION_LABELS[localDoc.clientSatisfactionScore ?? 0]}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2 border-t pt-4">
                <div className="flex flex-col items-stretch justify-between gap-2 sm:flex-row sm:items-center">
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Considerações Finais
                  </Label>
                  {!isLocked && canExecuteAi && (
                    <div className="flex items-center gap-2">
                      {aiRunning && aiJob && (
                        <button
                          type="button"
                          onClick={() => void cancelAiJob(aiJob)}
                          className="text-[11px] text-muted-foreground underline underline-offset-2 hover:text-destructive"
                        >
                          Cancelar
                        </button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={aiRunning || !aiWorkerOnline || !aiHasEnough}
                        title={aiDisabledReason}
                        onClick={handleGenerateAi}
                        className="h-7 gap-1.5 text-xs"
                      >
                        {aiRunning ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-primary" />
                        )}
                        {aiRunning ? "Gerando..." : "Gerar com IA"}
                      </Button>
                    </div>
                  )}
                </div>

                {aiRunning && aiJob?.progress && (
                  <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                    <span className="truncate">{aiJob.progress}</span>
                  </p>
                )}
                {!aiWorkerOnline && !aiRunning && !isLocked && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    Gerador da IA offline no momento — a geração automática volta assim
                    que o worker estiver ativo.
                  </p>
                )}
                {aiEditorKey > 0 && !aiRunning && (
                  <div className="flex items-start gap-2 rounded-md border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      <strong>Texto gerado por IA.</strong> Revise o rascunho antes de
                      finalizar a transição.
                    </span>
                  </div>
                )}

                <RichTextEditor
                  key={`final-${syncEpoch}-${aiEditorKey}`}
                  content={localDoc.finalConsiderations}
                  onChange={(finalConsiderations) =>
                    updateDoc((prev) => ({ ...prev, finalConsiderations }))
                  }
                  editable={!isLocked}
                  enableVoice={!isLocked}
                  projectId={project.id}
                  requestedBy={fullName}
                  placeholder="Registre o fechamento da implantação, orientações gerais para o Pós-Implantação e Help Desk (0800)..."
                  compact
                />

                <AlertDialog open={aiConfirmOpen} onOpenChange={setAiConfirmOpen}>
                  <AlertDialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] overflow-y-auto sm:max-w-lg">
                    <AlertDialogHeader>
                      <AlertDialogTitle>Substituir as Considerações Finais?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Já existe conteúdo nas Considerações Finais. Gerar com IA vai{" "}
                        <strong>substituir</strong> o texto atual quando o rascunho ficar
                        pronto. Deseja continuar?
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Manter o atual</AlertDialogCancel>
                      <AlertDialogAction onClick={doEnqueueAi}>
                        Substituir e gerar
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>

              {/* Seções Complementares */}
              <div className="space-y-3 border-t pt-4">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Seções Complementares
                  </Label>
                  {!isLocked && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        updateDoc((prev) => ({
                          ...prev,
                          customSections: [
                            ...prev.customSections,
                            {
                              id: `custom-${crypto.randomUUID()}`,
                              title: "Observações Adicionais",
                              content: "",
                            },
                          ],
                        }))
                      }
                      className="h-7 gap-1 px-2.5 text-[11px]"
                    >
                      <Plus className="h-3 w-3" />
                      Nova Seção
                    </Button>
                  )}
                </div>

                {localDoc.customSections.map((sec) => (
                  <div key={sec.id} className="space-y-2 rounded-lg border p-3">
                    <div className="flex items-center gap-2">
                      <Input
                        value={sec.title}
                        onChange={(e) =>
                          updateDoc((prev) => ({
                            ...prev,
                            customSections: prev.customSections.map((s) =>
                              s.id === sec.id ? { ...s, title: e.target.value } : s,
                            ),
                          }))
                        }
                        disabled={isLocked}
                        className="h-8 text-xs font-bold"
                      />
                      {!isLocked && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={() =>
                            updateDoc((prev) => ({
                              ...prev,
                              customSections: prev.customSections.filter(
                                (s) => s.id !== sec.id,
                              ),
                            }))
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                    <RichTextEditor
                      key={`${sec.id}-${syncEpoch}`}
                      content={sec.content}
                      onChange={(content) =>
                        updateDoc((prev) => ({
                          ...prev,
                          customSections: prev.customSections.map((s) =>
                            s.id === sec.id ? { ...s, content } : s,
                          ),
                        }))
                      }
                      editable={!isLocked}
                      placeholder="Conteúdo da seção personalizada..."
                      compact
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Action Bar inferior com Destinatários Dinâmicos (TO / CC) */}
          {canEdit && (
            <Card className="border-muted/50 shadow-sm">
              <CardContent className="flex flex-col gap-3 p-3.5">
                <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {!isCompleted ? (
                      <>
                        <span className="font-medium text-foreground">
                          {draftSaveMessage}.
                        </span>
                        <span>
                          Anexos no disparo:{" "}
                          <strong className="text-foreground">
                            PDF + HTML
                            {signedAttachments.length > 0
                              ? ` + ${signedAttachments.length} documento(s) assinado(s)`
                              : ""}
                          </strong>
                          .
                        </span>
                      </>
                    ) : (
                      <span>
                        Documento finalizado
                        {transition.submitted_at
                          ? ` em ${formatDateBr(transition.submitted_at)}`
                          : ""}
                        . Edição bloqueada.
                      </span>
                    )}
                    <StageDispatchBadge
                      compact
                      stageId="transition"
                      dispatchDone={transition.email_dispatch_done}
                      dispatchedAt={transition.email_dispatched_at}
                      dispatchedBy={transition.email_dispatched_by ?? undefined}
                    />
                  </div>

                  <div className="grid w-full grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:ml-auto sm:flex sm:w-auto">
                    {!isCompleted ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleSaveDraft}
                          disabled={saveMutation.isPending || finalizeMutation.isPending}
                          className="h-10 w-full gap-1.5 text-xs font-semibold sm:h-8 sm:w-auto"
                        >
                          {draftSaveStatus === "saving" ? (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Save className="h-3.5 w-3.5" />
                          )}
                          {draftSaveStatus === "saving"
                            ? "Salvando..."
                            : "Salvar rascunho"}
                        </Button>
                        <Button
                          type="button"
                          onClick={handleFinalize}
                          disabled={finalizeMutation.isPending}
                          className="h-10 w-full gap-1.5 bg-green-600 text-xs font-semibold text-white hover:bg-green-700 sm:h-8 sm:w-auto"
                        >
                          {finalizeMutation.isPending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          Finalizar &amp; Enviar Transição
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleReopen}
                        disabled={reopenMutation.isPending}
                        className="h-10 w-full gap-1.5 text-xs font-semibold sm:h-8 sm:w-auto"
                      >
                        <Undo className="h-3.5 w-3.5" />
                        Reabrir para Edição
                      </Button>
                    )}
                  </div>
                </div>

                {/* Destinatários dinâmicos do Mapeamento Operacional */}
                {(toRecipientsDisplay.length > 0 || ccRecipientsDisplay.length > 0) && (
                  <div className="space-y-1.5 border-t pt-2.5 text-[11px] text-muted-foreground">
                    {toRecipientsDisplay.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-foreground">
                          Para (TO):
                        </span>
                        {toRecipientsDisplay.map((r) => (
                          <Badge
                            key={`to-${r.email}`}
                            variant="secondary"
                            className="px-1.5 py-0 text-[10px] font-normal"
                            title={r.email}
                          >
                            {r.label}
                            {r.onVacation && (
                              <span className="ml-1 text-amber-600">🌴</span>
                            )}
                          </Badge>
                        ))}
                      </div>
                    )}
                    {ccRecipientsDisplay.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-foreground">
                          Cópia (CC):
                        </span>
                        {ccRecipientsDisplay.map((r) => (
                          <Badge
                            key={`cc-${r.email}`}
                            variant="outline"
                            className="px-1.5 py-0 text-[10px] font-normal"
                            title={r.email}
                          >
                            {r.label}
                            {r.onVacation && (
                              <span className="ml-1 text-amber-600">🌴</span>
                            )}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
