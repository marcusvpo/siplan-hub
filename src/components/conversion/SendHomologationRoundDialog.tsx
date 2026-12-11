import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertCircle,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import { useHomologationRounds } from "@/hooks/useHomologationRounds";
import { useOperationalImplementers } from "@/hooks/useOperationalImplementers";
import type {
  ConversionArtifactInput,
  ConversionArtifactKind,
} from "@/integrations/supabase/types";
import {
  formatConversionPersonName,
  formatDateOnlyPtBr,
  getHomologationDeadline,
} from "@/utils/conversion-queue-status";
import { normalizeSystemType } from "@/utils/projectSpecialty";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

/** Presets de escopo da primeira rodada (base ainda não homologada). */
const FIRST_ROUND_SCOPE_PRESETS = [
  "Base completa",
  "Parcial (módulo específico)",
  "Complementar",
];

/** Presets de escopo para reenvios (Rodada #2 em diante). */
const RESEND_SCOPE_PRESETS = [
  "Reenvio de correções",
  "Complementar",
  "Parcial (módulo específico)",
];

const ARTIFACT_KIND_LABELS: Record<ConversionArtifactKind, string> = {
  converted_base_link: "Base convertida",
  legacy_backup_link: "Backup do legado",
  inconsistencies_doc: "Documento de apoio",
  evidence_link: "Evidência / print",
  other: "Outro link",
};

const FIELD_CLASS = "h-10 text-base sm:h-8 sm:text-xs";

interface SendHomologationRoundDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: ConversionQueueItem | null;
  onSuccess?: () => void;
}

function SectionHeading({
  number,
  title,
  required,
  aside,
}: {
  number: number;
  title: string;
  required?: boolean;
  aside?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
          {number}
        </span>
        {title}
        {required && <span className="text-destructive">*</span>}
      </h3>
      {aside}
    </div>
  );
}

function SummaryField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <div className="truncate text-xs font-medium text-foreground">{children}</div>
    </div>
  );
}

export function SendHomologationRoundDialog({
  open,
  onOpenChange,
  item,
  onSuccess,
}: SendHomologationRoundDialogProps) {
  const { rounds, createRound } = useHomologationRounds(
    open ? item?.projectId : null,
    open ? item?.id : null,
  );
  const { getImplementersForSystem, normalizeSystemToSlug } =
    useOperationalImplementers();

  const nextRoundNumber = (item?.currentRoundNumber || rounds[0]?.round_number || 0) + 1;
  const isResend = nextRoundNumber > 1;
  const latestRound = rounds[0] || null;
  const scopePresets = isResend ? RESEND_SCOPE_PRESETS : FIRST_ROUND_SCOPE_PRESETS;

  const pendingItemsFromPreviousRounds = useMemo(() => {
    return rounds.flatMap((r) =>
      r.items
        .filter((it) => it.status === "pending")
        .map((it) => ({ ...it, roundNumber: r.round_number })),
    );
  }, [rounds]);

  const orderedImplementers = useMemo(
    () => getImplementersForSystem(item?.systemType),
    [getImplementersForSystem, item?.systemType],
  );
  const projectSystemSlug = useMemo(
    () => normalizeSystemToSlug(item?.systemType),
    [normalizeSystemToSlug, item?.systemType],
  );
  const compatibleImplementers = useMemo(
    () =>
      projectSystemSlug
        ? orderedImplementers.filter((imp) => imp.systemSlugs.includes(projectSystemSlug))
        : [],
    [orderedImplementers, projectSystemSlug],
  );

  const [scopeLabel, setScopeLabel] = useState("Base completa");
  const [ellevoOsNumber, setEllevoOsNumber] = useState("");
  const [portalUrl, setPortalUrl] = useState("");
  const [legacySystem, setLegacySystem] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [includeCredentials, setIncludeCredentials] = useState(true);
  const [assignedAnalystId, setAssignedAnalystId] = useState<string>("open");
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [fixedItemIds, setFixedItemIds] = useState<string[]>([]);
  const [artifacts, setArtifacts] = useState<ConversionArtifactInput[]>([]);
  const [newArtifactKind, setNewArtifactKind] =
    useState<ConversionArtifactKind>("converted_base_link");
  const [newArtifactLabel, setNewArtifactLabel] = useState("");
  const [newArtifactUrl, setNewArtifactUrl] = useState("");

  const initKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open || !item) {
      initKeyRef.current = null;
      return;
    }
    const key = `${item.id}:${latestRound?.id ?? "none"}:${isResend ? "resend" : "new"}:${pendingItemsFromPreviousRounds.length}`;
    if (initKeyRef.current === key) return;
    initKeyRef.current = key;

    setScopeLabel(isResend ? "Reenvio de correções" : "Base completa");
    setEllevoOsNumber(latestRound?.ellevo_os_number || item.ticketNumber || "");
    setPortalUrl(latestRound?.portal_url || "");
    setLegacySystem(latestRound?.legacy_system || item.legacySystem || "");
    setUsername(latestRound?.homologation_username || "");
    setPassword("");
    setShowPassword(false);
    setIncludeCredentials(latestRound?.include_credentials_in_email ?? true);
    // Padrão: todos os implantadores do sistema (fila aberta). A sugestão do
    // roteamento aparece como texto de apoio, sem pré-seleção.
    setAssignedAnalystId("open");
    setDeliveryNotes("");
    setFixedItemIds(pendingItemsFromPreviousRounds.map((i) => i.id));
    setArtifacts([]);
    setNewArtifactLabel("");
    setNewArtifactUrl("");
  }, [open, item, latestRound, isResend, pendingItemsFromPreviousRounds]);

  const toggleFixedItem = (id: string) => {
    setFixedItemIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleAddArtifact = () => {
    const label = newArtifactLabel.trim();
    const url = newArtifactUrl.trim();
    if (!label || !url) {
      toast.error("Informe o título e o link completo (https://...).");
      return;
    }
    if (!/^https?:\/\//i.test(url)) {
      toast.error("O link deve começar com http:// ou https://.");
      return;
    }
    setArtifacts((prev) => [...prev, { kind: newArtifactKind, label, url }]);
    setNewArtifactLabel("");
    setNewArtifactUrl("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return;

    const trimmedScope = scopeLabel.trim() || (isResend ? "Reenvio de correções" : "Base completa");
    const trimmedPortal = portalUrl.trim();
    if (trimmedPortal && !/^https?:\/\//i.test(trimmedPortal)) {
      toast.error("URL do portal inválida. Use http:// ou https://.");
      return;
    }

    // Inclui link digitado mas não adicionado manualmente
    const finalArtifacts = [...artifacts];
    if (newArtifactLabel.trim() && newArtifactUrl.trim()) {
      if (!/^https?:\/\//i.test(newArtifactUrl.trim())) {
        toast.error("O link do anexo deve começar com http:// ou https://.");
        return;
      }
      finalArtifacts.push({
        kind: newArtifactKind,
        label: newArtifactLabel.trim(),
        url: newArtifactUrl.trim(),
      });
    }

    try {
      await createRound.mutateAsync({
        p_queue_id: item.id,
        p_scope_label: trimmedScope,
        p_portal_url: trimmedPortal || null,
        p_legacy_system: legacySystem.trim() || null,
        p_homologation_username: username.trim() || null,
        p_homologation_password: password || null,
        p_include_credentials_in_email: includeCredentials,
        p_ellevo_os_number: ellevoOsNumber.trim() || null,
        p_delivery_notes: deliveryNotes.trim() || null,
        p_assigned_analyst_id: assignedAnalystId === "open" ? null : assignedAnalystId,
        p_artifacts: finalArtifacts,
        p_fixed_item_ids: fixedItemIds,
      });
      onOpenChange(false);
      onSuccess?.();
    } catch {
      // Erro já exibido no hook
    }
  };

  if (!item) return null;

  const isClosed = item.queueStatus === "done" || item.queueStatus === "cancelled";
  const deadline = getHomologationDeadline(item.deploymentDate);
  const systemLabel =
    normalizeSystemType(item.systemType) || item.systemType || "do projeto";
  const openQueueLabel = `Todos implantadores do sistema ${systemLabel}`;
  const deadlineSupportText = deadline.deadline
    ? `${deadline.label} · último dia útil antes do início da Implantação`
    : null;
  const isRegSystem =
    projectSystemSlug === "orion-reg" || (item.systemType ?? "").toUpperCase().includes("REG");
  const selectedImplementer =
    assignedAnalystId !== "open"
      ? orderedImplementers.find((imp) => imp.id === assignedAnalystId) ?? null
      : null;
  // Sugestão (sem pré-seleção): implantador da rodada anterior, o já vinculado
  // à homologação, o responsável pela implantação ou o único do sistema (ex.: REG).
  const suggestedImplementer = (() => {
    const candidateIds = [
      latestRound?.assigned_analyst_id,
      item.homologationAnalyst,
      item.implementationResponsibleId,
    ].filter((id): id is string => Boolean(id));
    for (const id of candidateIds) {
      const found = orderedImplementers.find((imp) => imp.id === id);
      if (found) return found;
    }
    return compatibleImplementers.length === 1 ? compatibleImplementers[0] : null;
  })();
  const fixedCount = pendingItemsFromPreviousRounds.filter((p) =>
    fixedItemIds.includes(p.id),
  ).length;
  const conversionAnalyst = formatConversionPersonName(item.assignedToName) || "Não atribuído";
  const scopeSummary = scopeLabel.trim() || "defina o escopo";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="send-homologation-dialog"
        className="flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-3xl flex-col gap-0 overflow-hidden p-0 sm:max-h-[90dvh] sm:p-0"
      >
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          {/* Cabeçalho fixo */}
          <DialogHeader className="shrink-0 space-y-1 border-b bg-muted/20 p-4 pr-14 text-left sm:px-6">
            <DialogTitle className="flex items-center gap-2 text-base">
              <Send className="h-4 w-4 text-primary" />
              {isResend
                ? `Reenviar para Homologação · Rodada #${nextRoundNumber}`
                : "Enviar para Homologação · Rodada #1"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Entrega da Conversão para o implantador validar a base convertida.
            </DialogDescription>
          </DialogHeader>

          {/* Corpo rolável */}
          <div
            data-testid="send-homologation-body"
            className="min-h-0 flex-1 overflow-y-auto"
          >
            <div className="space-y-5 p-4 sm:px-6">
              {/* 0. Faixa-resumo somente leitura */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-xl border bg-card p-3 sm:grid-cols-3">
                <SummaryField label="Cartório">
                  <span title={item.clientName}>{item.clientName || "—"}</span>
                </SummaryField>
                <SummaryField label="Nº Chamado">
                  {item.ticketNumber ? (
                    <EllevoTicketLink ticketNumber={item.ticketNumber} className="text-xs" />
                  ) : (
                    "—"
                  )}
                </SummaryField>
                <SummaryField label="Sistema destino ← legado">
                  {item.systemType || "—"}
                  <span className="text-muted-foreground">
                    {" ← "}
                    {item.legacySystem || "legado não informado"}
                  </span>
                </SummaryField>
                <SummaryField label="Analista da Conversão">{conversionAnalyst}</SummaryField>
                <SummaryField label="Implantação · prazo da homologação">
                  {item.deploymentDate
                    ? formatDateOnlyPtBr(item.deploymentDate)
                    : "Sem data de implantação"}
                  {item.deploymentDate && (
                    <span className={cn("ml-1", deadline.textClass)}>· {deadline.label}</span>
                  )}
                </SummaryField>
                <SummaryField label="Rodada">#{nextRoundNumber}</SummaryField>
              </div>

              {deadlineSupportText ? (
                <p
                  data-testid="send-homologation-deadline"
                  className="-mt-2 text-[11px] text-muted-foreground"
                >
                  Prazo da homologação:{" "}
                  <span className={cn("font-medium", deadline.textClass)}>
                    {deadlineSupportText}
                  </span>
                </p>
              ) : (
                <div
                  data-testid="send-homologation-no-deployment-date"
                  className="-mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Projeto sem data de Implantação Fase 1 em Projetos</span>
                  <a
                    href={`/projects?id=${item.projectId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
                  >
                    Abrir projeto
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}

              {isClosed && (
                <div className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Esta conversão está encerrada/cancelada e não pode abrir nova rodada.</span>
                </div>
              )}

              {/* 1. Escopo da rodada */}
              <section className="space-y-2">
                <SectionHeading number={1} title="Escopo da rodada" required />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="round-scope" className="sr-only">
                      Escopo da rodada
                    </Label>
                    <Input
                      id="round-scope"
                      value={scopeLabel}
                      onChange={(e) => setScopeLabel(e.target.value)}
                      placeholder={isResend ? "Ex.: Reenvio de correções" : "Ex.: Base completa"}
                      className={FIELD_CLASS}
                      required
                    />
                    <div className="flex flex-wrap gap-1">
                      {scopePresets.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setScopeLabel(preset)}
                          className={cn(
                            "rounded-md border px-2 py-0.5 text-[11px] transition-colors",
                            scopeLabel === preset
                              ? "border-primary/40 bg-primary/10 text-primary"
                              : "border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground",
                          )}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="round-os" className="text-[11px] text-muted-foreground">
                      Nº Chamado 0800 da rodada
                    </Label>
                    <Input
                      id="round-os"
                      value={ellevoOsNumber}
                      onChange={(e) => setEllevoOsNumber(e.target.value)}
                      placeholder="Ex.: 123456"
                      className={FIELD_CLASS}
                    />
                  </div>
                </div>
              </section>

              {/* 2. Ambiente de homologação */}
              <section className="space-y-2">
                <SectionHeading number={2} title="Ambiente de homologação" />
                <div className="space-y-3 rounded-xl border bg-card p-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="round-portal" className="text-[11px] text-muted-foreground">
                        URL do portal
                      </Label>
                      <Input
                        id="round-portal"
                        value={portalUrl}
                        onChange={(e) => setPortalUrl(e.target.value)}
                        placeholder="https://..."
                        className={FIELD_CLASS}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="round-legacy" className="text-[11px] text-muted-foreground">
                        Sistema legado (origem)
                      </Label>
                      <Input
                        id="round-legacy"
                        value={legacySystem}
                        onChange={(e) => setLegacySystem(e.target.value)}
                        placeholder="Ex.: Cartório Soft / Sky"
                        className={FIELD_CLASS}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="round-user" className="text-[11px] text-muted-foreground">
                        Usuário
                      </Label>
                      <Input
                        id="round-user"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Usuário de acesso"
                        autoComplete="off"
                        className={FIELD_CLASS}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="round-pass" className="text-[11px] text-muted-foreground">
                        Senha
                      </Label>
                      <div className="relative">
                        <Input
                          id="round-pass"
                          data-testid="send-homologation-password"
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Senha temporária"
                          autoComplete="new-password"
                          className={cn(FIELD_CLASS, "pr-10")}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground hover:text-foreground"
                          aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                        >
                          {showPassword ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                    <Checkbox
                      checked={includeCredentials}
                      onCheckedChange={(checked) => setIncludeCredentials(checked === true)}
                    />
                    <span>Incluir credenciais no e-mail</span>
                  </label>
                </div>
              </section>

              {/* 3. Base e arquivos */}
              <section className="space-y-2">
                <SectionHeading
                  number={3}
                  title="Base e arquivos"
                  aside={
                    <span className="text-[11px] text-muted-foreground">
                      Bases grandes sempre via link externo
                    </span>
                  }
                />
                <div className="space-y-2 rounded-xl border bg-card p-3">
                  {artifacts.length > 0 ? (
                    <ul className="divide-y rounded-lg border">
                      {artifacts.map((art, index) => (
                        <li
                          key={`${art.url}-${index}`}
                          className="flex items-center gap-2 px-2.5 py-1.5 text-xs"
                        >
                          <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                            {ARTIFACT_KIND_LABELS[art.kind]}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{art.label}</p>
                            <p className="truncate text-[11px] text-muted-foreground">{art.url}</p>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                            onClick={() =>
                              setArtifacts((prev) => prev.filter((_, i) => i !== index))
                            }
                            aria-label="Remover link"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">
                      Nenhum link adicionado. Informe ao menos o link da base convertida
                      (SharePoint / OneDrive).
                    </p>
                  )}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <div className="sm:col-span-4">
                      <Select
                        value={newArtifactKind}
                        onValueChange={(v) => setNewArtifactKind(v as ConversionArtifactKind)}
                      >
                        <SelectTrigger className={FIELD_CLASS} aria-label="Tipo do link">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(ARTIFACT_KIND_LABELS).map(([k, lbl]) => (
                            <SelectItem key={k} value={k}>
                              {lbl}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="sm:col-span-3">
                      <Input
                        value={newArtifactLabel}
                        onChange={(e) => setNewArtifactLabel(e.target.value)}
                        placeholder="Título"
                        aria-label="Título do link"
                        className={FIELD_CLASS}
                      />
                    </div>
                    <div className="flex gap-1.5 sm:col-span-5">
                      <Input
                        value={newArtifactUrl}
                        onChange={(e) => setNewArtifactUrl(e.target.value)}
                        placeholder="https://..."
                        aria-label="URL do link"
                        className={cn(FIELD_CLASS, "flex-1")}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-10 w-10 shrink-0 sm:h-8 sm:w-8"
                        onClick={handleAddArtifact}
                        aria-label="Adicionar link"
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              </section>

              {/* 4. Apontamentos corrigidos (somente reenvios) */}
              {isResend && (
                <section className="space-y-2">
                  <SectionHeading
                    number={4}
                    title="Apontamentos corrigidos"
                    aside={
                      pendingItemsFromPreviousRounds.length > 0 ? (
                        <span className="text-[11px] text-muted-foreground">
                          {fixedCount} de {pendingItemsFromPreviousRounds.length} marcados como
                          corrigidos
                        </span>
                      ) : null
                    }
                  />
                  {pendingItemsFromPreviousRounds.length === 0 ? (
                    <p className="rounded-xl border border-dashed p-3 text-[11px] text-muted-foreground">
                      Nenhum apontamento pendente nas rodadas anteriores.
                    </p>
                  ) : (
                    <div className="space-y-1.5 rounded-xl border bg-card p-2">
                      {pendingItemsFromPreviousRounds.map((pending) => {
                        const checked = fixedItemIds.includes(pending.id);
                        return (
                          <label
                            key={pending.id}
                            className={cn(
                              "flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 text-xs transition-colors hover:bg-muted/40",
                              checked && "bg-emerald-50/60 dark:bg-emerald-950/20",
                            )}
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={() => toggleFixedItem(pending.id)}
                              className="mt-0.5"
                            />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="font-semibold text-foreground">
                                {pending.routine_name || "Rotina não informada"}
                                <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                                  R#{pending.roundNumber}
                                </span>
                              </p>
                              <p className="whitespace-pre-wrap break-words text-muted-foreground">
                                {pending.description}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* 5. Implantador */}
              <section className="space-y-2">
                <SectionHeading number={isResend ? 5 : 4} title="Implantador" />
                <div className="space-y-2">
                  <Label htmlFor="round-analyst" className="sr-only">
                    Implantador responsável
                  </Label>
                  <Select value={assignedAnalystId} onValueChange={setAssignedAnalystId}>
                    <SelectTrigger id="round-analyst" className={FIELD_CLASS}>
                      <SelectValue placeholder={openQueueLabel} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="open">{openQueueLabel}</SelectItem>
                      {orderedImplementers.map((imp) => {
                        const matchesSystem =
                          projectSystemSlug && imp.systemSlugs.includes(projectSystemSlug);
                        return (
                          <SelectItem key={imp.id} value={imp.id}>
                            {imp.name}
                            {matchesSystem ? " ★ sistema compatível" : ""}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  {suggestedImplementer && assignedAnalystId !== suggestedImplementer.id && (
                    <div
                      data-testid="send-homologation-suggestion"
                      className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground"
                    >
                      <span>
                        Sugestão pelo roteamento:{" "}
                        <span className="font-medium text-foreground">
                          {formatConversionPersonName(suggestedImplementer.name)}
                        </span>
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => setAssignedAnalystId(suggestedImplementer.id)}
                      >
                        Usar sugestão
                      </Button>
                    </div>
                  )}
                  <p
                    className="text-[11px] text-muted-foreground"
                    data-testid="send-homologation-recipients"
                  >
                    <span className="font-medium text-foreground">Quem será avisado: </span>
                    {selectedImplementer
                      ? formatConversionPersonName(selectedImplementer.name)
                      : `Todos os implantadores ativos do sistema ${systemLabel}`}
                    {!selectedImplementer && compatibleImplementers.length > 0 && (
                      <>
                        {" ("}
                        {compatibleImplementers
                          .map((imp) => formatConversionPersonName(imp.name))
                          .join(", ")}
                        {")"}
                      </>
                    )}
                  </p>
                  {isRegSystem && (
                    <p className="flex items-center gap-1.5 text-[11px] text-violet-700 dark:text-violet-300">
                      <Info className="h-3.5 w-3.5 shrink-0" />
                      Orion REG: homologação exclusiva do Julio Araujo
                    </p>
                  )}
                </div>
              </section>

              {/* 6. Observações */}
              <section className="space-y-2">
                <SectionHeading
                  number={isResend ? 6 : 5}
                  title={isResend ? "Correções realizadas" : "Observações da entrega"}
                />
                <Label htmlFor="round-notes" className="sr-only">
                  Observações da entrega / correções realizadas
                </Label>
                <Textarea
                  id="round-notes"
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  placeholder={
                    isResend
                      ? "Descreva o que foi corrigido desde a rodada anterior..."
                      : "Descreva o que foi convertido e os pontos de atenção para o implantador..."
                  }
                  rows={3}
                  className="text-base sm:text-xs"
                />
              </section>
            </div>
          </div>

          {/* Rodapé fixo */}
          <DialogFooter className="shrink-0 flex-col gap-2 border-t bg-muted/20 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:space-x-0 sm:px-6">
            <p className="min-w-0 truncate text-xs text-muted-foreground">
              Rodada #{nextRoundNumber} ·{" "}
              <span className={cn(scopeLabel.trim() ? "text-foreground" : "italic")}>
                {scopeSummary}
              </span>
            </p>
            <div className="flex gap-2 sm:shrink-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="h-10 flex-1 text-xs sm:h-8 sm:flex-none"
                disabled={createRound.isPending}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={createRound.isPending || isClosed}
                className="h-10 flex-1 gap-1.5 text-xs sm:h-8 sm:flex-none"
              >
                {createRound.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {isResend ? `Reenviar Rodada #${nextRoundNumber}` : "Enviar Rodada #1"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
