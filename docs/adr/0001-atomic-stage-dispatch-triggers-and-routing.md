# ADR-0001: Triggers Atômicos de Disparo Inicial, Papel `gestao_agendas` e Anexos DTC no n8n

- **Status:** accepted
- **Date:** 2026-12-02
- **Deciders:** Marcus Ortiz, Engenharia Siplan HUB

## Context

Projetos inseridos automaticamente pela rotina de criação via 0800 (`Criação de Projetos SIPLAN HUB - 0800`) chegavam à tabela `public.projects` com `infra_status = 'todo'` e `adherence_status = 'todo'`. A trigger `BEFORE INSERT` `trg_projects_before_insert` promovia esses estágios para `'in-progress'` durante o próprio `INSERT`, mas os triggers de disparo (`trg_handle_infra_dispatch` e `trg_handle_adherence_dispatch`) eram `BEFORE UPDATE` apenas — logo nunca disparavam na criação. Como consequência, projetos criados após 04/11/2026 receberam apenas o e-mail de Kick-off e ficaram sem os disparos de Análise de Infraestrutura e Análise de Aderência.

Adicionalmente:
1. A tabela `public.automation_dispatches` possui `FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE`, impossibilitando registrar auditoria de disparo dentro de uma trigger `BEFORE INSERT` (antes da linha existir em `projects`).
2. O disparo de **Análise de Aderência** precisava ir exclusivamente para **Marcus Ortiz, Maria Santos e Lunna Santana** (sem incluir todo o Backoffice de Implantação) e listar dinamicamente no corpo do e-mail os **implantadores habilitados** para o sistema do projeto (com indicação de férias ativas).
3. O novo ramo de **Transição de Conhecimento (DTC)** no workflow n8n `Siplan HUB - Disparos de E-mail` (`VAk1tzlGGFjETZuA`) precisava baixar anexos de um bucket privado (`project-files`) em uma instância operando com `binaryMode: "separate"` (`filesystem-v2`) e enviá-los como anexos regulares no nó `n8n-nodes-base.emailSend` v2.1.

## Decision

1. **Separação `BEFORE INSERT` (marcação) + `AFTER INSERT` (auditoria e webhook):**
   - Renomear e estender `trg_z_handle_infra_dispatch` e `trg_z_handle_adherence_dispatch` para `BEFORE INSERT OR UPDATE` (prefixo `trg_z_` garante execução alfabética *após* `trg_projects_before_insert` e `trg_projects_normalize_system_before_insert`). No `INSERT`, eles apenas carimbam `*_dispatch_done = true` e `*_dispatched_at = NOW()` quando elegíveis (`ticket_number` preenchido e `system_type <> 'Modelos TN'`).
   - Substituir `n8n_novo_projeto_0800` por `trg_z_after_insert_initial_dispatches` (`AFTER INSERT`), que registra os 3 eventos em `public.automation_dispatches` (`novo_projeto_0800`, `analise_infraestrutura`, `analise_aderencia`) respeitando a FK e dispara os 3 webhooks com trava anti-duplicidade.
   - Estender `trg_project_knowledge_transitions_dispatch` para `BEFORE INSERT OR UPDATE` e desabilitar o trigger legado `n8n_conversao_criada` em `public.conversion_queue`.

2. **Roteamento exclusivo `gestao_agendas` e resolução dinâmica de implantadores:**
   - Criar o papel operacional `gestao_agendas` ("Gestão de Agendas") em `public.operational_roles`, vinculando Marcus Ortiz, Maria Santos e Lunna Santana (e vinculando Maria Santos também a `cs_cx` sem restrição de sistema).
   - Configurar `adherence_started` em `public.notification_routing_rules` com `email_to_role_slugs = ['gestao_agendas']`, `email_cc_role_slugs = []`, `include_project_implementer = false` e `include_stage_responsible = false`.
   - Criar a função `public.get_system_implementers_for_project(p_system_type TEXT)` cruzando `user_operational_roles` (`implantador`), `user_operational_systems` e `implantador_vacations`, anexando `system_implementers` ao payload do webhook de Aderência.

3. **Anexos regulares do DTC no n8n (`emailSend` v2.1 + `binaryMode: "separate"`):**
   - Usar `options.fileAttachments` (em vez de `options.attachments`, que é reservado a imagens inline `cid:`) no nó `Email - Transição Concluída (DTC)`.
   - No nó `Code - Agregar Binários e Montar E-mail (DTC)`, verificar `bin.id || bin.data` para compatibilidade com `filesystem-v2` (`binaryMode: "separate"`), aplicar teto de 22 MB e extrair apenas conteúdo qualitativo (Pontos Positivos, Tópicos de Situação via parser Lexical e Considerações Finais), nunca expondo senhas no corpo do e-mail.

## Consequences

- **Positivas:** Todo projeto inserido via 0800 (exceto `Modelos TN` ou sem `ticket_number`) dispara de forma atômica e auditável os 3 e-mails iniciais sem violar FK nem duplicar em `UPDATE`s manuais posteriores; o roteamento de Aderência e a lista de implantadores permanecem 100% dinâmicos via `/admin/mapeamento` e `/admin/vacations`; os anexos privados do DTC chegam íntegros ao SMTP sem estourar memória do n8n.
- **Trade-offs / Cuidados:** A ordenação alfabética `trg_z_*` é um contrato implícito com os triggers `trg_projects_*` — qualquer novo trigger `BEFORE INSERT` que altere `system_type`, `infra_status` ou `adherence_status` deve manter prefixo alfabeticamente anterior a `trg_z_`.
- **Rastreabilidade:** Implementado na migration `supabase/migrations/20261202213000_operational_roles_insert_dispatch_and_cleanup.sql` e no workflow n8n `VAk1tzlGGFjETZuA` (`activeVersionId: 64972803-6f1f-467a-957c-d3c2f054488c`).
