import {
  BellRing,
  LayoutGrid,
  BarChart3,
  LayoutDashboard,
  Headset,
  History,
  ClipboardList,
  Layers,
  FolderKanban,
  Rocket,
  Calendar,
  Users,
  Briefcase,
  AlertCircle,
  Contact,
  Database,
  FileText,
  FileSpreadsheet,
  FileEdit,
  Cog,
  Bot,
  Link2,
  Clock3,
  HelpCircle,
  CheckCircle2,
  Lightbulb,
  Sparkles,
  Shield,
  BookOpen,
  ListChecks,
  Building2,
  Cpu,
  Server,
  Star,
  LucideIcon,
  Home,
  Sliders,
  Terminal,
  Activity,
  LifeBuoy,
  MapPin,
  Settings2,
  FolderClosed,
  FileCheck,
  Eye,
  UserX,
  GitCompare,
  Key,
  Filter,
  Plus,
  Search,
  MessageSquare,
  CheckSquare,
  Send,
  Lock,
  Megaphone,
  Image,
  Save,
  ListTodo,
  Columns3,
  PackageCheck,
  ServerCog,
  UserCheck,
} from "lucide-react";

export interface PageHelpStep {
  stepNumber: number;
  title: string;
  description: string;
  icon?: LucideIcon;
}

export interface PageHelpTip {
  title: string;
  description: string;
  variant?: "tip" | "warning" | "info";
}

export interface PageHelpQuickLink {
  label: string;
  path: string;
}

export interface PageHelpInfo {
  route: string;
  title: string;
  subtitle?: string;
  moduleName: string;
  icon: LucideIcon;
  description: string; // O que a tela faz / Visão Geral
  keyFeatures: string[]; // Principais funcionalidades
  steps: PageHelpStep[]; // Tutorial passo a passo
  tips?: PageHelpTip[]; // Dicas e boas práticas
  quickLinks?: PageHelpQuickLink[]; // Links de atalho
}

export const pageHelpData: PageHelpInfo[] = [
  // ---------------------------------------------------------------------------
  // HOME / GENERAL
  // ---------------------------------------------------------------------------
  {
    route: "/",
    title: "Central de Navegação Siplan HUB",
    subtitle: "Página Inicial",
    moduleName: "Siplan HUB",
    icon: Home,
    description:
      "Página inicial e central de navegação do Siplan HUB. Reúne atalhos dinâmicos para todos os módulos e funcionalidades do sistema liberados para o seu perfil de acesso.",
    keyFeatures: [
      "Busca rápida por nome de tela, funcionalidade ou módulo",
      "Cards interativos com descrição e status dos módulos ativos",
      "Navegação com restrição por permissão de usuário (RBAC)",
      "Acesso direto para instalação de PWA e central de avisos",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Pesquise uma funcionalidade",
        description:
          "Utilize a barra de pesquisa 'Encontrar tela...' no topo da página para localizar rapidamente qualquer ferramenta.",
        icon: Sparkles,
      },
      {
        stepNumber: 2,
        title: "Selecione o Módulo",
        description:
          "Clique sobre o card do módulo (ex: Implantação, CS/CX, Comercial, SD) para abrir sua central dedicada.",
        icon: LayoutGrid,
      },
      {
        stepNumber: 3,
        title: "Verifique Notificações",
        description:
          "Acompanhe alertas do sistema e avisos importantes pelo menu superior.",
        icon: CheckCircle2,
      },
    ],
    tips: [
      {
        title: "Recolher Menu Lateral",
        description:
          "Você pode expandir ou recolher o menu lateral a qualquer momento pelo botão de alternância.",
        variant: "tip",
      },
      {
        title: "Acesso a Módulos Restritos",
        description:
          "Se um módulo não estiver visível, solicite permissão ao Administrador em /admin/roles.",
        variant: "info",
      },
    ],
  },

  {
    route: "/meu-dia",
    title: "Central de Trabalho / Meu Dia",
    subtitle: "Sua rotina em um só lugar",
    moduleName: "Siplan HUB",
    icon: ListTodo,
    description:
      "Central pessoal e compacta que reúne prioridades, projetos, gráficos, agenda integrada, um quadro Kanban pessoal, atalhos e o resumo diário do Copiloto.",
    keyFeatures: [
      "Projetos personalizados por líder e responsáveis das etapas",
      "Indicadores clicáveis e gráficos que filtram os projetos e a agenda",
      "Agenda pessoal com criação, conclusão, edição e exclusão de tarefas",
      "Compromissos de CS/CX e etapas agendadas de Implantação identificados pela origem",
      "Meu Quadro pessoal para organizar notas e atividades em colunas personalizáveis",
      "Recorrência, lembretes locais, adiamento, filtros e expansão da agenda",
      "Blocos com modelos, prévia, arrastar e soltar, visibilidade e largura personalizáveis",
      "Atualização automática e falhas isoladas por bloco",
      "Densidade da tela e até oito atalhos personalizáveis por usuário",
      "Alternância entre trabalho pessoal e portfólio para administradores",
      "Permissões e RLS aplicadas aos dados e às opções disponíveis",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Confira o resumo do dia",
        description:
          "Clique nos indicadores do topo para filtrar projetos, prioridades, pendências ou a agenda de hoje.",
        icon: LayoutDashboard,
      },
      {
        stepNumber: 2,
        title: "Analise os gráficos",
        description:
          "Use as legendas de situação e próxima etapa para refinar a lista de projetos.",
        icon: LayoutDashboard,
      },
      {
        stepNumber: 3,
        title: "Gerencie sua agenda",
        description:
          "Adicione tarefas, defina prazo, prioridade, repetição e lembrete e filtre por situação ou origem. Compromissos de CS/CX e Implantação abrem a tela responsável pelo dado.",
        icon: Calendar,
      },
      {
        stepNumber: 4,
        title: "Organize seu quadro",
        description:
          "Use o bloco Meu Quadro para abrir seu Kanban, criar cartões e acompanhar na agenda aqueles que possuem prazo.",
        icon: Columns3,
      },
      {
        stepNumber: 5,
        title: "Personalize o Meu Dia",
        description:
          "Comece por um modelo ou ajuste a densidade, visibilidade, ordem, largura e atalhos; confira a prévia antes de salvar.",
        icon: Settings2,
      },
    ],
    tips: [
      {
        title: "Lembretes no PWA",
        description:
          "As notificações usam o service worker quando disponível, mas o HUB ou PWA precisa permanecer aberto para verificar os horários. Também dependem da permissão do navegador.",
        variant: "info",
      },
      {
        title: "Conteúdo personalizado",
        description:
          "Sua organização é salva no banco e acompanha o usuário em outros dispositivos.",
        variant: "info",
      },
      {
        title: "Responsabilidades do projeto",
        description:
          "Um projeto aparece em Meu trabalho quando você é líder ou responsável por alguma etapa ativa.",
        variant: "tip",
      },
    ],
    quickLinks: [
      { label: "Projetos", path: "/projects" },
      { label: "Calendário", path: "/calendar" },
      { label: "Meu Quadro", path: "/meu-dia/quadro" },
      { label: "Copiloto", path: "/copilot" },
    ],
  },

  {
    route: "/meu-dia/quadro",
    title: "Meu Quadro",
    subtitle: "Kanban pessoal de notas e atividades",
    moduleName: "Meu Dia",
    icon: Columns3,
    description:
      "Espaço privado e personalizável para organizar notas, ideias e atividades em quadros Kanban. A entrada inteligente reúne compromissos da agenda e permite transformá-los em cartões sem duplicação.",
    keyFeatures: [
      "Múltiplos quadros privados por usuário",
      "Colunas com nomes, cores, ordem e estado de conclusão personalizáveis",
      "Cartões com notas, prioridade, etiquetas, prazo, checklist e link para o HUB",
      "Entrada automática de tarefas pessoais e compromissos de CS/CX e Implantação",
      "Sincronização de título, prazo e prioridade dos cartões vinculados à agenda",
      "Colunas sempre em uma faixa horizontal sobre uma grade visual no desktop, com navegação ao clicar, segurar e arrastar em toda a área livre do quadro",
      "Busca por texto e filtros combináveis de prioridade, prazo, origem e etiqueta",
      "Controle de zoom entre 50% e 130%, ajuste automático à tela e minimapa clicável",
      "Visualização compacta ou confortável, colunas recolhíveis e cabeçalhos fixos",
      "Preferências de zoom, posição, densidade, minimapa e colunas salvas por usuário e quadro",
      "Criação rápida de cartões dentro das colunas e opção de desfazer uma movimentação",
      "Movimentação por arrastar e soltar no desktop, celular e PWA",
      "Navegação por uma coluna de cada vez no celular, com alvos de movimentação por toque",
      "Integração automática dos prazos com a agenda do Meu Dia",
      "Quadro principal configurável para o widget da Central de Trabalho",
      "Permissões de visualização, criação, edição e exclusão protegidas por RLS",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Crie ou selecione um quadro",
        description:
          "Use Novo quadro para começar ou selecione outro quadro pessoal no topo da tela.",
        icon: Plus,
      },
      {
        stepNumber: 2,
        title: "Personalize as colunas",
        description:
          "Abra Configurar para alterar nome, cor e ordem, marcar as colunas que concluem cartões ou definir o quadro principal.",
        icon: Settings2,
      },
      {
        stepNumber: 3,
        title: "Aproveite sua agenda",
        description:
          "A entrada da agenda mostra itens pessoais, de CS/CX e de Implantação. Arraste um item para uma coluna ou use Adicionar para convertê-lo em cartão.",
        icon: CheckSquare,
      },
      {
        stepNumber: 4,
        title: "Atualize o andamento",
        description:
          "Segure o ícone de arrastar para reordenar cartões ou movê-los entre colunas. Se mudar de ideia, use Desfazer na confirmação. No celular, solte o cartão sobre o botão da coluna de destino.",
        icon: Columns3,
      },
      {
        stepNumber: 5,
        title: "Localize e crie rapidamente",
        description:
          "Use a busca e os filtros para localizar cartões. O botão Adicionar cartão no fim da coluna cria uma atividade sem abrir o formulário completo.",
        icon: Search,
      },
      {
        stepNumber: 6,
        title: "Ajuste a visualização",
        description:
          "Alterne a densidade, recolha colunas e use zoom, ajuste à tela ou minimapa. Essas escolhas e a posição horizontal são restauradas neste quadro.",
        icon: Sliders,
      },
    ],
    tips: [
      {
        title: "Dados privados",
        description:
          "Cada usuário visualiza apenas os próprios quadros, colunas e cartões.",
        variant: "info",
      },
      {
        title: "Conclusão explícita",
        description:
          "Em Configurar, marque uma coluna como Conclusão. Cartões movidos para ela são encerrados mesmo que o nome da coluna seja personalizado.",
        variant: "tip",
      },
      {
        title: "Sem compromissos duplicados",
        description:
          "Um item convertido deixa a entrada, mantém título, prazo e prioridade sincronizados e não cria uma segunda ocorrência. Notas, checklist e conclusão do cartão continuam independentes da origem.",
        variant: "info",
      },
    ],
    quickLinks: [
      { label: "Meu Dia", path: "/meu-dia" },
      { label: "Calendário", path: "/calendar" },
    ],
  },

  // ---------------------------------------------------------------------------
  // DASHBOARD
  // ---------------------------------------------------------------------------
  {
    route: "/dashboard",
    title: "Central do Dashboard",
    subtitle: "Indicadores e Visão Geral",
    moduleName: "Dashboard",
    icon: LayoutGrid,
    description:
      "Central de inteligência operacional do sistema. Agrupa métricas de saúde dos projetos de implantação, quadro Kanban visual, panoramas de pós-implantação e consultas de chamados 0800.",
    keyFeatures: [
      "Indicadores consolidados de progresso em tempo real",
      "Acompanhamento do ciclo de vida dos cartórios em implantação",
      "Monitoramento de chamados de pós-implantação por produto e reincidência",
      "Navegação direta para relatórios especializados",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Explore os Atalhos do Módulo",
        description:
          "Utilize os cards principais para acessar Indicadores, Quadro Kanban e Panorama Pós-Implantação.",
        icon: LayoutGrid,
      },
      {
        stepNumber: 2,
        title: "Analise a Performance",
        description:
          "Acesse 'Dashboard Indicadores' para conferir gráficos por produto, estado e volume.",
        icon: BarChart3,
      },
      {
        stepNumber: 3,
        title: "Monitore o Funil Kanban",
        description:
          "Acesse o Quadro Kanban para acompanhar a evolução das fases dos cartórios.",
        icon: LayoutDashboard,
      },
    ],
    tips: [
      {
        title: "Dados em Tempo Real",
        description:
          "Todas as métricas são atualizadas automaticamente em sincronia com o PostgreSQL/Supabase.",
        variant: "tip",
      },
    ],
    quickLinks: [
      { label: "Indicadores", path: "/dashboard/indicadores" },
      { label: "Quadro Kanban", path: "/dashboard/kanban" },
      { label: "Panorama Pós-Implantação", path: "/dashboard/pos-implantacao" },
    ],
  },
  {
    route: "/dashboard/indicadores",
    title: "Métricas & Indicadores de Projetos",
    subtitle: "Indicadores Globais de Implantação",
    moduleName: "Dashboard",
    icon: BarChart3,
    description:
      "Painel de inteligência gerencial que exibe a distribuição de cartórios por Health Score, sistemas contratados, taxa de cumprimento de prazos e volumes de entregas.",
    keyFeatures: [
      "Distribuição de Health Score (Excelente, Atenção, Crítico)",
      "Métricas comparativas por produto (Siplan, Control-M, OrionTN)",
      "Filtros dinâmicos por período, estado e analista responsável",
      "Gráficos interativos com detalhamento ao passar o cursor",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Filtre os Dados",
        description:
          "Selecione o período ou gestor nos filtros no topo para refinar as estatísticas.",
        icon: Sliders,
      },
      {
        stepNumber: 2,
        title: "Interaja com os Gráficos",
        description:
          "Passe o cursor ou toque nos elementos do gráfico para visualizar contagens exatas.",
        icon: BarChart3,
      },
    ],
  },
  {
    route: "/dashboard/kanban",
    title: "Quadro Kanban de Projetos",
    subtitle: "Fluxo de Trabalho Visual de Implantação",
    moduleName: "Dashboard",
    icon: LayoutDashboard,
    description:
      "Visão visual em colunas das etapas de implantação dos cartórios. Permite acompanhar o avanço desde a Reunião Inicial até a Validação Pós-Implantação.",
    keyFeatures: [
      "Cards com nome da serventia, sistema, analista e progresso",
      "Destaque de alertas de atraso e Health Score em cada card",
      "Filtro rápido de pesquisa por texto e seletores por status",
      "Acesso direto à edição do projeto clicando sobre o card",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Visualize as Colunas",
        description:
          "Identifique em qual estágio o cartório se encontra nas colunas do funil.",
        icon: LayoutDashboard,
      },
      {
        stepNumber: 2,
        title: "Abra o Projeto",
        description:
          "Clique sobre o card de qualquer cartório para abrir o modal de detalhes e formulários.",
        icon: FileText,
      },
    ],
  },
  {
    route: "/dashboard/pos-implantacao",
    title: "Panorama Pós-Implantação",
    subtitle: "Monitoramento de Chamados 0800 Ativos",
    moduleName: "Dashboard",
    icon: Headset,
    description:
      "Painel focado no acompanhamento de chamados 0800 abertos durante a fase crítica de pós-implantação. Permite identificar gargalos de treinamento, dúvidas recorrentes e temas críticos.",
    keyFeatures: [
      "Filtros por produto, reincidência de tema e cartório",
      "Ranking dos temas com maior volume de chamados",
      "Indicadores de cartórios sob acompanhamento intensivo",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Filtre por Produto",
        description:
          "Selecione o produto no filtro superior para analisar apenas os chamados daquela família.",
        icon: Sliders,
      },
      {
        stepNumber: 2,
        title: "Analise Reincidências",
        description:
          "Verifique os temas mais chamados no 0800 para direcionar reforço de treinamento no cartório.",
        icon: AlertCircle,
      },
    ],
  },
  {
    route: "/dashboard/pos-panorama-geral",
    title: "Panorama Geral de Pós",
    subtitle: "Histórico Consolidado de Atendimentos",
    moduleName: "Dashboard",
    icon: History,
    description:
      "Visão histórica completa abrangendo chamados de pós-implantação ativos e encerrados. Permite realizar auditorias, analisar tempo médio de resolução e evolução do suporte.",
    keyFeatures: [
      "Visão consolidada do histórico de pós-implantação",
      "Métricas de tempo de resposta e taxa de encerramento",
      "Pesquisa por serventia cartorária ou período",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Consulte o Histórico",
        description:
          "Utilize o filtro por período para acompanhar a curva de encerramento de chamados pós-virada.",
        icon: History,
      },
    ],
  },
  {
    route: "/deployments/tickets",
    title: "Consultar Chamados 0800",
    subtitle: "Busca de Atendimentos de Suporte",
    moduleName: "Dashboard",
    icon: ClipboardList,
    description:
      "Ferramenta de pesquisa detalhada para localizar tickets de atendimento 0800 por protocolo, cliente, sistema, período, grupo responsável ou analista.",
    keyFeatures: [
      "Busca por múltiplas palavras-chave em cliente, protocolo, título ou descrição",
      "Filtros combináveis por status, período, cliente, grupo, analista e módulos do sistema",
      "Exportação de planilha completa (.xlsx ou .csv) contendo todos os dados do chamado, descrição de abertura e 100% dos trâmites",
      "Relatórios em PDF e Analítico com SLA e parecer técnico de IA",
      "Acesso direto ao histórico do chamado no Ellevo pelo número",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Defina os Filtros Desejados",
        description:
          "Selecione o período, clientes, status (ex: chamados parados), grupos, analistas e palavras-chave para delimitar a visualização atual.",
        icon: Filter,
      },
      {
        stepNumber: 2,
        title: "Exportar Planilha Completa",
        description:
          "Clique em 'Exportar Planilha' e escolha entre Planilha Excel (.xlsx) recomendada ou CSV. O arquivo traz abas separadas para os dados completos dos chamados (com descrições integrais), histórico de todos os trâmites e o resumo dos filtros.",
        icon: FileSpreadsheet,
      },
      {
        stepNumber: 3,
        title: "Consulte o Detalhe e Trâmites",
        description:
          "Clique em 'Visualizar Chamado' na listagem para conferir em tela os detalhes, campos cadastrais, tempos, SLA, descrição e histórico de trâmites.",
        icon: Search,
      },
      {
        stepNumber: 4,
        title: "Acesse o Chamado na Origem",
        description:
          "Clique no link do protocolo ou ícone do Ellevo para abrir diretamente a ocorrência correspondente na base do 0800.",
        icon: Link2,
      },
    ],
  },
  {
    route: "/deployments/tickets-legacy",
    title: "Chamados Legados (Ellevo)",
    subtitle: "Consulta Histórica de Atendimentos Anteriores",
    moduleName: "Dashboard",
    icon: History,
    description:
      "Consulta ao acervo histórico de chamados da plataforma Ellevo abrangendo Control-M, Global e Siplan, com filtros por grupo e analista responsável.",
    keyFeatures: [
      "Pesquisa por múltiplas palavras-chave no acervo legado do Ellevo",
      "Filtro por família de sistema legado",
      "Filtros pesquisáveis por grupo e analista responsável",
      "Acesso direto ao histórico do chamado no Ellevo pelo número",
      "Visualização das descrições e soluções aplicadas na época",
      "Relatório analítico em Excel com chamados, trâmites, SLA e gráficos do acervo filtrado",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Adicione Palavras-chave",
        description:
          "Digite um termo e pressione Enter para adicioná-lo. Os resultados podem corresponder a qualquer palavra-chave; remova cada uma pelo x.",
        icon: Search,
      },
      {
        stepNumber: 2,
        title: "Filtre a Responsabilidade",
        description:
          "Selecione os grupos ou analistas do Ellevo para encontrar os chamados atribuídos às equipes desejadas.",
        icon: Filter,
      },
      {
        stepNumber: 3,
        title: "Abra o Histórico no Ellevo",
        description:
          "Clique no número do chamado para consultar o atendimento correspondente diretamente no Ellevo.",
        icon: Link2,
      },
      {
        stepNumber: 4,
        title: "Exporte o Acervo Filtrado",
        description:
          "Use 'Relatório analítico' para baixar a planilha completa do recorte, incluindo os trâmites e as análises de SLA.",
        icon: FileSpreadsheet,
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // IMPLANTAÇÃO
  // ---------------------------------------------------------------------------
  {
    route: "/implantacao",
    title: "Central de Implantação",
    subtitle: "Gestão de Projetos e Cronogramas",
    moduleName: "Implantação",
    icon: Layers,
    description:
      "Central de orquestração de projetos de implantação de software para cartórios. Agrupa a gestão da carteira de projetos ativos, emissão de relatórios e controle de lançamentos.",
    keyFeatures: [
      "Gestão centralizada de projetos de implantação V2",
      "Relatórios de progresso, prazos e entregáveis",
      "Planejamento de próximas instalações e histórico de Implantações",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Acesse a Gestão de Projetos",
        description:
          "Clique em 'Gerenciar Projetos' para abrir a listagem completa e operar os formulários dos estágios.",
        icon: FolderKanban,
      },
      {
        stepNumber: 2,
        title: "Consulte Próximos Lançamentos",
        description:
          "Acompanhe em 'Próximas Implantações' a agenda de início das Implantações nos cartórios.",
        icon: Rocket,
      },
    ],
    quickLinks: [
      { label: "Gerenciar Projetos", path: "/projects" },
      { label: "Calendário de Projetos", path: "/calendar" },
      { label: "Produtos Secundários", path: "/deployments/secondary-products" },
      { label: "Relatórios", path: "/reports" },
      { label: "Próximas Implantações", path: "/deployments" },
    ],
  },
  {
    route: "/deployments/secondary-products",
    title: "Esteira de Produtos Secundários",
    subtitle: "Controle de Chamados Complementares do 0800",
    moduleName: "Implantação",
    icon: PackageCheck,
    description:
      "Central consolidada de chamados 'Implantação e Treinamento' de produtos complementares (Livro Caixa Web, SGA, Cartório On Hand, Orion Editor, Orion GED e demais) vinculados às implantações ativas. Garante visibilidade para implantadores, SD, CS/CX e faturamento, redirecionando sempre para o Modal do projeto principal.",
    keyFeatures: [
      "Indicadores rápidos por situação: Em Campo, Fila Remota SD, Falta Tramitar no 0800, Com CS/Pós e Bloqueados",
      "Espelho automático do status, analista/equipe e histórico de trâmites do 0800 (Ellevo)",
      "Sincronização espelhada entre sistemas principais do mesmo cartório (ex.: Orion TN e Orion PRO)",
      "Redirecionamento direto ao Modal do projeto na aba 'Produtos Secundários' ao selecionar qualquer item",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Filtre os Chamados por Situação ou Produto",
        description:
          "Toque nos cards superiores (ex.: 'Falta Tramitar 0800' ou 'Fila Remota SD') ou filtre pelo produto oficial e sistema principal.",
        icon: Filter,
      },
      {
        stepNumber: 2,
        title: "Confira o Espelho do 0800",
        description:
          "Verifique se algum produto já concluído em campo ou pelo SD continua sem encaminhamento para CS/Maria Santos no Ellevo.",
        icon: AlertCircle,
      },
      {
        stepNumber: 3,
        title: "Gerencie Diretamente no Modal do Projeto",
        description:
          "Clique sobre a linha ou no botão 'Abrir Projeto' para abrir o Modal na aba 'Produtos Secundários', atualizar o status ou copiar o trâmite sugerido para o 0800.",
        icon: FileEdit,
      },
    ],
    tips: [
      {
        title: "Vendas Avulsas Filtradas",
        description:
          "Apenas chamados vinculados a projetos principais ativos aparecem nesta esteira; vendas avulsas de clientes antigos ficam fora do HUB.",
        variant: "info",
      },
    ],
    quickLinks: [
      { label: "Gerenciar Projetos", path: "/projects" },
      { label: "Calendário de Projetos", path: "/calendar" },
    ],
  },
  {
    route: "/deployments/environment-config",
    title: "Configuração de Ambiente",
    subtitle: "Kanban Operacional de Preparação de Ambientes",
    moduleName: "Implantação",
    icon: ServerCog,
    description:
      "Painel Kanban operacional para acompanhamento, assunção e execução da configuração de ambientes de implantação (Etapa 4). Inclui cálculo automático da data limite (último dia útil da semana anterior ao início do treinamento), alertas visuais dinâmicos de proximidade do prazo, seção retrátil para ambientes 100% finalizados e gestão de pendências complementares.",
    keyFeatures: [
      "Kanban em 3 colunas: Não Iniciados, Em Andamento e Concluídos com arrastar e soltar suave",
      "Cálculo dinâmico da Data Final Limite baseada na Fase 1 (Treinamento & Acompanhamento)",
      "Alertas visuais de urgência com cores (Verde, Laranja, Vermelho pulsante) e ordenação por prioridade",
      "Filtros rápidos de responsável (Fila Geral, Bruno Fernandes, Alex Silva, Sem Responsável) e por Sistema",
      "Seção retrátil 'Finalizados' com gestão de interruptor de Pendências para produtos pendentes",
      "Sincronização bidirecional em tempo real com a etapa 4 (Preparação de Ambiente) e Orion Admin em /projects",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Filtre a Fila por Responsável ou Sistema",
        description:
          "Use os botões de atalho rápido 'Fila Geral', 'Bruno Fernandes' e 'Alex Silva' ou filtre por sistema e cliente para focar nas suas prioridades.",
        icon: Filter,
      },
      {
        stepNumber: 2,
        title: "Assuma a Configuração do Projeto",
        description:
          "Nos cards 'Não Iniciados' com alerta de ausência de responsável, clique sobre o card e use o botão 'Assumir Configuração' para atribuir o chamado ao seu nome.",
        icon: UserCheck,
      },
      {
        stepNumber: 3,
        title: "Preencha Dados de Conexão e Orion Admin",
        description:
          "No modal do card, preencha acessos remotos (AnyDesk, SO), credenciais do PostgreSQL, verifique produtos secundários vinculados e configure chaves no Orion Admin.",
        icon: Database,
      },
      {
        stepNumber: 4,
        title: "Conclua ou Marque com Pendências",
        description:
          "Arraste o card para 'Concluídos' quando o ambiente estiver pronto. Se o sistema principal foi instalado mas restar pendência de SGA/LCW, ative o interruptor de 'Pendências' para manter o card visível.",
        icon: CheckCircle2,
      },
    ],
    tips: [
      {
        title: "Sincronização com a Etapa 4",
        description:
          "Mover um card para 'Concluídos' automaticamente preenche o campo 'Finalizado Em' da etapa 4 com a data atual e atualiza seu status para 'Finalizado'. Mover de volta para 'Em Andamento' reabre a etapa.",
        variant: "info",
      },
    ],
    quickLinks: [
      { label: "Gerenciar Projetos", path: "/projects" },
      { label: "Produtos Secundários", path: "/deployments/secondary-products" },
      { label: "Calendário de Projetos", path: "/calendar" },
    ],
  },
  {
    route: "/projects",
    title: "Gerenciamento de Projetos V2",
    subtitle: "Carteira e Acompanhamento de Implantações",
    moduleName: "Implantação",
    icon: FolderKanban,
    description:
      "Tela operacional central da Implantação. Permite filtrar todos os cartórios cadastrados, monitorar Health Score, criar novos projetos e atualizar os formulários dos estágios V2.",
    keyFeatures: [
      "Filtros avançados por etapa, status da etapa, Health Score, sistema, analista e Farol de Prioridade Comercial",
      "Ordenação por Prioridade Comercial (rank interno + Data de Venda), exibindo nos cards os 5 Faróis humanos e Provocações Operacionais / Conflitos para usuários autorizados",
      "Pesquisa avançada em observações e textos livres (botão 'Pesquisar notas' ao lado de 'Ordenar') com preview destacado da seção exata e abertura direta na etapa",
      "Barra de pesquisa rápida com busca por serventia e CNS",
      "Modal de detalhes com tag interativa do Farol no cabeçalho que abre o popup dedicado 'Prioridade Comercial & Provocações' (motivos qualitativos, divergências, Acordo Comercial com RBAC e atalho para /commercial/priorizacao), preservando a timeline e Observações Gerais visíveis no topo da aba Informações Gerais",
      "Criação e sincronização automática de cartório, usuário padronizado e conteúdos no Siplan Skills com 1 clique",
      "Sincronização automática em tempo real das etapas (Infra, Aderência, Conversão, Homologação, Ambiente, Modelos Editor e Implantação) com as Observações Gerais preservando anotações manuais",
      "Recurso de Autosave automático com salvamento contínuo em segundo plano",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Localize a Serventia",
        description:
          "Digite o nome do cartório ou CNS na barra de busca. Nos filtros avançados, selecione uma etapa para escolher também o status específico dela.",
        icon: Search,
      },
      {
        stepNumber: 2,
        title: "Abra os Formulários do Projeto",
        description:
          "Clique na linha do projeto para abrir a janela de detalhes e navegar pelas abas dos estágios.",
        icon: FileEdit,
      },
      {
        stepNumber: 3,
        title: "Gere e Copie o Acesso do Siplan Skills",
        description:
          "Em projetos Orion TN, Orion PRO ou Orion REG, clique em 'Criar Acesso Skills' no cabeçalho ou no card da aba Informações Gerais para cadastrar automaticamente o cartório, o usuário padronizado e liberar as vídeo-aulas, copiando as credenciais em 1 clique.",
        icon: Sparkles,
      },
      {
        stepNumber: 4,
        title: "Preencha as Etapas",
        description:
          "Atualize as datas, checklists e observações. As alterações são salvas automaticamente pelo Autosave.",
        icon: CheckCircle2,
      },
    ],
    tips: [
      {
        title: "Salvamento Automático (Autosave)",
        description:
          "As edições nos formulários de estágios são gravadas automaticamente no banco de dados.",
        variant: "tip",
      },
      {
        title: "Novo Cartório",
        description:
          "Utilize o botão '+ Novo Projeto' no canto superior direito para cadastrar uma nova implantação.",
        variant: "info",
      },
      {
        title: "Priorização Comercial (Zero-Storage Financeiro)",
        description:
          "Para usuários com permissão commercial_prioritization:view, os cards e o modal exibem apenas os 5 Faróis humanos (Acordo Comercial, Prioridade Máxima, Prioridade Alta, Prioridade Padrão e Aguardar / Pausado) e provocações operacionais, sem exibir cifras monetárias.",
        variant: "info",
      },
    ],
  },
  {
    route: "/reports",
    title: "Relatórios de Implantação",
    subtitle: "Análise de Desempenho e Entregas",
    moduleName: "Implantação",
    icon: BarChart3,
    description:
      "Central de relatórios operacionais e gerenciais da área de implantação. Oferece visões sobre tempo médio por estágio, desvios de cronograma e entregabilidade da equipe.",
    keyFeatures: [
      "Relatórios de desvios e cumprimento de prazos",
      "Filtros por intervalo de datas, produto e analista",
      "Relatório Andamento Infra: auditoria de Etapa 1 e cronograma da Fase 1",
      "Exportação em PDF e download de HTML preenchido com anotações salvas",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Defina os Parâmetros",
        description:
          "Ajuste os filtros de período e responsável no cabeçalho do relatório.",
        icon: Sliders,
      },
      {
        stepNumber: 2,
        title: "Exporte as Informações",
        description:
          "Utilize o botão de exportar para emitir cópias executivas em PDF ou CSV.",
        icon: FileText,
      },
    ],
  },
  {
    route: "/deployments",
    title: "Próximas Implantações",
    subtitle: "Cronograma de Viradas Agendadas",
    moduleName: "Implantação",
    icon: Rocket,
    description:
      "Calendário de previsões para os próximas Implantações de sistemas nos cartórios. Auxilia no planejamento de infraestrutura, suporte prévio e alocação de analistas.",
    keyFeatures: [
      "Visão cronológica das Implantações previstas para os próximos 30/60/90 dias",
      "Detalhamento dos requisitos pendentes de cada cartório antes do lançamento",
      "Previsão de capacidade operacional da equipe",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Analise a Fila de Lançamento",
        description:
          "Examine a lista de cartórios agendados para a virada nos próximos dias.",
        icon: Rocket,
      },
      {
        stepNumber: 2,
        title: "Valide Pré-Requisitos",
        description:
          "Certifique-se de que a aderência e a conversão do cartório estão concluídas.",
        icon: CheckCircle2,
      },
    ],
  },
  {
    route: "/deployments/latest",
    title: "Últimas Implantações",
    subtitle: "Histórico de Instalações Concluídas",
    moduleName: "Implantação",
    icon: History,
    description:
      "Registro histórico de cartórios que concluíram recentemente o processo de implantação e entraram na fase de pós-implantação / 0800.",
    keyFeatures: [
      "Lista de serventias com Implantação realizada com sucesso",
      "Data de encerramento e responsável pela implantação",
      "Atalho direto para o acompanhamento pós-virada do cliente",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Consulte o Histórico",
        description:
          "Filtre por mês ou ano para verificar cartórios implantados recentemente.",
        icon: History,
      },
    ],
  },
  {
    route: "/compare",
    title: "Comparador de Projetos",
    subtitle: "Análise Lado a Lado de Implantações",
    moduleName: "Implantação",
    icon: GitCompare,
    description:
      "Ferramenta de comparação simultânea entre múltiplos projetos de implantação. Permite avaliar o avanço de estágios, Health Score e prazos de cartórios em paralelo.",
    keyFeatures: [
      "Seleção de 2 ou mais projetos para comparação em grade",
      "Mapeamento visual de gargalos em etapas específicas",
      "Destaque de desvios em relação ao cronograma modelo",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Selecione os Projetos",
        description:
          "Escolha os cartórios que deseja comparar no seletor de projetos.",
        icon: Plus,
      },
      {
        stepNumber: 2,
        title: "Compare o Progresso",
        description:
          "Análise a matriz comparativa para identificar quais estágios apresentam atraso.",
        icon: GitCompare,
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // CALENDÁRIO
  // ---------------------------------------------------------------------------
  {
    route: "/calendario",
    title: "Central do Calendário",
    subtitle: "Visão Cronológica Integrada",
    moduleName: "Calendário",
    icon: Calendar,
    description:
      "Central de agendamentos e visualização temporal. Concentra datas de treinamentos, alinhamentos técnicos, viagens de implantadores e disponibilidade da equipe.",
    keyFeatures: [
      "Calendário visual de eventos de projetos",
      "Agenda de alocação dos analistas de campo e remotos",
      "Filtros por analista, cartório e tipo de agendamento",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Escolha a Visualização",
        description:
          "Navegue entre o 'Calendário de Projetos' e a 'Agenda dos Analistas'.",
        icon: Calendar,
      },
      {
        stepNumber: 2,
        title: "Verifique Compromissos",
        description:
          "Clique sobre qualquer compromisso no calendário para visualizar detalhes do agendamento.",
        icon: Users,
      },
    ],
    quickLinks: [
      { label: "Agenda dos Analistas", path: "/agenda-analistas" },
    ],
  },
  {
    route: "/calendar",
    title: "Timeline Executiva de Implantações",
    subtitle: "Cronograma Gantt da Fase 1, Capacidade e Férias por Implantador",
    moduleName: "Implantação",
    icon: Calendar,
    description:
      "Visão executiva em estilo Gantt de todas as implantações e treinamentos nos cartórios. Todos os agendamentos, datas, status e responsáveis são sincronizados automaticamente a partir da etapa 'Fase 1 — Treinamento & Acompanhamento' dos projetos, agrupados por Implantador e Sistema (Orion REG, Orion PRO, Orion TN e implantações compartilhadas) e integrados aos períodos de Férias cadastrados no HUB.",
    keyFeatures: [
      "Sincronização automática com a etapa 'Fase 1 — Treinamento & Acompanhamento' dos projetos",
      "Visualização executiva em estilo Gantt por Implantador e Sistema (Orion REG, Orion PRO, Orion TN e implantações compartilhadas)",
      "Exibição integrada dos períodos de Férias dos implantadores cadastrados no HUB",
      "Alternância entre Trimestres do Ano (1º ao 4º Trimestre), Ano Completo (12 Meses com scroll horizontal), Mês e Mapa de Simultaneidade Semanal",
      "Seção dedicada ao Pipeline Fase 1 (Sem Data Definida) para alocação rápida de projetos pendentes",
      "KPIs clicáveis para filtro rápido, busca por cartório/chamado, Hover Card com 100% das observações da Fase 1 e edição direta ao clicar na barra",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Escolha o Horizonte Temporal",
        description:
          "Alterne entre a visão por Trimestres (1º ao 4º Trimestre), Ano Completo (12 Meses com rolagem horizontal), Mês específico ou Mapa de Simultaneidade Semanal.",
        icon: Calendar,
      },
      {
        stepNumber: 2,
        title: "Aplique Filtros Rápidos e KPIs",
        description:
          "Clique nos cards de KPI no topo, selecione sistemas (Orion REG, PRO, TN) ou pesquise pelo nome do cartório/número do chamado para refinar a timeline.",
        icon: Filter,
      },
      {
        stepNumber: 3,
        title: "Inspecione Detalhes e Férias",
        description:
          "Passe o mouse sobre qualquer barra de implantação para abrir o Hover Card com 100% das observações da Fase 1 e verifique os blocos de férias da equipe.",
        icon: Eye,
      },
      {
        stepNumber: 4,
        title: "Edite Diretamente na Timeline ou Pipeline",
        description:
          "Clique sobre a barra do projeto (ou em um card do Pipeline Sem Data Definida) para abrir o modal da Fase 1 e atualizar datas, responsável, status e confirmação pelo cliente.",
        icon: FileEdit,
      },
    ],
    tips: [
      {
        title: "Sincronização Automática com a Fase 1",
        description:
          "Qualquer alteração de data, implantador, status ou confirmação feita pelo modal da timeline reflete imediatamente na aba 'Fase 1 — Treinamento & Acompanhamento' do projeto.",
        variant: "info",
      },
      {
        title: "Controle de Simultaneidade e Férias",
        description:
          "Utilize o Mapa de Simultaneidade Semanal e os indicadores de férias na linha do implantador para evitar sobrecarga ou conflitos de agenda.",
        variant: "tip",
      },
      {
        title: "Pipeline Fase 1 (Sem Data Definida)",
        description:
          "Projetos que já possuem responsável ou estão na Fase 1 mas ainda não têm datas de treinamento aparecem no Pipeline inferior; basta clicar neles para definir o cronograma.",
        variant: "warning",
      },
    ],
  },
  {
    route: "/agenda-analistas",
    title: "Agenda Siplan dos Analistas",
    subtitle: "Central Unificada de Agendamentos, Implantações e Suporte",
    moduleName: "Calendário",
    icon: Calendar,
    description:
      "Agenda Siplan unificada para todos os colaboradores do Siplan HUB. Substitui integralmente a antiga agenda externa do SAP e integra em tempo real: implantações previstas e confirmadas (Fase 1 Treinamento & Acompanhamento desdobradas dia a dia), agendamentos da Etapa 2 (Análise de Aderência) e Etapa 3 (Homologação de Conversão), chamados de suporte Orion e Legados puxados via Ellevo/0800 por número de chamado, períodos de férias e escala de ausências com barreira de alerta e trava em feriados forenses/nacionais de 2026 a 2028.",
    keyFeatures: [
      "Integração 100% nativa com as etapas de Implantação Fase 1, Aderência (Etapa 2) e Homologação (Etapa 3)",
      "Busca rápida e enriquecimento automático de chamados Orion e Legado via base do 0800 Ellevo",
      "Visões completas de Mês, Semana e Dia com réguas de horários e divisão proporcional de turnos",
      "Filtro comparativo multi-analista para até 3 colaboradores simultâneos com colunas lado a lado no Dia",
      "Gestão de agendamentos em lote (sequência de dias consecutivos) com aviso de finais de semana e feriados",
      "Alerta preventivo e trava de segurança ao tentar agendar em período de férias de implantadores",
      "Faixa executiva de 4 KPIs com ocupação líquida considerando dias úteis e feriados forenses",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Navegação e Seleção de Período",
        description:
          "Alterne entre as visões de Mês, Semana e Dia na barra de ferramentas. Use os botões 'Hoje', 'Anterior' e 'Próximo' ou abra o seletor de data para navegar diretamente a qualquer período.",
        icon: Calendar,
      },
      {
        stepNumber: 2,
        title: "Filtragem Multi-Analista e Categorias",
        description:
          "Filtre até 3 analistas simultaneamente para comparar agendas lado a lado na visão Diária. Refine por tipos de atividade (Implantações, Aderência, Homologação, Chamados Orion, Legado, Configuração, SD).",
        icon: Users,
      },
      {
        stepNumber: 3,
        title: "Novo Agendamento Individual ou em Lote",
        description:
          "Gestores autorizados podem clicar em '+ Novo Cadastro' ou em qualquer horário vago. Digite o número do chamado 0800 para preenchimento instantâneo ou ative o modo 'Em Lote' para alocar múltiplos dias consecutivos.",
        icon: CheckCircle2,
      },
      {
        stepNumber: 4,
        title: "Detalhamento e Trâmites do Chamado",
        description:
          "Clique sobre qualquer card de agendamento para abrir o modal executivo com dados do cliente, atalho direto para o projeto, trâmites recentes do Ellevo e opções de edição ou exclusão segura.",
        icon: Clock3,
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // COMERCIAL
  // ---------------------------------------------------------------------------
  {
    route: "/commercial",
    title: "Central Comercial (CRM)",
    subtitle: "Gestão de Clientes e Propostas",
    moduleName: "Comercial",
    icon: Briefcase,
    description:
      "Central de relacionamento com clientes, acompanhamento de contratos, gestão de impeditivos comerciais e controle de checklists de pré-venda.",
    keyFeatures: [
      "Painel 360º de Clientes Cartórios",
      "Gestão de Bloqueios Comerciais e Financeiros",
      "Histórico de Contatos e Interações",
      "Acompanhamento dos Checklists Comerciais",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Consulte o Painel de Clientes",
        description:
          "Acesse a lista de serventias para visualizar o perfil cadastral e contratos.",
        icon: Building2,
      },
      {
        stepNumber: 2,
        title: "Verifique Bloqueios",
        description:
          "Monitore impeditivos financeiros ou documentais que possam impactar o início da implantação.",
        icon: AlertCircle,
      },
    ],
    quickLinks: [
      { label: "Painel de Clientes", path: "/commercial/customers" },
      { label: "Bloqueios", path: "/commercial/blockers" },
      { label: "Contatos", path: "/commercial/contacts" },
      { label: "Checklists", path: "/commercial/checklists" },
      { label: "Priorização Comercial", path: "/commercial/priorizacao" },
    ],
  },
  {
    route: "/commercial/priorizacao",
    title: "Priorização Comercial",
    subtitle: "Fila Priorizada em 5 Faróis (Zero-Storage Financeiro)",
    moduleName: "Comercial",
    icon: ListChecks,
    description:
      "Consolida o backlog da aba Orion da planilha comercial em 5 Faróis humanos (Acordo Comercial, Prioridade Máxima, Alta, Padrão e Aguardar), correlacionando pedidos, Cód. PN e projetos ativos do HUB sem armazenar valores monetários em R$.",
    keyFeatures: [
      "Sincronização da planilha comercial (.xlsx, aba Orion) em memória volátil sem gravar cifras em R$",
      "Classificação visual em 5 Faróis humanos com justificativas claras e filtro rápido",
      "Marcação de Acordo Comercial com justificativa auditável para casos negociados",
      "Auditoria automática de pré-projetos sem cadastro no HUB, divergências e itens aguardando faturamento",
      "Configuração da régua de pesos e limiares por gestores autorizados",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Sincronize a Planilha (.xlsx)",
        description:
          "Clique em 'Sincronizar Planilha (.xlsx)' ou aguarde a sincronização automática via ponte n8n para atualizar os faróis.",
        icon: FileSpreadsheet,
      },
      {
        stepNumber: 2,
        title: "Analise a Fila e Provocações",
        description:
          "Filtre por Farol ou Sistema e acompanhe alertas de conflitos de agenda, férias, feriados ou bloqueios de conversão/infra.",
        icon: AlertCircle,
      },
      {
        stepNumber: 3,
        title: "Registre Acordos ou Ajuste a Régua",
        description:
          "Use 'Acordo Comercial' para elevar casos negociados diretamente com o cliente ou 'Configurar Régua' para ajustar pesos e cortes.",
        icon: Settings2,
      },
    ],
    quickLinks: [
      { label: "Central Comercial", path: "/commercial" },
      { label: "Bloqueios", path: "/commercial/blockers" },
      { label: "Projetos", path: "/projects" },
    ],
  },
  {
    route: "/commercial/customers",
    title: "Painel de Clientes Cartórios",
    subtitle: "Visão 360º de Carteira de Clientes",
    moduleName: "Comercial",
    icon: Building2,
    description:
      "Lista detalhada de todos os cartórios clientes da empresa, contendo dados cadastrais, sistemas contratados, titulares e histórico comercial.",
    keyFeatures: [
      "Busca rápida por Razão Social, Titular, Município ou CNS",
      "Filtro de clientes por estado, tipo de cartório e status contratual",
      "Atalho direto para a Visão 360º e Linha do Tempo do Cliente",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Pesquise a Serventia",
        description: "Digite a razão social ou código CNS no campo de busca.",
        icon: Search,
      },
      {
        stepNumber: 2,
        title: "Abra o Perfil do Cliente",
        description:
          "Clique sobre o nome do cartório para acessar a ficha completa e seu histórico.",
        icon: Building2,
      },
    ],
  },
  {
    route: "/commercial/client",
    title: "Visão 360º do Cliente Cartório",
    subtitle: "Perfil Detalhado da Serventia",
    moduleName: "Comercial",
    icon: Building2,
    description:
      "Ficha completa do cartório selecionado. Reúne dados cadastrais, contatos do tabelião e escreventes, contratos vigentes, módulos ativos e vínculo com projetos de implantação.",
    keyFeatures: [
      "Resumo cadastral completo com CNPJ, CNS e endereço",
      "Listagem de contatos e cargos dentro da serventia",
      "Status dos projetos de implantação e chamados vinculados",
      "Linha do tempo de interações comerciais",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Navegue pelas Abas",
        description:
          "Alterne entre Visão Geral, Contatos, Contratos e Linha do Tempo.",
        icon: LayoutGrid,
      },
      {
        stepNumber: 2,
        title: "Atualize Informações",
        description:
          "Utilize o botão de edição para manter contatos e telefones atualizados.",
        icon: FileEdit,
      },
    ],
  },
  {
    route: "/commercial/blockers",
    title: "Bloqueios Comerciais",
    subtitle: "Gestão de Impeditivos e Pendências",
    moduleName: "Comercial",
    icon: AlertCircle,
    description:
      "Acompanhamento de pendências financeiras, pendências contratuais ou falta de insumos que bloqueiam a continuidade da implantação do cartório.",
    keyFeatures: [
      "Lista de bloqueios classificados por prioridade e impacto",
      "Registro de tratativas e histórico de negociações",
      "Notificação de liberação quando o bloqueio for resolvido",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Identifique Impeditivos",
        description:
          "Filtre os bloqueios com prioridade 'Alta' para resolver itens críticos.",
        icon: AlertCircle,
      },
      {
        stepNumber: 2,
        title: "Atualize a Tratativa",
        description:
          "Registre os acordos comerciais realizados e encerre o bloqueio quando regularizado.",
        icon: CheckCircle2,
      },
    ],
  },
  {
    route: "/commercial/contacts",
    title: "Histórico de Contatos",
    subtitle: "Registro de Interações Comerciais",
    moduleName: "Comercial",
    icon: Contact,
    description:
      "Registro centralizado de todas as interações comerciais realizadas com os cartórios (reuniões, chamadas telefônicas, propostas enviadas e e-mails).",
    keyFeatures: [
      "Histórico cronológico de conversas por serventia",
      "Formulário de cadastro de nova interação comercial",
      "Categorização por motivo do contato e resultado da conversa",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Registre Nova Interação",
        description:
          "Clique em '+ Novo Contato' para registrar o resumo da reunião ou chamada.",
        icon: Plus,
      },
      {
        stepNumber: 2,
        title: "Consulte Históricos Antigos",
        description:
          "Pesquise o nome do cartório para ler todas as notas deixadas pela equipe comercial.",
        icon: History,
      },
    ],
  },
  {
    route: "/commercial/checklists",
    title: "Checklist do Cliente",
    subtitle: "Acompanhamento de Pré-Requisitos",
    moduleName: "Comercial",
    icon: ListChecks,
    description:
      "Monitoramento dos pré-requisitos enviados e preenchidos pelo cliente (infraestrutura de servidores, links de internet, liberação de portas e dados cadastrais) antes do início da implantação.",
    keyFeatures: [
      "Status de preenchimento do formulário inicial pelo cartório",
      "Porcentagem de conclusão dos requisitos mínimos",
      "Visualização das respostas enviadas pelo tabelião/escrevente",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Verifique o Progresso",
        description:
          "Confira o percentual de preenchimento do checklist do cartório.",
        icon: ListChecks,
      },
      {
        stepNumber: 2,
        title: "Valide as Respostas",
        description:
          "Acesse as respostas para garantir que a infraestrutura atende aos requisitos mínimos.",
        icon: CheckCircle2,
      },
    ],
  },
  {
    route: "/commercial/checklists/questions",
    title: "Editor de Perguntas do Checklist",
    subtitle: "Configuração dos Questionários Comerciais",
    moduleName: "Comercial",
    icon: Settings2,
    description:
      "Ambiente de administração dos formulários de pré-requisitos comerciais. Permite adicionar, editar ou reordenar perguntas exibidas para os clientes.",
    keyFeatures: [
      "Cadastro de tópicos e perguntas por categoria (Infraestrutura, Hardware, Software)",
      "Definição de respostas obrigatórias e tipos de campos",
      "Reordenação drag & drop de tópicos",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Adicione uma Pergunta",
        description:
          "Clique no botão para incluir um novo item de pré-requisito no formulário.",
        icon: Plus,
      },
      {
        stepNumber: 2,
        title: "Salve a Estrutura",
        description:
          "Clique em Salvar para atualizar o questionário público enviado aos cartórios.",
        icon: CheckCircle2,
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // CONVERSÃO
  // ---------------------------------------------------------------------------
  {
    route: "/conversion",
    title: "Central de Conversão de Dados",
    subtitle: "Engenharia e Migração de Bancos Legados",
    moduleName: "Conversão",
    icon: Database,
    description:
      "Central de engenharia de dados responsável pela extração, tratamento, conversão e carga de acervos de bancos legados para a estrutura Siplan.",
    keyFeatures: [
      "Fila de processamento de backups e bancos de dados",
      "Gestão de atividades e tarefas de conversão",
      "Configuração de motores e scripts de migração",
      "Relatórios de batimento de totais e homologação",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Acompanhe a Fila",
        description:
          "Navegue pela fila de bancos para acompanhar as fases de extração e carga.",
        icon: Database,
      },
      {
        stepNumber: 2,
        title: "Configure Motores",
        description:
          "Acesse a aba 'Motores' para ajustar scripts de de-para específicos por sistema de origem.",
        icon: Cog,
      },
    ],
    quickLinks: [
      { label: "Gestão de Atividades", path: "/conversion/atividades" },
      { label: "Motores & Ferramentas", path: "/conversion/engines" },
      { label: "Homologação", path: "/implantadores/homologation" },
    ],
  },
  {
    route: "/conversion/atividades",
    title: "Gestão de Atividades de Conversão",
    subtitle: "Fila da Equipe, Homologações e Pendências",
    moduleName: "Conversão",
    icon: ListChecks,
    description:
      "Painel da equipe de Conversão. Quem é da Conversão já abre na própria fila, com as suas conversões destacadas. A aba Fila mostra só o que está com a Conversão (Novas Conversões e Em andamento, com a subetapa Contato/Termo, Coleta da base ou Convertendo). A aba Homologações mostra a passagem de bastão com o implantador. Pendências ficam visíveis mesmo com o projeto finalizado, e a aba Finalizadas permite resgatar uma conversão concluída para registrar pendência.",
    keyFeatures: [
      "Abre na sua fila (cards por analista: Fila geral, cada membro da Conversão e Sem responsável), com a etiqueta Você e as suas conversões marcadas como Minha",
      "Kanban de 2 colunas (Novas Conversões e Em andamento); projetos pausados ou já em Implantação saem de Novas Conversões",
      "Prazo da homologação: último dia útil antes do início da Implantação Fase 1",
      "Envio de rodadas para um implantador ou para todos os implantadores do sistema, com resumo, acesso ao ambiente e links da base",
      "Concluir conversão com ou sem pendências; aba Finalizadas com as que têm pendência no topo e as 100% finalizadas recolhidas",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Assuma e Atualize a Etapa",
        description:
          "Na sua fila, assuma o que está em Novas Conversões e atualize a subetapa (Contato/Termo, Coleta da base, Convertendo). O feed da conversão fica na aba Detalhes.",
        icon: Users,
      },
      {
        stepNumber: 2,
        title: "Envie a Rodada para Homologação",
        description:
          "Informe escopo, Nº Chamado 0800, ambiente, acesso e links da base. Por padrão a rodada vai para todos os implantadores do sistema. Se voltar com apontamentos, corrija e reenvie a Rodada #N+1.",
        icon: Send,
      },
      {
        stepNumber: 3,
        title: "Conclua e Acompanhe Pendências",
        description:
          "Depois da aprovação, conclua a conversão; se algo ficou para depois, marque Concluir com pendências. Pendências encontradas após a Implantação podem ser registradas pela aba Finalizadas.",
        icon: CheckCircle2,
      },
    ],
  },
  {
    route: "/conversion/engines",
    title: "Motores e Ferramentas de Conversão",
    subtitle: "Demandas da Fila e Catálogo de Motores",
    moduleName: "Conversão",
    icon: Cog,
    description:
      "Central de demandas de criação de conversores vindas da fila e catálogo de motores e ferramentas auxiliares, com responsável técnico (dev), tipo de banco de origem, repositório DevOps e contagem de projetos atendidos.",
    keyFeatures: [
      "Visões separadas para Demandas da Fila e Catálogo de Motores & Ferramentas",
      "Registro de Dev Responsável, Banco de Dados de Origem, especialidade e link do DevOps",
      "Alteração rápida de status com notificação automática ao solicitante quando o motor é finalizado",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Acompanhe Demandas ou Busque no Catálogo",
        description: "Filtre por demandas da fila, status, especialidade ou sistema de origem/destino.",
        icon: Cog,
      },
      {
        stepNumber: 2,
        title: "Atualize o Status do Motor",
        description:
          "Ao concluir o desenvolvimento, marque o motor como Finalizado para notificar automaticamente a equipe de conversão.",
        icon: FileEdit,
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // SD (SOLUTIONS & DELIVERY)
  // ---------------------------------------------------------------------------
  {
    route: "/sd",
    title: "Central SD (Suporte Especializado)",
    subtitle: "Soluções Técnicas e Apontamentos",
    moduleName: "SD",
    icon: LifeBuoy,
    description:
      "Central de atendimento técnico avançado e gerenciamento das demandas da equipe de SD (Solution Delivery). Controla a base de conhecimento de soluções e apontamento de horas.",
    keyFeatures: [
      "Base de conhecimento de soluções conhecidas e correções",
      "Gerenciamento e registro diário de horas trabalhadas",
      "Relatórios de consolidação de atendimento por cliente",
      "Dashboard analítico de performance e tipos de demanda (BI)",
      "Relatório de chamados encerrados por analista e cumprimento de SLA",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Pesquise uma Solução",
        description:
          "Acesse 'Soluções' para resgatar passos de resolução de chamados conhecidos.",
        icon: BookOpen,
      },
      {
        stepNumber: 2,
        title: "Lance suas Horas",
        description:
          "Utilize 'Gerenciamento de Horas' para contabilizar os atendimentos do dia.",
        icon: Clock3,
      },
    ],
    quickLinks: [
      { label: "Soluções Técnicas", path: "/sd/solucoes" },
      { label: "Gerenciamento de Horas", path: "/sd/horas" },
      { label: "Consulta de Horas", path: "/sd/consulta-horas" },
      { label: "BI de Atendimento", path: "/sd/bi-atendimento" },
      { label: "Encerramentos", path: "/sd/encerramentos" },
    ],
  },
  {
    route: "/sd/solucoes",
    title: "Base de Soluções Técnicas SD",
    subtitle: "Repositório de Artigos e Procedimentos",
    moduleName: "SD",
    icon: BookOpen,
    description:
      "Repositório de artigos técnicos, procedimentos de correção de dados, scripts de diagnóstico e soluções recomendadas para problemas operacionais recorrentes.",
    keyFeatures: [
      "Busca textual inteligente por palavras-chave, erros ou módulo",
      "Cadastro de novos artigos técnicos com formatação rica",
      "Classificação por produto, tags e nível de complexidade",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Busque pelo Código do Erro",
        description: "Digite a mensagem de erro ou síntese do chamado na busca.",
        icon: Search,
      },
      {
        stepNumber: 2,
        title: "Cadastre uma Nova Solução",
        description:
          "Ajude a equipe documentando a resolução de problemas inéditos.",
        icon: Plus,
      },
    ],
  },
  {
    route: "/sd/horas",
    title: "Apontamento Diário de Horas SD",
    subtitle: "Registro de Atividades Técnicas",
    moduleName: "SD",
    icon: Clock3,
    description:
      "Formulário individual para o analista registrar as horas trabalhadas em cada atendimento, projeto ou chamado técnico ao longo do dia.",
    keyFeatures: [
      "Lançamento por data, cartório, ticket e categoria de serviço",
      "Resumo das horas acumuladas no dia e na semana",
      "Edição rápida de lançamentos do dia atual",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Informe o Cliente e Atividade",
        description:
          "Selecione a serventia e descreva a atividade executada.",
        icon: FileText,
      },
      {
        stepNumber: 2,
        title: "Defina o Tempo Utilizado",
        description: "Preencha o horário de início e fim ou a duração total.",
        icon: Clock3,
      },
    ],
  },
  {
    route: "/sd/consulta-horas",
    title: "Consulta de Horas Lançadas",
    subtitle: "Relatório Gerencial de Apontamentos",
    moduleName: "SD",
    icon: BarChart3,
    description:
      "Painel gerencial para visualização e auditoria das horas lançadas pela equipe de SD. Permite filtrar apontamentos por colaborador, cartório e período.",
    keyFeatures: [
      "Totalização de horas por projeto e por analista",
      "Filtro por período semanal, mensal ou personalizado",
      "Exportação dos dados para conferência ou faturamento",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Selecione o Colaborador ou Período",
        description: "Ajuste os filtros superiores para refinar o relatório.",
        icon: Sliders,
      },
    ],
  },
  {
    route: "/sd/bi-atendimento",
    title: "BI de Atendimento SD",
    subtitle: "Analytics e Indicadores de Suporte",
    moduleName: "SD",
    icon: BarChart3,
    description:
      "Dashboard analítico com métricas de performance do time de SD. Exibe volume de demandas por tipo, SLA de resolução, distribuição por produto e produtividade.",
    keyFeatures: [
      "Gráficos de tendência de chamados por mês",
      "Indicadores de cumprimento de SLA",
      "Distribuição de atendimentos por produto Siplan",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Analise os Indicadores de SLA",
        description:
          "Acompanhe o percentual de chamados resolvidos dentro do prazo estipulado.",
        icon: BarChart3,
      },
    ],
  },
  {
    route: "/sd/encerramentos",
    title: "Encerramentos do SD",
    subtitle: "Relatório de Chamados Fechados no 0800",
    moduleName: "SD",
    icon: FileCheck,
    description:
      "Relatório operacional dos chamados encerrados no Ellevo/0800. Permite analisar o volume fechado por atendente e detalhar cada chamado, respeitando a data real de encerramento e o vencimento oficial do SLA.",
    keyFeatures: [
      "Filtros por período de encerramento, produto, analista, grupo e cliente",
      "Visão consolidada com total, no prazo, fora do prazo, sem vencimento e reabertos",
      "Visão analítica com cliente, produto, responsável, datas, duração e SLA",
      "Exportação em PDF pelo padrão oficial do Siplan HUB",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Defina o Período de Encerramento",
        description:
          "Informe as datas inicial e final. O relatório considera o momento em que o chamado foi efetivamente fechado no Ellevo.",
        icon: Calendar,
      },
      {
        stepNumber: 2,
        title: "Refine o Recorte",
        description:
          "Selecione produtos, analistas, grupos de atendimento ou clientes e clique em 'Aplicar filtros'.",
        icon: Filter,
      },
      {
        stepNumber: 3,
        title: "Escolha a Visão",
        description:
          "Use 'Consolidado' para comparar atendentes ou 'Analítico' para conferir cada chamado encerrado.",
        icon: FileCheck,
      },
      {
        stepNumber: 4,
        title: "Exporte o Relatório",
        description:
          "Clique em 'Exportar PDF' para baixar a visão atual com os filtros aplicados.",
        icon: FileText,
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // MODELOS EDITOR ORIONTN
  // ---------------------------------------------------------------------------
  {
    route: "/orion-tn-models",
    title: "Modelos Editor OrionTN",
    subtitle: "Gerenciador de Templates de Documentos",
    moduleName: "Modelos OrionTN",
    icon: FileText,
    description:
      "Central de gerenciamento de modelos de atos, certidões, minutas e documentos do sistema OrionTN. Permite estruturar e padronizar textos jurídicos com variáveis dinâmicas.",
    keyFeatures: [
      "Dashboard com volume de modelos por atribuição",
      "Biblioteca de templates globais e personalizados por cliente",
      "Editor Rich-Text WYSIWYG com inclusão de tags automatizadas",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Acesse o Editor",
        description:
          "Selecione 'Editor de Modelos' para criar ou ajustar uma minuta.",
        icon: FileEdit,
      },
      {
        stepNumber: 2,
        title: "Gerencie Templates por Cartório",
        description:
          "Navegue em 'Gerenciar Projetos' para ver modelos exclusivos de cada serventia.",
        icon: FolderClosed,
      },
    ],
    quickLinks: [
      { label: "Dashboard", path: "/orion-tn-models/dashboard" },
      { label: "Projetos de Modelos", path: "/orion-tn-models/projects" },
      { label: "Editor de Modelos", path: "/orion-tn-models/editor" },
    ],
  },
  {
    route: "/orion-tn-models/dashboard",
    title: "Dashboard de Modelos OrionTN",
    subtitle: "Métricas e Status da Biblioteca de Minutas",
    moduleName: "Modelos OrionTN",
    icon: BarChart3,
    description:
      "Estatísticas sobre a acervo de modelos OrionTN configurados, quantidade de certidões homologadas e distribuição de modelos por atribuição cartorária (RI, RTD, RCPN, Notas).",
    keyFeatures: [
      "Contagem de modelos por atribuição e tipo de ato",
      "Status de homologação dos modelos junto aos cartórios",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Analise a Distribuição",
        description:
          "Acompanhe a quantidade de modelos ativos por especialidade cartorária.",
        icon: BarChart3,
      },
    ],
  },
  {
    route: "/orion-tn-models/projects",
    title: "Modelos por Projeto de Cartório",
    subtitle: "Templates Personalizados por Serventia",
    moduleName: "Modelos OrionTN",
    icon: FolderClosed,
    description:
      "Organização dos modelos de texto e minutas personalizados para cada cartório durante seu processo de implantação do OrionTN.",
    keyFeatures: [
      "Seleção por cartório cliente",
      "Clonagem de biblioteca padrão para uso no cartório",
      "Aprovação e homologação dos textos pelo tabelião",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Selecione o Cartório",
        description:
          "Escolha o cliente na lista para visualizar seus modelos específicos.",
        icon: Search,
      },
    ],
  },
  {
    route: "/orion-tn-models/editor",
    title: "Editor Interativo de Modelos OrionTN",
    subtitle: "Criador WYSIWYG de Atos e Certidões",
    moduleName: "Modelos OrionTN",
    icon: FileEdit,
    description:
      "Ambiente de edição visual do OrionTN. Permite redigir minutas, aplicar formatação avançada, inserir tabelas e posicionar marcadores dinâmicos (como nome do outorgante, livro, folha e ato).",
    keyFeatures: [
      "Editor WYSIWYG com suporte a rich-text e tabelas",
      "Painel lateral com tags dinâmicas arrastáveis/clicáveis",
      "Pré-visualização do documento com dados simulados",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Insira as Tags Dinâmicas",
        description:
          "Clique sobre as variáveis no painel lateral para inseri-las no texto.",
        icon: Sparkles,
      },
      {
        stepNumber: 2,
        title: "Valide no Preview",
        description:
          "Utilize o botão de pré-visualização para testar a renderização do ato.",
        icon: CheckCircle2,
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // IMPLANTADORES
  // ---------------------------------------------------------------------------
  {
    route: "/implantadores",
    title: "Central dos Implantadores",
    subtitle: "Ferramentas do Analista de Campo",
    moduleName: "Implantadores",
    icon: Users,
    description:
      "Central de recursos e formulários operacionais para analistas durante a implantação presencial ou remota. Reúne checklists de aderência, homologação de dados e termos de transição.",
    keyFeatures: [
      "Formulários de verificação de aderência de requisitos",
      "Ferramenta de homologação e conferência de saldos/atos",
      "Guias de treinamento e roteiros de capacitação",
      "Termo de transição (passagem de bastão para o suporte)",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Preencha a Aderência",
        description:
          "Acesse 'Editor de Aderência' para validar os requisitos do cliente.",
        icon: FileEdit,
      },
      {
        stepNumber: 2,
        title: "Execute a Homologação",
        description:
          "Em 'Homologação', colha o aceite do cartório após a carga de dados.",
        icon: ClipboardList,
      },
    ],
    quickLinks: [
      { label: "Editor de Aderência", path: "/implantadores/aderencia" },
      { label: "Aderências Finalizadas", path: "/implantadores/aderencia/finalizadas" },
      { label: "Homologação", path: "/implantadores/homologation" },
      { label: "Treinamento", path: "/implantadores/treinamento" },
      { label: "Transição", path: "/implantadores/transicao" },
    ],
  },
  {
    route: "/implantadores/aderencia",
    title: "Formulário de Aderência de Sistemas",
    subtitle: "Checklist de Requisitos por Módulo",
    moduleName: "Implantadores",
    icon: FileEdit,
    description:
      "Checklist detalhado de verificação de aderência operacional do cartório. Avalia rotinas necessárias (ex: emissão de certidões, selagem eletrônica, livros de notas) antes da virada.",
    keyFeatures: [
      "Checklist por especialidade cartorária",
      "Marcação de itens atendidos, parcialmente atendidos ou pendentes",
      "Seções recolhíveis por setor, mantendo a primeira aberta para início rápido",
      "Editor completo nas observações, com estilos, listas, alinhamento e cores",
      "Editor completo nos itens com impacto e na justificativa técnica, com geração do parecer por IA a partir da análise inteira",
      "Galeria compacta de imagens com título por item, ampliação em pop-up e configuração em massa no editor",
      "Salvamento automático do rascunho, confirmação de horário e botão para salvar manualmente sem finalizar",
      "Layout compacto para consultar e preencher mais itens com menos rolagem",
      "Relatório oficial em formato A4, com resumo executivo, itens compactos, evidências balanceadas e quebras de página controladas",
      "Cálculo automático do percentual de aderência",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Selecione o Sistema/Atribuição",
        description:
          "Escolha o módulo (ex: Registro de Imóveis, Tabelionato de Notas).",
        icon: Sliders,
      },
      {
        stepNumber: 2,
        title: "Valide Item a Item",
        description:
          "Expanda o setor, marque cada quesito e formate as observações com negrito, sublinhado, cores ou listas quando necessário.",
        icon: CheckCircle2,
      },
      {
        stepNumber: 3,
        title: "Registre Evidências",
        description:
          "Nos itens habilitados para imagens, anexe uma ou mais evidências e informe um título para cada uma.",
        icon: Image,
      },
      {
        stepNumber: 4,
        title: "Salve e Continue Depois",
        description:
          "Aguarde a confirmação do salvamento automático ou use Salvar rascunho. O conteúdo ficará disponível para continuar depois, sem finalizar a análise.",
        icon: Save,
      },
      {
        stepNumber: 5,
        title: "Gere e Revise o Parecer",
        description:
          "Selecione o parecer final e use Gerar com IA para criar uma justificativa baseada em todas as respostas. Revise a prévia antes de aplicá-la.",
        icon: Sparkles,
      },
    ],
  },
  {
    route: "/implantadores/aderencia/finalizadas",
    title: "Aderências Finalizadas",
    subtitle: "Histórico de Formulários Homologados",
    moduleName: "Implantadores",
    icon: FileCheck,
    description:
      "Consulta e emissão dos formulários de aderência já concluídos e assinados durante a implantação nos cartórios.",
    keyFeatures: [
      "Lista de checklists de aderência aprovados pelo cliente",
      "Geração de relatório em PDF para arquivamento do projeto",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Pesquise por Cartório",
        description: "Localize o projeto para emitir o termo impresso.",
        icon: Search,
      },
    ],
  },
  {
    route: "/implantadores/homologation",
    title: "Homologação de Conversões",
    subtitle: "Validação em Rodadas de Bases Convertidas",
    moduleName: "Implantadores",
    icon: ClipboardList,
    description:
      "Visão do implantador para homologar as bases convertidas enviadas pela Conversão, substituindo o Word de inconsistências. Cada rodada traz acesso ao ambiente, links da base, itens a revalidar e o prazo (último dia útil antes do início da Implantação Fase 1). O parecer devolve a vez para a Conversão ou libera a conversão para a virada.",
    keyFeatures: [
      "Abas Para mim, Fila aberta (com Assumir, priorizando o seu sistema) e Histórico",
      "Acesso ao ambiente com copiar e senha mascarada, base e arquivos e itens corrigidos para revalidar",
      "Apontamentos por rotina/módulo com prints (Ctrl+V ou upload) e parecer: Aprovar, Aprovar parcialmente ou Devolver para ajustes",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Assuma a Rodada",
        description:
          "Na Fila aberta, clique em Assumir. Se não puder homologar agora, use Liberar para a fila para outro implantador assumir.",
        icon: ClipboardList,
      },
      {
        stepNumber: 2,
        title: "Registre os Apontamentos e o Parecer",
        description:
          "Revalide os itens corrigidos, registre novos apontamentos com prints e envie o parecer. A Conversão é avisada automaticamente.",
        icon: CheckCircle2,
      },
    ],
  },
  {
    route: "/implantadores/treinamento",
    title: "Roteiro de Treinamento Cartorário",
    subtitle: "Capacitação das Equipes do Cartório",
    moduleName: "Implantadores",
    icon: BookOpen,
    description:
      "Guias e cronogramas de treinamento ministrados durante a implantação. Permite registrar a lista de presença dos escreventes e os módulos ensinados.",
    keyFeatures: [
      "Checklist de tópicos ministrados por cargo (Caixa, Balcão, Escrevente, Tabelião)",
      "Registro de horas de treinamento realizadas",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Marque os Tópicos Ministrados",
        description:
          "Conforme o treinamento for concluído, marque os capítulos aplicados.",
        icon: BookOpen,
      },
    ],
  },
  {
    route: "/implantadores/transicao",
    title: "Biblioteca de Documentos de Transição (DTC)",
    subtitle: "Acervo Central de Passagem de Bastão",
    moduleName: "Implantadores",
    icon: FileText,
    description:
      "Biblioteca central com todos os Documentos de Transição de Conhecimento (DTC) criados no HUB, com filtros por sistema e status, KPIs de pendências abertas e acesso direto à visualização, edição, PDF e HTML interativo.",
    keyFeatures: [
      "Listagem limpa apenas dos projetos que já possuem DTC iniciado ou finalizado",
      "KPIs executivos clicáveis (Total, Finalizados, Em Rascunho e Pendências Abertas) e filtros rápidos por busca, status e sistema",
      "Modal de Detalhes ao clicar em qualquer cartão, reunindo resumo operacional, indicadores do documento e o Registro de Disparo de E-mail vinculado àquele DTC (status, implantador e destinatários Para/TO e Cópia/CC)",
      "Prévia automática dos destinatários de e-mail mesmo para DTCs ainda em Rascunho",
      "Atalho '+ Novo DTC' para iniciar um documento para qualquer projeto elegível",
      "Ações diretas no modal para Visualizar, Editar, abrir o Projeto ou baixar PDF oficial e HTML interativo",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Localize um DTC Existente ou Inicie um Novo",
        description:
          "Use os KPIs clicáveis e filtros da biblioteca para consultar DTCs já criados ou clique em '+ Novo DTC' para escolher um cartório.",
        icon: Search,
      },
      {
        stepNumber: 2,
        title: "Clique no Cartão para Ver Detalhes, Disparos e Ações",
        description:
          "Ao clicar em um cartão, abre-se o modal com o resumo completo, o registro de disparo de e-mail (Para/TO e Cópia/CC) e os botões para Visualizar, Editar ou exportar em PDF/HTML.",
        icon: CheckCircle2,
      },
    ],
  },
  {
    route: "/projects/:id/transition",
    title: "Editor de Transição de Conhecimento (DTC)",
    subtitle: "Passagem de Bastão Estruturada & Completa",
    moduleName: "Implantadores",
    icon: FileText,
    description:
      "Tela unificada para preenchimento, anexação de documentos assinados, visualização completa (?mode=view), consulta ao Histórico do projeto e exportação em PDF/HTML do Documento de Transição de Conhecimento.",
    keyFeatures: [
      "Três modos integrados no topo: Edição, Visualização (?mode=view) e Histórico do Projeto (LogsTab)",
      "Resumo sincronizado das etapas do HUB, alerta de Produtos Secundários e cálculo automático de 10 dias úteis do pós-implantação",
      "Anexos assinados no topo (RAT, Migração/Catálogo de Conversão, Treinamentos) enviados junto no e-mail",
      "Credenciais mascaradas com controle de exibição (olho) e cópia rápida",
      "Situação da Implantação com ditado por voz, Acompanhamento Diário por data e Movimentações Pós-Virada",
      "Equipe Local unificada com Key Users, setor, telefone e suíte WhatsApp (.vcf, .zip, copiar e compartilhar)",
      "Ganhos Operacionais, Pendências da Implantação, Sugestões de Melhoria e Chamados 0800",
      "Satisfação do Cliente (1–5 estrelas), geração de Considerações Finais com IA e leitura por voz (Ouvir DTC)",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Anexe Documentos Assinados e Confira o Resumo",
        description:
          "No topo da tela, anexe os documentos digitalizados (RAT, Migração, Treinamentos) e confira o resumo sincronizado do projeto.",
        icon: FileText,
      },
      {
        stepNumber: 2,
        title: "Preencha Contato, Situação, Equipe, Ganhos e Pendências",
        description:
          "Use os editores rich text (com suporte a voz), registre volumes pós-virada, equipe local/Key Users, ganhos operacionais, pendências, sugestões e chamados 0800.",
        icon: ClipboardList,
      },
      {
        stepNumber: 3,
        title: "Gere Considerações com IA, Visualize e Finalize",
        description:
          "Avalie a satisfação do cliente, use 'Gerar com IA' se desejar, revise no modo Visualização e clique em Finalizar & Enviar Transição.",
        icon: CheckCircle2,
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // CS / CX (CUSTOMER SUCCESS & EXPERIENCE)
  // ---------------------------------------------------------------------------
  {
    route: "/cs-cx",
    title: "Central de Sucesso & Experiência do Cliente (CS/CX)",
    subtitle: "Gestão do Relacionamento e Retenção",
    moduleName: "CS/CX",
    icon: Headset,
    description:
      "Central de acompanhamento da saúde dos cartórios após a implantação. Concentra o atendimento de solicitações, visitas periódicas, saúde do cliente, NPS e acompanhamento de rotinas.",
    keyFeatures: [
      "Dashboard de saúde e engajamento dos cartórios",
      "Central de solicitações e chamados internos de CS/CX",
      "Agendamento de reuniões de acompanhamento (Check-ins)",
      "Gestão de pesquisas de satisfação NPS e planos de ação",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Acompanhe as Solicitações",
        description:
          "Acesse 'Solicitações' para acompanhar demandas operacionais dos cartórios.",
        icon: ClipboardList,
      },
      {
        stepNumber: 2,
        title: "Gerencie Contatos e Reuniões",
        description:
          "Utilize 'Agendamentos' e 'Contatos' para manter a agenda de check-ins atualizada.",
        icon: Calendar,
      },
    ],
    quickLinks: [
      { label: "Solicitações", path: "/cs-cx/registros" },
      { label: "Cartórios", path: "/cs-cx/cartorios" },
      { label: "Contatos", path: "/cs-cx/contatos" },
      { label: "Agendamentos", path: "/cs-cx/agendamentos" },
      { label: "Rotinas", path: "/cs-cx/rotinas" },
      { label: "Visitas", path: "/cs-cx/visitas" },
      { label: "NPS", path: "/cs-cx/nps" },
      { label: "Relatórios", path: "/cs-cx/relatorios" },
      { label: "Administração", path: "/cs-cx/admin" },
    ],
  },
  {
    route: "/cs-cx/registros",
    title: "Central de Solicitações CS/CX",
    subtitle: "Registros Operacionais dos Cartórios",
    moduleName: "CS/CX",
    icon: ClipboardList,
    description:
      "Gerenciamento de chamados e solicitações operacionais de CS/CX enviadas pelos cartórios ou abertas pela equipe interna. Permite controlar o fluxo de atendimento por prioridade, status e visualização Kanban ou Lista.",
    keyFeatures: [
      "Alternância entre visualização por Lista detalhada e Quadro Kanban",
      "Filtros múltiplos por cartório, status, responsável e período",
      "Botão de olho (👁) para leitura rápida de observações e histórico sem abrir edição",
      "Formulário para abertura de novas solicitações e controle de prazos",
      "Métricas no topo: Total de registros, Aguardando Atendimento, Em Execução e Finalizadas",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Filtre os Chamados",
        description:
          "Utilize a barra de pesquisa ou os seletores de status e cartório para encontrar uma solicitação.",
        icon: Search,
      },
      {
        stepNumber: 2,
        title: "Alterne para a Visão Kanban",
        description:
          "Clique na aba 'Quadro' no topo da lista para visualizar o fluxo em colunas interativas.",
        icon: LayoutDashboard,
      },
      {
        stepNumber: 3,
        title: "Abra uma Nova Solicitação",
        description:
          "Clique no botão '+ Nova Solicitação' para registrar um atendimento ou demanda para o cliente.",
        icon: Plus,
      },
    ],
    tips: [
      {
        title: "Acompanhamento de SLA",
        description:
          "Solicitações com prazo próximo de expirar exibem alerta em destaque.",
        variant: "warning",
      },
    ],
  },
  {
    route: "/cs-cx/cartorios",
    title: "Perfil CS/CX dos Cartórios",
    subtitle: "Cadastro e Indicadores de Saúde",
    moduleName: "CS/CX",
    icon: Building2,
    description:
      "Ficha de acompanhamento dos cartórios atendidos pelo time de Customer Success. Permite cadastrar o nome do tabelião ou tabeliã e apresenta contatos principais, histórico de chamados e nível de risco.",
    keyFeatures: [
      "Cadastro opcional do nome do tabelião ou tabeliã",
      "Classificação de risco de churn/insatisfação",
      "Histórico consolidado de reuniões, solicitações e pesquisas de NPS",
      "Filtros por analista de CS responsável",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Pesquise a Serventia",
        description: "Encontre o cartório pelo nome ou código CNS.",
        icon: Search,
      },
      {
        stepNumber: 2,
        title: "Veja os Indicadores de Saúde",
        description:
          "Confira o score do cliente antes de agendar uma reunião de alinhamento.",
        icon: Building2,
      },
    ],
  },
  {
    route: "/cs-cx/contatos",
    title: "Engajamento e Contatos CS/CX",
    subtitle: "Registro de Relacionamento com Clientes",
    moduleName: "CS/CX",
    icon: Contact,
    description:
      "Painel de registro de interações com os membros do cartório (tabeliães, substitutos, escreventes e equipe de TI). Permite auditar históricos de conversas e pendências.",
    keyFeatures: [
      "Cadastramento de contatos por serventia e função",
      "Filtros por contatos com pendências ativas",
      "Histórico completo de e-mails, reuniões e chamadas registradas",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Registre a Conversa",
        description:
          "Adicione um novo apontamento após realizar uma reunião ou contato telefônico.",
        icon: Plus,
      },
    ],
  },
  {
    route: "/cs-cx/agendamentos",
    title: "Agendamentos & Reuniões CS/CX",
    subtitle: "Calendário de Acompanhamento de Clientes",
    moduleName: "CS/CX",
    icon: Calendar,
    description:
      "Calendário de agendamento de reuniões de acompanhamento (Check-ins periódicos, reuniões de alinhamento e apresentação de melhorias) com os cartórios.",
    keyFeatures: [
      "Agenda de compromissos por analista de CS",
      "Sincronização com pauta de reuniões e atas",
      "Visualização rápida das observações pelo botão de olho, sem abrir a edição",
      "Filtros rápidos ao clicar nos cards de Próximos, Vencidos e Concluídos",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Agende uma Reunião",
        description:
          "Clique na data desejada no calendário para marcar o acompanhamento com o cartório.",
        icon: Plus,
      },
      {
        stepNumber: 2,
        title: "Filtre Clicando nos Cards",
        description:
          "Clique nos cards superiores (Próximos, Vencidos ou Concluídos) para aplicar ou remover rapidamente o filtro na tabela.",
        icon: Filter,
      },
      {
        stepNumber: 3,
        title: "Consulte as Observações",
        description:
          "Use o botão de olho na lista para ler as observações do agendamento sem abrir ou alterar o formulário de edição.",
        icon: Eye,
      },
    ],
  },
  {
    route: "/cs-cx/rotinas",
    title: "Diagnósticos e Rotinas Cartorárias",
    subtitle: "Análise de Uso do Sistema no Cartório",
    moduleName: "CS/CX",
    icon: ListChecks,
    description:
      "Ferramenta de diagnóstico para avaliar se o cartório está utilizando plenamente as rotinas e recursos do sistema Siplan (ex: selagem automática, rotinas de certidões, livro caixa).",
    keyFeatures: [
      "Matriz de adoção de rotinas por serventia",
      "Cards métricos clicáveis para abrir e filtrar as aplicações por situação da análise",
      "Coluna Itens p/ validar para destacar configurações com status Analisar e interruptor verde para cartórios analisados",
      "Identificação de recursos subutilizados para agendamento de recapacitação",
      "Filtros por cartório, busca textual e status de análise ou de itens",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Aplique o Diagnóstico",
        description:
          "Selecione o cartório para marcar quais rotinas estão operacionais.",
        icon: ListChecks,
      },
      {
        stepNumber: 2,
        title: "Filtre por Status",
        description:
          "Clique nos cards de cartórios com rotinas, analisados ou não analisados para abrir a aba Aplicações com o filtro correspondente. Você também pode usar os seletores de status para refinar a lista e os itens da análise.",
        icon: Filter,
      },
    ],
  },
  {
    route: "/cs-cx/visitas",
    title: "Visitas Técnicas & Relacionamento",
    subtitle: "Registro e Atas de Visitas Presenciais/Remotas",
    moduleName: "CS/CX",
    icon: MapPin,
    description:
      "Controle de visitas presenciais ou remotas realizadas aos cartórios pela equipe de CS/CX. Registra a ata da conversa, pontos fortes, insatisfações e plano de ação.",
    keyFeatures: [
      "Registro de ata de visita com plano de ação",
      "Checklist de ambiente e satisfação da equipe",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Cadastre a Visita",
        description:
          "Informe os detalhes da reunião presencial e os tópicos debatidos.",
        icon: Plus,
      },
    ],
  },
  {
    route: "/cs-cx/nps",
    title: "NPS & Satisfação dos Clientes",
    subtitle: "Pesquisas e Indicadores Net Promoter Score",
    moduleName: "CS/CX",
    icon: Star,
    description:
      "Gestão das pesquisas de NPS aplicadas aos cartórios. Permite acompanhar a abertura dos links enviados, analisar as notas atribuídas, categorizar clientes em Promotores, Neutros ou Detratores e criar planos de tratativa.",
    keyFeatures: [
      "Métricas consolidadas de NPS global da empresa",
      "Histórico de notas e comentários por cartório",
      "Confirmação de abertura do link com data, hora e localização aproximada quando disponível",
      "Controle de planos de ação para clientes detratores",
      "Relatório PDF filtrado com melhores notas, clientes em atenção e desempenho por nota média",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Dispare uma Pesquisa",
        description:
          "Gere um link público de pesquisa para ser respondido pelo tabelião/escrevente.",
        icon: Send,
      },
      {
        stepNumber: 2,
        title: "Confira a Abertura do Link",
        description:
          "Na aba Solicitações, abra o ícone informativo para consultar o primeiro e o último acesso e o histórico de aberturas.",
        icon: Eye,
      },
      {
        stepNumber: 3,
        title: "Trate feedbacks de Detratores",
        description:
          "Acompanhe notas baixas para abrir imediatamente um plano de contorno.",
        icon: AlertCircle,
      },
      {
        stepNumber: 4,
        title: "Exporte o Recorte Analisado",
        description:
          "Aplique os filtros de período, cartório e produto e exporte o PDF com os clientes de notas 9 e 10, os que precisam de atenção e o desempenho por nota média.",
        icon: FileText,
      },
    ],
  },
  {
    route: "/cs-cx/relatorios",
    title: "Relatórios Gerenciais CS/CX",
    subtitle: "Indicadores Globais da Área",
    moduleName: "CS/CX",
    icon: BarChart3,
    description:
      "Painel de relatórios consolidados de Customer Success: evolução do NPS, volume de solicitações resolvidas, contatos realizados e matriz de retenção.",
    keyFeatures: [
      "Exportação de estatísticas de atendimento",
      "Gráficos de evolução da saúde da carteira",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Selecione os Filtros",
        description: "Escolha o período e tipo de indicador a ser analisado.",
        icon: Sliders,
      },
    ],
  },
  {
    route: "/cs-cx/admin",
    title: "Configurações CS/CX",
    subtitle: "Parâmetros e Tabelas Auxiliares",
    moduleName: "CS/CX",
    icon: Settings2,
    description:
      "Ambiente de parametrização da área de CS/CX. Permite cadastrar categorias de solicitações, motivos de contato, modelos de rotinas e configurações do módulo.",
    keyFeatures: [
      "Cadastro de categorias e tipos de chamados CS/CX",
      "Configuração dos parâmetros de alerta de risco",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Gerencie as Categorias",
        description:
          "Adicione novos tipos de solicitação para a equipe classificar os chamados.",
        icon: Settings2,
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // ASSISTENTES & COPILOT
  // ---------------------------------------------------------------------------
  {
    route: "/assistentes",
    title: "Central de Assistentes IA",
    subtitle: "Inteligência Artificial e Base de Conhecimento",
    moduleName: "Assistentes IA",
    icon: Bot,
    description:
      "Central de inteligência artificial do Siplan HUB. Gerencia os repositórios de conhecimento (RAG), monitora execuções de prompts, visualiza logs de custo e gera links de atendimento assistido.",
    keyFeatures: [
      "Base de Conhecimento OrionTN (Upload e Indexação de PDFs)",
      "Logs de execuções de IA com auditoria de custos e tempo de resposta",
      "Geração de links diretos de chat assistido para cartórios em pós-implantação",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Gerencie o Conhecimento",
        description:
          "Acesse 'Base de Conhecimento' para atualizar manuais que orientam as respostas da IA.",
        icon: BookOpen,
      },
      {
        stepNumber: 2,
        title: "Monitore os Logs",
        description:
          "Consulte os 'Logs' para verificar as perguntas enviadas pelos usuários.",
        icon: Activity,
      },
    ],
    quickLinks: [
      { label: "Base de Conhecimento", path: "/assistentes/conhecimento" },
      { label: "Logs & Analytics", path: "/assistentes/logs" },
      { label: "Links e Chats", path: "/assistentes/links-chats" },
    ],
  },
  {
    route: "/assistentes/conhecimento",
    title: "Base de Conhecimento (RAG)",
    subtitle: "Gerenciamento de Documentos e Manuais",
    moduleName: "Assistentes IA",
    icon: BookOpen,
    description:
      "Repositório de documentos, manuais de produto e PDFs técnicos que alimentam a memória do Copiloto IA (RAG - Retrieval-Augmented Generation).",
    keyFeatures: [
      "Upload e indexação de manuais e tutoriais do sistema",
      "Verificação de Chunks e Embeddings gerados no banco vectorial",
      "Editor de textos para inclusão manual de diretrizes de suporte",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Faça Upload de Manual",
        description:
          "Envie o arquivo PDF com as instruções do produto para indexação.",
        icon: Plus,
      },
      {
        stepNumber: 2,
        title: "Valide a Indexação",
        description:
          "Verifique se o documento foi processado com sucesso para uso nas respostas.",
        icon: CheckCircle2,
      },
    ],
  },
  {
    route: "/assistentes/logs",
    title: "Logs de Execução de IA",
    subtitle: "Auditoria e Analytics dos Modelos IA",
    moduleName: "Assistentes IA",
    icon: Activity,
    description:
      "Registro de auditoria com todas as requisições processadas pelos copilotos da plataforma. Exibe os prompts digitados, respostas geradas, tempo de resposta, modelo utilizado (Codex / Ollama) e índice de satisfação.",
    keyFeatures: [
      "Log completo de perguntas e respostas",
      "Métricas de tempo de latência e tokens consumidos",
      "Filtros por modelo de IA, usuário e avaliação do usuário",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Filtre por Período ou Modelo",
        description:
          "Selecione o intervalo de datas para auditar as interações dos usuários.",
        icon: Sliders,
      },
    ],
  },
  {
    route: "/assistentes/links-chats",
    title: "Links e Chats de Assistência IA",
    subtitle: "Gerenciador de Atendimentos Assistidos",
    moduleName: "Assistentes IA",
    icon: Link2,
    description:
      "Ferramenta de criação de links de atendimento assistido por IA para cartórios em fase de pós-implantação. Permite ao tabelião ou escrevente tirar dúvidas diretamente com o assistente do seu produto.",
    keyFeatures: [
      "Geração de links com token seguro por cartório",
      "Monitoramento de conversas ativas dos clientes",
      "Painel de suporte em tempo real",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Gere o Link para o Cartório",
        description:
          "Selecione a serventia para criar o link de atendimento direto por IA.",
        icon: Plus,
      },
    ],
  },
  {
    route: "/copilot",
    title: "Copilot Siplan HUB",
    subtitle: "Assistente Virtual Integrado",
    moduleName: "Assistentes IA",
    icon: Bot,
    description:
      "Assistente virtual inteligente integrado ao Siplan HUB. Permite consultar manuais de produto, normas de serviço dos cartórios e procedimentos operacionais em linguagem natural.",
    keyFeatures: [
      "Interface de chat interativa em tempo real",
      "Respostas fundamentadas nos manuais oficiais da empresa",
      "Citação de fontes e artigos de suporte relevantes",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Digite sua Dúvida",
        description:
          "Formule sua pergunta no campo de mensagem (ex: 'Como realizar o encerramento do livro caixa?').",
        icon: Send,
      },
      {
        stepNumber: 2,
        title: "Avalie a Resposta",
        description:
          "Utilize os ícones de avaliação para sinalizar se a resposta foi útil.",
        icon: CheckCircle2,
      },
    ],
  },

  // ---------------------------------------------------------------------------
  // ADMINISTRAÇÃO
  // ---------------------------------------------------------------------------
  {
    route: "/admin",
    title: "Painel de Administração",
    subtitle: "Configurações Globais e Gestão de Acessos",
    moduleName: "Administração",
    icon: Cog,
    description:
      "Central restrita a Administradores para gestão de contas de usuários, matriz de permissões por perfil (RBAC), equipes, configurações do sistema e auditoria de segurança.",
    keyFeatures: [
      "Gestão de Usuários e Atribuições (/admin/users)",
      "Mapeamento Operacional de Sistemas, Equipes e Papéis (/admin/mapeamento)",
      "Matriz de Permissões e Perfis - RBAC (/admin/roles)",
      "Configuração de Equipes, Gestores e Áreas (/admin/teams-config)",
      "Monitoramento de Infraestrutura, Storage e Workers (/admin/infra)",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Gerencie Usuários e Permissões",
        description:
          "Acesse 'Matriz de Permissões' para conceder ou revogar acessos aos módulos.",
        icon: Shield,
      },
      {
        stepNumber: 2,
        title: "Monitore a Infraestrutura",
        description:
          "Acesse 'Infraestrutura' para verificar a carga de processamento do banco e workers.",
        icon: Cpu,
      },
    ],
    quickLinks: [
      { label: "Usuários", path: "/admin/users" },
      { label: "Mapeamento Operacional", path: "/admin/mapeamento" },
      { label: "Matriz de Permissões", path: "/admin/roles" },
      { label: "Equipes", path: "/admin/teams-config" },
      { label: "Infraestrutura", path: "/admin/infra" },
      { label: "Auditoria", path: "/admin/audit" },
      { label: "Configurações", path: "/admin/settings" },
    ],
  },
  {
    route: "/admin/users",
    title: "Gestão de Usuários",
    subtitle: "Cadastro e Permissões de Membros",
    moduleName: "Administração",
    icon: Users,
    description:
      "Gerenciamento de contas dos usuários do sistema. Permite cadastrar novos colaboradores já vinculados a múltiplas equipes, papéis operacionais e sistemas Orion/Legados, alterar perfis RBAC, redefinir senhas e ativar ou desativar contas com bloqueio real no Auth.",
    keyFeatures: [
      "Cadastro e edição de usuários com seleção de multi-equipes, papéis e sistemas",
      "Desativação e reativação de contas com bloqueio real no Supabase Auth",
      "Vínculo de usuários com perfis RBAC e atalho direto para a Matriz Operacional",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Cadastre um Novo Usuário",
        description:
          "Clique em '+ Novo Usuário' e preencha nome, e-mail e perfil inicial.",
        icon: Plus,
      },
      {
        stepNumber: 2,
        title: "Edite Permissões de Perfil",
        description:
          "Altere o grupo de acesso (Admin, Gestor, Analista) conforme o cargo do colaborador.",
        icon: Shield,
      },
    ],
  },
  {
    route: "/admin/mapeamento",
    title: "Mapeamento Operacional & Sistemas",
    subtitle: "Matriz Dinâmica de Equipes, Papéis e Produtos Orion/Legados",
    moduleName: "Administração",
    icon: Layers,
    description:
      "Central administrativa para sincronizar cada colaborador do Siplan HUB às suas equipes reais (com suporte a multi-equipes), papéis operacionais (Analista SD, Líder Técnico, Pós-Implantação, Product Manager, Diretoria, Implantação BKO, etc.) e sistemas atendidos (Orion TN em vermelho, Orion PRO em azul, Orion REG em verde e Sistemas Legados).",
    keyFeatures: [
      "KPIs clicáveis com filtro instantâneo de 'Pendentes de Mapeamento', sistemas Orion e desligados",
      "Edição rápida em painel lateral e Edição em Lote para múltiplos colaboradores",
      "Radar de Cobertura & Risco (Mapa de Calor / Bus Factor) cruzando Sistemas × Papéis × Férias dos próximos 30 dias",
      "Simulador de Vínculos & Disparos (DTC) com alertas de férias (🌴) mostrando em tempo real Diretoria, Produtos e Pós-Implantação por sistema",
      "Catálogo 100% personalizável para criar ou editar sistemas e papéis sem alterar código",
      "Desativação e reativação de contas com bloqueio real no Supabase Auth",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Filtre os Pendentes ou Busque um Colaborador",
        description:
          "Use os cards no topo (ex.: 'Pendentes' ou 'Orion TN/PRO/REG') ou os filtros por equipe, papel e sistema.",
        icon: Filter,
      },
      {
        stepNumber: 2,
        title: "Vincule Equipes, Papéis e Sistemas",
        description:
          "Clique em 'Mapear' para abrir o painel lateral e marcar múltiplas equipes, papéis (como Líder Técnico e Pós-Implantação) e sistemas Orion/Legados.",
        icon: CheckCircle2,
      },
      {
        stepNumber: 3,
        title: "Valide os Disparos no Simulador DTC",
        description:
          "Abra a aba 'Simulador DTC' para conferir exatamente quem receberá as automações de Transição de Conhecimento em cada sistema Orion.",
        icon: Sparkles,
      },
      {
        stepNumber: 4,
        title: "Personalize o Catálogo quando Precisar",
        description:
          "Na aba 'Catálogo', cadastre novos sistemas ou papéis operacionais diretamente pela interface sem depender de deploys.",
        icon: Settings2,
      },
    ],
  },
  {
    route: "/admin/roles",
    title: "Matriz de Permissões (RBAC)",
    subtitle: "Controle Fino de Acesso por Perfil",
    moduleName: "Administração",
    icon: Shield,
    description:
      "Configuração detalhada das permissões de acesso do sistema. Define exatamente quais módulos, rotas e botões de ação (Criar, Editar, Excluir, Gerenciar) cada perfil de usuário pode executar.",
    keyFeatures: [
      "Matriz dinâmica de permissões vinculada ao RLS do Supabase",
      "Divisão por recurso (ex: Implantação, Comercial, CS/CX, SD)",
      "Sincronização imediata com os menus laterais e visibilidade de botões",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Selecione o Perfil",
        description:
          "Escolha o grupo de usuários (ex: Analista, Gestor) a ser configurado.",
        icon: Shield,
      },
      {
        stepNumber: 2,
        title: "Marque os Checkboxes de Acesso",
        description:
          "Conceda ou revogue os acessos e clique em Salvar Alterações.",
        icon: CheckCircle2,
      },
    ],
    tips: [
      {
        title: "Segurança de RLS",
        description:
          "As permissões alteradas aqui acionam a função security_definer no Supabase imediatamente.",
        variant: "warning",
      },
    ],
  },
  {
    route: "/admin/teams-config",
    title: "Configuração de Equipes e Áreas",
    subtitle: "Estrutura Organizacional Interna",
    moduleName: "Administração",
    icon: Users,
    description:
      "Gerenciamento da estrutura de equipes e áreas da empresa (Implantação, Conversão, CS/CX, Suporte SD, Comercial). Permite definir gestores e atribuir colaboradores.",
    keyFeatures: [
      "Cadastro de áreas de atendimento e desenvolvimento",
      "Definição do gestor líder por equipe",
      "Vínculo de colaboradores com suas respectivas equipes",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Crie uma Nova Equipe",
        description:
          "Informe o nome da área e selecione o gestor responsável.",
        icon: Plus,
      },
    ],
  },
  {
    route: "/admin/audit",
    title: "Logs de Auditoria do Sistema",
    subtitle: "Trilha de Segurança e Acessos",
    moduleName: "Administração",
    icon: History,
    description:
      "Trilha de auditoria que registra todas as ações críticas executadas na plataforma (alteração de permissões, edições de projetos, acessos e exclusões).",
    keyFeatures: [
      "Registro de timestamp, IP, usuário e ação realizada",
      "Filtros por intervalo de datas e tipo de evento de segurança",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Filtre os Eventos",
        description:
          "Selecione o período para auditar alterações sensíveis de dados.",
        icon: Sliders,
      },
    ],
  },
  {
    route: "/admin/settings",
    title: "Configurações Gerais do Sistema",
    subtitle: "Parâmetros Globais da Plataforma",
    moduleName: "Administração",
    icon: Cog,
    description:
      "Painel de configurações gerais da aplicação Siplan HUB, incluindo chaves de integração, textos padrão de e-mail e políticas do sistema.",
    keyFeatures: [
      "Configuração de chaves de API e webhooks",
      "Parâmetros de expiração de sessão e segurança",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Ajuste os Parâmetros Globais",
        description: "Edite as opções desejadas e salve as configurações.",
        icon: Cog,
      },
    ],
  },
  {
    route: "/admin/vacations",
    title: "Gestão de Escala e Férias",
    subtitle: "Planejamento de Ausências e Férias da Equipe",
    moduleName: "Administração",
    icon: Calendar,
    description:
      "Controle centralizado de férias e ausências de qualquer colaborador ativo do Siplan HUB (Implantadores, Pós-Implantação, Líderes Técnicos SD, Infra, Conversão e CS/CX). Sincroniza em tempo real com a Timeline (/calendar), com o Radar de Cobertura & Risco e com o Simulador DTC em /admin/mapeamento.",
    keyFeatures: [
      "Suporte universal a todos os colaboradores ativos do HUB (mantendo compatibilidade integral dos implantadores no /calendar)",
      "Múltiplos períodos de férias independentes por colaborador com detecção de sobreposição",
      "Sinalização automática (🌴 Em Férias) no Simulador DTC, Radar de Risco, seletores de responsáveis e Briefing do Copiloto",
      "Visão agrupada por colaborador em cards com cálculo dinâmico de dias e atalhos rápidos",
      "Lista geral cronológica paginada com busca e filtros por status e implantador",
      "Sincronização 100% em tempo real com as raias da Timeline em /calendar",
      "Alerta e prevenção de conflito em novos agendamentos da Fase 1 (Treinamento & Acompanhamento)",
      "Detector em tempo real de sobreposição (overlap) de períodos no mesmo implantador",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Selecione o Implantador ou use a Visão por Cards",
        description:
          "Na aba 'Por Implantador', localize o card do colaborador desejado e clique em '+ Período' para cadastrar com o membro já pré-selecionado.",
        icon: Users,
      },
      {
        stepNumber: 2,
        title: "Defina o Intervalo e Observe a Duração",
        description:
          "Preencha as datas de início e término. A plataforma calcula automaticamente a duração em dias corridos e alerta caso haja sobreposição com outro período existente.",
        icon: Calendar,
      },
      {
        stepNumber: 3,
        title: "Confirme e Sincronize com o Calendário",
        description:
          "Ao salvar, o período entra imediatamente na escala do colaborador, plota na Timeline em /calendar e protege a agenda contra choques de alocação.",
        icon: Plus,
      },
    ],
    tips: [
      {
        title: "Fracionamento de Períodos",
        description:
          "Você pode fracionar as férias de um mesmo implantador em quantos períodos forem necessários (ex: 15 dias no meio do ano e recesso coletivo em dezembro).",
        variant: "tip",
      },
      {
        title: "Visão Geral Cronológica",
        description:
          "Caso precise consultar o histórico completo ordenado por data e com filtros por status, alterne para a aba 'Lista Geral Cronológica'.",
        variant: "info",
      },
    ],
  },
  {
    route: "/admin/storage",
    title: "Armazenamento & Storage Supabase",
    subtitle: "Monitoramento de Buckets e Arquivos",
    moduleName: "Administração",
    icon: Server,
    description:
      "Painel de monitoramento dos buckets de armazenamento de arquivos no Supabase Storage (anexos de projetos, acervo de base de conhecimento, manuais e comprovantes).",
    keyFeatures: [
      "Consumo de espaço por bucket de armazenamento",
      "Contagem de arquivos cadastrados e políticas de acesso",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Verifique o Espaço Ocupado",
        description:
          "Monitore a taxa de uso do armazenamento do banco e buckets.",
        icon: Server,
      },
    ],
  },
  {
    route: "/admin/infra",
    title: "Infraestrutura & Hardware",
    subtitle: "Monitoramento em Tempo Real de Servidores",
    moduleName: "Administração",
    icon: Cpu,
    description:
      "Painel de monitoramento do ambiente de servidores em tempo real. Exibe carga de vCPU (Compute Load), uso de memória RAM, operações de I/O de disco (GP3) e status dos nós workers (Codex / Ollama).",
    keyFeatures: [
      "Métricas de processamento vCPU Compute em tempo real",
      "Uso de memória RAM e taxa de hit no cache de dados",
      "Detalhamento de disco (Tabelas PostgreSQL, WAL e sistema)",
      "Status operacional dos nós de execução assíncrona IA (Codex / Ollama Worker)",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Monitore a Carga de CPU",
        description:
          "Acompanhe a ocupação de vCPU durante os horários de pico de uso.",
        icon: Cpu,
      },
      {
        stepNumber: 2,
        title: "Verifique os Workers Codex/Ollama",
        description:
          "Confira se os serviços de contingência e processamento IA estão operacionais.",
        icon: Server,
      },
    ],
    tips: [
      {
        title: "Autoscaling GP3",
        description:
          "O volume de disco possui Spend Cap configurado com redimensionamento dinâmico.",
        variant: "info",
      },
    ],
  },
  {
    route: "/admin/inactive-users",
    title: "Controle de Usuários Inativos",
    subtitle: "Gestão de Contas Desativadas",
    moduleName: "Administração",
    icon: UserX,
    description:
      "Lista de contas de usuários inativas ou desativadas do sistema. Permite reativar perfis ou auditar colaboradores desligados.",
    keyFeatures: [
      "Listagem de contas inativas com data de desativação",
      "Opção de reativação de conta de usuário",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Reative uma Conta",
        description:
          "Clique no botão de reativação se o colaborador retornar à equipe.",
        icon: CheckCircle2,
      },
    ],
  },
  {
    route: "/admin/copilot",
    title: "Permissões e Acessos ao Copilot",
    subtitle: "Configuração do Assistente de IA",
    moduleName: "Administração",
    icon: Bot,
    description:
      "Gerenciamento das permissões de uso do Copilot de IA por perfil de usuário. Define quais grupos têm autorização para realizar consultas ao assistente.",
    keyFeatures: [
      "Controle de acesso por papel de usuário (RBAC)",
      "Definição de limites de requisições diárias",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Habilite o Copilot por Perfil",
        description:
          "Marque as funções que possuem permissão de interagir com o assistente.",
        icon: Bot,
      },
    ],
  },
  {
    route: "/admin/copilot-usage",
    title: "Métricas de Consumo do Copilot",
    subtitle: "Relatório de Custos e Utilização de IA",
    moduleName: "Administração",
    icon: BarChart3,
    description:
      "Relatório gerencial de consumo de inteligência artificial: volume de requisições, total de tokens processados por modelo e custos acumulados.",
    keyFeatures: [
      "Gráfico de consumo de tokens por dia e por usuário",
      "Estimativa de custos operacionais com APIs de IA",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Consulte a Curva de Uso",
        description:
          "Verifique os horários e setores de maior consumo do Copilot.",
        icon: BarChart3,
      },
    ],
  },
  {
    route: "/admin/changelog",
    title: "Central de Novidades & Releases",
    subtitle: "Publicação de Comunicados e Notas de Versão",
    moduleName: "Administração",
    icon: Megaphone,
    description:
      "Gerenciamento e envio de anúncios de atualizações, melhorias, correções de erros e lançamento de novas telas com filtragem RBAC para a equipe.",
    keyFeatures: [
      "Publicação de comunicados no ícone de notificações do sistema",
      "Filtragem automática por permissão RBAC (o usuário só recebe o anúncio dos módulos permitidos)",
      "Vínculo de links de ação direta para navegar até a nova tela ou recurso",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Preencha os Dados da Novidade",
        description:
          "Informe o título, tipo de lançamento (funcionalidade, correção, melhoria ou tela) e a descrição do comunicado.",
        icon: Megaphone,
      },
      {
        stepNumber: 2,
        title: "Selecione o Módulo Alvo (RBAC)",
        description:
          "Escolha o módulo de destino para restringir o envio apenas aos usuários autorizados, ou selecione Global para todos.",
        icon: Shield,
      },
      {
        stepNumber: 3,
        title: "Publicar Notificação",
        description:
          "Ao clicar em Publicar Notificação, a mensagem será enviada instantaneamente para o sino de notificações dos usuários.",
        icon: Send,
      },
    ],
  },
  {
    route: "/admin/notifications",
    title: "Central de Gestão de Notificações",
    subtitle: "Monitoramento de Alertas e SLAs por Etapa",
    moduleName: "Administração",
    icon: BellRing,
    description:
      "Visão executiva e gerencial de todas as notificações operacionais do sistema, somada ao Motor Visual de Regras de Disparo para configurar dinamicamente quem recebe alertas no Sino e e-mails (TO/CC) por etapa e sistema.",
    keyFeatures: [
      "Aba 'Regras de Disparo (E-mail & Sino)': ative/pause eventos, configure papéis operacionais de Sino, E-mail TO/CC, filtro por sistema Orion e simule destinatários ao vivo",
      "Filtros de notificações por etapa do projeto (Infra, Aderência, Conversão, Ambiente, Fase 1 e Pós)",
      "Monitoramento de alertas críticos de SLA, conflitos de cronograma e reprovação de homologações",
      "Indicadores executivos com tempo médio de leitura (MTTR) e taxa de resolução de alertas",
      "Histórico estendido de até 90 dias com busca por cliente, equipe e responsável",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Filtre pela Etapa Desejada",
        description:
          "Utilize as abas do topo para alternar entre as etapas de implantação e isolar alertas de Ambiente, Conversão ou Infraestrutura.",
        icon: Filter,
      },
      {
        stepNumber: 2,
        title: "Monitore Alertas de SLA e Conflitos",
        description:
          "Identifique projetos com estagnação de dias úteis, reprovações de homologação ou handovers travados.",
        icon: AlertCircle,
      },
      {
        stepNumber: 3,
        title: "Acesse Diretamente o Projeto",
        description:
          "Clique no link do projeto para abrir a tela correspondente com o contexto da notificação pré-selecionado.",
        icon: CheckCircle2,
      },
    ],
  },
  {
    route: "/atualizacoes",
    title: "Orion Changelog",
    subtitle: "Central de novidades dos produtos Orion",
    moduleName: "Orion Changelog",
    icon: Megaphone,
    description:
      "Centraliza as novidades, melhorias, correções e avisos dos sistemas Orion TN, Orion PRO e Orion REG dentro do Siplan Hub.",
    keyFeatures: [
      "Atalhos para leitura e gestão de publicações",
      "Acesso controlado por permissões do perfil",
      "Experiência responsiva para desktop, celular e PWA",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Escolha uma Área",
        description:
          "Acesse a Central de Atualizações para consultar novidades ou a Gestão de Publicações para administrar conteúdo, quando seu perfil permitir.",
        icon: LayoutGrid,
      },
      {
        stepNumber: 2,
        title: "Consulte as Novidades",
        description:
          "Abra a área de leitura e filtre as publicações por sistema, versão e tipo.",
        icon: Search,
      },
    ],
  },
  {
    route: "/atualizacoes/inicio",
    title: "Orion Changelog",
    subtitle: "Novidades, melhorias e correções por produto",
    moduleName: "Orion Changelog",
    icon: Megaphone,
    description:
      "Apresenta as publicações disponíveis dos produtos Orion, com filtros, leitura detalhada e recursos de engajamento.",
    keyFeatures: [
      "Filtros por Orion TN, Orion PRO, Orion REG, versão e tipo",
      "Marcação de publicações lidas e não lidas",
      "Reações, compartilhamento e envio de sugestões",
      "Visualização ampliada de imagens",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Selecione o Produto",
        description:
          "Use os filtros no topo para escolher o sistema e restringir as versões ou os tipos de publicação.",
        icon: Filter,
      },
      {
        stepNumber: 2,
        title: "Abra uma Publicação",
        description:
          "Selecione um card para ler o conteúdo completo, consultar detalhes e ampliar imagens.",
        icon: Eye,
      },
      {
        stepNumber: 3,
        title: "Registre sua Opinião",
        description:
          "Use as reações disponíveis ou envie uma sugestão para contribuir com a evolução dos produtos.",
        icon: MessageSquare,
      },
    ],
  },
  {
    route: "/atualizacoes/gestao",
    title: "Gestão do Orion Changelog",
    subtitle: "Produção e acompanhamento das atualizações",
    moduleName: "Orion Changelog",
    icon: Settings2,
    description:
      "Permite criar versões e publicações, salvar rascunhos, agendar ou publicar conteúdo e acompanhar resultados.",
    keyFeatures: [
      "Editor rico com imagens otimizadas no Storage",
      "Rascunhos, agendamento, publicação e arquivamento",
      "Indicadores de leitura, reações, compartilhamentos e sugestões",
      "Ações de criação, edição e exclusão protegidas por RBAC",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Cadastre a Versão",
        description:
          "Selecione o produto Orion e informe a versão que receberá as publicações.",
        icon: Plus,
      },
      {
        stepNumber: 2,
        title: "Prepare o Conteúdo",
        description:
          "Crie ou edite a publicação, preencha os detalhes e adicione imagens quando necessário.",
        icon: FileEdit,
      },
      {
        stepNumber: 3,
        title: "Publique ou Agende",
        description:
          "Salve como rascunho, publique imediatamente ou defina uma data futura conforme as permissões do seu perfil.",
        icon: Send,
      },
    ],
    tips: [
      {
        title: "Permissões independentes",
        description:
          "Os botões de criar, editar e excluir só aparecem quando a ação correspondente está liberada para o perfil.",
        variant: "info",
      },
    ],
  },
];

/**
 * Localiza as informações de ajuda adequadas para a rota atual (com tratamento refinado de rotas dinâmicas).
 */
export function getPageHelp(pathname: string): PageHelpInfo {
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";

  // 1. Busca por correspondência exata
  const exactMatch = pageHelpData.find((item) => item.route === normalizedPath);
  if (exactMatch) return exactMatch;

  // 2. Busca por prefixo para rotas dinâmicas (ex: /cs-cx/cartorios/123 -> /cs-cx/cartorios)
  const sortedMatches = [...pageHelpData]
    .filter(
      (item) =>
        item.route !== "/" &&
        (normalizedPath === item.route ||
          normalizedPath.startsWith(item.route + "/") ||
          normalizedPath.startsWith(item.route + "?")),
    )
    .sort((a, b) => b.route.length - a.route.length);

  if (sortedMatches.length > 0) {
    return sortedMatches[0];
  }

  // 3. Fallback inteligente quando a rota não possui cadastro explícito
  const segments = normalizedPath.split("/").filter(Boolean);
  const rawModuleName = segments[0]
    ? segments[0].toUpperCase().replace("-", " ")
    : "Siplan HUB";

  return {
    route: normalizedPath,
    title: `Central de Ajuda - ${rawModuleName}`,
    subtitle: `Página atual: ${normalizedPath}`,
    moduleName: rawModuleName,
    icon: HelpCircle,
    description:
      `Você está navegando na área de ${rawModuleName}. Esta tela foi desenvolvida para apoiar as operações e fluxos de gestão de cartórios no Siplan HUB.`,
    keyFeatures: [
      "Navegação integrada com permissões RBAC",
      "Sincronização de dados em tempo real via Supabase",
      "Controles interativos e relatórios operacionais",
    ],
    steps: [
      {
        stepNumber: 1,
        title: "Explore os Recursos da Tela",
        description:
          "Utilize a barra de ferramentas superior e os botões de ação para operar a funcionalidade atual.",
        icon: LayoutGrid,
      },
      {
        stepNumber: 2,
        title: "Filtros e Consultas",
        description:
          "Aplique os filtros disponíveis no topo ou campo de busca para localizar registros específicos.",
        icon: Sliders,
      },
      {
        stepNumber: 3,
        title: "Suporte e Dúvidas",
        description:
          "Para apoio adicional ou permissões de acesso nesta tela, consulte o Administrador ou equipe de TI.",
        icon: LifeBuoy,
      },
    ],
    tips: [
      {
        title: "Acesso por Perfil",
        description:
          "Os botões e formulários desta tela variam de acordo com as permissões atribuídas ao seu usuário.",
        variant: "info",
      },
    ],
  };
}
