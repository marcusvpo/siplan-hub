import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { useTeams } from "@/hooks/useTeams";
import { useMyOperationalProfile } from "@/hooks/useOperationalMapping";
import { motion, AnimatePresence } from "framer-motion";
import { createPortal } from "react-dom";
import {
  X,
  User,
  Mail,
  Users,
  Shield,
  LayoutDashboard,
  KeyRound,
  Loader2,
  Sparkles,
  Crown,
  Layers,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  getImplantadorSpecialties,
  SYSTEM_BADGE_STYLES,
} from "@/constants/implantadorSpecialties";
import {
  OperationalRoleBadge,
  OperationalSystemBadge,
  OperationalTeamBadge,
} from "@/components/Operational/OperationalBadges";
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

interface UserProfileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

const FALLBACK_TEAM_LABELS: Record<string, string> = {
  conversion: "Conversão",
  implementation: "Implantação BKO",
  implementer: "Implantador",
  commercial: "Comercial",
  sd: "Service Desk",
  management: "Diretoria",
  infra: "Infraestrutura",
  "cx-cs": "CX/CS",
  "produtos-desenvolvimento": "PO/Dev",
  EPP: "EPP",
};

export function UserProfileDrawer({ isOpen, onClose }: UserProfileDrawerProps) {
  const { user, fullName, team, teams, role } = useAuth();
  const { hasPermission, canManageUsers } = usePermissions();
  const { teams: teamsCatalog = [] } = useTeams();
  const { data: opProfile } = useMyOperationalProfile();
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== passwordConfirm) {
      toast({
        variant: "destructive",
        title: "As senhas não coincidem",
        description: "Confirme a nova senha corretamente.",
      });
      return;
    }

    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      toast({
        title: "Senha alterada",
        description: "Sua senha foi atualizada com sucesso.",
      });
      setPassword("");
      setPasswordConfirm("");
      setPasswordDialogOpen(false);
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Não foi possível alterar a senha.";
      toast({
        variant: "destructive",
        title: "Erro ao alterar senha",
        description: errorMessage,
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const userName =
    fullName?.trim() ||
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split("@")[0] ||
    "Usuário";
  const userEmail = user?.email || "—";

  const teamLabelMap = useMemo(() => {
    const map = new Map<string, string>(Object.entries(FALLBACK_TEAM_LABELS));
    for (const item of teamsCatalog) {
      map.set(item.value, item.label);
    }
    return map;
  }, [teamsCatalog]);

  const resolvedTeams = useMemo(() => {
    if (opProfile?.teams && opProfile.teams.length > 0) return opProfile.teams;
    if (teams && teams.length > 0) return teams;
    return team ? [team] : [];
  }, [opProfile?.teams, teams, team]);

  const operationalRoles = opProfile?.roles ?? [];
  const orionSystems = opProfile?.orionSystems ?? [];
  const legacySystems = opProfile?.legacySystems ?? [];
  const hasMappedSystems = orionSystems.length > 0 || legacySystems.length > 0;
  const fallbackImplantadorSpecs =
    !hasMappedSystems && !opProfile?.mappingCompleted
      ? getImplantadorSpecialties(userName)
      : [];

  const initials = userName
    .split(" ")
    .filter(Boolean)
    .map((n: string) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const isAdminRoute = location.pathname.startsWith("/admin");
  const canOpenAdmin =
    role === "admin" || hasPermission("admin_panel", "view") || canManageUsers;

  const formattedRbacRole =
    role === "admin"
      ? "Administrador"
      : role === "user"
        ? "Usuário Padrão"
        : role || "Não definido";

  const handleToggleAdmin = () => {
    onClose();
    if (isAdminRoute) {
      navigate("/");
    } else {
      navigate("/admin");
    }
  };

  const drawerContent = (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[100]"
            onClick={onClose}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            transition={{
              type: "spring",
              stiffness: 400,
              damping: 30,
            }}
            className="fixed bottom-[max(5rem,calc(env(safe-area-inset-bottom)+4rem))] left-3 right-3 z-[100] w-auto max-w-sm max-h-[82dvh] flex flex-col overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl sm:left-4 sm:right-auto sm:w-[340px]"
          >
            {/* Header */}
            <div className="relative shrink-0 border-b border-border bg-gradient-to-r from-primary/10 via-rose-500/10 to-orange-500/10 px-5 py-4">
              <button
                onClick={onClose}
                className="absolute right-3 top-3 rounded-full p-1.5 transition-colors hover:bg-muted"
                aria-label="Fechar perfil"
              >
                <X className="h-4 w-4 text-muted-foreground" />
              </button>
              <div className="flex items-center gap-3.5 pr-6">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-rose-500 flex items-center justify-center text-white text-lg font-bold shadow-lg shrink-0">
                  {initials || "?"}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="truncate text-base font-bold text-foreground">
                    {userName}
                  </h3>
                  <p className="truncate text-xs text-muted-foreground">
                    {formattedRbacRole}
                  </p>
                </div>
              </div>
            </div>

            {/* Scrollable Content */}
            <div className="p-4 space-y-3.5 overflow-y-auto">
              {/* E-mail */}
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    E-mail
                  </span>
                  <span className="block truncate text-xs font-mono text-foreground">
                    {userEmail}
                  </span>
                </div>
              </div>

              {/* Equipes (Multi-equipes) */}
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {resolvedTeams.length > 1 ? "Equipes de Atuação" : "Equipe"}
                  </span>
                  {resolvedTeams.length > 0 ? (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {resolvedTeams.map((t, idx) => (
                        <OperationalTeamBadge
                          key={t}
                          label={teamLabelMap.get(t) || t}
                          isPrimary={idx === 0}
                          size="xs"
                        />
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground">Não definida</span>
                  )}
                </div>
              </div>

              {/* Papéis Operacionais & Liderança */}
              {operationalRoles.length > 0 && (
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center shrink-0">
                    <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Papéis & Atuação
                    </span>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {operationalRoles.map((opRole) => (
                        <OperationalRoleBadge key={opRole.id} role={opRole} size="xs" />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Sistemas Orion & Legados */}
              {hasMappedSystems && (
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-rose-100 dark:bg-rose-900/30 flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Sistemas Atendidos
                    </span>
                    {orionSystems.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {orionSystems.map((sys) => (
                          <OperationalSystemBadge key={sys.id} system={sys} size="xs" />
                        ))}
                      </div>
                    )}
                    {legacySystems.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {legacySystems.map((sys) => (
                          <OperationalSystemBadge key={sys.id} system={sys} size="xs" />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Fallback de Especialidade para Implantadores ainda pendentes de mapeamento */}
              {fallbackImplantadorSpecs.length > 0 && (
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-rose-100 dark:bg-rose-900/30 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Especialidade
                    </span>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {fallbackImplantadorSpecs.map((spec) => {
                        const style = SYSTEM_BADGE_STYLES[spec] || {
                          badgeClass: "bg-primary/10 text-primary border-primary/20",
                          dotColor: "bg-primary",
                        };
                        return (
                          <span
                            key={spec}
                            className={cn(
                              "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold border shadow-2xs",
                              style.badgeClass,
                            )}
                          >
                            <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", style.dotColor)} />
                            {spec}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Perfil de Acesso */}
              {role && (
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center shrink-0">
                    <User className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Perfil de Acesso (RBAC)
                    </span>
                    <span className="text-xs font-medium text-foreground">
                      {formattedRbacRole}
                    </span>
                  </div>
                </div>
              )}

              {/* Ações */}
              <div className="pt-1 space-y-2">
                {canOpenAdmin && (
                  <button
                    onClick={handleToggleAdmin}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-transparent bg-foreground px-4 py-2.5 text-xs font-semibold text-background shadow-sm transition-colors hover:bg-foreground/90"
                  >
                    {isAdminRoute ? (
                      <>
                        <LayoutDashboard className="w-4 h-4" />
                        Acessar Sistema
                      </>
                    ) : (
                      <>
                        <Shield className="w-4 h-4" />
                        Painel de Administração
                      </>
                    )}
                  </button>
                )}

                <button
                  onClick={() => setPasswordDialogOpen(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-muted px-4 py-2.5 text-xs font-medium text-foreground shadow-sm transition-colors hover:bg-accent"
                >
                  <KeyRound className="w-4 h-4" />
                  Alterar minha senha
                </button>
              </div>
            </div>

            {/* Footer */}
            <div className="shrink-0 border-t border-border bg-muted/40 px-5 py-2.5">
              <p className="text-center text-[10px] text-muted-foreground">
                Você está autenticado no Siplan HUB
              </p>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );

  return (
    <>
      {typeof document !== "undefined"
        ? createPortal(drawerContent, document.body)
        : drawerContent}

      <Dialog open={passwordDialogOpen} onOpenChange={setPasswordDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Alterar minha senha</DialogTitle>
            <DialogDescription>
              Escolha uma nova senha para sua conta.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">Nova senha</Label>
              <Input
                id="new-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                disabled={savingPassword}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-password-confirm">Confirmar nova senha</Label>
              <Input
                id="new-password-confirm"
                type="password"
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                required
                minLength={6}
                disabled={savingPassword}
                autoComplete="new-password"
              />
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPasswordDialogOpen(false)}
                disabled={savingPassword}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={savingPassword}>
                {savingPassword ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  "Salvar senha"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
