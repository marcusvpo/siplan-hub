import { useMemo, useRef, useState } from "react";
import { useForm, type FieldErrors, type Resolver } from "react-hook-form";
import { z } from "zod";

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
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Handshake,
  History,
  Link2,
  Loader2,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/usePermissions";
import {
  useCommercialBacklogEntries,
  useCommercialBacklogSyncRuns,
  useCommercialPriorityRules,
  useSyncCommercialBacklog,
  useUpdateCommercialAgreement,
  useUpdateCommercialPriorityRules,
  type CommercialBacklogEntryWithProject,
} from "@/hooks/useCommercialBacklog";
import type { CommercialPriorityLevel } from "@/integrations/supabase/types";
import { cn } from "@/lib/utils";
import {
  getPriorityFarolMeta,
  MATCH_METHOD_LABELS,
  PRIORITY_FAROL_LIST,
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

const rulesSchema = z
  .object({
    weight_mrr: z.coerce.number().min(0).max(1),
    weight_impl: z.coerce.number().min(0).max(1),
    maxima_mrr_threshold: z.coerce.number().min(100),
    alta_mrr_threshold: z.coerce.number().min(50),
    mrr_reference_ceiling: z.coerce.number().min(1000),
    impl_per_week_ceiling: z.coerce.number().min(1000),
    alert_stalled_days_priority: z.coerce.number().int().min(1).max(120),
  })
  .refine((d) => Math.abs(d.weight_mrr + d.weight_impl - 1) <= 0.01, {
    message: "A soma dos pesos (Mensalidade + Implantação) deve ser igual a 1,00.",
    path: ["weight_mrr"],
  });

type RulesFormValues = z.infer<typeof rulesSchema>;

function formatDateBr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const clean = iso.slice(0, 10);
  const parts = clean.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatDateTimeBr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function CommercialPrioritization() {
  const { hasPermission } = usePermissions();
  const canExecute = hasPermission("commercial_prioritization", "execute");
  const canEdit = hasPermission("commercial_prioritization", "edit");
  const canManage = hasPermission("commercial_prioritization", "manage");

  const { data: entries = [], isLoading: loadingEntries, error: entriesError } = useCommercialBacklogEntries();
  const { data: syncRuns = [], isLoading: loadingRuns } = useCommercialBacklogSyncRuns();
  const { data: activeRule } = useCommercialPriorityRules(canManage);

  const syncMutation = useSyncCommercialBacklog();
  const agreementMutation = useUpdateCommercialAgreement();
  const rulesMutation = useUpdateCommercialPriorityRules();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState("fila");
  const [searchTerm, setSearchTerm] = useState("");
  const [farolFilter, setFarolFilter] = useState<CommercialPriorityLevel | "all">("all");
  const [systemFilter, setSystemFilter] = useState<string>("all");
  const [auditFilter, setAuditFilter] = useState<"all" | "unmatched" | "divergences" | "awaiting_billing">("all");

  const [agreementTarget, setAgreementTarget] = useState<CommercialBacklogEntryWithProject | null>(null);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);

  const agreementForm = useForm<AgreementFormValues>({
    resolver: createZodResolver(agreementSchema),
    defaultValues: { reason: "" },
  });

  const rulesForm = useForm<RulesFormValues>({
    resolver: createZodResolver(rulesSchema),
    defaultValues: {
      weight_mrr: 0.6,
      weight_impl: 0.4,
      maxima_mrr_threshold: 3500,
      alta_mrr_threshold: 1500,
      mrr_reference_ceiling: 9000,
      impl_per_week_ceiling: 15000,
      alert_stalled_days_priority: 15,
    },
  });

  const activeEntries = useMemo(
    () => entries.filter((e) => e.sheet_status !== "removed_from_sheet" && e.sheet_status !== "awaiting_billing"),
    [entries],
  );

  const farolCounts = useMemo(() => {
    const counts: Record<CommercialPriorityLevel, number> = {
      acordo_comercial: 0,
      maxima: 0,
      alta: 0,
      padrao: 0,
      aguardar: 0,
    };
    for (const item of activeEntries) {
      if (item.priority_level in counts) {
        counts[item.priority_level]++;
      }
    }
    return counts;
  }, [activeEntries]);

  const filteredQueue = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return activeEntries.filter((item) => {
      if (farolFilter !== "all" && item.priority_level !== farolFilter) return false;
      if (systemFilter !== "all" && item.system_type !== systemFilter) return false;
      if (!q) return true;
      return (
        item.client_name_sheet.toLowerCase().includes(q) ||
        item.cod_pn.toLowerCase().includes(q) ||
        String(item.sales_order_number_sheet || "").includes(q) ||
        (item.project?.ticket_number ?? "").toLowerCase().includes(q)
      );
    });
  }, [activeEntries, farolFilter, systemFilter, searchTerm]);

  const auditEntries = useMemo(() => {
    return entries.filter((item) => {
      const hasDivergences = Array.isArray(item.divergences) && item.divergences.length > 0;
      const isUnmatched = !item.matched_project_id && item.sheet_status === "pending";
      const isAwaitingBilling = item.sheet_status === "awaiting_billing";

      if (auditFilter === "unmatched") return isUnmatched;
      if (auditFilter === "divergences") return hasDivergences;
      if (auditFilter === "awaiting_billing") return isAwaitingBilling;
      return isUnmatched || hasDivergences || isAwaitingBilling;
    });
  }, [entries, auditFilter]);

  const auditCounters = useMemo(() => {
    let unmatched = 0;
    let divergences = 0;
    let awaitingBilling = 0;
    for (const item of entries) {
      if (!item.matched_project_id && item.sheet_status === "pending") unmatched++;
      if (Array.isArray(item.divergences) && item.divergences.length > 0) divergences++;
      if (item.sheet_status === "awaiting_billing") awaitingBilling++;
    }
    return { unmatched, divergences, awaitingBilling };
  }, [entries]);

  const handleOpenUpload = () => {
    if (!canExecute) {
      toast.error("Você não possui permissão para sincronizar a planilha comercial.");
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!canExecute) {
      toast.error("Permissão insuficiente para executar sincronização.");
      return;
    }

    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      toast.error("Selecione um arquivo Excel no formato .xlsx (aba Orion).");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error("O arquivo excede o limite de 10 MB.");
      return;
    }

    try {
      const res = await syncMutation.mutateAsync(file);
      const upserted = res.stats?.entries_upserted ?? res.entries_upserted ?? 0;
      const matched = res.stats?.matched_count ?? res.matched_count ?? 0;
      const divergences = res.stats?.divergences_count ?? res.divergences_count ?? 0;
      toast.success(
        `Planilha sincronizada (${upserted} registros, ${matched} vinculados ao HUB, ${divergences} divergências).`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao sincronizar planilha.";
      toast.error(msg);
    }
  };

  const handleOpenAgreementModal = (entry: CommercialBacklogEntryWithProject) => {
    if (!canEdit) {
      toast.error("Você não possui permissão para editar Acordos Comerciais.");
      return;
    }
    setAgreementTarget(entry);
    agreementForm.reset({ reason: entry.commercial_agreement_reason || "" });
  };

  const handleSaveAgreement = async (values: AgreementFormValues) => {
    if (!canEdit || !agreementTarget) {
      toast.error("Permissão insuficiente para salvar Acordo Comercial.");
      return;
    }
    try {
      await agreementMutation.mutateAsync({
        id: agreementTarget.id,
        commercial_agreement: true,
        commercial_agreement_reason: values.reason,
      });
      toast.success(`Farol "Acordo Comercial" ativado para ${agreementTarget.client_name_sheet}.`);
      setAgreementTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao atualizar Acordo Comercial.");
    }
  };

  const handleRemoveAgreement = async () => {
    if (!canEdit || !agreementTarget) {
      toast.error("Permissão insuficiente para remover Acordo Comercial.");
      return;
    }
    try {
      await agreementMutation.mutateAsync({
        id: agreementTarget.id,
        commercial_agreement: false,
        commercial_agreement_reason: null,
      });
      toast.success("Acordo Comercial removido. Na próxima sincronização o farol será recalculado.");
      setAgreementTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao remover Acordo Comercial.");
    }
  };

  const handleOpenRulesModal = () => {
    if (!canManage) {
      toast.error("Você não possui permissão para configurar a régua comercial.");
      return;
    }
    if (activeRule) {
      rulesForm.reset({
        weight_mrr: Number(activeRule.weight_mrr),
        weight_impl: Number(activeRule.weight_impl),
        maxima_mrr_threshold: Number(activeRule.maxima_mrr_threshold),
        alta_mrr_threshold: Number(activeRule.alta_mrr_threshold),
        mrr_reference_ceiling: Number(activeRule.mrr_reference_ceiling),
        impl_per_week_ceiling: Number(activeRule.impl_per_week_ceiling),
        alert_stalled_days_priority: Number(activeRule.alert_stalled_days_priority),
      });
    }
    setRulesModalOpen(true);
  };

  const handleSaveRules = async (values: RulesFormValues) => {
    if (!canManage || !activeRule) {
      toast.error("Permissão insuficiente ou régua ativa não encontrada.");
      return;
    }
    try {
      await rulesMutation.mutateAsync({
        id: activeRule.id,
        weight_mrr: Number(values.weight_mrr),
        weight_impl: Number(values.weight_impl),
        maxima_mrr_threshold: Number(values.maxima_mrr_threshold),
        alta_mrr_threshold: Number(values.alta_mrr_threshold),
        mrr_reference_ceiling: Number(values.mrr_reference_ceiling),
        impl_per_week_ceiling: Number(values.impl_per_week_ceiling),
        alert_stalled_days_priority: Number(values.alert_stalled_days_priority),
      });
      toast.success("Régua de priorização atualizada. Reenvie a planilha para aplicar os novos cortes.");
      setRulesModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao salvar régua.");
    }
  };

  const lastRun = syncRuns[0] ?? null;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 px-3 py-4 pb-20 sm:px-6 sm:py-6 overflow-x-hidden">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Priorização Comercial</h1>
            <Badge
              variant="outline"
              className="gap-1 border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Zero-Storage Financeiro
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Backlog da aba <span className="font-medium text-foreground">Orion</span> correlacionado com o HUB em 5
            Faróis humanos — nenhuma cifra monetária é armazenada no banco.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={handleFileChange}
            aria-label="Selecionar planilha comercial .xlsx"
          />
          {canExecute && (
            <Button
              onClick={handleOpenUpload}
              disabled={syncMutation.isPending}
              className="w-full sm:w-auto gap-2"
            >
              {syncMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {syncMutation.isPending ? "Sincronizando..." : "Sincronizar Planilha (.xlsx)"}
            </Button>
          )}
          {canManage && (
            <Button
              variant="outline"
              onClick={handleOpenRulesModal}
              className="w-full sm:w-auto gap-2"
            >
              <Settings2 className="h-4 w-4" />
              Configurar Régua
            </Button>
          )}
        </div>
      </div>

      {/* Resumo da última sincronização */}
      {lastRun && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col gap-2 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-primary" />
              <span>
                Última sincronização:{" "}
                <strong className="text-foreground">{formatDateTimeBr(lastRun.created_at)}</strong>
              </span>
              <Badge variant="secondary" className="text-[11px]">
                Origem: {lastRun.source}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span>{lastRun.rows_read} linhas lidas</span>
              <span>{lastRun.matched_count} vinculados</span>
              <span>{lastRun.unmatched_count} sem HUB</span>
              <span>{lastRun.divergences_count} divergências</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Cards de KPI dos 5 Faróis (clicáveis para filtrar) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {PRIORITY_FAROL_LIST.map((farol) => {
          const isSelected = farolFilter === farol.level;
          return (
            <button
              key={farol.level}
              type="button"
              onClick={() => {
                setActiveTab("fila");
                setFarolFilter(isSelected ? "all" : farol.level);
              }}
              className={cn(
                "flex flex-col items-start justify-between rounded-lg border border-l-4 bg-card p-3 text-left transition-all hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/40",
                farol.borderClass,
                isSelected && "ring-2 ring-primary/60 bg-accent/40",
              )}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", farol.dotClass)} />
                  <span className="truncate">{farol.label}</span>
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold tracking-tight">{farolCounts[farol.level]}</span>
                <span className="text-[11px] text-muted-foreground">itens</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Abas principais */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3 h-auto">
          <TabsTrigger value="fila" className="text-xs sm:text-sm py-2">
            Fila Priorizada ({activeEntries.length})
          </TabsTrigger>
          <TabsTrigger value="auditoria" className="text-xs sm:text-sm py-2">
            Auditoria ({auditCounters.unmatched + auditCounters.divergences + auditCounters.awaitingBilling})
          </TabsTrigger>
          <TabsTrigger value="historico" className="text-xs sm:text-sm py-2">
            Histórico ({syncRuns.length})
          </TabsTrigger>
        </TabsList>

        {/* ABA 1: FILA PRIORIZADA */}
        <TabsContent value="fila" className="space-y-4">
          <Card>
            <CardContent className="pt-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1 min-w-0">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar por cartório, Cód. PN, pedido ou chamado..."
                    className="pl-9"
                  />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Select value={systemFilter} onValueChange={setSystemFilter}>
                    <SelectTrigger className="w-full sm:w-40">
                      <SelectValue placeholder="Sistema" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos Sistemas</SelectItem>
                      <SelectItem value="Orion TN">Orion TN</SelectItem>
                      <SelectItem value="Orion PRO">Orion PRO</SelectItem>
                      <SelectItem value="Orion REG">Orion REG</SelectItem>
                    </SelectContent>
                  </Select>

                  {(farolFilter !== "all" || systemFilter !== "all" || searchTerm) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setFarolFilter("all");
                        setSystemFilter("all");
                        setSearchTerm("");
                      }}
                    >
                      Limpar filtros
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {loadingEntries ? (
            <Card>
              <CardContent className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Carregando backlog priorizado...
              </CardContent>
            </Card>
          ) : entriesError ? (
            <Card className="border-destructive/40">
              <CardContent className="py-8 text-center text-sm text-destructive">
                Não foi possível carregar o backlog comercial. Tente atualizar a página.
              </CardContent>
            </Card>
          ) : filteredQueue.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                <SlidersHorizontal className="h-8 w-8 text-muted-foreground/60" />
                <div className="space-y-1">
                  <p className="font-medium">Nenhum item encontrado na fila priorizada</p>
                  <p className="text-sm text-muted-foreground">
                    {entries.length === 0
                      ? 'Envie a planilha comercial (.xlsx) com a aba "Orion" para iniciar a priorização.'
                      : "Ajuste os filtros de farol, sistema ou busca acima."}
                  </p>
                </div>
                {entries.length === 0 && canExecute && (
                  <Button onClick={handleOpenUpload} variant="outline" className="gap-2">
                    <Upload className="h-4 w-4" />
                    Sincronizar Primeira Planilha
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredQueue.map((item) => {
                const farol = getPriorityFarolMeta(item.priority_level);
                const statusInfo = SHEET_STATUS_LABELS[item.sheet_status] ?? SHEET_STATUS_LABELS.pending;
                const flags = Array.isArray(item.criticality_flags) ? item.criticality_flags : [];
                const reasons = Array.isArray(item.priority_reasons) ? item.priority_reasons : [];

                return (
                  <Card
                    key={item.id}
                    className={cn("border-l-4 transition-shadow hover:shadow-sm", farol.borderClass)}
                  >
                    <CardContent className="space-y-3 p-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className={cn("gap-1.5 font-semibold", farol.badgeClass)}>
                              <span className={cn("h-2 w-2 rounded-full", farol.dotClass)} />
                              {farol.label}
                            </Badge>
                            <Badge variant="secondary">{item.system_type}</Badge>
                            <Badge variant="outline" className={statusInfo.className}>
                              {statusInfo.label}
                            </Badge>
                          </div>

                          <h3 className="break-words text-sm font-semibold leading-snug sm:text-base">
                            {item.client_name_sheet}
                          </h3>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span>Cód. PN: {item.cod_pn}</span>
                            {item.sales_order_number_sheet > 0 && (
                              <span>Pedido: #{item.sales_order_number_sheet}</span>
                            )}
                            {item.contract_number && <span>Contrato: {item.contract_number}</span>}
                            <span>Venda: {formatDateBr(item.sale_date)}</span>
                            <span className="inline-flex items-center gap-1">
                              <Link2 className="h-3.5 w-3.5" />
                              {item.project?.ticket_number
                                ? `HUB #${item.project.ticket_number} (${MATCH_METHOD_LABELS[item.match_method] ?? item.match_method})`
                                : MATCH_METHOD_LABELS[item.match_method] ?? "Sem Vínculo"}
                            </span>
                          </div>
                        </div>

                        {canEdit && (
                          <Button
                            variant={item.commercial_agreement ? "secondary" : "outline"}
                            size="sm"
                            onClick={() => handleOpenAgreementModal(item)}
                            className="w-full sm:w-auto shrink-0 gap-1.5"
                          >
                            <Handshake className="h-3.5 w-3.5" />
                            {item.commercial_agreement ? "Editar Acordo" : "Acordo Comercial"}
                          </Button>
                        )}
                      </div>

                      {/* Motivos do Farol (sempre humanos, ZERO R$) */}
                      {(reasons.length > 0 || item.commercial_agreement_reason) && (
                        <div className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground space-y-1">
                          {item.commercial_agreement_reason && (
                            <p className="font-medium text-blue-700 dark:text-blue-300">
                              Acordo Comercial: {item.commercial_agreement_reason}
                            </p>
                          )}
                          {reasons.map((r, idx) => (
                            <p key={idx}>• {r}</p>
                          ))}
                        </div>
                      )}

                      {/* Provocações Operacionais & Radar de Conflitos */}
                      {flags.length > 0 && (
                        <div className="space-y-1.5">
                          {flags.map((flag, idx) => (
                            <div
                              key={idx}
                              className={cn(
                                "flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-xs",
                                flag.level === "danger"
                                  ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
                                  : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
                              )}
                            >
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span className="break-words">{flag.text}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* ABA 2: AUDITORIA & DIVERGÊNCIAS */}
        <TabsContent value="auditoria" className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={auditFilter === "all" ? "default" : "outline"}
              onClick={() => setAuditFilter("all")}
            >
              Todos ({auditCounters.unmatched + auditCounters.divergences + auditCounters.awaitingBilling})
            </Button>
            <Button
              size="sm"
              variant={auditFilter === "unmatched" ? "default" : "outline"}
              onClick={() => setAuditFilter("unmatched")}
            >
              Sem Projeto no HUB ({auditCounters.unmatched})
            </Button>
            <Button
              size="sm"
              variant={auditFilter === "divergences" ? "default" : "outline"}
              onClick={() => setAuditFilter("divergences")}
            >
              Divergências ({auditCounters.divergences})
            </Button>
            <Button
              size="sm"
              variant={auditFilter === "awaiting_billing" ? "default" : "outline"}
              onClick={() => setAuditFilter("awaiting_billing")}
            >
              Aguardando Faturamento ({auditCounters.awaitingBilling})
            </Button>
          </div>

          {auditEntries.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
                <CheckCircle2 className="h-7 w-7 text-emerald-500" />
                Nenhuma pendência de auditoria para o filtro selecionado.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {auditEntries.map((item) => {
                const statusInfo = SHEET_STATUS_LABELS[item.sheet_status] ?? SHEET_STATUS_LABELS.pending;
                const divs = Array.isArray(item.divergences) ? item.divergences : [];
                return (
                  <Card key={item.id}>
                    <CardContent className="space-y-2 p-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="secondary">{item.system_type}</Badge>
                        <Badge variant="outline" className={statusInfo.className}>
                          {statusInfo.label}
                        </Badge>
                        {!item.matched_project_id && item.sheet_status === "pending" && (
                          <Badge variant="destructive">Sem cadastro em /projects</Badge>
                        )}
                      </div>
                      <p className="break-words text-sm font-semibold">{item.client_name_sheet}</p>
                      <p className="text-xs text-muted-foreground">
                        Cód. PN: {item.cod_pn} • Pedido: {item.sales_order_number_sheet || "—"} • Venda:{" "}
                        {formatDateBr(item.sale_date)}
                      </p>
                      {divs.length > 0 && (
                        <ul className="space-y-1 pt-1 text-xs text-amber-800 dark:text-amber-300">
                          {divs.map((d, i) => (
                            <li key={i} className="break-words">
                              • <strong>{d.type}:</strong> {d.detail}
                            </li>
                          ))}
                        </ul>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* ABA 3: HISTÓRICO DE SINCRONIZAÇÕES */}
        <TabsContent value="historico" className="space-y-3">
          {loadingRuns ? (
            <Card>
              <CardContent className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Carregando histórico...
              </CardContent>
            </Card>
          ) : syncRuns.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
                <History className="h-7 w-7 opacity-60" />
                Nenhuma sincronização registrada até o momento.
              </CardContent>
            </Card>
          ) : (
            syncRuns.map((run) => (
              <Card key={run.id}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-sm font-semibold">{formatDateTimeBr(run.created_at)}</CardTitle>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline">{run.source}</Badge>
                      <Badge variant={run.status === "success" ? "secondary" : "destructive"}>
                        {run.status === "success" ? "Sucesso" : run.status}
                      </Badge>
                    </div>
                  </div>
                  {run.file_sha256 && (
                    <CardDescription className="font-mono text-[11px] break-all">
                      SHA-256: {run.file_sha256.slice(0, 16)}…
                    </CardDescription>
                  )}
                </CardHeader>
                <CardContent className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>Linhas lidas: {run.rows_read}</span>
                  <span>Registros: {run.entries_upserted}</span>
                  <span>Vinculados: {run.matched_count}</span>
                  <span>Sem HUB: {run.unmatched_count}</span>
                  <span>Divergências: {run.divergences_count}</span>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* MODAL: ACORDO COMERCIAL */}
      <Dialog open={Boolean(agreementTarget)} onOpenChange={(open) => !open && setAgreementTarget(null)}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Acordo Comercial</DialogTitle>
            <DialogDescription>
              Eleva este item para o farol <strong>Acordo Comercial</strong> (prioridade negociada diretamente com o
              cliente).
            </DialogDescription>
          </DialogHeader>

          {agreementTarget && (
            <form onSubmit={agreementForm.handleSubmit(handleSaveAgreement)} className="space-y-4">
              <div className="rounded-md bg-muted/60 p-3 text-xs space-y-0.5">
                <p className="font-semibold text-foreground break-words">{agreementTarget.client_name_sheet}</p>
                <p className="text-muted-foreground">
                  {agreementTarget.system_type} • Cód. PN {agreementTarget.cod_pn}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="agreement-reason">Justificativa do Acordo Comercial</Label>
                <Textarea
                  id="agreement-reason"
                  rows={3}
                  placeholder="Ex.: Compromisso assumido pela diretoria comercial para entrada prioritária."
                  {...agreementForm.register("reason")}
                />
                {agreementForm.formState.errors.reason && (
                  <p className="text-xs text-destructive">{agreementForm.formState.errors.reason.message}</p>
                )}
              </div>

              <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                {agreementTarget.commercial_agreement ? (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={handleRemoveAgreement}
                    disabled={agreementMutation.isPending}
                  >
                    Remover Acordo
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                  <Button type="button" variant="outline" onClick={() => setAgreementTarget(null)}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={agreementMutation.isPending}>
                    {agreementMutation.isPending ? "Salvando..." : "Salvar Acordo"}
                  </Button>
                </div>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL: CONFIGURAR RÉGUA DE PRIORIZAÇÃO */}
      <Dialog open={rulesModalOpen} onOpenChange={setRulesModalOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Configurar Régua de Priorização</DialogTitle>
            <DialogDescription>
              Ajuste os pesos e faixas de corte usados exclusivamente em memória volátil para classificar os 5 Faróis.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={rulesForm.handleSubmit(handleSaveRules)} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="weight-mrr">Peso Mensalidade (0 a 1)</Label>
                <Input id="weight-mrr" type="number" step="0.05" {...rulesForm.register("weight_mrr")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="weight-impl">Peso Implantação (0 a 1)</Label>
                <Input id="weight-impl" type="number" step="0.05" {...rulesForm.register("weight_impl")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="maxima-cut">Corte Farol Máxima (mensalidade)</Label>
                <Input id="maxima-cut" type="number" step="100" {...rulesForm.register("maxima_mrr_threshold")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="alta-cut">Corte Farol Alta (mensalidade)</Label>
                <Input id="alta-cut" type="number" step="100" {...rulesForm.register("alta_mrr_threshold")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mrr-ceiling">Teto de Referência Mensalidade</Label>
                <Input id="mrr-ceiling" type="number" step="500" {...rulesForm.register("mrr_reference_ceiling")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="impl-ceiling">Teto Implantação / Semana</Label>
                <Input id="impl-ceiling" type="number" step="500" {...rulesForm.register("impl_per_week_ceiling")} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="stalled-days">Alerta de dias sem atualização (prioritários)</Label>
                <Input
                  id="stalled-days"
                  type="number"
                  step="1"
                  {...rulesForm.register("alert_stalled_days_priority")}
                />
              </div>
            </div>

            {rulesForm.formState.errors.weight_mrr && (
              <p className="text-xs text-destructive">{rulesForm.formState.errors.weight_mrr.message}</p>
            )}

            <DialogFooter className="flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="outline" onClick={() => setRulesModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={rulesMutation.isPending}>
                {rulesMutation.isPending ? "Salvando..." : "Salvar Régua"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
