-- =============================================================================
-- Fase 1 — Reformulação Conversão, Homologação, Pendências e Motores
-- -----------------------------------------------------------------------------
-- 1. Desacoplamento: conversão não é mais promovida automaticamente para
--    in-progress quando Infra + Aderência terminam; limpeza da fila divergente;
--    remoção dos triggers n8n legados da conversion_queue.
-- 2. Novas tabelas: conversion_homologation_rounds, conversion_round_items,
--    conversion_artifacts + colunas novas em tabelas existentes.
-- 3. Roteamento: extra_cc_emails, guard em resolve_event_routing_recipients,
--    slug REG refinado e 4 regras de homologação.
-- 4. emit_conversion_event + fn_handle_conversion_dispatch (novo webhook) +
--    RPCs de homologação (create/assume/release/submit_verdict).
-- 5. RBAC (conversion_home:create), RLS endurecida, grants e changelog.
-- Migration idempotente: pode ser reaplicada sem efeito colateral.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. DESACOPLAMENTO E LIMPEZA
-- -----------------------------------------------------------------------------

-- 1.1 Triggers n8n legados da fila (substituídos por emit_conversion_event)
DROP TRIGGER IF EXISTS n8n_conversao_criada ON public.conversion_queue;
DROP TRIGGER IF EXISTS n8n_nova_homologacao_pendente ON public.conversion_queue;
DROP TRIGGER IF EXISTS n8n_parecer_homologacao ON public.conversion_queue;

-- 1.2 Sync projects -> fila (migration 20260930140000) não deve existir:
--     encerrar etapas/projeto nunca mexe na fila nem nas pendências.
DROP TRIGGER IF EXISTS trg_sync_conversion_queue_project_status ON public.projects;
DROP FUNCTION IF EXISTS public.sync_conversion_queue_project_status();

-- 1.3 BEFORE UPDATE de projects: remove só a promoção automática da conversão.
CREATE OR REPLACE FUNCTION public.fn_projects_before_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  -- Infra + Aderência concluídas: promove apenas a Preparação de Ambiente.
  -- (A conversão é iniciada manualmente; não há mais promoção automática.)
  IF NEW.infra_status = 'done' AND NEW.adherence_status = 'done'
     AND (OLD.infra_status != 'done' OR OLD.adherence_status != 'done') THEN
    IF NEW.environment_status = 'todo' THEN
      NEW.environment_status := 'in-progress';
      IF NEW.environment_start_date IS NULL THEN
        NEW.environment_start_date := CURRENT_DATE;
      END IF;
    END IF;
  END IF;

  -- Conversão alterada manualmente para in-progress: registra data de envio.
  IF NEW.conversion_status = 'in-progress' AND OLD.conversion_status != 'in-progress' THEN
    IF NEW.conversion_sent_at IS NULL THEN
      NEW.conversion_sent_at := CURRENT_DATE;
    END IF;
  END IF;

  -- Aderência 'todo' com data "Agendado Para" informada: inicia a etapa.
  IF NEW.adherence_status = 'todo' AND NEW.adherence_end_date IS NOT NULL
     AND (OLD.adherence_end_date IS NULL OR NEW.adherence_end_date != OLD.adherence_end_date) THEN
    NEW.adherence_status := 'in-progress';
    IF NEW.adherence_start_date IS NULL THEN
      NEW.adherence_start_date := CURRENT_DATE;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- 1.4 AFTER INSERT/UPDATE de projects: remove timeline morta da conversão e a
--     notificação duplicada de equipe (a notificação in-app agora vem do
--     notify_conversion_queue_lifecycle, roteada e deduplicada).
--     SECURITY DEFINER para o INSERT na fila não depender da RLS de quem edita
--     o projeto.
CREATE OR REPLACE FUNCTION public.fn_projects_after_insert_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_sent_by UUID := NULL;
  v_sent_by_name TEXT;
  v_exists BOOLEAN;
BEGIN
  v_sent_by_name := COALESCE(NEW.last_update_by, 'Sistema');

  IF TG_OP = 'UPDATE' THEN
    IF NEW.environment_status = 'in-progress' AND OLD.environment_status = 'todo'
       AND NEW.infra_status = 'done' AND NEW.adherence_status = 'done'
       AND (OLD.infra_status != 'done' OR OLD.adherence_status != 'done') THEN
      INSERT INTO public.timeline_events (project_id, type, author, message, timestamp, metadata)
      VALUES (
        NEW.id, 'status_change', v_sent_by_name,
        'Status de Ambiente alterado para in-progress', NOW(),
        jsonb_build_object('action', 'update', 'field', 'environment_status', 'value', 'in-progress')
      );
    END IF;
  END IF;

  IF (TG_OP = 'INSERT' AND NEW.conversion_status = 'in-progress') OR
     (TG_OP = 'UPDATE' AND NEW.conversion_status = 'in-progress' AND OLD.conversion_status != 'in-progress') THEN
    SELECT EXISTS(SELECT 1 FROM public.conversion_queue WHERE project_id = NEW.id) INTO v_exists;
    IF NOT v_exists THEN
      SELECT id INTO v_sent_by
      FROM public.profiles
      WHERE full_name = v_sent_by_name OR email = v_sent_by_name
      LIMIT 1;
      IF v_sent_by IS NULL THEN
        v_sent_by := auth.uid();
      END IF;

      INSERT INTO public.conversion_queue (project_id, sent_by, sent_by_name, sent_at, queue_status, priority)
      VALUES (NEW.id, v_sent_by, v_sent_by_name, NOW(), 'pending', 3)
      ON CONFLICT (project_id) DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- 1.5 Limpeza idempotente: projeto com conversão concluída => fila 'done'.
UPDATE public.conversion_queue q
SET queue_status = 'done',
    completed_at = COALESCE(q.completed_at, NOW()),
    updated_at = NOW()
FROM public.projects p
WHERE p.id = q.project_id
  AND p.conversion_status = 'done'
  AND q.queue_status IS DISTINCT FROM 'done';

-- -----------------------------------------------------------------------------
-- 2. NOVAS TABELAS E COLUNAS
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.conversion_homologation_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_id uuid NOT NULL REFERENCES public.conversion_queue(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  round_number integer NOT NULL CHECK (round_number >= 1),
  scope_label text NOT NULL DEFAULT 'Base Completa' CHECK (btrim(scope_label) <> ''),
  status text NOT NULL DEFAULT 'awaiting_homologation'
    CHECK (status IN ('awaiting_homologation', 'in_review', 'returned_issues', 'partially_approved', 'approved')),
  portal_url text CHECK (portal_url IS NULL OR portal_url ~* '^https?://'),
  legacy_system text,
  homologation_username text,
  homologation_password text,
  include_credentials_in_email boolean NOT NULL DEFAULT TRUE,
  ellevo_os_number text,
  delivery_notes text,
  assigned_analyst_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_analyst_name text,
  sent_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sent_by_name text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT NOW(),
  started_at timestamptz,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_by_name text,
  reviewed_at timestamptz,
  review_summary_html text,
  review_summary_text text,
  keep_environment_active boolean NOT NULL DEFAULT FALSE,
  approved_scope_notes text,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  CONSTRAINT conversion_homologation_rounds_queue_round_key UNIQUE (queue_id, round_number)
);

CREATE INDEX IF NOT EXISTS idx_conv_homolog_rounds_queue_round
  ON public.conversion_homologation_rounds (queue_id, round_number DESC);
CREATE INDEX IF NOT EXISTS idx_conv_homolog_rounds_project_sent
  ON public.conversion_homologation_rounds (project_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_conv_homolog_rounds_status_analyst
  ON public.conversion_homologation_rounds (status, assigned_analyst_id);

CREATE TABLE IF NOT EXISTS public.conversion_round_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id uuid NOT NULL REFERENCES public.conversion_homologation_rounds(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  routine_name text,
  description text NOT NULL CHECK (btrim(description) <> ''),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'fixed', 'validated')),
  evidence_urls text[] NOT NULL DEFAULT '{}'::text[],
  resolution_note text,
  resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_by_name text,
  resolved_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conv_round_items_round_created
  ON public.conversion_round_items (round_id, created_at);
CREATE INDEX IF NOT EXISTS idx_conv_round_items_project_status
  ON public.conversion_round_items (project_id, status);

CREATE TABLE IF NOT EXISTS public.conversion_artifacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id uuid REFERENCES public.conversion_homologation_rounds(id) ON DELETE CASCADE,
  issue_id uuid REFERENCES public.conversion_issues(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  kind text NOT NULL
    CHECK (kind IN ('legacy_backup_link', 'converted_base_link', 'inconsistencies_doc', 'evidence_link', 'other')),
  label text NOT NULL CHECK (btrim(label) <> ''),
  url text NOT NULL CHECK (url ~* '^https?://'),
  storage_path text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conv_artifacts_round ON public.conversion_artifacts (round_id);
CREATE INDEX IF NOT EXISTS idx_conv_artifacts_issue ON public.conversion_artifacts (issue_id);
CREATE INDEX IF NOT EXISTS idx_conv_artifacts_project_created
  ON public.conversion_artifacts (project_id, created_at DESC);

-- updated_at automático nas tabelas novas
CREATE OR REPLACE FUNCTION public.fn_conversion_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_conv_homolog_rounds_touch ON public.conversion_homologation_rounds;
CREATE TRIGGER trg_conv_homolog_rounds_touch
  BEFORE UPDATE ON public.conversion_homologation_rounds
  FOR EACH ROW EXECUTE FUNCTION public.fn_conversion_touch_updated_at();

DROP TRIGGER IF EXISTS trg_conv_round_items_touch ON public.conversion_round_items;
CREATE TRIGGER trg_conv_round_items_touch
  BEFORE UPDATE ON public.conversion_round_items
  FOR EACH ROW EXECUTE FUNCTION public.fn_conversion_touch_updated_at();

-- 2.1 conversion_queue
ALTER TABLE public.conversion_queue
  ADD COLUMN IF NOT EXISTS current_round_id uuid,
  ADD COLUMN IF NOT EXISTS current_round_number integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_homologation_scope text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversion_queue_current_round_id_fkey') THEN
    ALTER TABLE public.conversion_queue
      ADD CONSTRAINT conversion_queue_current_round_id_fkey
      FOREIGN KEY (current_round_id) REFERENCES public.conversion_homologation_rounds(id) ON DELETE SET NULL;
  END IF;
  UPDATE public.conversion_queue
  SET homologation_status = CASE
    WHEN homologation_status IN ('pending', 'in_review', 'approved', 'partially_approved', 'issues_found') THEN homologation_status
    WHEN homologation_status IN ('issues_reported', 'with_issues') THEN 'issues_found'
    ELSE 'pending'
  END
  WHERE homologation_status IS NOT NULL
    AND homologation_status NOT IN ('pending', 'in_review', 'approved', 'partially_approved', 'issues_found');

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversion_queue_homologation_status_check') THEN
    ALTER TABLE public.conversion_queue
      ADD CONSTRAINT conversion_queue_homologation_status_check
      CHECK (homologation_status IN ('pending', 'in_review', 'approved', 'partially_approved', 'issues_found'));
  END IF;
END $$;

-- 2.2 homologation_events
ALTER TABLE public.homologation_events
  ADD COLUMN IF NOT EXISTS queue_id uuid,
  ADD COLUMN IF NOT EXISTS round_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'homologation_events_queue_id_fkey') THEN
    ALTER TABLE public.homologation_events
      ADD CONSTRAINT homologation_events_queue_id_fkey
      FOREIGN KEY (queue_id) REFERENCES public.conversion_queue(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'homologation_events_round_id_fkey') THEN
    ALTER TABLE public.homologation_events
      ADD CONSTRAINT homologation_events_round_id_fkey
      FOREIGN KEY (round_id) REFERENCES public.conversion_homologation_rounds(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_homologation_events_project_ts
  ON public.homologation_events (project_id, "timestamp" DESC);

-- 2.3 conversion_issues
ALTER TABLE public.conversion_issues
  ADD COLUMN IF NOT EXISTS issue_kind text NOT NULL DEFAULT 'post_golive',
  ADD COLUMN IF NOT EXISTS queue_id uuid,
  ADD COLUMN IF NOT EXISTS round_id uuid,
  ADD COLUMN IF NOT EXISTS external_link text,
  ADD COLUMN IF NOT EXISTS assigned_to_name text,
  ADD COLUMN IF NOT EXISTS resolved_by_name text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversion_issues_issue_kind_check') THEN
    ALTER TABLE public.conversion_issues
      ADD CONSTRAINT conversion_issues_issue_kind_check
      CHECK (issue_kind IN ('post_golive', 'pending_leg', 'homologation_followup'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversion_issues_external_link_check') THEN
    ALTER TABLE public.conversion_issues
      ADD CONSTRAINT conversion_issues_external_link_check
      CHECK (external_link IS NULL OR external_link ~* '^https?://');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversion_issues_queue_id_fkey') THEN
    ALTER TABLE public.conversion_issues
      ADD CONSTRAINT conversion_issues_queue_id_fkey
      FOREIGN KEY (queue_id) REFERENCES public.conversion_queue(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversion_issues_round_id_fkey') THEN
    ALTER TABLE public.conversion_issues
      ADD CONSTRAINT conversion_issues_round_id_fkey
      FOREIGN KEY (round_id) REFERENCES public.conversion_homologation_rounds(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_conversion_issues_project_created
  ON public.conversion_issues (project_id, created_at DESC);

-- 2.4 conversion_posts
ALTER TABLE public.conversion_posts ADD COLUMN IF NOT EXISTS round_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversion_posts_round_id_fkey') THEN
    ALTER TABLE public.conversion_posts
      ADD CONSTRAINT conversion_posts_round_id_fkey
      FOREIGN KEY (round_id) REFERENCES public.conversion_homologation_rounds(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_conversion_posts_project_created
  ON public.conversion_posts (project_id, created_at DESC);

-- 2.5 conversion_engines
ALTER TABLE public.conversion_engines
  ADD COLUMN IF NOT EXISTS dev_responsible text,
  ADD COLUMN IF NOT EXISTS source_db_type text;

-- Ao excluir o último motor ligado à fila, limpa o status de motor da fila.
CREATE OR REPLACE FUNCTION public.fn_conversion_engines_after_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF OLD.queue_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.conversion_engines e WHERE e.queue_id = OLD.queue_id) THEN
    UPDATE public.conversion_queue
    SET engine_status = NULL,
        engine_notes = NULL,
        updated_at = NOW()
    WHERE id = OLD.queue_id;
  END IF;
  RETURN OLD;
END;
$function$;

DROP TRIGGER IF EXISTS trg_conversion_engines_after_delete ON public.conversion_engines;
CREATE TRIGGER trg_conversion_engines_after_delete
  AFTER DELETE ON public.conversion_engines
  FOR EACH ROW EXECUTE FUNCTION public.fn_conversion_engines_after_delete();

-- -----------------------------------------------------------------------------
-- 3. ROTEAMENTO
-- -----------------------------------------------------------------------------

ALTER TABLE public.notification_routing_rules
  ADD COLUMN IF NOT EXISTS extra_cc_emails text[] NOT NULL DEFAULT '{}'::text[];

CREATE OR REPLACE FUNCTION public.resolve_event_routing_recipients(
  p_event_key text,
  p_project_id uuid DEFAULT NULL::uuid,
  p_system_type text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_rule RECORD;
  v_proj_system_type TEXT := NULL;
  v_proj_leader TEXT := NULL;
  v_proj_impl_resp TEXT := NULL;
  v_proj_impl_resp_id UUID := NULL;
  v_proj_phase1_resp TEXT := NULL;
  v_proj_phase1_extra_resps TEXT[] := '{}'::text[];
  v_proj_phase2_resp TEXT := NULL;
  v_proj_infra_resp TEXT := NULL;
  v_proj_adherence_resp TEXT := NULL;
  v_proj_conversion_resp TEXT := NULL;
  v_proj_env_resp TEXT := NULL;
  v_proj_post_resp TEXT := NULL;
  v_dtc_author_id UUID := NULL;
  v_effective_system TEXT := NULL;
  v_system_slug TEXT := NULL;
  v_system_scoped_roles TEXT[] := ARRAY[
    'pos_implantacao',
    'lider_tecnico',
    'analista_sd',
    'product_manager',
    'produtos_dev',
    'implantador'
  ];
  v_inapp_user_ids UUID[];
  v_inapp_users JSONB;
  v_to_emails TEXT[];
  v_cc_emails TEXT[];
  v_all_emails TEXT[];
BEGIN
  -- Guard: chamada direta via API só para quem administra notificações.
  -- Triggers (pg_trigger_depth > 0), funções internas (app.internal_routing)
  -- e service role / cron (auth.uid() nulo) seguem liberados.
  IF COALESCE(current_setting('app.internal_routing', true), '') <> '1'
     AND pg_trigger_depth() = 0
     AND auth.uid() IS NOT NULL
     AND NOT public.has_permission(auth.uid(), 'admin_notifications', 'view')
     AND NOT EXISTS (
       SELECT 1 FROM public.profiles pr
       WHERE pr.id = auth.uid() AND pr.role = 'admin' AND pr.is_active = TRUE
     ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_rule
  FROM public.notification_routing_rules
  WHERE event_key = p_event_key
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'is_active', FALSE,
      'event_key', p_event_key,
      'system_type', p_system_type,
      'system_slug', NULL,
      'inapp_user_ids', '[]'::jsonb,
      'inapp_users', '[]'::jsonb,
      'to_emails', '[]'::jsonb,
      'cc_emails', '[]'::jsonb,
      'all_emails', '[]'::jsonb
    );
  END IF;

  IF p_project_id IS NOT NULL THEN
    SELECT
      p.system_type,
      p.project_leader,
      p.implementation_responsible,
      p.implementation_responsible_id,
      p.implementation_phase1->>'responsible',
      COALESCE(
        (
          SELECT array_agg(DISTINCT btrim(elem->>'responsible'))
          FROM jsonb_array_elements(COALESCE(p.implementation_phase1->'additionalResponsibles', '[]'::jsonb)) elem
          WHERE NULLIF(btrim(elem->>'responsible'), '') IS NOT NULL
        ),
        '{}'::text[]
      ),
      p.implementation_phase2->>'responsible',
      p.infra_responsible,
      p.adherence_responsible,
      p.conversion_responsible,
      p.environment_responsible,
      p.post_responsible
    INTO
      v_proj_system_type,
      v_proj_leader,
      v_proj_impl_resp,
      v_proj_impl_resp_id,
      v_proj_phase1_resp,
      v_proj_phase1_extra_resps,
      v_proj_phase2_resp,
      v_proj_infra_resp,
      v_proj_adherence_resp,
      v_proj_conversion_resp,
      v_proj_env_resp,
      v_proj_post_resp
    FROM public.projects p
    WHERE p.id = p_project_id
    LIMIT 1;

    IF p_event_key = 'dtc_completed' THEN
      SELECT COALESCE(t.submitted_by, t.updated_by)
      INTO v_dtc_author_id
      FROM public.project_knowledge_transitions t
      WHERE t.project_id = p_project_id
      LIMIT 1;
    END IF;
  END IF;

  v_effective_system := COALESCE(NULLIF(btrim(p_system_type), ''), v_proj_system_type);

  IF v_effective_system IS NOT NULL THEN
    IF v_effective_system ILIKE '%Orion TN%' OR v_effective_system ILIKE '%Modelos TN%' OR v_effective_system ILIKE '%Tabnot%' THEN
      v_system_slug := 'orion-tn';
    ELSIF v_effective_system ILIKE '%Orion PRO%' OR v_effective_system ILIKE '%Protesto%' THEN
      v_system_slug := 'orion-pro';
    ELSIF v_effective_system ILIKE '%Orion REG%' OR v_effective_system ~* '(^|[^a-z])REG([^a-z]|$)' THEN
      v_system_slug := 'orion-reg';
    ELSE
      SELECT s.slug INTO v_system_slug
      FROM public.operational_systems s
      WHERE s.is_active = TRUE
        AND (lower(s.slug) = lower(btrim(v_effective_system)) OR lower(s.name) = lower(btrim(v_effective_system)))
      LIMIT 1;
    END IF;
  END IF;

  WITH active_profiles AS (
    SELECT p.id, p.full_name, p.email, p.role, p.team, COALESCE(p.teams, '{}'::text[]) AS teams
    FROM public.profiles p
    WHERE p.is_active = TRUE
      AND COALESCE(p.role, '') <> 'Sem acesso'
      AND p.email IS NOT NULL
      AND btrim(p.email) <> ''
  ),
  active_vacations AS (
    SELECT DISTINCT iv.user_id, lower(btrim(iv.implantador_name)) AS name_norm
    FROM public.implantador_vacations iv
    WHERE CURRENT_DATE BETWEEN iv.start_date AND iv.end_date
  ),
  user_roles AS (
    SELECT uor.user_id, array_agg(DISTINCT r.slug) AS role_slugs
    FROM public.user_operational_roles uor
    JOIN public.operational_roles r ON r.id = uor.role_id AND r.is_active = TRUE
    GROUP BY uor.user_id
  ),
  user_systems AS (
    SELECT uos.user_id, array_agg(DISTINCT s.slug) AS system_slugs
    FROM public.user_operational_systems uos
    JOIN public.operational_systems s ON s.id = uos.system_id AND s.is_active = TRUE
    GROUP BY uos.user_id
  ),
  matched_inapp AS (
    SELECT ap.id, ap.full_name, ap.email, 'Papel operacional'::text AS reason
    FROM active_profiles ap
    JOIN user_roles ur ON ur.user_id = ap.id
    LEFT JOIN user_systems us ON us.user_id = ap.id
    WHERE EXISTS (
      SELECT 1 FROM unnest(COALESCE(v_rule.inapp_role_slugs, '{}'::text[])) AS req_role
      WHERE req_role = ANY(ur.role_slugs)
        AND (
          NOT v_rule.filter_by_project_system
          OR v_system_slug IS NULL
          OR NOT (req_role = ANY(v_system_scoped_roles))
          OR v_system_slug = ANY(COALESCE(us.system_slugs, '{}'::text[]))
        )
    )
    UNION ALL
    SELECT ap.id, ap.full_name, ap.email, 'Equipe'::text AS reason
    FROM active_profiles ap
    WHERE cardinality(COALESCE(v_rule.inapp_teams, '{}'::text[])) > 0
      AND (ap.team = ANY(v_rule.inapp_teams) OR ap.teams && v_rule.inapp_teams)
    UNION ALL
    SELECT ap.id, ap.full_name, ap.email, 'Admin'::text AS reason
    FROM active_profiles ap
    WHERE v_rule.include_admins_inapp = TRUE AND ap.role = 'admin'
    UNION ALL
    SELECT ap.id, ap.full_name, ap.email, 'Implantador do projeto'::text AS reason
    FROM active_profiles ap
    WHERE v_rule.include_project_implementer = TRUE AND p_project_id IS NOT NULL
      AND (
        (v_proj_impl_resp_id IS NOT NULL AND ap.id = v_proj_impl_resp_id)
        OR (NULLIF(btrim(v_proj_phase1_resp), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_phase1_resp) || '%')
        OR (NULLIF(btrim(v_proj_impl_resp), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_impl_resp) || '%')
        OR (NULLIF(btrim(v_proj_leader), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_leader) || '%')
        OR (NULLIF(btrim(v_proj_phase2_resp), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_phase2_resp) || '%')
        OR EXISTS (
          SELECT 1 FROM unnest(COALESCE(v_proj_phase1_extra_resps, '{}'::text[])) er
          WHERE NULLIF(btrim(er), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(er) || '%'
        )
        OR (p_event_key = 'dtc_completed' AND v_dtc_author_id IS NOT NULL AND ap.id = v_dtc_author_id)
      )
    UNION ALL
    SELECT ap.id, ap.full_name, ap.email, 'Responsável da etapa'::text AS reason
    FROM active_profiles ap
    WHERE v_rule.include_stage_responsible = TRUE AND p_project_id IS NOT NULL
      AND (
        (v_rule.stage = 'infra' AND NULLIF(btrim(v_proj_infra_resp), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_infra_resp) || '%')
        OR (v_rule.stage = 'adherence' AND NULLIF(btrim(v_proj_adherence_resp), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_adherence_resp) || '%')
        OR (v_rule.stage = 'conversion' AND NULLIF(btrim(v_proj_conversion_resp), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_conversion_resp) || '%')
        OR (v_rule.stage = 'environment' AND NULLIF(btrim(v_proj_env_resp), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_env_resp) || '%')
        OR (v_rule.stage = 'post' AND NULLIF(btrim(v_proj_post_resp), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_post_resp) || '%')
      )
  ),
  dedup_inapp AS (
    SELECT m.id, m.full_name, m.email,
      string_agg(DISTINCT m.reason, ', ' ORDER BY m.reason) AS reason,
      EXISTS (SELECT 1 FROM active_vacations av WHERE av.user_id = m.id OR av.name_norm = lower(btrim(m.full_name))) AS on_vacation
    FROM matched_inapp m
    GROUP BY m.id, m.full_name, m.email
  ),
  matched_to_emails AS (
    SELECT ap.email FROM active_profiles ap
    JOIN user_roles ur ON ur.user_id = ap.id
    LEFT JOIN user_systems us ON us.user_id = ap.id
    WHERE EXISTS (
      SELECT 1 FROM unnest(COALESCE(v_rule.email_to_role_slugs, '{}'::text[])) AS req_role
      WHERE req_role = ANY(ur.role_slugs)
        AND (
          NOT v_rule.filter_by_project_system
          OR v_system_slug IS NULL
          OR NOT (req_role = ANY(v_system_scoped_roles))
          OR v_system_slug = ANY(COALESCE(us.system_slugs, '{}'::text[]))
        )
    )
    UNION ALL
    SELECT ap.email FROM active_profiles ap
    WHERE v_rule.include_project_implementer = TRUE AND p_project_id IS NOT NULL
      AND (
        (v_proj_impl_resp_id IS NOT NULL AND ap.id = v_proj_impl_resp_id)
        OR (NULLIF(btrim(v_proj_phase1_resp), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_phase1_resp) || '%')
        OR (NULLIF(btrim(v_proj_impl_resp), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_impl_resp) || '%')
        OR (NULLIF(btrim(v_proj_leader), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_leader) || '%')
        OR (NULLIF(btrim(v_proj_phase2_resp), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_phase2_resp) || '%')
        OR EXISTS (
          SELECT 1 FROM unnest(COALESCE(v_proj_phase1_extra_resps, '{}'::text[])) er
          WHERE NULLIF(btrim(er), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(er) || '%'
        )
        OR (p_event_key = 'dtc_completed' AND v_dtc_author_id IS NOT NULL AND ap.id = v_dtc_author_id)
      )
    UNION ALL
    SELECT btrim(e) AS email FROM unnest(COALESCE(v_rule.extra_emails, '{}'::text[])) AS e
    WHERE e IS NOT NULL AND btrim(e) <> ''
  ),
  matched_cc_emails AS (
    SELECT ap.email FROM active_profiles ap
    JOIN user_roles ur ON ur.user_id = ap.id
    LEFT JOIN user_systems us ON us.user_id = ap.id
    WHERE EXISTS (
      SELECT 1 FROM unnest(COALESCE(v_rule.email_cc_role_slugs, '{}'::text[])) AS req_role
      WHERE req_role = ANY(ur.role_slugs)
        AND (
          NOT v_rule.filter_by_project_system
          OR v_system_slug IS NULL
          OR NOT (req_role = ANY(v_system_scoped_roles))
          OR v_system_slug = ANY(COALESCE(us.system_slugs, '{}'::text[]))
        )
    )
    UNION ALL
    SELECT ap.email FROM active_profiles ap
    WHERE p_event_key = 'dtc_completed'
      AND v_rule.include_stage_responsible = TRUE
      AND p_project_id IS NOT NULL
      AND (
        (NULLIF(btrim(v_proj_infra_resp), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_infra_resp) || '%')
        OR (NULLIF(btrim(v_proj_env_resp), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_env_resp) || '%')
        OR (NULLIF(btrim(v_proj_conversion_resp), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_conversion_resp) || '%')
        OR (NULLIF(btrim(v_proj_post_resp), '') IS NOT NULL AND ap.full_name ILIKE '%' || btrim(v_proj_post_resp) || '%')
      )
    UNION ALL
    SELECT btrim(e) AS email FROM unnest(COALESCE(v_rule.extra_cc_emails, '{}'::text[])) AS e
    WHERE e IS NOT NULL AND btrim(e) <> ''
  )
  SELECT
    COALESCE((SELECT array_agg(d.id ORDER BY d.full_name) FROM dedup_inapp d), '{}'::uuid[]),
    COALESCE((SELECT jsonb_agg(jsonb_build_object('id', d.id, 'full_name', d.full_name, 'email', d.email, 'reason', d.reason, 'on_vacation', d.on_vacation) ORDER BY d.full_name) FROM dedup_inapp d), '[]'::jsonb),
    COALESCE((SELECT array_agg(DISTINCT lower(btrim(t.email)) ORDER BY lower(btrim(t.email))) FROM matched_to_emails t), '{}'::text[]),
    COALESCE((SELECT array_agg(DISTINCT lower(btrim(c.email)) ORDER BY lower(btrim(c.email))) FROM matched_cc_emails c WHERE lower(btrim(c.email)) NOT IN (SELECT lower(btrim(t2.email)) FROM matched_to_emails t2)), '{}'::text[])
  INTO v_inapp_user_ids, v_inapp_users, v_to_emails, v_cc_emails;

  SELECT COALESCE(array_agg(DISTINCT e ORDER BY e), '{}'::text[])
  INTO v_all_emails
  FROM unnest(COALESCE(v_to_emails, '{}'::text[]) || COALESCE(v_cc_emails, '{}'::text[])) AS e
  WHERE e IS NOT NULL AND btrim(e) <> '';

  RETURN jsonb_build_object(
    'is_active', v_rule.is_active,
    'event_key', v_rule.event_key,
    'system_type', v_effective_system,
    'system_slug', v_system_slug,
    'inapp_user_ids', to_jsonb(COALESCE(v_inapp_user_ids, '{}'::uuid[])),
    'inapp_users', COALESCE(v_inapp_users, '[]'::jsonb),
    'to_emails', to_jsonb(COALESCE(v_to_emails, '{}'::text[])),
    'cc_emails', to_jsonb(COALESCE(v_cc_emails, '{}'::text[])),
    'all_emails', to_jsonb(COALESCE(v_all_emails, '{}'::text[]))
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.resolve_event_routing_recipients(text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_event_routing_recipients(text, uuid, text) TO authenticated, service_role;

-- 3.1 Regras de roteamento dos eventos de homologação (diretoria nunca em CC)
INSERT INTO public.notification_routing_rules (
  event_key, event_label, description, stage, is_active, filter_by_project_system,
  inapp_role_slugs, inapp_teams, email_to_role_slugs, email_cc_role_slugs,
  include_project_implementer, include_stage_responsible, include_admins_inapp,
  extra_emails, extra_cc_emails, updated_at
) VALUES
  (
    'conversion_homologation_sent', 'Conversão enviada para homologação',
    'Primeira rodada de homologação de base convertida enviada ao implantador.',
    'conversion', TRUE, TRUE,
    ARRAY['implantador', 'conversao', 'gestao_agendas', 'implantacao_bko'], '{}'::text[],
    ARRAY['implantador'], ARRAY['conversao', 'gestao_agendas', 'implantacao_bko'],
    TRUE, FALSE, TRUE,
    '{}'::text[], ARRAY['marcos.ortiz@siplan.com.br'], NOW()
  ),
  (
    'conversion_homologation_issues', 'Homologação de conversão com pendências',
    'Implantador devolveu a rodada com pendências ou aprovou parcialmente.',
    'conversion', TRUE, TRUE,
    ARRAY['conversao', 'implantacao_bko'], '{}'::text[],
    ARRAY['conversao'], ARRAY['implantador', 'implantacao_bko'],
    TRUE, TRUE, TRUE,
    '{}'::text[], ARRAY['marcos.ortiz@siplan.com.br'], NOW()
  ),
  (
    'conversion_homologation_resent', 'Conversão reenviada para homologação',
    'Nova rodada de homologação após correção de pendências.',
    'conversion', TRUE, TRUE,
    ARRAY['implantador', 'conversao', 'implantacao_bko'], '{}'::text[],
    ARRAY['implantador'], ARRAY['conversao', 'implantacao_bko'],
    TRUE, FALSE, FALSE,
    '{}'::text[], '{}'::text[], NOW()
  ),
  (
    'conversion_homologation_approved', 'Conversão homologada',
    'Implantador aprovou a base convertida.',
    'conversion', TRUE, TRUE,
    ARRAY['conversao', 'gestao_agendas', 'implantacao_bko'], '{}'::text[],
    ARRAY['conversao', 'gestao_agendas', 'implantacao_bko'], ARRAY['implantador'],
    TRUE, TRUE, TRUE,
    '{}'::text[], ARRAY['marcos.ortiz@siplan.com.br'], NOW()
  )
ON CONFLICT (event_key) DO UPDATE SET
  event_label = EXCLUDED.event_label,
  description = EXCLUDED.description,
  stage = EXCLUDED.stage,
  is_active = EXCLUDED.is_active,
  filter_by_project_system = EXCLUDED.filter_by_project_system,
  inapp_role_slugs = EXCLUDED.inapp_role_slugs,
  inapp_teams = EXCLUDED.inapp_teams,
  email_to_role_slugs = EXCLUDED.email_to_role_slugs,
  email_cc_role_slugs = EXCLUDED.email_cc_role_slugs,
  include_project_implementer = EXCLUDED.include_project_implementer,
  include_stage_responsible = EXCLUDED.include_stage_responsible,
  include_admins_inapp = EXCLUDED.include_admins_inapp,
  extra_emails = EXCLUDED.extra_emails,
  extra_cc_emails = EXCLUDED.extra_cc_emails,
  updated_at = NOW();

-- 3.2 Ciclo de vida da fila: sem nomes fixos, sem bloco morto de homologação,
--     no máximo 1 notificação in-app por destinatário.
CREATE OR REPLACE FUNCTION public.notify_conversion_queue_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_client_name TEXT;
  v_source_system TEXT;
  v_impl_id UUID;
  v_routing JSONB;
  v_recipients UUID[] := '{}'::uuid[];
  v_priority TEXT;
BEGIN
  IF NEW.project_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NOT (
    TG_OP = 'INSERT'
    OR (TG_OP = 'UPDATE' AND NEW.assigned_to IS NOT NULL AND NEW.assigned_to IS DISTINCT FROM OLD.assigned_to)
  ) THEN
    RETURN NEW;
  END IF;

  SELECT p.client_name, NULLIF(btrim(p.conversion_source_system), ''), p.implementation_responsible_id
  INTO v_client_name, v_source_system, v_impl_id
  FROM public.projects p
  WHERE p.id = NEW.project_id;

  v_client_name := COALESCE(v_client_name, 'Cliente');
  v_source_system := COALESCE(v_source_system, 'Não informado');

  PERFORM set_config('app.internal_routing', '1', true);
  v_routing := public.resolve_event_routing_recipients('conversion_started', NEW.project_id, NULL);
  PERFORM set_config('app.internal_routing', '', true);

  IF COALESCE((v_routing->>'is_active')::boolean, FALSE) THEN
    SELECT COALESCE(array_agg(DISTINCT val::uuid), '{}'::uuid[])
    INTO v_recipients
    FROM jsonb_array_elements_text(COALESCE(v_routing->'inapp_user_ids', '[]'::jsonb)) val;
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_priority := CASE
      WHEN NEW.priority <= 1 THEN 'urgent'
      WHEN NEW.priority = 2 THEN 'high'
      ELSE 'normal'
    END;

    INSERT INTO public.notifications (user_id, project_id, type, title, message, action_url, category, priority, stage)
    SELECT DISTINCT r, NEW.project_id, 'new_demand',
      'Nova Conversão na Fila: ' || v_client_name,
      'O cliente ' || v_client_name || ' foi enviado para a Fila de Conversão (Origem: ' || v_source_system || ').',
      '/conversion/atividades', 'operational', v_priority, 'conversion'
    FROM unnest(v_recipients) r
    WHERE r IS NOT NULL;
  ELSE
    IF v_impl_id IS NOT NULL THEN
      v_recipients := array_append(v_recipients, v_impl_id);
    END IF;

    INSERT INTO public.notifications (user_id, project_id, type, title, message, action_url, category, priority, stage)
    SELECT DISTINCT r, NEW.project_id, 'assignment',
      'Conversão Assumida: ' || v_client_name,
      COALESCE(NEW.assigned_to_name, 'Um analista') || ' assumiu a conversão do cliente ' || v_client_name
        || ' (Origem: ' || v_source_system || ').',
      '/conversion/atividades', 'operational', 'normal', 'conversion'
    FROM unnest(v_recipients) r
    WHERE r IS NOT NULL AND r IS DISTINCT FROM NEW.assigned_to;
  END IF;

  RETURN NEW;
END;
$function$;

-- -----------------------------------------------------------------------------
-- 4. EVENTOS, DISPATCH E RPCs
-- -----------------------------------------------------------------------------

-- 4.1 Dispatch do início da conversão (somente e-mail via n8n)
CREATE OR REPLACE FUNCTION public.fn_handle_conversion_dispatch()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_already_dispatched BOOLEAN := FALSE;
  v_routing JSONB;
  v_to_emails TEXT[];
  v_cc_emails TEXT[];
  v_all_emails TEXT[];
  v_payload JSONB;
  v_headers JSONB := '{"Content-Type": "application/json"}'::jsonb;
  v_secret TEXT;
  v_url CONSTANT TEXT := 'http://n8n.siplan.com.br:5678/webhook/conversion-started';
BEGIN
  IF NEW.conversion_status = 'in-progress' AND (OLD.conversion_status IS DISTINCT FROM 'in-progress') THEN
    IF OLD.conversion_dispatched_at IS NOT NULL OR NEW.conversion_dispatched_at IS NOT NULL
       OR OLD.conversion_dispatch_done = TRUE OR OLD.conversion_status = 'done' THEN
      v_already_dispatched := TRUE;
    END IF;
    IF NOT v_already_dispatched THEN
      SELECT EXISTS (
        SELECT 1 FROM public.automation_dispatches
        WHERE LOWER(TRIM(client_name)) = LOWER(TRIM(NEW.client_name))
          AND LOWER(TRIM(system_type)) = LOWER(TRIM(NEW.system_type))
          AND automation_type = 'conversao_dados'
      ) INTO v_already_dispatched;
    END IF;
    IF v_already_dispatched THEN
      NEW.conversion_dispatched_at := COALESCE(OLD.conversion_dispatched_at, NEW.conversion_dispatched_at, now());
      NEW.conversion_dispatch_done := TRUE;
      RETURN NEW;
    END IF;

    PERFORM set_config('app.internal_routing', '1', true);
    v_routing := public.resolve_event_routing_recipients('conversion_started', NEW.id, NEW.system_type);
    PERFORM set_config('app.internal_routing', '', true);
    IF COALESCE((v_routing->>'is_active')::boolean, TRUE) = FALSE THEN
      RETURN NEW;
    END IF;

    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_to_emails
    FROM jsonb_array_elements_text(COALESCE(v_routing->'to_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_cc_emails
    FROM jsonb_array_elements_text(COALESCE(v_routing->'cc_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_all_emails
    FROM jsonb_array_elements_text(COALESCE(v_routing->'all_emails', '[]'::jsonb)) val;

    NEW.conversion_dispatched_at := now();
    NEW.conversion_dispatch_done := TRUE;
    NEW.conversion_dispatched_by := COALESCE(NEW.last_update_by, 'Sistema');

    BEGIN
      INSERT INTO public.automation_dispatches (
        project_id, client_name, system_type, ticket_number, automation_type,
        dispatched_at, dispatched_by, recipients, metadata
      ) VALUES (
        NEW.id, COALESCE(NEW.client_name, 'Cliente'), COALESCE(NEW.system_type, 'Sistema'),
        COALESCE(NEW.ticket_number, ''), 'conversao_dados', now(), COALESCE(NEW.last_update_by, 'Sistema'),
        v_all_emails,
        jsonb_build_object('source', 'trigger_first_start', 'event_key', 'conversion_started',
                           'to_emails', v_to_emails, 'cc_emails', v_cc_emails)
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Falha auditoria conversao_dados: %', SQLERRM;
    END;

    v_payload := jsonb_build_object(
      'event_key', 'conversion_started',
      'project_id', NEW.id,
      'client_name', NEW.client_name,
      'ticket_number', NEW.ticket_number,
      'system_type', NEW.system_type,
      'legacy_system', NEW.legacy_system,
      'priority', NEW.priority,
      'deployment_start_date', COALESCE(NEW.implementation_start_date::date, NEW.start_date_actual),
      'dispatched_by', NEW.conversion_dispatched_by,
      'hub_url', 'https://hub.siplan.com.br/conversion/atividades?projectId=' || NEW.id::text,
      'to_emails', to_jsonb(v_to_emails),
      'cc_emails', to_jsonb(v_cc_emails),
      'recipients', to_jsonb(v_all_emails)
    );

    BEGIN
      SELECT ds.decrypted_secret INTO v_secret
      FROM vault.decrypted_secrets ds
      WHERE ds.name = 'n8n_hub_webhook_secret'
      LIMIT 1;
    EXCEPTION WHEN OTHERS THEN
      v_secret := NULL;
    END;
    IF NULLIF(btrim(v_secret), '') IS NOT NULL THEN
      v_headers := v_headers || jsonb_build_object('x-webhook-secret', v_secret);
    END IF;

    BEGIN
      PERFORM net.http_post(
        url := v_url,
        body := v_payload,
        params := '{}'::jsonb,
        headers := v_headers,
        timeout_milliseconds := 5000
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Falha webhook conversion-started: %', SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$function$;

-- 4.2 Emissor único dos eventos de homologação (in-app + auditoria + e-mail)
CREATE OR REPLACE FUNCTION public.emit_conversion_event(p_round_id uuid, p_event_key text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_round public.conversion_homologation_rounds%ROWTYPE;
  v_queue public.conversion_queue%ROWTYPE;
  v_proj RECORD;
  v_routing JSONB;
  v_to TEXT[] := '{}'::text[];
  v_cc TEXT[] := '{}'::text[];
  v_all TEXT[] := '{}'::text[];
  v_inapp UUID[] := '{}'::uuid[];
  v_email TEXT;
  v_items JSONB;
  v_artifacts JSONB;
  v_performed_by TEXT;
  v_verdict TEXT;
  v_title TEXT;
  v_message TEXT;
  v_action_url TEXT;
  v_priority TEXT := 'normal';
  v_notified INTEGER := 0;
  v_payload JSONB;
  v_headers JSONB := '{"Content-Type": "application/json"}'::jsonb;
  v_secret TEXT;
  v_hub CONSTANT TEXT := 'https://hub.siplan.com.br';
  v_url CONSTANT TEXT := 'http://n8n.siplan.com.br:5678/webhook/conversion-homologation-event';
BEGIN
  IF p_event_key NOT IN (
    'conversion_homologation_sent', 'conversion_homologation_resent',
    'conversion_homologation_issues', 'conversion_homologation_approved'
  ) THEN
    RAISE EXCEPTION 'invalid_event_key: %', p_event_key USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_round FROM public.conversion_homologation_rounds WHERE id = p_round_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'round_not_found' USING ERRCODE = 'P0002';
  END IF;
  SELECT * INTO v_queue FROM public.conversion_queue WHERE id = v_round.queue_id;
  SELECT p.id, p.client_name, p.ticket_number, p.system_type,
         COALESCE(NULLIF(btrim(v_round.legacy_system), ''), p.legacy_system) AS legacy_system,
         COALESCE(p.implementation_start_date::date, p.start_date_actual) AS deployment_start_date
  INTO v_proj
  FROM public.projects p
  WHERE p.id = v_round.project_id;

  -- Dedupe: um disparo por (evento, rodada)
  IF EXISTS (
    SELECT 1 FROM public.automation_dispatches d
    WHERE d.automation_type = p_event_key
      AND d.metadata->>'round_id' = p_round_id::text
  ) THEN
    RETURN jsonb_build_object('dispatched', FALSE, 'reason', 'already_dispatched',
                              'event_key', p_event_key, 'round_id', p_round_id);
  END IF;

  PERFORM set_config('app.internal_routing', '1', true);
  v_routing := public.resolve_event_routing_recipients(p_event_key, v_round.project_id, NULL);
  PERFORM set_config('app.internal_routing', '', true);

  IF NOT COALESCE((v_routing->>'is_active')::boolean, FALSE) THEN
    RETURN jsonb_build_object('dispatched', FALSE, 'reason', 'rule_inactive',
                              'event_key', p_event_key, 'round_id', p_round_id);
  END IF;

  SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_to
  FROM jsonb_array_elements_text(COALESCE(v_routing->'to_emails', '[]'::jsonb)) val;
  SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_cc
  FROM jsonb_array_elements_text(COALESCE(v_routing->'cc_emails', '[]'::jsonb)) val;
  SELECT COALESCE(array_agg(val::uuid), '{}'::uuid[]) INTO v_inapp
  FROM jsonb_array_elements_text(COALESCE(v_routing->'inapp_user_ids', '[]'::jsonb)) val;

  IF p_event_key IN ('conversion_homologation_sent', 'conversion_homologation_resent')
     AND v_round.assigned_analyst_id IS NOT NULL THEN
    -- Analista designado vira o TO; sem analista, os implantadores do sistema seguem no TO.
    SELECT lower(btrim(pr.email)) INTO v_email
    FROM public.profiles pr
    WHERE pr.id = v_round.assigned_analyst_id
      AND pr.is_active = TRUE
      AND COALESCE(btrim(pr.email), '') <> '';
    IF v_email IS NOT NULL THEN
      v_to := ARRAY[v_email];
      v_inapp := array_append(v_inapp, v_round.assigned_analyst_id);
    END IF;
  ELSIF p_event_key = 'conversion_homologation_issues' AND v_queue.assigned_to IS NOT NULL THEN
    -- Analista de conversão da fila sempre no TO das pendências.
    SELECT lower(btrim(pr.email)) INTO v_email
    FROM public.profiles pr
    WHERE pr.id = v_queue.assigned_to
      AND pr.is_active = TRUE
      AND COALESCE(btrim(pr.email), '') <> '';
    IF v_email IS NOT NULL THEN
      IF NOT (v_email = ANY(v_to)) THEN
        v_to := array_append(v_to, v_email);
      END IF;
      v_inapp := array_append(v_inapp, v_queue.assigned_to);
    END IF;
  END IF;

  SELECT COALESCE(array_agg(DISTINCT c ORDER BY c), '{}'::text[]) INTO v_cc
  FROM unnest(v_cc) c
  WHERE c IS NOT NULL AND btrim(c) <> '' AND NOT (c = ANY(v_to));
  SELECT COALESCE(array_agg(DISTINCT t ORDER BY t), '{}'::text[]) INTO v_to
  FROM unnest(v_to) t
  WHERE t IS NOT NULL AND btrim(t) <> '';
  SELECT COALESCE(array_agg(DISTINCT e ORDER BY e), '{}'::text[]) INTO v_all
  FROM unnest(v_to || v_cc) e;

  -- Itens: os desta rodada + os ainda não validados de rodadas anteriores
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'id', i.id,
           'round_number', r.round_number,
           'routine_name', i.routine_name,
           'description', i.description,
           'status', i.status,
           'evidence_urls', to_jsonb(i.evidence_urls),
           'resolution_note', i.resolution_note,
           'resolved_by_name', i.resolved_by_name
         ) ORDER BY r.round_number, i.created_at), '[]'::jsonb)
  INTO v_items
  FROM public.conversion_round_items i
  JOIN public.conversion_homologation_rounds r ON r.id = i.round_id
  WHERE r.queue_id = v_round.queue_id
    AND (i.round_id = p_round_id OR i.status <> 'validated');

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'id', a.id, 'kind', a.kind, 'label', a.label, 'url', a.url,
           'created_by_name', a.created_by_name
         ) ORDER BY a.created_at), '[]'::jsonb)
  INTO v_artifacts
  FROM public.conversion_artifacts a
  WHERE a.round_id = p_round_id;

  IF p_event_key IN ('conversion_homologation_sent', 'conversion_homologation_resent') THEN
    v_performed_by := v_round.sent_by_name;
    v_verdict := NULL;
    v_action_url := '/implantadores/homologation?projectId=' || v_round.project_id::text;
  ELSE
    v_performed_by := COALESCE(v_round.reviewed_by_name, v_round.assigned_analyst_name);
    v_verdict := CASE v_round.status
      WHEN 'approved' THEN 'approved'
      WHEN 'partially_approved' THEN 'partially_approved'
      WHEN 'returned_issues' THEN 'issues_found'
      ELSE NULL
    END;
    v_action_url := '/conversion/atividades?projectId=' || v_round.project_id::text;
  END IF;

  CASE p_event_key
    WHEN 'conversion_homologation_sent' THEN
      v_title := 'Conversão pronta para homologação: ' || COALESCE(v_proj.client_name, 'Cliente');
      v_message := COALESCE(v_round.sent_by_name, 'Conversão') || ' enviou a rodada ' || v_round.round_number
        || ' (' || v_round.scope_label || ') para homologação.';
    WHEN 'conversion_homologation_resent' THEN
      v_title := 'Conversão reenviada para homologação: ' || COALESCE(v_proj.client_name, 'Cliente');
      v_message := COALESCE(v_round.sent_by_name, 'Conversão') || ' reenviou a base (rodada ' || v_round.round_number
        || ', ' || v_round.scope_label || ') após correção das pendências.';
    WHEN 'conversion_homologation_issues' THEN
      v_priority := 'high';
      v_title := 'Homologação com pendências: ' || COALESCE(v_proj.client_name, 'Cliente');
      v_message := COALESCE(v_performed_by, 'O implantador') || ' devolveu a rodada ' || v_round.round_number
        || CASE WHEN v_verdict = 'partially_approved' THEN ' com aprovação parcial.' ELSE ' com pendências.' END;
    ELSE
      v_title := 'Conversão homologada: ' || COALESCE(v_proj.client_name, 'Cliente');
      v_message := COALESCE(v_performed_by, 'O implantador') || ' aprovou a rodada ' || v_round.round_number
        || ' (' || v_round.scope_label || ').';
  END CASE;

  -- In-app: 1 por usuário, sem notificar quem executou a ação
  INSERT INTO public.notifications (user_id, project_id, type, title, message, action_url, category, priority, stage)
  SELECT DISTINCT u, v_round.project_id, p_event_key, v_title, v_message, v_action_url,
         'operational', v_priority, 'conversion'
  FROM unnest(v_inapp) u
  WHERE u IS NOT NULL
    AND u IS DISTINCT FROM auth.uid();
  GET DIAGNOSTICS v_notified = ROW_COUNT;

  -- Auditoria + dedupe (sem senha)
  INSERT INTO public.automation_dispatches (
    project_id, client_name, system_type, ticket_number, automation_type,
    dispatched_at, dispatched_by, channel, recipients, metadata
  ) VALUES (
    v_round.project_id, COALESCE(v_proj.client_name, 'Cliente'), COALESCE(v_proj.system_type, 'Sistema'),
    COALESCE(v_proj.ticket_number, ''), p_event_key, NOW(), COALESCE(v_performed_by, 'Sistema'), 'email',
    v_all,
    jsonb_build_object(
      'round_id', p_round_id::text,
      'queue_id', v_round.queue_id,
      'round_number', v_round.round_number,
      'verdict', v_verdict,
      'to_emails', to_jsonb(v_to),
      'cc_emails', to_jsonb(v_cc),
      'inapp_notified', v_notified
    )
  );

  v_payload := jsonb_build_object(
    'event_key', p_event_key,
    'project_id', v_round.project_id,
    'queue_id', v_round.queue_id,
    'round_id', p_round_id,
    'round_number', v_round.round_number,
    'scope_label', v_round.scope_label,
    'client_name', v_proj.client_name,
    'ticket_number', v_proj.ticket_number,
    'ellevo_os_number', v_round.ellevo_os_number,
    'system_type', v_proj.system_type,
    'legacy_system', v_proj.legacy_system,
    'deployment_start_date', v_proj.deployment_start_date,
    'conversion_analyst_name', v_queue.assigned_to_name,
    'homologation_analyst_name', v_round.assigned_analyst_name,
    'performed_by_name', v_performed_by,
    'portal_url', v_round.portal_url,
    'homologation_username', v_round.homologation_username,
    'homologation_password', CASE WHEN v_round.include_credentials_in_email THEN v_round.homologation_password ELSE NULL END,
    'include_credentials_in_email', v_round.include_credentials_in_email,
    'delivery_notes', v_round.delivery_notes,
    'verdict', v_verdict,
    'keep_environment_active', v_round.keep_environment_active,
    'approved_scope_notes', v_round.approved_scope_notes,
    'review_summary_text', v_round.review_summary_text,
    'items', v_items,
    'artifacts', v_artifacts,
    'hub_conversion_url', v_hub || '/conversion/atividades?projectId=' || v_round.project_id::text,
    'hub_homologation_url', v_hub || '/implantadores/homologation?projectId=' || v_round.project_id::text,
    'to_emails', to_jsonb(v_to),
    'cc_emails', to_jsonb(v_cc),
    'recipients', to_jsonb(v_all)
  );

  IF cardinality(v_all) > 0 THEN
    BEGIN
      SELECT ds.decrypted_secret INTO v_secret
      FROM vault.decrypted_secrets ds
      WHERE ds.name = 'n8n_hub_webhook_secret'
      LIMIT 1;
    EXCEPTION WHEN OTHERS THEN
      v_secret := NULL;
    END;
    IF NULLIF(btrim(v_secret), '') IS NOT NULL THEN
      v_headers := v_headers || jsonb_build_object('x-webhook-secret', v_secret);
    END IF;

    BEGIN
      PERFORM net.http_post(
        url := v_url,
        body := v_payload,
        params := '{}'::jsonb,
        headers := v_headers,
        timeout_milliseconds := 5000
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Falha webhook conversion-homologation-event (%): %', p_event_key, SQLERRM;
    END;
  END IF;

  RETURN jsonb_build_object(
    'dispatched', TRUE,
    'event_key', p_event_key,
    'round_id', p_round_id,
    'to_emails', to_jsonb(v_to),
    'cc_emails', to_jsonb(v_cc),
    'inapp_notified', v_notified
  );
END;
$function$;

-- Helper interno: insere artefatos de um jsonb [{kind,label,url,storage_path}]
CREATE OR REPLACE FUNCTION public.fn_conversion_insert_artifacts(
  p_round_id uuid, p_project_id uuid, p_artifacts jsonb, p_user_id uuid, p_user_name text
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_count INTEGER := 0;
BEGIN
  IF p_artifacts IS NULL OR jsonb_typeof(p_artifacts) <> 'array' THEN
    RETURN 0;
  END IF;
  INSERT INTO public.conversion_artifacts (round_id, project_id, kind, label, url, storage_path, created_by, created_by_name)
  SELECT p_round_id, p_project_id,
         COALESCE(NULLIF(btrim(a->>'kind'), ''), 'other'),
         btrim(a->>'label'),
         btrim(a->>'url'),
         NULLIF(btrim(a->>'storage_path'), ''),
         p_user_id, p_user_name
  FROM jsonb_array_elements(p_artifacts) a;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$;

-- 4.3 RPC: Conversão envia (ou reenvia) a base para homologação
CREATE OR REPLACE FUNCTION public.create_homologation_round(
  p_queue_id uuid,
  p_scope_label text,
  p_portal_url text,
  p_legacy_system text,
  p_homologation_username text,
  p_homologation_password text,
  p_include_credentials_in_email boolean,
  p_ellevo_os_number text,
  p_delivery_notes text,
  p_assigned_analyst_id uuid,
  p_artifacts jsonb DEFAULT '[]'::jsonb,
  p_fixed_item_ids uuid[] DEFAULT '{}'::uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_name TEXT;
  v_queue public.conversion_queue%ROWTYPE;
  v_round_id UUID;
  v_round_number INTEGER;
  v_analyst_name TEXT;
  v_scope TEXT := COALESCE(NULLIF(btrim(p_scope_label), ''), 'Base Completa');
  v_fixed INTEGER := 0;
  v_pending INTEGER := 0;
  v_event TEXT;
  v_emit JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF NOT (public.has_permission(v_uid, 'conversion_home', 'execute')
          OR public.has_permission(v_uid, 'conversion_home', 'edit')) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_queue FROM public.conversion_queue WHERE id = p_queue_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'queue_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_queue.project_id IS NULL THEN
    RAISE EXCEPTION 'queue_without_project' USING ERRCODE = 'P0001';
  END IF;
  IF v_queue.queue_status IN ('done', 'cancelled') THEN
    RAISE EXCEPTION 'queue_closed' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.conversion_homologation_rounds r
    WHERE r.queue_id = p_queue_id AND r.status IN ('awaiting_homologation', 'in_review')
  ) THEN
    RAISE EXCEPTION 'round_already_open' USING ERRCODE = 'P0001';
  END IF;

  SELECT COALESCE(NULLIF(btrim(pr.full_name), ''), pr.email) INTO v_name
  FROM public.profiles pr WHERE pr.id = v_uid;
  v_name := COALESCE(v_name, 'Usuário');

  IF p_assigned_analyst_id IS NOT NULL THEN
    SELECT COALESCE(NULLIF(btrim(pr.full_name), ''), pr.email) INTO v_analyst_name
    FROM public.profiles pr
    WHERE pr.id = p_assigned_analyst_id AND pr.is_active = TRUE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'analyst_not_found' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  IF cardinality(COALESCE(p_fixed_item_ids, '{}'::uuid[])) > 0 THEN
    UPDATE public.conversion_round_items i
    SET status = 'fixed',
        resolved_by = v_uid,
        resolved_by_name = v_name,
        resolved_at = NOW()
    FROM public.conversion_homologation_rounds r
    WHERE i.round_id = r.id
      AND r.queue_id = p_queue_id
      AND i.id = ANY(p_fixed_item_ids)
      AND i.status = 'pending';
    GET DIAGNOSTICS v_fixed = ROW_COUNT;
  END IF;

  SELECT COALESCE(max(r.round_number), 0) + 1 INTO v_round_number
  FROM public.conversion_homologation_rounds r
  WHERE r.queue_id = p_queue_id;

  INSERT INTO public.conversion_homologation_rounds (
    queue_id, project_id, round_number, scope_label, status, portal_url, legacy_system,
    homologation_username, homologation_password, include_credentials_in_email,
    ellevo_os_number, delivery_notes, assigned_analyst_id, assigned_analyst_name,
    sent_by, sent_by_name, sent_at
  ) VALUES (
    p_queue_id, v_queue.project_id, v_round_number, v_scope, 'awaiting_homologation',
    NULLIF(btrim(p_portal_url), ''), NULLIF(btrim(p_legacy_system), ''),
    NULLIF(btrim(p_homologation_username), ''), NULLIF(p_homologation_password, ''),
    COALESCE(p_include_credentials_in_email, TRUE),
    NULLIF(btrim(p_ellevo_os_number), ''), NULLIF(btrim(p_delivery_notes), ''),
    p_assigned_analyst_id, v_analyst_name, v_uid, v_name, NOW()
  )
  RETURNING id INTO v_round_id;

  PERFORM public.fn_conversion_insert_artifacts(v_round_id, v_queue.project_id, p_artifacts, v_uid, v_name);

  UPDATE public.conversion_queue
  SET queue_status = 'awaiting_homologation',
      homologation_status = 'pending',
      homologation_sent_at = NOW(),
      homologation_analyst = p_assigned_analyst_id,
      homologation_analyst_name = v_analyst_name,
      current_round_id = v_round_id,
      current_round_number = v_round_number,
      last_homologation_scope = v_scope,
      updated_at = NOW()
  WHERE id = p_queue_id;

  SELECT count(*) INTO v_pending
  FROM public.conversion_round_items i
  JOIN public.conversion_homologation_rounds r ON r.id = i.round_id
  WHERE r.queue_id = p_queue_id AND i.status = 'pending';

  INSERT INTO public.homologation_events (
    project_id, from_status, to_status, performed_by, performed_by_name, notes, issues_count, queue_id, round_id
  ) VALUES (
    v_queue.project_id, COALESCE(v_queue.queue_status, 'pending'), 'awaiting_homologation', v_uid, v_name,
    format('Rodada %s enviada para homologação (%s). Itens corrigidos: %s.', v_round_number, v_scope, v_fixed),
    v_pending, p_queue_id, v_round_id
  );

  v_event := CASE WHEN v_round_number = 1 THEN 'conversion_homologation_sent' ELSE 'conversion_homologation_resent' END;
  BEGIN
    v_emit := public.emit_conversion_event(v_round_id, v_event);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Falha ao emitir % (rodada %): %', v_event, v_round_id, SQLERRM;
    v_emit := jsonb_build_object('dispatched', FALSE, 'reason', 'emit_error');
  END;

  RETURN jsonb_build_object(
    'round_id', v_round_id,
    'round_number', v_round_number,
    'queue_id', p_queue_id,
    'project_id', v_queue.project_id,
    'status', 'awaiting_homologation',
    'fixed_items', v_fixed,
    'pending_items', v_pending,
    'event_key', v_event,
    'emit', v_emit
  );
END;
$function$;

-- 4.4 RPC: implantador assume a rodada (lock otimista)
CREATE OR REPLACE FUNCTION public.assume_homologation_round(p_round_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_name TEXT;
  v_round public.conversion_homologation_rounds%ROWTYPE;
  v_from TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF NOT public.has_permission(v_uid, 'conversion_homologation', 'execute') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(NULLIF(btrim(pr.full_name), ''), pr.email) INTO v_name
  FROM public.profiles pr WHERE pr.id = v_uid;
  v_name := COALESCE(v_name, 'Usuário');

  UPDATE public.conversion_homologation_rounds
  SET status = 'in_review',
      started_at = NOW(),
      assigned_analyst_id = v_uid,
      assigned_analyst_name = v_name
  WHERE id = p_round_id
    AND status = 'awaiting_homologation'
  RETURNING * INTO v_round;

  IF NOT FOUND THEN
    IF EXISTS (SELECT 1 FROM public.conversion_homologation_rounds WHERE id = p_round_id) THEN
      RAISE EXCEPTION 'round_not_available' USING ERRCODE = 'P0001';
    END IF;
    RAISE EXCEPTION 'round_not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT queue_status INTO v_from FROM public.conversion_queue WHERE id = v_round.queue_id FOR UPDATE;

  UPDATE public.conversion_queue
  SET queue_status = 'homologation',
      homologation_status = 'in_review',
      homologation_analyst = v_uid,
      homologation_analyst_name = v_name,
      updated_at = NOW()
  WHERE id = v_round.queue_id;

  INSERT INTO public.homologation_events (
    project_id, from_status, to_status, performed_by, performed_by_name, notes, issues_count, queue_id, round_id
  ) VALUES (
    v_round.project_id, COALESCE(v_from, 'awaiting_homologation'), 'homologation', v_uid, v_name,
    format('Rodada %s assumida para homologação.', v_round.round_number), 0, v_round.queue_id, v_round.id
  );

  RETURN jsonb_build_object(
    'round_id', v_round.id,
    'round_number', v_round.round_number,
    'queue_id', v_round.queue_id,
    'status', 'in_review',
    'assigned_analyst_id', v_uid,
    'assigned_analyst_name', v_name
  );
END;
$function$;

-- 4.5 RPC: implantador devolve a rodada para a fila de homologação
CREATE OR REPLACE FUNCTION public.release_homologation_round(p_round_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_name TEXT;
  v_round public.conversion_homologation_rounds%ROWTYPE;
  v_is_admin BOOLEAN;
  v_from TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF NOT public.has_permission(v_uid, 'conversion_homologation', 'execute') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(NULLIF(btrim(pr.full_name), ''), pr.email), (pr.role = 'admin')
  INTO v_name, v_is_admin
  FROM public.profiles pr WHERE pr.id = v_uid;
  v_name := COALESCE(v_name, 'Usuário');

  SELECT * INTO v_round FROM public.conversion_homologation_rounds WHERE id = p_round_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'round_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_round.status <> 'in_review' THEN
    RAISE EXCEPTION 'round_not_in_review' USING ERRCODE = 'P0001';
  END IF;
  IF v_round.assigned_analyst_id IS DISTINCT FROM v_uid AND NOT COALESCE(v_is_admin, FALSE) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  UPDATE public.conversion_homologation_rounds
  SET status = 'awaiting_homologation',
      assigned_analyst_id = NULL,
      assigned_analyst_name = NULL,
      started_at = NULL
  WHERE id = p_round_id;

  SELECT queue_status INTO v_from FROM public.conversion_queue WHERE id = v_round.queue_id FOR UPDATE;

  UPDATE public.conversion_queue
  SET queue_status = 'awaiting_homologation',
      homologation_status = 'pending',
      homologation_analyst = NULL,
      homologation_analyst_name = NULL,
      updated_at = NOW()
  WHERE id = v_round.queue_id;

  INSERT INTO public.homologation_events (
    project_id, from_status, to_status, performed_by, performed_by_name, notes, issues_count, queue_id, round_id
  ) VALUES (
    v_round.project_id, COALESCE(v_from, 'homologation'), 'awaiting_homologation', v_uid, v_name,
    format('Rodada %s liberada de volta para a fila de homologação.', v_round.round_number), 0,
    v_round.queue_id, v_round.id
  );

  RETURN jsonb_build_object(
    'round_id', v_round.id,
    'round_number', v_round.round_number,
    'queue_id', v_round.queue_id,
    'status', 'awaiting_homologation'
  );
END;
$function$;

-- 4.6 RPC: parecer da homologação
--   p_verdict: 'approved' | 'partially_approved' | 'issues_found'
--   p_items: [{routine_name, description, evidence_urls[]}] cria pendência nova;
--            [{id, status: 'validated'|'pending', resolution_note}] reavalia item existente.
CREATE OR REPLACE FUNCTION public.submit_homologation_verdict(
  p_round_id uuid,
  p_verdict text,
  p_review_summary_html text,
  p_review_summary_text text,
  p_keep_environment_active boolean DEFAULT false,
  p_approved_scope_notes text DEFAULT NULL::text,
  p_items jsonb DEFAULT '[]'::jsonb,
  p_artifacts jsonb DEFAULT '[]'::jsonb,
  p_finalize_queue boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_name TEXT;
  v_is_admin BOOLEAN;
  v_round public.conversion_homologation_rounds%ROWTYPE;
  v_from TEXT;
  v_item JSONB;
  v_item_status TEXT;
  v_round_status TEXT;
  v_queue_status TEXT;
  v_pending INTEGER := 0;
  v_new_items INTEGER := 0;
  v_event TEXT;
  v_emit JSONB;
  v_finalized BOOLEAN := FALSE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF NOT public.has_permission(v_uid, 'conversion_homologation', 'execute') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_verdict IS NULL OR p_verdict NOT IN ('approved', 'partially_approved', 'issues_found') THEN
    RAISE EXCEPTION 'invalid_verdict' USING ERRCODE = '22023';
  END IF;
  IF COALESCE(btrim(p_review_summary_text), '') = '' AND COALESCE(btrim(p_review_summary_html), '') = '' THEN
    RAISE EXCEPTION 'review_summary_required' USING ERRCODE = '22023';
  END IF;
  IF p_items IS NOT NULL AND jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'invalid_items' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(NULLIF(btrim(pr.full_name), ''), pr.email), (pr.role = 'admin')
  INTO v_name, v_is_admin
  FROM public.profiles pr WHERE pr.id = v_uid;
  v_name := COALESCE(v_name, 'Usuário');

  SELECT * INTO v_round FROM public.conversion_homologation_rounds WHERE id = p_round_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'round_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_round.status NOT IN ('awaiting_homologation', 'in_review') THEN
    RAISE EXCEPTION 'round_already_reviewed' USING ERRCODE = 'P0001';
  END IF;
  IF v_round.status = 'in_review'
     AND v_round.assigned_analyst_id IS DISTINCT FROM v_uid
     AND NOT COALESCE(v_is_admin, FALSE) THEN
    RAISE EXCEPTION 'round_assigned_to_other_analyst' USING ERRCODE = '42501';
  END IF;

  -- Itens: reavaliação de existentes e criação de novos
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb)) LOOP
    IF NULLIF(btrim(v_item->>'id'), '') IS NOT NULL THEN
      v_item_status := COALESCE(NULLIF(btrim(v_item->>'status'), ''), 'validated');
      IF v_item_status NOT IN ('validated', 'pending') THEN
        RAISE EXCEPTION 'invalid_item_status: %', v_item_status USING ERRCODE = '22023';
      END IF;
      UPDATE public.conversion_round_items i
      SET status = v_item_status,
          resolution_note = COALESCE(NULLIF(btrim(v_item->>'resolution_note'), ''), i.resolution_note),
          resolved_by = CASE WHEN v_item_status = 'validated' THEN v_uid ELSE NULL END,
          resolved_by_name = CASE WHEN v_item_status = 'validated' THEN v_name ELSE NULL END,
          resolved_at = CASE WHEN v_item_status = 'validated' THEN NOW() ELSE NULL END
      FROM public.conversion_homologation_rounds r
      WHERE i.id = (v_item->>'id')::uuid
        AND i.round_id = r.id
        AND r.queue_id = v_round.queue_id;
    ELSE
      INSERT INTO public.conversion_round_items (
        round_id, project_id, routine_name, description, status, evidence_urls, created_by, created_by_name
      ) VALUES (
        p_round_id, v_round.project_id,
        NULLIF(btrim(v_item->>'routine_name'), ''),
        btrim(COALESCE(v_item->>'description', '')),
        'pending',
        COALESCE(ARRAY(
          SELECT btrim(ev)
          FROM jsonb_array_elements_text(
            CASE WHEN jsonb_typeof(v_item->'evidence_urls') = 'array' THEN v_item->'evidence_urls' ELSE '[]'::jsonb END
          ) AS ev
          WHERE btrim(ev) ~* '^https?://'
        ), '{}'::text[]),
        v_uid, v_name
      );
      v_new_items := v_new_items + 1;
    END IF;
  END LOOP;

  -- Aprovação (total ou parcial) valida o que a Conversão marcou como corrigido
  IF p_verdict IN ('approved', 'partially_approved') THEN
    UPDATE public.conversion_round_items i
    SET status = 'validated',
        resolved_by = COALESCE(i.resolved_by, v_uid),
        resolved_by_name = COALESCE(i.resolved_by_name, v_name),
        resolved_at = COALESCE(i.resolved_at, NOW())
    FROM public.conversion_homologation_rounds r
    WHERE i.round_id = r.id
      AND r.queue_id = v_round.queue_id
      AND i.status = 'fixed';
  END IF;

  SELECT count(*) INTO v_pending
  FROM public.conversion_round_items i
  JOIN public.conversion_homologation_rounds r ON r.id = i.round_id
  WHERE r.queue_id = v_round.queue_id
    AND i.status IN ('pending', 'fixed');

  IF p_verdict = 'approved' AND v_pending > 0 THEN
    RAISE EXCEPTION 'pending_items_block_approval' USING ERRCODE = 'P0001',
      HINT = 'Valide os itens pendentes ou use partially_approved.';
  END IF;
  IF p_verdict = 'issues_found' AND v_pending = 0 THEN
    RAISE EXCEPTION 'issues_required' USING ERRCODE = '22023',
      HINT = 'Informe ao menos uma pendência em p_items.';
  END IF;

  v_round_status := CASE p_verdict
    WHEN 'approved' THEN 'approved'
    WHEN 'partially_approved' THEN 'partially_approved'
    ELSE 'returned_issues'
  END;

  UPDATE public.conversion_homologation_rounds
  SET status = v_round_status,
      started_at = COALESCE(started_at, NOW()),
      assigned_analyst_id = COALESCE(assigned_analyst_id, v_uid),
      assigned_analyst_name = COALESCE(assigned_analyst_name, v_name),
      reviewed_by = v_uid,
      reviewed_by_name = v_name,
      reviewed_at = NOW(),
      review_summary_html = p_review_summary_html,
      review_summary_text = p_review_summary_text,
      keep_environment_active = COALESCE(p_keep_environment_active, FALSE),
      approved_scope_notes = NULLIF(btrim(p_approved_scope_notes), '')
  WHERE id = p_round_id;

  PERFORM public.fn_conversion_insert_artifacts(p_round_id, v_round.project_id, p_artifacts, v_uid, v_name);

  v_finalized := (p_verdict = 'approved' AND COALESCE(p_finalize_queue, TRUE));
  v_queue_status := CASE
    WHEN v_finalized THEN 'done'
    WHEN p_verdict = 'approved' THEN 'approved'
    ELSE 'homologation_issues'
  END;

  SELECT queue_status INTO v_from FROM public.conversion_queue WHERE id = v_round.queue_id FOR UPDATE;

  UPDATE public.conversion_queue
  SET queue_status = v_queue_status,
      homologation_status = p_verdict,
      homologation_analyst = COALESCE(v_round.assigned_analyst_id, v_uid),
      homologation_analyst_name = COALESCE(v_round.assigned_analyst_name, v_name),
      completed_at = CASE WHEN v_finalized THEN COALESCE(completed_at, NOW()) ELSE completed_at END,
      updated_at = NOW()
  WHERE id = v_round.queue_id;

  UPDATE public.projects
  SET conversion_homologation_status = CASE p_verdict
        WHEN 'approved' THEN 'Adequado'
        WHEN 'partially_approved' THEN 'Parcialmente Adequado'
        ELSE 'Inadequado'
      END,
      conversion_homologation_complete = (p_verdict = 'approved'),
      conversion_homologation_date = CURRENT_DATE,
      conversion_status = CASE WHEN v_finalized THEN 'done' ELSE conversion_status END,
      conversion_finished_at = CASE WHEN v_finalized THEN COALESCE(conversion_finished_at, CURRENT_DATE) ELSE conversion_finished_at END,
      last_update_by = v_name
  WHERE id = v_round.project_id;

  INSERT INTO public.homologation_events (
    project_id, from_status, to_status, performed_by, performed_by_name, notes, issues_count, queue_id, round_id
  ) VALUES (
    v_round.project_id, COALESCE(v_from, 'homologation'), v_queue_status, v_uid, v_name,
    format('Parecer da rodada %s: %s.', v_round.round_number, p_verdict), v_pending, v_round.queue_id, v_round.id
  );

  v_event := CASE WHEN p_verdict = 'approved' THEN 'conversion_homologation_approved' ELSE 'conversion_homologation_issues' END;
  BEGIN
    v_emit := public.emit_conversion_event(p_round_id, v_event);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Falha ao emitir % (rodada %): %', v_event, p_round_id, SQLERRM;
    v_emit := jsonb_build_object('dispatched', FALSE, 'reason', 'emit_error');
  END;

  RETURN jsonb_build_object(
    'round_id', p_round_id,
    'round_number', v_round.round_number,
    'queue_id', v_round.queue_id,
    'project_id', v_round.project_id,
    'round_status', v_round_status,
    'queue_status', v_queue_status,
    'verdict', p_verdict,
    'new_items', v_new_items,
    'pending_items', v_pending,
    'finalized', v_finalized,
    'event_key', v_event,
    'emit', v_emit
  );
END;
$function$;

-- 4.7 Grants de funções
REVOKE ALL ON FUNCTION public.emit_conversion_event(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.emit_conversion_event(uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.fn_conversion_insert_artifacts(uuid, uuid, jsonb, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_conversion_insert_artifacts(uuid, uuid, jsonb, uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.create_homologation_round(uuid, text, text, text, text, text, boolean, text, text, uuid, jsonb, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_homologation_round(uuid, text, text, text, text, text, boolean, text, text, uuid, jsonb, uuid[]) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.assume_homologation_round(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assume_homologation_round(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.release_homologation_round(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.release_homologation_round(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.submit_homologation_verdict(uuid, text, text, text, boolean, text, jsonb, jsonb, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_homologation_verdict(uuid, text, text, text, boolean, text, jsonb, jsonb, boolean) TO authenticated, service_role;

-- Funções de trigger: sem execução direta via API
REVOKE ALL ON FUNCTION public.fn_conversion_engines_after_delete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_conversion_touch_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_conversion_queue_lifecycle() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_handle_conversion_dispatch() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_projects_after_insert_update() FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. RBAC, RLS, GRANTS E CHANGELOG
-- -----------------------------------------------------------------------------

-- 5.1 Permissão nova: conversion_home:create
INSERT INTO public.app_permissions (resource, action, description)
VALUES ('conversion_home', 'create', 'Relatar pendências e complementos de conversão')
ON CONFLICT (resource, action) DO NOTHING;

INSERT INTO public.app_role_permissions (role_id, permission_id)
SELECT DISTINCT r.id, p_new.id
FROM public.app_roles r
CROSS JOIN public.app_permissions p_new
WHERE p_new.resource = 'conversion_home' AND p_new.action = 'create'
  AND (
    r.name IN ('admin', 'Conversão', 'user', 'Implantação')
    OR EXISTS (
      SELECT 1
      FROM public.app_role_permissions rp
      JOIN public.app_permissions p ON p.id = rp.permission_id
      WHERE rp.role_id = r.id
        AND ((p.resource = 'conversion_home' AND p.action = 'edit')
          OR (p.resource = 'conversion_homologation' AND p.action = 'execute'))
    )
  )
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 5.2 Helpers de RLS (invoker; has_permission já é SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.conversion_can_read(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT p_user_id IS NOT NULL AND (
    public.has_permission(p_user_id, 'conversion_home', 'view')
    OR public.has_permission(p_user_id, 'conversion_homologation', 'view')
  );
$function$;

CREATE OR REPLACE FUNCTION public.conversion_can_write(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT p_user_id IS NOT NULL AND (
    public.has_permission(p_user_id, 'conversion_home', 'edit')
    OR public.has_permission(p_user_id, 'conversion_home', 'execute')
    OR public.has_permission(p_user_id, 'conversion_home', 'delete')
    OR public.has_permission(p_user_id, 'conversion_homologation', 'execute')
  );
$function$;

CREATE OR REPLACE FUNCTION public.conversion_can_create_issue(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT p_user_id IS NOT NULL AND (
    public.has_permission(p_user_id, 'conversion_home', 'create')
    OR public.conversion_can_write(p_user_id)
  );
$function$;

REVOKE ALL ON FUNCTION public.conversion_can_read(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.conversion_can_write(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.conversion_can_create_issue(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.conversion_can_read(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.conversion_can_write(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.conversion_can_create_issue(uuid) TO authenticated, service_role;

-- 5.3 RLS
ALTER TABLE public.conversion_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversion_issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversion_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homologation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversion_homologation_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversion_round_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversion_artifacts ENABLE ROW LEVEL SECURITY;

-- conversion_queue
DROP POLICY IF EXISTS "Allow all conversion_queue" ON public.conversion_queue;
DROP POLICY IF EXISTS conversion_queue_read ON public.conversion_queue;
DROP POLICY IF EXISTS conversion_queue_insert ON public.conversion_queue;
DROP POLICY IF EXISTS conversion_queue_update ON public.conversion_queue;
DROP POLICY IF EXISTS conversion_queue_delete ON public.conversion_queue;
CREATE POLICY conversion_queue_read ON public.conversion_queue
  FOR SELECT TO authenticated USING (public.conversion_can_read(auth.uid()));
CREATE POLICY conversion_queue_insert ON public.conversion_queue
  FOR INSERT TO authenticated WITH CHECK (public.conversion_can_write(auth.uid()));
CREATE POLICY conversion_queue_update ON public.conversion_queue
  FOR UPDATE TO authenticated
  USING (public.conversion_can_write(auth.uid()))
  WITH CHECK (public.conversion_can_write(auth.uid()));
CREATE POLICY conversion_queue_delete ON public.conversion_queue
  FOR DELETE TO authenticated USING (public.has_permission(auth.uid(), 'conversion_home', 'delete'));

-- conversion_issues
DROP POLICY IF EXISTS "Permitir tudo em conversion_issues" ON public.conversion_issues;
DROP POLICY IF EXISTS conversion_issues_read ON public.conversion_issues;
DROP POLICY IF EXISTS conversion_issues_insert ON public.conversion_issues;
DROP POLICY IF EXISTS conversion_issues_update ON public.conversion_issues;
DROP POLICY IF EXISTS conversion_issues_delete ON public.conversion_issues;
CREATE POLICY conversion_issues_read ON public.conversion_issues
  FOR SELECT TO authenticated USING (public.conversion_can_read(auth.uid()));
CREATE POLICY conversion_issues_insert ON public.conversion_issues
  FOR INSERT TO authenticated WITH CHECK (public.conversion_can_create_issue(auth.uid()));
CREATE POLICY conversion_issues_update ON public.conversion_issues
  FOR UPDATE TO authenticated
  USING (public.conversion_can_write(auth.uid()))
  WITH CHECK (public.conversion_can_write(auth.uid()));
CREATE POLICY conversion_issues_delete ON public.conversion_issues
  FOR DELETE TO authenticated USING (public.has_permission(auth.uid(), 'conversion_home', 'delete'));

-- conversion_posts
DROP POLICY IF EXISTS "Authenticated users can insert conversion_posts" ON public.conversion_posts;
DROP POLICY IF EXISTS "Authenticated users can read conversion_posts" ON public.conversion_posts;
DROP POLICY IF EXISTS "Author can delete own posts" ON public.conversion_posts;
DROP POLICY IF EXISTS "Author can update own posts" ON public.conversion_posts;
DROP POLICY IF EXISTS conversion_posts_read ON public.conversion_posts;
DROP POLICY IF EXISTS conversion_posts_insert ON public.conversion_posts;
DROP POLICY IF EXISTS conversion_posts_update ON public.conversion_posts;
DROP POLICY IF EXISTS conversion_posts_delete ON public.conversion_posts;
CREATE POLICY conversion_posts_read ON public.conversion_posts
  FOR SELECT TO authenticated USING (public.conversion_can_read(auth.uid()));
CREATE POLICY conversion_posts_insert ON public.conversion_posts
  FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid() AND public.conversion_can_write(auth.uid()));
CREATE POLICY conversion_posts_update ON public.conversion_posts
  FOR UPDATE TO authenticated
  USING (author_id = auth.uid() AND public.conversion_can_write(auth.uid()))
  WITH CHECK (author_id = auth.uid() AND public.conversion_can_write(auth.uid()));
CREATE POLICY conversion_posts_delete ON public.conversion_posts
  FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.has_permission(auth.uid(), 'conversion_home', 'delete'));

-- homologation_events (histórico: sem update/delete via API)
DROP POLICY IF EXISTS "Users can insert homologation events" ON public.homologation_events;
DROP POLICY IF EXISTS "Users can view homologation events" ON public.homologation_events;
DROP POLICY IF EXISTS homologation_events_read ON public.homologation_events;
DROP POLICY IF EXISTS homologation_events_insert ON public.homologation_events;
CREATE POLICY homologation_events_read ON public.homologation_events
  FOR SELECT TO authenticated USING (public.conversion_can_read(auth.uid()));
CREATE POLICY homologation_events_insert ON public.homologation_events
  FOR INSERT TO authenticated
  WITH CHECK (performed_by = auth.uid() AND public.conversion_can_write(auth.uid()));

-- conversion_homologation_rounds (escrita só pelas RPCs)
DROP POLICY IF EXISTS conversion_homologation_rounds_read ON public.conversion_homologation_rounds;
CREATE POLICY conversion_homologation_rounds_read ON public.conversion_homologation_rounds
  FOR SELECT TO authenticated USING (public.conversion_can_read(auth.uid()));

-- conversion_round_items (escrita só pelas RPCs)
DROP POLICY IF EXISTS conversion_round_items_read ON public.conversion_round_items;
DROP POLICY IF EXISTS conversion_round_items_insert ON public.conversion_round_items;
DROP POLICY IF EXISTS conversion_round_items_update ON public.conversion_round_items;
CREATE POLICY conversion_round_items_read ON public.conversion_round_items
  FOR SELECT TO authenticated USING (public.conversion_can_read(auth.uid()));

-- conversion_artifacts (inserção só pelas RPCs)
DROP POLICY IF EXISTS conversion_artifacts_read ON public.conversion_artifacts;
DROP POLICY IF EXISTS conversion_artifacts_insert ON public.conversion_artifacts;
DROP POLICY IF EXISTS conversion_artifacts_delete ON public.conversion_artifacts;
CREATE POLICY conversion_artifacts_read ON public.conversion_artifacts
  FOR SELECT TO authenticated USING (public.conversion_can_read(auth.uid()));
CREATE POLICY conversion_artifacts_delete ON public.conversion_artifacts
  FOR DELETE TO authenticated
  USING (created_by = auth.uid() OR public.has_permission(auth.uid(), 'conversion_home', 'delete'));

-- 5.4 Grants de tabela
REVOKE ALL ON public.conversion_queue, public.conversion_issues, public.conversion_posts,
  public.homologation_events, public.conversion_engines, public.conversion_homologation_rounds,
  public.conversion_round_items, public.conversion_artifacts
FROM anon;

REVOKE TRUNCATE ON public.conversion_queue, public.conversion_issues, public.conversion_posts,
  public.homologation_events, public.conversion_engines, public.conversion_homologation_rounds,
  public.conversion_round_items, public.conversion_artifacts
FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversion_queue, public.conversion_issues,
  public.conversion_posts, public.conversion_engines TO authenticated;
GRANT SELECT, INSERT ON public.homologation_events TO authenticated;
REVOKE UPDATE, DELETE ON public.homologation_events FROM authenticated;
GRANT SELECT ON public.conversion_homologation_rounds TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.conversion_homologation_rounds FROM authenticated;
GRANT SELECT ON public.conversion_round_items TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.conversion_round_items FROM authenticated;
GRANT SELECT, DELETE ON public.conversion_artifacts TO authenticated;
REVOKE INSERT, UPDATE ON public.conversion_artifacts FROM authenticated;
GRANT ALL ON public.conversion_homologation_rounds, public.conversion_round_items,
  public.conversion_artifacts TO service_role;

-- 5.5 Changelog
INSERT INTO public.notifications (category, type, permission_resource, title, message, action_url)
SELECT 'changelog', 'release_feature', 'conversion_home',
  'Reformulação da Conversão, Homologação e Motores',
  'A homologação de conversão agora funciona em rodadas: a Conversão envia a base com escopo, acesso e anexos, '
  || 'o implantador assume, registra pendências por rotina e dá o parecer (aprovado, parcial ou com pendências). '
  || 'Reenvios, notificações e e-mails seguem as regras de roteamento, e a fila não é mais alterada ao encerrar etapas do projeto.',
  '/conversion/atividades'
WHERE NOT EXISTS (
  SELECT 1 FROM public.notifications
  WHERE category = 'changelog'
    AND type = 'release_feature'
    AND permission_resource = 'conversion_home'
    AND action_url = '/conversion/atividades'
    AND title = 'Reformulação da Conversão, Homologação e Motores'
);
