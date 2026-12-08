-- Migration: Anexos assinados no DTC, correção de slugs operacionais em notification_routing_rules
-- e enriquecimento do payload de disparo único do Documento de Transição de Conhecimento (DTC).
-- Data: 2026-12-02
-- Projeto: Siplan HUB (okvufcwkophaadttmjwa)

-- ============================================================================
-- 1. Coluna dedicada para documentos assinados digitalizados (RAT, Migração, Treinamentos, etc.)
-- ============================================================================
ALTER TABLE public.project_knowledge_transitions
  ADD COLUMN IF NOT EXISTS signed_attachments JSONB NOT NULL DEFAULT '[]'::jsonb;

-- ============================================================================
-- 2. Corrigir slugs antigos em public.notification_routing_rules para os slugs oficiais
--    de public.operational_roles (product_manager, produtos_dev, implantacao_bko)
-- ============================================================================
UPDATE public.notification_routing_rules
SET
  inapp_role_slugs = ARRAY(
    SELECT DISTINCT CASE s
      WHEN 'pm_produtos' THEN 'product_manager'
      WHEN 'dev_produtos' THEN 'produtos_dev'
      WHEN 'gestao_bko' THEN 'implantacao_bko'
      ELSE s
    END
    FROM unnest(COALESCE(inapp_role_slugs, '{}'::text[])) AS s
  ),
  email_to_role_slugs = ARRAY(
    SELECT DISTINCT CASE s
      WHEN 'pm_produtos' THEN 'product_manager'
      WHEN 'dev_produtos' THEN 'produtos_dev'
      WHEN 'gestao_bko' THEN 'implantacao_bko'
      ELSE s
    END
    FROM unnest(COALESCE(email_to_role_slugs, '{}'::text[])) AS s
  ),
  email_cc_role_slugs = ARRAY(
    SELECT DISTINCT CASE s
      WHEN 'pm_produtos' THEN 'product_manager'
      WHEN 'dev_produtos' THEN 'produtos_dev'
      WHEN 'gestao_bko' THEN 'implantacao_bko'
      ELSE s
    END
    FROM unnest(COALESCE(email_cc_role_slugs, '{}'::text[])) AS s
  ),
  updated_at = now()
WHERE
  inapp_role_slugs && ARRAY['pm_produtos', 'dev_produtos', 'gestao_bko']
  OR email_to_role_slugs && ARRAY['pm_produtos', 'dev_produtos', 'gestao_bko']
  OR email_cc_role_slugs && ARRAY['pm_produtos', 'dev_produtos', 'gestao_bko'];

-- Configurar regra oficial de disparo do DTC contemplando todos os públicos solicitados:
-- TO: Service Desk / Pós-Implantação + Líder Técnico + Backoffice + Implantador/Autor do DTC
-- CC: Diretoria + Equipe de Produtos (PM & Dev) + Responsáveis de apoio das etapas do projeto
UPDATE public.notification_routing_rules
SET
  description = 'Disparo oficial do DTC ao finalizar a implantação para Service Desk / Pós-Implantação, Backoffice, Implantador/Autor, Diretoria e Equipe de Produtos do sistema.',
  is_active = TRUE,
  filter_by_project_system = TRUE,
  include_project_implementer = TRUE,
  include_stage_responsible = TRUE,
  include_admins_inapp = TRUE,
  inapp_role_slugs = ARRAY['pos_implantacao', 'analista_sd', 'lider_tecnico', 'implantacao_bko', 'product_manager'],
  email_to_role_slugs = ARRAY['pos_implantacao', 'analista_sd', 'lider_tecnico', 'implantacao_bko'],
  email_cc_role_slugs = ARRAY['diretoria', 'product_manager', 'produtos_dev'],
  updated_at = now()
WHERE event_key = 'dtc_completed';

-- ============================================================================
-- 3. Atualizar RPC public.resolve_event_routing_recipients com slugs oficiais,
--    suporte a additionalResponsibles, autor do DTC e apoio técnico no dtc_completed
-- ============================================================================
CREATE OR REPLACE FUNCTION public.resolve_event_routing_recipients(
  p_event_key TEXT,
  p_project_id UUID DEFAULT NULL,
  p_system_type TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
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
    ELSIF v_effective_system ILIKE '%Orion REG%' OR v_effective_system ILIKE '%REG%' THEN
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
$$;

-- ============================================================================
-- 4. Atualizar trigger fn_handle_knowledge_transition_dispatch com:
--    - Autor NEW.submitted_by garantido em to_emails
--    - Array unificado attachments (PDF + HTML + signed_attachments)
--    - Resumo estruturado summary com links diretos do HUB (view, pdf, html)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_handle_knowledge_transition_dispatch()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_already_dispatched BOOLEAN := FALSE;
  v_project RECORD;
  v_author RECORD;
  v_author_email TEXT := NULL;
  v_author_name TEXT := NULL;
  v_routing JSONB;
  v_to_emails TEXT[];
  v_cc_emails TEXT[];
  v_recipients TEXT[];
  v_recipients_by_bucket JSONB;
  v_attachments JSONB := '[]'::jsonb;
  v_signed_attachments JSONB := '[]'::jsonb;
  v_signed_names JSONB := '[]'::jsonb;
  v_movements_total INTEGER := 0;
  v_implementer_name TEXT := NULL;
  v_summary JSONB;
  v_payload JSONB;
BEGIN
  NEW.updated_at := now();

  IF NEW.status = 'completed' AND (OLD.status IS DISTINCT FROM 'completed') THEN
    IF OLD.email_dispatched_at IS NOT NULL OR OLD.email_dispatch_done = TRUE OR NEW.email_dispatch_done = TRUE THEN
      v_already_dispatched := TRUE;
    END IF;

    IF NOT v_already_dispatched THEN
      SELECT EXISTS (
        SELECT 1 FROM public.automation_dispatches ad
        WHERE ad.project_id = NEW.project_id
          AND ad.automation_type = 'transicao_conhecimento_concluida'
      ) INTO v_already_dispatched;
    END IF;

    IF v_already_dispatched THEN
      NEW.email_dispatched_at := COALESCE(OLD.email_dispatched_at, NEW.email_dispatched_at, now());
      NEW.email_dispatch_done := TRUE;
      NEW.email_dispatched_by := COALESCE(OLD.email_dispatched_by, NEW.email_dispatched_by, 'Sistema');
      RETURN NEW;
    END IF;

    SELECT
      p.id,
      p.client_name,
      p.system_type,
      p.specialty,
      p.ticket_number,
      p.legacy_system,
      p.project_leader,
      p.implementation_responsible,
      p.implementation_phase1,
      p.post_start_date,
      p.post_end_date
    INTO v_project
    FROM public.projects p
    WHERE p.id = NEW.project_id;

    v_routing := public.resolve_event_routing_recipients('dtc_completed', NEW.project_id, v_project.system_type);
    IF COALESCE((v_routing->>'is_active')::boolean, TRUE) = FALSE THEN
      RETURN NEW;
    END IF;

    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_to_emails
    FROM jsonb_array_elements_text(COALESCE(v_routing->'to_emails', '[]'::jsonb)) val;

    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_cc_emails
    FROM jsonb_array_elements_text(COALESCE(v_routing->'cc_emails', '[]'::jsonb)) val;

    -- Garante que o autor que preencheu/finalizou o DTC (NEW.submitted_by) esteja em TO
    IF NEW.submitted_by IS NOT NULL THEN
      SELECT p.id, p.full_name, p.email
      INTO v_author
      FROM public.profiles p
      WHERE p.id = NEW.submitted_by
        AND p.is_active = TRUE
        AND COALESCE(p.role, '') <> 'Sem acesso'
      LIMIT 1;

      IF FOUND THEN
        v_author_name := v_author.full_name;
        v_author_email := lower(btrim(COALESCE(v_author.email, '')));
        IF v_author_email <> '' THEN
          IF NOT (v_author_email = ANY(v_to_emails)) THEN
            v_to_emails := array_append(v_to_emails, v_author_email);
          END IF;
          v_cc_emails := array_remove(v_cc_emails, v_author_email);
        END IF;
      END IF;
    END IF;

    SELECT COALESCE(array_agg(DISTINCT e ORDER BY e), '{}'::text[])
    INTO v_recipients
    FROM unnest(COALESCE(v_to_emails, '{}'::text[]) || COALESCE(v_cc_emails, '{}'::text[])) AS e
    WHERE e IS NOT NULL AND btrim(e) <> '';

    SELECT jsonb_build_object(
      'diretoria', COALESCE(jsonb_agg(DISTINCT r.email) FILTER (WHERE r.bucket = 'diretoria'), '[]'::jsonb),
      'produtos', COALESCE(jsonb_agg(DISTINCT r.email) FILTER (WHERE r.bucket = 'produtos'), '[]'::jsonb),
      'pos_implantacao', COALESCE(jsonb_agg(DISTINCT r.email) FILTER (WHERE r.bucket = 'pos_implantacao'), '[]'::jsonb)
    ) INTO v_recipients_by_bucket
    FROM public.get_operational_recipients_for_system(v_project.system_type) r
    WHERE r.bucket IN ('diretoria', 'produtos', 'pos_implantacao');

    -- Monta lista consolidada de anexos (PDF oficial + HTML interativo + documentos assinados digitalizados)
    IF NULLIF(btrim(COALESCE(NEW.pdf_storage_path, '')), '') IS NOT NULL THEN
      v_attachments := v_attachments || jsonb_build_array(
        jsonb_build_object(
          'kind', 'dtc_pdf',
          'category', 'dtc',
          'name', regexp_replace(NEW.pdf_storage_path, '^.*/', ''),
          'label', 'Documento de Transição (PDF Oficial)',
          'storagePath', NEW.pdf_storage_path,
          'mimeType', 'application/pdf'
        )
      );
    END IF;

    IF NULLIF(btrim(COALESCE(NEW.html_storage_path, '')), '') IS NOT NULL THEN
      v_attachments := v_attachments || jsonb_build_array(
        jsonb_build_object(
          'kind', 'dtc_html',
          'category', 'dtc',
          'name', regexp_replace(NEW.html_storage_path, '^.*/', ''),
          'label', 'Documento de Transição (HTML Interativo)',
          'storagePath', NEW.html_storage_path,
          'mimeType', 'text/html'
        )
      );
    END IF;

    v_signed_attachments := CASE
      WHEN jsonb_typeof(NEW.signed_attachments) = 'array' THEN NEW.signed_attachments
      ELSE '[]'::jsonb
    END;

    IF jsonb_array_length(v_signed_attachments) > 0 THEN
      SELECT
        v_attachments || COALESCE(
          jsonb_agg(
            jsonb_build_object(
              'kind', 'signed_document',
              'id', elem->>'id',
              'category', COALESCE(elem->>'category', 'outro'),
              'name', COALESCE(elem->>'name', regexp_replace(COALESCE(elem->>'storagePath', ''), '^.*/', '')),
              'label', COALESCE(NULLIF(elem->>'label', ''), elem->>'name', 'Documento Assinado'),
              'storagePath', elem->>'storagePath',
              'mimeType', COALESCE(NULLIF(elem->>'mimeType', ''), 'application/octet-stream'),
              'size', COALESCE((elem->>'size')::bigint, 0)
            )
          ),
          '[]'::jsonb
        ),
        COALESCE(
          jsonb_agg(COALESCE(NULLIF(elem->>'label', ''), elem->>'name', 'Documento Assinado')),
          '[]'::jsonb
        )
      INTO v_attachments, v_signed_names
      FROM jsonb_array_elements(v_signed_attachments) elem
      WHERE NULLIF(btrim(COALESCE(elem->>'storagePath', '')), '') IS NOT NULL;
    END IF;

    SELECT COALESCE(SUM(GREATEST(0, COALESCE((m->>'value')::int, 0))), 0)
    INTO v_movements_total
    FROM jsonb_array_elements(
      CASE
        WHEN jsonb_typeof(NEW.document_data->'movementsMetrics') = 'array' THEN NEW.document_data->'movementsMetrics'
        ELSE '[]'::jsonb
      END
    ) m;

    v_implementer_name := COALESCE(
      NULLIF(btrim(COALESCE(v_project.implementation_phase1->>'responsible', '')), ''),
      NULLIF(btrim(COALESCE(v_project.implementation_responsible, '')), ''),
      NULLIF(btrim(COALESCE(v_project.project_leader, '')), ''),
      v_author_name,
      'Não definido'
    );

    v_summary := jsonb_build_object(
      'serventia', COALESCE(v_project.client_name, 'Serventia'),
      'ticket_number', COALESCE(v_project.ticket_number, ''),
      'system_type', COALESCE(v_project.system_type, 'Sistema'),
      'submodule', COALESCE(NULLIF(btrim(COALESCE(NEW.document_data->>'submodule', '')), ''), COALESCE(v_project.specialty, '')),
      'installed_version', COALESCE(NEW.document_data->>'installedVersion', ''),
      'delivery_date', COALESCE(NEW.document_data->>'deliveryDate', ''),
      'post_start_date', COALESCE(NEW.document_data->>'postStartDate', ''),
      'post_end_date', COALESCE(NEW.document_data->>'postEndDate', ''),
      'implementer_name', v_implementer_name,
      'submitted_by_name', COALESCE(v_author_name, NULLIF(btrim(NEW.email_dispatched_by), ''), 'Sistema'),
      'submitted_by_email', COALESCE(v_author_email, ''),
      'access_cards_count', CASE WHEN jsonb_typeof(NEW.document_data->'accessCards') = 'array' THEN jsonb_array_length(NEW.document_data->'accessCards') ELSE 0 END,
      'movements_total', v_movements_total,
      'local_team_count', CASE WHEN jsonb_typeof(NEW.document_data->'localTeam') = 'array' THEN jsonb_array_length(NEW.document_data->'localTeam') ELSE 0 END,
      'signed_attachments_count', jsonb_array_length(v_signed_attachments),
      'signed_attachments_names', v_signed_names,
      'hub_view_url', 'https://hub.siplan.com.br/projects/' || NEW.project_id::text || '/transition?mode=view',
      'hub_pdf_url', 'https://hub.siplan.com.br/projects/' || NEW.project_id::text || '/transition?mode=view&download=pdf',
      'hub_html_url', 'https://hub.siplan.com.br/projects/' || NEW.project_id::text || '/transition?mode=view&download=html',
      'hub_project_url', 'https://hub.siplan.com.br/projects/' || NEW.project_id::text
    );

    NEW.email_dispatched_at := now();
    NEW.email_dispatch_done := TRUE;
    NEW.email_dispatched_by := COALESCE(NULLIF(TRIM(NEW.email_dispatched_by), ''), v_author_name, 'Sistema');

    BEGIN
      INSERT INTO public.automation_dispatches (
        project_id,
        client_name,
        system_type,
        ticket_number,
        automation_type,
        dispatched_at,
        dispatched_by,
        recipients,
        metadata
      )
      VALUES (
        NEW.project_id,
        COALESCE(v_project.client_name, 'Cliente'),
        COALESCE(v_project.system_type, 'Sistema'),
        COALESCE(v_project.ticket_number, ''),
        'transicao_conhecimento_concluida',
        now(),
        NEW.email_dispatched_by,
        v_recipients,
        jsonb_build_object(
          'source', 'trigger_dtc_completed',
          'transition_id', NEW.id,
          'pdf_storage_path', NEW.pdf_storage_path,
          'html_storage_path', NEW.html_storage_path,
          'signed_attachments_count', jsonb_array_length(v_signed_attachments),
          'attachments', v_attachments,
          'to_emails', v_to_emails,
          'cc_emails', v_cc_emails,
          'recipients_by_bucket', v_recipients_by_bucket
        )
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Falha auditoria transicao_conhecimento_concluida: %', SQLERRM;
    END;

    v_payload := jsonb_build_object(
      'type', 'UPDATE',
      'table', 'project_knowledge_transitions',
      'schema', 'public',
      'record', row_to_json(NEW),
      'old_record', row_to_json(OLD),
      'project', row_to_json(v_project),
      'submitted_by_profile', jsonb_build_object(
        'id', NEW.submitted_by,
        'full_name', COALESCE(v_author_name, NEW.email_dispatched_by),
        'email', COALESCE(v_author_email, '')
      ),
      'to_emails', to_jsonb(v_to_emails),
      'cc_emails', to_jsonb(v_cc_emails),
      'recipients', to_jsonb(v_recipients),
      'recipients_by_bucket', v_recipients_by_bucket,
      'attachments', v_attachments,
      'summary', v_summary
    );

    BEGIN
      PERFORM net.http_post(
        url := 'http://n8n.siplan.com.br:5678/webhook/transicao-concluida',
        body := v_payload,
        params := '{}'::jsonb,
        headers := '{"Content-Type": "application/json"}'::jsonb,
        timeout_milliseconds := 5000
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        PERFORM supabase_functions.http_request(
          'http://n8n.siplan.com.br:5678/webhook/transicao-concluida',
          'POST',
          '{"Content-type":"application/json"}',
          v_payload::text,
          '5000'
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Falha webhook transicao-concluida: %', SQLERRM;
      END;
    END;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_handle_knowledge_transition_dispatch() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.resolve_event_routing_recipients(TEXT, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_event_routing_recipients(TEXT, UUID, TEXT) TO authenticated, service_role;

-- ============================================================================
-- 5. Changelog In-App (idempotente)
-- ============================================================================
INSERT INTO public.notifications (
  category,
  type,
  permission_resource,
  title,
  message,
  action_url
)
SELECT
  'changelog',
  'release_improvement',
  'implantadores_transicao',
  'DTC evoluído: Anexos Assinados, Modo Visualização e Roteamento Dinâmico',
  'O Documento de Transição de Conhecimento agora conta com espaço no topo para anexar documentos assinados digitalizados (RAT, Migração, Treinamentos), modo de visualização completo no HUB (?mode=view), eliminação de campos redundantes com sincronização ampliada das etapas e roteamento dinâmico integrado ao Mapeamento Operacional.',
  '/implantadores/transicao'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.notifications
  WHERE category = 'changelog'
    AND type = 'release_improvement'
    AND permission_resource = 'implantadores_transicao'
    AND title = 'DTC evoluído: Anexos Assinados, Modo Visualização e Roteamento Dinâmico'
);
