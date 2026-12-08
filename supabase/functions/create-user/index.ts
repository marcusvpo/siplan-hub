import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const DEFAULT_ALLOWED_ORIGINS = [
  "https://hub.siplan.com.br",
  "https://siplanhub.vercel.app",
];

function isAllowedOrigin(origin: string | null): origin is string {
  if (!origin) return false;
  if (DEFAULT_ALLOWED_ORIGINS.includes(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  const extra = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return extra.includes(origin);
}

function buildCorsHeaders(req: Request) {
  const origin = req.headers.get("Origin");
  const allowOrigin = isAllowedOrigin(origin) ? origin : DEFAULT_ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function sanitizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

Deno.serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const callerClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user: caller }, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !caller) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: allowed, error: permError } = await supabaseAdmin.rpc(
      "has_permission",
      { user_id: caller.id, req_resource: "users", req_action: "create" },
    );

    if (permError || !allowed) {
      return new Response(
        JSON.stringify({ error: "Forbidden: requires users.create permission" }),
        {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const body = await req.json();
    const {
      email,
      password,
      full_name,
      team,
      teams,
      role,
      operational_role_ids,
      operational_system_ids,
      primary_system_id,
      mapping_notes,
      mapping_completed,
    } = body ?? {};

    if (!email || !password || !full_name) {
      return new Response(
        JSON.stringify({ error: "email, password e full_name são obrigatórios" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const normalizedTeams = sanitizeStringArray(teams);
    if (typeof team === "string" && team.trim() && !normalizedTeams.includes(team.trim())) {
      normalizedTeams.unshift(team.trim());
    }
    const primaryTeam = normalizedTeams[0] ?? (typeof team === "string" && team.trim() ? team.trim() : null);
    const roleIds = sanitizeStringArray(operational_role_ids);
    const systemIds = sanitizeStringArray(operational_system_ids);
    const hasOperationalMapping = roleIds.length > 0 || systemIds.length > 0;

    const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name,
        team: primaryTeam,
      },
    });

    if (createError) throw createError;

    if (newUser?.user) {
      const uid = newUser.user.id;
      const { error: profileError } = await supabaseAdmin
        .from("profiles")
        .update({
          full_name,
          team: primaryTeam,
          teams: normalizedTeams,
          role: role || "user",
          is_active: true,
          deactivated_at: null,
          mapping_completed:
            typeof mapping_completed === "boolean" ? mapping_completed : hasOperationalMapping,
          mapping_notes: typeof mapping_notes === "string" && mapping_notes.trim() ? mapping_notes.trim() : null,
        })
        .eq("id", uid);

      if (profileError) {
        console.error("Profile update error:", profileError);
      }

      if (roleIds.length > 0) {
        const { error: rolesErr } = await supabaseAdmin
          .from("user_operational_roles")
          .insert(roleIds.map((roleId) => ({ user_id: uid, role_id: roleId })));
        if (rolesErr) console.error("Operational roles insert error:", rolesErr);
      }

      if (systemIds.length > 0) {
        const primarySys = typeof primary_system_id === "string" && systemIds.includes(primary_system_id)
          ? primary_system_id
          : systemIds[0];
        const { error: sysErr } = await supabaseAdmin
          .from("user_operational_systems")
          .insert(
            systemIds.map((systemId) => ({
              user_id: uid,
              system_id: systemId,
              is_primary: systemId === primarySys,
            })),
          );
        if (sysErr) console.error("Operational systems insert error:", sysErr);
      }
    }

    return new Response(
      JSON.stringify({ user: newUser?.user, message: "Usuário criado com sucesso" }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Erro desconhecido" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
