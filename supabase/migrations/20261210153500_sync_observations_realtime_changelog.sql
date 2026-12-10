insert into public.notifications (
  category,
  type,
  permission_resource,
  title,
  message,
  action_url
)
select
  'changelog',
  'release_improvement',
  'projects',
  'Sincronização automática nas Observações Gerais',
  'No modal de projetos, as Observações Gerais agora sincronizam automaticamente e em tempo real com todas as etapas, incluindo as datas reais, como "Agendado Para" na Aderência e na Homologação e "Enviado em" / "Finalizado Em" nas demais. As anotações manuais são preservadas, e o aviso e os botões de sincronização manual foram removidos.',
  '/projects'
where not exists (
  select 1
  from public.notifications
  where category = 'changelog'
    and type = 'release_improvement'
    and permission_resource = 'projects'
    and title = 'Sincronização automática nas Observações Gerais'
    and action_url = '/projects'
);
