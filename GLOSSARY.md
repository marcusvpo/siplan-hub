# Siplan HUB — Domínio de Priorização e Backlog Comercial

Vocabulário oficial que alinha Comercial, Gestão de Agendas, Implantação e Conversão na correlação entre contratos fechados e a fila operacional de implantações Orion.

## Language

**Backlog Comercial**:
Lista controlada pelo Comercial (aba `Orion` da planilha oficial) com contratos Orion fechados pendentes de implantação ou faturamento.
_Avoid_: Planilha de vendas, fila avulsa

**Código PN**:
Identificador único do cartório no ERP (ex.: `C000154`), utilizado como referência estável para correlacionar o **Backlog Comercial** aos chamados do Ellevo e aos projetos do HUB.
_Avoid_: Código do cliente genérico, ID interno

**Farol de Priorização**:
Classificação visual humana em semáforo com cinco níveis (**Acordo Comercial**, **Prioridade Máxima**, **Prioridade Alta**, **Prioridade Padrão** e **Aguardar / Pausado**), normalizada pelo esforço padrão de cada sistema (`Orion TN` mínimo 80h, `Orion PRO` 40h, `Orion REG` 40h–80h), sem exposição de cifras financeiras nem siglas técnicas.
_Avoid_: P0, P1, P2, P3, Override, score numérico exposto

**Acordo Comercial**:
Farol violeta (`#7C3AED`) atribuído a projetos cuja prioridade foi acordada e negociada diretamente pelo Comercial com o cliente (relacionamento ou compromisso de agenda), posicionando-os no topo da fila independente do porte financeiro.
_Avoid_: Override, P0, fura-fila

**Prioridade Máxima**:
Farol laranja vivo (`#EA580C`) atribuído aos contratos no topo de impacto no faturamento mensal e de implantação.
_Avoid_: P1, cliente VIP, projeto caro

**Prioridade Alta**:
Farol âmbar dourado (`#D97706`) atribuído a contratos com impacto financeiro relevante na recorrência mensal e/ou implantação, acima da fila cronológica padrão.
_Avoid_: P1 médio, prioridade intermediária

**Prioridade Padrão**:
Farol azul royal (`#2563EB`) atribuído ao fluxo normal da fila, ordenado cronologicamente pela **Data de Venda** do contrato.
_Avoid_: P2, fila normal, ordem de abertura de chamado

**Aguardar / Pausado**:
Farol cinza neutro (`#64748B`) atribuído a projetos pausados no HUB ou marcados explicitamente no **Backlog Comercial** para não priorizar no ciclo atual.
_Avoid_: P3, descartado

**Prontidão Técnica**:
Dimensão operacional independente do **Farol de Priorização** que indica se as pré-etapas (Infraestrutura, Aderência, Conversão/Motor e Ambiente) permitem agendar a virada na segunda-feira.
_Avoid_: Status geral, prioridade técnica

**Provocação Operacional**:
Aviso ou cobrança proativa exibida em `/projects` e no `ProjectModal` quando um projeto prioritário apresenta bloqueio técnico (ex.: motor concorrente Viscon/Argon/MAM Cart, infraestrutura bloqueada), divergência de cadastro ou pendência de abertura no HUB.
_Avoid_: Erro genérico, log silencioso

**Conflito de Agenda / Férias**:
Alerta gerado pelo cruzamento automático das datas de Fase 1 e Fase 2 contra as agendas oficiais de `/calendar` e `/agenda-analistas` (`projects`, `implantador_vacations`, `analyst_agenda_entries` e calendário de feriados).
_Avoid_: Aviso manual de choque de data

**Entrega Parcial**:
Contrato multi-sistema (ex.: `Orion TN e Orion PRO`) em que um sistema já foi implantado ou confirmado enquanto o outro permanece no **Backlog Comercial** (anotado como `"Entregue só o Protesto"`).
_Avoid_: Projeto incompleto, implantação quebrada

**Aguardando Faturamento**:
Estado de um contrato já implantado na Fase 1 (destacado em amarelo no **Backlog Comercial**) que aguarda faturamento financeiro antes de ser removido da planilha.
_Avoid_: Concluído pendente, faturado

**Pré-Projeto Comercial**:
Contrato presente no **Backlog Comercial** que já possui ou aguarda chamado 0800, mas ainda não tem projeto ativo cadastrado em `/projects` no HUB.
_Avoid_: Projeto fantasma, venda sem cadastro

**Zero-Storage Financeiro**:
Política de privacidade segundo a qual valores monetários do **Backlog Comercial** são lidos estritamente em memória volátil para calcular o **Farol de Priorização** e nunca são persistidos em banco de dados, logs ou exibidos na interface do HUB.
_Avoid_: Ocultação visual, máscara de valor
