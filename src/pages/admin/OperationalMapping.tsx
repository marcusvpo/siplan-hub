import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Edit3,
  FilterX,
  Headset,
  Layers,
  Loader2,
  Mail,
  Network,
  Plus,
  Search,
  Settings2,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useVacations, getCollaboratorVacationStatus } from "@/hooks/useVacations";
import { CoverageRiskRadarTab } from "@/components/Admin/CoverageRiskRadarTab";
import { usePermissions } from "@/hooks/usePermissions";
import { useTeams } from "@/hooks/useTeams";
import { useAuditLogs } from "@/hooks/useAuditLogs";
import {
  useBulkUpdateMapping,
  useManageOperationalRole,
  useManageOperationalSystem,
  useOperationalCatalogs,
  useOperationalCollaborators,
  useSaveCollaboratorMapping,
  useSystemRecipientsPreview,
  useToggleCollaboratorActive,
  type OperationalCollaborator,
} from "@/hooks/useOperationalMapping";
import {
  EmptyMappingBadge,
  OperationalRoleBadge,
  OperationalSystemBadge,
  OperationalTeamBadge,
  getOperationalSystemStyle,
} from "@/components/Operational/OperationalBadges";
import { CollaboratorOperationalFields } from "@/components/Admin/CollaboratorOperationalFields";
import { cn } from "@/lib/utils";
import type { OperationalRoleRow, OperationalSystemRow } from "@/integrations/supabase/types";

type MappingFilter = "all" | "mapped" | "pending";
type ActiveFilter = "active" | "inactive" | "all";

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getInitials(name: string): string {
  return (name || "U")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export default function OperationalMapping() {
  const { toast } = useToast();
  const { hasPermission } = usePermissions();
  const { teams: teamsCatalog = [] } = useTeams();
  const { logAction } = useAuditLogs();

  const canManage = hasPermission("operational_mapping", "manage") || hasPermission("users", "edit");

  const { data: catalogs, isLoading: loadingCatalogs } = useOperationalCatalogs();
  const { data: collaborators = [], isLoading: loadingCollaborators } = useOperationalCollaborators();
  const { vacations } = useVacations();

  const saveMapping = useSaveCollaboratorMapping();
  const bulkUpdate = useBulkUpdateMapping();
  const toggleActive = useToggleCollaboratorActive();
  const { createSystem, updateSystem } = useManageOperationalSystem();
  const { createRole, updateRole } = useManageOperationalRole();

  // Filtros da Matriz
  const [searchTerm, setSearchTerm] = useState("");
  const [teamFilter, setTeamFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [systemFilter, setSystemFilter] = useState("all");
  const [mappingFilter, setMappingFilter] = useState<MappingFilter>("all");
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>("active");

  // Seleção em lote
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [bulkTeam, setBulkTeam] = useState<string>("none");
  const [bulkRoleIds, setBulkRoleIds] = useState<string[]>([]);
  const [bulkSystemIds, setBulkSystemIds] = useState<string[]>([]);
  const [bulkMarkCompleted, setBulkMarkCompleted] = useState(true);

  // Sheet lateral de edição rápida de 1 colaborador
  const [editingCollab, setEditingCollab] = useState<OperationalCollaborator | null>(null);
  const [editTeams, setEditTeams] = useState<string[]>([]);
  const [editRoleIds, setEditRoleIds] = useState<string[]>([]);
  const [editSystemIds, setEditSystemIds] = useState<string[]>([]);
  const [editNotes, setEditNotes] = useState("");
  const [editCompleted, setEditCompleted] = useState(true);

  // Confirmação de Desativar / Reativar
  const [statusTarget, setStatusTarget] = useState<OperationalCollaborator | null>(null);

  // Simulador de vínculos por sistema
  const [simulatorSystem, setSimulatorSystem] = useState<string>("Orion TN");
  const { data: simulatedRecipients = [], isLoading: loadingSimulator } =
    useSystemRecipientsPreview(simulatorSystem);

  // Modais de Catálogo (Novo/Editar Sistema e Novo/Editar Papel)
  const [systemModalOpen, setSystemModalOpen] = useState(false);
  const [editingSystem, setEditingSystem] = useState<OperationalSystemRow | null>(null);
  const [sysName, setSysName] = useState("");
  const [sysCategory, setSysCategory] = useState<"orion" | "legacy">("legacy");
  const [sysFamily, setSysFamily] = useState("Siplan");
  const [sysSegment, setSysSegment] = useState("");
  const [sysColorKey, setSysColorKey] = useState("legacy_siplan");

  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<OperationalRoleRow | null>(null);
  const [roleName, setRoleName] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [roleColor, setRoleColor] = useState("sky");
  const [roleIsLeadership, setRoleIsLeadership] = useState(false);
  const [roleReceivesDtc, setRoleReceivesDtc] = useState(false);
  const [roleDtcBucket, setRoleDtcBucket] = useState<string>("none");

  const teamLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of teamsCatalog) map.set(t.value, t.label);
    return map;
  }, [teamsCatalog]);

  const getTeamLabel = (value: string) => teamLabelMap.get(value) || value;

  // KPIs
  const metrics = useMemo(() => {
    const active = collaborators.filter((c) => c.is_active);
    const inactive = collaborators.filter((c) => !c.is_active);
    const mapped = active.filter((c) => c.mapping_completed);
    const pending = active.filter((c) => !c.mapping_completed);
    const orionTn = active.filter((c) => c.operationalSystems.some((s) => s.slug === "orion-tn"));
    const orionPro = active.filter((c) => c.operationalSystems.some((s) => s.slug === "orion-pro"));
    const orionReg = active.filter((c) => c.operationalSystems.some((s) => s.slug === "orion-reg"));
    const pos = active.filter((c) => c.operationalRoles.some((r) => r.slug === "pos_implantacao"));
    const leaders = active.filter((c) => c.operationalRoles.some((r) => r.is_leadership));

    return {
      activeCount: active.length,
      inactiveCount: inactive.length,
      mappedCount: mapped.length,
      pendingCount: pending.length,
      orionTnCount: orionTn.length,
      orionProCount: orionPro.length,
      orionRegCount: orionReg.length,
      posCount: pos.length,
      leadersCount: leaders.length,
    };
  }, [collaborators]);

  // Lista filtrada
  const filteredCollaborators = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return collaborators.filter((c) => {
      if (activeFilter === "active" && !c.is_active) return false;
      if (activeFilter === "inactive" && c.is_active) return false;
      if (mappingFilter === "mapped" && !c.mapping_completed) return false;
      if (mappingFilter === "pending" && c.mapping_completed) return false;
      if (teamFilter !== "all" && !c.teams.includes(teamFilter)) return false;
      if (roleFilter !== "all" && !c.operationalRoles.some((r) => r.slug === roleFilter)) {
        return false;
      }
      if (systemFilter === "legacy_only") {
        if (!c.operationalSystems.some((s) => s.category === "legacy")) return false;
      } else if (systemFilter !== "all") {
        if (!c.operationalSystems.some((s) => s.slug === systemFilter)) return false;
      }

      if (q) {
        const haystack = [
          c.full_name,
          c.email,
          c.role,
          ...c.teams.map(getTeamLabel),
          ...c.operationalRoles.map((r) => r.name),
          ...c.operationalSystems.map((s) => s.name),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    collaborators,
    activeFilter,
    mappingFilter,
    teamFilter,
    roleFilter,
    systemFilter,
    searchTerm,
    teamLabelMap,
  ]);

  const hasActiveFilters =
    searchTerm.trim() !== "" ||
    teamFilter !== "all" ||
    roleFilter !== "all" ||
    systemFilter !== "all" ||
    mappingFilter !== "all" ||
    activeFilter !== "active";

  const clearFilters = () => {
    setSearchTerm("");
    setTeamFilter("all");
    setRoleFilter("all");
    setSystemFilter("all");
    setMappingFilter("all");
    setActiveFilter("active");
  };

  const openEditor = (collab: OperationalCollaborator) => {
    setEditingCollab(collab);
    setEditTeams(collab.teams);
    setEditRoleIds(collab.operationalRoles.map((r) => r.id));
    setEditSystemIds(collab.operationalSystems.map((s) => s.id));
    setEditNotes(collab.mapping_notes || "");
    setEditCompleted(collab.mapping_completed || true);
  };

  const handleSaveSingle = async () => {
    if (!editingCollab || !canManage) return;
    try {
      await saveMapping.mutateAsync({
        userId: editingCollab.id,
        teams: editTeams,
        roleIds: editRoleIds,
        systemIds: editSystemIds,
        mappingCompleted: editCompleted,
        mappingNotes: editNotes,
      });

      logAction.mutate({
        action: "OPERATIONAL_MAPPING_UPDATED",
        details: {
          userId: editingCollab.id,
          userName: editingCollab.full_name,
          teams: editTeams,
          roleCount: editRoleIds.length,
          systemCount: editSystemIds.length,
        },
      });

      toast({
        title: "Mapeamento sincronizado",
        description: `Perfil operacional de ${editingCollab.full_name} atualizado com sucesso.`,
      });
      setEditingCollab(null);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Erro ao salvar mapeamento",
        description: error instanceof Error ? error.message : "Erro desconhecido",
      });
    }
  };

  const handleApplyBulk = async () => {
    if (!canManage || selectedUserIds.length === 0) return;
    try {
      await bulkUpdate.mutateAsync({
        userIds: selectedUserIds,
        addTeam: bulkTeam !== "none" ? bulkTeam : undefined,
        addRoleIds: bulkRoleIds,
        addSystemIds: bulkSystemIds,
        markCompleted: bulkMarkCompleted,
      });

      toast({
        title: "Atualização em lote concluída",
        description: `${selectedUserIds.length} colaborador(es) atualizado(s) com sucesso.`,
      });
      setBulkDialogOpen(false);
      setSelectedUserIds([]);
      setBulkTeam("none");
      setBulkRoleIds([]);
      setBulkSystemIds([]);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Erro na atualização em lote",
        description: error instanceof Error ? error.message : "Erro desconhecido",
      });
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!statusTarget || !canManage) return;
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
        title: nextActive ? "Colaborador reativado" : "Colaborador desativado",
        description: nextActive
          ? `${statusTarget.full_name} foi reativado e liberado no Auth.`
          : `${statusTarget.full_name} foi movido para "Sem acesso" e bloqueado no Auth.`,
      });

      if (editingCollab?.id === statusTarget.id) {
        setEditingCollab(null);
      }
      setStatusTarget(null);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Erro ao alterar status da conta",
        description: error instanceof Error ? error.message : "Erro desconhecido",
      });
    }
  };

  // Catálogo: Criar/Editar Sistema
  const openSystemDialog = (sys?: OperationalSystemRow) => {
    if (sys) {
      setEditingSystem(sys);
      setSysName(sys.name);
      setSysCategory(sys.category);
      setSysFamily(sys.family);
      setSysSegment(sys.segment || "");
      setSysColorKey(sys.color_key);
    } else {
      setEditingSystem(null);
      setSysName("");
      setSysCategory("legacy");
      setSysFamily("Siplan");
      setSysSegment("");
      setSysColorKey("legacy_siplan");
    }
    setSystemModalOpen(true);
  };

  const handleSaveSystem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !sysName.trim()) return;
    try {
      if (editingSystem) {
        await updateSystem.mutateAsync({
          id: editingSystem.id,
          name: sysName.trim(),
          category: sysCategory,
          family: sysFamily.trim() || (sysCategory === "orion" ? "Orion" : "Legado"),
          segment: sysSegment.trim() || null,
          color_key: sysColorKey,
        });
        toast({ title: "Sistema atualizado", description: `${sysName.trim()} atualizado no catálogo.` });
      } else {
        await createSystem.mutateAsync({
          slug: slugify(sysName),
          name: sysName.trim(),
          category: sysCategory,
          family: sysFamily.trim() || (sysCategory === "orion" ? "Orion" : "Legado"),
          segment: sysSegment.trim() || null,
          color_key: sysColorKey,
          display_order: sysCategory === "orion" ? 40 : 400,
        });
        toast({ title: "Sistema adicionado", description: `${sysName.trim()} disponível para vínculo.` });
      }
      setSystemModalOpen(false);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Erro ao salvar sistema",
        description: error instanceof Error ? error.message : "Erro desconhecido",
      });
    }
  };

  // Catálogo: Criar/Editar Papel
  const openRoleDialog = (role?: OperationalRoleRow) => {
    if (role) {
      setEditingRole(role);
      setRoleName(role.name);
      setRoleDescription(role.description || "");
      setRoleColor(role.badge_color);
      setRoleIsLeadership(role.is_leadership);
      setRoleReceivesDtc(role.receives_dtc_transition);
      setRoleDtcBucket(role.dtc_bucket || "none");
    } else {
      setEditingRole(null);
      setRoleName("");
      setRoleDescription("");
      setRoleColor("sky");
      setRoleIsLeadership(false);
      setRoleReceivesDtc(false);
      setRoleDtcBucket("none");
    }
    setRoleModalOpen(true);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !roleName.trim()) return;
    const bucket =
      roleReceivesDtc && roleDtcBucket !== "none"
        ? (roleDtcBucket as "diretoria" | "produtos" | "pos_implantacao")
        : null;
    try {
      if (editingRole) {
        await updateRole.mutateAsync({
          id: editingRole.id,
          name: roleName.trim(),
          description: roleDescription.trim() || null,
          badge_color: roleColor,
          is_leadership: roleIsLeadership,
          receives_dtc_transition: roleReceivesDtc,
          dtc_bucket: bucket,
        });
        toast({ title: "Papel atualizado", description: `${roleName.trim()} atualizado no catálogo.` });
      } else {
        await createRole.mutateAsync({
          slug: slugify(roleName).replace(/-/g, "_"),
          name: roleName.trim(),
          description: roleDescription.trim() || null,
          badge_color: roleColor,
          is_leadership: roleIsLeadership,
          receives_dtc_transition: roleReceivesDtc,
          dtc_bucket: bucket,
          display_order: 150,
        });
        toast({ title: "Papel criado", description: `${roleName.trim()} disponível para vínculo.` });
      }
      setRoleModalOpen(false);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Erro ao salvar papel operacional",
        description: error instanceof Error ? error.message : "Erro desconhecido",
      });
    }
  };

  // Agrupamento do Simulador por bucket
  const simulatorBuckets = useMemo(() => {
    const groups = {
      diretoria: simulatedRecipients.filter((r) => r.bucket === "diretoria"),
      produtos: simulatedRecipients.filter((r) => r.bucket === "produtos"),
      pos_implantacao: simulatedRecipients.filter((r) => r.bucket === "pos_implantacao"),
      lideranca_tecnica: simulatedRecipients.filter((r) => r.bucket === "lideranca_tecnica"),
      sd: simulatedRecipients.filter((r) => r.bucket === "sd"),
    };
    const dtcEmails = Array.from(
      new Set(
        [...groups.diretoria, ...groups.produtos, ...groups.pos_implantacao].map((r) => r.email),
      ),
    );
    return { groups, dtcEmails };
  }, [simulatedRecipients]);

  const copyDtcEmails = async () => {
    if (simulatorBuckets.dtcEmails.length === 0) return;
    await navigator.clipboard.writeText(simulatorBuckets.dtcEmails.join("; "));
    toast({
      title: "E-mails copiados",
      description: `${simulatorBuckets.dtcEmails.length} destinatário(s) de Transição (DTC) copiados.`,
    });
  };

  const allFilteredSelected =
    filteredCollaborators.length > 0 &&
    filteredCollaborators.every((c) => selectedUserIds.includes(c.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedUserIds([]);
    } else {
      setSelectedUserIds(filteredCollaborators.map((c) => c.id));
    }
  };

  const toggleSelectOne = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const isLoading = loadingCatalogs || loadingCollaborators;

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Network className="h-6 w-6 text-primary shrink-0" />
            Mapeamento Operacional & Sistemas
          </h2>
          <p className="text-sm text-muted-foreground">
            Sincronize colaboradores com suas múltiplas equipes, papéis (Líder Técnico, Pós-Implantação, SD, PM) e sistemas Orion e Legados.
          </p>
        </div>
      </div>

      {/* KPI Strip Clicável */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <button
          type="button"
          onClick={() => {
            setActiveFilter("active");
            setMappingFilter("mapped");
            setSystemFilter("all");
            setRoleFilter("all");
          }}
          className={cn(
            "rounded-xl border bg-card p-3 text-left transition-all hover:shadow-sm",
            mappingFilter === "mapped" && activeFilter === "active" && "ring-2 ring-emerald-500/40 border-emerald-500/50",
          )}
        >
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            <span>Mapeados</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <div className="mt-1 text-xl font-black text-foreground">
            {metrics.mappedCount}
            <span className="text-xs font-medium text-muted-foreground">/{metrics.activeCount}</span>
          </div>
          <p className="text-[10px] text-muted-foreground">ativos sincronizados</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter("active");
            setMappingFilter("pending");
            setSystemFilter("all");
            setRoleFilter("all");
          }}
          className={cn(
            "rounded-xl border bg-amber-50/40 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/60 p-3 text-left transition-all hover:shadow-sm",
            mappingFilter === "pending" && "ring-2 ring-amber-500/50",
          )}
        >
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
            <span>Pendentes</span>
            <Clock className="h-3.5 w-3.5 text-amber-600" />
          </div>
          <div className="mt-1 text-xl font-black text-amber-700 dark:text-amber-300">
            {metrics.pendingCount}
          </div>
          <p className="text-[10px] text-amber-700/80 dark:text-amber-300/70">faltam mapear</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter("active");
            setMappingFilter("all");
            setSystemFilter(systemFilter === "orion-tn" ? "all" : "orion-tn");
          }}
          className={cn(
            "rounded-xl border bg-rose-50/40 dark:bg-rose-950/20 border-[#d3123f]/30 p-3 text-left transition-all hover:shadow-sm",
            systemFilter === "orion-tn" && "ring-2 ring-[#d3123f]/50",
          )}
        >
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#9f1239] dark:text-rose-300">
            <span>Orion TN</span>
            <span className="h-2.5 w-2.5 rounded-full bg-[#d3123f]" />
          </div>
          <div className="mt-1 text-xl font-black text-[#be123c] dark:text-rose-300">
            {metrics.orionTnCount}
          </div>
          <p className="text-[10px] text-muted-foreground">Notas (Vermelho)</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter("active");
            setMappingFilter("all");
            setSystemFilter(systemFilter === "orion-pro" ? "all" : "orion-pro");
          }}
          className={cn(
            "rounded-xl border bg-blue-50/40 dark:bg-blue-950/20 border-blue-300/70 dark:border-blue-800 p-3 text-left transition-all hover:shadow-sm",
            systemFilter === "orion-pro" && "ring-2 ring-blue-500/50",
          )}
        >
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300">
            <span>Orion PRO</span>
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
          </div>
          <div className="mt-1 text-xl font-black text-blue-700 dark:text-blue-300">
            {metrics.orionProCount}
          </div>
          <p className="text-[10px] text-muted-foreground">Protesto (Azul)</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter("active");
            setMappingFilter("all");
            setSystemFilter(systemFilter === "orion-reg" ? "all" : "orion-reg");
          }}
          className={cn(
            "rounded-xl border bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300/70 dark:border-emerald-800 p-3 text-left transition-all hover:shadow-sm",
            systemFilter === "orion-reg" && "ring-2 ring-emerald-500/50",
          )}
        >
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
            <span>Orion REG</span>
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
          </div>
          <div className="mt-1 text-xl font-black text-emerald-700 dark:text-emerald-300">
            {metrics.orionRegCount}
          </div>
          <p className="text-[10px] text-muted-foreground">Registro (Verde)</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter(activeFilter === "inactive" ? "active" : "inactive");
            setMappingFilter("all");
            setSystemFilter("all");
            setRoleFilter("all");
          }}
          className={cn(
            "rounded-xl border bg-card p-3 text-left transition-all hover:shadow-sm",
            activeFilter === "inactive" && "ring-2 ring-destructive/40 border-destructive/50",
          )}
        >
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            <span>Desligados</span>
            <UserX className="h-3.5 w-3.5 text-destructive" />
          </div>
          <div className="mt-1 text-xl font-black text-foreground">{metrics.inactiveCount}</div>
          <p className="text-[10px] text-muted-foreground">bloqueados no Auth</p>
        </button>
      </div>

      {/* Abas Principais */}
      <Tabs defaultValue="matrix" className="space-y-4">
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 h-auto p-1 sm:w-auto sm:inline-grid">
          <TabsTrigger value="matrix" className="gap-1.5 text-xs sm:text-sm py-2">
            <Users className="h-4 w-4 shrink-0" />
            <span className="truncate">Matriz ({filteredCollaborators.length})</span>
          </TabsTrigger>
          <TabsTrigger value="radar" className="gap-1.5 text-xs sm:text-sm py-2">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span className="truncate">Radar & Risco</span>
          </TabsTrigger>
          <TabsTrigger value="simulator" className="gap-1.5 text-xs sm:text-sm py-2">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span className="truncate">Simulador DTC</span>
          </TabsTrigger>
          <TabsTrigger value="catalog" className="gap-1.5 text-xs sm:text-sm py-2">
            <Settings2 className="h-4 w-4 shrink-0" />
            <span className="truncate">Catálogo</span>
          </TabsTrigger>
        </TabsList>

        {/* ABA 1: MATRIZ DE COLABORADORES */}
        <TabsContent value="matrix" className="space-y-4">
          {/* Barra de Filtros */}
          <Card>
            <CardContent className="p-3 sm:p-4 space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                <div className="relative lg:col-span-2">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar nome, e-mail, sistema ou papel..."
                    className="pl-9 h-10"
                  />
                </div>

                <Select value={teamFilter} onValueChange={setTeamFilter}>
                  <SelectTrigger className="h-10">
                    <SelectValue placeholder="Equipe" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas as Equipes</SelectItem>
                    {teamsCatalog.map((t) => (
                      <SelectItem key={t.id} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={roleFilter} onValueChange={setRoleFilter}>
                  <SelectTrigger className="h-10">
                    <SelectValue placeholder="Papel Operacional" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos os Papéis</SelectItem>
                    {catalogs?.activeRoles.map((r) => (
                      <SelectItem key={r.id} value={r.slug}>
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={systemFilter} onValueChange={setSystemFilter}>
                  <SelectTrigger className="h-10">
                    <SelectValue placeholder="Sistema" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos os Sistemas</SelectItem>
                    <SelectItem value="legacy_only">Somente Legados</SelectItem>
                    {catalogs?.activeSystems.map((s) => (
                      <SelectItem key={s.id} value={s.slug}>
                        {s.category === "orion" ? `● ${s.name}` : `[Legado] ${s.name}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={`${activeFilter}:${mappingFilter}`}
                  onValueChange={(val) => {
                    const [act, map] = val.split(":") as [ActiveFilter, MappingFilter];
                    setActiveFilter(act);
                    setMappingFilter(map);
                  }}
                >
                  <SelectTrigger className="h-10">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active:all">Ativos (Todos)</SelectItem>
                    <SelectItem value="active:pending">Ativos — Pendentes ({metrics.pendingCount})</SelectItem>
                    <SelectItem value="active:mapped">Ativos — Mapeados ({metrics.mappedCount})</SelectItem>
                    <SelectItem value="inactive:all">Desligados / Inativos ({metrics.inactiveCount})</SelectItem>
                    <SelectItem value="all:all">Todos (Ativos + Inativos)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={roleFilter === "pos_implantacao" ? "default" : "outline"}
                    className="h-7 text-xs gap-1"
                    onClick={() =>
                      setRoleFilter(roleFilter === "pos_implantacao" ? "all" : "pos_implantacao")
                    }
                  >
                    <Sparkles className="h-3 w-3" />
                    Pós-Implantação ({metrics.posCount})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={roleFilter === "lider_tecnico" ? "default" : "outline"}
                    className="h-7 text-xs gap-1"
                    onClick={() =>
                      setRoleFilter(roleFilter === "lider_tecnico" ? "all" : "lider_tecnico")
                    }
                  >
                    <Crown className="h-3 w-3" />
                    Líderes Técnicos
                  </Button>
                  {hasActiveFilters && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs gap-1 text-muted-foreground"
                      onClick={clearFilters}
                    >
                      <FilterX className="h-3 w-3" />
                      Limpar filtros
                    </Button>
                  )}
                </div>

                {canManage && selectedUserIds.length > 0 && (
                  <div className="flex items-center gap-2 rounded-lg bg-primary/10 border border-primary/25 px-3 py-1">
                    <span className="text-xs font-semibold text-primary">
                      {selectedUserIds.length} selecionado(s)
                    </span>
                    <Button
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => setBulkDialogOpen(true)}
                    >
                      Editar em Lote
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => setSelectedUserIds([])}
                    >
                      Limpar
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Listagem Responsiva: Cards no Mobile, Tabela Rica no Desktop */}
          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
            </div>
          ) : filteredCollaborators.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-14 text-center gap-2">
                <FilterX className="h-9 w-9 text-muted-foreground/30" />
                <p className="text-sm font-medium">Nenhum colaborador encontrado com os filtros atuais.</p>
                <Button variant="outline" size="sm" onClick={clearFilters}>
                  Limpar filtros
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Mobile Cards (< md) */}
              <div className="grid grid-cols-1 gap-3 md:hidden">
                {filteredCollaborators.map((collab) => {
                  const orionList = collab.operationalSystems.filter((s) => s.category === "orion");
                  const legacyList = collab.operationalSystems.filter((s) => s.category === "legacy");
                  const isSelected = selectedUserIds.includes(collab.id);

                  return (
                    <Card
                      key={collab.id}
                      className={cn(
                        "overflow-hidden transition-all",
                        !collab.is_active && "opacity-70 border-destructive/30",
                        isSelected && "ring-2 ring-primary",
                      )}
                    >
                      <CardContent className="p-3.5 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {canManage && (
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={() => toggleSelectOne(collab.id)}
                                aria-label={`Selecionar ${collab.full_name}`}
                              />
                            )}
                            <div className="h-9 w-9 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                              {getInitials(collab.full_name)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="font-semibold text-sm truncate">{collab.full_name || "Sem nome"}</p>
                                {!collab.is_active && (
                                  <Badge variant="destructive" className="text-[10px] h-4 px-1.5">
                                    Desligado
                                  </Badge>
                                )}
                              </div>
                              <p className="text-[11px] text-muted-foreground truncate">{collab.email}</p>
                            </div>
                          </div>

                          {canManage && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 px-2.5 text-xs shrink-0"
                              onClick={() => openEditor(collab)}
                            >
                              <Edit3 className="h-3.5 w-3.5 mr-1" />
                              Mapear
                            </Button>
                          )}
                        </div>

                        {/* Equipes */}
                        <div className="flex flex-wrap gap-1">
                          {collab.teams.length > 0 ? (
                            collab.teams.map((t, idx) => (
                              <OperationalTeamBadge
                                key={t}
                                label={getTeamLabel(t)}
                                isPrimary={idx === 0}
                                size="xs"
                              />
                            ))
                          ) : (
                            <span className="text-[11px] text-muted-foreground">Sem equipe</span>
                          )}
                          {!collab.mapping_completed && collab.is_active && <EmptyMappingBadge />}
                        </div>

                        {/* Papéis */}
                        {collab.operationalRoles.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {collab.operationalRoles.map((r) => (
                              <OperationalRoleBadge key={r.id} role={r} size="xs" />
                            ))}
                          </div>
                        )}

                        {/* Sistemas */}
                        {(orionList.length > 0 || legacyList.length > 0) && (
                          <div className="flex flex-wrap gap-1 pt-1 border-t">
                            {orionList.map((s) => (
                              <OperationalSystemBadge key={s.id} system={s} size="xs" />
                            ))}
                            {legacyList.map((s) => (
                              <OperationalSystemBadge key={s.id} system={s} size="xs" />
                            ))}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block rounded-xl border bg-card overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/40 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {canManage && (
                          <th className="w-10 px-3 py-3">
                            <Checkbox
                              checked={allFilteredSelected}
                              onCheckedChange={toggleSelectAll}
                              aria-label="Selecionar todos"
                            />
                          </th>
                        )}
                        <th className="px-3 py-3">Colaborador</th>
                        <th className="px-3 py-3">Equipes</th>
                        <th className="px-3 py-3">Papéis / Liderança</th>
                        <th className="px-3 py-3">Sistemas Orion</th>
                        <th className="px-3 py-3">Sistemas Legados</th>
                        <th className="px-3 py-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredCollaborators.map((collab) => {
                        const orionList = collab.operationalSystems.filter((s) => s.category === "orion");
                        const legacyList = collab.operationalSystems.filter((s) => s.category === "legacy");
                        const isSelected = selectedUserIds.includes(collab.id);

                        return (
                          <tr
                            key={collab.id}
                            className={cn(
                              "transition-colors hover:bg-muted/35",
                              !collab.is_active && "opacity-65 bg-destructive/5",
                              isSelected && "bg-primary/5",
                            )}
                          >
                            {canManage && (
                              <td className="px-3 py-3 align-top">
                                <Checkbox
                                  checked={isSelected}
                                  onCheckedChange={() => toggleSelectOne(collab.id)}
                                  aria-label={`Selecionar ${collab.full_name}`}
                                />
                              </td>
                            )}
                            <td className="px-3 py-3 align-top">
                              <div className="flex items-center gap-2.5">
                                <div
                                  className={cn(
                                    "h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0",
                                    collab.is_active
                                      ? "bg-primary/10 text-primary"
                                      : "bg-destructive/10 text-destructive",
                                  )}
                                >
                                  {getInitials(collab.full_name)}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-semibold text-foreground truncate max-w-[190px]">
                                      {collab.full_name || "Sem nome"}
                                    </span>
                                    {!collab.is_active ? (
                                      <Badge variant="destructive" className="text-[10px] h-4 px-1.5">
                                        Desligado
                                      </Badge>
                                    ) : !collab.mapping_completed ? (
                                      <EmptyMappingBadge label="Pendente" />
                                    ) : null}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground font-mono truncate max-w-[220px]">
                                    {collab.email}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-3 py-3 align-top">
                              <div className="flex flex-wrap gap-1 max-w-[190px]">
                                {collab.teams.length > 0 ? (
                                  collab.teams.map((t, idx) => (
                                    <OperationalTeamBadge
                                      key={t}
                                      label={getTeamLabel(t)}
                                      isPrimary={idx === 0}
                                      size="xs"
                                    />
                                  ))
                                ) : (
                                  <span className="text-xs text-muted-foreground">—</span>
                                )}
                              </div>
                            </td>

                            <td className="px-3 py-3 align-top">
                              <div className="flex flex-wrap gap-1 max-w-[230px]">
                                {collab.operationalRoles.length > 0 ? (
                                  collab.operationalRoles.map((r) => (
                                    <OperationalRoleBadge key={r.id} role={r} size="xs" />
                                  ))
                                ) : (
                                  <span className="text-xs text-muted-foreground">—</span>
                                )}
                              </div>
                            </td>

                            <td className="px-3 py-3 align-top">
                              <div className="flex flex-wrap gap-1 max-w-[190px]">
                                {orionList.length > 0 ? (
                                  orionList.map((s) => (
                                    <OperationalSystemBadge key={s.id} system={s} size="xs" />
                                  ))
                                ) : (
                                  <span className="text-xs text-muted-foreground">—</span>
                                )}
                              </div>
                            </td>

                            <td className="px-3 py-3 align-top">
                              <div className="flex flex-wrap gap-1 max-w-[210px]">
                                {legacyList.length > 0 ? (
                                  legacyList.map((s) => (
                                    <OperationalSystemBadge
                                      key={s.id}
                                      system={s}
                                      size="xs"
                                      showLegacyPrefix={false}
                                    />
                                  ))
                                ) : (
                                  <span className="text-xs text-muted-foreground">—</span>
                                )}
                              </div>
                            </td>

                            <td className="px-3 py-3 align-top text-right">
                              {canManage && (
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 px-2.5 text-xs"
                                    onClick={() => openEditor(collab)}
                                  >
                                    <Edit3 className="h-3.5 w-3.5 mr-1" />
                                    Mapear
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className={cn(
                                      "h-8 w-8",
                                      collab.is_active
                                        ? "text-muted-foreground hover:text-destructive"
                                        : "text-emerald-600 hover:text-emerald-700",
                                    )}
                                    title={collab.is_active ? "Desativar colaborador" : "Reativar colaborador"}
                                    onClick={() => setStatusTarget(collab)}
                                  >
                                    {collab.is_active ? (
                                      <UserX className="h-4 w-4" />
                                    ) : (
                                      <UserCheck className="h-4 w-4" />
                                    )}
                                  </Button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </TabsContent>

        {/* ABA 2: SIMULADOR DE VÍNCULOS E AUTOMAÇÕES (DTC) */}
        <TabsContent value="simulator" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" />
                    Simulador de Vínculos & Disparos Automáticos (DTC / Transição)
                  </CardTitle>
                  <CardDescription>
                    Visualize em tempo real quem o Siplan HUB vincula automaticamente para cada sistema Orion ao finalizar uma implantação.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 self-start sm:self-auto"
                  disabled={simulatorBuckets.dtcEmails.length === 0}
                  onClick={copyDtcEmails}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copiar e-mails DTC ({simulatorBuckets.dtcEmails.length})
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Seletor visual dos 3 sistemas Orion */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {["Orion TN", "Orion PRO", "Orion REG"].map((sysNameOption) => {
                  const style = getOperationalSystemStyle(sysNameOption);
                  const active = simulatorSystem === sysNameOption;
                  return (
                    <button
                      key={sysNameOption}
                      type="button"
                      onClick={() => setSimulatorSystem(sysNameOption)}
                      className={cn(
                        "flex items-center justify-between rounded-xl border px-4 py-3 text-left transition-all",
                        active ? cn(style.solidClass, "shadow-md") : "bg-background hover:bg-muted/50",
                      )}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={cn(
                            "h-3 w-3 rounded-full",
                            active ? "bg-white" : style.dotClass,
                          )}
                        />
                        <span className="font-bold text-sm">{sysNameOption}</span>
                      </div>
                      {active && <CheckCircle2 className="h-4 w-4 text-white" />}
                    </button>
                  );
                })}
              </div>

              {loadingSimulator ? (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {[
                    {
                      key: "diretoria" as const,
                      title: "Diretoria (Disparo DTC)",
                      subtitle: "Recebe todas as transições de conhecimento",
                      icon: Crown,
                      isDtc: true,
                    },
                    {
                      key: "produtos" as const,
                      title: `Produtos — ${simulatorSystem} (Disparo DTC)`,
                      subtitle: "PM e Engenharia vinculados a este sistema",
                      icon: Layers,
                      isDtc: true,
                    },
                    {
                      key: "pos_implantacao" as const,
                      title: `Pós-Implantação — ${simulatorSystem} (Disparo DTC)`,
                      subtitle: "Especialistas do grupo de 2 semanas úteis",
                      icon: Sparkles,
                      isDtc: true,
                    },
                    {
                      key: "lideranca_tecnica" as const,
                      title: `Liderança Técnica — ${simulatorSystem}`,
                      subtitle: "Líderes técnicos de escalonamento",
                      icon: ShieldAlert,
                      isDtc: false,
                    },
                    {
                      key: "sd" as const,
                      title: `Equipe Service Desk — ${simulatorSystem}`,
                      subtitle: "Analistas N1/N2 do Ellevo 0800 neste sistema",
                      icon: Headset,
                      isDtc: false,
                    },
                  ].map((group) => {
                    const Icon = group.icon;
                    const people = simulatorBuckets.groups[group.key];
                    return (
                      <Card
                        key={group.key}
                        className={cn(
                          "border",
                          group.isDtc && people.length === 0 && "border-amber-400/60 bg-amber-50/30 dark:bg-amber-950/15",
                        )}
                      >
                        <CardHeader className="pb-2 pt-3 px-4">
                          <div className="flex items-center justify-between gap-2">
                            <CardTitle className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                              <Icon className="h-3.5 w-3.5 text-primary" />
                              {group.title}
                            </CardTitle>
                            <Badge variant={people.length > 0 ? "secondary" : "destructive"} className="text-[10px]">
                              {people.length}
                            </Badge>
                          </div>
                          <CardDescription className="text-[11px]">{group.subtitle}</CardDescription>
                        </CardHeader>
                        <CardContent className="px-4 pb-3 space-y-2">
                          {people.length === 0 ? (
                            <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300 py-2">
                              <AlertTriangle className="h-4 w-4 shrink-0" />
                              <span>Nenhum colaborador ativo mapeado neste grupo ainda.</span>
                            </div>
                          ) : (
                            people.map((person) => {
                              const vac = getCollaboratorVacationStatus(
                                vacations,
                                { userId: person.user_id, fullName: person.full_name },
                                new Date(),
                                30
                              );
                              return (
                                <div
                                  key={`${group.key}-${person.user_id}`}
                                  className="flex items-center justify-between gap-2 rounded-lg border bg-muted/25 px-2.5 py-2"
                                >
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <p className="text-xs font-semibold truncate">{person.full_name}</p>
                                      {(vac.isActiveNow || vac.isUpcoming) && vac.label && (
                                        <Badge
                                          variant="outline"
                                          className="h-4 border-amber-500/40 bg-amber-500/10 px-1.5 text-[9.5px] font-semibold text-amber-700 dark:text-amber-300"
                                        >
                                          🌴 {vac.label}
                                        </Badge>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-muted-foreground font-mono truncate flex items-center gap-1">
                                      <Mail className="h-2.5 w-2.5 shrink-0" />
                                      {person.email}
                                    </p>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ABA 2: RADAR DE COBERTURA & RISCO (BUS FACTOR) */}
        <TabsContent value="radar" className="space-y-4">
          <CoverageRiskRadarTab
            systems={catalogs?.systems ?? []}
            collaborators={collaborators}
            vacations={vacations}
          />
        </TabsContent>

        {/* ABA 3: CATÁLOGO 100% PERSONALIZÁVEL DE SISTEMAS E PAPÉIS */}
        <TabsContent value="catalog" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Sistemas */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                <div>
                  <CardTitle className="text-base">Catálogo de Sistemas</CardTitle>
                  <CardDescription className="text-xs">
                    Sistemas Orion (Principais) e Legados disponíveis para vínculo.
                  </CardDescription>
                </div>
                {canManage && (
                  <Button size="sm" onClick={() => openSystemDialog()} className="gap-1">
                    <Plus className="h-3.5 w-3.5" />
                    Novo Sistema
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-2">
                {catalogs?.systems.map((sys) => (
                  <div
                    key={sys.id}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-lg border px-3 py-2",
                      !sys.is_active && "opacity-55 bg-muted/30",
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      <OperationalSystemBadge system={sys} size="sm" />
                      <span className="text-[11px] text-muted-foreground">
                        {sys.family} {sys.segment ? `· ${sys.segment}` : ""}
                      </span>
                    </div>
                    {canManage && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => openSystemDialog(sys)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Switch
                          checked={sys.is_active}
                          onCheckedChange={(checked) =>
                            updateSystem.mutate({ id: sys.id, is_active: checked })
                          }
                        />
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Papéis Operacionais */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                <div>
                  <CardTitle className="text-base">Catálogo de Papéis Operacionais</CardTitle>
                  <CardDescription className="text-xs">
                    Papéis práticos, liderança e regras de recebimento do DTC.
                  </CardDescription>
                </div>
                {canManage && (
                  <Button size="sm" onClick={() => openRoleDialog()} className="gap-1">
                    <Plus className="h-3.5 w-3.5" />
                    Novo Papel
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-2">
                {catalogs?.roles.map((role) => (
                  <div
                    key={role.id}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-lg border px-3 py-2",
                      !role.is_active && "opacity-55 bg-muted/30",
                    )}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <OperationalRoleBadge role={role} size="sm" />
                        {role.receives_dtc_transition && role.dtc_bucket && (
                          <Badge variant="outline" className="text-[10px] h-4 px-1.5">
                            DTC: {role.dtc_bucket}
                          </Badge>
                        )}
                      </div>
                      {role.description && (
                        <p className="text-[11px] text-muted-foreground truncate">
                          {role.description}
                        </p>
                      )}
                    </div>
                    {canManage && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => openRoleDialog(role)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Switch
                          checked={role.is_active}
                          onCheckedChange={(checked) =>
                            updateRole.mutate({ id: role.id, is_active: checked })
                          }
                        />
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* SHEET LATERAL DE EDIÇÃO RÁPIDA DE 1 COLABORADOR */}
      <Sheet open={Boolean(editingCollab)} onOpenChange={(open) => !open && setEditingCollab(null)}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto flex flex-col">
          <SheetHeader className="pb-3 border-b">
            <div className="flex items-center justify-between gap-2 pr-6">
              <div>
                <SheetTitle className="text-lg">
                  {editingCollab?.full_name || "Mapear Colaborador"}
                </SheetTitle>
                <SheetDescription className="font-mono text-xs">
                  {editingCollab?.email} · Perfil RBAC: {editingCollab?.role}
                </SheetDescription>
              </div>
              {editingCollab && (
                <Badge variant={editingCollab.is_active ? "secondary" : "destructive"}>
                  {editingCollab.is_active ? "Ativo" : "Desligado"}
                </Badge>
              )}
            </div>
          </SheetHeader>

          {editingCollab && (
            <div className="flex-1 py-4 space-y-5">
              <CollaboratorOperationalFields
                teamsCatalog={teamsCatalog}
                rolesCatalog={catalogs?.roles ?? []}
                systemsCatalog={catalogs?.systems ?? []}
                selectedTeams={editTeams}
                onChangeTeams={setEditTeams}
                selectedRoleIds={editRoleIds}
                onChangeRoleIds={setEditRoleIds}
                selectedSystemIds={editSystemIds}
                onChangeSystemIds={setEditSystemIds}
                mappingNotes={editNotes}
                onChangeMappingNotes={setEditNotes}
                mappingCompleted={editCompleted}
                onChangeMappingCompleted={setEditCompleted}
                showNotesAndStatus
                disabled={!canManage}
              />

              {/* Ação de Desativar / Reativar Conta */}
              {canManage && (
                <div className="rounded-xl border border-destructive/25 bg-destructive/5 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      {editingCollab.is_active
                        ? "Desligamento / Bloqueio de Acesso"
                        : "Reativar Colaborador"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {editingCollab.is_active
                        ? "Move para 'Sem acesso', bloqueia o login no Auth e remove das automações."
                        : "Libera novamente o login no Auth e reativa o perfil."}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={editingCollab.is_active ? "destructive" : "default"}
                    onClick={() => setStatusTarget(editingCollab)}
                  >
                    {editingCollab.is_active ? "Desativar Conta" : "Reativar Conta"}
                  </Button>
                </div>
              )}
            </div>
          )}

          <SheetFooter className="pt-3 border-t gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setEditingCollab(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={saveMapping.isPending || !canManage}
              onClick={handleSaveSingle}
            >
              {saveMapping.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Salvar Mapeamento
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* MODAL DE EDIÇÃO EM LOTE */}
      <Dialog open={bulkDialogOpen} onOpenChange={setBulkDialogOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edição em Lote ({selectedUserIds.length} colaboradores)</DialogTitle>
            <DialogDescription>
              Os vínculos selecionados abaixo serão <strong>adicionados</strong> aos colaboradores marcados (sem apagar os vínculos que eles já possuem).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Adicionar Equipe (opcional)</Label>
              <Select value={bulkTeam} onValueChange={setBulkTeam}>
                <SelectTrigger>
                  <SelectValue placeholder="Não alterar equipe" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Não adicionar equipe</SelectItem>
                  {teamsCatalog.map((t) => (
                    <SelectItem key={t.id} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <CollaboratorOperationalFields
              teamsCatalog={[]}
              rolesCatalog={catalogs?.roles ?? []}
              systemsCatalog={catalogs?.systems ?? []}
              selectedTeams={[]}
              onChangeTeams={() => {}}
              selectedRoleIds={bulkRoleIds}
              onChangeRoleIds={setBulkRoleIds}
              selectedSystemIds={bulkSystemIds}
              onChangeSystemIds={setBulkSystemIds}
              compact
            />

            <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2">
              <span className="text-xs font-medium">Marcar todos como Mapeamento Concluído</span>
              <Switch checked={bulkMarkCompleted} onCheckedChange={setBulkMarkCompleted} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkDialogOpen(false)}>
              Cancelar
            </Button>
            <Button disabled={bulkUpdate.isPending} onClick={handleApplyBulk}>
              {bulkUpdate.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Aplicar em Lote
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL NOVO / EDITAR SISTEMA */}
      <Dialog open={systemModalOpen} onOpenChange={setSystemModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingSystem ? "Editar Sistema" : "Novo Sistema"}</DialogTitle>
            <DialogDescription>
              Cadastre um sistema Orion ou Legado para vinculação imediata aos colaboradores.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveSystem} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="sys-name">Nome do Sistema</Label>
              <Input
                id="sys-name"
                value={sysName}
                onChange={(e) => setSysName(e.target.value)}
                placeholder="Ex.: Siplan WebRC"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Categoria</Label>
                <Select
                  value={sysCategory}
                  onValueChange={(val: "orion" | "legacy") => {
                    setSysCategory(val);
                    if (val === "orion") {
                      setSysFamily("Orion");
                      setSysColorKey("orion_pro");
                    } else {
                      setSysColorKey("legacy_siplan");
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="orion">Sistema Orion</SelectItem>
                    <SelectItem value="legacy">Sistema Legado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sys-family">Família</Label>
                <Input
                  id="sys-family"
                  value={sysFamily}
                  onChange={(e) => setSysFamily(e.target.value)}
                  placeholder="Orion / Siplan / Control-M"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Cor da Badge</Label>
                <Select value={sysColorKey} onValueChange={setSysColorKey}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="orion_tn">Vermelho (Orion TN)</SelectItem>
                    <SelectItem value="orion_pro">Azul (Orion PRO)</SelectItem>
                    <SelectItem value="orion_reg">Verde (Orion REG)</SelectItem>
                    <SelectItem value="legacy_siplan">Grafite (Legado Siplan)</SelectItem>
                    <SelectItem value="legacy_cm">Zinco (Legado CM)</SelectItem>
                    <SelectItem value="legacy_global">Neutro (Legado Global)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sys-segment">Segmento Cartorário</Label>
                <Input
                  id="sys-segment"
                  value={sysSegment}
                  onChange={(e) => setSysSegment(e.target.value)}
                  placeholder="Notas / Protesto / RI..."
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSystemModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createSystem.isPending || updateSystem.isPending}>
                Salvar Sistema
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL NOVO / EDITAR PAPEL OPERACIONAL */}
      <Dialog open={roleModalOpen} onOpenChange={setRoleModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingRole ? "Editar Papel Operacional" : "Novo Papel Operacional"}</DialogTitle>
            <DialogDescription>
              Configure o papel prático, destaque de liderança e se participa das automações de Transição (DTC).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveRole} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="role-name">Nome do Papel</Label>
              <Input
                id="role-name"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                placeholder="Ex.: Especialista N3"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="role-desc">Descrição</Label>
              <Input
                id="role-desc"
                value={roleDescription}
                onChange={(e) => setRoleDescription(e.target.value)}
                placeholder="Resumo da atuação prática"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Cor da Badge</Label>
                <Select value={roleColor} onValueChange={setRoleColor}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="amber">Âmbar (Liderança)</SelectItem>
                    <SelectItem value="violet">Violeta (Pós-Implantação)</SelectItem>
                    <SelectItem value="sky">Azul Claro (SD)</SelectItem>
                    <SelectItem value="emerald">Verde (Produtos/PM)</SelectItem>
                    <SelectItem value="rose">Bordô (Diretoria)</SelectItem>
                    <SelectItem value="indigo">Índigo (Implantação)</SelectItem>
                    <SelectItem value="cyan">Ciano (Infra)</SelectItem>
                    <SelectItem value="slate">Neutro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end pb-1">
                <div className="flex items-center gap-2">
                  <Switch checked={roleIsLeadership} onCheckedChange={setRoleIsLeadership} id="role-lead" />
                  <Label htmlFor="role-lead" className="text-xs cursor-pointer">
                    Papel de Liderança
                  </Label>
                </div>
              </div>
            </div>
            <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="role-dtc" className="text-xs font-semibold cursor-pointer">
                  Recebe automação de Transição (DTC)?
                </Label>
                <Switch checked={roleReceivesDtc} onCheckedChange={setRoleReceivesDtc} id="role-dtc" />
              </div>
              {roleReceivesDtc && (
                <Select value={roleDtcBucket} onValueChange={setRoleDtcBucket}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Grupo de destino no DTC" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="diretoria">Diretoria (todos os sistemas)</SelectItem>
                    <SelectItem value="produtos">Produtos (por sistema Orion)</SelectItem>
                    <SelectItem value="pos_implantacao">Pós-Implantação (por sistema Orion)</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRoleModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createRole.isPending || updateRole.isPending}>
                Salvar Papel
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ALERTA DE CONFIRMAÇÃO DE DESATIVAÇÃO / REATIVAÇÃO */}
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
                ? "Esta ação altera o perfil para 'Sem acesso', bloqueia o login imediatamente no Supabase Auth e remove o colaborador das automações e seletores ativos."
                : "Esta ação remove o bloqueio no Supabase Auth e reativa o colaborador na plataforma."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmToggleStatus}
              className={statusTarget?.is_active ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}
            >
              {statusTarget?.is_active ? "Confirmar Desativação" : "Confirmar Reativação"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
