-- Backfill: conversões enviadas para homologação ANTES do modelo de rodadas
-- (queue_status = 'awaiting_homologation' e current_round_id nulo) ficavam travadas:
-- o implantador não consegue assumir sem rodada e a Conversão não tem ação de reenvio.
-- Registra a Rodada #1 a partir do envio legado (feito por e-mail), sem disparar e-mails
-- (insert direto, fora de create_homologation_round / emit_conversion_event).

WITH legacy AS (
  SELECT q.id AS queue_id,
         q.project_id,
         p.legacy_system,
         q.homologation_analyst,
         q.homologation_analyst_name,
         q.assigned_to,
         COALESCE(NULLIF(btrim(q.assigned_to_name), ''), q.sent_by_name, 'Conversão') AS sent_by_name,
         COALESCE(q.homologation_sent_at, q.updated_at, now()) AS sent_at
  FROM public.conversion_queue q
  JOIN public.projects p ON p.id = q.project_id
  WHERE q.queue_status IN ('awaiting_homologation', 'homologation')
    AND q.current_round_id IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.conversion_homologation_rounds r WHERE r.queue_id = q.id
    )
),
inserted AS (
  INSERT INTO public.conversion_homologation_rounds (
    queue_id, project_id, round_number, scope_label, status, legacy_system,
    include_credentials_in_email, delivery_notes,
    assigned_analyst_id, assigned_analyst_name, sent_by, sent_by_name, sent_at
  )
  SELECT l.queue_id, l.project_id, 1, 'Envio anterior (por e-mail)', 'awaiting_homologation', l.legacy_system,
         false,
         'Rodada registrada automaticamente: o envio foi feito antes das rodadas no HUB. '
         || 'Acesso ao ambiente e links da base estão no e-mail original de homologação.',
         l.homologation_analyst, l.homologation_analyst_name, l.assigned_to, l.sent_by_name, l.sent_at
  FROM legacy l
  RETURNING id, queue_id, project_id, scope_label
),
queue_upd AS (
  UPDATE public.conversion_queue q
  SET current_round_id = i.id,
      current_round_number = 1,
      last_homologation_scope = i.scope_label,
      queue_status = 'awaiting_homologation'
  FROM inserted i
  WHERE q.id = i.queue_id
  RETURNING q.id
)
INSERT INTO public.homologation_events (
  project_id, from_status, to_status, performed_by_name, notes, issues_count, queue_id, round_id
)
SELECT i.project_id, 'awaiting_homologation', 'awaiting_homologation', 'Sistema',
       'Rodada #1 registrada a partir do envio anterior por e-mail (migração para rodadas).', 0,
       i.queue_id, i.id
FROM inserted i;
