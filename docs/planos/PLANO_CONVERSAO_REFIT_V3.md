# Plano — Conversão e Homologação (rodada 3 de ajustes)

> Base: branch `marcusvpo/conv-refit-v2`, com o trabalho da rodada anterior ainda **sem commit**. As 3 migrations dessa rodada já foram aplicadas no banco (work_stage, backfill das rodadas, normalização de nomes).
> Ordem sugerida: **0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8**. Os blocos 1 a 6 são só de frontend e banco. O bloco 7 (n8n) precisa de uma sessão nova (veja abaixo). O bloco 8 depende dos status estarem estáveis.
> Ao executar, siga o CLAUDE.md: PT-BR, checklist de tela, atualizar `docs/CONHECIMENTO_PROCESSOS_E_OPERACAO_HUB.md`, changelog em `notifications`, nada de commit sem pedido.

---

## 0. Antes de começar

1. Decidir se a rodada anterior vira commit e PR primeiro (recomendado: um PR por rodada).
2. **n8n:** o MCP do n8n **não está disponível nesta sessão**, porque foi conectado depois que ela começou. Abra uma **sessão nova** do Claude Code para o bloco 7. Nela, confirme que as ferramentas `mcp__n8n...` aparecem antes de começar.
3. Typecheck de referência: `npx tsc --noEmit -p tsconfig.app.json` e `npx vitest run`.

---

## 1. Vocabulário: fim de "Go-Live", "OS", "Ellevo" e "Nextcloud" na interface

### 1.1 Regras de vocabulário (valem para tudo daqui em diante)

| Proibido | Usar |
|---|---|
| Go-Live | **Implantação** (data: "Início da Implantação" / "Implantação Fase 1") |
| Pós Go-Live | **Pós-Implantação** |
| OS, OS Ellevo, Nº OS, Ticket | **Nº Chamado** ou **Chamado 0800** |
| Ellevo (em rótulo de tela) | não citar |
| Nextcloud | remover (não existe no processo) |

O componente `EllevoTicketLink` e as colunas `ellevo_os_number` e `ticket_number` **mantêm o nome técnico**: o nome do identificador não aparece na tela. Opcional, num PR futuro: renomear a coluna para `round_ticket_number`. Isso **não** entra agora, para não quebrar o payload do n8n.

### 1.2 Onde trocar (levantamento feito: 54 ocorrências de "Go-Live" em 27 arquivos)

**Telas (prioridade):**
- `src/components/conversion/SendHomologationRoundDialog.tsx`
  - L321 `SummaryField label="OS Ellevo"` → `"Nº Chamado"`
  - L336 `"Go-Live · prazo da homologação"` → `"Implantação · prazo da homologação"`
  - L337 `"Sem Go-Live"` → `"Sem data de implantação"`
  - L388 `"Nº OS / chamado Ellevo da rodada"` → `"Nº Chamado 0800 da rodada"`
  - L527 `"(SharePoint / OneDrive / Nextcloud)"` → `"(SharePoint / OneDrive)"` ou só `"link da pasta compartilhada"`
  - L645/649: ver item 4.3
- `src/components/conversion/ConversionDetailDrawer.tsx`: L467 `"Go-Live:"` → `"Implantação:"`; L919 `"OS Ellevo:"` → `"Nº Chamado:"`
- `src/components/conversion/HomologationWorkspace.tsx`: L745 `"sem Go-Live definido"` → `"sem data de implantação"`; L929 `"OS Ellevo"` → `"Nº Chamado"`; L941 `"Go-Live (Fase 1)"` → `"Implantação (Fase 1)"`
- `src/components/conversion/ConversionQueueBoard.tsx`: L271, L276, L278 (tooltip), L440 (`"Go-Live / prazo"` → `"Implantação / prazo"`)
- `src/components/conversion/ConversionIssuesTab.tsx`: L714 `"Pós Go-Live"` → `"Pós-Implantação"`; L844 `"Chamado 0800 / Ellevo"` → `"Chamado 0800"`
- `src/pages/implantadores/ImplantadoresHomologation.tsx`: L59 (comentário), L393 (texto)
- `src/utils/conversion-queue-status.ts`: 4 ocorrências (label `"Sem Go-Live"` em `getHomologationDeadline` → `"Sem data de implantação"`)
- `src/constants/pageHelpRegistry.ts` (10), `src/constants/sidebarNavigation.ts` (1), `src/components/Copilot/CopilotChat.tsx` (3), `src/components/Dtc/DtcLibraryDetailModal.tsx`, `src/pages/commercial/CustomerTimeline.tsx` (2), `src/pages/implantadores/TreinamentoPlaceholder.tsx`, `src/hooks/useConversionIssues.ts`

**Testes que procuram o texto antigo:** `src/pages/conversion/Conversion.mobile.test.tsx:457` (`"Go-Live / prazo"`), `src/components/conversion/ConversionIssuesTab.layout.test.tsx`. Atualize junto.

**Conhecimento e contexto de IA:**
- `docs/CONHECIMENTO_PROCESSOS_E_OPERACAO_HUB.md` (7 ocorrências)
- `CLAUDE.md`, `AGENTS.md`, `.agents/AGENTS.md`, `GEMINI.md` (1 cada: "Segunda-feira Go-Live" → "Segunda-feira de início da Implantação")
- `docs/telas/03-comercial.md`
- Acrescentar ao CLAUDE.md uma seção **"Vocabulário obrigatório"** com a tabela 1.1. Assim nenhum agente reintroduz os termos.
- **Não editar** `graphify-out/*` (gerado; regenerar se usarem) nem `docs/prototypes/*` (protótipo histórico).
- **Não editar migrations já aplicadas** (`20261130123000…`, `20261130170000…`). Para textos que ficaram **gravados no banco**, rode uma checagem e uma migration de correção:
  ```sql
  select 'notifications', count(*) from notifications where title ilike '%go-live%' or message ilike '%go-live%'
  union all select 'event_routing', count(*) from event_routing_rules where description ilike '%go-live%';  -- ajustar nomes reais
  ```
  Se houver ocorrências, crie uma migration `2026121xxxxxxx_vocabulario_implantacao.sql` com `update ... set ... = replace(..., 'Go-Live', 'Implantação')`.

**Verificação final:** `rg -i "go-live|golive|go live|nextcloud|OS Ellevo|Nº OS" src docs CLAUDE.md AGENTS.md GEMINI.md` deve voltar vazio, exceto `docs/prototypes` e `graphify-out`.

---

## 2. Prazo da homologação = último dia útil antes do início da Implantação Fase 1

**Como está hoje:**
- `useConversionQueue.ts:139-147` já lê `projects.implementation_phase1.startDate` como `deploymentDate` (com fallback). **Confirme qual é o fallback** (linhas 139-155) e se ele usa outra data (por exemplo `deployment_date`). O correto é **somente Fase 1**; sem Fase 1, mostrar "Sem data de implantação".
- `getHomologationDeadline` usa `calculateEnvironmentTargetDate` (`src/lib/environment-config`). Ler a função e confirmar:
  - (a) retorna o **dia útil imediatamente anterior** ao início, e não sempre "sexta". Exemplo: implantação numa quarta → prazo na terça;
  - (b) pula feriados (há tabela ou constante de feriados? `rg -i "feriado|holiday" src/lib`);
  - (c) trata o `startDate` ISO com horário UTC (`2026-11-16T15:00:00.000Z`) sem deslocar o dia.
- Se (a) não for verdade, crie `getLastBusinessDayBefore(date)` em `conversion-queue-status.ts`, com testes cobrindo: segunda → sexta anterior, quarta → terça, segunda após feriado de sexta → quinta, e `startDate` com hora UTC.
- Label: `"até dd/mm (ddd)"`, com o dia da semana real e não fixo "Sex". Tooltip: `"Prazo da homologação: último dia útil antes do início da Implantação (Fase 1)"`.
- O mesmo prazo aparece em: card da fila, lista, modal "Enviar para Homologação" (resumo), drawer, `HomologationWorkspace` e ordenação em `ImplantadoresHomologation.tsx:59`.
- Teste: `src/test/conversion-queue-status.test.ts`.

---

## 3. Fila de Conversão: visão padrão por analista, destaque do "meu" e limpeza de "Novas Conversões"

### 3.1 Abrir já na fila do analista logado
> Observação: a mensagem diz "equipe de implantação, como o Ademar", mas no banco o Ademar e a Luciane são `team = 'conversion'` (`profiles.teams = {conversion}`). O plano assume a **equipe de Conversão**.

- `src/pages/conversion/Conversion.tsx`: ao montar, se **não** houver `?analista=` na URL e o usuário logado tiver `profiles.teams` contendo `'conversion'`, faça `setSearchParams({...atuais, analista: user.id}, { replace: true })`.
  - Faça isso só uma vez por montagem (um `useRef` como flag). Assim, se o analista clicar em "Fila geral", a escolha não é sobrescrita.
  - "Fila geral" deve gravar `analista=all` (e não remover o parâmetro), para não reativar o padrão. Ajuste `ConversionTeamBar` e quem lê o parâmetro (`all` = sem filtro).
  - Use o hook de perfil já existente (`useAuth` / `useCurrentProfile`, checar qual expõe `teams`).
- URL esperada para o Ademar: `/conversion/atividades?tab=queue&analista=74a107e3-be78-47be-b045-4975c8c24598`.

### 3.2 Destaque visual para quem é da Conversão
- `ConversionTeamBar.tsx`:
  - o card da própria pessoa mostra a etiqueta **"Você"**, fica primeiro depois de "Fila geral" e tem borda `border-primary` / `ring-1 ring-primary/30`;
  - com a visão de outra pessoa selecionada, mostrar um botão-atalho "Minha fila".
- `ConversionQueueBoard.tsx`:
  - cards com `assignedTo === user.id` ganham uma faixa lateral `border-l-2 border-primary` e a etiqueta "Minha";
  - na **Fila geral**, ordenar "minhas" primeiro dentro de "Em andamento";
  - no modo lista, mesma etiqueta na coluna do responsável.
- Abas "Homologações" e "Pendências": mesmo destaque nos itens em que `assignedTo` sou eu.
- Testes: em `Conversion.mobile.test.tsx` cobrir (a) o redirect padrão com perfil `teams:['conversion']`; (b) que `analista=all` não redireciona; (c) a etiqueta "Você".

### 3.3 Renomear "Aguardando" → "Novas Conversões" e tirar o que não é conversão nova
- Renomear a coluna e o contador em `ConversionQueueBoard.tsx`, `ConversionTeamBar.tsx` (stats "aguard." → "novas"), `Conversion.tsx` (contagem da aba), `pageHelpRegistry.ts`, doc e testes.
- **Regra de exclusão** de `queue_status = 'pending'` da coluna (o item continua no banco, só sai da coluna). Sai quando:
  - `projects.global_status = 'done'` (projeto finalizado);
  - `projects.global_status = 'blocked'` (é o "pausado" no banco, cujos valores são só `blocked | done | in-progress`; confirmar com o usuário que "pausado" = `blocked`);
  - `projects.implementation_status in ('in-progress','done')` (Implantação & Treinamento em andamento ou finalizada);
  - `projects.post_status in ('in-progress','done')` (Pós-Implantação em andamento ou finalizada).
- Implementação:
  - `useConversionQueue.ts`: incluir `global_status, implementation_status, post_status` no select de `projects` e expor no `ConversionQueueItem` (`projectGlobalStatus`, `projectImplementationStatus`, `projectPostStatus`);
  - criar `isStalePendingConversion(item)` em `conversion-queue-status.ts`, com testes;
  - o board e as contagens filtram por essa função.
- Destino desses itens: eles **não somem**. Vão para a aba **Finalizadas** (bloco 4) como "Implantação seguiu sem registro no HUB". Exemplo real: **FRANCA – 2º Oficial de Reg. de Imóveis…** (`id 3cf838a8-…`, `implementation_status = done`, `post_status = in-progress`, fila `pending`, `conversion_status = in-progress`).
  - Botão "Marcar conversão como concluída" (fecha a fila como `done` com `queue_status='done'` e evento "Concluída fora do HUB").
  - Ou "Abrir pendência" (bloco 4).
- Hoje são **2 itens** `pending` nessa situação (consulta: `queue_status='pending' and (global_status in ('done','blocked') or implementation_status in ('in-progress','done') or post_status in ('in-progress','done'))`).
- **Decidido: concluir direto no banco.** Migration `2026121xxxxxxx_close_stale_pending_conversions.sql`:
  - antes, rode o SELECT da regra acima e mostre ao usuário os 2 nomes;
  - `update conversion_queue set queue_status='done', completed_at=now() where id in (…ids do SELECT…)`. Use ids fixos, não a regra, para não pegar item novo por acidente;
  - insira o evento no histórico da fila ("Concluída fora do HUB: Implantação já em andamento/concluída", autor "Sistema");
  - **não dispare e-mail**: confira que nenhum trigger da fila envia na mudança para `done`. Hoje `trg_notify_conversion_lifecycle` só reage a INSERT e `assigned_to`;
  - `projects.conversion_status`: deixe para o trigger de sincronização do bloco 8. Se esta migration rodar antes dele, atualize `conversion_status='done'` na mesma migration.
- O botão "Marcar conversão como concluída" da aba Finalizadas continua no plano, para os casos que surgirem depois.

---

## 4. Nova aba "Finalizadas" com resgate de pendências

### 4.1 Estrutura
- `Conversion.tsx`: nova aba `tab=finished` ("Finalizadas"), depois de "Pendências".
- Novo componente `src/components/conversion/ConversionFinishedTab.tsx`, inspirado em `src/components/EnvironmentConfig/EnvironmentKanbanBoard.tsx` (coluna "Concluídos": `completed_pendings` no topo, visíveis, e seção retrátil "Finalizados", L114-L300).
- Conteúdo:
  1. **Topo, sempre visível:** "Finalizadas com pendência".
     - Critério: `queue_status = 'done'` **e** existe `conversion_issues` com `status in ('open','in_progress')` para o `project_id`.
     - O card fica 100% visível, com a etiqueta laranja **"Pendência"** e a contagem.
     - Clique abre o drawer na aba de pendências.
  2. **Topo, segundo grupo:** "Implantação seguiu sem registro na Conversão", que são os itens do 3.3. Etiqueta cinza "Sem registro no HUB".
  3. **Seção retrátil "100% finalizadas"**, fechada por padrão.
     - Critério: `done` sem pendência aberta. Hoje são 30.
     - Busca e ordenação por data de conclusão desc.
     - Paginação ou "mostrar mais" de 20 em 20.
- Filtro por analista (`?analista=`) também vale aqui.

### 4.2 Resgatar como pendência
- Em cada card finalizado: botão **"Registrar pendência"**. Abre o modal já existente de nova pendência de `ConversionIssuesTab.tsx`; extraia o form para um componente reutilizável se ainda estiver inline. Vem preenchido com projeto, sistema e responsável.
- Ao criar, o card sobe para o grupo "Finalizadas com pendência" (invalidar as queries `conversionIssues` e `conversionQueue`).
- **Não** reabrir `queue_status`: a conversão continua `done`. A pendência vive em `conversion_issues`, que já existe e já aceita projeto finalizado (texto atual em L714).
- Quando todas as pendências forem resolvidas, o card volta sozinho para a seção retrátil.

### 4.3 Contagens e saída da aba Fila
- A coluna "Em andamento" e as contagens da aba Fila **não** incluem `done`.
- A aba Finalizadas mostra o número só de "com pendência", como badge de atenção.

### 4.4 Testes
`ConversionFinishedTab.test.tsx`:
- pendência aberta aparece no topo, fora do colapsável;
- sem pendência fica no colapsável fechado;
- "Registrar pendência" abre o modal com o projeto preenchido;
- item `pending` com Implantação concluída aparece em "Sem registro no HUB".

---

## 5. Modal "Enviar para Homologação"

### 5.1 Rótulos
Ver 1.2. Resumo: "Nº Chamado 0800 da rodada", "Nº Chamado", "Implantação · prazo da homologação", sem Nextcloud.

### 5.2 Prazo
Igual ao bloco 2: "até dd/mm (ddd) · último dia útil antes do início da Implantação". Sem data de Fase 1: aviso âmbar "Projeto sem data de Implantação Fase 1 em /projects", com link para o projeto.

### 5.3 Campo "4 · Implantador"
- Trocar a opção `"Fila geral (qualquer implantador do sistema)"` (L645-649) por **`"Todos implantadores do sistema {systemLabel}"`**. Exemplo: "Todos implantadores do sistema Orion PRO".
  - `systemLabel` vem do `item.systemType` normalizado. Use o helper de label de sistema já existente (`rg "getSystemLabel|SYSTEM_LABELS" src`).
- Essa opção passa a ser o **padrão**: o valor interno continua `null`/"open" = fila aberta. **Remover a pré-seleção automática do REG** (hoje o modal pré-seleciona o Julio Araujo com dica). A dica do REG vira texto de apoio sob o campo: "Sugestão pelo roteamento: Julio Araujo", com botão "Usar sugestão".
- Conferir no banco quem recebe e-mail quando `assigned_analyst_id` é nulo: em `emit_conversion_event`, `resolve_event_routing_recipients('conversion_homologation_sent', ...)`. Tem de ser **todos os implantadores ativos do sistema**. Se não for, ajuste na migration do bloco 7.
- O texto "Quem será avisado" do modal deve listar esses nomes (query de profiles por sistema).
- Atualizar `SendHomologationRoundDialog.layout.test.tsx`: opção padrão com o nome do sistema.

---

## 6. Drawer da conversão: aba "Feed" vai para dentro de "Detalhes"

- `ConversionDetailDrawer.tsx`:
  - **remover** o `TabsTrigger value="feed"` (L655-658) e o `TabsContent value="feed"` (L1066-1088);
  - **remover** o bloco "Observações técnicas da conversão" (L843-866): o `Textarea` `drawer-notes`, `notesDraft`, `handleNotesChange`, `savingNotes` e o debounce/rollback associado. Apague também estados e handlers que ficarem órfãos; o eslint acusa;
  - no fim da aba "Detalhes", criar a seção **"Feed da conversão"** com o título e o mesmo conteúdo: `NewPostForm` (se `canWrite`) + `ConversionPostFeed`;
  - as abas ficam: **Detalhes · Rodadas · Histórico**.
- **Migração das observações existentes:** a coluna que guarda as observações técnicas (`conversion_queue.notes` ou `technical_notes`; confirme no hook) pode ter texto.
  - Migration que, para cada fila com nota não vazia, insere **um post no feed** (`conversion_posts` ou a tabela usada por `createPost`), autor "Sistema" e texto "Observações técnicas (migradas): …".
  - **Não** apagar a coluna nesta rodada.
  - Contar antes: `select count(*) from conversion_queue where coalesce(btrim(notes),'')<>''`.
- Se algum link ou teste abrir o drawer com `tab=feed`, redirecione para `details` e role até a seção do feed.
- `pageHelpRegistry.ts` e o doc: atualizar a descrição do drawer.

---

## 7. n8n: e-mails da Conversão e Homologação numa única conversa (SESSÃO NOVA)

> Faça numa **sessão nova**, com o MCP do n8n carregado. Workflow: **"Siplan HUB - Conversão e Homologação" (`wH3U1PigSZusVinU`)**.

### 7.1 Como está hoje (levantado no banco)
- **Início da conversão:** trigger `trg_handle_conversion_dispatch` em `projects` → `fn_handle_conversion_dispatch` → POST `http://n8n.siplan.com.br:5678/webhook/conversion-started`. Dispara quando `conversion_status` vira `in-progress`, uma vez só.
- **Homologação:** `emit_conversion_event(round_id, event_key)` (migration `20261210180000_conversion_homologation_reform.sql`, L952+) → POST `webhook/conversion-homologation-event`.
  - Eventos: `conversion_homologation_sent`, `conversion_homologation_resent`, `conversion_homologation_issues`, `conversion_homologation_approved`.
  - Payload atual: `event_key, project_id, queue_id, round_id, round_number, scope_label, client_name, ticket_number, ellevo_os_number, system_type, legacy_system, deployment_start_date, conversion_analyst_name, homologation_analyst_name, performed_by_name, portal_url, homologation_username, homologation_password, include_credentials_in_email, delivery_notes, verdict, keep_environment_active, approved_scope_notes, review_summary_text, items, artifacts, hub_conversion_url, hub_homologation_url, to_emails, cc_emails, recipients`.
  - Idempotência: `automation_dispatches` por `automation_type = event_key` e `round_id`.
- Existe também `webhook/conversao-dados`, com 5 referências. Descubra o que é antes de mexer.
- **Não há** nada de thread: nenhum `message_id` gravado.

### 7.2 O que o usuário quer
1. O e-mail de **envio para homologação** com **todos** os dados:
   - cliente, sistema, sistema legado, Nº Chamado, rodada e escopo, implantador ou "todos do sistema";
   - prazo ("até dd/mm, último dia útil antes da Implantação");
   - acesso ao ambiente (portal, usuário, e a senha **só** se `include_credentials_in_email`);
   - link da base e artefatos, observações de entrega, links do HUB.
2. **Toda a troca seguinte responde nesse mesmo e-mail** (mesma conversa no Outlook):
   - implantador assumiu;
   - devolveu para ajustes, com **lista dos apontamentos**: título, descrição, gravidade, prints como link;
   - Conversão reenviou (nova rodada), com o que foi corrigido;
   - aprovado ou aprovado parcialmente, com parecer, ressalvas e "manter ambiente ativo";
   - **conversão concluída** pela Conversão, destacando se ficou com pendências (7.4).
3. **Fora do escopo (decidido):** abrir, editar ou resolver pendências **não** dispara e-mail.

### 7.3 Implementação proposta
- **Banco** (migration `2026121xxxxxxx_conversion_email_thread.sql`):
  - `conversion_queue.email_thread_message_id text`, `email_thread_subject text`. A conversa é **por conversão**, não por rodada: as rodadas #2 e #3 respondem no mesmo e-mail;
  - RPC `set_conversion_email_thread(p_queue_id uuid, p_message_id text, p_subject text)`, `SECURITY DEFINER`, acessível só pelo service role ou segredo do webhook. O n8n chama essa função depois de enviar o primeiro e-mail;
  - `emit_conversion_event` passa a mandar no payload:
    - `email_thread_message_id`, `email_thread_subject`;
    - `history`: array das rodadas anteriores com veredito, resumo e contagem de apontamentos;
    - `items_detail` completo;
    - `deadline_date` (último dia útil antes da Fase 1, calculado em SQL igual ao front);
    - `ticket_label: 'Nº Chamado'`;
    - `system_implementers_label` ("Todos implantadores do sistema X" quando não há implantador);
  - novos `event_key`: `conversion_homologation_assumed` (no `assume_homologation_round`) e, se fizer sentido, `conversion_homologation_released`. Adicione ao `IF p_event_key NOT IN (...)` e ao roteamento;
  - não vazar senha: manter a regra `include_credentials_in_email`.
- **n8n** (workflow `wH3U1PigSZusVinU`):
  - **ler o workflow inteiro antes** (nós, credencial de e-mail: Outlook/Graph ou SMTP);
  - `Switch` por `event_key`;
  - **Envio por SMTP de uma conta Gmail (decidido).** Para a resposta cair na mesma conversa:
    - **o `Message-ID` é gerado por nós e é determinístico:** `<conv-{queue_id}@siplan-hub.local>`. Com isso **não é preciso callback** para gravar o id: o banco manda `email_thread_message_id` já calculado no payload. A RPC `set_conversion_email_thread` pode sair do plano; manter só `email_thread_subject` se o assunto puder mudar;
    - cada e-mail seguinte gera um Message-ID próprio (`<conv-{queue_id}-{event_key}-{round_number}-{epoch}@siplan-hub.local>`) e manda `In-Reply-To: <conv-{queue_id}@siplan-hub.local>` e `References: <conv-{queue_id}@siplan-hub.local>`;
    - **assunto idêntico** em toda a conversa, com `Re: ` a partir do 2º e-mail. Exemplo: `Homologação de Conversão · {client_name} · Chamado {ticket}`. Gmail (remetente) e Outlook (destinatários) também agrupam pelo assunto, então ele não pode mudar entre rodadas: **não** colocar o nº da rodada nem o status no assunto, só no corpo;
    - **verificar primeiro** se o nó "Send Email" (SMTP) da versão do n8n instalada aceita headers personalizados (`Message-ID`, `In-Reply-To`, `References`; em algumas versões fica em Options → "Custom Headers"). Se não aceitar:
      - plano B: nó HTTP para a **Gmail API** (`users.messages.send` com `threadId`, usando a mesma conta via OAuth). Isso exige credencial OAuth do Gmail no n8n, então confirmar com o usuário antes;
      - plano C: só o assunto idêntico com `Re:`. Agrupa no Outlook, mas é menos garantido;
    - o Gmail pode **reescrever o `Message-ID`** do primeiro envio. Teste: envie 2 e-mails de teste para um endereço interno e confira, no "Mostrar original" do e-mail recebido, que `In-Reply-To` bate com o `Message-ID` do primeiro. Se o Gmail reescrever, use o plano B;
  - templates HTML com o vocabulário do bloco 1: nada de Go-Live, OS, Ellevo, Nextcloud;
  - apontamentos em tabela: nº, título, descrição, gravidade, link dos prints. **Atenção:** o bucket `conversion-posts` é público hoje. A correção está no card "Proteger RPCs de homologação de conversão", então os links podem mudar para URL assinada;
  - responder ao webhook rápido (Respond to Webhook no início), para não estourar timeout do `pg_net`.
- **Teste ponta a ponta:**
  - criar uma rodada num projeto de teste, ou usar o modo "test webhook" do n8n com payload capturado em `automation_dispatches`;
  - conferir que o 2º e o 3º e-mails aparecem na mesma conversa no Outlook;
  - **não disparar e-mail para clientes ou implantadores reais sem combinar com o usuário.**

### 7.4 Conclusão com sinalização de pendências (decidido)
- **Na tela:** o botão "Concluir" do drawer (só aparece com a conversão aprovada) abre um modal "Concluir conversão" com:
  - opção **"Concluir com pendências"** (switch/checkbox, desligada por padrão);
  - ligada, aparece a lista para cadastrar uma ou mais pendências: título, descrição, responsável (padrão: analista da conversão), Nº Chamado 0800 opcional. É **o mesmo formulário e a mesma tabela `conversion_issues`** da aba Pendências. Extraia o form de `ConversionIssuesTab.tsx` para um componente compartilhado (`ConversionIssueFormFields`), usado também no 4.2;
  - os apontamentos de homologação **ainda abertos** (`conversion_round_items` com status ≠ `fixed`/`resolved`) aparecem pré-marcados como sugestão de pendência. Ao concluir, cada um marcado vira um `conversion_issues` com referência ao item (`source_round_item_id`, nova coluna opcional).
- **Banco:**
  - RPC nova `complete_conversion(p_queue_id uuid, p_issues jsonb)`, `SECURITY DEFINER`, que valida a permissão `conversion_home` (update). Na mesma transação:
    - grava `queue_status='done'` e `completed_at`;
    - insere as pendências;
    - grava `conversion_queue.completed_with_issues boolean` (coluna nova, default false);
    - registra o evento no histórico;
    - chama `emit_conversion_event(current_round_id, 'conversion_completed')`;
  - adicionar `'conversion_completed'` à lista de `event_key` aceitos e ao roteamento (mesmos destinatários da rodada: Conversão + implantador da homologação).
- **E-mail** (resposta na mesma conversa): "Conversão concluída". Se `completed_with_issues`, mostrar um **bloco de destaque** (fundo âmbar) "Concluída com N pendência(s)", com a lista (título, responsável, Nº Chamado). Sem pendências: "Concluída sem pendências".
- O card resultante já cai em "Finalizadas com pendência" (bloco 4), porque há `conversion_issues` abertas. **Não** há disparo quando essas pendências mudarem depois.
- Remova de `useConversionQueue.ts` o update solto de conclusão (L540) e use a RPC.
- Testes: modal com o switch ligado exige ao menos 1 pendência; desligado conclui direto; apontamento aberto aparece pré-marcado.

---

## 8. Etapa 3 "Conversão de Dados" em `/projects` sincronizada com a Conversão e Homologação

### 8.1 Como está hoje
- `src/components/ProjectManagement/Forms/StageForms/ConversionStageForm.tsx` (341 linhas):
  - já mostra o badge de status da fila (`getConversionQueueStatusMeta`) e o nº de pendências abertas;
  - os campos "Status Homologação" (Select manual: Adequado / Parcialmente Adequado / Inadequado / Aguardando Adequação), "Responsável Homolog." (autocomplete manual) e "Agendado Para (Homolog.)" são **editados à mão** e não se sincronizam com as rodadas.
- Colunas de `projects` ligadas à conversão: `conversion_status, conversion_responsible(_id), conversion_start_date, conversion_end_date, conversion_sent_at, conversion_finished_at, conversion_approved_at/_by, conversion_homologation_status, conversion_homologation_workflow_status, conversion_homologation_responsible(_id), conversion_homologation_date, conversion_homologation_complete, conversion_observations, conversion_last_version_sent_at/_by, …`.
- Gatilhos existentes:
  - `trg_sync_conversion_queue_insert_to_project` só no **INSERT** da fila;
  - `useConversionQueue.ts` faz updates soltos em `projects` (L314, 360, 451, 540, 711).
  - Não há sincronização das rodadas.

### 8.2 Fonte única: trigger no banco (não no front)
- Migration `2026121xxxxxxx_sync_conversion_to_project_stage.sql`:
  - função `sync_project_conversion_stage(p_project_id uuid)` que recalcula tudo a partir de `conversion_queue` + rodada atual + `conversion_issues` e faz um `UPDATE projects` só das colunas de conversão;
  - triggers `AFTER INSERT OR UPDATE` em `conversion_queue`, `conversion_homologation_rounds`, e em `conversion_issues` (só para o resumo de pendências), chamando a função;
  - evitar recursão: os triggers de `projects` (`trg_handle_conversion_dispatch`, `trg_notify_project_stage_lifecycle`) **não podem** disparar e-mail de novo. Use `set_config('app.internal_routing','1',true)`, que já é o padrão em `notify_conversion_queue_lifecycle`, ou compare `OLD`/`NEW` antes de atualizar.
- Mapeamento:

  | Origem (Conversão/Homologação) | Campo do projeto |
  |---|---|
  | fila `pending` | `conversion_status='todo'` |
  | `in_progress` / `homologation_issues` | `conversion_status='in-progress'` |
  | `awaiting_homologation` / `homologation` / `approved` | `conversion_status='in-progress'` |
  | `done` | `conversion_status='done'` |
  | `cancelled` | `conversion_status='todo'` (decidido) |
  | `assigned_to` / `assigned_to_name` | `conversion_responsible_id` / `conversion_responsible` |
  | `started_at` (1º "Assumir") | `conversion_start_date` |
  | `completed_at` | `conversion_end_date` / `conversion_finished_at` |
  | 1º envio da rodada (`sent_at` rodada #1) | `conversion_sent_at` |
  | último envio de rodada | `conversion_last_version_sent_at/_by` |
  | rodada `awaiting_homologation` / `in_review` | `conversion_homologation_status='Aguardando Adequação'` |
  | rodada `returned_issues` | `'Inadequado'` |
  | rodada `partially_approved` | `'Parcialmente Adequado'` |
  | rodada `approved` | `'Adequado'` + `conversion_homologation_complete=true` + `conversion_approved_at/_by` |
  | `assigned_analyst_id/_name` da rodada | `conversion_homologation_responsible_id` / `conversion_homologation_responsible` |
  | prazo (último dia útil antes da Fase 1) | `conversion_homologation_date` |
  | status da rodada cru | `conversion_homologation_workflow_status` |

  Confirme os valores aceitos pelas colunas: `select distinct conversion_homologation_status from projects`. Confirme também os nomes reais das colunas de rodada (`sent_at`, `verdict_at` etc.) com `\d conversion_homologation_rounds`.
- **Backfill** na mesma migration: `select sync_project_conversion_stage(project_id) from conversion_queue;`. Antes, rode um SELECT que mostra o **diff** do que vai mudar e confirme com o usuário, porque são dados de produção.

### 8.3 Frontend da Etapa 3
- `ConversionStageForm.tsx`:
  - **resumo no topo** ("Resumo da Conversão"):
    - status da fila com o vocabulário novo;
    - analista;
    - subetapa (`work_stage`);
    - "Rodada #N · status";
    - implantador;
    - prazo da homologação;
    - nº de apontamentos abertos;
    - nº de pendências;
    - link "Abrir na Conversão" (`/conversion/atividades?projectId=…`);
  - "Status Homologação", "Responsável Homolog." e "Agendado Para (Homolog.)" ficam **somente leitura** quando existe fila de conversão, com o badge "Sincronizado da Conversão". Sem fila (projeto antigo), continuam editáveis;
  - renomear "Agendado Para (Homolog.)" → **"Prazo da homologação"**.
- `useConversionQueue.ts`: os updates manuais em `projects` (L314, 360, 451, 540, 711) passam a ser redundantes com o trigger. **Remova-os** para não haver duas fontes, ou deixe só o que o trigger não cobre. Rode os testes `conversion-queue-send-idempotency.test.ts` e `use-projects-v2-observations-sync.test.tsx`.
- Realtime ou invalidação: ao abrir o modal do projeto, `useProjectDetails` precisa refletir a mudança. Confira se há subscription em `projects`; senão, `staleTime` curto ou `refetchOnWindowFocus` para a query de detalhes. Na tela de Conversão, invalide `["projectDetails", projectId]` depois das mutações.
- Também conferir: `src/utils/project-transformers.ts` (mapeamento de colunas → `ConversionStageV2`), `src/types/ProjectV2.ts`, relatórios que leem `conversion_homologation_status` (`IndividualProjectReport`, `StageAnalysisTimeline`, `PipelineStatus`). Os valores não mudam, só a origem.
- Testes:
  - unit da função de mapeamento no front, se existir;
  - teste do `ConversionStageForm`: campos read-only com fila, editáveis sem fila; o resumo mostra a rodada.

---

## 9. Fechamento

1. `npx tsc --noEmit -p tsconfig.app.json` com 0 erros; `npx vitest run` inteiro verde; `npx eslint` nos arquivos alterados.
2. Verificar no navegador logado (1440×900 e mobile 375):
   - `/conversion/atividades` abre na fila do analista de Conversão;
   - "Novas Conversões" sem o FRANCA;
   - aba Finalizadas com o colapsável;
   - modal sem os termos proibidos e com o prazo certo;
   - drawer sem a aba Feed;
   - `/projects` Etapa 3 com o resumo sincronizado.
3. `docs/CONHECIMENTO_PROCESSOS_E_OPERACAO_HUB.md`: vocabulário, padrão por analista, "Novas Conversões" e regra de exclusão, aba Finalizadas, feed no Detalhes, e-mail em conversa única, sincronização da Etapa 3.
4. `pageHelpRegistry.ts` (`/conversion/atividades`, `/implantadores/homologation`, `/projects`, se houver texto da etapa).
5. Changelog: uma migration nova com `insert into notifications (category='changelog', ...)` resumindo as mudanças.
6. Commit e PR só a pedido do usuário (identidade `BrunoHF04`, sem trailer de IA).

## Decisões do usuário (11/12/2026), já valendo para os blocos acima
- **"Pausado" = `global_status = 'blocked'`.** Confirmado (3.3).
- **Os 2 itens `pending` já em Implantação (FRANCA e o outro) são concluídos direto no banco** (3.3).
- **Fila `cancelled` → `conversion_status = 'todo'`.** Confirmado (8.2).
- **O e-mail em conversa cobre só a troca Conversão → Homologação → Conversão**, antes da Implantação. Pendências **não** disparam e-mail. Mas, ao concluir, a Conversão pode sinalizar que há pendências, e o e-mail de conclusão destaca isso (7.4).
- **n8n envia por SMTP com uma conta Gmail** (7.3).
