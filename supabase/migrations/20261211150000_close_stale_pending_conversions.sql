-- Conclui na fila de Conversão os projetos que seguiram para a Implantação sem
-- registro da conversão no HUB (decisão do usuário em 11/12/2026).
-- IDs fixos para não pegar itens novos por acidente:
--   FRANCA - 2º Oficial de Reg. de Imóveis (Implantação concluída, Pós-Implantação em andamento)
--   GUARUJÁ - 1º Tabelionato de Notas e Protesto e TDPJ (idem)
-- Os 2 itens de OLÍMPIA (projeto pausado) NÃO são concluídos: só saem da coluna
-- "Novas Conversões" pela regra da tela.
-- Nenhum e-mail é disparado: os triggers de conversion_queue só reagem a INSERT
-- e à troca de assigned_to.

WITH closed AS (
  UPDATE public.conversion_queue q
     SET queue_status = 'done',
         completed_at = COALESCE(q.completed_at, now()),
         updated_at = now()
   WHERE q.id IN (
           '4472a1b0-c72a-4421-b33b-b44b40012e03',
           '10340633-f789-4fd8-8265-158e1bd7f47c'
         )
     AND q.queue_status = 'pending'
  RETURNING q.id, q.project_id
)
INSERT INTO public.homologation_events (project_id, queue_id, from_status, to_status, performed_by_name, notes, issues_count)
SELECT c.project_id, c.id, 'pending', 'done', 'Sistema',
       'Concluída fora do HUB: a Implantação já estava em andamento ou concluída quando a conversão foi revisada.', 0
  FROM closed c;

UPDATE public.projects p
   SET conversion_status = 'done',
       conversion_finished_at = COALESCE(p.conversion_finished_at, now()::date)
 WHERE p.id IN (
         SELECT project_id FROM public.conversion_queue
          WHERE id IN ('4472a1b0-c72a-4421-b33b-b44b40012e03', '10340633-f789-4fd8-8265-158e1bd7f47c')
            AND queue_status = 'done'
       )
   AND p.conversion_status IS DISTINCT FROM 'done';
