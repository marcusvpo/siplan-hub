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

    const {
      data: { user: caller },
      error: callerError,
    } = await callerClient.auth.getUser();

    if (callerError || !caller) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const [{ data: canEditUsers }, { data: canManageMapping }] = await Promise.all([
      supabaseAdmin.rpc("has_permission", {
        user_id: caller.id,
        req_resource: "users",
        req_action: "edit",
      }),
      supabaseAdmin.rpc("has_permission", {
        user_id: caller.id,
        req_resource: "operational_mapping",
        req_action: "manage",
      }),
    ]);

    if (!canEditUsers && !canManageMapping) {
      return new Response(
        JSON.stringify({
          error: "Forbidden: requires users.edit or operational_mapping.manage permission",
        }),
        {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const { userId, isActive, restoreRole } = await req.json();

    if (!userId || typeof isActive !== "boolean") {
      return new Response(
        JSON.stringify({ error: "userId e isActive (boolean) são obrigatórios" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    if (caller.id === userId && !isActive) {
      return new Response(
        JSON.stringify({ error: "Você não pode desativar sua própria conta." }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const { data: targetProfile } = await supabaseAdmin
      .from("profiles")
      .select("id, email, full_name, role")
      .eq("id", userId)
      .maybeSingle();

    const { error: authErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      ban_duration: isActive ? "none" : "876000h",
    });
    if (authErr) throw authErr;

    const nextRole = isActive
      ? typeof restoreRole === "string" && restoreRole.trim() && restoreRole !== "Sem acesso"
        ? restoreRole.trim()
        : targetProfile?.role && targetProfile.role !== "Sem acesso"
          ? targetProfile.role
          : "user"
      : "Sem acesso";

    const { error: profileErr } = await supabaseAdmin
      .from("profiles")
      .update({
        is_active: isActive,
        deactivated_at: isActive ? null : new Date().toISOString(),
        role: nextRole,
      })
      .eq("id", userId);

    if (profileErr) throw profileErr;

    if (targetProfile?.email) {
      await supabaseAdmin
        .from("team_members")
        .update({ active: isActive })
        .ilike("email", targetProfile.email);
    }

    return new Response(
      JSON.stringify({
        success: true,
        userId,
        isActive,
        role: nextRole,
        message: isActive
          ? "Colaborador reativado com sucesso."
          : "Colaborador desativado e bloqueado no Auth com sucesso.",
      }),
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
