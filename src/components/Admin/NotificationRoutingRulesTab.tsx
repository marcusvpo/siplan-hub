import { useState } from "react";
import {
  Bell,
  CheckCircle2,
  Eye,
  Loader2,
  Mail,
  Save,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { usePermissions } from "@/hooks/usePermissions";
import { useOperationalCatalogs } from "@/hooks/useOperationalMapping";
import {
  useNotificationRoutingRules,
  usePreviewRoutingRecipients,
} from "@/hooks/useNotificationRoutingRules";
import { getOperationalSystemStyle } from "@/components/Operational/OperationalBadges";
import type { NotificationRoutingRuleRow } from "@/integrations/supabase/types";

function toggleSlugInList(list: string[], slug: string): string[] {
  return list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug];
}

function RuleCard({
  rule,
  roles,
  canManage,
  onSave,
  onOpenPreview,
}: {
  rule: NotificationRoutingRuleRow;
  roles: { slug: string; name: string }[];
  canManage: boolean;
  onSave: (id: string, patch: Partial<NotificationRoutingRuleRow>) => Promise<void>;
  onOpenPreview: (rule: NotificationRoutingRuleRow) => void;
}) {
  const [draft, setDraft] = useState<NotificationRoutingRuleRow>(rule);
  const [extraEmailsInput, setExtraEmailsInput] = useState((rule.extra_emails || []).join(", "));
  const [extraCcEmailsInput, setExtraCcEmailsInput] = useState((rule.extra_cc_emails || []).join(", "));
  const [saving, setSaving] = useState(false);

  const isDirty =
    draft.is_active !== rule.is_active ||
    draft.filter_by_project_system !== rule.filter_by_project_system ||
    draft.include_project_implementer !== rule.include_project_implementer ||
    draft.include_stage_responsible !== rule.include_stage_responsible ||
    draft.include_admins_inapp !== rule.include_admins_inapp ||
    JSON.stringify(draft.inapp_role_slugs) !== JSON.stringify(rule.inapp_role_slugs) ||
    JSON.stringify(draft.email_to_role_slugs) !== JSON.stringify(rule.email_to_role_slugs) ||
    JSON.stringify(draft.email_cc_role_slugs) !== JSON.stringify(rule.email_cc_role_slugs) ||
    extraEmailsInput.trim() !== (rule.extra_emails || []).join(", ").trim() ||
    extraCcEmailsInput.trim() !== (rule.extra_cc_emails || []).join(", ").trim();

  const handleSave = async () => {
    if (!canManage) return;
    setSaving(true);
    try {
      const parsedExtras = extraEmailsInput
        .split(/[,;\s]+/)
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes("@"));
      const parsedExtraCc = extraCcEmailsInput
        .split(/[,;\s]+/)
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes("@"));

      await onSave(rule.id, {
        is_active: draft.is_active,
        filter_by_project_system: draft.filter_by_project_system,
        include_project_implementer: draft.include_project_implementer,
        include_stage_responsible: draft.include_stage_responsible,
        include_admins_inapp: draft.include_admins_inapp,
        inapp_role_slugs: draft.inapp_role_slugs,
        email_to_role_slugs: draft.email_to_role_slugs,
        email_cc_role_slugs: draft.email_cc_role_slugs,
        extra_emails: parsedExtras,
        extra_cc_emails: parsedExtraCc,
      });
      toast.success(`Regra "${rule.event_label}" salva com sucesso!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar regra de disparo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className={cn("transition-all", !draft.is_active && "opacity-70 bg-muted/20")}>
      <CardHeader className="p-4 pb-3 space-y-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-sm font-bold">{rule.event_label}</CardTitle>
              <Badge variant="outline" className="font-mono text-[10px]">
                {rule.event_key}
              </Badge>
              <Badge
                variant={draft.is_active ? "default" : "secondary"}
                className="text-[10px]"
              >
                {draft.is_active ? "Ativa" : "Pausada"}
              </Badge>
            </div>
            {rule.description && (
              <CardDescription className="text-xs">{rule.description}</CardDescription>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => onOpenPreview(rule)}
            >
              <Eye className="h-3.5 w-3.5" />
              Simular
            </Button>
            {canManage && isDirty && (
              <Button
                type="button"
                size="sm"
                className="h-8 gap-1.5 text-xs"
                disabled={saving}
                onClick={() => void handleSave()}
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Salvar
              </Button>
            )}
            <div className="flex items-center gap-1.5 rounded-md border px-2 py-1">
              <Switch
                checked={draft.is_active}
                disabled={!canManage}
                onCheckedChange={(checked) => setDraft((p) => ({ ...p, is_active: checked }))}
                aria-label={`Ativar regra ${rule.event_label}`}
              />
            </div>
          </div>
        </div>

        {/* Opções de escopo */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <Switch
              checked={draft.filter_by_project_system}
              disabled={!canManage}
              onCheckedChange={(v) => setDraft((p) => ({ ...p, filter_by_project_system: v }))}
            />
            <span>Filtrar pelo sistema do projeto (Orion TN/PRO/REG)</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <Switch
              checked={draft.include_project_implementer}
              disabled={!canManage}
              onCheckedChange={(v) => setDraft((p) => ({ ...p, include_project_implementer: v }))}
            />
            <span>Incluir Implantador</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <Switch
              checked={draft.include_stage_responsible}
              disabled={!canManage}
              onCheckedChange={(v) => setDraft((p) => ({ ...p, include_stage_responsible: v }))}
            />
            <span>Incluir Resp. da Etapa</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <Switch
              checked={draft.include_admins_inapp}
              disabled={!canManage}
              onCheckedChange={(v) => setDraft((p) => ({ ...p, include_admins_inapp: v }))}
            />
            <span>Admins no Sino</span>
          </label>
        </div>
      </CardHeader>

      <CardContent className="p-4 pt-0 space-y-3">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {/* Sino In-App */}
          <div className="rounded-lg border bg-muted/20 p-2.5 space-y-2">
            <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Bell className="h-3.5 w-3.5 text-primary" />
              Sino In-App (Papéis)
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {roles.map((r) => {
                const active = draft.inapp_role_slugs.includes(r.slug);
                return (
                  <button
                    key={r.slug}
                    type="button"
                    disabled={!canManage}
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        inapp_role_slugs: toggleSlugInList(p.inapp_role_slugs, r.slug),
                      }))
                    }
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground",
                      !canManage && "cursor-not-allowed opacity-70"
                    )}
                  >
                    {r.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* E-mail TO */}
          <div className="rounded-lg border bg-muted/20 p-2.5 space-y-2">
            <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-emerald-600" />
              E-mail Para / TO (Papéis)
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {roles.map((r) => {
                const active = draft.email_to_role_slugs.includes(r.slug);
                return (
                  <button
                    key={r.slug}
                    type="button"
                    disabled={!canManage}
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        email_to_role_slugs: toggleSlugInList(p.email_to_role_slugs, r.slug),
                      }))
                    }
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
                      active
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-border bg-background text-muted-foreground hover:text-foreground",
                      !canManage && "cursor-not-allowed opacity-70"
                    )}
                  >
                    {r.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* E-mail CC */}
          <div className="rounded-lg border bg-muted/20 p-2.5 space-y-2">
            <Label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-blue-600" />
              E-mail Cópia / CC (Papéis)
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {roles.map((r) => {
                const active = draft.email_cc_role_slugs.includes(r.slug);
                return (
                  <button
                    key={r.slug}
                    type="button"
                    disabled={!canManage}
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        email_cc_role_slugs: toggleSlugInList(p.email_cc_role_slugs, r.slug),
                      }))
                    }
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
                      active
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-border bg-background text-muted-foreground hover:text-foreground",
                      !canManage && "cursor-not-allowed opacity-70"
                    )}
                  >
                    {r.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Label className="text-[11px] font-semibold text-muted-foreground shrink-0">
              E-mails extras em Para (TO):
            </Label>
            <Input
              value={extraEmailsInput}
              disabled={!canManage}
              onChange={(e) => setExtraEmailsInput(e.target.value)}
              placeholder="ex: destino@siplan.com.br"
              className="h-8 text-xs"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-[11px] font-semibold text-muted-foreground shrink-0">
              E-mails extras em Cópia (CC):
            </Label>
            <Input
              value={extraCcEmailsInput}
              disabled={!canManage}
              onChange={(e) => setExtraCcEmailsInput(e.target.value)}
              placeholder="ex: marcos.ortiz@siplan.com.br"
              className="h-8 text-xs"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function NotificationRoutingRulesTab() {
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("admin_notifications", "manage");
  const { rules, isLoading, updateRule } = useNotificationRoutingRules();
  const { data: catalogs } = useOperationalCatalogs();

  const [previewRule, setPreviewRule] = useState<NotificationRoutingRuleRow | null>(null);
  const [previewSystem, setPreviewSystem] = useState<string>("Orion TN");

  const { data: previewData, isFetching: previewLoading } = usePreviewRoutingRecipients(
    previewRule?.event_key ?? null,
    previewSystem,
    null
  );

  const activeRoles = (catalogs?.activeRoles ?? []).map((r) => ({
    slug: r.slug,
    name: r.name,
  }));

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12 text-sm text-muted-foreground gap-2">
        <Loader2 className="h-4 w-4 animate-spin" />
        Carregando motor de regras de disparo...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="border-primary/25 bg-primary/5">
        <CardContent className="p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <p className="text-sm font-bold flex items-center gap-2 text-foreground">
              <SlidersHorizontal className="h-4 w-4 text-primary" />
              Motor Visual de Regras de Disparo (Sino + E-mail n8n)
            </p>
            <p className="text-xs text-muted-foreground">
              Todas as automações de etapas e Transição de Conhecimento (DTC) consultam estas regras em tempo real no banco, ignorando automaticamente contas desligadas.
            </p>
          </div>
          <Badge variant="outline" className="self-start sm:self-center text-xs font-semibold">
            {rules.filter((r) => r.is_active).length}/{rules.length} regras ativas
          </Badge>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {rules.map((rule) => (
          <RuleCard
            key={rule.id}
            rule={rule}
            roles={activeRoles}
            canManage={canManage}
            onSave={async (id, patch) => {
              await updateRule.mutateAsync({ id, updates: patch });
            }}
            onOpenPreview={(r) => setPreviewRule(r)}
          />
        ))}
      </div>

      {/* Modal Simulador Ao Vivo */}
      <Dialog open={Boolean(previewRule)} onOpenChange={(open) => !open && setPreviewRule(null)}>
        <DialogContent className="max-h-[90vh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-primary" />
              Simulador de Destinatários — {previewRule?.event_label}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Prévia em tempo real executada diretamente pela função SQL do Siplan HUB com os perfis ativos do Mapeamento Operacional.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {["Orion TN", "Orion PRO", "Orion REG"].map((sys) => {
                const style = getOperationalSystemStyle(sys);
                const selected = previewSystem === sys;
                return (
                  <button
                    key={sys}
                    type="button"
                    onClick={() => setPreviewSystem(sys)}
                    className={cn(
                      "flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-bold transition-all",
                      selected ? cn(style.solidClass, "shadow-sm") : "bg-background hover:bg-muted/50"
                    )}
                  >
                    <span className="flex items-center gap-1.5">
                      <span className={cn("h-2 w-2 rounded-full", selected ? "bg-white" : style.dotClass)} />
                      {sys}
                    </span>
                    {selected && <CheckCircle2 className="h-3.5 w-3.5 text-white" />}
                  </button>
                );
              })}
            </div>

            {previewLoading ? (
              <div className="flex items-center justify-center py-8 text-xs text-muted-foreground gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Resolvendo destinatários...
              </div>
            ) : previewData ? (
              <div className="space-y-3 text-xs">
                <div className="rounded-lg border p-3 space-y-1.5">
                  <p className="font-bold text-foreground flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-emerald-600" />
                    E-mail Para / TO ({previewData.to_emails.length})
                  </p>
                  {previewData.to_emails.length === 0 ? (
                    <p className="text-muted-foreground">Nenhum e-mail TO resolvido para este sistema.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {previewData.to_emails.map((email) => (
                        <Badge key={email} variant="secondary" className="font-mono text-[11px]">
                          {email}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-lg border p-3 space-y-1.5">
                  <p className="font-bold text-foreground flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-blue-600" />
                    E-mail Cópia / CC ({previewData.cc_emails.length})
                  </p>
                  {previewData.cc_emails.length === 0 ? (
                    <p className="text-muted-foreground">Nenhum e-mail em CC.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {previewData.cc_emails.map((email) => (
                        <Badge key={email} variant="outline" className="font-mono text-[11px]">
                          {email}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-lg border p-3 space-y-1.5">
                  <p className="font-bold text-foreground flex items-center gap-1.5">
                    <Bell className="h-3.5 w-3.5 text-primary" />
                    Sino In-App ({previewData.inapp_users.length})
                  </p>
                  {previewData.inapp_users.length === 0 ? (
                    <p className="text-muted-foreground">Nenhum usuário no sino.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {previewData.inapp_users.map((u) => (
                        <div
                          key={u.id}
                          className="flex items-center justify-between gap-2 rounded-md border bg-muted/25 px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate">{u.full_name}</p>
                            <p className="text-[10px] text-muted-foreground truncate">{u.reason}</p>
                          </div>
                          {u.on_vacation && (
                            <Badge variant="outline" className="shrink-0 border-amber-500/40 bg-amber-500/10 text-[9.5px] text-amber-700 dark:text-amber-300">
                              🌴 Férias
                            </Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
