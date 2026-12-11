-- Etapa 3 "Conversão de Dados" de /projects passa a ser derivada da fila de
-- Conversão e das rodadas de Homologação (fonte única no banco).
--
-- * public.conversion_homologation_deadline(date): último dia útil antes do
--   início da Implantação Fase 1 (pula fim de semana e feriados nacionais e
--   forenses de 2026 a 2028, os mesmos de src/lib/calendar-holidays.ts).
-- * public.sync_project_conversion_stage(project_id): recalcula as colunas de
--   conversão do projeto a partir da fila e da rodada atual.
-- * Triggers em conversion_queue e conversion_homologation_rounds.
--
-- Não dispara e-mail: o único trigger de e-mail em projects ligado à conversão
-- (fn_handle_conversion_dispatch) só age quando conversion_status vira
-- 'in-progress' sem ter sido disparado antes. A sincronização nunca leva um
-- projeto de 'todo' para 'in-progress' sem que já exista a fila (que só nasce
-- depois do disparo).

CREATE OR REPLACE FUNCTION public.conversion_homologation_deadline(p_start date)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_day date;
  v_holidays CONSTANT date[] := ARRAY[
    '2026-01-01','2026-02-16','2026-02-17','2026-04-03','2026-04-21','2026-05-01',
    '2026-06-04','2026-09-07','2026-10-12','2026-11-02','2026-11-20','2026-12-25',
    '2027-01-01','2027-02-08','2027-02-09','2027-03-26','2027-04-21','2027-05-27',
    '2027-09-07','2027-10-12','2027-11-02','2027-11-15','2028-02-28','2028-02-29',
    '2028-04-14','2028-04-21','2028-05-01','2028-06-15','2028-09-07','2028-10-12',
    '2028-11-02','2028-11-15','2028-11-20','2028-12-25'
  ]::date[];
BEGIN
  IF p_start IS NULL THEN
    RETURN NULL;
  END IF;
  v_day := p_start - 1;
  WHILE EXTRACT(ISODOW FROM v_day) IN (6, 7) OR v_day = ANY (v_holidays) LOOP
    v_day := v_day - 1;
  END LOOP;
  RETURN v_day;
END;
$function$;

COMMENT ON FUNCTION public.conversion_homologation_deadline(date) IS
  'Prazo da homologação de conversão: último dia útil antes do início da Implantação Fase 1.';

-- Data de início da Implantação Fase 1 (no fuso de São Paulo).
CREATE OR REPLACE FUNCTION public.project_phase1_start_date(p_phase1 jsonb)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_raw text := NULLIF(btrim(COALESCE(p_phase1->>'startDate', p_phase1->>'start_date', '')), '');
BEGIN
  IF v_raw IS NULL THEN
    RETURN NULL;
  END IF;
  IF v_raw ~ '^\d{4}-\d{2}-\d{2}$' THEN
    RETURN v_raw::date;
  END IF;
  RETURN (v_raw::timestamptz AT TIME ZONE 'America/Sao_Paulo')::date;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_project_conversion_stage(p_project_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_q public.conversion_queue%ROWTYPE;
  v_r public.conversion_homologation_rounds%ROWTYPE;
  v_conv_status text;
  v_homolog_status text;
  v_deadline date;
  v_phase1 jsonb;
BEGIN
  IF p_project_id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO v_q FROM public.conversion_queue WHERE project_id = p_project_id LIMIT 1;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_q.current_round_id IS NOT NULL THEN
    SELECT * INTO v_r FROM public.conversion_homologation_rounds WHERE id = v_q.current_round_id;
  END IF;

  v_conv_status := CASE v_q.queue_status
    WHEN 'done' THEN 'done'
    WHEN 'cancelled' THEN 'todo'
    ELSE 'in-progress'
  END;

  v_homolog_status := CASE
    WHEN v_r.id IS NULL THEN NULL
    WHEN v_r.status IN ('awaiting_homologation', 'in_review') THEN 'Aguardando Adequação'
    WHEN v_r.status = 'returned_issues' THEN 'Inadequado'
    WHEN v_r.status = 'partially_approved' THEN 'Parcialmente Adequado'
    WHEN v_r.status = 'approved' THEN 'Adequado'
    ELSE NULL
  END;

  SELECT implementation_phase1 INTO v_phase1 FROM public.projects WHERE id = p_project_id;
  v_deadline := public.conversion_homologation_deadline(public.project_phase1_start_date(v_phase1));

  PERFORM set_config('app.internal_routing', '1', true);

  UPDATE public.projects p
     SET conversion_status = v_conv_status,
         conversion_responsible_id = COALESCE(v_q.assigned_to, p.conversion_responsible_id),
         conversion_responsible = COALESCE(NULLIF(btrim(v_q.assigned_to_name), ''), p.conversion_responsible),
         conversion_start_date = COALESCE(v_q.started_at, v_q.assigned_at, p.conversion_start_date),
         conversion_end_date = CASE WHEN v_q.queue_status = 'done' THEN COALESCE(v_q.completed_at, p.conversion_end_date) ELSE p.conversion_end_date END,
         conversion_finished_at = CASE WHEN v_q.queue_status = 'done' THEN COALESCE((v_q.completed_at AT TIME ZONE 'America/Sao_Paulo')::date, p.conversion_finished_at) ELSE p.conversion_finished_at END,
         conversion_sent_at = COALESCE(p.conversion_sent_at, (v_q.sent_at AT TIME ZONE 'America/Sao_Paulo')::date),
         conversion_last_version_sent_at = COALESCE(v_r.sent_at, p.conversion_last_version_sent_at),
         conversion_last_version_sent_by = COALESCE(v_r.sent_by, p.conversion_last_version_sent_by),
         conversion_homologation_status = COALESCE(v_homolog_status, p.conversion_homologation_status),
         conversion_homologation_workflow_status = COALESCE(v_r.status, p.conversion_homologation_workflow_status),
         conversion_homologation_responsible_id = CASE WHEN v_r.id IS NOT NULL THEN v_r.assigned_analyst_id ELSE p.conversion_homologation_responsible_id END,
         conversion_homologation_responsible = CASE WHEN v_r.id IS NOT NULL THEN v_r.assigned_analyst_name ELSE p.conversion_homologation_responsible END,
         conversion_homologation_date = COALESCE(v_deadline, p.conversion_homologation_date),
         conversion_homologation_complete = CASE WHEN v_r.status = 'approved' THEN TRUE ELSE COALESCE(p.conversion_homologation_complete, FALSE) AND v_r.id IS NULL END,
         conversion_approved_at = CASE WHEN v_r.status IN ('approved', 'partially_approved') THEN COALESCE(v_r.reviewed_at, p.conversion_approved_at) ELSE p.conversion_approved_at END,
         conversion_approved_by = CASE WHEN v_r.status IN ('approved', 'partially_approved') THEN COALESCE(v_r.reviewed_by, p.conversion_approved_by) ELSE p.conversion_approved_by END
   WHERE p.id = p_project_id
     AND (
       p.conversion_status IS DISTINCT FROM v_conv_status
       OR p.conversion_responsible_id IS DISTINCT FROM COALESCE(v_q.assigned_to, p.conversion_responsible_id)
       OR p.conversion_responsible IS DISTINCT FROM COALESCE(NULLIF(btrim(v_q.assigned_to_name), ''), p.conversion_responsible)
       OR p.conversion_start_date IS DISTINCT FROM COALESCE(v_q.started_at, v_q.assigned_at, p.conversion_start_date)
       OR p.conversion_homologation_status IS DISTINCT FROM COALESCE(v_homolog_status, p.conversion_homologation_status)
       OR p.conversion_homologation_workflow_status IS DISTINCT FROM COALESCE(v_r.status, p.conversion_homologation_workflow_status)
       OR p.conversion_homologation_responsible_id IS DISTINCT FROM (CASE WHEN v_r.id IS NOT NULL THEN v_r.assigned_analyst_id ELSE p.conversion_homologation_responsible_id END)
       OR p.conversion_homologation_date IS DISTINCT FROM COALESCE(v_deadline, p.conversion_homologation_date)
       OR p.conversion_last_version_sent_at IS DISTINCT FROM COALESCE(v_r.sent_at, p.conversion_last_version_sent_at)
       OR p.conversion_approved_at IS DISTINCT FROM (CASE WHEN v_r.status IN ('approved', 'partially_approved') THEN COALESCE(v_r.reviewed_at, p.conversion_approved_at) ELSE p.conversion_approved_at END)
       OR (v_q.queue_status = 'done' AND p.conversion_finished_at IS NULL)
       OR (v_r.status = 'approved' AND p.conversion_homologation_complete IS DISTINCT FROM TRUE)
     );

  PERFORM set_config('app.internal_routing', '', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.sync_project_conversion_stage(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trg_sync_project_conversion_stage()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM public.sync_project_conversion_stage(NEW.project_id);
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_conversion_queue_sync_project_stage ON public.conversion_queue;
CREATE TRIGGER trg_conversion_queue_sync_project_stage
  AFTER INSERT OR UPDATE OF queue_status, assigned_to, assigned_to_name, started_at, assigned_at, completed_at, current_round_id
  ON public.conversion_queue
  FOR EACH ROW EXECUTE FUNCTION public.trg_sync_project_conversion_stage();

DROP TRIGGER IF EXISTS trg_conversion_rounds_sync_project_stage ON public.conversion_homologation_rounds;
CREATE TRIGGER trg_conversion_rounds_sync_project_stage
  AFTER INSERT OR UPDATE OF status, assigned_analyst_id, assigned_analyst_name, sent_at, reviewed_at
  ON public.conversion_homologation_rounds
  FOR EACH ROW EXECUTE FUNCTION public.trg_sync_project_conversion_stage();

-- Quando a data da Implantação Fase 1 muda no projeto, o prazo da homologação acompanha.
CREATE OR REPLACE FUNCTION public.trg_projects_resync_conversion_deadline()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF public.project_phase1_start_date(NEW.implementation_phase1) IS DISTINCT FROM public.project_phase1_start_date(OLD.implementation_phase1)
     AND EXISTS (SELECT 1 FROM public.conversion_queue WHERE project_id = NEW.id) THEN
    NEW.conversion_homologation_date := public.conversion_homologation_deadline(public.project_phase1_start_date(NEW.implementation_phase1));
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_projects_resync_conversion_deadline ON public.projects;
CREATE TRIGGER trg_projects_resync_conversion_deadline
  BEFORE UPDATE OF implementation_phase1 ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.trg_projects_resync_conversion_deadline();

-- Backfill: alinha todos os projetos que já têm fila de conversão.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT DISTINCT project_id FROM public.conversion_queue WHERE project_id IS NOT NULL LOOP
    PERFORM public.sync_project_conversion_stage(r.project_id);
  END LOOP;
END;
$$;
