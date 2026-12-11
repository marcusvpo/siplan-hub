import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  FileDown,
  Globe,
  Info,
  Loader2,
  Mail,
  MailCheck,
  MailX,
  Paperclip,
  Star,
  User,
  Users,
} from "lucide-react";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import { getOperationalSystemStyle } from "@/components/Operational/OperationalBadges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePreviewRoutingRecipients } from "@/hooks/useNotificationRoutingRules";
import type {
  DtcDispatchRecipient,
  DtcLibraryItem,
} from "@/hooks/useProjectKnowledgeTransition";
import {
  DTC_SATISFACTION_LABELS,
  formatDateBr,
  formatPeriodBr,
} from "@/modules/dtc";
import { formatDispatchedDate } from "@/utils/date-formatters";
import { cn } from "@/lib/utils";

interface DtcLibraryDetailModalProps {
  item: DtcLibraryItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canEdit: boolean;
}

function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function isImplementerMatch(
  recipient: DtcDispatchRecipient,
  implementerName: string,
): boolean {
  if (!implementerName) return false;
  const imp = normalizeName(implementerName);
  const recName = normalizeName(recipient.name);
  if (!imp || !recName) return false;
  return recName === imp || recName.includes(imp) || imp.includes(recName);
}

function RecipientChips({
  label,
  recipients,
  implementerName,
  variant = "default",
}: {
  label: string;
  recipients: DtcDispatchRecipient[];
  implementerName: string;
  variant?: "default" | "preview";
}) {
  if (recipients.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label} ({recipients.length})
      </p>
      <div className="flex flex-wrap gap-1.5">
        {recipients.map((recipient) => {
          const isImp = isImplementerMatch(recipient, implementerName);
          return (
            <span
              key={`${label}-${recipient.email}`}
              title={recipient.email}
              className={cn(
                "inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 text-xs",
                variant === "preview"
                  ? "border-dashed border-border bg-muted/30 text-foreground/90"
                  : isImp
                    ? "border-primary/30 bg-primary/10 font-medium text-primary"
                    : "border-border/80 bg-muted/40 text-foreground",
              )}
            >
              <span className="truncate">{recipient.name || recipient.email}</span>
              {isImp && (
                <span className="shrink-0 rounded bg-primary/15 px-1 py-0.5 text-[9px] font-bold uppercase tracking-wide text-primary">
                  Implantador
                </span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function DtcLibraryDetailModal({
  item,
  open,
  onOpenChange,
  canEdit,
}: DtcLibraryDetailModalProps) {
  const navigate = useNavigate();

  const shouldPreviewDraft = open && Boolean(item) && item?.status === "draft";
  const { data: routingPreview, isLoading: isLoadingPreview } =
    usePreviewRoutingRecipients(
      shouldPreviewDraft ? "dtc_completed" : null,
      shouldPreviewDraft ? item?.systemType : undefined,
      shouldPreviewDraft ? item?.projectId : undefined,
    );

  const previewRecipients = useMemo(() => {
    if (!routingPreview) {
      return { to: [] as DtcDispatchRecipient[], cc: [] as DtcDispatchRecipient[] };
    }
    const nameByEmail = new Map<string, string>();
    for (const u of routingPreview.inapp_users || []) {
      if (u.email && u.full_name) {
        nameByEmail.set(u.email.toLowerCase(), u.full_name);
      }
    }
    const mapEmails = (emails: string[] = []): DtcDispatchRecipient[] =>
      emails.map((email) => ({
        email,
        name: nameByEmail.get(email.toLowerCase()) || email,
      }));
    return {
      to: mapEmails(routingPreview.to_emails),
      cc: mapEmails(routingPreview.cc_emails),
    };
  }, [routingPreview]);

  if (!item) return null;

  const systemStyle = getOperationalSystemStyle(item.systemType);
  const isCompleted = item.status === "completed";
  const postPeriod = formatPeriodBr(item.postStartDate, item.postEndDate);
  const deliveryDateBr = formatDateBr(item.deliveryDate);
  const updatedAtBr = formatDateBr(item.updatedAt);
  const submittedAtBr = item.submittedAt ? formatDispatchedDate(item.submittedAt) : "";
  const dispatchedAtBr = formatDispatchedDate(item.emailDispatchedAt);
  const totalGains = item.gainsCount + item.positivePointsCount;
  const satisfactionScore = item.satisfactionScore;
  const satisfactionLabel =
    satisfactionScore && satisfactionScore >= 1 && satisfactionScore <= 5
      ? DTC_SATISFACTION_LABELS[satisfactionScore]
      : "";

  const navigateAndClose = (path: string) => {
    onOpenChange(false);
    navigate(path);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl gap-0 overflow-hidden p-0">
        {/* Cabeçalho */}
        <DialogHeader className="space-y-2 border-b px-5 py-4 pr-12 text-left">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              variant="outline"
              className={cn("text-[11px] font-semibold", systemStyle.softClass)}
            >
              <span
                className={cn(
                  "mr-1.5 h-1.5 w-1.5 rounded-full",
                  systemStyle.dotClass,
                )}
              />
              {item.systemType}
              {item.submodule ? ` · ${item.submodule}` : ""}
            </Badge>

            {item.installedVersion && (
              <Badge
                variant="secondary"
                className="font-mono text-[11px] font-medium"
              >
                v{item.installedVersion}
              </Badge>
            )}

            {item.ticketNumber && (
              <EllevoTicketLink
                ticketNumber={item.ticketNumber}
                className="rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground"
              />
            )}

            <Badge
              className={cn(
                "ml-auto rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                isCompleted
                  ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : "border-slate-400/30 bg-slate-500/10 text-slate-700 dark:text-slate-300",
              )}
            >
              {isCompleted ? (
                <CheckCircle2 className="mr-1 h-3 w-3" />
              ) : (
                <Clock className="mr-1 h-3 w-3" />
              )}
              {isCompleted ? "Finalizado" : "Rascunho"}
            </Badge>
          </div>

          <DialogTitle className="break-words text-base font-bold leading-snug text-foreground sm:text-lg">
            {item.clientName}
          </DialogTitle>

          <DialogDescription className="text-xs text-muted-foreground">
            {isCompleted && submittedAtBr
              ? `Finalizado em ${submittedAtBr}`
              : updatedAtBr
                ? `Atualizado em ${updatedAtBr}`
                : "Documento de Transição de Conhecimento"}
            {item.submittedByName ? ` · por ${item.submittedByName}` : ""}
          </DialogDescription>
        </DialogHeader>

        {/* Corpo rolável */}
        <div className="max-h-[calc(88dvh-11rem)] space-y-5 overflow-y-auto px-5 py-4">
          {/* Resumo Operacional */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Resumo Operacional
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-lg border bg-muted/20 p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <User className="h-3.5 w-3.5 shrink-0 text-primary/80" />
                  <span>Implantador Responsável</span>
                </div>
                <p className="mt-1 truncate text-sm font-semibold text-foreground">
                  {item.implementerName || "Não definido"}
                </p>
              </div>

              <div className="rounded-lg border bg-muted/20 p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <Users className="h-3.5 w-3.5 shrink-0 text-primary/80" />
                  <span>Oficial / Contato Principal</span>
                </div>
                <p className="mt-1 truncate text-sm font-semibold text-foreground">
                  {item.officialName || "Não informado"}
                </p>
              </div>

              <div className="rounded-lg border bg-muted/20 p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-primary/80" />
                  <span>Pós-Implantação (10 dias úteis)</span>
                </div>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  {postPeriod || "A definir"}
                </p>
                {deliveryDateBr && (
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Entrega / Implantação: {deliveryDateBr}
                  </p>
                )}
              </div>

              <div className="rounded-lg border bg-muted/20 p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <Star className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  <span>Satisfação do Cliente</span>
                </div>
                {satisfactionScore ? (
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <div
                      className="flex items-center gap-0.5"
                      aria-label={`Nota ${satisfactionScore} de 5`}
                    >
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <Star
                          key={idx}
                          className={cn(
                            "h-3.5 w-3.5",
                            idx < satisfactionScore
                              ? "fill-amber-400 text-amber-500"
                              : "text-muted-foreground/30",
                          )}
                        />
                      ))}
                    </div>
                    <span className="text-xs font-semibold text-foreground">
                      {satisfactionScore}/5
                      {satisfactionLabel ? ` · ${satisfactionLabel}` : ""}
                    </span>
                  </div>
                ) : (
                  <p className="mt-1 text-sm font-medium text-muted-foreground">
                    Não avaliada
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Indicadores do Documento */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Indicadores do Documento
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <div className="rounded-lg border bg-card px-3 py-2.5 text-center">
                <p
                  className={cn(
                    "text-lg font-extrabold leading-none",
                    totalGains > 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-foreground",
                  )}
                >
                  {totalGains}
                </p>
                <p className="mt-1 text-[11px] font-medium text-muted-foreground">
                  Ganhos
                </p>
              </div>

              <div
                className={cn(
                  "rounded-lg border px-3 py-2.5 text-center",
                  item.openPendingCount > 0
                    ? "border-amber-500/30 bg-amber-500/5"
                    : "bg-card",
                )}
              >
                <p
                  className={cn(
                    "text-lg font-extrabold leading-none",
                    item.openPendingCount > 0
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-foreground",
                  )}
                >
                  {item.openPendingCount}
                </p>
                <p className="mt-1 text-[11px] font-medium text-muted-foreground">
                  {item.totalPendingCount > item.openPendingCount
                    ? `Pend. (${item.totalPendingCount})`
                    : "Pendências"}
                </p>
              </div>

              <div className="rounded-lg border bg-card px-3 py-2.5 text-center">
                <p className="text-lg font-extrabold leading-none text-foreground">
                  {item.suggestionsCount}
                </p>
                <p className="mt-1 text-[11px] font-medium text-muted-foreground">
                  Sugestões
                </p>
              </div>

              <div className="rounded-lg border bg-card px-3 py-2.5 text-center">
                <p className="text-lg font-extrabold leading-none text-foreground">
                  {item.localTeamCount}
                </p>
                <p className="mt-1 text-[11px] font-medium text-muted-foreground">
                  Equipe
                </p>
              </div>

              <div className="col-span-2 rounded-lg border bg-card px-3 py-2.5 text-center sm:col-span-1">
                <p className="text-lg font-extrabold leading-none text-foreground">
                  {item.attachmentsCount}
                </p>
                <p className="mt-1 text-[11px] font-medium text-muted-foreground">
                  Anexos
                </p>
              </div>
            </div>
          </section>

          {/* Registro de Disparo de E-mail */}
          <section className="overflow-hidden rounded-xl border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2.5">
              <div className="flex items-center gap-2">
                {item.emailDispatchDone ? (
                  <MailCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : item.emailDispatchSkipped ? (
                  <MailX className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                ) : (
                  <Mail className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                )}
                <h3 className="text-xs font-bold text-foreground">
                  Registro de Disparo de E-mail
                </h3>
              </div>

              {item.emailDispatchDone ? (
                <Badge className="border border-emerald-500/30 bg-emerald-500/10 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300">
                  Disparado
                  {item.dispatchAllRecipients.length > 0
                    ? ` (${item.dispatchAllRecipients.length})`
                    : ""}
                </Badge>
              ) : item.emailDispatchSkipped ? (
                <Badge className="border border-slate-300/80 bg-slate-100 text-[10px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  Sem envio (Legado)
                </Badge>
              ) : (
                <Badge className="border border-amber-500/30 bg-amber-500/10 text-[10px] font-medium text-amber-700 hover:bg-amber-500/10 dark:text-amber-300">
                  {isCompleted ? "Pendente de envio" : "Aguardando finalização"}
                </Badge>
              )}
            </div>

            <div className="space-y-3.5 p-4">
              {/* Metadados do disparo */}
              <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <User className="h-3.5 w-3.5 shrink-0" />
                  <span>Implantador:</span>
                  <span className="truncate font-semibold text-foreground">
                    {item.implementerName || "Não definido"}
                  </span>
                </div>

                {item.emailDispatchDone && (
                  <>
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <Calendar className="h-3.5 w-3.5 shrink-0" />
                      <span>Disparado em:</span>
                      <span className="truncate font-semibold text-foreground">
                        {dispatchedAtBr || "Registrado"}
                      </span>
                    </div>

                    {item.emailDispatchedBy && (
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        <MailCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>Disparado por:</span>
                        <span className="truncate font-semibold text-foreground">
                          {item.emailDispatchedBy}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <Paperclip className="h-3.5 w-3.5 shrink-0" />
                      <span>Anexos enviados:</span>
                      <span className="font-semibold text-foreground">
                        {item.dispatchAttachmentsCount} arquivo(s)
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* Estado 1: Disparado */}
              {item.emailDispatchDone && (
                <div className="space-y-3 border-t pt-3">
                  {item.dispatchToRecipients.length > 0 ||
                  item.dispatchCcRecipients.length > 0 ? (
                    <>
                      <RecipientChips
                        label="Para (TO)"
                        recipients={item.dispatchToRecipients}
                        implementerName={item.implementerName}
                      />
                      <RecipientChips
                        label="Cópia (CC)"
                        recipients={item.dispatchCcRecipients}
                        implementerName={item.implementerName}
                      />
                    </>
                  ) : item.dispatchAllRecipients.length > 0 ? (
                    <RecipientChips
                      label="Destinatários"
                      recipients={item.dispatchAllRecipients}
                      implementerName={item.implementerName}
                    />
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Disparo registrado sem lista detalhada de destinatários.
                    </p>
                  )}
                </div>
              )}

              {/* Estado 2: Legado sem envio */}
              {!item.emailDispatchDone && item.emailDispatchSkipped && (
                <div className="flex items-start gap-2.5 rounded-lg border border-slate-200/80 bg-slate-50/80 p-3 text-xs text-muted-foreground dark:border-slate-800 dark:bg-slate-900/50">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                  <div className="space-y-0.5">
                    <p className="font-medium text-foreground">
                      Cadastro anterior migrado e finalizado no HUB sem disparo
                      automático de e-mail.
                    </p>
                    {item.emailDispatchSkipReason && (
                      <p className="text-[11px] text-muted-foreground">
                        Motivo registrado: {item.emailDispatchSkipReason}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Estado 3: Rascunho com previsão ao vivo */}
              {!item.emailDispatchDone &&
                !item.emailDispatchSkipped &&
                !isCompleted && (
                  <div className="space-y-3 border-t pt-3">
                    <p className="text-xs text-muted-foreground">
                      O e-mail será disparado automaticamente ao finalizar este DTC.
                      Abaixo está a previsão de destinatários conforme o roteamento
                      atual do sistema{" "}
                      <strong className="text-foreground">{item.systemType}</strong>:
                    </p>

                    {isLoadingPreview ? (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                        Carregando previsão de destinatários...
                      </div>
                    ) : previewRecipients.to.length > 0 ||
                      previewRecipients.cc.length > 0 ? (
                      <div className="space-y-2.5">
                        <RecipientChips
                          label="Previsão · Para (TO)"
                          recipients={previewRecipients.to}
                          implementerName={item.implementerName}
                          variant="preview"
                        />
                        <RecipientChips
                          label="Previsão · Cópia (CC)"
                          recipients={previewRecipients.cc}
                          implementerName={item.implementerName}
                          variant="preview"
                        />
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Nenhum destinatário configurado para esta regra de roteamento.
                      </p>
                    )}
                  </div>
                )}

              {/* Estado 4: Finalizado mas ainda sem registro de envio */}
              {!item.emailDispatchDone &&
                !item.emailDispatchSkipped &&
                isCompleted && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-xs text-amber-800 dark:text-amber-300">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                    <p>
                      DTC finalizado. Aguardando confirmação do disparo automático de
                      e-mail pela fila de automação.
                    </p>
                  </div>
                )}
            </div>
          </section>
        </div>

        {/* Rodapé fixo de ações */}
        <div className="flex flex-col-reverse gap-2 border-t bg-muted/20 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                navigateAndClose(
                  `/projects/${item.projectId}/transition?mode=view&download=pdf`,
                )
              }
              className="h-8 gap-1.5 text-xs"
            >
              <FileDown className="h-3.5 w-3.5" />
              PDF
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                navigateAndClose(
                  `/projects/${item.projectId}/transition?mode=view&download=html`,
                )
              }
              className="h-8 gap-1.5 text-xs"
            >
              <Globe className="h-3.5 w-3.5" />
              HTML
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => navigateAndClose(`/projects/${item.projectId}`)}
              className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Projeto
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                navigateAndClose(`/projects/${item.projectId}/transition?mode=view`)
              }
              className="h-8 gap-1.5 text-xs font-medium"
            >
              <Eye className="h-3.5 w-3.5" />
              Visualizar DTC
            </Button>

            {canEdit && (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  navigateAndClose(`/projects/${item.projectId}/transition`)
                }
                className="h-8 gap-1.5 text-xs font-semibold"
              >
                <Edit3 className="h-3.5 w-3.5" />
                {isCompleted ? "Editar DTC" : "Abrir Editor"}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
