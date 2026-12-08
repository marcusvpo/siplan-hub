-- Registra a novidade da reformulação da Sidebar v2 (Dual-Rail + Busca Rápida Ctrl+K).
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
  'dashboard',
  'Nova Sidebar Dual-Rail e Busca Rápida (Ctrl+K)',
  'A navegação lateral do Siplan HUB foi reformulada em formato Dual-Rail compacto (7 macro-domínios + Administração categorizada), com hierarquia visual em 4 níveis, busca rápida de telas por Ctrl+K, atalhos Fixados (Pin), flyout animado no modo recolhido e menu mobile otimizado para PWA.',
  '/'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.notifications n
  WHERE n.category = 'changelog'
    AND n.type = 'release_improvement'
    AND n.title = 'Nova Sidebar Dual-Rail e Busca Rápida (Ctrl+K)'
    AND n.action_url = '/'
);
