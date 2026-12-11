# Módulo: Conversão e Modelos OrionTN

Documentação técnica por tela do grupo **Conversão e Modelos OrionTN** do Siplan HUB (React 18 + TypeScript + Vite + Supabase).

Este módulo cobre dois fluxos complementares:

1. **Esteira de Conversão** — fila operacional de migração de dados legados dos clientes, incluindo o controle dos "motores"/conversores e a homologação da conversão.
2. **Modelos OrionTN** — gestão e produção dos modelos (documentos) no ecossistema OrionTN / Modelos TN, com dashboard, listagem de projetos e o editor de modelos (Modelos Editor).

Todas as telas ficam sob `ProtectedRoute` + `MainLayout` em [`src/App.tsx`](../../src/App.tsx), portanto exigem usuário autenticado. Algumas ações são adicionalmente restritas por equipe (`team`) ou por permissões.

## Índice das telas

| Tela | Rota | Arquivo-fonte |
|------|------|---------------|
| [Gestão de Atividades (Fila de Conversão)](#1-gestão-de-atividades--fila-de-conversão) | `/conversion/atividades` | [Conversion.tsx](../../src/pages/conversion/Conversion.tsx) |
| ↳ Drawer unificado de detalhe, envio de rodada, homologações e pendências | (componentes) | `src/components/conversion/` (`ConversionDetailDrawer`, `SendHomologationRoundDialog`, `ConversionQueueBoard`, `ConversionHomologationsTab`, `ConversionIssuesTab`) |
| [Motores de Conversão](#2-motores-de-conversão) | `/conversion/engines` | [ConversionEngines.tsx](../../src/pages/conversion/ConversionEngines.tsx) |
| [Homologação de Conversões (Implantadores)](#21-homologação-de-conversões) | `/implantadores/homologation` | [ImplantadoresHomologation.tsx](../../src/pages/implantadores/ImplantadoresHomologation.tsx) |
| [Dashboard — Modelos Editor](#3-dashboard--modelos-editor) | `/orion-tn-models/dashboard` | [OrionTNDashboard.tsx](../../src/pages/conversion/OrionTNDashboard.tsx) |
| [Projetos OrionTN](#4-projetos-oriontn) | `/orion-tn-models/projects` | [OrionTNProjects.tsx](../../src/pages/conversion/OrionTNProjects.tsx) |
| [Modelos Editor (Workspace)](#5-modelos-editor-workspace) | `/orion-tn-models/:projectId?` | [OrionTNModels.tsx](../../src/pages/conversion/OrionTNModels.tsx) |

---

## 1. Gestão de Atividades — Fila de Conversão
- **Rota:** `/conversion/atividades` (suporta deep-link `?projectId=...&tab=queue|homologations|issues`)
- **Arquivo-fonte:** [src/pages/conversion/Conversion.tsx](../../src/pages/conversion/Conversion.tsx) (modularizado em `src/components/conversion/`)
- **Acesso (RBAC puro):** Protegido por `conversion_home:view`. Ações de escrita/criação/execução/exclusão respeitam `conversion_home:create`, `conversion_home:edit`, `conversion_home:execute` e `conversion_home:delete` (sem checagem legada de `team === "conversion"`).

### Arquitetura Atualizada (Pós-Reformulação)
- **Desacoplamento:** `resolveConversionQueueStatus` nunca força `"done"` a partir de `projects.conversion_status`. Projetos já finalizados com fila ou pendências abertas exibem o badge `Projeto Finalizado · Conversão Ativa`.
- **Hooks React Query compartilhados:** `useConversionQueue`, `useHomologationRounds` (RPCs `create_homologation_round`, `assume_homologation_round`, `release_homologation_round`, `submit_homologation_verdict`), `useHomologationEvents`, `useConversionIssues`, `useOperationalImplementers` (lista dinâmica via `operational_roles`), `useRequestConversionEngine` e `useConversionEnginesCatalogSummary` (auto-match de motor no card).
- **Fluxo de Rodadas:** O modal `SendHomologationRoundDialog` envia a Rodada #1 ou reenvia Rodada #N+1 em 1 passo, com links externos (SharePoint/OneDrive), credenciais opcionais e seleção de itens `pending` corrigidos (`p_fixed_item_ids`).
- **Drawer Unificado (`ConversionDetailDrawer`):** Centraliza ações (assumir, transferir com motivo, solicitar motor, editar observações com debounce/rollback, remover com `AlertDialog`), histórico de rodadas (HTML sanitizado via `DOMPurify`), feed de publicações e timeline de eventos — sem modais aninhados.
- **Pendências & Complementos (`ConversionIssuesTab`):** Seletor com busca entre todos os projetos do Hub (inclusive encerrados), `issue_kind` (`post_golive`, `pending_leg`, `homologation_followup`), `external_link`, edição, resolução, reabertura e exclusão.

### 2.1. Homologação de Conversões
- **Rota:** `/implantadores/homologation` (suporta `?projectId=...`)
- **Acesso (RBAC puro):** `conversion_homologation:view` e `conversion_homologation:execute`.
- **Workspace em 2 colunas (`HomologationWorkspace`):** Contexto da rodada (portal, credenciais mascaradas com revelar/copiar, links SharePoint/OneDrive, histórico de rodadas) + Editor WYSIWYG com colagem `Ctrl+V` de prints inline, apontamentos por rotina, revalidação de itens corrigidos, anexos `.docx`/`.pdf` no bucket privado `project-files` e 3 vereditos (`approved`, `partially_approved`, `issues_found`).

### Objetivo
Gerenciar a fila de migração de dados (conversão) dos clientes. Centraliza o ciclo de vida de cada conversão: entrada como pendente, atribuição a um analista, acompanhamento em andamento, envio para homologação pelos implantadores e conclusão. Também oferece a solicitação de criação do "motor"/conversor e o histórico de publicações (trâmites) por projeto.

### Dados e Hooks
- **`useConversionQueue({ userId })`** — [src/hooks/useConversionQueue.ts](../../src/hooks/useConversionQueue.ts). Hook central da tela.
  - **Query:** `supabase.from("conversion_queue").select("*, projects!inner(client_name, ticket_number, system_type, legacy_system, implementation_phase1)")`, ordenado por `priority` (asc) e `sent_at` (asc). O `deploymentDate` é derivado de `projects.implementation_phase1.startDate`.
  - **Coleções derivadas (memoizadas):**
    - `myQueue` — itens `assigned_to === userId` que não estejam em `done`, `cancelled`, `awaiting_homologation` nem `homologation`.
    - `generalQueue` — todos os itens ativos (exclui `done`, `cancelled`, `awaiting_homologation`, `homologation`).
    - `homologationQueue` — itens em `homologation`, `awaiting_homologation`, `homologation_issues` ou (`done` com `homologationStatus === "approved"`).
    - `kpis` — `{ totalInQueue, pending, inProgress, completed, myQueueCount }`.
  - **Mutations (todas re-executam `fetchQueue` ao final):**
    - `assignToMe(queueId, userId, userName, projectId)` — atualiza `conversion_queue` (`assigned_to`, `assigned_to_name`, `assigned_at`, `queue_status="in_progress"`, `started_at`) **e** `projects` (`conversion_responsible`, `conversion_start_date`, `conversion_status="in-progress"`). Registra `activityLogger.logConversionAction("conversion_queue_assigned", ...)`.
    - `transferTo(queueId, newUserId, newUserName, projectId?)` — reatribui na fila e, se `projectId` informado, atualiza `conversion_responsible` no projeto. Log `conversion_queue_transferred`.
    - `updateQueueStatus(queueId, status)` — atualiza `queue_status` (grava `completed_at` quando `done`).
    - `sendToHomologation(queueId, projectId, analystId, analystName, sentByName)` — marca `queue_status="awaiting_homologation"`, grava `homologation_analyst[_name]`, `homologation_sent_at`, `homologation_status="pending"` e insere registro em **`homologation_events`** (`from_status`/`to_status`, `performed_by`, `notes`, `issues_count=0`).
    - `approveHomologation(queueId)` — atalho para `updateQueueStatus(queueId, "done")`.
    - `removeFromQueue(queueId, projectId)` — deleta a linha de `conversion_queue` e reseta o projeto (`conversion_sent_at=null`, `conversion_status="todo"`, `conversion_responsible=null`, `conversion_start_date=null`). Log `conversion_queue_removed`. Emite toast de sucesso/erro.
    - `refetch` — recarrega a fila (botão "Atualizar").
- **`useTeamAreas()`** — fornece `members`; a tela filtra em `conversionMembers` (`area === "conversion"`) e `implementationMembers` (`area === "implementation"`) para os seletores de transferência e de vínculo de implantador.
- **`useConversionEngines()`** — usado apenas para `requestEngine(queueId, notes, userName)` no diálogo "Enviar para Criação do Conversor" (grava `engine_status="pending_engine"` e metadados na `conversion_queue`).
- **`useAuth()`** — `user`, `team`. Deriva `currentUserId` e `currentUserName` (`full_name` → `email` → "Usuário").
- **Notificações:** o envio inicial à fila (`sendToConversion`, disparado em outra tela) insere em `notifications` (team "conversion"). O envio à homologação atualmente **não** cria notificação (comentado no código).

### Componentes principais
- **KPIs (5 cards clicáveis):** Minha Fila, Pendentes, Em Andamento, Finalizados, Total na Fila. Cada card abre um **modal de detalhe do KPI** (`kpiModal`) listando os projetos daquela categoria.
- **Filtros:** busca por cliente/ticket (`searchQuery`), filtro de status (`statusFilter`) e filtro de sistema (`systemFilter`, opções derivadas dinamicamente de `queue`). A função `filterItems` aplica os três em conjunto.
- **Tabs (`Tabs`):** `general` (Fila Geral), `homologations` (Homologações) e `my-queue` (Minha Fila — só aparece via botão "Minha Fila" para a equipe de conversão).
- **`renderQueueItem`** — card padrão da Fila Geral (indicador de motor/engine, badges de status/prioridade/dias na fila, responsável, previsão de implantação, e painel de ações).
- **`renderHomologationitem`** — card dedicado da esteira de homologação (mostra Conversor responsável e Implantador vinculado ou "Fila em Aberto / Pendente").
- **`MyQueueDetailedCard`** — usado na aba Minha Fila (ver subseção 1.1).
- **`ConversionPostDrawer`** ([src/components/conversion/ConversionPostDrawer.tsx](../../src/components/conversion/ConversionPostDrawer.tsx)) — drawer de histórico de publicações/pareceres, abre em `defaultTab` "posts" ou "homologations".
- **Diálogos:** Transferir Projeto, Enviar para Homologação (com vínculo opcional de implantador), Enviar para Criação do Conversor (com observações) e Detalhe de KPI.

### Fluxos e Interações
- **Assumir:** em itens sem responsável (`!item.assignedTo`) e para a equipe de conversão → `assignToMe` → item passa a "Em Andamento" e entra na Minha Fila.
- **Enviar p/ Homologação:** disponível quando `queueStatus === "in_progress"`. Abre diálogo; permite vincular um implantador ou "Deixar em Aberto (Fila Geral)" (`unassigned_open`). Confirma via `sendToHomologation`.
- **Ver Inconsistências / Ver Parecer Final:** abrem o `ConversionPostDrawer` na aba "homologations" (vermelho para `homologation_issues`, verde para `done` + `approved`).
- **Ver Publicações:** abre o drawer na aba "posts".
- **Ver Detalhes:** navega para `/projects?id={projectId}` (via `window.location.href`).
- **Menu de ações secundárias (`DropdownMenu`, equipe de conversão):** "Enviar para criação do Conversor" (só se `!item.engineStatus`), "Transferir" e "Remover da Fila" (com `confirm`).
- **Transferir:** seleciona novo responsável entre `conversionMembers` (exceto o usuário atual), campo de observações opcional; também permite remover da fila.
- Feedback ao usuário via `toast` (sonner) em todas as ações.

### Regras de Negócio e Estados
- **Status da fila (`queue_status`)** — labels em `STATUS_LABELS`: `pending` (Pendente), `in_progress` (Em Andamento), `awaiting_homologation` (Aguard. Homologação), `homologation` (Em Homologação), `homologation_issues` (Com Inconsistências), `done` (Concluído). Cores em `STATUS_COLORS` (borda esquerda do card muda por status).
- **Prioridade (`priority`)** — badge "P{n}": `<=2` vermelho (alta), `<=4` laranja (média), caso contrário cinza.
- **Dias na fila** — calculado a partir de `sentAt`; destaca laranja (>3d) e vermelho (>5d).
- **Engine/motor (`engine_status`)** — indicador visual com engrenagem: `pending_engine` (Aguard. Extração da Base, laranja), `engine_in_development` (Motor em Dev, azul, girando), `engine_ready` (Motor Pronto, verde).
- **Homologação em aberto** — na aba Homologações, ausência de `homologationAnalystName` exibe "Fila em Aberto / Pendente" (badge pulsante).
- **Previsão de Implantação** — vem de `implementation_phase1.startDate`; exibe "Ainda Sem Previsão" quando ausente.
- **Estados de UI:** `loading` (Carregando...), estados vazios específicos por aba (fila vazia, nenhuma conversão, nenhuma homologação).

### Pontos de Manutenção
- Toda a lógica de dados está em `useConversionQueue`; alterações de schema (`conversion_queue`, `projects`, `homologation_events`) exigem ajuste do mapeamento em `fetchQueue` e das mutations.
- `STATUS_LABELS`/`STATUS_COLORS` são duplicados entre `Conversion.tsx` e `MyQueueDetailedCard.tsx` (atenção a divergências — ex.: `pending` é cinza aqui e âmbar no card detalhado).
- Navegação "Ver Detalhes" usa `window.location.href` (recarrega a página) em vez do router — ponto de possível refatoração.
- A criação de notificação no envio à homologação está desativada (comentada) em `sendToHomologation`.
- O filtro de status no seletor não inclui `homologation_issues` como opção explícita (apesar de existir como estado).

### 1.1. Subseção: Cartão detalhado da Minha Fila (`MyQueueDetailedCard`)
- **Arquivo-fonte:** [src/pages/conversion/MyQueueDetailedCard.tsx](../../src/pages/conversion/MyQueueDetailedCard.tsx)
- **Uso:** renderizado para cada item de `myQueue` na aba "Minha Fila" de `/conversion`.

**Objetivo.** Exibir um cartão compacto (`CompactQueueCard`) que, ao clicar, abre um **modal detalhado** para editar a etapa de Conversão de Dados do projeto diretamente e gerenciar publicações/trâmites.

**Dados e Hooks.**
- Ao abrir o modal (`isOpen`), busca o projeto: `supabase.from("projects").select("*").eq("id", item.projectId).single()`. Mapeia campos de conversão (`conversion_status`, `conversion_responsible`, `conversion_start_date`, `conversion_end_date`, `conversion_homologation_status`, `conversion_homologation_responsible`, `conversion_sent_at`, `conversion_finished_at`, `conversion_observations`) e de contexto do projeto (`project_leader`, `implantation_type`, `legacy_system`, `sold_hours`, `work_hours`, `description`).
- **`useConversionPosts(projectId)`** — `posts`, `createPost`, `deletePost`, `uploadImage` (só ativo com o modal aberto).
- **`useAuth()`** — identifica autor das publicações.
- **`updateField(dbField, value)`** — grava diretamente em `projects` (`update` + `updated_at`) com auto-save por campo (estado `saving`, spinner no header). `handleFieldChange` atualiza estado local e persiste.

**Componentes principais.** `CompactQueueCard`, `ProjectInfoSection` (dados do projeto), `RichTextEditor` (observações — converte blocos legados via `convertBlocksToTiptap`), `NewPostForm` + `ConversionPostFeed` (feed de publicações), seletores de Status e Status de Homologação.

**Regras/estados.**
- **Status da etapa** (`statusOptions`): `todo` (Não Iniciado), `in-progress` (Em Andamento), `done` (Finalizado), `blocked` (Bloqueado).
- **Status de Homologação:** Adequado / Parcialmente Adequado / Inadequado / Aguardando Adequação (cores por opção).
- Campos **somente leitura:** "Responsável" (auto preenchido ao assumir) e "Enviado em" (`conversion_sent_at`, editável apenas em `/projects` → Etapas). "Finalizado em" é editável (grava `conversion_finished_at` com hora fixa `T12:00:00Z`).
- Badges de status/engine/prioridade replicados no header do modal.
- **Ações:** "Transferir" (callback `onTransfer`) e "Enviar p/ Homologação" (só se `queueStatus === "in_progress"`; fecha modal e chama `onSendToHomologation`).

**Pontos de manutenção.** Persistência é **campo a campo** direto na tabela `projects` (sem passar por `useProjectsV2`), então mudanças de nomes de coluna impactam aqui; os `STATUS_*` locais divergem levemente dos de `Conversion.tsx`.

---

## 2. Motores de Conversão
- **Rota:** `/conversion/engines`
- **Arquivo-fonte:** [src/pages/conversion/ConversionEngines.tsx](../../src/pages/conversion/ConversionEngines.tsx)
- **Acesso:** Protegido por `conversion_engines.view`. Cadastro, atualização e exclusão exigem, respectivamente, `conversion_engines.create`, `conversion_engines.edit` e `conversion_engines.delete`.

### Objetivo
Cadastrar e acompanhar manualmente motores/conversores e ferramentas auxiliares. Motores identificam origem e destino; extratores, utilitários e outros itens usam um nome próprio e as observações para descrever sua finalidade. Solicitações vindas da fila antiga continuam sincronizadas com o cadastro central.

### Dados e Hooks
- **`useConversionEngines()`** — [src/hooks/useConversionEngines.ts](../../src/hooks/useConversionEngines.ts).
  - **Query:** lê `conversion_engines`, incluindo os vínculos opcionais com `projects` e `conversion_queue`, e ordena por `created_at` desc.
  - **`kpis`:** `{ inDevelopment, maintenance, finished, total }`.
  - **Mutations:** `createEngine(input, userName)` cadastra manualmente; `requestEngine(queueId, notes, userName)` sincroniza uma solicitação da fila; `updateEngine(engineId, input)` edita todos os campos e espelha o estado/notas na fila quando existir vínculo; `deleteEngine(engineId)` remove apenas o registro central do motor.
- Tipo `EngineStatus = "in_development" | "maintenance" | "finished"`.
- Tipo `EngineSpecialty = "tn_rc" | "protest" | "ri_td" | "other"`, exibido como TN/RC, Protesto, RI/TD ou Outros.
- Tipo `EngineRecordType = "conversion_engine" | "other_tool"`, que define os campos obrigatórios e a apresentação do card.

### Componentes principais
- **4 KPIs:** Em desenvolvimento, Em manutenção, Finalizados e Total (cards com borda colorida).
- **Filtros:** busca por sistemas, nome da ferramenta, especialidade, repositório, cliente ou ticket (`search`), filtro por status (`statusFilter`) e filtro por especialidade (`specialtyFilter`), incluindo registros antigos sem classificação.
- **Lista de motores:** grade responsiva que destaca o trajeto Origem → Conversão nos motores ou o Nome da ferramenta nos demais itens, com badges de tipo, status e especialidade, vínculo opcional ao projeto, data, responsável, Link DevOps e observações. Cards vinculados à fila abrem o `ConversionPostDrawer`.
- **Diálogo "Cadastrar motor":** a opção "Outro tipo de ferramenta" troca Sistema de origem e Sistema de conversão por Nome da ferramenta. Especialidade e Status continuam obrigatórios; Link DevOps e observações são opcionais.
- **Diálogo "Editar motor":** permite alterar todos os campos do cadastro, com o mesmo comportamento responsivo e as mesmas validações da criação.
- **Confirmação "Excluir motor":** identifica o trajeto do motor e exige confirmação antes da remoção definitiva.
- **`ConversionPostDrawer`** — histórico de publicações do motor selecionado.

### Fluxos e Interações
- Botão "+ Motor" → abre o cadastro manual → o usuário escolhe o status inicial entre as mesmas opções disponíveis no filtro.
- Clicar em um card vinculado a projeto → abre o drawer de publicações.
- Botão "Editar" (para em `stopPropagation`) → abre o cadastro preenchido → salvar persiste e recarrega.
- Botão "Excluir" → abre confirmação destrutiva → `deleteEngine` remove e recarrega a lista.

### Regras de Negócio e Estados
- **`ENGINE_STATUS_CONFIG`** define label/cor/ícone por status: `in_development` (Em desenvolvimento, azul, Code2), `maintenance` (Em manutenção, laranja, Wrench) e `finished` (Finalizado, verde, CheckCircle2).
- Estados de UI: `loading` (spinner central) e vazio ("Nenhum motor ou ferramenta encontrado").
- Os status desta tela representam o ciclo de vida do motor e não os estados operacionais dos projetos. Ao sincronizar com a fila legada, desenvolvimento/manutenção são espelhados como `engine_in_development` e finalizado como `engine_ready`.
- A especialidade é obrigatória no cadastro e na edição. Registros anteriores à coluna permanecem sem classificação até serem editados, evitando atribuição automática incorreta.
- O banco exige origem e destino para `conversion_engine`; para `other_tool`, exige apenas `tool_name` e mantém os dois sistemas nulos.

### Pontos de Manutenção
- A persistência principal fica em `conversion_engines`, com RLS por ação. O cast `(supabase as any)` está restrito ao hook enquanto o restante do schema legado não puder ser regenerado integralmente.
- A exclusão remove o registro de `conversion_engines`, mas preserva o histórico operacional da `conversion_queue` quando houver vínculo.
- `requestEngine` é acionado a partir de `/conversion` e mantém `conversion_queue` sincronizada para compatibilidade.
- Não há atualização em tempo real: depende do `refetch`/reabertura.

---

## 3. Dashboard — Modelos Editor
- **Rota:** `/orion-tn-models/dashboard`
- **Arquivo-fonte:** [src/pages/conversion/OrionTNDashboard.tsx](../../src/pages/conversion/OrionTNDashboard.tsx)
- **Acesso:** Protegido (autenticado).

### Objetivo
Visão gerencial do estágio **Modelos Editor** dentro dos projetos OrionTN. Consolida indicadores de status, contagem de arquivos, distribuição de progresso e uma tabela dos projetos em andamento no editor.

### Dados e Hooks
- **`useProjectsV2()`** — [src/hooks/useProjectsV2.ts](../../src/hooks/useProjectsV2.ts). Fornece `projects` (React Query, key `projectsV3_with_dates`, lê `projects` com `is_deleted=false` via `transformToProjectV3`), `isLoading` e `updateProject` (mutation).
- **Filtros/derivações locais (memoizados):**
  - `orionProjects` — `systemType` em `"Orion TN" | "OrionTN" | "Modelos TN"`.
  - `withEditor` — subconjunto com estágio `stages.modelosEditor` presente.
  - `stats` — agrega por status (`todo`, `in-progress`, `done`, `blocked`, `waiting_adjustment`), soma `sentFiles`/`availableFiles`, calcula distribuição de progresso (faixas 0-25/26-50/51-75/76-100), `avgProgress` (média de `overallProgress`) e `recentProjects` (status `todo`/`in-progress`, ordenados por `lastUpdatedAt` desc, top 10).
- **Persistência:** apenas ao abrir um projeto no `ProjectModal` e salvar → `updateProject.mutate({ projectId, updates })` (que invalida `projects`, `projectsV3`, `projectsV3_with_dates`, `projectsList` e `projectDetails/{id}` e gera auto-log via `useTimeline`).

### Componentes principais
- **5 KPI Cards** (`KPICard` interno): Total c/ Editor, Em Andamento, Concluídos, Não Iniciados, Bloqueados (`blocked` + `waiting_adjustment`).
- **Card "Distribuição de Status"** — barras por `STATUS_CONFIG`.
- **Card "Arquivos"** — Arquivos Enviados (modelos p/ cliente), Arquivos Disponíveis (prontos p/ envio) e Taxa de Conclusão.
- **Card "Progresso dos Projetos"** — anel SVG de progresso médio + barras por faixa.
- **Tabela "Projetos em Andamento — Modelos Editor"** — cliente/ticket, status do editor, responsável, contagem de arquivos (enviados/disponíveis), data de atualização e ação "Abrir".
- **`ProjectModal`** ([src/components/ProjectManagement/ProjectModal.tsx](../../src/components/ProjectManagement/ProjectModal.tsx)) — abre o projeto selecionado.

### Fluxos e Interações
- "Abrir" na tabela → define `selectedProjectForModal` → abre `ProjectModal`; ao salvar dispara `updateProject.mutate`.
- Todos os números são recalculados client-side a partir de `projects`.

### Regras de Negócio e Estados
- Só entram no dashboard projetos OrionTN **que possuem** o estágio `modelosEditor` (`withEditor`).
- **`StageStatus`** e `STATUS_CONFIG` definem os 5 estados (label/cor/ícone/badge): Não Iniciado, Em Andamento, Concluído, Bloqueado, Aguard. Ajuste.
- Taxa de conclusão = `done / total` de `withEditor`.
- Estado de carregamento: spinner central. Estados vazios em cada card/tabela.

### Pontos de Manutenção
- O reconhecimento de projetos OrionTN é por string de `systemType` (três variações) — manter sincronizado com `OrionTNProjects.tsx` e `OrionTNModels.tsx` (que também considera `products`).
- As métricas dependem de `overallProgress`, `sentFiles`, `availableFiles` e `lastUpdatedAt` vindos de `transformToProjectV3`.

---

## 4. Projetos OrionTN
- **Rota:** `/orion-tn-models/projects`
- **Arquivo-fonte:** [src/pages/conversion/OrionTNProjects.tsx](../../src/pages/conversion/OrionTNProjects.tsx)
- **Acesso:** Protegido (autenticado).

### Objetivo
Listagem geral e gestão dos projetos do ecossistema OrionTN/Modelos TN, com KPIs por status global, busca, paginação e atalho para o Modelos Editor de cada projeto.

### Dados e Hooks
- **`useProjectsV2()`** — `projects`, `isLoading`, `updateProject`.
- **Filtro local:** `orionTNProjects` = `systemType` em `"Orion TN" | "OrionTN" | "Modelos TN"`.
- **Métricas por `globalStatus`:** `total`, `inProgressList` (`in-progress`), `doneList` (`done`), `blockedList` (`blocked`).
- **Busca/paginação (estado local):** `searchQuery` (cliente ou ticket), `pageSize` (5/10/25/50), `currentPage`; `filteredProjects` e `paginatedProjects` derivam disso.
- **Persistência:** `ProjectModal` → `updateProject.mutate`.

### Componentes principais
- **4 KPI Cards clicáveis:** Total OrionTN, Andamento, Finalizados, Bloqueios. Cada um abre um `Dialog` (`selectedMetric`) com a `ProjectTable` daquela categoria (títulos em `metricTitles`).
- **Card "Listagem de Projetos":** seletor de tamanho de página, busca e a `ProjectTable` paginada, com controles de paginação (primeira/última/vizinhas + reticências).
- **`ProjectTable`** (componente local) — colunas Cliente, Status (`statusMap`: done/blocked/in-progress/todo/archived), Progresso (barra + `overallProgress`) e Ações.
- **`ProjectModal`** — abrir projeto para edição.

### Fluxos e Interações
- **"Abrir"** (`ExternalLink`) → abre o `ProjectModal` do projeto.
- **Ícone `LayoutPanelTop`** → `Link` para `/orion-tn-models/{project.id}` (abre o Modelos Editor da tela 5).
- Clique num KPI → abre diálogo com a listagem detalhada; a partir dele "Abrir" fecha o diálogo e abre o modal.
- Busca e mudança de tamanho de página **resetam** para a página 1.

### Regras de Negócio e Estados
- Classificação por `globalStatus` (não pelo status do estágio) para os KPIs.
- Cores de status: `done` verde, `blocked` rosa, demais azul.
- Paginação só é exibida quando `totalPages > 1`.
- Estado de carregamento (spinner) e vazio ("Nenhum projeto OrionTN encontrado.").

### Pontos de Manutenção
- `useProjectsV2()` é chamado duas vezes (uma para `projects`/`isLoading`, outra só para `updateProject`) — ponto de simplificação.
- Reconhecimento OrionTN por `systemType` (sem considerar `products`, diferente da tela 5).
- `ProjectTable` é reutilizada tanto na listagem quanto nos diálogos de métrica (parâmetro `hideActionsOnMobile`).

---

## 5. Modelos Editor (Workspace)
- **Rota:** `/orion-tn-models/:projectId?` (o `projectId` é opcional; sem ele, mostra tela de seleção)
- **Arquivo-fonte:** [src/pages/conversion/OrionTNModels.tsx](../../src/pages/conversion/OrionTNModels.tsx)
- **Acesso:** Protegido (autenticado). Ações de arquivo dependem de **permissões** do usuário (`usePermissions`: `canUploadFiles`, `canDeleteFiles`, `canEditProjects`) dentro do `ModelosEditorWorkspace`.

### Objetivo
Espaço de trabalho para produzir e gerenciar os **modelos** (documentos) de um projeto OrionTN: recebe os modelos do cliente ("Enviados") e disponibiliza os modelos convertidos em JSON ("Disponíveis"), com controle de progresso, filtros, ações em lote e download compactado.

### Dados e Hooks
- **`useProjectsV2()`** — `projects`, `isLoading`, `updateProject`.
- **`useParams()` / `useNavigate()`** (react-router) — `projectId` da URL; `handleSelectProject(id)` navega para `/orion-tn-models/{id}`.
- **`orionProjects`** (memo) — inclui projetos com `systemType` `"Orion TN"`/`"Modelos TN"` **ou** `products` contendo `"Orion TN"`/`"OrionTN"` (critério mais amplo que as telas 3 e 4). `filteredProjects` aplica busca e ordena por `clientName` (`pt-BR`).
- **`updateStage(proj, "modelosEditor", updates)`** — helper que faz `updateProject.mutateAsync` mesclando `stages.modelosEditor` (persistência do estágio).
- **`ModelosEditorWorkspace`** consome:
  - **`useProjectFiles(project.id)`** — `uploadFile`, `getDownloadUrl`, `deleteFile` (Supabase Storage).
  - **`usePermissions()`** — gate de upload/delete/edição.
  - **`useModelGenerationJobs(project.id)`** ([src/hooks/useModelGenerationJobs.ts](../../src/hooks/useModelGenerationJobs.ts)) — fila de geração automática de modelos: `enqueueJob` (insere um job `pending`), `getLatestJobFor(sourcePath)` (status por arquivo) e assinatura **Realtime** que atualiza os badges e, ao concluir, recarrega os `availableFiles`.

### Componentes principais
- **Sidebar de projetos** (colapsável — `isSidebarOpen`) com busca, contador (`Badge`) e itens com efeito marquee (`getMarqueeStyle`).
- **Header** — nome do cliente selecionado e "Central de Modelos - {systemType}".
- **`ModelosEditorWorkspace`** ([src/components/ProjectManagement/ModelosEditor/ModelosEditorWorkspace.tsx](../../src/components/ProjectManagement/ModelosEditor/ModelosEditorWorkspace.tsx)):
  - Duas colunas fixas: **Modelos Enviados (Cliente)** (`sentFiles`) e **Modelos Disponíveis (JSON)** (`availableFiles`, `accept=".json"`).
  - Barra de **progresso** dos modelos (baseada em `sentFiles` marcados como `isDone`).
  - Busca por coluna, "Selecionar Todos", ações em lote (**Baixar Selecionados** em `.zip` via `jszip`, com subpasta nomeada pelo cliente; **Excluir Selecionados**), visualizar/baixar/excluir por arquivo e visualizador em tela cheia (`Dialog`).
  - `ModelosMetrics` — calcula "Média Necessária" (modelos/dia) comparando prazo (`startDate`/`endDate`) e progresso, sinalizando on-track/atrasado.
- Estado vazio ("Nenhum projeto selecionado").

### Fluxos e Interações
- Selecionar projeto na sidebar → atualiza a URL → `selectedProject` é resolvido de `projects`.
- Upload → `uploadFile.mutateAsync` → adiciona ao array (`sentFiles`/`availableFiles`) via `onUpdate`/`updateStage` → persiste no projeto.
- Marcar arquivo como concluído (`isDone`) → atualiza array e recalcula progresso.
- Download individual (fetch + blob) com fallback para nova aba; download em lote gera `.zip`.
- Exclusão remove do Storage e do array do estágio (com `confirm`).

### Geração automática de modelos (worker na VM)

Cada modelo do cliente na coluna **"Enviados"** que tenha uma **categoria** definida (`modelType`) exibe o botão **"Gerar modelo automático"** (`Wand2`). Ao clicar, o SiplanHUB **enfileira um job** — não gera na hora, pois o processamento leva **10 a 20 min**.

- **Categorias (`MODEL_TYPES` em [ProjectV2.ts](../../src/types/ProjectV2.ts)):** Minutas, Traslado, Livro, Qualificação de Partes, Qualificação de Imóvel, Cláusulas.
- **Arquitetura (fila de trabalho):** o botão faz `INSERT` em `model_generation_jobs` (status `pending`). Um **worker na VM Linux da empresa** ([vm-worker/](../../vm-worker/README.md)) puxa o job por **conexão de saída** (Realtime + polling — sem túnel nem porta aberta), roda a skill `criar-modelo-mesclado` pelo Codex em modo headless autônomo dentro de `/opt/Orion.Modelos`, e devolve o `modelo.json` para o bucket `project-files` + `project_files` + `modelos_editor_available_files`. O JSON **aparece sozinho** na coluna "Disponíveis" da mesma categoria (via Realtime).
- **Gerar em lote:** cada cabeçalho de categoria (coluna enviados) tem **"Gerar todos"** (`handleGenerateCategory`), que enfileira de uma vez os arquivos que **ainda não têm modelo** — pula os já **prontos** (`done`) e os **em andamento** (`pending`/`processing`), e re-tenta os de **erro/cancelado** (enfileiramento silencioso + 1 toast-resumo). Regerar um pronto específico: clicar no ✨ da linha.
- **Badges de status** (por arquivo, via `getLatestJobFor`, que **prioriza o job ativo**): **Na fila · Nº** (posição na fila, `Clock`) → **Gerando… Xm** (tempo decorrido, `Loader2`) → **Pronto** / **Erro** (`RotateCw` = tentar de novo) / **Cancelado** (`Ban`). Clicar no badge abre o **modal de andamento ao vivo** — feed com cada passo da IA na VM (`progress`/`progress_log` + Realtime), tempo decorrido, posição na fila e botão **Cancelar**.
- **Aviso ao concluir:** uma **transição de status** no Realtime dispara um `toast` (pronto / falhou / cancelado) — o analista não precisa ficar na tela.
- **Cancelar:** botão no modal — job `pending` é cancelado direto; job `processing` liga `cancel_requested` e o worker encerra o Codex em segundos (status `cancelled`).
- **Selo do gerador** (`useModelWorkerStatus`): "Gerador online/offline" no topo da coluna de enviados, lido do heartbeat `model_worker_heartbeat`. Offline = as gerações ficam na fila até o worker voltar. Um **watchdog** (cron) na VM reinicia o serviço se ele cair.
- **Validação de origem:** antes de enfileirar, checa se o arquivo ainda existe no Storage (`sourceExists` via `storage.list`) — bloqueia jobs fadados a "Object not found".
- **Concorrência/robustez:** `claim_model_generation_job` usa `FOR UPDATE SKIP LOCKED` (um worker por job); **reaper** (`requeue_stuck_model_jobs`) + **recuperação no boot** devolvem jobs travados à fila. **Anti-clobber:** upload/remoção de JSON disponível passam por RPCs atômicos (`append_available_model` / `remove_available_model`) e o transformer **não reescreve** `modelos_editor_available_files` em saves da etapa — assim o auto-save da tela nunca apaga um modelo gerado pelo worker.
- **Observação de qualidade:** o modo headless decide sozinho as escolhas que a skill normalmente pergunta — o resultado é um **rascunho**; o analista deve revisar o JSON antes de usar em produção.

> **Backend/infra:** migrations `20260707120000_create_model_generation_jobs` (tabela + RLS + Realtime + RPCs), `..._140000` (Traslado/Livro), `..._160000` (progresso ao vivo + heartbeat) e `..._180000` (cancelamento + `remove_available_model`). Setup do worker, Codex CLI, systemd, watchdog e segurança em [vm-worker/README.md](../../vm-worker/README.md).

### Regras de Negócio e Estados

> **Fluxo simplificado de 2 etapas do "Modelos TN".** O tipo de sistema **"Modelos TN"** possui um fluxo enxuto, definido em [src/components/ProjectManagement/Tabs/StepsTab.tsx](../../src/components/ProjectManagement/Tabs/StepsTab.tsx) (`isModelosTN = project.systemType === "Modelos TN"`). Quando verdadeiro, as etapas iniciais (Infraestrutura, Aderência, Ambiente, Conversão e Pós-Implantação) ficam **ocultas** (`{!isModelosTN && ...}`) e o projeto exibe apenas **duas etapas**:
> 1. **"1. Modelos Editor"** — exatamente o `ModelosEditorWorkspace` desta tela (mesma etapa `modelosEditor`, aqui em tela cheia dedicada). Em projetos OrionTN completos, esta é a etapa **5** ("5. Modelos Editor").
> 2. **"2. Implantação & Treinamento"** — a etapa `implementation` (fases `phase1`/`phase2`, com dados de implantação/treinamento), cujas datas de `phase1` são sincronizadas automaticamente com as datas do estágio principal. Em projetos OrionTN completos, é a etapa **6**.
>
> Ou seja, "Modelos TN" reaproveita as mesmas estruturas de estágio (`modelosEditor` + `implementation`) do projeto padrão, apenas renderizando um subconjunto rotulado como 1 e 2. Esta tela (`/orion-tn-models/:projectId?`) é o ponto de trabalho da **etapa 1**; a etapa 2 é gerida pelo módulo de Implantação/Projetos.

- **Tipo de arquivo:** coluna "Disponíveis" aceita apenas `.json`; "Enviados" aceita qualquer arquivo (modelos do cliente).
- **Progresso** = `sentFiles` com `isDone` / total de `sentFiles`; 100% pinta a barra de verde.
- **Estrutura do estágio** (`ModelosEditorStageV2`): `status`, `responsible`, `startDate`, `endDate`, `observations`, `sentFiles`, `availableFiles`, `lastUpdatedAt`, `lastUpdatedBy`.
- **Permissões:** upload/exclusão/marcação dependem de `canUploadFiles`/`canDeleteFiles`/`canEditProjects`.
- Loading só bloqueia a tela quando `isLoading && projects.length === 0`.

### Pontos de Manutenção
- O critério de "projeto OrionTN" aqui é **mais amplo** (inclui `products`) que nas telas 3 e 4 — divergência a observar ao filtrar.
- Persistência do estágio é feita por merge em `stages.modelosEditor` via `updateStage`; qualquer mudança na forma de `stages` exige ajuste.
- Downloads dependem de URLs assinadas do Supabase Storage (`getDownloadUrl`) e do carregamento dinâmico de `jszip`.
- A mesma `ModelosEditorWorkspace` é reutilizada dentro de `StepsTab` (etapa do projeto), então mudanças no componente afetam ambos os contextos.
