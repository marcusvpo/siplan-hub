import { useEffect, useMemo, useRef, useState } from "react";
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
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Send,
  Plus,
  Trash2,
  Link2,
  Loader2,
  CheckSquare,
  AlertCircle,
} from "lucide-react";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import { useHomologationRounds } from "@/hooks/useHomologationRounds";
import { useOperationalImplementers } from "@/hooks/useOperationalImplementers";
import type {
  ConversionArtifactInput,
  ConversionArtifactKind,
} from "@/integrations/supabase/types";
import { toast } from "sonner";

const SCOPE_PRESETS = [
  "Base Completa",
  "Complementar",
  "Reenvio de Correções",
  "Parcial (Módulo Específico)",
];

const ARTIFACT_KIND_LABELS: Record<ConversionArtifactKind, string> = {
  converted_base_link: "Base Convertida (Link)",
  legacy_backup_link: "Backup Legado (Link)",
  inconsistencies_doc: "Documento de Apoio",
  evidence_link: "Evidência / Print",
  other: "Outro Link",
};

interface SendHomologationRoundDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: ConversionQueueItem | null;
  onSuccess?: () => void;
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

  const [scopeLabel, setScopeLabel] = useState("Base Completa");
  const [ellevoOsNumber, setEllevoOsNumber] = useState("");
  const [portalUrl, setPortalUrl] = useState("");
  const [legacySystem, setLegacySystem] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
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

    setScopeLabel(
      isResend
        ? latestRound?.scope_label || "Reenvio de Correções"
        : "Base Completa",
    );
    setEllevoOsNumber(latestRound?.ellevo_os_number || item.ticketNumber || "");
    setPortalUrl(latestRound?.portal_url || "");
    setLegacySystem(latestRound?.legacy_system || item.legacySystem || "");
    setUsername(latestRound?.homologation_username || "");
    setPassword("");
    setIncludeCredentials(latestRound?.include_credentials_in_email ?? true);
    setAssignedAnalystId(
      latestRound?.assigned_analyst_id ||
        item.homologationAnalyst ||
        item.implementationResponsibleId ||
        "open",
    );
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
    setArtifacts((prev) => [
      ...prev,
      { kind: newArtifactKind, label, url },
    ]);
    setNewArtifactLabel("");
    setNewArtifactUrl("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return;

    const trimmedScope = scopeLabel.trim() || "Base Completa";
    const trimmedPortal = portalUrl.trim();
    if (trimmedPortal && !/^https?:\/\//i.test(trimmedPortal)) {
      toast.error("URL do portal inválida. Use http:// ou https://.");
      return;
    }

    // Inclui artefato digitado mas não adicionado manualmente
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
        p_assigned_analyst_id:
          assignedAnalystId === "open" ? null : assignedAnalystId,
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-2xl overflow-hidden p-0">
        <form
          onSubmit={handleSubmit}
          className="flex max-h-[calc(100dvh-1rem)] flex-col"
        >
          <div className="overflow-y-auto p-4 sm:p-6">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 pr-6 text-base sm:text-lg">
                <Send className="h-4 w-4 text-primary" />
                {isResend
                  ? `Reenviar para Homologação · Rodada #${nextRoundNumber}`
                  : "Enviar para Homologação · Rodada #1"}
              </DialogTitle>
              <DialogDescription className="text-xs sm:text-sm">
                <strong className="text-foreground">{item.clientName}</strong>
                {item.systemType ? ` · ${item.systemType}` : ""}
                {item.legacySystem ? ` (Legado: ${item.legacySystem})` : ""}
              </DialogDescription>
            </DialogHeader>

            <div className="mt-4 space-y-4">
              {/* Escopo + OS Ellevo */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="round-scope" className="text-xs font-medium">
                    Escopo / Tipo da Rodada <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="round-scope"
                    value={scopeLabel}
                    onChange={(e) => setScopeLabel(e.target.value)}
                    placeholder="Ex.: Base Completa"
                    className="h-11 text-base sm:h-9 sm:text-sm"
                    required
                  />
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {SCOPE_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setScopeLabel(preset)}
                        className="rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="round-os" className="text-xs font-medium">
                    Nº OS / Chamado Ellevo
                  </Label>
                  <Input
                    id="round-os"
                    value={ellevoOsNumber}
                    onChange={(e) => setEllevoOsNumber(e.target.value)}
                    placeholder="Ex.: 123456"
                    className="h-11 text-base sm:h-9 sm:text-sm"
                  />
                </div>
              </div>

              {/* Portal + Sistema Legado */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="round-portal" className="text-xs font-medium">
                    URL do Portal de Homologação
                  </Label>
                  <Input
                    id="round-portal"
                    value={portalUrl}
                    onChange={(e) => setPortalUrl(e.target.value)}
                    placeholder="https://..."
                    className="h-11 text-base sm:h-9 sm:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="round-legacy" className="text-xs font-medium">
                    Sistema Legado (Origem)
                  </Label>
                  <Input
                    id="round-legacy"
                    value={legacySystem}
                    onChange={(e) => setLegacySystem(e.target.value)}
                    placeholder="Ex.: Cartório Soft / Sky"
                    className="h-11 text-base sm:h-9 sm:text-sm"
                  />
                </div>
              </div>

              {/* Credenciais temporárias */}
              <div className="space-y-2.5 rounded-lg border bg-muted/20 p-3">
                <p className="text-xs font-semibold text-foreground">
                  Credenciais Temporárias de Homologação (opcional)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="round-user" className="text-xs">
                      Usuário
                    </Label>
                    <Input
                      id="round-user"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Usuário de acesso"
                      autoComplete="off"
                      className="h-11 text-base sm:h-9 sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="round-pass" className="text-xs">
                      Senha temporária
                    </Label>
                    <Input
                      id="round-pass"
                      type="text"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Senha temporária"
                      autoComplete="off"
                      className="h-11 text-base sm:h-9 sm:text-sm"
                    />
                  </div>
                </div>
                <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-muted-foreground">
                  <Checkbox
                    checked={includeCredentials}
                    onCheckedChange={(checked) =>
                      setIncludeCredentials(checked === true)
                    }
                  />
                  <span>Incluir credenciais no e-mail de homologação</span>
                </label>
              </div>

              {/* Implantador sugerido */}
              <div className="space-y-1.5">
                <Label htmlFor="round-analyst" className="text-xs font-medium">
                  Implantador Responsável (opcional)
                </Label>
                <Select
                  value={assignedAnalystId}
                  onValueChange={setAssignedAnalystId}
                >
                  <SelectTrigger
                    id="round-analyst"
                    className="h-11 text-base sm:h-9 sm:text-sm"
                  >
                    <SelectValue placeholder="Fila Geral (em aberto)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">
                      Fila Geral (qualquer implantador do sistema)
                    </SelectItem>
                    {orderedImplementers.map((imp) => {
                      const matchesSystem =
                        projectSystemSlug &&
                        imp.systemSlugs.includes(projectSystemSlug);
                      return (
                        <SelectItem key={imp.id} value={imp.id}>
                          {imp.name}
                          {matchesSystem ? " ★ (Sistema compatível)" : ""}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>

              {/* Links externos (SharePoint / OneDrive / Nextcloud) */}
              <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-semibold">
                    <Link2 className="h-3.5 w-3.5 text-primary" />
                    Links da Base / SharePoint / OneDrive
                  </p>
                  <span className="text-[11px] text-muted-foreground">
                    Bases grandes sempre via link externo
                  </span>
                </div>

                {artifacts.length > 0 && (
                  <div className="space-y-1.5">
                    {artifacts.map((art, index) => (
                      <div
                        key={`${art.url}-${index}`}
                        className="flex items-center justify-between gap-2 rounded-md border bg-background px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <Badge variant="secondary" className="mr-1.5 text-[10px]">
                            {ARTIFACT_KIND_LABELS[art.kind]}
                          </Badge>
                          <span className="font-medium">{art.label}</span>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {art.url}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 shrink-0 text-destructive"
                          onClick={() =>
                            setArtifacts((prev) =>
                              prev.filter((_, i) => i !== index),
                            )
                          }
                          aria-label="Remover link"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <Select
                      value={newArtifactKind}
                      onValueChange={(v) =>
                        setNewArtifactKind(v as ConversionArtifactKind)
                      }
                    >
                      <SelectTrigger className="h-11 text-base sm:h-9 sm:text-xs">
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
                      placeholder="Título do link"
                      className="h-11 text-base sm:h-9 sm:text-xs"
                    />
                  </div>
                  <div className="flex gap-1.5 sm:col-span-5">
                    <Input
                      value={newArtifactUrl}
                      onChange={(e) => setNewArtifactUrl(e.target.value)}
                      placeholder="https://..."
                      className="h-11 flex-1 text-base sm:h-9 sm:text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-11 w-11 shrink-0 sm:h-9 sm:w-9"
                      onClick={handleAddArtifact}
                      aria-label="Adicionar link"
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>

              {/* Apontamentos pendentes da rodada anterior */}
              {pendingItemsFromPreviousRounds.length > 0 && (
                <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/40 p-3 dark:border-amber-900/50 dark:bg-amber-950/20">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-300">
                    <CheckSquare className="h-3.5 w-3.5" />
                    Apontamentos Pendentes ({pendingItemsFromPreviousRounds.length}) — marque os corrigidos nesta rodada:
                  </p>
                  <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                    {pendingItemsFromPreviousRounds.map((pending) => {
                      const checked = fixedItemIds.includes(pending.id);
                      return (
                        <label
                          key={pending.id}
                          className="flex cursor-pointer items-start gap-2 rounded-md border bg-background/90 p-2 text-xs"
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => toggleFixedItem(pending.id)}
                            className="mt-0.5"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="outline" className="text-[10px]">
                                Rodada #{pending.roundNumber}
                              </Badge>
                              {pending.routine_name && (
                                <span className="font-semibold text-foreground">
                                  {pending.routine_name}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 break-words text-muted-foreground">
                              {pending.description}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Observações de entrega */}
              <div className="space-y-1.5">
                <Label htmlFor="round-notes" className="text-xs font-medium">
                  Observações da Entrega / Correções Realizadas
                </Label>
                <Textarea
                  id="round-notes"
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  placeholder="Descreva o que foi convertido, corrigido ou pontos de atenção para o implantador..."
                  rows={3}
                  className="text-base sm:text-sm"
                />
              </div>

              {item.queueStatus === "done" || item.queueStatus === "cancelled" ? (
                <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>
                    Esta conversão está encerrada/cancelada e não pode abrir nova rodada.
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          <DialogFooter className="border-t bg-muted/20 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-11 sm:h-9"
              disabled={createRound.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={
                createRound.isPending ||
                item.queueStatus === "done" ||
                item.queueStatus === "cancelled"
              }
              className="h-11 gap-1.5 sm:h-9"
            >
              {createRound.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {isResend
                ? `Reenviar Rodada #${nextRoundNumber}`
                : "Enviar para Homologação"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
