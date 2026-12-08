import { Check, Crown, Layers, Sparkles, Star, Users } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { getOperationalSystemStyle } from "@/components/Operational/OperationalBadges";
import type { OperationalRoleRow, OperationalSystemRow } from "@/integrations/supabase/types";
import type { Team } from "@/types/admin";

export interface CollaboratorOperationalFieldsProps {
  teamsCatalog: Team[];
  rolesCatalog: OperationalRoleRow[];
  systemsCatalog: OperationalSystemRow[];
  selectedTeams: string[];
  onChangeTeams: (next: string[]) => void;
  selectedRoleIds: string[];
  onChangeRoleIds: (next: string[]) => void;
  selectedSystemIds: string[];
  onChangeSystemIds: (next: string[]) => void;
  mappingNotes?: string;
  onChangeMappingNotes?: (next: string) => void;
  mappingCompleted?: boolean;
  onChangeMappingCompleted?: (next: boolean) => void;
  showNotesAndStatus?: boolean;
  disabled?: boolean;
  compact?: boolean;
}

export function CollaboratorOperationalFields({
  teamsCatalog,
  rolesCatalog,
  systemsCatalog,
  selectedTeams,
  onChangeTeams,
  selectedRoleIds,
  onChangeRoleIds,
  selectedSystemIds,
  onChangeSystemIds,
  mappingNotes = "",
  onChangeMappingNotes,
  mappingCompleted = false,
  onChangeMappingCompleted,
  showNotesAndStatus = false,
  disabled = false,
  compact = false,
}: CollaboratorOperationalFieldsProps) {
  const orionSystems = systemsCatalog.filter((s) => s.category === "orion" && s.is_active);
  const legacySystems = systemsCatalog.filter((s) => s.category === "legacy" && s.is_active);
  const activeRoles = rolesCatalog.filter((r) => r.is_active);

  // Agrupa sistemas legados por família (Siplan, Control-M, Global, etc.)
  const legacyByFamily = legacySystems.reduce<Record<string, OperationalSystemRow[]>>((acc, sys) => {
    const fam = sys.family || "Legado";
    if (!acc[fam]) acc[fam] = [];
    acc[fam].push(sys);
    return acc;
  }, {});

  const toggleTeam = (teamValue: string) => {
    if (disabled) return;
    if (selectedTeams.includes(teamValue)) {
      onChangeTeams(selectedTeams.filter((t) => t !== teamValue));
    } else {
      onChangeTeams([...selectedTeams, teamValue]);
    }
  };

  const setPrimaryTeam = (teamValue: string) => {
    if (disabled) return;
    onChangeTeams([teamValue, ...selectedTeams.filter((t) => t !== teamValue)]);
  };

  const toggleRole = (roleId: string) => {
    if (disabled) return;
    if (selectedRoleIds.includes(roleId)) {
      onChangeRoleIds(selectedRoleIds.filter((id) => id !== roleId));
    } else {
      onChangeRoleIds([...selectedRoleIds, roleId]);
    }
  };

  const toggleSystem = (systemId: string) => {
    if (disabled) return;
    if (selectedSystemIds.includes(systemId)) {
      onChangeSystemIds(selectedSystemIds.filter((id) => id !== systemId));
    } else {
      onChangeSystemIds([...selectedSystemIds, systemId]);
    }
  };

  return (
    <div className={cn("space-y-5", compact && "space-y-4")}>
      {/* 1. Equipes de Atuação (Multi-equipes) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" />
            Equipes de Atuação (Multi-equipes)
          </Label>
          <span className="text-[11px] text-muted-foreground">
            {selectedTeams.length} selecionada(s)
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {teamsCatalog.map((team) => {
            const isSelected = selectedTeams.includes(team.value);
            const isPrimary = selectedTeams[0] === team.value;
            return (
              <div key={team.id} className="inline-flex items-center">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleTeam(team.value)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all min-h-[34px]",
                    isSelected
                      ? "bg-primary/10 text-primary border-primary/40 shadow-2xs"
                      : "bg-background text-muted-foreground border-border hover:bg-muted/60 hover:text-foreground",
                    disabled && "opacity-50 cursor-not-allowed",
                  )}
                >
                  {isSelected && <Check className="h-3 w-3 shrink-0" />}
                  <span>{team.label}</span>
                  {isPrimary && (
                    <span className="ml-0.5 rounded bg-primary/15 px-1 py-px text-[9px] font-bold uppercase">
                      Principal
                    </span>
                  )}
                </button>
                {isSelected && !isPrimary && selectedTeams.length > 1 && !disabled && (
                  <button
                    type="button"
                    title="Definir como equipe principal"
                    onClick={() => setPrimaryTeam(team.value)}
                    className="ml-0.5 rounded p-1 text-muted-foreground hover:text-amber-600 hover:bg-amber-500/10"
                  >
                    <Star className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Papéis Operacionais / Liderança */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Crown className="h-3.5 w-3.5" />
            Papéis Operacionais & Liderança
          </Label>
          <span className="text-[11px] text-muted-foreground">
            {selectedRoleIds.length} selecionado(s)
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {activeRoles.map((role) => {
            const isSelected = selectedRoleIds.includes(role.id);
            return (
              <button
                key={role.id}
                type="button"
                disabled={disabled}
                onClick={() => toggleRole(role.id)}
                title={role.description || role.name}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all min-h-[34px]",
                  isSelected
                    ? role.is_leadership
                      ? "bg-amber-500/15 text-amber-900 dark:text-amber-200 border-amber-500/50 shadow-2xs"
                      : role.slug === "pos_implantacao"
                        ? "bg-violet-500/15 text-violet-900 dark:text-violet-200 border-violet-500/50 shadow-2xs"
                        : "bg-primary/12 text-primary border-primary/40 shadow-2xs"
                    : "bg-background text-muted-foreground border-border hover:bg-muted/60 hover:text-foreground",
                  disabled && "opacity-50 cursor-not-allowed",
                )}
              >
                {isSelected ? (
                  <Check className="h-3 w-3 shrink-0" />
                ) : role.is_leadership ? (
                  <Crown className="h-3 w-3 shrink-0 opacity-60" />
                ) : role.slug === "pos_implantacao" ? (
                  <Sparkles className="h-3 w-3 shrink-0 opacity-60" />
                ) : null}
                <span>{role.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Sistemas Orion (Cores Oficiais do Calendário) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5" />
            Sistemas Orion (Principais)
          </Label>
          <span className="text-[11px] text-muted-foreground">
            TN Vermelho · PRO Azul · REG Verde
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {orionSystems.map((sys) => {
            const isSelected = selectedSystemIds.includes(sys.id);
            const style = getOperationalSystemStyle(sys);
            return (
              <button
                key={sys.id}
                type="button"
                disabled={disabled}
                onClick={() => toggleSystem(sys.id)}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-all min-h-[44px]",
                  isSelected
                    ? cn(style.solidClass, "shadow-sm ring-2", style.ringClass)
                    : cn("bg-background hover:bg-muted/50 border-border text-foreground"),
                  disabled && "opacity-50 cursor-not-allowed",
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={cn(
                      "h-2.5 w-2.5 rounded-full shrink-0",
                      isSelected ? "bg-white" : style.dotClass,
                    )}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{sys.name}</div>
                    {sys.segment && (
                      <div
                        className={cn(
                          "text-[10px] truncate",
                          isSelected ? "text-white/85" : "text-muted-foreground",
                        )}
                      >
                        {sys.segment}
                      </div>
                    )}
                  </div>
                </div>
                {isSelected && <Check className="h-4 w-4 shrink-0 text-white" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Sistemas Legados (Agrupados por Família) */}
      {legacySystems.length > 0 && (
        <div className="space-y-2.5">
          <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Sistemas Legados (Siplan / Control-M / Global)
          </Label>
          <div className="space-y-2.5 rounded-xl border bg-muted/20 p-3">
            {Object.entries(legacyByFamily).map(([family, items]) => (
              <div key={family} className="space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Linha {family}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {items.map((sys) => {
                    const isSelected = selectedSystemIds.includes(sys.id);
                    return (
                      <button
                        key={sys.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggleSystem(sys.id)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all min-h-[32px]",
                          isSelected
                            ? "bg-slate-800 text-white border-slate-900 dark:bg-slate-200 dark:text-slate-900 dark:border-slate-100 shadow-2xs"
                            : "bg-background text-muted-foreground border-border hover:bg-muted/70 hover:text-foreground",
                          disabled && "opacity-50 cursor-not-allowed",
                        )}
                      >
                        {isSelected && <Check className="h-3 w-3 shrink-0" />}
                        <span>{sys.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. Observações e Conclusão do Mapeamento (opcional) */}
      {showNotesAndStatus && (
        <div className="space-y-3 pt-2 border-t">
          {onChangeMappingNotes && (
            <div className="space-y-1.5">
              <Label htmlFor="mapping-notes" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Observações Internas do Mapeamento
              </Label>
              <Textarea
                id="mapping-notes"
                value={mappingNotes}
                onChange={(e) => onChangeMappingNotes(e.target.value)}
                disabled={disabled}
                rows={2}
                placeholder="Ex.: Atuação híbrida em projetos especiais ou cobertura de férias..."
                className="text-xs resize-none"
              />
            </div>
          )}

          {onChangeMappingCompleted && (
            <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2.5">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold">Mapeamento revisado e concluído</p>
                <p className="text-[11px] text-muted-foreground">
                  Remove o colaborador da fila de &quot;Pendentes de Mapeamento&quot;.
                </p>
              </div>
              <Switch
                checked={mappingCompleted}
                onCheckedChange={onChangeMappingCompleted}
                disabled={disabled}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
