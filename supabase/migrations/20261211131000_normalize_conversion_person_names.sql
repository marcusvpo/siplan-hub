-- Normaliza nomes de responsáveis gravados como e-mail (ex.: "ademar.souza@siplan.com.br")
-- na fila de conversão e nas rodadas, usando profiles.full_name pelo id.

UPDATE public.conversion_queue q
SET assigned_to_name = p.full_name
FROM public.profiles p
WHERE p.id = q.assigned_to
  AND q.assigned_to_name LIKE '%@%'
  AND NULLIF(btrim(p.full_name), '') IS NOT NULL;

UPDATE public.conversion_homologation_rounds r
SET sent_by_name = p.full_name
FROM public.profiles p
WHERE p.id = r.sent_by
  AND r.sent_by_name LIKE '%@%'
  AND NULLIF(btrim(p.full_name), '') IS NOT NULL;
