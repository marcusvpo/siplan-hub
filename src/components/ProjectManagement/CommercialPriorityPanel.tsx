import { useEffect, useState } from "react";
import { useForm, type FieldErrors, type Resolver } from "react-hook-form";
import { z } from "zod";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Handshake,
  Link2,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useUpdateCommercialAgreement } from "@/hooks/useCommercialBacklog";
import type { CommercialBacklogEntryRow } from "@/integrations/supabase/types";
import { cn } from "@/lib/utils";
import {
  formatBacklogDateBr,
  getPriorityFarolMeta,
  MATCH_METHOD_LABELS,
  parseCommercialDivergences,
  parseCriticalityFlags,
  SHEET_STATUS_LABELS,
} from "@/utils/commercial-priority-farol";

const agreementSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Descreva brevemente o motivo do Acordo Comercial (mínimo 5 caracteres).")
    .max(300, "Máximo de 300 caracteres."),
});

type AgreementFormValues = z.infer<typeof agreementSchema>;

function createZodResolver<T extends z.ZodTypeAny>(schema: T): Resolver<z.infer<T>> {
  return async (values) => {
    const parsed = schema.safeParse(values);
    if (parsed.success) {
      return { values: parsed.data, errors: {} };
    }
    const fieldErrors: Record<string, { type: string; message: string }> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "root");
      if (!fieldErrors[key]) {
        fieldErrors[key] = { type: issue.code, message: issue.message };
      }
    }
    return { values: {}, errors: fieldErrors as FieldErrors<z.infer<T>> };
  };
}

interface CommercialPriorityPanelProps {
  entry: CommercialBacklogEntryRow;
  canEdit: boolean;
  onOpenPrioritizationPage: () => void;
}

export function CommercialPriorityPanel({
  entry,
  canEdit,
  onOpenPrioritizationPage,
}: CommercialPriorityPanelProps) {
  const [isEditingAgreement, setIsEditingAgreement] = useState(false);
  const agreementMutation = useUpdateCommercialAgreement();

  const farol = getPriorityFarolMeta(entry.priority_level);
  const sheetStatus = SHEET_STATUS_LABELS[entry.sheet_status] ?? SHEET_STATUS_LABELS.pending;
  const matchLabel = entry.match_method
    ? MATCH_METHOD_LABELS[entry.match_method] ?? entry.match_method
    : "Sem Vínculo no HUB";
  const criticalityFlags = parseCriticalityFlags(entry.criticality_flags);
  const divergences = parseCommercialDivergences(entry.divergences);
  const reasons = Array.isArray(entry.priority_reasons) ? entry.priority_reasons : [];

  const agreementForm = useForm<AgreementFormValues>({
    resolver: createZodResolver(agreementSchema),
    defaultValues: { reason: entry.commercial_agreement_reason || "" },
  });

  useEffect(() => {
    setIsEditingAgreement(false);
    agreementForm.reset({ reason: entry.commercial_agreement_reason || "" });
  }, [entry.id, entry.commercial_agreement_reason, agreementForm]);

  const handleToggleAgreementForm = () => {
    if (!canEdit) {
      toast.error("Você não possui permissão para editar Acordos Comerciais.");
      return;
    }
    agreementForm.reset({ reason: entry.commercial_agreement_reason || "" });
    setIsEditingAgreement((prev) => !prev);
  };

  const handleSaveAgreement = async (values: AgreementFormValues) => {
    if (!canEdit) {
      toast.error("Permissão insuficiente para salvar Acordo Comercial.");
      return;
    }
    try {
      await agreementMutation.mutateAsync({
        id: entry.id,
        commercial_agreement: true,
        commercial_agreement_reason: values.reason,
      });
      toast.success(`Farol "Acordo Comercial" ativado para ${entry.client_name_sheet}.`);
      setIsEditingAgreement(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao salvar Acordo Comercial.");
    }
  };

  const handleRemoveAgreement = async () => {
    if (!canEdit) {
      toast.error("Permissão insuficiente para remover Acordo Comercial.");
      return;
    }
    try {
      await agreementMutation.mutateAsync({
        id: entry.id,
        commercial_agreement: false,
        commercial_agreement_reason: null,
      });
      toast.success("Acordo Comercial removido. Na próxima sincronização o farol será recalculado.");
      setIsEditingAgreement(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao remover Acordo Comercial.");
    }
  };

  return (
    <section
      aria-label="Prioridade Comercial e Provocações"
      data-testid="commercial-priority-panel"
      className={cn(
        "min-w-0 space-y-3 overflow-hidden rounded-xl border border-l-4 bg-card/70 p-3 shadow-sm sm:p-4",
        farol.borderClass,
      )}
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Prioridade Comercial &amp; Provocações
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              variant="outline"
              data-testid="modal-commercial-farol-badge"
              className={cn("gap-1.5 font-semibold", farol.badgeClass)}
            >
              <span className={cn("h-2 w-2 shrink-0 rounded-full", farol.dotClass)} />
              <span>{farol.label}</span>
            </Badge>

            <Badge variant="outline" className={sheetStatus.className}>
              Planilha: {sheetStatus.label}
            </Badge>

            <Badge variant="secondary" className="gap-1 font-medium">
              <Link2 className="h-3 w-3 shrink-0" />
              <span>Vínculo: {matchLabel}</span>
            </Badge>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto sm:justify-end">
          {canEdit && (
            <Button
              type="button"
              size="sm"
              variant={entry.commercial_agreement ? "secondary" : "outline"}
              onClick={handleToggleAgreementForm}
              data-testid="modal-commercial-agreement-button"
              className="h-9 flex-1 gap-1.5 text-xs sm:h-8 sm:flex-none"
            >
              <Handshake className="h-3.5 w-3.5 shrink-0" />
              <span>{entry.commercial_agreement ? "Editar Acordo" : "Acordo Comercial"}</span>
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onOpenPrioritizationPage}
            data-testid="open-commercial-prioritization-link"
            className="h-9 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground sm:h-8"
          >
            <span>Priorização Comercial</span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
          </Button>
        </div>
      </div>

      {/* Metadados operacionais da planilha (Zero-Storage: sem valores em R$) */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>Cód. PN: {entry.cod_pn}</span>
        {entry.sales_order_number_sheet > 0 && (
          <span>Pedido: #{entry.sales_order_number_sheet}</span>
        )}
        {entry.contract_number && <span>Contrato: {entry.contract_number}</span>}
        <span>Venda: {formatBacklogDateBr(entry.sale_date)}</span>
        {entry.partial_delivery_note && (
          <span className="break-words text-indigo-700 dark:text-indigo-300">
            Entrega parcial: {entry.partial_delivery_note}
          </span>
        )}
      </div>

      {/* Motivos qualitativos do Farol */}
      <div className="space-y-1 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        {entry.commercial_agreement_reason && (
          <p className="break-words font-medium text-blue-700 dark:text-blue-300">
            Acordo Comercial: {entry.commercial_agreement_reason}
          </p>
        )}
        {reasons.length > 0 ? (
          reasons.map((reason, idx) => (
            <p key={idx} className="break-words">
              • {reason}
            </p>
          ))
        ) : (
          <p className="break-words">• {farol.description}</p>
        )}
      </div>

      {/* Formulário inline de Acordo Comercial (somente com commercial_prioritization:edit) */}
      {canEdit && isEditingAgreement && (
        <form
          onSubmit={agreementForm.handleSubmit(handleSaveAgreement)}
          data-testid="modal-commercial-agreement-form"
          className="space-y-3 rounded-lg border bg-background p-3"
        >
          <div className="space-y-1.5">
            <Label htmlFor="modal-agreement-reason" className="text-xs font-semibold">
              Justificativa do Acordo Comercial
            </Label>
            <Textarea
              id="modal-agreement-reason"
              rows={2}
              placeholder="Ex.: Compromisso assumido pela diretoria comercial para entrada prioritária."
              className="text-xs"
              {...agreementForm.register("reason")}
            />
            {agreementForm.formState.errors.reason && (
              <p className="text-xs text-destructive">
                {agreementForm.formState.errors.reason.message}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              {entry.commercial_agreement && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={handleRemoveAgreement}
                  disabled={agreementMutation.isPending}
                  data-testid="modal-remove-agreement-button"
                  className="h-9 w-full text-xs sm:h-8 sm:w-auto"
                >
                  Remover Acordo
                </Button>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setIsEditingAgreement(false)}
                className="h-9 text-xs sm:h-8"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={agreementMutation.isPending}
                data-testid="modal-save-agreement-button"
                className="h-9 gap-1.5 text-xs sm:h-8"
              >
                {agreementMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {agreementMutation.isPending ? "Salvando..." : "Salvar Acordo"}
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* Lista completa de Provocações Operacionais & Conflitos */}
      <div className="space-y-1.5" data-testid="modal-commercial-provocations">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Provocações Operacionais &amp; Conflitos ({criticalityFlags.length})
        </p>

        {criticalityFlags.length === 0 ? (
          <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>Nenhuma provocação técnica ou conflito de agenda detectado para este projeto.</span>
          </div>
        ) : (
          <div className="space-y-1.5">
            {criticalityFlags.map((flag, idx) => (
              <div
                key={idx}
                className={cn(
                  "flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-xs",
                  flag.level === "danger"
                    ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
                    : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
                )}
              >
                {flag.level === "danger" ? (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                )}
                <span className="min-w-0 break-words">
                  <strong>{flag.level === "danger" ? "Conflito:" : "Provocação:"}</strong>{" "}
                  {flag.text}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Divergências de cadastro entre planilha e HUB */}
      {divergences.length > 0 && (
        <div
          className="space-y-1 rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
          data-testid="modal-commercial-divergences"
        >
          <p className="font-semibold">Divergências de Cadastro ({divergences.length})</p>
          <ul className="space-y-1">
            {divergences.map((div, idx) => (
              <li key={idx} className="break-words">
                • <strong>{div.type}:</strong> {div.detail}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
