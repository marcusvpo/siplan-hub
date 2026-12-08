import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import type {
  OperationalRoleInsert,
  OperationalRoleRow,
  OperationalRoleUpdate,
  OperationalSystemInsert,
  OperationalSystemRow,
  OperationalSystemUpdate,
} from "@/integrations/supabase/types";

export interface OperationalCollaborator {
  id: string;
  email: string;
  full_name: string;
  role: string;
  team: string | null;
  teams: string[];
  is_active: boolean;
  deactivated_at: string | null;
  mapping_completed: boolean;
  mapping_notes: string | null;
  created_at: string;
  operationalRoles: OperationalRoleRow[];
  operationalSystems: (OperationalSystemRow & { is_primary: boolean })[];
}

export interface SaveCollaboratorMappingInput {
  userId: string;
  fullName?: string;
  rbacRole?: string;
  teams: string[];
  roleIds: string[];
  systemIds: string[];
  primarySystemId?: string | null;
  mappingCompleted?: boolean;
  mappingNotes?: string | null;
}

export interface BulkUpdateMappingInput {
  userIds: string[];
  addTeam?: string;
  addRoleIds?: string[];
  addSystemIds?: string[];
  markCompleted?: boolean;
}

export interface SystemRecipientEntry {
  user_id: string;
  full_name: string;
  email: string;
  bucket: "diretoria" | "produtos" | "pos_implantacao" | "lideranca_tecnica" | "sd";
  role_names: string[];
  system_names: string[];
}

export const OPERATIONAL_QUERY_KEYS = {
  catalogs: ["operationalCatalogs"] as const,
  collaborators: ["operationalCollaborators"] as const,
  myProfile: (userId?: string) => ["myOperationalProfile", userId ?? "anon"] as const,
  systemRecipients: (systemType: string) => ["systemOperationalRecipients", systemType] as const,
};

export function useOperationalCatalogs() {
  return useQuery({
    queryKey: OPERATIONAL_QUERY_KEYS.catalogs,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const [systemsRes, rolesRes] = await Promise.all([
        supabase
          .from("operational_systems")
          .select("*")
          .order("display_order", { ascending: true })
          .order("name", { ascending: true }),
        supabase
          .from("operational_roles")
          .select("*")
          .order("display_order", { ascending: true })
          .order("name", { ascending: true }),
      ]);

      if (systemsRes.error) throw systemsRes.error;
      if (rolesRes.error) throw rolesRes.error;

      const systems = (systemsRes.data ?? []) as OperationalSystemRow[];
      const roles = (rolesRes.data ?? []) as OperationalRoleRow[];

      return {
        systems,
        orionSystems: systems.filter((s) => s.category === "orion" && s.is_active),
        legacySystems: systems.filter((s) => s.category === "legacy" && s.is_active),
        activeSystems: systems.filter((s) => s.is_active),
        roles,
        activeRoles: roles.filter((r) => r.is_active),
      };
    },
  });
}

export function useOperationalCollaborators() {
  return useQuery<OperationalCollaborator[]>({
    queryKey: OPERATIONAL_QUERY_KEYS.collaborators,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const [profilesRes, systemsRes, rolesRes, userRolesRes, userSystemsRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, email, full_name, role, team, teams, is_active, deactivated_at, mapping_completed, mapping_notes, created_at")
          .order("full_name", { ascending: true }),
        supabase
          .from("operational_systems")
          .select("*")
          .order("display_order", { ascending: true })
          .order("name", { ascending: true }),
        supabase
          .from("operational_roles")
          .select("*")
          .order("display_order", { ascending: true })
          .order("name", { ascending: true }),
        supabase.from("user_operational_roles").select("user_id, role_id"),
        supabase.from("user_operational_systems").select("user_id, system_id, is_primary"),
      ]);

      if (profilesRes.error) throw profilesRes.error;
      if (systemsRes.error) throw systemsRes.error;
      if (rolesRes.error) throw rolesRes.error;
      if (userRolesRes.error) throw userRolesRes.error;
      if (userSystemsRes.error) throw userSystemsRes.error;

      const systemsById = new Map<string, OperationalSystemRow>(
        ((systemsRes.data ?? []) as OperationalSystemRow[]).map((s) => [s.id, s]),
      );
      const rolesById = new Map<string, OperationalRoleRow>(
        ((rolesRes.data ?? []) as OperationalRoleRow[]).map((r) => [r.id, r]),
      );

      const rolesByUser = new Map<string, OperationalRoleRow[]>();
      for (const link of (userRolesRes.data ?? []) as { user_id: string; role_id: string }[]) {
        const role = rolesById.get(link.role_id);
        if (!role) continue;
        const list = rolesByUser.get(link.user_id) ?? [];
        list.push(role);
        rolesByUser.set(link.user_id, list);
      }

      const systemsByUser = new Map<string, (OperationalSystemRow & { is_primary: boolean })[]>();
      for (const link of (userSystemsRes.data ?? []) as {
        user_id: string;
        system_id: string;
        is_primary: boolean;
      }[]) {
        const sys = systemsById.get(link.system_id);
        if (!sys) continue;
        const list = systemsByUser.get(link.user_id) ?? [];
        list.push({ ...sys, is_primary: Boolean(link.is_primary) });
        systemsByUser.set(link.user_id, list);
      }

      return ((profilesRes.data ?? []) as Record<string, unknown>[]).map((raw) => {
        const id = String(raw.id);
        const primaryTeam = typeof raw.team === "string" && raw.team.trim() ? raw.team.trim() : null;
        const rawTeams = Array.isArray(raw.teams)
          ? raw.teams.filter((t): t is string => typeof t === "string" && t.trim().length > 0)
          : [];
        const teams = rawTeams.length > 0 ? rawTeams : primaryTeam ? [primaryTeam] : [];

        const opRoles = (rolesByUser.get(id) ?? []).sort(
          (a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name),
        );
        const opSystems = (systemsByUser.get(id) ?? []).sort((a, b) => {
          if (a.category !== b.category) return a.category === "orion" ? -1 : 1;
          return a.display_order - b.display_order || a.name.localeCompare(b.name);
        });

        return {
          id,
          email: String(raw.email ?? ""),
          full_name: String(raw.full_name ?? ""),
          role: String(raw.role ?? "user"),
          team: primaryTeam ?? teams[0] ?? null,
          teams,
          is_active: raw.is_active !== false && String(raw.role ?? "") !== "Sem acesso",
          deactivated_at: typeof raw.deactivated_at === "string" ? raw.deactivated_at : null,
          mapping_completed: Boolean(raw.mapping_completed),
          mapping_notes: typeof raw.mapping_notes === "string" ? raw.mapping_notes : null,
          created_at: String(raw.created_at ?? ""),
          operationalRoles: opRoles,
          operationalSystems: opSystems,
        };
      });
    },
  });
}

export function useMyOperationalProfile() {
  const { user } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: OPERATIONAL_QUERY_KEYS.myProfile(userId),
    enabled: Boolean(userId),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      if (!userId) return null;

      const [profileRes, userRolesRes, userSystemsRes, rolesRes, systemsRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, email, role, team, teams, is_active, mapping_completed")
          .eq("id", userId)
          .maybeSingle(),
        supabase.from("user_operational_roles").select("role_id").eq("user_id", userId),
        supabase
          .from("user_operational_systems")
          .select("system_id, is_primary")
          .eq("user_id", userId),
        supabase.from("operational_roles").select("*").eq("is_active", true),
        supabase.from("operational_systems").select("*").eq("is_active", true),
      ]);

      if (profileRes.error) throw profileRes.error;

      const roleMap = new Map<string, OperationalRoleRow>(
        ((rolesRes.data ?? []) as OperationalRoleRow[]).map((r) => [r.id, r]),
      );
      const sysMap = new Map<string, OperationalSystemRow>(
        ((systemsRes.data ?? []) as OperationalSystemRow[]).map((s) => [s.id, s]),
      );

      const roles = ((userRolesRes.data ?? []) as { role_id: string }[])
        .map((l) => roleMap.get(l.role_id))
        .filter((r): r is OperationalRoleRow => Boolean(r))
        .sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name));

      const systems = ((userSystemsRes.data ?? []) as { system_id: string; is_primary: boolean }[])
        .map((l) => {
          const s = sysMap.get(l.system_id);
          return s ? { ...s, is_primary: Boolean(l.is_primary) } : null;
        })
        .filter((s): s is OperationalSystemRow & { is_primary: boolean } => Boolean(s))
        .sort((a, b) => {
          if (a.category !== b.category) return a.category === "orion" ? -1 : 1;
          return a.display_order - b.display_order || a.name.localeCompare(b.name);
        });

      const raw = profileRes.data as Record<string, unknown> | null;
      const rawTeams = Array.isArray(raw?.teams)
        ? (raw.teams as unknown[]).filter((t): t is string => typeof t === "string" && t.trim().length > 0)
        : [];
      const primaryTeam = typeof raw?.team === "string" && raw.team.trim() ? raw.team.trim() : null;

      return {
        teams: rawTeams.length > 0 ? rawTeams : primaryTeam ? [primaryTeam] : [],
        mappingCompleted: Boolean(raw?.mapping_completed),
        roles,
        systems,
        orionSystems: systems.filter((s) => s.category === "orion"),
        legacySystems: systems.filter((s) => s.category === "legacy"),
      };
    },
  });
}

export function useSystemRecipientsPreview(systemType?: string | null) {
  const normalized = (systemType || "").trim();
  return useQuery<SystemRecipientEntry[]>({
    queryKey: OPERATIONAL_QUERY_KEYS.systemRecipients(normalized || "none"),
    enabled: Boolean(normalized),
    staleTime: 60 * 1000,
    queryFn: async () => {
      if (!normalized) return [];
      const { data, error } = await supabase.rpc("get_operational_recipients_for_system", {
        p_system_type: normalized,
      });
      if (error) throw error;
      return (data ?? []) as SystemRecipientEntry[];
    },
  });
}

export async function persistCollaboratorMapping(input: SaveCollaboratorMappingInput) {
  const uniqueTeams = Array.from(new Set(input.teams.map((t) => t.trim()).filter(Boolean)));
  const uniqueRoleIds = Array.from(new Set(input.roleIds.filter(Boolean)));
  const uniqueSystemIds = Array.from(new Set(input.systemIds.filter(Boolean)));

  const profilePatch: Record<string, unknown> = {
    teams: uniqueTeams,
    team: uniqueTeams[0] ?? null,
    mapping_completed:
      typeof input.mappingCompleted === "boolean"
        ? input.mappingCompleted
        : uniqueRoleIds.length > 0 || uniqueSystemIds.length > 0,
    mapping_notes: input.mappingNotes?.trim() ? input.mappingNotes.trim() : null,
  };

  if (typeof input.fullName === "string" && input.fullName.trim()) {
    profilePatch.full_name = input.fullName.trim();
  }
  if (typeof input.rbacRole === "string" && input.rbacRole.trim()) {
    profilePatch.role = input.rbacRole.trim();
  }

  const { error: profileErr } = await supabase
    .from("profiles")
    .update(profilePatch)
    .eq("id", input.userId);
  if (profileErr) throw profileErr;

  const { error: delRolesErr } = await supabase
    .from("user_operational_roles")
    .delete()
    .eq("user_id", input.userId);
  if (delRolesErr) throw delRolesErr;

  if (uniqueRoleIds.length > 0) {
    const { error: insRolesErr } = await supabase
      .from("user_operational_roles")
      .insert(uniqueRoleIds.map((roleId) => ({ user_id: input.userId, role_id: roleId })));
    if (insRolesErr) throw insRolesErr;
  }

  const { error: delSysErr } = await supabase
    .from("user_operational_systems")
    .delete()
    .eq("user_id", input.userId);
  if (delSysErr) throw delSysErr;

  if (uniqueSystemIds.length > 0) {
    const primarySys =
      input.primarySystemId && uniqueSystemIds.includes(input.primarySystemId)
        ? input.primarySystemId
        : uniqueSystemIds[0];

    const { error: insSysErr } = await supabase
      .from("user_operational_systems")
      .insert(
        uniqueSystemIds.map((systemId) => ({
          user_id: input.userId,
          system_id: systemId,
          is_primary: systemId === primarySys,
        })),
      );
    if (insSysErr) throw insSysErr;
  }
}

export function useSaveCollaboratorMapping() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: persistCollaboratorMapping,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: OPERATIONAL_QUERY_KEYS.collaborators });
      queryClient.invalidateQueries({ queryKey: ["myOperationalProfile"] });
      queryClient.invalidateQueries({ queryKey: ["systemOperationalRecipients"] });
      queryClient.invalidateQueries({ queryKey: ["hubCollaborators"] });
      queryClient.invalidateQueries({ queryKey: ["teamMembers"] });
    },
  });
}

export function useBulkUpdateMapping() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: BulkUpdateMappingInput) => {
      const userIds = Array.from(new Set(input.userIds.filter(Boolean)));
      if (userIds.length === 0) return;

      if (input.addTeam || input.markCompleted) {
        const { data: currentProfiles, error: fetchErr } = await supabase
          .from("profiles")
          .select("id, team, teams, mapping_completed")
          .in("id", userIds);
        if (fetchErr) throw fetchErr;

        for (const p of (currentProfiles ?? []) as {
          id: string;
          team: string | null;
          teams: string[] | null;
          mapping_completed: boolean;
        }[]) {
          const existing = Array.isArray(p.teams) && p.teams.length > 0 ? p.teams : p.team ? [p.team] : [];
          const nextTeams = input.addTeam
            ? Array.from(new Set([...existing, input.addTeam]))
            : existing;

          const { error: upErr } = await supabase
            .from("profiles")
            .update({
              teams: nextTeams,
              team: nextTeams[0] ?? null,
              mapping_completed: input.markCompleted ? true : p.mapping_completed,
            })
            .eq("id", p.id);
          if (upErr) throw upErr;
        }
      }

      if (input.addRoleIds && input.addRoleIds.length > 0) {
        const rows = userIds.flatMap((userId) =>
          input.addRoleIds!.map((roleId) => ({ user_id: userId, role_id: roleId })),
        );
        const { error } = await supabase
          .from("user_operational_roles")
          .upsert(rows, { onConflict: "user_id,role_id", ignoreDuplicates: true });
        if (error) throw error;
      }

      if (input.addSystemIds && input.addSystemIds.length > 0) {
        const rows = userIds.flatMap((userId) =>
          input.addSystemIds!.map((systemId) => ({
            user_id: userId,
            system_id: systemId,
            is_primary: false,
          })),
        );
        const { error } = await supabase
          .from("user_operational_systems")
          .upsert(rows, { onConflict: "user_id,system_id", ignoreDuplicates: true });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: OPERATIONAL_QUERY_KEYS.collaborators });
      queryClient.invalidateQueries({ queryKey: ["myOperationalProfile"] });
      queryClient.invalidateQueries({ queryKey: ["systemOperationalRecipients"] });
      queryClient.invalidateQueries({ queryKey: ["hubCollaborators"] });
    },
  });
}

export function useToggleCollaboratorActive() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      userId,
      isActive,
      restoreRole = "user",
    }: {
      userId: string;
      isActive: boolean;
      restoreRole?: string;
    }) => {
      const { data, error } = await supabase.rpc("admin_set_user_active_status", {
        p_user_id: userId,
        p_is_active: isActive,
        p_restore_role: restoreRole,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: OPERATIONAL_QUERY_KEYS.collaborators });
      queryClient.invalidateQueries({ queryKey: ["systemOperationalRecipients"] });
      queryClient.invalidateQueries({ queryKey: ["hubCollaborators"] });
      queryClient.invalidateQueries({ queryKey: ["teamMembers"] });
    },
  });
}

export function useManageOperationalSystem() {
  const queryClient = useQueryClient();

  const createSystem = useMutation({
    mutationFn: async (payload: OperationalSystemInsert) => {
      const { data, error } = await supabase
        .from("operational_systems")
        .insert(payload)
        .select("*")
        .single();
      if (error) throw error;
      return data as OperationalSystemRow;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: OPERATIONAL_QUERY_KEYS.catalogs });
      queryClient.invalidateQueries({ queryKey: OPERATIONAL_QUERY_KEYS.collaborators });
    },
  });

  const updateSystem = useMutation({
    mutationFn: async ({ id, ...patch }: OperationalSystemUpdate & { id: string }) => {
      const { data, error } = await supabase
        .from("operational_systems")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
      return data as OperationalSystemRow;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: OPERATIONAL_QUERY_KEYS.catalogs });
      queryClient.invalidateQueries({ queryKey: OPERATIONAL_QUERY_KEYS.collaborators });
    },
  });

  return { createSystem, updateSystem };
}

export function useManageOperationalRole() {
  const queryClient = useQueryClient();

  const createRole = useMutation({
    mutationFn: async (payload: OperationalRoleInsert) => {
      const { data, error } = await supabase
        .from("operational_roles")
        .insert(payload)
        .select("*")
        .single();
      if (error) throw error;
      return data as OperationalRoleRow;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: OPERATIONAL_QUERY_KEYS.catalogs });
      queryClient.invalidateQueries({ queryKey: OPERATIONAL_QUERY_KEYS.collaborators });
    },
  });

  const updateRole = useMutation({
    mutationFn: async ({ id, ...patch }: OperationalRoleUpdate & { id: string }) => {
      const { data, error } = await supabase
        .from("operational_roles")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
      return data as OperationalRoleRow;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: OPERATIONAL_QUERY_KEYS.catalogs });
      queryClient.invalidateQueries({ queryKey: OPERATIONAL_QUERY_KEYS.collaborators });
      queryClient.invalidateQueries({ queryKey: ["systemOperationalRecipients"] });
    },
  });

  return { createRole, updateRole };
}

export function useMyMappedSystems() {
  const { user } = useAuth();
  const { data: collaborators = [], isLoading } = useOperationalCollaborators();

  const me = collaborators.find((c) => c.id === user?.id) ?? null;
  const orionSystems = (me?.operationalSystems ?? []).filter((s) => s.category === "orion" && s.is_active);
  const legacySystems = (me?.operationalSystems ?? []).filter((s) => s.category === "legacy" && s.is_active);
  const roleSlugs = (me?.operationalRoles ?? []).map((r) => r.slug);
  const isGlobalRole =
    roleSlugs.includes("diretoria") ||
    roleSlugs.includes("implantacao_bko") ||
    roleSlugs.includes("gestao_bko");

  const hasSpecificOrionSubset = !isGlobalRole && orionSystems.length >= 1 && orionSystems.length <= 2;

  return {
    isLoading,
    orionSystems,
    legacySystems,
    orionNames: orionSystems.map((s) => s.name),
    legacyNames: legacySystems.map((s) => s.name),
    hasSpecificOrionSubset,
    singleOrionSystemName: hasSpecificOrionSubset && orionSystems.length === 1 ? orionSystems[0].name : null,
  };
}
