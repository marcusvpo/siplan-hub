# AGENTS.md — Siplan Hub

Este arquivo é a fonte oficial e permanente de instruções para o Codex e demais agentes que trabalham neste repositório. Ele é obrigatório em todas as tarefas no projeto.

- Quando o usuário definir uma nova orientação que deva valer para trabalhos futuros, registre-a neste arquivo.
- Em caso de conflito entre este arquivo e documentação auxiliar, siga este arquivo e avise o usuário sobre a divergência.

## Idioma

Todas as interações, explicações, resumos, mensagens de commit e comentários de PR devem ser em Português do Brasil (PT-BR). Preserve em inglês os identificadores do código, nomes de arquivos, caminhos, comandos e termos técnicos que perderiam precisão se traduzidos.

## Contexto e arquitetura

O Siplan Hub é um sistema de gestão de projetos de implantação para cartórios. O frontend usa React 18, TypeScript strict, Vite, Tailwind e shadcn/ui. Os dados ficam no Supabase (Postgres, Auth, RLS e Storage).

- `src/types/ProjectV2.ts` é o tipo central do domínio. Sua propriedade `stages` representa os estágios de implantação e afeta Dashboard, Reports, ProjectManagement, Calendar, Kanban e previsibilidade.
- `src/components/ProjectManagement/Tabs/StepsTab.tsx` orquestra a exibição e edição dos estágios.
- `src/utils/project-transformers.ts` é a fronteira entre o domínio `ProjectV2` e as linhas do Supabase.
- `vm-worker/` é um runtime Node separado. O frontend se comunica com ele somente pelas filas do Supabase.
- O motor de IA do worker é o **Codex CLI**, com **Ollama** como contingência local para tarefas de texto. O projeto não depende de Claude, Claude Code, Anthropic SDK ou `ANTHROPIC_API_KEY`.

## Stack e convenções

- Use o alias `@/*` para `src/*` e `cn()` de `src/lib/utils.ts` para combinar classes.
- Acesso ao Supabase deve ficar em hooks `use*.ts`; evite consultas soltas diretamente em componentes de página.
- Mantenha os formulários de estágio isolados em `src/components/ProjectManagement/Forms/StageForms/`.
- Ao trabalhar no worker, preserve a separação entre filas, processamento Codex/Ollama e frontend.
- Não introduza integração, configuração, hook, skill ou fallback para Claude/Anthropic. Novas automações de IA devem seguir o runtime Codex vigente, salvo pedido explícito do usuário.
- **Padrão Oficial de Documentos e PDFs:** O `@react-pdf/renderer` é a **única ferramenta oficial e obrigatória** para criação e exportação de documentos e relatórios em PDF no projeto Siplan HUB.
  - É **estritamente proibido** criar scripts avulsos, arquivos HTML estáticos temporários (ex: via headless Chrome/Edge com CLI) ou manipulações de DOM/captura de tela (`html2canvas`) / `window.print()` do navegador para gerar relatórios.
  - Qualquer novo relatório solicitado (manual via interface ou automatizado via *scheduled tasks* / workers) deve consumir os componentes e serviços da arquitetura oficial localizada em `@/modules/pdf` (`PdfHeader`, `PdfFooter`, `PdfTable`, `PdfSummarySection`, `PdfStatusBadge`, `PdfSignatureBlock`, `pdfService`, `BaseReportTemplate`).
  - Tokens visuais e estilos devem respeitar `@/modules/pdf/styles/tokens` (bordô primário `#881337`, neutros slate `#0f172a`, tipografia Helvetica) para manter a identidade visual corporativa do sistema.

## Checklist obrigatório para nova tela, rota ou módulo

Antes de considerar uma nova tela, rota ou módulo concluído, verifique todos os itens abaixo. Não trate uma implementação parcial como pronta.

1. **Rota:** registre a rota no `src/App.tsx` e aplique a proteção de autenticação adequada.
2. **Catálogo de permissões:** adicione o recurso em `src/constants/permissions.ts` (`PERMISSION_RESOURCES`), declarando somente ações realmente aplicadas pelo sistema.
3. **Permissão no banco e no Admin:** crie uma migration em `supabase/migrations/` para inserir ou atualizar `app_permissions`. Conceda a nova permissão ao perfil `admin` e preserve para o perfil `user` os acessos que ele já possuía. A tela `/admin/roles` lê as permissões do banco; sem migration, o checkbox não aparece.
4. **Menu lateral:** adicione o item em `src/constants/menuItems.ts`, com o `permissionKey` correto, e ajuste `src/components/Layout/AppSidebar.tsx`, incluindo o gate de acesso e a resolução da primeira rota do grupo.
5. **Tela inicial:** confirme que a nova opção aparece corretamente no dashboard inicial (`Home.tsx`). Como a Home consome `menuItems.ts`, mantenha essa constante como fonte central e não crie uma lista paralela.
6. **Guarda de rota:** proteja a rota no `src/App.tsx` com `RequirePermission`, usando o recurso e a ação apropriados. Esconder o menu não substitui a proteção da URL.
7. **Permissões de ações:** use `usePermissions().hasPermission(...)` na tela para ações de criação, edição, exclusão, execução ou gerenciamento. Além do estado visual, bloqueie a ação no handler.
8. **RLS:** para tabelas novas ou sensíveis, habilite e configure policies RLS com `has_permission(...)`. Nunca use `TO public` para dados autenticados ou sensíveis.
9. **Tipos do Supabase:** ao criar ou alterar tabelas/colunas, atualize também `src/integrations/supabase/types.ts`; o build não regenera esse arquivo automaticamente.
10. **Documentação e testes:** atualize a documentação relevante e rode as validações proporcionais à mudança, incluindo os testes de permissões quando houver alteração de RBAC.
11. **Informativo de Ajuda da Tela (ⓘ):** cadastre ou atualize a entrada referente à nova rota em `src/constants/pageHelpRegistry.ts`, fornecendo o módulo, título, prévia do que a tela faz (`description`), recursos principais e o tutorial passo a passo (`steps`). Nenhuma nova tela ou rota deve ser considerada concluída sem o seu informativo de ajuda cadastrado.
12. **Notificação de Novidades / Changelog:** ao concluir a implementação de qualquer nova tela, módulo, melhoria relevante ou correção, insira na migration do trabalho (em `supabase/migrations/`) o registro da notificação em `public.notifications` com `category = 'changelog'`. Defina obrigatoriamente `type` (`'release_feature'`, `'release_fix'`, `'release_improvement'`, `'release_screen'`), `permission_resource` (para restringir aos usuários autorizados), `title`, `message` (resumo claro em PT-BR do que foi construído) e `action_url` (rota da novidade).
13. **Atualização do Conhecimento Operacional:** se a alteração envolver novas telas, novas ações operacionais, alterações em formulários de etapas, novos responsáveis ou fluxos de trabalho, atualize obrigatoriamente o documento mestre em `docs/CONHECIMENTO_PROCESSOS_E_OPERACAO_HUB.md`.

## Conhecimento Operacional Obrigatório e Auto-Alimentável

O arquivo `docs/CONHECIMENTO_PROCESSOS_E_OPERACAO_HUB.md` é a **fonte única da verdade prática e operacional do Siplan HUB**.

- **Consulta Prévia Obrigatória:** Antes de propor alterações, criar automações, definir regras de transição ou supor premissas sobre etapas, responsáveis, telas ou fluxos de trabalho, toda IA **deve consultar obrigatoriamente** esse documento. Não faça suposições às cegas sobre quem faz o quê ou como funcionam os processos reais.
- **Responsabilidades e Regras Reais:** O documento documenta a Matriz RACI real dos analistas (Alex Silva, Bruno Fernandes, Ademar Souza, Luciane Lima, Hugo Januário, Maria Santos, Lunna Santana, Julio Araujo, Rodrigo Brites, Ricardo Vieira, etc.), as janelas temporais inflexíveis (Sexta-feira limite vs. Segunda-feira de início da Implantação), o ciclo padrão de 2 semanas úteis (10 dias úteis, iniciando no próximo dia útil após o término da Fase 1) de Pós-Implantação em grupos de WhatsApp e a transição para o suporte 0800 (Ellevo).
- **Auto-Alimentação Contínua:** Sempre que uma tarefa modificar fluxos operacionais, criar ou reorganizar telas, alterar responsáveis ou regras de negócio, a IA atuante deve **obrigatoriamente atualizar** `docs/CONHECIMENTO_PROCESSOS_E_OPERACAO_HUB.md`, mantendo o repositório perpetuamente sincronizado e inteligente para as próximas sessões.

## 🗣️ Vocabulário Obrigatório

Use sempre o vocabulário real do processo em telas, documentação, mensagens e instruções de IA:

| Não usar | Usar |
| --- | --- |
| Go-Live / Go Live / GoLive | **Implantação** (a data é o "início da Implantação" / "Implantação Fase 1") |
| Pós Go-Live / Pós-Go-Live | **Pós-Implantação** |
| OS, OS Ellevo, Nº OS, Ticket (como nome de chamado) | **Nº Chamado** ou **Chamado 0800** (sem citar "Ellevo" em rótulos de tela) |
| Nextcloud | não usar (não existe no processo) |

- **Prazo da homologação de conversão:** último dia útil antes do início da Implantação Fase 1.
- **Não invente termos** que o processo real não usa. Identificadores de código existentes (ex.: `ellevo_os_number`, `issue_kind = 'post_golive'`) não mudam.


Referência detalhada: `docs/PERMISSOES_RBAC.md`. A sincronização com a tela inicial também está documentada em `docs/MANUAL_DESENVOLVEDOR.md`.

## Estrutura obrigatória para módulos principais

Sempre que for criado um novo módulo principal, como Dashboard, Implantação, Comercial, Conversão ou SD, crie também uma **tela geral do módulo**.

- A tela geral deve funcionar como a central do módulo e reunir cards, atalhos ou uma navegação clara para **todas as telas pertencentes àquele módulo**.
- O item principal do módulo na Home e no menu deve levar para essa tela geral, e não diretamente para uma funcionalidade isolada.
- Toda nova tela adicionada posteriormente ao módulo também deve ser incluída nessa tela geral.
- Os atalhos devem respeitar as mesmas permissões do `menuItems.ts`, ocultando funcionalidades às quais o usuário não tem acesso.
- Evite manter listas independentes e divergentes. Sempre que possível, derive os atalhos da fonte central de menus ou compartilhe a mesma configuração.
- A tela geral deve nascer responsiva para desktop e mobile, sem rolagem horizontal e com cards adequados para toque.
- Um módulo principal não deve ser considerado concluído enquanto sua tela geral, rota, entrada na Home, menu, permissões e telas internas não estiverem integrados.

## Responsividade e compatibilidade com PWA

Toda tela nova e toda alteração funcional em uma tela, rotina ou componente existente devem incluir, no mesmo trabalho, a revisão de responsividade e compatibilidade com o PWA. Não deixe essa validação para uma etapa futura.

- Valide o fluxo afetado em desktop e em larguras reais de celular, incluindo telas estreitas a partir de 320 px.
- A interface não pode exigir zoom manual, redução de escala ou rolagem horizontal para uso normal.
- Textos, títulos, números, gráficos, tabelas, filtros, cards, abas e botões não podem ficar cortados, sobrepostos ou fora da viewport.
- Tabelas e listas largas devem ganhar uma apresentação mobile apropriada, como cards, linhas empilhadas, conteúdo resumido ou outra composição responsiva. Não use a rolagem lateral como solução padrão.
- Modais, drawers, popovers, selects e menus devem respeitar a largura e a altura da viewport, permitir rolagem vertical interna quando necessária e manter cabeçalho, fechamento e ações acessíveis.
- Ações importantes devem funcionar por toque, sem depender de hover, e possuir área de toque adequada.
- No modo PWA instalado (`display: standalone`), considere `safe-area-inset-*`, barras do sistema e elementos fixos. Cabeçalhos, rodapés, botões flutuantes e notificações não podem encobrir o conteúdo.
- Recursos exclusivos do navegador ou do desktop devem possuir comportamento alternativo no mobile/PWA quando necessário.
- Ao alterar um componente compartilhado, confira também as principais telas consumidoras para evitar regressões responsivas.
- Antes de concluir, faça uma verificação visual do estado inicial, carregamento, vazio, erro, conteúdo longo e modal aberto no mobile.
- Uma implementação que funciona apenas no desktop não está concluída.

## Autonomia para solicitações automáticas

- Ao detectar um arquivo elegível em D:/AI/siplan-hub/novas_solicitacoes, a rotina deve iniciar e prosseguir automaticamente com todo o trabalho local autorizado, sem perguntar ao usuário se pode começar ou continuar e sem solicitar confirmação genérica.
- Pergunte somente diante de decisão material ausente, bloqueio real ou operação restrita que exija autorização específica. A detecção do arquivo não autoriza commit, push, merge, deploy, alteração de produção ou outra operação externa privilegiada.

## Regras de segurança e permissões

- Operações necessárias no Supabase vinculado a este projeto estão previamente autorizadas e devem prosseguir sem solicitar confirmação adicional, inclusive migrations pelo fluxo controlado documentado. Antes de escrever, confirme o `project ref` e mantenha a operação estritamente dentro do escopo da tarefa.
- Permissões novas devem nascer permissivas para quem já possuía acesso equivalente e ser restringidas deliberadamente pelo administrador. Nunca bloqueie silenciosamente usuários existentes durante um deploy.
- Só declare ações como `create`, `edit`, `delete`, `execute` ou `manage` quando houver enforcement real no código e, quando aplicável, no banco.
- Edge functions privilegiadas devem validar acesso por `has_permission`, não apenas por `role = 'admin'`.
- Não execute `supabase db push` neste projeto enquanto o histórico remoto de migrations não estiver reparado. Use o fluxo de migrations definido na documentação do projeto.

## Validação antes de concluir

- `npm run build` não substitui o typecheck.
- Para mudanças não triviais, rode `npm run lint`, `npm test` e `npx tsc --noEmit`, registrando com clareza qualquer falha preexistente ou limitação do ambiente.
- Ao alterar um tipo `*StageV2`, revise em conjunto o `mapXStage()` correspondente em `project-transformers.ts`, o `*StageForm`, os tipos do Supabase quando houver coluna nova e os testes dos transformers.
- Não leia `src/types/ProjectV2.ts` nem `src/utils/project-transformers.ts` por inteiro quando uma busca por símbolo ou intervalo específico for suficiente.

Comandos principais:

```bash
npm run dev
npm run build
npm run lint
npm test
npx tsc --noEmit
```

## Git

- Não faça commit, push ou merge sem pedido explícito do usuário.
- Commits e pushes devem usar a identidade `BrunoHF04`.
- Não adicione trailers de coautoria de agentes ou de IA.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- Treat `src`, `vm-worker` and `supabase` as the application graph scope. Agent and skill directories are tooling, not application code.
