-- Refit da Gestão de Conversão (/conversion/atividades)
-- 1) Subetapa operacional da equipe de Conversão dentro de "Em andamento":
--    contact (Contato / Termo), collecting (Coleta da base), converting (Convertendo).
--    É apenas informativa: não altera queue_status, rodadas nem o status do projeto.
-- 2) Changelog do refit visual (fila por analista + bastão Conversão × Implantador).

ALTER TABLE public.conversion_queue
  ADD COLUMN IF NOT EXISTS work_stage text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'conversion_queue_work_stage_check'
      AND conrelid = 'public.conversion_queue'::regclass
  ) THEN
    ALTER TABLE public.conversion_queue
      ADD CONSTRAINT conversion_queue_work_stage_check
      CHECK (work_stage IS NULL OR work_stage IN ('contact', 'collecting', 'converting'));
  END IF;
END $$;

COMMENT ON COLUMN public.conversion_queue.work_stage IS
  'Subetapa operacional da Conversão em andamento: contact | collecting | converting (informativo).';

-- Changelog
INSERT INTO public.notifications (category, type, permission_resource, title, message, action_url)
SELECT 'changelog', 'release_feature', 'conversion_home',
  'Gestão de Conversão mais simples: fila por analista e bastão da homologação',
  'A tela de Conversão ganhou fila geral e fila individual por analista (como em Config. de Ambiente), '
  || 'subetapas do trabalho (Contato/Termo, Coleta da base, Convertendo) e uma aba de Homologações que deixa claro '
  || 'quando a conversão está com o implantador, quando voltou para ajustes e quando está pronta para a virada. '
  || 'O envio para homologação ficou mais completo e com rolagem.',
  '/conversion/atividades'
WHERE NOT EXISTS (
  SELECT 1 FROM public.notifications
  WHERE category = 'changelog'
    AND type = 'release_feature'
    AND permission_resource = 'conversion_home'
    AND action_url = '/conversion/atividades'
    AND title = 'Gestão de Conversão mais simples: fila por analista e bastão da homologação'
);
