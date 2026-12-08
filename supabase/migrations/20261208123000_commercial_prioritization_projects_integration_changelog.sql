-- Registra a novidade da Entrega 3 de Priorização Comercial em /projects (Faróis Zero-Storage, Provocações e Acordo Comercial no ProjectModal).
-- Somente notificação de changelog: não altera permissões, policies ou dados de projetos.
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
  'commercial_prioritization',
  'Faróis de Prioridade Comercial e Provocações em /projects',
  'A carteira de projetos (/projects) agora exibe os 5 Faróis humanos de Prioridade Comercial e Provocações Operacionais nos cards, inclui filtro por Farol/Alertas e ordenação por Prioridade Comercial, além do painel completo no ProjectModal para visualizar motivos, divergências e gerenciar Acordo Comercial (Zero-Storage Financeiro).',
  '/projects'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.notifications n
  WHERE n.category = 'changelog'
    AND n.type = 'release_improvement'
    AND n.title = 'Faróis de Prioridade Comercial e Provocações em /projects'
    AND n.action_url = '/projects'
);
