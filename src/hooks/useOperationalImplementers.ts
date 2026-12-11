import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface OperationalImplementer {
  id: string;
  name: string;
  email: string;
  systemSlugs: string[];
}

function normalizeSystemToSlug(systemType?: string | null): string | null {
  if (!systemType) return null;
  const normalized = systemType.toLowerCase();
  if (normalized.includes("orion tn") || normalized.includes("modelos tn") || normalized.includes("tabnot")) {
    return "orion-tn";
  }
  if (normalized.includes("orion pro") || normalized.includes("protesto")) {
    return "orion-pro";
  }
  if (normalized.includes("orion reg") || /(^|[^a-z])reg([^a-z]|$)/i.test(systemType)) {
    return "orion-reg";
  }
  return null;
}

/**
 * Busca dinamicamente os usuários ativos com papel operacional `implantador`
 * e seus respectivos sistemas vinculados (`user_operational_systems`),
 * eliminando listas hardcoded de nomes.
 */
export function useOperationalImplementers() {
  const { data: implementers = [], isLoading } = useQuery({
    queryKey: ["operationalImplementers"],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<OperationalImplementer[]> => {
      const { data: roleRow, error: roleError } = await supabase
        .from("operational_roles")
        .select("id")
        .eq("slug", "implantador")
        .eq("is_active", true)
        .maybeSingle();

      if (roleError || !roleRow?.id) {
        return [];
      }

      const [userRolesRes, userSystemsRes, systemsRes] = await Promise.all([
        supabase
          .from("user_operational_roles")
          .select("user_id")
          .eq("role_id", roleRow.id),
        supabase
          .from("user_operational_systems")
          .select("user_id, system_id"),
        supabase
          .from("operational_systems")
          .select("id, slug")
          .eq("is_active", true),
      ]);

      if (userRolesRes.error) throw userRolesRes.error;

      const userIds = Array.from(
        new Set((userRolesRes.data || []).map((r) => r.user_id).filter(Boolean)),
      );
      if (userIds.length === 0) return [];

      const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("id, full_name, email, is_active, role")
        .in("id", userIds)
        .neq("is_active", false)
        .neq("role", "Sem acesso")
        .order("full_name");

      if (profilesError) throw profilesError;

      const systemSlugById = new Map<string, string>();
      (systemsRes.data || []).forEach((s) => {
        if (s.id && s.slug) systemSlugById.set(s.id, s.slug);
      });

      const userSlugs = new Map<string, string[]>();
      (userSystemsRes.data || []).forEach((us) => {
        const slug = systemSlugById.get(us.system_id);
        if (!slug) return;
        const current = userSlugs.get(us.user_id) || [];
        if (!current.includes(slug)) {
          current.push(slug);
          userSlugs.set(us.user_id, current);
        }
      });

      return (profiles || []).map((p) => ({
        id: p.id,
        name: p.full_name || p.email || "Sem nome",
        email: p.email || "",
        systemSlugs: userSlugs.get(p.id) || [],
      }));
    },
  });

  const getImplementersForSystem = (systemType?: string | null): OperationalImplementer[] => {
    const slug = normalizeSystemToSlug(systemType);
    if (!slug) return implementers;
    const matching = implementers.filter((imp) => imp.systemSlugs.includes(slug));
    const others = implementers.filter((imp) => !imp.systemSlugs.includes(slug));
    return [...matching, ...others];
  };

  return {
    implementers,
    isLoading,
    getImplementersForSystem,
    normalizeSystemToSlug,
  };
}
