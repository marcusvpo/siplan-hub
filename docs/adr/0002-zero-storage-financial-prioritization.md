# ADR-0002: Priorização Comercial Zero-Storage Financeiro, Faróis Humanos e Ingestão Sem Entra ID

- **Status:** accepted
- **Date:** 2026-12-04
- **Deciders:** Marcus Ortiz, Comercial & Engenharia Siplan HUB

## Context

A equipe Comercial mantém uma planilha no SharePoint/OneDrive (aba `Orion`, ignorando as abas `IA` e `Outros Sistemas`) com todos os contratos fechados pendentes de implantação ou faturamento, contendo `Valor` (mensalidade recorrente), `Horas de implantação` (valor total da implantação), `Data de venda`, `Cód. PN`, `Nº pedido`, `Sistema Orion` e observações de entrega parcial (`"Entregue só o Protesto"`).

A priorização da fila de implantações precisa refletir essa régua de faturamento com uma linguagem visual humana baseada em **Faróis / Semáforos** (`Acordo Comercial` > `Prioridade Máxima` > `Prioridade Alta` > `Prioridade Padrão` por Data de Venda > `Aguardar / Pausado`), correlacionada em tempo real com `/projects`, `/calendar` e `/agenda-analistas` para disparar **Provocações Operacionais** (gargalos técnicos e conflitos de agenda/férias/feriados). Contudo, há duas restrições duras:
1. **Confidencialidade extrema dos valores contratuais:** mensalidades e valores de implantação em `R$` não podem ser armazenados no banco de dados do Supabase, nem em logs de automação, nem trafegados para o frontend do HUB.
2. **Restrições de Microsoft Entra ID (Azure AD):** tentativas anteriores de App Registration / Admin Consent no Entra ID geraram bloqueios operacionais, e o `vm-worker` roda em VM Linux (sem app desktop nativo do OneDrive).

## Decision

1. **Zero-Storage Financeiro (Fronteira Estrita de Privacidade):**
   - Valores monetários (`Valor` e `Horas de implantação`) são lidos exclusivamente em memória volátil durante a execução da sincronização e **imediatamente descartados** após o cálculo do farol.
   - O banco Supabase (`public.commercial_backlog_entries`) e o frontend do HUB persistem e exibem **apenas** o resultado qualitativo e operacional: `priority_level` (`acordo_comercial` | `maxima` | `alta` | `padrao` | `aguardar`), `internal_rank_order` (apenas para ordenação interna no banco, **nunca** exibido como número solto na UI), `priority_reasons[]` (motivos textuais claros em PT-BR sem cifras), `sale_date`, `cod_pn`, `sales_order_number_sheet`, `sheet_status`, `partial_delivery_note`, `divergences` e `criticality_flags`.
   - A coluna legada `public.projects.contract_value` permanece permanentemente `NULL`.
   - O workflow n8n de ingestão opera com `saveDataSuccessExecution: "none"` e sanitização explícita de erros para evitar retenção de valores monetários em históricos de execução.

2. **Sistema Visual de Faróis Humanos (Sem Siglas Técnicas):**
   - A UI em `/projects`, `ProjectModal` e `/commercial/priorizacao` exibe bolinha luminosa de farol + rótulo em português:
     - Violeta (`#7C3AED`): **Acordo Comercial**
     - Laranja Vivo (`#EA580C`): **Prioridade Máxima**
     - Âmbar Dourado (`#D97706`): **Prioridade Alta**
     - Azul Royal (`#2563EB`): **Prioridade Padrão**
     - Cinza Slate (`#64748B`): **Aguardar / Pausado**
   - Nenhum código técnico (`P0`/`P1`/`P2`/`Override`) nem pontuação numérica inexplicada é exibida ao usuário final.

3. **Acoplamento com Radar de Agenda (`/calendar` + `/agenda-analistas`) e Motor de Provocações:**
   - O motor de correlação cruza datas de Fase 1 e Fase 2 contra `public.projects`, `public.implantador_vacations`, `public.analyst_agenda_entries` e calendário de feriados, sinalizando conflitos diretamente no card de `/projects` e nas abas `Informações Gerais` e `Etapas` do `ProjectModal`.
   - Projetos de `Acordo Comercial`, `Prioridade Máxima` ou `Prioridade Alta` com bloqueios técnicos (motor concorrente, infra bloqueada, conversão não iniciada) ou divergências de cadastro recebem **Provocações Operacionais** visíveis para cobrança proativa.

4. **Ingestão em 2 Camadas Sem Entra ID:**
   - **Camada 1 (Automática):** ponte leve autenticada em conta corporativa já membro do grupo SharePoint `Visitantes Intranet` (somente leitura) — via Power Automate M365 ou tarefa agendada Windows/OneDrive — enviando o `.xlsx` por `POST` autenticado (`Siplan HUB - Webhook Secret`) para o webhook do n8n.
   - **Camada 2 (Contingência Imediata):** upload assistido de `.xlsx` direto no painel `/commercial/priorizacao` do HUB, roteado por Edge Function autenticada (`has_permission`) para o mesmo webhook do n8n.

5. **Normalização por Esforço do Sistema e Explosão Multi-Sistema:**
   - Linhas com múltiplos sistemas (ex.: `"Orion TN e Orion PRO"`) são desdobradas em um registro por sistema (`Orion TN`, `Orion PRO`) para correspondência 1:1 com `/projects`.
   - O cálculo interno pondera `60%` recorrência mensal + `40%` densidade de implantação normalizada pelo esforço base do sistema (`Orion PRO` = 1 sem. / 40h, `Orion REG` = 1,5 sem. / 40–80h, `Orion TN` = 2 sem. / 80h mínimo), evitando que combos `TN + PRO` de baixa mensalidade furem a fila apenas pelo volume padrão de 120h.
   - A correlação usa chave composta ordenada: `sales_order_number + system_type` → `chamados_processo_venda.codigo_cliente (Cód. PN) + system_type` → normalização de nome, registrando divergências de pedido, PN ou sistema sem bloquear o vínculo.

## Considered Options

- **Armazenar valores em R$ em tabela cofre com RLS (similar a `project_credentials`):** rejeitada por decisão de governança — elimina-se qualquer risco de exposição via backups, logs, consultas administrativas ou bugs de frontend ao nunca persistir valores monetários no Supabase.
- **Manter siglas `P0`/`P1`/`P2` e score numérico na UI:** rejeitada após validação com a operação por ser excessivamente técnica e pouco intuitiva no dia a dia.
- **App Registration no Microsoft Entra ID (Graph API direto no n8n ou `rclone` na VM Linux):** rejeitada pelo histórico de bloqueios de permissão no Entra ID da organização.

## Consequences

- **Positivas:** garantia absoluta de privacidade financeira no HUB; leitura visual imediata via faróis humanos; detecção proativa de conflitos de agenda/férias e gargalos técnicos; autonomia de integração sem depender de Admin Consent no Entra ID.
- **Trade-offs / Cuidados:** alterações nos limiares financeiros da régua em `/commercial/priorizacao` exigem re-ingestão do `.xlsx` (via ponte automática ou botão `"Sincronizar .xlsx"`) para recalcular os faróis em memória; já alterações de **Acordo Comercial** recalculam instantaneamente no banco sem depender da planilha.
