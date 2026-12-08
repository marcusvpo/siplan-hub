import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Loader2,
  Paperclip,
  Trash2,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DTC_SMTP_SAFE_TOTAL_BYTES,
  downloadDtcFile,
  formatDtcBytes,
  getDtcFileSignedUrl,
  useDeleteDtcAttachment,
  useUpdateDtcAttachmentMeta,
  useUploadDtcAttachments,
} from "@/hooks/useProjectKnowledgeTransition";
import {
  DTC_ATTACHMENT_CATEGORY_LABELS,
  formatDateBr,
  type DtcAttachmentCategory,
  type DtcSignedAttachment,
} from "@/modules/dtc";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const CATEGORIES: DtcAttachmentCategory[] = [
  "rat",
  "migracao_dados",
  "treinamentos",
  "outro",
];

interface DtcSignedAttachmentsCardProps {
  projectId: string;
  attachments: DtcSignedAttachment[];
  readOnly?: boolean;
  compact?: boolean;
  className?: string;
}

export function DtcSignedAttachmentsCard({
  projectId,
  attachments,
  readOnly = false,
  compact = false,
  className,
}: DtcSignedAttachmentsCardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedCategory, setSelectedCategory] =
    useState<DtcAttachmentCategory>("rat");
  const [busyId, setBusyId] = useState<string | null>(null);

  const uploadMutation = useUploadDtcAttachments();
  const updateMetaMutation = useUpdateDtcAttachmentMeta();
  const deleteMutation = useDeleteDtcAttachment();

  const totalBytes = attachments.reduce((sum, a) => sum + (a.size || 0), 0);
  const exceedsSafeEmailLimit = totalBytes > DTC_SMTP_SAFE_TOTAL_BYTES;

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length === 0) return;

    try {
      await uploadMutation.mutateAsync({
        projectId,
        files,
        category: selectedCategory,
        existingAttachments: attachments,
      });
      toast.success(
        files.length === 1
          ? "Documento anexado ao projeto e ao DTC."
          : `${files.length} documentos anexados ao projeto e ao DTC.`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Erro ao anexar documento.",
      );
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleView = async (att: DtcSignedAttachment) => {
    try {
      setBusyId(`view:${att.id}`);
      const url = await getDtcFileSignedUrl(att.storagePath);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Não foi possível abrir o documento.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDownload = async (att: DtcSignedAttachment) => {
    try {
      setBusyId(`dl:${att.id}`);
      await downloadDtcFile(att.storagePath, att.name);
    } catch {
      toast.error("Não foi possível baixar o documento.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCategoryChange = async (
    att: DtcSignedAttachment,
    category: DtcAttachmentCategory,
  ) => {
    try {
      await updateMetaMutation.mutateAsync({
        projectId,
        attachmentId: att.id,
        patch: { category },
        existingAttachments: attachments,
      });
    } catch {
      toast.error("Não foi possível atualizar a categoria do documento.");
    }
  };

  const handleDelete = async (att: DtcSignedAttachment) => {
    try {
      setBusyId(`del:${att.id}`);
      await deleteMutation.mutateAsync({
        projectId,
        attachment: att,
        existingAttachments: attachments,
      });
      toast.success(`"${att.name}" removido.`);
    } catch {
      toast.error("Não foi possível remover o documento.");
    } finally {
      setBusyId(null);
    }
  };

  if (readOnly && attachments.length === 0) {
    return null;
  }

  return (
    <Card className={cn("border-primary/20 shadow-sm", className)}>
      <CardHeader
        className={cn(
          "flex flex-col gap-2.5 border-b bg-primary/[0.03] sm:flex-row sm:items-center sm:justify-between",
          compact ? "px-3.5 py-2.5" : "px-4 py-3",
        )}
      >
        <div className="min-w-0 space-y-0.5">
          <CardTitle className="flex items-center gap-2 text-sm font-bold text-foreground">
            <Paperclip className="h-4 w-4 shrink-0 text-primary" />
            <span className="truncate">
              Documentos Assinados da Implantação
            </span>
            {attachments.length > 0 && (
              <Badge variant="secondary" className="text-[10px] font-bold">
                {attachments.length}
              </Badge>
            )}
          </CardTitle>
          <CardDescription className="text-xs">
            Anexe os documentos físicos digitalizados (RAT, Formalização de
            Migração / Catálogo de Conversão, Treinamentos). Eles ficam
            disponíveis para download no projeto e seguem em anexo no e-mail de
            transição.
          </CardDescription>
        </div>

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Select
              value={selectedCategory}
              onValueChange={(v) =>
                setSelectedCategory(v as DtcAttachmentCategory)
              }
            >
              <SelectTrigger className="h-9 w-full text-xs sm:h-8 sm:w-[205px]">
                <SelectValue placeholder="Tipo do documento" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((cat) => (
                  <SelectItem key={cat} value={cat} className="text-xs">
                    {DTC_ATTACHMENT_CATEGORY_LABELS[cat]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx"
              className="hidden"
              onChange={(e) => void handleFilesSelected(e)}
            />
            <Button
              type="button"
              size="sm"
              disabled={uploadMutation.isPending}
              onClick={() => fileInputRef.current?.click()}
              className="h-9 w-full gap-1.5 text-xs font-semibold sm:h-8 sm:w-auto"
            >
              {uploadMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {uploadMutation.isPending ? "Enviando..." : "Anexar Documentos"}
            </Button>
          </div>
        )}
      </CardHeader>

      <CardContent className={cn(compact ? "p-3" : "p-4", "space-y-3")}>
        {exceedsSafeEmailLimit && (
          <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Total anexado: <strong>{formatDtcBytes(totalBytes)}</strong>. Acima
              de 18 MB, servidores SMTP podem rejeitar anexos muito grandes —
              prefira PDFs compactados.
            </span>
          </div>
        )}

        {attachments.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed bg-muted/10 px-4 py-5 text-center">
            <FileCheck2 className="h-6 w-6 text-muted-foreground/60" />
            <p className="text-xs font-medium text-foreground">
              Nenhum documento assinado anexado ainda
            </p>
            <p className="max-w-md text-[11px] text-muted-foreground">
              Selecione o tipo acima (RAT, Migração/Conversão, Treinamentos) e
              clique em <strong>Anexar Documentos</strong>.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {attachments.map((att) => {
              const isViewing = busyId === `view:${att.id}`;
              const isDownloading = busyId === `dl:${att.id}`;
              const isDeleting = busyId === `del:${att.id}`;
              return (
                <div
                  key={att.id}
                  className="flex flex-col gap-2 rounded-lg border bg-card p-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="break-all text-xs font-semibold text-foreground">
                          {att.label || att.name}
                        </span>
                        <Badge
                          variant="outline"
                          className="border-primary/25 bg-primary/5 text-[10px] font-semibold text-primary"
                        >
                          {DTC_ATTACHMENT_CATEGORY_LABELS[att.category] ||
                            "Documento"}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDtcBytes(att.size)} · Enviado por{" "}
                        {att.uploadedBy || "Implantador"}
                        {att.uploadedAt ? ` em ${formatDateBr(att.uploadedAt)}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {!readOnly && (
                      <Select
                        value={att.category}
                        onValueChange={(v) =>
                          void handleCategoryChange(
                            att,
                            v as DtcAttachmentCategory,
                          )
                        }
                      >
                        <SelectTrigger className="h-8 w-[165px] text-[11px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CATEGORIES.map((cat) => (
                            <SelectItem key={cat} value={cat} className="text-xs">
                              {DTC_ATTACHMENT_CATEGORY_LABELS[cat]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isViewing}
                      onClick={() => void handleView(att)}
                      className="h-8 gap-1 px-2.5 text-xs"
                      title="Visualizar em nova aba"
                    >
                      {isViewing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      <span>Visualizar</span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isDownloading}
                      onClick={() => void handleDownload(att)}
                      className="h-8 gap-1 px-2.5 text-xs"
                      title="Baixar arquivo"
                    >
                      {isDownloading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      <span>Baixar</span>
                    </Button>

                    {!readOnly && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={isDeleting}
                        onClick={() => void handleDelete(att)}
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        title="Remover anexo"
                      >
                        {isDeleting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
