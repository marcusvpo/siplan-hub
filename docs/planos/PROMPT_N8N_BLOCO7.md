# Prompt para a próxima sessão: e-mails da Conversão e Homologação numa única conversa (n8n)

Cole o texto abaixo numa sessão nova do Claude Code aberta em `C:\Users\marcu\Desktop\Projects\siplan-hub`, com os MCPs do **n8n** e do **Supabase** conectados.

---

Responda sempre em PT-BR e siga o CLAUDE.md: nada de commit sem pedido, identidade `BrunoHF04`, sem trailer de IA.

**Contexto:** a tela de Conversão e Homologação do Siplan HUB foi reformulada na branch `marcusvpo/conv-refit-v2`. Leia antes:
- `docs/planos/PLANO_CONVERSAO_REFIT_V3.md`, bloco 7 e seção "Decisões do usuário";
- `docs/CONHECIMENTO_PROCESSOS_E_OPERACAO_HUB.md`, seções de Conversão e Homologação;
- a memória de vocabulário: nunca "Go-Live" (use "Implantação"), nunca "OS", "OS Ellevo" ou "Ticket" (use "Nº Chamado" / "Chamado 0800"), nunca "Nextcloud", nunca citar Ellevo em texto de e-mail.

**Objetivo:** fazer os e-mails da Conversão ↔ Homologação saírem **numa única conversa por conversão**:
- o primeiro e-mail é o envio da Conversão para Homologação, com todos os dados;
- cada evento seguinte é uma **resposta no mesmo e-mail**: rodada devolvida para ajustes com a lista de inconsistências, reenvio da Conversão com o que foi corrigido, aprovação ou aprovação parcial com o parecer e as observações, e conclusão da conversão;
- pendências **não** disparam e-mail. Só a conclusão destaca quando a conversão foi concluída com pendências.

## 1. Ler antes de mudar qualquer coisa

1. No n8n:
   - siga as instruções do MCP (`get_user_preferences`, contexto da instância);
   - abra o workflow **"Siplan HUB - Conversão e Homologação" (`wH3U1PigSZusVinU`)** com `get_workflow_details`. Mapeie os webhooks (`conversion-started`, `conversion-homologation-event` e também `conversao-dados`, se estiver ali), o `Switch` por `event_key`, os templates HTML e o nó de e-mail;
   - o envio é por **SMTP com uma conta Gmail** já configurada: veja a credencial com `list_credentials`, sem expor segredos;
   - veja as últimas execuções (`search_workflow_executions`) para conhecer o payload real.
2. No Supabase (projeto `okvufcwkophaadttmjwa`):
   - leia `public.emit_conversion_event(p_round_id uuid, p_event_key text)` com `pg_get_functiondef`. Ela foi criada em `supabase/migrations/20261210180000_conversion_homologation_reform.sql`, por volta da linha 952;
   - eventos aceitos hoje: `conversion_homologation_sent`, `_resent`, `_issues` e `_approved`. Idempotência em `automation_dispatches`; POST via `pg_net` para `.../webhook/conversion-homologation-event` com header `x-webhook-secret`, cujo valor fica no vault `n8n_hub_webhook_secret`;
   - payload atual: `event_key, project_id, queue_id, round_id, round_number, scope_label, client_name, ticket_number, ellevo_os_number, system_type, legacy_system, deployment_start_date, conversion_analyst_name, homologation_analyst_name, performed_by_name, portal_url, homologation_username, homologation_password, include_credentials_in_email, delivery_notes, verdict, keep_environment_active, approved_scope_notes, review_summary_text, items, artifacts, hub_conversion_url, hub_homologation_url, to_emails, cc_emails, recipients`;
   - também leia `public.complete_conversion(p_queue_id, p_issues)`, de `supabase/migrations/20261211152000_complete_conversion_with_issues.sql`. Ela conclui a conversão e grava `conversion_queue.completed_with_issues` e as pendências em `conversion_issues`, mas **ainda não emite evento de e-mail**;
   - e `public.conversion_homologation_deadline(date)` e `public.project_phase1_start_date(jsonb)`, que calculam o prazo como o último dia útil antes do início da Implantação Fase 1.
3. Apresente um resumo do que encontrou e do plano de mudança. Espere meu OK antes de alterar o workflow ou o banco.

## 2. Banco: nova migration em `supabase/migrations/`, aplicada pelo MCP

1. **Payload novo** em `emit_conversion_event`, mantendo as chaves antigas para compatibilidade:
   - `email_thread_root_id`: `'<conv-' || queue_id || '@siplan-hub.local>'`, determinístico e sem callback;
   - `email_message_id`: `'<conv-' || queue_id || '-' || event_key || '-' || round_number || '-' || extract(epoch from now())::bigint || '@siplan-hub.local>'`;
   - `email_subject`: fixo por conversão, por exemplo `Homologação de Conversão · {client_name} · Chamado {ticket_number}`. **Sem nº de rodada e sem status no assunto**;
   - `is_first_message`: true só quando não há nenhum envio anterior para essa fila em `automation_dispatches`;
   - `deadline_date`: `conversion_homologation_deadline(project_phase1_start_date(projects.implementation_phase1))`, formatado dd/mm/aaaa;
   - `ticket_label`: 'Nº Chamado';
   - `implementers_label`: nome do implantador ou "Todos implantadores do sistema {sistema}";
   - `history`: rodadas anteriores (nº, escopo, status, veredito, resumo, contagem de apontamentos);
   - `items_detail`: apontamentos completos (rotina, descrição, status, links das evidências).
2. **Evento novo `conversion_homologation_assumed`**, emitido no `assume_homologation_round` (opcional: confirme comigo se quero esse e-mail).
3. **Evento novo `conversion_completed`**, emitido pelo `complete_conversion` depois de concluir:
   - payload com `completed_with_issues` e `issues` (título, responsável, Nº Chamado 0800, prioridade);
   - mesmos destinatários da rodada (Conversão + implantador; ou todos os implantadores do sistema, se não houver um);
   - acrescente as chaves novas ao `IF p_event_key NOT IN (...)` e ao roteamento (`resolve_event_routing_recipients` / tabela de roteamento de eventos), conferindo como os outros eventos foram cadastrados.
4. Não vaze senha: a senha só entra no e-mail se `include_credentials_in_email` for true. Já é assim; mantenha.

## 3. n8n (só depois do meu OK)

1. **Primeiro, teste se o nó "Send Email" (SMTP) da versão instalada aceita headers personalizados** (`Message-ID`, `In-Reply-To`, `References`). Use `search_nodes` / `get_node_types` e `validate_node_config`.
   - **Se aceitar:**
     - todo e-mail sai com `Message-ID = email_message_id`;
     - do 2º em diante, também `In-Reply-To` e `References = email_thread_root_id`, e assunto `Re: {email_subject}`;
     - o 1º e-mail usa `Message-ID = email_thread_root_id`.
   - **Se não aceitar, ou se o Gmail reescrever o Message-ID** (confira em "Mostrar original" do e-mail recebido):
     - proponha a Gmail API (`users.messages.send` com `threadId`, guardando o `threadId` numa coluna `conversion_queue.email_thread_id` via RPC de callback);
     - isso exige uma credencial OAuth nova, então peça meu OK antes.
2. Templates HTML com o vocabulário correto:
   - **envio:** cliente, sistema, sistema legado, Nº Chamado, rodada e escopo, implantador ou "todos do sistema", prazo, acesso ao ambiente, base e artefatos, observações e links do HUB;
   - **devolução:** tabela de inconsistências (rotina, descrição, evidências);
   - **reenvio:** o que foi corrigido;
   - **aprovação ou aprovação parcial:** parecer, observações, "manter ambiente ativo";
   - **conclusão:** bloco de destaque âmbar "Concluída com N pendência(s)", com a lista, ou "Concluída sem pendências".
3. Responda ao webhook logo no início (Respond to Webhook), para não estourar o timeout de 5 s do `pg_net`.
4. Valide o workflow (`validate_workflow`) antes de publicar. **Publicar só com meu OK.**

## 4. Teste

- Use um projeto de teste ou o "test webhook" do n8n com o payload de uma execução real. **Não dispare e-mail para implantadores ou clientes reais sem combinar comigo.** Prefira mandar para um endereço interno que eu indicar.
- Conferir:
  - 2º e 3º e-mails na mesma conversa no Gmail (remetente) e no Outlook (destinatário);
  - assunto idêntico;
  - nenhum termo proibido.

## 5. Fechamento

- Atualizar `docs/CONHECIMENTO_PROCESSOS_E_OPERACAO_HUB.md`: e-mails em conversa única, eventos e o que cada um contém.
- Migration de changelog (`notifications`, `category='changelog'`) se mudar algo visível.
- Relatar o que mudou no workflow, com link, e no banco. Commit só se eu pedir.
