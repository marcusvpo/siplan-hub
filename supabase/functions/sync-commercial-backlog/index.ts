import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import JSZip from "https://esm.sh/jszip@3.10.1";
import {
  buildZeroStorageBacklogEntries,
  parseOrionSheetFromZip,
  type SyncContext,
} from "../_shared/commercial-backlog-core.ts";

const DEFAULT_ALLOWED_ORIGINS = [
  "https://hub.siplan.com.br",
  "https://siplanhub.vercel.app",
];

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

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
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes.buffer as ArrayBuffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "Erro desconhecido");
  // Remove qualquer cifra R$ acidental antes de retornar ao cliente ou logar
  return raw.replace(/R\$\s*[\d.,]+/gi, "[VALOR_OMITIDO]").slice(0, 300);
}

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "method_not_allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "unauthorized", message: "Authorization ausente." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const {
      data: { user: caller },
      error: callerError,
    } = await callerClient.auth.getUser();

    if (callerError || !caller) {
      return new Response(JSON.stringify({ error: "unauthorized", message: "Sessão inválida." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Enforcement RBAC estrito via has_permission (nunca apenas role = 'admin')
    const { data: allowed, error: permError } = await supabaseAdmin.rpc("has_permission", {
      user_id: caller.id,
      req_resource: "commercial_prioritization",
      req_action: "execute",
    });

    if (permError || !allowed) {
      return new Response(
        JSON.stringify({
          error: "forbidden",
          message: "Você não possui permissão (commercial_prioritization:execute) para sincronizar o backlog comercial.",
        }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Extrair binário .xlsx via multipart/form-data ou JSON base64
    let fileBytes: Uint8Array | null = null;
    let fileName = "backlog_orion.xlsx";
    let source = "hub_upload";

    const contentType = req.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const fileEntry = form.get("file");
      if (fileEntry instanceof File) {
        fileName = fileEntry.name || fileName;
        fileBytes = new Uint8Array(await fileEntry.arrayBuffer());
      }
      const srcField = form.get("source");
      if (typeof srcField === "string" && srcField.trim()) {
        source = srcField.trim();
      }
    } else if (contentType.includes("application/json")) {
      const body = await req.json();
      if (typeof body?.fileName === "string" && body.fileName.trim()) {
        fileName = body.fileName.trim();
      }
      if (typeof body?.source === "string" && body.source.trim()) {
        source = body.source.trim();
      }
      if (typeof body?.fileBase64 === "string" && body.fileBase64.trim()) {
        const cleanB64 = body.fileBase64.replace(/^data:[^;]+;base64,/, "");
        const binStr = atob(cleanB64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        fileBytes = bytes;
      }
    }

    if (!fileBytes || fileBytes.byteLength === 0) {
      return new Response(
        JSON.stringify({ error: "validation_error", message: "Arquivo .xlsx é obrigatório." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (!fileName.toLowerCase().endsWith(".xlsx")) {
      return new Response(
        JSON.stringify({ error: "validation_error", message: "Envie um arquivo Excel no formato .xlsx." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (fileBytes.byteLength > MAX_FILE_BYTES) {
      return new Response(
        JSON.stringify({ error: "validation_error", message: "O arquivo excede o limite de 10 MB." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const fileSha256 = await computeSha256Hex(fileBytes);

    // 1. Verifica se o webhook do n8n já está configurado em internal_integration_secrets
    const { data: secretsRows } = await supabaseAdmin
      .from("internal_integration_secrets")
      .select("key_name, secret_value")
      .in("key_name", [
        "commercial_backlog_n8n_url",
        "commercial_backlog_n8n_secret",
        "commercial_backlog_n8n_header",
      ]);

    const secretsMap = Object.fromEntries(
      (secretsRows ?? []).map((r: { key_name: string; secret_value: string }) => [r.key_name, r.secret_value]),
    );

    const n8nUrl = (secretsMap["commercial_backlog_n8n_url"] || Deno.env.get("N8N_COMMERCIAL_BACKLOG_WEBHOOK_URL") || "").trim();
    const n8nSecret = (secretsMap["commercial_backlog_n8n_secret"] || Deno.env.get("SIPLAN_HUB_WEBHOOK_SECRET") || "").trim();
    const n8nHeaderName = (secretsMap["commercial_backlog_n8n_header"] || "x-webhook-secret").trim();

    if (n8nUrl && n8nSecret) {
      const forwardForm = new FormData();
      forwardForm.append(
        "file",
        new Blob([fileBytes.buffer as ArrayBuffer], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        fileName,
      );
      forwardForm.append("source", source);
      forwardForm.append("triggered_by", caller.id);

      const n8nResp = await fetch(n8nUrl, {
        method: "POST",
        headers: {
          [n8nHeaderName]: n8nSecret,
        },
        body: forwardForm,
      });

      const n8nText = await n8nResp.text();
      let n8nJson: Record<string, unknown> = {};
      try {
        n8nJson = JSON.parse(n8nText);
      } catch {
        n8nJson = { raw: n8nText.slice(0, 200) };
      }

      if (!n8nResp.ok) {
        return new Response(
          JSON.stringify({
            error: "n8n_sync_failed",
            message: sanitizeErrorMessage(n8nJson?.message || `Webhook n8n retornou HTTP ${n8nResp.status}.`),
          }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({
          ok: true,
          mode: "n8n_webhook",
          zeroStorage: true,
          fileSha256,
          ...n8nJson,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // 2. Modo Direto Zero-Storage na Edge Function (Dia 1 antes de configurar URL do n8n)
    const { data: ctxData, error: ctxError } = await supabaseAdmin.rpc("get_commercial_backlog_sync_context");
    if (ctxError) {
      throw new Error(`Falha ao carregar contexto do HUB: ${ctxError.message}`);
    }

    const zip = await JSZip.loadAsync(fileBytes);
    const { rows: volatileRows, sheetFound } = await parseOrionSheetFromZip({
      async readText(path: string) {
        const file = zip.file(path);
        return file ? await file.async("string") : null;
      },
    });

    const { entries, rowsRead } = buildZeroStorageBacklogEntries(volatileRows, (ctxData ?? {}) as SyncContext);

    const { data: applyResult, error: applyError } = await supabaseAdmin.rpc("apply_commercial_backlog_sync", {
      p_entries: entries,
      p_run: {
        source,
        file_sha256: fileSha256,
        triggered_by: caller.id,
        rows_read: rowsRead,
        status: "success",
      },
    });

    if (applyError) {
      throw new Error(`Falha ao persistir backlog sanitizado: ${applyError.message}`);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        mode: "edge_direct",
        sheetFound,
        zeroStorage: true,
        fileSha256,
        ...(applyResult as Record<string, unknown>),
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: "sync_failed",
        message: sanitizeErrorMessage(err),
      }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
