import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  Plus,
  UserCog,
  Edit,
  Search,
  ChevronLeft,
  ChevronRight,
  FilterX,
  KeyRound,
  UserX,
  UserCheck,
  Network,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useTeams } from "@/hooks/useTeams";
import { useAuditLogs } from "@/hooks/useAuditLogs";
import { usePermissions } from "@/hooks/usePermissions";
import { useIsMobile } from "@/hooks/use-mobile";
import { useQueryClient } from "@tanstack/react-query";
import {
  OPERATIONAL_QUERY_KEYS,
  persistCollaboratorMapping,
  useOperationalCatalogs,
  useOperationalCollaborators,
  useToggleCollaboratorActive,
  type OperationalCollaborator,
} from "@/hooks/useOperationalMapping";
import {
  OperationalRoleBadge,
  OperationalSystemBadge,
  OperationalTeamBadge,
} from "@/components/Operational/OperationalBadges";
import { CollaboratorOperationalFields } from "@/components/Admin/CollaboratorOperationalFields";
import { cn } from "@/lib/utils";

const ITEMS_PER_PAGE = 8;

export default function UserManagement() {
  const itemsPerPage = useIsMobile() ? 4 : ITEMS_PER_PAGE;
  const queryClient = useQueryClient();
  const [roles, setRoles] = useState<{ id: string; name: string }[]>([]);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const { toast } = useToast();
  const { teams = [] } = useTeams();
  const { logAction } = useAuditLogs();
  const { hasPermission } = usePermissions();

  const { data: users = [], isLoading: loading, refetch: refetchUsers } =
    useOperationalCollaborators();
  const { data: catalogs } = useOperationalCatalogs();
  const toggleActive = useToggleCollaboratorActive();

  // Permissões do recurso "users"
  const canCreateUsers = hasPermission("users", "create");
  const canEditUsers = hasPermission("users", "edit");
  const canResetPassword = hasPermission("users", "execute");
  const canViewMapping = hasPermission("operational_mapping", "view");

  // Search, Filters and Pagination
  const [searchTerm, setSearchTerm] = useState("");
  const [teamFilter, setTeamFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"active" | "inactive" | "all">("active");
  const [currentPage, setCurrentPage] = useState(1);

  // Create Form State (incluindo multi-equipes, papéis e sistemas desde o cadastro)
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserName, setNewUserName] = useState("");
  const [newUserRole, setNewUserRole] = useState<string>("user");
  const [newUserTeams, setNewUserTeams] = useState<string[]>([]);
  const [newUserOpRoleIds, setNewUserOpRoleIds] = useState<string[]>([]);
  const [newUserOpSystemIds, setNewUserOpSystemIds] = useState<string[]>([]);

  // Edit Form State
  const [editingUser, setEditingUser] = useState<OperationalCollaborator | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState<string>("user");
  const [editTeams, setEditTeams] = useState<string[]>([]);
  const [editOpRoleIds, setEditOpRoleIds] = useState<string[]>([]);
  const [editOpSystemIds, setEditOpSystemIds] = useState<string[]>([]);
  const [editMappingNotes, setEditMappingNotes] = useState("");
  const [editMappingCompleted, setEditMappingCompleted] = useState(false);

  // Status Toggle State
  const [statusTarget, setStatusTarget] = useState<OperationalCollaborator | null>(null);

  // Reset Password State
  const [resetUser, setResetUser] = useState<OperationalCollaborator | null>(null);
  const [isResetOpen, setIsResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetPassword, setResetPassword] = useState("");
  const [resetPasswordConfirm, setResetPasswordConfirm] = useState("");

  useEffect(() => {
    let active = true;
    supabase
      .from("app_roles")
      .select("id, name")
      .order("name")
      .then(({ data, error }) => {
        if (active && !error && data) {
          setRoles(data as { id: string; name: string }[]);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredUsers = useMemo(() => {
    const searchLower = searchTerm.toLowerCase().trim();
    return users.filter((user) => {
      if (statusFilter === "active" && !user.is_active) return false;
      if (statusFilter === "inactive" && user.is_active) return false;

      const matchesSearch =
        !searchLower ||
        user.full_name?.toLowerCase().includes(searchLower) ||
        user.email?.toLowerCase().includes(searchLower) ||
        user.operationalSystems.some((s) => s.name.toLowerCase().includes(searchLower)) ||
        user.operationalRoles.some((r) => r.name.toLowerCase().includes(searchLower));

      const matchesTeam =
        teamFilter === "all" || user.teams.includes(teamFilter) || user.team === teamFilter;
      const matchesRole = roleFilter === "all" || user.role === roleFilter;

      return matchesSearch && matchesTeam && matchesRole;
    });
  }, [users, searchTerm, teamFilter, roleFilter, statusFilter]);

  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage);
  const paginatedUsers = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredUsers.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredUsers, currentPage, itemsPerPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, teamFilter, roleFilter, statusFilter]);

  const invalidateUserCaches = () => {
    queryClient.invalidateQueries({ queryKey: OPERATIONAL_QUERY_KEYS.collaborators });
    queryClient.invalidateQueries({ queryKey: ["myOperationalProfile"] });
    queryClient.invalidateQueries({ queryKey: ["systemOperationalRecipients"] });
    queryClient.invalidateQueries({ queryKey: ["hubCollaborators"] });
    queryClient.invalidateQueries({ queryKey: ["teamMembers"] });
    void refetchUsers();
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateUsers) return;
    setCreating(true);

    try {
      const primaryTeam = newUserTeams[0] || null;
      const { data, error } = await supabase.functions.invoke("create-user", {
        body: {
          email: newUserEmail,
          password: newUserPassword,
          full_name: newUserName,
          team: primaryTeam,
          teams: newUserTeams,
          role: newUserRole,
          operational_role_ids: newUserOpRoleIds,
          operational_system_ids: newUserOpSystemIds,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      // Garante persistência dos vínculos operacionais mesmo antes de eventual redeploy da Edge Function
      let createdUserId: string | undefined = data?.user?.id;
      if (!createdUserId) {
        const { data: foundProfile } = await supabase
          .from("profiles")
          .select("id")
          .ilike("email", newUserEmail.trim())
          .maybeSingle();
        createdUserId = (foundProfile as { id?: string } | null)?.id;
      }

      if (
        createdUserId &&
        (newUserTeams.length > 0 || newUserOpRoleIds.length > 0 || newUserOpSystemIds.length > 0)
      ) {
        await persistCollaboratorMapping({
          userId: createdUserId,
          fullName: newUserName,
          rbacRole: newUserRole,
          teams: newUserTeams,
          roleIds: newUserOpRoleIds,
          systemIds: newUserOpSystemIds,
          mappingCompleted: newUserOpRoleIds.length > 0 || newUserOpSystemIds.length > 0,
        });
      }

      logAction.mutate({
        action: "USER_CREATED",
        details: {
          email: newUserEmail,
          role: newUserRole,
          teams: newUserTeams,
          operationalRolesCount: newUserOpRoleIds.length,
          operationalSystemsCount: newUserOpSystemIds.length,
        },
      });

      toast({
        title: "Usuário criado com sucesso",
        description: `O usuário ${newUserName} foi criado e sincronizado com seu perfil operacional.`,
      });

      setIsCreateOpen(false);
      setNewUserEmail("");
      setNewUserPassword("");
      setNewUserName("");
      setNewUserRole("user");
      setNewUserTeams([]);
      setNewUserOpRoleIds([]);
      setNewUserOpSystemIds([]);
      invalidateUserCaches();
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "Erro desconhecido";
      toast({
        variant: "destructive",
        title: "Erro ao criar usuário",
        description: errorMessage,
      });
    } finally {
      setCreating(false);
    }
  };

  const openEditDialog = (user: OperationalCollaborator) => {
    setEditingUser(user);
    setEditName(user.full_name || "");
    setEditRole(user.role || "user");
    setEditTeams(user.teams);
    setEditOpRoleIds(user.operationalRoles.map((r) => r.id));
    setEditOpSystemIds(user.operationalSystems.map((s) => s.id));
    setEditMappingNotes(user.mapping_notes || "");
    setEditMappingCompleted(user.mapping_completed);
    setIsEditOpen(true);
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || !canEditUsers) return;

    setUpdating(true);
    try {
      await persistCollaboratorMapping({
        userId: editingUser.id,
        fullName: editName,
        rbacRole: editRole,
        teams: editTeams,
        roleIds: editOpRoleIds,
        systemIds: editOpSystemIds,
        mappingCompleted:
          editMappingCompleted || editOpRoleIds.length > 0 || editOpSystemIds.length > 0,
        mappingNotes: editMappingNotes,
      });

      logAction.mutate({
        action: "USER_UPDATED",
        details: {
          userId: editingUser.id,
          updates: {
            full_name: editName,
            role: editRole,
            teams: editTeams,
            operationalRolesCount: editOpRoleIds.length,
            operationalSystemsCount: editOpSystemIds.length,
          },
        },
      });
      toast({
        title: "Usuário atualizado",
        description: "Conta e mapeamento operacional atualizados com sucesso.",
      });

      setIsEditOpen(false);
      setEditingUser(null);
      invalidateUserCaches();
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "Erro desconhecido";
      toast({
        variant: "destructive",
        title: "Erro ao atualizar usuário",
        description: errorMessage,
      });
    } finally {
      setUpdating(false);
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!statusTarget || !canEditUsers) return;
    const nextActive = !statusTarget.is_active;
    try {
      await toggleActive.mutateAsync({
        userId: statusTarget.id,
        isActive: nextActive,
        restoreRole: nextActive ? "user" : undefined,
      });

      logAction.mutate({
        action: nextActive ? "USER_REACTIVATED" : "USER_DEACTIVATED",
        details: { userId: statusTarget.id, email: statusTarget.email },
      });

      toast({
        title: nextActive ? "Usuário reativado" : "Usuário desativado",
        description: nextActive
          ? `${statusTarget.full_name} foi reativado com sucesso.`
          : `${statusTarget.full_name} foi movido para "Sem acesso" e bloqueado no Auth.`,
      });
      setStatusTarget(null);
    } catch (error: unknown) {
      toast({
        variant: "destructive",
        title: "Erro ao alterar status",
        description: error instanceof Error ? error.message : "Erro desconhecido",
      });
    }
  };

  const openResetDialog = (user: OperationalCollaborator) => {
    setResetUser(user);
    setResetPassword("");
    setResetPasswordConfirm("");
    setIsResetOpen(true);
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUser || !canResetPassword) return;

    if (resetPassword !== resetPasswordConfirm) {
      toast({
        variant: "destructive",
        title: "As senhas não coincidem",
        description: "Confirme a nova senha corretamente.",
      });
      return;
    }

    setResetting(true);
    try {
      const { data, error } = await supabase.functions.invoke("admin-reset-password", {
        body: { userId: resetUser.id, password: resetPassword },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      logAction.mutate({
        action: "USER_PASSWORD_RESET",
        details: { userId: resetUser.id, email: resetUser.email },
      });
      toast({
        title: "Senha redefinida",
        description: `A senha de ${resetUser.full_name || resetUser.email} foi alterada com sucesso.`,
      });

      setIsResetOpen(false);
      setResetUser(null);
      setResetPassword("");
      setResetPasswordConfirm("");
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "Erro desconhecido";
      toast({
        variant: "destructive",
        title: "Erro ao redefinir senha",
        description: errorMessage,
      });
    } finally {
      setResetting(false);
    }
  };

  const getTeamLabel = (value: string | null) => {
    if (!value) return "-";
    const team = teams.find((t) => t.value === value);
    return team ? team.label : value;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Gerenciamento de Usuários</h2>
          <p className="text-muted-foreground text-sm">
            Crie e gerencie contas de acesso, equipes, papéis operacionais e sistemas vinculados.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canViewMapping && (
            <Link to="/admin/mapeamento">
              <Button variant="outline" size="sm" className="gap-1.5">
                <Network className="h-4 w-4" />
                Matriz Operacional
              </Button>
            </Link>
          )}
          {canCreateUsers && (
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="mr-2 h-4 w-4" />
                  Novo Usuário
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Criar Novo Usuário</DialogTitle>
                  <DialogDescription>
                    Cadastre a conta e já vincule equipes, papéis operacionais e sistemas Orion/Legados.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreateUser} className="space-y-4 py-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="name">Nome Completo</Label>
                      <Input
                        id="name"
                        value={newUserName}
                        onChange={(e) => setNewUserName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">Email</Label>
                      <Input
                        id="email"
                        type="email"
                        value={newUserEmail}
                        onChange={(e) => setNewUserEmail(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="password">Senha Inicial</Label>
                      <Input
                        id="password"
                        type="password"
                        value={newUserPassword}
                        onChange={(e) => setNewUserPassword(e.target.value)}
                        required
                        minLength={6}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="role">Perfil de Acesso (RBAC)</Label>
                      <Select value={newUserRole} onValueChange={setNewUserRole}>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione..." />
                        </SelectTrigger>
                        <SelectContent>
                          {roles.map((r) => (
                            <SelectItem key={r.id} value={r.name}>
                              {r.name === "admin"
                                ? "Administrador"
                                : r.name === "user"
                                  ? "Usuário Padrão"
                                  : r.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="pt-2 border-t">
                    <CollaboratorOperationalFields
                      teamsCatalog={teams}
                      rolesCatalog={catalogs?.roles ?? []}
                      systemsCatalog={catalogs?.systems ?? []}
                      selectedTeams={newUserTeams}
                      onChangeTeams={setNewUserTeams}
                      selectedRoleIds={newUserOpRoleIds}
                      onChangeRoleIds={setNewUserOpRoleIds}
                      selectedSystemIds={newUserOpSystemIds}
                      onChangeSystemIds={setNewUserOpSystemIds}
                      compact
                    />
                  </div>

                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                      Cancelar
                    </Button>
                    <Button type="submit" disabled={creating}>
                      {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Criar Usuário
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {/* Filtros */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Pesquisar nome, email, sistema..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 h-9"
          />
        </div>

        <Select value={teamFilter} onValueChange={setTeamFilter}>
          <SelectTrigger className="h-9">
            <SelectValue placeholder="Equipe" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as Equipes</SelectItem>
            {teams.map((team) => (
              <SelectItem key={team.id} value={team.value}>
                {team.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={roleFilter} onValueChange={setRoleFilter}>
          <SelectTrigger className="h-9">
            <SelectValue placeholder="Perfil RBAC" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os Perfis</SelectItem>
            {roles.map((r) => (
              <SelectItem key={r.id} value={r.name}>
                {r.name === "admin"
                  ? "Administrador"
                  : r.name === "user"
                    ? "Usuário Padrão"
                    : r.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={statusFilter}
          onValueChange={(v: "active" | "inactive" | "all") => setStatusFilter(v)}
        >
          <SelectTrigger className="h-9">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Somente Ativos</SelectItem>
            <SelectItem value="inactive">Somente Desligados / Inativos</SelectItem>
            <SelectItem value="all">Todos (Ativos + Inativos)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Edit Dialog Content */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Editar Usuário e Mapeamento Operacional</DialogTitle>
            <DialogDescription>
              Atualize dados de acesso, equipes, papéis operacionais e sistemas vinculados.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateUser} className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Nome Completo</Label>
                <Input
                  id="edit-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input value={editingUser?.email || ""} disabled className="bg-muted" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-role">Perfil de Acesso (RBAC)</Label>
              <Select value={editRole} onValueChange={setEditRole}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((r) => (
                    <SelectItem key={r.id} value={r.name}>
                      {r.name === "admin"
                        ? "Administrador"
                        : r.name === "user"
                          ? "Usuário Padrão"
                          : r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="pt-2 border-t">
              <CollaboratorOperationalFields
                teamsCatalog={teams}
                rolesCatalog={catalogs?.roles ?? []}
                systemsCatalog={catalogs?.systems ?? []}
                selectedTeams={editTeams}
                onChangeTeams={setEditTeams}
                selectedRoleIds={editOpRoleIds}
                onChangeRoleIds={setEditOpRoleIds}
                selectedSystemIds={editOpSystemIds}
                onChangeSystemIds={setEditOpSystemIds}
                mappingNotes={editMappingNotes}
                onChangeMappingNotes={setEditMappingNotes}
                mappingCompleted={editMappingCompleted}
                onChangeMappingCompleted={setEditMappingCompleted}
                showNotesAndStatus
                compact
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsEditOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={updating || !canEditUsers}>
                {updating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Salvar Alterações
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={isResetOpen} onOpenChange={setIsResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Redefinir Senha</DialogTitle>
            <DialogDescription>
              Defina uma nova senha para{" "}
              <strong>{resetUser?.full_name || resetUser?.email}</strong>. O usuário poderá entrar
              imediatamente com a nova senha.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="reset-password">Nova senha</Label>
              <Input
                id="reset-password"
                type="password"
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                required
                minLength={6}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reset-password-confirm">Confirmar nova senha</Label>
              <Input
                id="reset-password-confirm"
                type="password"
                value={resetPasswordConfirm}
                onChange={(e) => setResetPasswordConfirm(e.target.value)}
                required
                minLength={6}
                autoComplete="new-password"
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={resetting || !canResetPassword}>
                {resetting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Redefinir Senha
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Status Confirmation Dialog */}
      <AlertDialog open={Boolean(statusTarget)} onOpenChange={(open) => !open && setStatusTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {statusTarget?.is_active
                ? `Desativar ${statusTarget.full_name}?`
                : `Reativar ${statusTarget?.full_name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {statusTarget?.is_active
                ? "Esta ação altera o perfil para 'Sem acesso', bloqueia o login imediatamente no Supabase Auth e oculta o colaborador das automações."
                : "Esta ação libera o login no Supabase Auth e reativa o acesso do colaborador."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmToggleStatus}
              className={
                statusTarget?.is_active
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : ""
              }
            >
              {statusTarget?.is_active ? "Confirmar Desativação" : "Confirmar Reativação"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Table */}
      <div className="space-y-3">
        <div className="border rounded-md bg-card">
          <div className="mobile-card-table w-full overflow-x-auto scrollbar-thin">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Colaborador</TableHead>
                  <TableHead>Equipes</TableHead>
                  <TableHead>Papéis & Sistemas</TableHead>
                  <TableHead>Perfil RBAC</TableHead>
                  <TableHead>Criado em</TableHead>
                  <TableHead className="text-right px-6">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-24 text-center">
                      <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                ) : paginatedUsers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                      <div className="flex flex-col items-center gap-2">
                        <FilterX className="h-8 w-8 opacity-20" />
                        <p>Nenhum usuário encontrado com os filtros selecionados.</p>
                        <Button
                          variant="link"
                          size="sm"
                          onClick={() => {
                            setSearchTerm("");
                            setTeamFilter("all");
                            setRoleFilter("all");
                            setStatusFilter("active");
                          }}
                        >
                          Limpar todos os filtros
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedUsers.map((user) => (
                    <TableRow
                      key={user.id}
                      className={cn(
                        "hover:bg-muted/50 transition-colors",
                        !user.is_active && "opacity-65 bg-destructive/5",
                      )}
                    >
                      <TableCell data-label="Colaborador" className="font-medium">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-md bg-primary/5 flex items-center justify-center border border-primary/10 shrink-0">
                            <UserCog className="h-4 w-4 text-primary" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="truncate">{user.full_name || "Sem nome"}</span>
                              {!user.is_active && (
                                <Badge variant="destructive" className="text-[10px] h-4 px-1.5">
                                  Desligado
                                </Badge>
                              )}
                            </div>
                            <div className="text-muted-foreground font-mono text-[11px] truncate">
                              {user.email}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell data-label="Equipes">
                        <div className="flex flex-wrap gap-1 max-w-[180px]">
                          {user.teams.length > 0 ? (
                            user.teams.map((t, idx) => (
                              <OperationalTeamBadge
                                key={t}
                                label={getTeamLabel(t)}
                                isPrimary={idx === 0}
                                size="xs"
                              />
                            ))
                          ) : (
                            <span className="text-muted-foreground text-xs">-</span>
                          )}
                        </div>
                      </TableCell>

                      <TableCell data-label="Papéis & Sistemas">
                        <div className="flex flex-wrap gap-1 max-w-[260px]">
                          {user.operationalRoles.map((r) => (
                            <OperationalRoleBadge key={r.id} role={r} size="xs" />
                          ))}
                          {user.operationalSystems.map((s) => (
                            <OperationalSystemBadge
                              key={s.id}
                              system={s}
                              size="xs"
                              showLegacyPrefix={false}
                            />
                          ))}
                          {user.operationalRoles.length === 0 &&
                            user.operationalSystems.length === 0 && (
                              <span className="text-muted-foreground text-xs">Pendente</span>
                            )}
                        </div>
                      </TableCell>

                      <TableCell data-label="Perfil RBAC">
                        <Badge
                          variant={user.role === "admin" ? "default" : "secondary"}
                          className="font-medium"
                        >
                          {user.role === "admin"
                            ? "Administrador"
                            : user.role === "user"
                              ? "Usuário Padrão"
                              : user.role}
                        </Badge>
                      </TableCell>

                      <TableCell data-label="Criado em" className="text-muted-foreground text-xs">
                        {user.created_at &&
                          format(new Date(user.created_at), "dd/MM/yyyy", {
                            locale: ptBR,
                          })}
                      </TableCell>

                      <TableCell data-label="Ações" className="text-right px-6">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            title="Editar usuário e mapeamento"
                            disabled={!canEditUsers}
                            onClick={() => openEditDialog(user)}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          {canResetPassword && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              title="Redefinir senha"
                              onClick={() => openResetDialog(user)}
                            >
                              <KeyRound className="h-4 w-4" />
                            </Button>
                          )}
                          {canEditUsers && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className={cn(
                                "h-8 w-8",
                                user.is_active
                                  ? "text-destructive hover:text-destructive hover:bg-destructive/10"
                                  : "text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/10",
                              )}
                              title={user.is_active ? "Desativar conta" : "Reativar conta"}
                              onClick={() => setStatusTarget(user)}
                            >
                              {user.is_active ? (
                                <UserX className="h-4 w-4" />
                              ) : (
                                <UserCheck className="h-4 w-4" />
                              )}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        {/* Pagination Controls */}
        {!loading && filteredUsers.length > itemsPerPage && (
          <div className="flex flex-col items-center justify-between gap-2 rounded-md border bg-card px-2 py-2 sm:flex-row">
            <p className="text-xs text-muted-foreground">
              Mostrando <strong>{paginatedUsers.length}</strong> de{" "}
              <strong>{filteredUsers.length}</strong> usuários
            </p>
            <div className="flex items-center gap-4">
              <p className="text-xs text-muted-foreground">
                Página <strong>{currentPage}</strong> de <strong>{totalPages}</strong>
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
