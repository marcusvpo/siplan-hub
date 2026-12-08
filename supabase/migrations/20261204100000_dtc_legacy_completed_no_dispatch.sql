-- Migration: Finalizar os 4 DTCs migrados de cadastros anteriores SEM disparar e-mail
-- e adicionar colunas de controle explícito (email_dispatch_skipped / email_dispatch_skip_reason).
-- Data: 2026-12-04
-- Projeto: Siplan HUB (okvufcwkophaadttmjwa)

-- 1. Colunas explícitas de dispensa de disparo automático (ex.: registros legados migrados)
ALTER TABLE public.project_knowledge_transitions
  ADD COLUMN IF NOT EXISTS email_dispatch_skipped BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS email_dispatch_skip_reason TEXT;

-- 2. Atualizar trigger function preservando toda a lógica existente e respeitando email_dispatch_skipped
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
    -- Respeita dispensa explícita de disparo (ex.: DTCs migrados de cadastros anteriores)
    IF COALESCE(NEW.email_dispatch_skipped, FALSE) = TRUE THEN
      RETURN NEW;
    END IF;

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

-- 3. Finalizar os 4 registros migrados de cadastros anteriores SEM disparar e-mail
UPDATE public.project_knowledge_transitions
SET
  status = 'completed',
  email_dispatch_skipped = TRUE,
  email_dispatch_skip_reason = 'Cadastro anterior migrado (sem disparo automático)',
  email_dispatch_done = FALSE,
  email_dispatched_at = NULL,
  submitted_at = COALESCE(submitted_at, updated_at, now())
WHERE project_id IN (
  '861b3802-1919-4f13-9912-be3517b68446', -- GUARULHOS - 3º TABELIÃO DE NOTAS (#725384)
  'a6d2cd35-f975-4914-977e-2e205756fe85', -- FRANCA - REGISTRO DE IMOVEIS E ANEXOS 01 (#705247)
  'f1b50c51-a0da-41eb-adf8-a9c0d8928838', -- SÃO JOSÉ DO RIO PRETO - TABELIONATO DE NOTAS 04 (#711915)
  'f1e1f001-1887-4841-9c17-95ac880d283c'  -- CATANDUVA - REGISTRO DE IMOVEIS E ANEXOS 01 (#724462)
);
