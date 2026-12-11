-- E-mails da Conversão ↔ Homologação numa única conversa por conversão.
--
-- * conversion_queue guarda o threadId do Gmail, o Message-ID real do 1º e-mail
--   e o assunto fixo da conversa (gravados pelo n8n via set_conversion_email_thread).
-- * emit_conversion_event passa a mandar os dados de conversa (Message-ID, In-Reply-To,
--   assunto fixo, is_first_message), prazo, histórico de rodadas, apontamentos completos
--   e aceita o evento novo conversion_completed.
-- * complete_conversion emite conversion_completed (com as pendências registradas).
-- * Pendências (conversion_issues) abertas/editadas depois NÃO disparam e-mail.

-- 1. Colunas da conversa ------------------------------------------------------
ALTER TABLE public.conversion_queue
  ADD COLUMN IF NOT EXISTS email_thread_id text,
  ADD COLUMN IF NOT EXISTS email_thread_message_id text,
  ADD COLUMN IF NOT EXISTS email_thread_subject text;

COMMENT ON COLUMN public.conversion_queue.email_thread_id IS
  'threadId do Gmail da conversa de e-mails Conversão ↔ Homologação (gravado pelo n8n).';
COMMENT ON COLUMN public.conversion_queue.email_thread_message_id IS
  'Message-ID real do 1º e-mail da conversa; usado em In-Reply-To/References das respostas.';
COMMENT ON COLUMN public.conversion_queue.email_thread_subject IS
  'Assunto fixo da conversa de e-mails (sem nº de rodada nem status).';

-- 2. Callback do n8n (somente service_role) ------------------------------------
CREATE OR REPLACE FUNCTION public.set_conversion_email_thread(
  p_queue_id uuid,
  p_thread_id text,
  p_message_id text,
  p_subject text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_q public.conversion_queue%ROWTYPE;
BEGIN
  -- O 1º valor gravado vence: a conversa nunca troca de thread.
  UPDATE public.conversion_queue
     SET email_thread_id = COALESCE(email_thread_id, NULLIF(btrim(p_thread_id), '')),
         email_thread_message_id = COALESCE(email_thread_message_id, NULLIF(btrim(p_message_id), '')),
         email_thread_subject = COALESCE(email_thread_subject, NULLIF(btrim(p_subject), ''))
   WHERE id = p_queue_id
  RETURNING * INTO v_q;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'queue_not_found' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'queue_id', v_q.id,
    'email_thread_id', v_q.email_thread_id,
    'email_thread_message_id', v_q.email_thread_message_id,
    'email_thread_subject', v_q.email_thread_subject
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.set_conversion_email_thread(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_conversion_email_thread(uuid, text, text, text) TO service_role;

-- 3. Regra de roteamento do evento de conclusão -------------------------------
-- TO = Conversão (+ analista da fila e implantador da rodada, somados na função);
-- sem implantador na rodada, entram os implantadores do sistema (roteamento do envio).
INSERT INTO public.notification_routing_rules (
  event_key, event_label, description, stage, is_active, filter_by_project_system,
  inapp_role_slugs, inapp_teams, email_to_role_slugs, email_cc_role_slugs,
  include_project_implementer, include_stage_responsible, include_admins_inapp,
  extra_emails, extra_cc_emails, updated_at
) VALUES (
  'conversion_completed', 'Conversão concluída',
  'Conversão concluída pela equipe de Conversão, com ou sem pendências. Resposta na mesma conversa de e-mail da homologação.',
  'conversion', TRUE, TRUE,
  ARRAY['conversao', 'implantacao_bko'], '{}'::text[],
  ARRAY['conversao'], ARRAY['implantacao_bko'],
  TRUE, TRUE, FALSE,
  '{}'::text[], ARRAY['marcos.ortiz@siplan.com.br'], NOW()
)
ON CONFLICT (event_key) DO NOTHING;

-- 4. emit_conversion_event ------------------------------------------------------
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
  v_sys_routing JSONB;
  v_to TEXT[] := '{}'::text[];
  v_cc TEXT[] := '{}'::text[];
  v_all TEXT[] := '{}'::text[];
  v_inapp UUID[] := '{}'::uuid[];
  v_email TEXT;
  v_items JSONB;
  v_items_detail JSONB;
  v_history JSONB;
  v_issues JSONB := '[]'::jsonb;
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
  v_is_first BOOLEAN;
  v_thread_root TEXT;
  v_message_id TEXT;
  v_subject TEXT;
  v_deadline DATE;
  v_hub CONSTANT TEXT := 'https://hub.siplan.com.br';
  v_url CONSTANT TEXT := 'http://n8n.siplan.com.br:5678/webhook/conversion-homologation-event';
  v_thread_events CONSTANT TEXT[] := ARRAY[
    'conversion_homologation_sent', 'conversion_homologation_resent',
    'conversion_homologation_issues', 'conversion_homologation_approved',
    'conversion_completed'
  ];
BEGIN
  IF NOT (p_event_key = ANY (v_thread_events)) THEN
    RAISE EXCEPTION 'invalid_event_key: %', p_event_key USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_round FROM public.conversion_homologation_rounds WHERE id = p_round_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'round_not_found' USING ERRCODE = 'P0002';
  END IF;
  SELECT * INTO v_queue FROM public.conversion_queue WHERE id = v_round.queue_id;
  SELECT p.id, p.client_name, p.ticket_number, p.system_type,
         COALESCE(NULLIF(btrim(v_round.legacy_system), ''), p.legacy_system) AS legacy_system,
         COALESCE(p.implementation_start_date::date, p.start_date_actual) AS deployment_start_date,
         p.implementation_phase1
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
  IF p_event_key = 'conversion_completed' AND v_round.assigned_analyst_id IS NULL THEN
    -- Sem implantador na rodada: todos os implantadores do sistema (mesmo roteamento do envio).
    v_sys_routing := public.resolve_event_routing_recipients('conversion_homologation_sent', v_round.project_id, NULL);
  END IF;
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
  ELSIF p_event_key = 'conversion_completed' THEN
    -- TO = analista da Conversão + implantador da rodada (ou todos os implantadores do sistema).
    v_to := v_to || ARRAY(
      SELECT lower(btrim(pr.email))
      FROM public.profiles pr
      WHERE pr.id IN (v_queue.assigned_to, v_round.assigned_analyst_id)
        AND pr.is_active = TRUE
        AND COALESCE(btrim(pr.email), '') <> ''
    );
    IF v_sys_routing IS NOT NULL THEN
      v_to := v_to || ARRAY(
        SELECT val FROM jsonb_array_elements_text(COALESCE(v_sys_routing->'to_emails', '[]'::jsonb)) val
      );
    END IF;
    IF v_queue.assigned_to IS NOT NULL THEN
      v_inapp := array_append(v_inapp, v_queue.assigned_to);
    END IF;
    IF v_round.assigned_analyst_id IS NOT NULL THEN
      v_inapp := array_append(v_inapp, v_round.assigned_analyst_id);
    END IF;
  END IF;

  SELECT COALESCE(array_agg(DISTINCT t ORDER BY t), '{}'::text[]) INTO v_to
  FROM unnest(v_to) t
  WHERE t IS NOT NULL AND btrim(t) <> '';
  SELECT COALESCE(array_agg(DISTINCT c ORDER BY c), '{}'::text[]) INTO v_cc
  FROM unnest(v_cc) c
  WHERE c IS NOT NULL AND btrim(c) <> '' AND NOT (c = ANY(v_to));
  SELECT COALESCE(array_agg(DISTINCT e ORDER BY e), '{}'::text[]) INTO v_all
  FROM unnest(v_to || v_cc) e;

  -- Itens (compatibilidade): os desta rodada + os ainda não validados de rodadas anteriores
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

  -- Apontamentos completos de toda a conversão (o n8n filtra por evento)
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'id', i.id,
           'round_id', i.round_id,
           'round_number', r.round_number,
           'is_current_round', i.round_id = p_round_id,
           'routine_name', i.routine_name,
           'description', i.description,
           'status', i.status,
           'evidence_urls', COALESCE(to_jsonb(i.evidence_urls), '[]'::jsonb),
           'resolution_note', i.resolution_note,
           'resolved_by_name', i.resolved_by_name
         ) ORDER BY r.round_number, i.created_at), '[]'::jsonb)
  INTO v_items_detail
  FROM public.conversion_round_items i
  JOIN public.conversion_homologation_rounds r ON r.id = i.round_id
  WHERE r.queue_id = v_round.queue_id;

  -- Rodadas anteriores
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'round_number', r.round_number,
           'scope_label', r.scope_label,
           'status', r.status,
           'verdict', CASE r.status
             WHEN 'approved' THEN 'approved'
             WHEN 'partially_approved' THEN 'partially_approved'
             WHEN 'returned_issues' THEN 'issues_found'
             ELSE NULL END,
           'review_summary_text', r.review_summary_text,
           'reviewed_by_name', r.reviewed_by_name,
           'sent_at', r.sent_at,
           'reviewed_at', r.reviewed_at,
           'items_count', (SELECT count(*) FROM public.conversion_round_items ci WHERE ci.round_id = r.id)
         ) ORDER BY r.round_number), '[]'::jsonb)
  INTO v_history
  FROM public.conversion_homologation_rounds r
  WHERE r.queue_id = v_round.queue_id
    AND r.round_number < v_round.round_number;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'id', a.id, 'kind', a.kind, 'label', a.label, 'url', a.url,
           'created_by_name', a.created_by_name
         ) ORDER BY a.created_at), '[]'::jsonb)
  INTO v_artifacts
  FROM public.conversion_artifacts a
  WHERE a.round_id = p_round_id;

  IF p_event_key = 'conversion_completed' THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
             'id', ci.id,
             'title', ci.title,
             'description', ci.description,
             'status', ci.status,
             'priority', ci.priority,
             'assigned_to_name', ci.assigned_to_name,
             'ticket_number_0800', ci.ticket_number_0800
           ) ORDER BY ci.created_at), '[]'::jsonb)
    INTO v_issues
    FROM public.conversion_issues ci
    WHERE ci.queue_id = v_round.queue_id
      AND ci.status IN ('open', 'in_progress');
  END IF;

  IF p_event_key IN ('conversion_homologation_sent', 'conversion_homologation_resent') THEN
    v_performed_by := v_round.sent_by_name;
    v_verdict := NULL;
    v_action_url := '/implantadores/homologation?projectId=' || v_round.project_id::text;
  ELSIF p_event_key = 'conversion_completed' THEN
    SELECT COALESCE(NULLIF(btrim(pr.full_name), ''), pr.email) INTO v_performed_by
    FROM public.profiles pr WHERE pr.id = auth.uid();
    v_performed_by := COALESCE(v_performed_by, v_queue.assigned_to_name);
    v_verdict := CASE v_round.status
      WHEN 'approved' THEN 'approved'
      WHEN 'partially_approved' THEN 'partially_approved'
      WHEN 'returned_issues' THEN 'issues_found'
      ELSE NULL
    END;
    v_action_url := '/conversion/atividades?projectId=' || v_round.project_id::text;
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
    WHEN 'conversion_completed' THEN
      v_title := 'Conversão concluída: ' || COALESCE(v_proj.client_name, 'Cliente');
      v_message := COALESCE(v_performed_by, 'A Conversão') || ' concluiu a conversão'
        || CASE WHEN COALESCE(v_queue.completed_with_issues, FALSE)
             THEN ' com ' || jsonb_array_length(v_issues) || ' pendência(s).'
             ELSE ' sem pendências.' END;
    ELSE
      v_title := 'Conversão homologada: ' || COALESCE(v_proj.client_name, 'Cliente');
      v_message := COALESCE(v_performed_by, 'O implantador') || ' aprovou a rodada ' || v_round.round_number
        || ' (' || v_round.scope_label || ').';
  END CASE;

  -- Conversa única por conversão -------------------------------------------
  v_thread_root := '<conv-' || v_round.queue_id::text || '@siplan-hub.local>';
  v_is_first := NOT EXISTS (
    SELECT 1 FROM public.automation_dispatches d
    WHERE d.automation_type = ANY (v_thread_events)
      AND d.metadata->>'queue_id' = v_round.queue_id::text
  ) AND v_queue.email_thread_id IS NULL;
  v_message_id := CASE WHEN v_is_first THEN v_thread_root ELSE
    '<conv-' || v_round.queue_id::text || '-' || p_event_key || '-' || v_round.round_number
    || '-' || extract(epoch from clock_timestamp())::bigint || '@siplan-hub.local>' END;
  v_subject := COALESCE(
    NULLIF(btrim(v_queue.email_thread_subject), ''),
    'Homologação de Conversão · ' || COALESCE(NULLIF(btrim(v_proj.client_name), ''), 'Cliente')
      || CASE WHEN NULLIF(btrim(v_proj.ticket_number), '') IS NOT NULL
              THEN ' · Chamado ' || btrim(v_proj.ticket_number) ELSE '' END
  );
  IF v_queue.email_thread_subject IS NULL AND cardinality(v_all) > 0 THEN
    -- Assunto congelado no 1º envio: renomear o cliente depois não quebra a conversa.
    UPDATE public.conversion_queue SET email_thread_subject = v_subject WHERE id = v_round.queue_id;
  END IF;
  v_deadline := public.conversion_homologation_deadline(public.project_phase1_start_date(v_proj.implementation_phase1));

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
      'inapp_notified', v_notified,
      'email_message_id', v_message_id,
      'is_first_message', v_is_first
    )
  );

  v_payload := jsonb_build_object(
    'event_key', p_event_key,
    'project_id', v_round.project_id,
    'queue_id', v_round.queue_id,
    'round_id', p_round_id,
    'round_number', v_round.round_number,
    'round_status', v_round.status,
    'scope_label', v_round.scope_label,
    'client_name', v_proj.client_name,
    'ticket_number', v_proj.ticket_number,
    'ticket_label', 'Nº Chamado',
    'ellevo_os_number', v_round.ellevo_os_number,
    'system_type', v_proj.system_type,
    'legacy_system', v_proj.legacy_system,
    'deployment_start_date', v_proj.deployment_start_date,
    'deadline_date', to_char(v_deadline, 'DD/MM/YYYY'),
    'conversion_analyst_name', v_queue.assigned_to_name,
    'homologation_analyst_name', v_round.assigned_analyst_name,
    'implementers_label', COALESCE(NULLIF(btrim(v_round.assigned_analyst_name), ''),
                                   'Todos implantadores do sistema ' || COALESCE(v_proj.system_type, '')),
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
    'items_detail', v_items_detail,
    'history', v_history,
    'artifacts', v_artifacts,
    'completed_with_issues', COALESCE(v_queue.completed_with_issues, FALSE),
    'completed_at', v_queue.completed_at,
    'issues', v_issues,
    'hub_conversion_url', v_hub || '/conversion/atividades?projectId=' || v_round.project_id::text,
    'hub_homologation_url', v_hub || '/implantadores/homologation?projectId=' || v_round.project_id::text,
    'email_thread_root_id', v_thread_root,
    'email_message_id', v_message_id,
    'email_in_reply_to', COALESCE(NULLIF(btrim(v_queue.email_thread_message_id), ''), v_thread_root),
    'email_thread_id', v_queue.email_thread_id,
    'email_subject', v_subject,
    'is_first_message', v_is_first,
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
    'inapp_notified', v_notified,
    'is_first_message', v_is_first
  );
END;
$function$;

-- 5. complete_conversion emite conversion_completed --------------------------
CREATE OR REPLACE FUNCTION public.complete_conversion(p_queue_id uuid, p_issues jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_name text;
  v_q public.conversion_queue%ROWTYPE;
  v_issue jsonb;
  v_count integer := 0;
  v_title text;
  v_priority text;
  v_assigned uuid;
  v_assigned_name text;
  v_email jsonb := NULL;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF NOT public.has_permission(v_uid, 'conversion_home', 'edit') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_q FROM public.conversion_queue WHERE id = p_queue_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'queue_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_q.queue_status = 'done' THEN
    RAISE EXCEPTION 'already_done' USING ERRCODE = '22023';
  END IF;
  IF v_q.queue_status NOT IN ('approved', 'homologation', 'awaiting_homologation', 'homologation_issues', 'in_progress', 'pending') THEN
    RAISE EXCEPTION 'invalid_status: %', v_q.queue_status USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(NULLIF(btrim(full_name), ''), email, 'Usuário') INTO v_name
    FROM public.profiles WHERE id = v_uid;

  IF jsonb_typeof(COALESCE(p_issues, '[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'invalid_issues' USING ERRCODE = '22023';
  END IF;

  FOR v_issue IN SELECT * FROM jsonb_array_elements(COALESCE(p_issues, '[]'::jsonb)) LOOP
    v_title := NULLIF(btrim(v_issue->>'title'), '');
    IF v_title IS NULL THEN
      RAISE EXCEPTION 'issue_title_required' USING ERRCODE = '22023';
    END IF;
    v_priority := COALESCE(NULLIF(v_issue->>'priority', ''), 'medium');
    IF v_priority NOT IN ('low', 'medium', 'high', 'critical') THEN
      v_priority := 'medium';
    END IF;
    v_assigned := COALESCE(NULLIF(v_issue->>'assigned_to', '')::uuid, v_q.assigned_to);
    SELECT COALESCE(NULLIF(btrim(full_name), ''), email) INTO v_assigned_name
      FROM public.profiles WHERE id = v_assigned;

    INSERT INTO public.conversion_issues (
      project_id, queue_id, round_id, title, description, status, priority,
      ticket_number_0800, assigned_to, assigned_to_name, reported_by,
      issue_kind, source_round_item_id
    ) VALUES (
      v_q.project_id, v_q.id, v_q.current_round_id, v_title,
      NULLIF(btrim(v_issue->>'description'), ''), 'open', v_priority,
      NULLIF(btrim(v_issue->>'ticket_number_0800'), ''), v_assigned, v_assigned_name, v_name,
      'homologation_followup', NULLIF(v_issue->>'source_round_item_id', '')::uuid
    );
    v_count := v_count + 1;
  END LOOP;

  UPDATE public.conversion_queue
     SET queue_status = 'done',
         completed_at = now(),
         completed_with_issues = (v_count > 0),
         updated_at = now()
   WHERE id = v_q.id;

  INSERT INTO public.homologation_events (
    project_id, queue_id, round_id, from_status, to_status, performed_by, performed_by_name, notes, issues_count
  ) VALUES (
    v_q.project_id, v_q.id, v_q.current_round_id, v_q.queue_status, 'done', v_uid, v_name,
    CASE WHEN v_count > 0
      THEN format('Conversão concluída com %s pendência(s).', v_count)
      ELSE 'Conversão concluída sem pendências.'
    END,
    v_count
  );

  -- E-mail de conclusão: resposta na conversa da homologação. Sem rodada, não há conversa.
  -- Falha no disparo nunca impede a conclusão.
  IF v_q.current_round_id IS NOT NULL THEN
    BEGIN
      v_email := public.emit_conversion_event(v_q.current_round_id, 'conversion_completed');
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Falha ao emitir conversion_completed (%): %', v_q.id, SQLERRM;
      v_email := jsonb_build_object('dispatched', FALSE, 'reason', 'emit_failed');
    END;
  END IF;

  RETURN jsonb_build_object(
    'queue_id', v_q.id,
    'issues_created', v_count,
    'completed_with_issues', v_count > 0,
    'email', v_email
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_conversion(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_conversion(uuid, jsonb) TO authenticated;

-- 6. Changelog --------------------------------------------------------------------
INSERT INTO public.notifications (category, type, permission_resource, title, message, action_url)
SELECT 'changelog', 'release_feature', 'conversion_home',
  'Conversão e Homologação: e-mails numa única conversa',
  'Os e-mails da Conversão e da Homologação agora saem numa única conversa por conversão: o envio para homologação '
  || 'abre o e-mail e a devolução com inconsistências, o reenvio, a aprovação (total ou parcial) e a conclusão da conversão '
  || 'chegam como respostas no mesmo e-mail. A conclusão destaca quando a conversão foi concluída com pendências.',
  '/conversion/atividades'
WHERE NOT EXISTS (
  SELECT 1 FROM public.notifications
  WHERE category = 'changelog'
    AND type = 'release_feature'
    AND title = 'Conversão e Homologação: e-mails numa única conversa'
);
