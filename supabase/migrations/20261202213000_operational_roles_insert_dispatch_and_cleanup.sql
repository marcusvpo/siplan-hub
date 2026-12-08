-- Migration: Papéis operacionais (cs_cx Maria Santos + gestao_agendas), implantadores dinâmicos na aderência,
-- correção dos 3 disparos iniciais no INSERT (BEFORE INSERT carimba + AFTER INSERT audita/dispara respeitando FK),
-- reforço defensivo no trigger DTC e desativação do trigger legado n8n_conversao_criada.
-- Data: 2026-12-02
-- Projeto: Siplan HUB (okvufcwkophaadttmjwa)

-- ============================================================================
-- 1. Papel operacional gestao_agendas e vínculos (Maria Santos, Lunna, Marcus)
-- ============================================================================
INSERT INTO public.operational_roles (
  slug,
  name,
  description,
  badge_color,
  is_leadership,
  receives_dtc_transition,
  dtc_bucket,
  display_order,
  is_active
)
VALUES (
  'gestao_agendas',
  'Gestão de Agendas',
  'Responsáveis pela gestão de agendas, alocação de implantadores e agendamento de Análises de Aderência.',
  'amber',
  FALSE,
  FALSE,
  NULL,
  45,
  TRUE
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_active = TRUE,
  updated_at = now();

-- Vincular Maria Santos ao papel cs_cx (sem sistema específico em user_operational_systems)
INSERT INTO public.user_operational_roles (user_id, role_id)
SELECT p.id, r.id
FROM public.profiles p
JOIN public.operational_roles r ON r.slug = 'cs_cx'
WHERE lower(btrim(p.email)) = 'maria.santos@siplan.com.br'
  AND p.is_active = TRUE
ON CONFLICT (user_id, role_id) DO NOTHING;

-- Vincular Maria Santos, Lunna Santana e Marcus Ortiz ao papel gestao_agendas
INSERT INTO public.user_operational_roles (user_id, role_id)
SELECT p.id, r.id
FROM public.profiles p
JOIN public.operational_roles r ON r.slug = 'gestao_agendas'
WHERE lower(btrim(p.email)) IN (
  'maria.santos@siplan.com.br',
  'lunna.santana@siplan.com.br',
  'marcus.vinicius@siplan.com.br'
)
  AND p.is_active = TRUE
ON CONFLICT (user_id, role_id) DO NOTHING;

-- ============================================================================
-- 2. Regra adherence_started exclusiva para Gestão de Agendas (Marcus, Maria, Lunna)
-- ============================================================================
UPDATE public.notification_routing_rules
SET
  description = 'Solicitação de agendamento da Análise de Aderência enviada exclusivamente à Gestão de Agendas (Marcus, Maria e Lunna) com lista dinâmica de implantadores do sistema.',
  is_active = TRUE,
  filter_by_project_system = FALSE,
  include_project_implementer = FALSE,
  include_stage_responsible = FALSE,
  email_to_role_slugs = ARRAY['gestao_agendas'],
  email_cc_role_slugs = '{}'::text[],
  extra_emails = '{}'::text[],
  updated_at = now()
WHERE event_key = 'adherence_started';

-- ============================================================================
-- 3. Função auxiliar: implantadores ativos por sistema (com status de férias)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_system_implementers_for_project(
  p_system_type TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_effective_system TEXT := NULLIF(btrim(COALESCE(p_system_type, '')), '');
  v_system_slug TEXT := NULL;
  v_result JSONB := '[]'::jsonb;
BEGIN
  IF v_effective_system IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  IF v_effective_system ILIKE '%Orion TN%' OR v_effective_system ILIKE '%Modelos TN%' OR v_effective_system ILIKE '%Tabnot%' THEN
    v_system_slug := 'orion-tn';
  ELSIF v_effective_system ILIKE '%Orion PRO%' OR v_effective_system ILIKE '%Protesto%' THEN
    v_system_slug := 'orion-pro';
  ELSIF v_effective_system ILIKE '%Orion REG%' OR v_effective_system ILIKE '%REG%' THEN
    v_system_slug := 'orion-reg';
  ELSIF v_effective_system ILIKE '%WebRI%' OR v_effective_system ILIKE '%Web RI%' THEN
    v_system_slug := 'siplan-webri';
  ELSE
    SELECT s.slug INTO v_system_slug
    FROM public.operational_systems s
    WHERE s.is_active = TRUE
      AND (lower(s.slug) = lower(v_effective_system) OR lower(s.name) = lower(v_effective_system))
    LIMIT 1;
  END IF;

  IF v_system_slug IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', sub.id,
        'full_name', sub.full_name,
        'email', sub.email,
        'on_vacation', sub.on_vacation,
        'vacation_end', sub.vacation_end
      )
      ORDER BY sub.full_name
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM (
    SELECT DISTINCT ON (p.id)
      p.id,
      p.full_name,
      p.email,
      (vac.end_date IS NOT NULL) AS on_vacation,
      CASE WHEN vac.end_date IS NOT NULL THEN to_char(vac.end_date, 'YYYY-MM-DD') ELSE NULL END AS vacation_end
    FROM public.profiles p
    JOIN public.user_operational_roles uor ON uor.user_id = p.id
    JOIN public.operational_roles r ON r.id = uor.role_id AND r.slug = 'implantador' AND r.is_active = TRUE
    JOIN public.user_operational_systems uos ON uos.user_id = p.id
    JOIN public.operational_systems s ON s.id = uos.system_id AND s.slug = v_system_slug AND s.is_active = TRUE
    LEFT JOIN LATERAL (
      SELECT iv.end_date
      FROM public.implantador_vacations iv
      WHERE (iv.user_id = p.id OR lower(btrim(iv.implantador_name)) = lower(btrim(p.full_name)))
        AND CURRENT_DATE BETWEEN iv.start_date AND iv.end_date
      ORDER BY iv.end_date DESC
      LIMIT 1
    ) vac ON TRUE
    WHERE p.is_active = TRUE
      AND COALESCE(p.role, '') <> 'Sem acesso'
    ORDER BY p.id
  ) sub;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_system_implementers_for_project(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_system_implementers_for_project(TEXT) TO authenticated, service_role;

-- ============================================================================
-- 4. Triggers BEFORE INSERT OR UPDATE (ordem trg_z_* após trg_projects_*)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_handle_infra_dispatch()
RETURNS TRIGGER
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
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.infra_status = 'in-progress'
       AND NULLIF(btrim(COALESCE(NEW.ticket_number, '')), '') IS NOT NULL
       AND COALESCE(NEW.system_type, '') <> 'Modelos TN'
       AND COALESCE(NEW.is_deleted, FALSE) = FALSE
       AND NEW.infra_dispatched_at IS NULL
       AND COALESCE(NEW.infra_dispatch_done, FALSE) = FALSE THEN
      NEW.infra_dispatched_at := now();
      NEW.infra_dispatch_done := TRUE;
      NEW.infra_dispatched_by := COALESCE(NULLIF(btrim(NEW.last_update_by), ''), 'Sistema');
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.infra_status = 'in-progress' AND (OLD.infra_status IS DISTINCT FROM 'in-progress') THEN
    IF OLD.infra_dispatched_at IS NOT NULL OR NEW.infra_dispatched_at IS NOT NULL OR OLD.infra_dispatch_done = TRUE OR OLD.infra_status = 'done' THEN
      v_already_dispatched := TRUE;
    END IF;

    IF NOT v_already_dispatched THEN
      SELECT EXISTS (
        SELECT 1 FROM public.automation_dispatches
        WHERE LOWER(TRIM(client_name)) = LOWER(TRIM(NEW.client_name))
          AND LOWER(TRIM(system_type)) = LOWER(TRIM(NEW.system_type))
          AND automation_type = 'analise_infraestrutura'
      ) INTO v_already_dispatched;
    END IF;

    IF v_already_dispatched THEN
      NEW.infra_dispatched_at := COALESCE(OLD.infra_dispatched_at, NEW.infra_dispatched_at, now());
      NEW.infra_dispatch_done := TRUE;
      RETURN NEW;
    END IF;

    v_routing := public.resolve_event_routing_recipients('infra_started', NEW.id, NEW.system_type);
    IF COALESCE((v_routing->>'is_active')::boolean, TRUE) = FALSE THEN
      RETURN NEW;
    END IF;

    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_to_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'to_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_cc_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'cc_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_all_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'all_emails', '[]'::jsonb)) val;

    NEW.infra_dispatched_at := now();
    NEW.infra_dispatch_done := TRUE;
    NEW.infra_dispatched_by := COALESCE(NULLIF(btrim(NEW.last_update_by), ''), 'Sistema');

    BEGIN
      INSERT INTO public.automation_dispatches (
        project_id, client_name, system_type, ticket_number, automation_type,
        dispatched_at, dispatched_by, recipients, metadata
      ) VALUES (
        NEW.id, COALESCE(NEW.client_name, 'Cliente'), COALESCE(NEW.system_type, 'Sistema'), COALESCE(NEW.ticket_number, ''),
        'analise_infraestrutura', now(), NEW.infra_dispatched_by, v_all_emails,
        jsonb_build_object('source', 'trigger_first_start', 'to_emails', v_to_emails, 'cc_emails', v_cc_emails)
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Falha auditoria analise_infraestrutura: %', SQLERRM;
    END;

    v_payload := jsonb_build_object(
      'type', 'UPDATE',
      'table', 'projects',
      'schema', 'public',
      'record', row_to_json(NEW),
      'old_record', row_to_json(OLD),
      'to_emails', to_jsonb(v_to_emails),
      'cc_emails', to_jsonb(v_cc_emails),
      'recipients', to_jsonb(v_all_emails)
    );

    BEGIN
      PERFORM net.http_post(
        url := 'http://n8n.siplan.com.br:5678/webhook/analise-infraestrutura',
        body := v_payload,
        params := '{}'::jsonb,
        headers := '{"Content-Type": "application/json"}'::jsonb,
        timeout_milliseconds := 5000
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        PERFORM supabase_functions.http_request(
          'http://n8n.siplan.com.br:5678/webhook/analise-infraestrutura',
          'POST',
          '{"Content-type":"application/json"}',
          v_payload::text,
          '5000'
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Falha webhook analise-infraestrutura: %', SQLERRM;
      END;
    END;
  END IF;

  RETURN NEW;
END;
$function$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_handle_infra_dispatch' AND tgrelid = 'public.projects'::regclass)
     AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_z_handle_infra_dispatch' AND tgrelid = 'public.projects'::regclass) THEN
    ALTER TRIGGER trg_handle_infra_dispatch ON public.projects RENAME TO trg_z_handle_infra_dispatch;
  END IF;
END $$;

CREATE OR REPLACE TRIGGER trg_z_handle_infra_dispatch
  BEFORE INSERT OR UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_handle_infra_dispatch();

CREATE OR REPLACE FUNCTION public.fn_handle_adherence_dispatch()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_already_dispatched BOOLEAN := FALSE;
  v_routing JSONB;
  v_implementers JSONB;
  v_to_emails TEXT[];
  v_cc_emails TEXT[];
  v_all_emails TEXT[];
  v_payload JSONB;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.adherence_status = 'in-progress'
       AND NULLIF(btrim(COALESCE(NEW.ticket_number, '')), '') IS NOT NULL
       AND COALESCE(NEW.system_type, '') <> 'Modelos TN'
       AND COALESCE(NEW.is_deleted, FALSE) = FALSE
       AND NEW.adherence_dispatched_at IS NULL
       AND COALESCE(NEW.adherence_dispatch_done, FALSE) = FALSE THEN
      NEW.adherence_dispatched_at := now();
      NEW.adherence_dispatch_done := TRUE;
      NEW.adherence_dispatched_by := COALESCE(NULLIF(btrim(NEW.last_update_by), ''), 'Sistema');
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.adherence_status = 'in-progress' AND (OLD.adherence_status IS DISTINCT FROM 'in-progress') THEN
    IF OLD.adherence_dispatched_at IS NOT NULL OR NEW.adherence_dispatched_at IS NOT NULL OR OLD.adherence_dispatch_done = TRUE OR OLD.adherence_status = 'done' THEN
      v_already_dispatched := TRUE;
    END IF;

    IF NOT v_already_dispatched THEN
      SELECT EXISTS (
        SELECT 1 FROM public.automation_dispatches
        WHERE LOWER(TRIM(client_name)) = LOWER(TRIM(NEW.client_name))
          AND LOWER(TRIM(system_type)) = LOWER(TRIM(NEW.system_type))
          AND automation_type = 'analise_aderencia'
      ) INTO v_already_dispatched;
    END IF;

    IF v_already_dispatched THEN
      NEW.adherence_dispatched_at := COALESCE(OLD.adherence_dispatched_at, NEW.adherence_dispatched_at, now());
      NEW.adherence_dispatch_done := TRUE;
      RETURN NEW;
    END IF;

    v_routing := public.resolve_event_routing_recipients('adherence_started', NEW.id, NEW.system_type);
    IF COALESCE((v_routing->>'is_active')::boolean, TRUE) = FALSE THEN
      RETURN NEW;
    END IF;

    v_implementers := public.get_system_implementers_for_project(NEW.system_type);

    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_to_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'to_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_cc_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'cc_emails', '[]'::jsonb)) val;
    SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_all_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'all_emails', '[]'::jsonb)) val;

    NEW.adherence_dispatched_at := now();
    NEW.adherence_dispatch_done := TRUE;
    NEW.adherence_dispatched_by := COALESCE(NULLIF(btrim(NEW.last_update_by), ''), 'Sistema');

    BEGIN
      INSERT INTO public.automation_dispatches (
        project_id, client_name, system_type, ticket_number, automation_type,
        dispatched_at, dispatched_by, recipients, metadata
      ) VALUES (
        NEW.id, COALESCE(NEW.client_name, 'Cliente'), COALESCE(NEW.system_type, 'Sistema'), COALESCE(NEW.ticket_number, ''),
        'analise_aderencia', now(), NEW.adherence_dispatched_by, v_all_emails,
        jsonb_build_object(
          'source', 'trigger_first_start',
          'to_emails', v_to_emails,
          'cc_emails', v_cc_emails,
          'system_implementers', v_implementers
        )
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Falha auditoria analise_aderencia: %', SQLERRM;
    END;

    v_payload := jsonb_build_object(
      'type', 'UPDATE',
      'table', 'projects',
      'schema', 'public',
      'record', row_to_json(NEW),
      'old_record', row_to_json(OLD),
      'to_emails', to_jsonb(v_to_emails),
      'cc_emails', to_jsonb(v_cc_emails),
      'recipients', to_jsonb(v_all_emails),
      'system_implementers', v_implementers
    );

    BEGIN
      PERFORM net.http_post(
        url := 'http://n8n.siplan.com.br:5678/webhook/analise-aderencia',
        body := v_payload,
        params := '{}'::jsonb,
        headers := '{"Content-Type": "application/json"}'::jsonb,
        timeout_milliseconds := 5000
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        PERFORM supabase_functions.http_request(
          'http://n8n.siplan.com.br:5678/webhook/analise-aderencia',
          'POST',
          '{"Content-type":"application/json"}',
          v_payload::text,
          '5000'
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Falha webhook analise-aderencia: %', SQLERRM;
      END;
    END;
  END IF;

  RETURN NEW;
END;
$function$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_handle_adherence_dispatch' AND tgrelid = 'public.projects'::regclass)
     AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_z_handle_adherence_dispatch' AND tgrelid = 'public.projects'::regclass) THEN
    ALTER TRIGGER trg_handle_adherence_dispatch ON public.projects RENAME TO trg_z_handle_adherence_dispatch;
  END IF;
END $$;

CREATE OR REPLACE TRIGGER trg_z_handle_adherence_dispatch
  BEFORE INSERT OR UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_handle_adherence_dispatch();

REVOKE ALL ON FUNCTION public.fn_handle_infra_dispatch() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fn_handle_adherence_dispatch() FROM PUBLIC, anon;

-- ============================================================================
-- 5. Trigger AFTER INSERT unificado (Kick-off + Infra + Aderência) com FK OK
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_handle_project_initial_dispatches_after_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_already BOOLEAN := FALSE;
  v_routing JSONB;
  v_implementers JSONB;
  v_to_emails TEXT[];
  v_cc_emails TEXT[];
  v_all_emails TEXT[];
  v_payload JSONB;
  v_actor TEXT := COALESCE(NULLIF(btrim(NEW.last_update_by), ''), 'Sistema');
BEGIN
  IF NULLIF(btrim(COALESCE(NEW.ticket_number, '')), '') IS NULL
     OR COALESCE(NEW.system_type, '') = 'Modelos TN'
     OR COALESCE(NEW.is_deleted, FALSE) = TRUE THEN
    RETURN NEW;
  END IF;

  -- 5.1. KICK-OFF (novo_projeto_0800)
  SELECT EXISTS (
    SELECT 1 FROM public.automation_dispatches ad
    WHERE ad.automation_type = 'novo_projeto_0800'
      AND (
        ad.project_id = NEW.id
        OR (
          LOWER(TRIM(ad.client_name)) = LOWER(TRIM(NEW.client_name))
          AND LOWER(TRIM(ad.system_type)) = LOWER(TRIM(NEW.system_type))
          AND COALESCE(ad.ticket_number, '') = COALESCE(NEW.ticket_number, '')
        )
      )
  ) INTO v_already;

  IF NOT v_already THEN
    BEGIN
      INSERT INTO public.automation_dispatches (
        project_id, client_name, system_type, ticket_number, automation_type,
        dispatched_at, dispatched_by, recipients, metadata
      ) VALUES (
        NEW.id, COALESCE(NEW.client_name, 'Cliente'), COALESCE(NEW.system_type, 'Sistema'), COALESCE(NEW.ticket_number, ''),
        'novo_projeto_0800', now(), v_actor,
        ARRAY['marcus.vinicius@siplan.com.br', 'marcos.ortiz@siplan.com.br', 'bruno.fernandes@siplan.com.br'],
        jsonb_build_object('source', 'trigger_after_insert')
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Falha auditoria novo_projeto_0800: %', SQLERRM;
    END;

    v_payload := jsonb_build_object(
      'type', 'INSERT', 'table', 'projects', 'schema', 'public', 'record', row_to_json(NEW)
    );

    BEGIN
      PERFORM net.http_post(
        url := 'http://n8n.siplan.com.br:5678/webhook/novo-projeto-0800',
        body := v_payload, params := '{}'::jsonb,
        headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 5000
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        PERFORM supabase_functions.http_request(
          'http://n8n.siplan.com.br:5678/webhook/novo-projeto-0800',
          'POST', '{"Content-type":"application/json"}', v_payload::text, '5000'
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Falha webhook novo-projeto-0800: %', SQLERRM;
      END;
    END;
  END IF;

  -- 5.2. ANÁLISE DE INFRAESTRUTURA (analise_infraestrutura)
  IF NEW.infra_status = 'in-progress' AND COALESCE(NEW.infra_dispatch_done, FALSE) = TRUE THEN
    SELECT EXISTS (
      SELECT 1 FROM public.automation_dispatches ad
      WHERE LOWER(TRIM(ad.client_name)) = LOWER(TRIM(NEW.client_name))
        AND LOWER(TRIM(ad.system_type)) = LOWER(TRIM(NEW.system_type))
        AND ad.automation_type = 'analise_infraestrutura'
    ) INTO v_already;

    IF NOT v_already THEN
      v_routing := public.resolve_event_routing_recipients('infra_started', NEW.id, NEW.system_type);
      IF COALESCE((v_routing->>'is_active')::boolean, TRUE) = TRUE THEN
        SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_to_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'to_emails', '[]'::jsonb)) val;
        SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_cc_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'cc_emails', '[]'::jsonb)) val;
        SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_all_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'all_emails', '[]'::jsonb)) val;

        BEGIN
          INSERT INTO public.automation_dispatches (
            project_id, client_name, system_type, ticket_number, automation_type,
            dispatched_at, dispatched_by, recipients, metadata
          ) VALUES (
            NEW.id, COALESCE(NEW.client_name, 'Cliente'), COALESCE(NEW.system_type, 'Sistema'), COALESCE(NEW.ticket_number, ''),
            'analise_infraestrutura', now(), v_actor, v_all_emails,
            jsonb_build_object('source', 'trigger_after_insert', 'to_emails', v_to_emails, 'cc_emails', v_cc_emails)
          );
        EXCEPTION WHEN OTHERS THEN
          RAISE WARNING 'Falha auditoria analise_infraestrutura (INSERT): %', SQLERRM;
        END;

        v_payload := jsonb_build_object(
          'type', 'INSERT', 'table', 'projects', 'schema', 'public',
          'record', row_to_json(NEW),
          'old_record', jsonb_build_object('infra_status', 'todo', 'infra_dispatched_at', NULL, 'infra_dispatch_done', FALSE),
          'to_emails', to_jsonb(v_to_emails), 'cc_emails', to_jsonb(v_cc_emails), 'recipients', to_jsonb(v_all_emails)
        );

        BEGIN
          PERFORM net.http_post(
            url := 'http://n8n.siplan.com.br:5678/webhook/analise-infraestrutura',
            body := v_payload, params := '{}'::jsonb,
            headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 5000
          );
        EXCEPTION WHEN OTHERS THEN
          BEGIN
            PERFORM supabase_functions.http_request(
              'http://n8n.siplan.com.br:5678/webhook/analise-infraestrutura',
              'POST', '{"Content-type":"application/json"}', v_payload::text, '5000'
            );
          EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'Falha webhook analise-infraestrutura (INSERT): %', SQLERRM;
          END;
        END;
      END IF;
    END IF;
  END IF;

  -- 5.3. ANÁLISE DE ADERÊNCIA (analise_aderencia)
  IF NEW.adherence_status = 'in-progress' AND COALESCE(NEW.adherence_dispatch_done, FALSE) = TRUE THEN
    SELECT EXISTS (
      SELECT 1 FROM public.automation_dispatches ad
      WHERE LOWER(TRIM(ad.client_name)) = LOWER(TRIM(NEW.client_name))
        AND LOWER(TRIM(ad.system_type)) = LOWER(TRIM(NEW.system_type))
        AND ad.automation_type = 'analise_aderencia'
    ) INTO v_already;

    IF NOT v_already THEN
      v_routing := public.resolve_event_routing_recipients('adherence_started', NEW.id, NEW.system_type);
      IF COALESCE((v_routing->>'is_active')::boolean, TRUE) = TRUE THEN
        v_implementers := public.get_system_implementers_for_project(NEW.system_type);

        SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_to_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'to_emails', '[]'::jsonb)) val;
        SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_cc_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'cc_emails', '[]'::jsonb)) val;
        SELECT COALESCE(array_agg(val), '{}'::text[]) INTO v_all_emails FROM jsonb_array_elements_text(COALESCE(v_routing->'all_emails', '[]'::jsonb)) val;

        BEGIN
          INSERT INTO public.automation_dispatches (
            project_id, client_name, system_type, ticket_number, automation_type,
            dispatched_at, dispatched_by, recipients, metadata
          ) VALUES (
            NEW.id, COALESCE(NEW.client_name, 'Cliente'), COALESCE(NEW.system_type, 'Sistema'), COALESCE(NEW.ticket_number, ''),
            'analise_aderencia', now(), v_actor, v_all_emails,
            jsonb_build_object(
              'source', 'trigger_after_insert', 'to_emails', v_to_emails, 'cc_emails', v_cc_emails,
              'system_implementers', v_implementers
            )
          );
        EXCEPTION WHEN OTHERS THEN
          RAISE WARNING 'Falha auditoria analise_aderencia (INSERT): %', SQLERRM;
        END;

        v_payload := jsonb_build_object(
          'type', 'INSERT', 'table', 'projects', 'schema', 'public',
          'record', row_to_json(NEW),
          'old_record', jsonb_build_object('adherence_status', 'todo', 'adherence_dispatched_at', NULL, 'adherence_dispatch_done', FALSE),
          'to_emails', to_jsonb(v_to_emails), 'cc_emails', to_jsonb(v_cc_emails), 'recipients', to_jsonb(v_all_emails),
          'system_implementers', v_implementers
        );

        BEGIN
          PERFORM net.http_post(
            url := 'http://n8n.siplan.com.br:5678/webhook/analise-aderencia',
            body := v_payload, params := '{}'::jsonb,
            headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 5000
          );
        EXCEPTION WHEN OTHERS THEN
          BEGIN
            PERFORM supabase_functions.http_request(
              'http://n8n.siplan.com.br:5678/webhook/analise-aderencia',
              'POST', '{"Content-type":"application/json"}', v_payload::text, '5000'
            );
          EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'Falha webhook analise-aderencia (INSERT): %', SQLERRM;
          END;
        END;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'n8n_novo_projeto_0800' AND tgrelid = 'public.projects'::regclass)
     AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_z_after_insert_initial_dispatches' AND tgrelid = 'public.projects'::regclass) THEN
    ALTER TRIGGER n8n_novo_projeto_0800 ON public.projects RENAME TO trg_z_after_insert_initial_dispatches;
  END IF;
END $$;

CREATE OR REPLACE TRIGGER trg_z_after_insert_initial_dispatches
  AFTER INSERT ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_handle_project_initial_dispatches_after_insert();

REVOKE ALL ON FUNCTION public.fn_handle_project_initial_dispatches_after_insert() FROM PUBLIC, anon;

-- ============================================================================
-- 6. Backfill retroativo de auditoria de Kick-off (novo_projeto_0800)
-- ============================================================================
INSERT INTO public.automation_dispatches (
  project_id, client_name, system_type, ticket_number, automation_type,
  dispatched_at, dispatched_by, recipients, metadata
)
SELECT
  p.id,
  COALESCE(p.client_name, 'Cliente'),
  COALESCE(p.system_type, 'Sistema'),
  COALESCE(p.ticket_number, ''),
  'novo_projeto_0800',
  COALESCE(p.created_at, now()),
  'retroactive_backfill',
  ARRAY['marcus.vinicius@siplan.com.br', 'marcos.ortiz@siplan.com.br', 'bruno.fernandes@siplan.com.br'],
  jsonb_build_object('note', 'Backfill retroativo de auditoria Kick-off para projetos já cadastrados')
FROM public.projects p
WHERE NULLIF(btrim(COALESCE(p.ticket_number, '')), '') IS NOT NULL
  AND COALESCE(p.system_type, '') <> 'Modelos TN'
  AND NOT EXISTS (
    SELECT 1 FROM public.automation_dispatches ad
    WHERE ad.project_id = p.id
      AND ad.automation_type = 'novo_projeto_0800'
  );

-- ============================================================================
-- 7. Reforço defensivo do trigger DTC para suportar INSERT ou UPDATE
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_handle_knowledge_transition_dispatch()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_already_dispatched BOOLEAN := FALSE;
  v_old_status TEXT := NULL;
  v_old_dispatched_at TIMESTAMPTZ := NULL;
  v_old_dispatch_done BOOLEAN := FALSE;
  v_old_dispatched_by TEXT := NULL;
  v_old_record_json JSONB;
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

  IF TG_OP = 'UPDATE' THEN
    v_old_status := OLD.status;
    v_old_dispatched_at := OLD.email_dispatched_at;
    v_old_dispatch_done := COALESCE(OLD.email_dispatch_done, FALSE);
    v_old_dispatched_by := OLD.email_dispatched_by;
    v_old_record_json := row_to_json(OLD)::jsonb;
  ELSE
    v_old_status := NULL;
    v_old_dispatched_at := NULL;
    v_old_dispatch_done := FALSE;
    v_old_dispatched_by := NULL;
    v_old_record_json := jsonb_build_object(
      'status', 'draft',
      'email_dispatch_done', FALSE,
      'email_dispatched_at', NULL
    );
  END IF;

  IF NEW.status = 'completed' AND (v_old_status IS DISTINCT FROM 'completed') THEN
    IF v_old_dispatched_at IS NOT NULL OR v_old_dispatch_done = TRUE OR COALESCE(NEW.email_dispatch_done, FALSE) = TRUE THEN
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
      NEW.email_dispatched_at := COALESCE(v_old_dispatched_at, NEW.email_dispatched_at, now());
      NEW.email_dispatch_done := TRUE;
      NEW.email_dispatched_by := COALESCE(v_old_dispatched_by, NEW.email_dispatched_by, 'Sistema');
      RETURN NEW;
    END IF;

    SELECT
      p.id, p.client_name, p.system_type, p.specialty, p.ticket_number,
      p.legacy_system, p.project_leader, p.implementation_responsible,
      p.implementation_phase1, p.post_start_date, p.post_end_date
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

    IF NULLIF(btrim(COALESCE(NEW.pdf_storage_path, '')), '') IS NOT NULL THEN
      v_attachments := v_attachments || jsonb_build_array(
        jsonb_build_object(
          'kind', 'dtc_pdf', 'category', 'dtc',
          'name', regexp_replace(NEW.pdf_storage_path, '^.*/', ''),
          'label', 'Documento de Transição (PDF Oficial)',
          'storagePath', NEW.pdf_storage_path, 'mimeType', 'application/pdf'
        )
      );
    END IF;

    IF NULLIF(btrim(COALESCE(NEW.html_storage_path, '')), '') IS NOT NULL THEN
      v_attachments := v_attachments || jsonb_build_array(
        jsonb_build_object(
          'kind', 'dtc_html', 'category', 'dtc',
          'name', regexp_replace(NEW.html_storage_path, '^.*/', ''),
          'label', 'Documento de Transição (HTML Interativo)',
          'storagePath', NEW.html_storage_path, 'mimeType', 'text/html'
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
              'kind', 'signed_document', 'id', elem->>'id',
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
        project_id, client_name, system_type, ticket_number, automation_type,
        dispatched_at, dispatched_by, recipients, metadata
      ) VALUES (
        NEW.project_id, COALESCE(v_project.client_name, 'Cliente'), COALESCE(v_project.system_type, 'Sistema'), COALESCE(v_project.ticket_number, ''),
        'transicao_conhecimento_concluida', now(), NEW.email_dispatched_by, v_recipients,
        jsonb_build_object(
          'source', 'trigger_dtc_completed', 'transition_id', NEW.id,
          'pdf_storage_path', NEW.pdf_storage_path, 'html_storage_path', NEW.html_storage_path,
          'signed_attachments_count', jsonb_array_length(v_signed_attachments),
          'attachments', v_attachments, 'to_emails', v_to_emails, 'cc_emails', v_cc_emails,
          'recipients_by_bucket', v_recipients_by_bucket
        )
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Falha auditoria transicao_conhecimento_concluida: %', SQLERRM;
    END;

    v_payload := jsonb_build_object(
      'type', TG_OP, 'table', 'project_knowledge_transitions', 'schema', 'public',
      'record', row_to_json(NEW), 'old_record', v_old_record_json, 'project', row_to_json(v_project),
      'submitted_by_profile', jsonb_build_object('id', NEW.submitted_by, 'full_name', COALESCE(v_author_name, NEW.email_dispatched_by), 'email', COALESCE(v_author_email, '')),
      'to_emails', to_jsonb(v_to_emails), 'cc_emails', to_jsonb(v_cc_emails),
      'recipients', to_jsonb(v_recipients), 'recipients_by_bucket', v_recipients_by_bucket,
      'attachments', v_attachments, 'summary', v_summary
    );

    BEGIN
      PERFORM net.http_post(
        url := 'http://n8n.siplan.com.br:5678/webhook/transicao-concluida',
        body := v_payload, params := '{}'::jsonb,
        headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 5000
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        PERFORM supabase_functions.http_request(
          'http://n8n.siplan.com.br:5678/webhook/transicao-concluida',
          'POST', '{"Content-type":"application/json"}', v_payload::text, '5000'
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'Falha webhook transicao-concluida: %', SQLERRM;
      END;
    END;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE TRIGGER trg_project_knowledge_transitions_dispatch
  BEFORE INSERT OR UPDATE ON public.project_knowledge_transitions
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_handle_knowledge_transition_dispatch();

REVOKE ALL ON FUNCTION public.fn_handle_knowledge_transition_dispatch() FROM PUBLIC, anon;

-- ============================================================================
-- 8. Desativar trigger legado obsoleto de /conversao-criada
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'n8n_conversao_criada' AND tgrelid = 'public.conversion_queue'::regclass) THEN
    ALTER TABLE public.conversion_queue DISABLE TRIGGER n8n_conversao_criada;
  END IF;
END $$;

-- ============================================================================
-- 9. Changelog In-App (idempotente)
-- ============================================================================
INSERT INTO public.notifications (
  category, type, permission_resource, title, message, action_url
)
SELECT
  'changelog',
  'release_improvement',
  'admin_notifications',
  'Roteamento de Gestão de Agendas, Implantadores na Aderência e Disparos Iniciais Blindados',
  'Criado o papel operacional Gestão de Agendas (Maria Santos, Lunna Santana e Marcus Ortiz) para o disparo exclusivo de Análise de Aderência com indicação dinâmica dos implantadores do sistema e aviso de férias, além da correção dos 3 disparos iniciais na criação de projetos (Kick-off, Infra e Aderência) com trava atômica anti-duplicidade.',
  '/admin/notifications'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.notifications
  WHERE category = 'changelog'
    AND type = 'release_improvement'
    AND permission_resource = 'admin_notifications'
    AND title = 'Roteamento de Gestão de Agendas, Implantadores na Aderência e Disparos Iniciais Blindados'
);
