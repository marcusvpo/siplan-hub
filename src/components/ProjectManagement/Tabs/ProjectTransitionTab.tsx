import React from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileDown,
  Globe,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StageDispatchBadge } from "@/components/ProjectManagement/StageDispatchBadge";
import { DtcSignedAttachmentsCard } from "@/components/Dtc/DtcSignedAttachmentsCard";
import { usePermissions } from "@/hooks/usePermissions";
import { useSystemRecipientsPreview } from "@/hooks/useOperationalMapping";
import {
  useCreateProjectKnowledgeTransition,
  useProjectKnowledgeTransition,
} from "@/hooks/useProjectKnowledgeTransition";
import {
  downloadTransitionInteractiveHtml,
  formatPeriodBr,
  hasSubstantialLegacyDtc,
  normalizeTransitionDocument,
} from "@/modules/dtc";
import { downloadPdfDocument } from "@/modules/pdf";
import { KnowledgeTransitionReportTemplate } from "@/modules/pdf/templates/KnowledgeTransitionReportTemplate";
import type { ProjectV2 } from "@/types/ProjectV2";
import { toast } from "sonner";

interface ProjectTransitionTabProps {
  project: ProjectV2;
  onNavigateAway?: () => void;
}

export function ProjectTransitionTab({
  project,
  onNavigateAway,
}: ProjectTransitionTabProps) {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission("implantadores_transicao", "edit");

  const { data: transition, isLoading } = useProjectKnowledgeTransition(project.id);
  const { data: dynamicRecipients = [] } = useSystemRecipientsPreview(project.systemType);
  const createMutation = useCreateProjectKnowledgeTransition();
  const [exportingPdf, setExportingPdf] = React.useState(false);

  const postSpecialists = React.useMemo(
    () =>
      dynamicRecipients
        .filter((r) => r.bucket === "pos_implantacao")
        .map((r) => r.full_name),
    [dynamicRecipients],
  );

  const openEditor = (mode?: "view") => {
    onNavigateAway?.();
    navigate(
      mode === "view"
        ? `/projects/${project.id}/transition?mode=view`
        : `/projects/${project.id}/transition`,
    );
  };

  const handleGenerate = async () => {
    try {
      await createMutation.mutateAsync(project);
      toast.success("Documento de Transição inicializado com os dados do projeto.");
      openEditor();
    } catch (err) {
      console.error(err);
      toast.error("Não foi possível inicializar o Documento de Transição.");
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-3 py-4">
        <div className="h-14 w-full animate-pulse rounded-lg bg-muted" />
        <div className="h-28 w-full animate-pulse rounded-lg bg-muted" />
      </div>
    );
  }

  if (!transition) {
    const hasLegacy = hasSubstantialLegacyDtc(project.customFields?.dtc);
    return (
      <div className="flex flex-col items-center justify-center space-y-3 rounded-lg border border-dashed bg-muted/10 p-6 text-center">
        <div className="space-y-1">
          <h4 className="text-sm font-bold text-foreground">
            {hasLegacy
              ? "Dados de DTC da versão anterior encontrados"
              : "Documento de Transição (DTC) Pendente"}
          </h4>
          <p className="max-w-md text-xs text-muted-foreground">
            {hasLegacy ? (
              <>
                Detectamos um Documento de Transição preenchido anteriormente para{" "}
                <strong>{project.clientName}</strong>. Ao clicar abaixo, todos os relatos,
                ganhos, pendências, sugestões e equipe serão adaptados automaticamente para o
                novo formato sem perder nenhuma informação.
              </>
            ) : (
              <>
                Gere o Documento de Transição de Conhecimento para{" "}
                <strong>{project.systemType}</strong> com os acessos, situação,
                movimentações pós-virada, documentos assinados e equipe local para
                Pós-Implantação e Help Desk (0800).
              </>
            )}
          </p>
        </div>
        <Button
          onClick={handleGenerate}
          disabled={!canEdit || createMutation.isPending}
          size="sm"
          className="h-9 gap-1.5 px-4 text-xs font-semibold"
        >
          {createMutation.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" />
          )}
          {hasLegacy ? "Adaptar e Abrir DTC" : "Gerar Documento de Transição (DTC)"}
        </Button>
      </div>
    );
  }

  const normalizedDoc = normalizeTransitionDocument(transition.document_data, project);
  const signedAttachments = transition.signed_attachments || [];
  const postPeriod = formatPeriodBr(normalizedDoc.postStartDate, normalizedDoc.postEndDate);
  const isCompleted = transition.status === "completed";

  const handleExportPdf = async () => {
    try {
      setExportingPdf(true);
      const slug = (project.clientName || "Cartorio")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^\w-]+/g, "_")
        .slice(0, 60);
      await downloadPdfDocument(
        <KnowledgeTransitionReportTemplate
          doc={normalizedDoc}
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
  };

  const handleDownloadHtml = () => {
    downloadTransitionInteractiveHtml(normalizedDoc, project, {
      signedAttachments,
      postSpecialists,
    });
    toast.success("HTML interativo baixado.");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-4 rounded-lg border border-primary/20 bg-primary/5 p-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-start gap-3">
          <ClipboardCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div className="min-w-0 space-y-1">
            <h4 className="text-sm font-bold text-foreground">
              Documento de Transição Inicializado
            </h4>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Passagem de bastão de <strong>{project.systemType}</strong>
              {postPeriod ? ` · Pós-Implantação (${postPeriod})` : ""} · Help Desk
              (0800).
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Status:
              </span>
              <span
                className={
                  isCompleted
                    ? "rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400"
                    : "rounded-full border border-slate-500/20 bg-slate-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                }
              >
                {isCompleted ? "Finalizado" : "Rascunho"}
              </span>
              {transition.email_dispatch_skipped ? (
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200/90 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700/60 dark:bg-slate-800/60 dark:text-slate-300"
                  title={
                    transition.email_dispatch_skip_reason ||
                    "Cadastro anterior migrado sem disparo automático de e-mail"
                  }
                >
                  ✉️ Sem envio (Legado)
                </span>
              ) : (
                <StageDispatchBadge
                  compact
                  stageId="transition"
                  dispatchDone={transition.email_dispatch_done}
                  dispatchedAt={transition.email_dispatched_at}
                  dispatchedBy={transition.email_dispatched_by ?? undefined}
                />
              )}
              {normalizedDoc.operationalGains.length > 0 && (
                <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                  {normalizedDoc.operationalGains.length} ganho(s)
                </span>
              )}
              {normalizedDoc.pendingItems.filter((p) => p.status !== "Resolvido" && p.status !== "Cancelado").length > 0 && (
                <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                  {normalizedDoc.pendingItems.filter((p) => p.status !== "Resolvido" && p.status !== "Cancelado").length}{" "}
                  pendência(s)
                </span>
              )}
              {normalizedDoc.improvementSuggestions.length > 0 && (
                <span className="rounded-full border border-blue-500/20 bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-400">
                  {normalizedDoc.improvementSuggestions.length} sugestão(ões)
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => openEditor("view")}
            className="h-8 gap-1.5 px-3 text-xs font-semibold"
          >
            <Eye className="h-3.5 w-3.5" />
            Visualizar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleExportPdf}
            disabled={exportingPdf}
            className="h-8 gap-1.5 px-3 text-xs font-semibold"
          >
            {exportingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="h-3.5 w-3.5" />
            )}
            PDF
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleDownloadHtml}
            className="h-8 gap-1.5 px-3 text-xs font-semibold"
          >
            <Globe className="h-3.5 w-3.5" />
            HTML
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => openEditor()}
            className="h-8 gap-1.5 px-3 text-xs font-semibold"
          >
            {isCompleted ? "Abrir DTC" : "Acessar / Editar DTC"}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {signedAttachments.length > 0 && (
        <DtcSignedAttachmentsCard
          projectId={project.id}
          attachments={signedAttachments}
          readOnly
          compact
        />
      )}
    </div>
  );
}
