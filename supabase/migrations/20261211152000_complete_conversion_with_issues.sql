-- Conclusão da conversão com sinalização de pendências (decisão de 11/12/2026).
--
-- * conversion_queue.completed_with_issues: a Conversão concluiu, mas ficaram
--   pendências (as mesmas da aba "Pendências", em conversion_issues).
-- * conversion_issues.source_round_item_id: pendência que nasceu de um
--   apontamento da homologação ainda aberto.
-- * RPC complete_conversion(queue_id, issues): conclui e cria as pendências na
--   mesma transação.
--
-- O e-mail "Conversão concluída" (na mesma conversa da homologação) ainda NÃO é
-- disparado aqui: o evento 'conversion_completed' entra quando o workflow do
-- n8n souber tratá-lo (bloco 7 do plano).

ALTER TABLE public.conversion_queue
  ADD COLUMN IF NOT EXISTS completed_with_issues boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.conversion_queue.completed_with_issues IS
  'Conversão concluída com pendências registradas em conversion_issues.';

ALTER TABLE public.conversion_issues
  ADD COLUMN IF NOT EXISTS source_round_item_id uuid
    REFERENCES public.conversion_round_items(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_conversion_issues_source_round_item
  ON public.conversion_issues(source_round_item_id)
  WHERE source_round_item_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.complete_conversion(
  p_queue_id uuid,
  p_issues jsonb DEFAULT '[]'::jsonb
)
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

  RETURN jsonb_build_object('queue_id', v_q.id, 'issues_created', v_count, 'completed_with_issues', v_count > 0);
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_conversion(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_conversion(uuid, jsonb) TO authenticated;

INSERT INTO public.notifications (category, type, permission_resource, title, message, action_url)
SELECT 'changelog', 'release_feature', 'conversion_home',
  'Conversão: fila por analista, Finalizadas e Etapa 3 sincronizada',
  'A Gestão de Conversão abre na sua fila, a coluna "Aguardando" virou "Novas Conversões" (sem projetos pausados ou já em Implantação), '
  || 'há a aba "Finalizadas" para resgatar pendências, a conclusão permite registrar pendências e a Etapa 3 do projeto passa a refletir '
  || 'automaticamente a Conversão e a Homologação. O prazo da homologação é o último dia útil antes do início da Implantação.',
  '/conversion/atividades'
WHERE NOT EXISTS (
  SELECT 1 FROM public.notifications
  WHERE category = 'changelog'
    AND type = 'release_feature'
    AND title = 'Conversão: fila por analista, Finalizadas e Etapa 3 sincronizada'
);
