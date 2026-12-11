import {
  Activity,
  AlertCircle,
  BarChart3,
  BellRing,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  Calendar,
  ClipboardList,
  Clock3,
  Cog,
  Columns3,
  Contact,
  Cpu,
  Database,
  FileCheck,
  FileEdit,
  FileText,
  FolderClosed,
  FolderKanban,
  HardDrive,
  Headset,
  History,
  Home,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  Link2,
  ListChecks,
  ListTodo,
  MapPin,
  Megaphone,
  Network,
  Newspaper,
  PackageCheck,
  Palmtree,
  Rocket,
  ServerCog,
  Settings2,
  Shield,
  Sparkles,
  Star,
  UserMinus,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type SidebarDomainAccent =
  | "crimson"
  | "blue"
  | "amber"
  | "emerald"
  | "indigo"
  | "violet"
  | "slate";

export interface SidebarItemBadge {
  text: string;
  tone: "danger" | "ai" | "soon";
}

export interface SidebarLeafItem {
  title: string;
  fullTitle?: string;
  path: string;
  icon: LucideIcon;
  description: string;
  keywords: string;
  permissionKey?: string;
  fallbackPermissionKeys?: string[];
  modulePermissionKey?: string;
  authOnly?: boolean;
  requiresCopilot?: boolean;
  isOverview?: boolean;
  featured?: boolean;
  badge?: SidebarItemBadge;
  matchPrefixes?: string[];
  excludePrefixes?: string[];
}

export interface SidebarTreeGroup {
  isGroup: true;
  groupId: string;
  title: string;
  icon: LucideIcon;
  children: SidebarLeafItem[];
}

export type SidebarEntry = SidebarLeafItem | SidebarTreeGroup;

export interface SidebarSection {
  id: string;
  title: string;
  items: SidebarEntry[];
}

export interface SidebarDomain {
  id: string;
  title: string;
  shortTitle: string;
  icon: LucideIcon;
  accent: SidebarDomainAccent;
  isAdminDomain?: boolean;
  sections: SidebarSection[];
}

export interface AdminNavItemDef {
  href: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  resource: string;
  description: string;
  keywords: string;
}

export interface AdminNavGroupDef {
  id: string;
  title: string;
  items: AdminNavItemDef[];
}

export const ADMIN_NAV_GROUPS: AdminNavGroupDef[] = [
  {
    id: "adm-overview",
    title: "Visão Geral",
    items: [
      {
        href: "/admin",
        label: "Dashboard",
        shortLabel: "Dashboard Admin",
        icon: LayoutDashboard,
        resource: "admin_dashboard",
        description: "Resumo executivo de usuários ativos, integridade e governança do HUB.",
        keywords: "admin dashboard painel administrativo",
      },
    ],
  },
  {
    id: "adm-pessoas",
    title: "Pessoas & Acesso",
    items: [
      {
        href: "/admin/users",
        label: "Usuários",
        shortLabel: "Usuários",
        icon: Users,
        resource: "users",
        description: "Gestão de contas, convites, times e status dos colaboradores.",
        keywords: "usuarios contas colaboradores",
      },
      {
        href: "/admin/roles",
        label: "Perfis de Acesso",
        shortLabel: "Perfis de Acesso",
        icon: Shield,
        resource: "roles",
        description: "Matriz RBAC completa de papéis e permissões granulares por recurso.",
        keywords: "perfis acesso rbac permissoes roles",
      },
      {
        href: "/admin/mapeamento",
        label: "Mapeamento Operacional",
        shortLabel: "Mapeamento Op.",
        icon: Network,
        resource: "operational_mapping",
        description: "Vínculo de analistas, papéis operacionais e especialidades Orion/Legados.",
        keywords: "mapeamento operacional especialistas sistemas",
      },
      {
        href: "/admin/teams-config",
        label: "Configurações do Time",
        shortLabel: "Config. do Time",
        icon: Settings2,
        resource: "teams",
        description: "Cadastro e organização de equipes e áreas da empresa.",
        keywords: "times equipes areas configuracoes",
      },
      {
        href: "/admin/inactive-users",
        label: "Usuários Inativos",
        shortLabel: "Usuários Inativos",
        icon: UserMinus,
        resource: "inactive_users",
        description: "Auditoria e reativação de contas desligadas ou inativas.",
        keywords: "usuarios inativos desligados",
      },
      {
        href: "/admin/vacations",
        label: "Férias",
        shortLabel: "Férias",
        icon: Palmtree,
        resource: "vacations",
        description: "Gestão centralizada de férias refletida no Calendário e Agenda dos Analistas.",
        keywords: "ferias folgas escala rh",
      },
    ],
  },
  {
    id: "adm-ia",
    title: "Copiloto IA",
    items: [
      {
        href: "/admin/copilot",
        label: "Copiloto",
        shortLabel: "Config. Copiloto",
        icon: Sparkles,
        resource: "copilot_admin",
        description: "Habilitação de usuários, cotas e parâmetros do Copiloto.",
        keywords: "admin copilot configuracao ia",
      },
      {
        href: "/admin/copilot-usage",
        label: "Uso do Copiloto",
        shortLabel: "Uso do Copiloto",
        icon: BarChart3,
        resource: "copilot_usage",
        description: "Telemetria de consumo, sessões e adoção do Copiloto por equipe.",
        keywords: "uso copilot consumo telemetria",
      },
    ],
  },
  {
    id: "adm-plataforma",
    title: "Plataforma & Avisos",
    items: [
      {
        href: "/admin/settings",
        label: "Saúde dos Projetos",
        shortLabel: "Saúde Projetos",
        icon: Activity,
        resource: "settings",
        description: "Regras de cálculo do Health Score, alertas e parâmetros globais.",
        keywords: "saude projetos health score settings",
      },
      {
        href: "/admin/storage",
        label: "Armazenamento",
        shortLabel: "Armazenamento",
        icon: HardDrive,
        resource: "storage",
        description: "Monitoramento de buckets, anexos e uso de storage no Supabase.",
        keywords: "armazenamento storage arquivos buckets",
      },
      {
        href: "/admin/infra",
        label: "Infra & Hardware",
        shortLabel: "Infra & Hardware",
        icon: Cpu,
        resource: "infra_hardware",
        description: "Parâmetros e requisitos técnicos de hardware para coleta de infraestrutura.",
        keywords: "infra hardware requisitos servidor",
      },
      {
        href: "/admin/audit",
        label: "Logs",
        shortLabel: "Logs Auditoria",
        icon: History,
        resource: "audit_logs",
        description: "Trilha completa de atividades, acessos e alterações críticas do sistema.",
        keywords: "logs auditoria historico seguranca",
      },
      {
        href: "/admin/changelog",
        label: "Central de Novidades",
        shortLabel: "Central Novidades",
        icon: Megaphone,
        resource: "admin_changelog",
        description: "Gestão de avisos de release e novidades exibidas no sino do HUB.",
        keywords: "novidades changelog release avisos",
      },
      {
        href: "/admin/notifications",
        label: "Gestão de Notificações",
        shortLabel: "Notificações",
        icon: BellRing,
        resource: "admin_notifications",
        description: "Disparo e gerenciamento de notificações operacionais e comunicados.",
        keywords: "notificacoes alertas comunicados sino",
      },
    ],
  },
];

function adminItemToLeaf(item: AdminNavItemDef, isOverview = false): SidebarLeafItem {
  return {
    title: item.shortLabel,
    fullTitle: item.label,
    path: item.href,
    icon: item.icon,
    description: item.description,
    keywords: item.keywords,
    permissionKey: item.resource,
    isOverview,
  };
}

export const SIDEBAR_DOMAINS: SidebarDomain[] = [
  {
    id: "workspace",
    title: "Início",
    shortTitle: "Início",
    icon: Home,
    accent: "crimson",
    sections: [
      {
        id: "quick",
        title: "Acesso Rápido",
        items: [
          {
            title: "Início",
            path: "/",
            icon: Home,
            description: "Central inicial do Siplan HUB com busca global, KPIs e módulos.",
            keywords: "home inicio portal hub",
            authOnly: true,
          },
          {
            title: "Agenda Analistas",
            fullTitle: "Agenda dos Analistas",
            path: "/agenda-analistas",
            icon: Calendar,
            description: "Alocações, implantações e agenda unificada da equipe.",
            keywords: "agenda analistas alocacao ferias campo escala",
            permissionKey: "calendar_analysts",
            fallbackPermissionKeys: ["menu_calendario"],
            featured: true,
            badge: { text: "Equipe", tone: "danger" },
          },
          {
            title: "Meu Dia",
            path: "/meu-dia",
            icon: ListTodo,
            description: "Prioridades, agenda integrada e widgets personalizados.",
            keywords: "meu dia prioridades tarefas rotina central trabalho",
            permissionKey: "work_center",
          },
          {
            title: "Meu Quadro",
            path: "/meu-dia/quadro",
            icon: Columns3,
            description: "Kanban pessoal privado integrado à sua agenda.",
            keywords: "quadro kanban pessoal board meu dia",
            modulePermissionKey: "work_center",
            permissionKey: "work_board",
          },
        ],
      },
    ],
  },
  {
    id: "implantacao",
    title: "Implantação",
    shortTitle: "Implantação",
    icon: Layers,
    accent: "crimson",
    sections: [
      {
        id: "imp-gestao",
        title: "Gestão & Cronograma",
        items: [
          {
            isGroup: true,
            groupId: "grp-projetos",
            title: "Projetos & Agenda",
            icon: FolderKanban,
            children: [
              {
                title: "Visão Geral",
                fullTitle: "Visão Geral Implantação",
                path: "/implantacao",
                icon: LayoutDashboard,
                description: "Central do módulo de Implantação com atalhos para carteira e entregas.",
                keywords: "implantacao overview central",
                modulePermissionKey: "menu_implantacao",
                isOverview: true,
              },
              {
                title: "Gerenciar Projetos",
                path: "/projects",
                icon: FolderKanban,
                description: "Lista e acompanhamento de projetos ativos V2 e estágios.",
                keywords: "projetos carteira etapas estagios cartorio",
                modulePermissionKey: "menu_implantacao",
                permissionKey: "projects",
                matchPrefixes: ["/projects/"],
              },
              {
                title: "Calendário Projetos",
                fullTitle: "Calendário de Projetos",
                path: "/calendar",
                icon: Calendar,
                description: "Cronograma Gantt anual de atividades, Fases 1/2 e prazos.",
                keywords: "calendario gantt cronograma fase 1 fase 2",
                modulePermissionKey: "menu_implantacao",
                permissionKey: "calendar_projects",
              },
              {
                title: "Próx. Implantações",
                path: "/deployments",
                icon: Rocket,
                description: "Planejamento de futuras instalações e Implantações.",
                keywords: "proximas implantacoes planejamento agenda",
                modulePermissionKey: "menu_implantacao",
                permissionKey: "deployments_next",
              },
              {
                title: "Últimas Implantações",
                path: "/deployments/latest",
                icon: History,
                description: "Histórico de instalações concluídas.",
                keywords: "ultimas implantacoes historico concluidas",
                modulePermissionKey: "menu_implantacao",
                permissionKey: "deployments_latest",
              },
            ],
          },
        ],
      },
      {
        id: "imp-infra",
        title: "Preparação & Infra",
        items: [
          {
            title: "Config. Ambiente",
            path: "/deployments/environment-config",
            icon: ServerCog,
            description: "Kanban e esteira de preparação de ambientes de implantação.",
            keywords: "ambiente infra servidor preparacao etapa 4",
            modulePermissionKey: "menu_implantacao",
            permissionKey: "environment_config",
          },
          {
            title: "Produtos Secundários",
            path: "/deployments/secondary-products",
            icon: PackageCheck,
            description: "Esteira de produtos complementares vinculados às implantações.",
            keywords: "produtos secundarios lcw sga coh ged",
            modulePermissionKey: "menu_implantacao",
            permissionKey: "secondary_products",
          },
        ],
      },
      {
        id: "imp-campo",
        title: "Campo & Implantadores",
        items: [
          {
            isGroup: true,
            groupId: "grp-implantadores",
            title: "Implantadores",
            icon: Users,
            children: [
              {
                title: "Visão Geral",
                fullTitle: "Visão Geral Implantadores",
                path: "/implantadores",
                icon: LayoutDashboard,
                description: "Central de ferramentas de campo, aderência e transição.",
                keywords: "implantadores overview campo",
                modulePermissionKey: "menu_implantadores",
                isOverview: true,
              },
              {
                title: "Editor de Aderência",
                path: "/implantadores/aderencia",
                icon: FileEdit,
                description: "Formulários e checklists de aderência (Etapa 2).",
                keywords: "aderencia formulario checklist etapa 2",
                modulePermissionKey: "menu_implantadores",
                permissionKey: "implantadores_aderencia",
                matchPrefixes: ["/implantadores/aderencia/"],
                excludePrefixes: ["/implantadores/aderencia/finalizadas"],
              },
              {
                title: "Aderências Finalizadas",
                path: "/implantadores/aderencia/finalizadas",
                icon: FileCheck,
                description: "Listagem de checklists de aderência concluídos.",
                keywords: "aderencias finalizadas concluidas",
                modulePermissionKey: "menu_implantadores",
                permissionKey: "implantadores_aderencia_finalizadas",
              },
              {
                title: "Homologação",
                fullTitle: "Homologação de Conversões",
                path: "/implantadores/homologation",
                icon: ClipboardList,
                description: "Validação de conversões, inconsistências e aprovação de etapas.",
                keywords: "homologacao conversao inconsistencias aceite etapa 3",
                modulePermissionKey: "menu_implantadores",
                permissionKey: "conversion_homologation",
              },
              {
                title: "Doc. de Transição",
                fullTitle: "Documento de Transição",
                path: "/implantadores/transicao",
                icon: FileText,
                description: "Passagem de bastão (DTC) para a equipe de suporte e pós.",
                keywords: "dtc documento transicao passagem bastao",
                modulePermissionKey: "menu_implantadores",
                permissionKey: "implantadores_transicao",
              },
              {
                title: "Treinamento",
                fullTitle: "Roteiro de Treinamento",
                path: "/implantadores/treinamento",
                icon: BookOpen,
                description: "Material de capacitação e treinamentos.",
                keywords: "treinamento roteiro capacitacao",
                modulePermissionKey: "menu_implantadores",
                permissionKey: "implantadores_treinamento",
                badge: { text: "Em breve", tone: "soon" },
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "conversao_tn",
    title: "Conversão & TN",
    shortTitle: "Conversão",
    icon: Database,
    accent: "blue",
    sections: [
      {
        id: "conv-dados",
        title: "Conversão de Dados",
        items: [
          {
            isGroup: true,
            groupId: "grp-conversao",
            title: "Conversão",
            icon: Database,
            children: [
              {
                title: "Visão Geral",
                fullTitle: "Visão Geral Conversão",
                path: "/conversion",
                icon: LayoutDashboard,
                description: "Central de migração de dados e motores de conversão.",
                keywords: "conversao overview migracao",
                modulePermissionKey: "menu_conversao",
                isOverview: true,
              },
              {
                title: "Gestão de Atividades",
                path: "/conversion/atividades",
                icon: Home,
                description: "Controle da fila e tarefas de conversão de dados.",
                keywords: "fila conversao atividades migracao base",
                modulePermissionKey: "menu_conversao",
                permissionKey: "conversion_home",
              },
              {
                title: "Motores",
                path: "/conversion/engines",
                icon: Cog,
                description: "Configuração de scripts de migração por sistema legado.",
                keywords: "motores scripts sql python legado",
                modulePermissionKey: "menu_conversao",
                permissionKey: "conversion_engines",
              },
            ],
          },
        ],
      },
      {
        id: "conv-oriontn",
        title: "Modelos Orion TN",
        items: [
          {
            isGroup: true,
            groupId: "grp-oriontn",
            title: "Editor OrionTN",
            icon: FileText,
            children: [
              {
                title: "Visão Geral",
                fullTitle: "Visão Geral Modelos Editor OrionTN",
                path: "/orion-tn-models",
                icon: LayoutDashboard,
                description: "Central de modelos e templates OrionTN.",
                keywords: "modelos orion tn overview",
                modulePermissionKey: "menu_orion",
                isOverview: true,
              },
              {
                title: "Dashboard Modelos",
                path: "/orion-tn-models/dashboard",
                icon: BarChart3,
                description: "Métricas e overview da central de modelos.",
                keywords: "modelos dashboard metricas tn",
                modulePermissionKey: "menu_orion",
                permissionKey: "orion_dashboard",
              },
              {
                title: "Projetos OrionTN",
                fullTitle: "Gerenciar Projetos OrionTN",
                path: "/orion-tn-models/projects",
                icon: FolderClosed,
                description: "Templates específicos por projeto Orion TN.",
                keywords: "projetos modelos templates tn",
                modulePermissionKey: "menu_orion",
                permissionKey: "orion_projects",
              },
              {
                title: "Editor de Modelos",
                path: "/orion-tn-models/editor",
                icon: FileText,
                description: "Criador e editor avançado de JSON e minutas.",
                keywords: "editor json minutas templates tn",
                modulePermissionKey: "menu_orion",
                permissionKey: "orion_editor",
                matchPrefixes: ["/orion-tn-models/editor/"],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "relacionamento",
    title: "Comercial & CS",
    shortTitle: "Comercial",
    icon: Briefcase,
    accent: "amber",
    sections: [
      {
        id: "rel-comercial",
        title: "Pré-Venda & Cartórios",
        items: [
          {
            isGroup: true,
            groupId: "grp-comercial",
            title: "Comercial",
            icon: Briefcase,
            children: [
              {
                title: "Visão Geral",
                fullTitle: "Visão Geral Comercial",
                path: "/commercial",
                icon: LayoutDashboard,
                description: "Central CRM, vendas e gerenciamento de clientes.",
                keywords: "comercial crm vendas overview",
                modulePermissionKey: "menu_comercial",
                isOverview: true,
              },
              {
                title: "Painel de Clientes",
                path: "/commercial/customers",
                icon: Users,
                description: "Visão 360 do relacionamento com clientes.",
                keywords: "clientes cartorios painel crm",
                modulePermissionKey: "menu_comercial",
                permissionKey: "commercial_customers",
                matchPrefixes: ["/commercial/client/"],
              },
              {
                title: "Bloqueios",
                path: "/commercial/blockers",
                icon: AlertCircle,
                description: "Gestão de impeditivos comerciais.",
                keywords: "bloqueios impeditivos travas comercial",
                modulePermissionKey: "menu_comercial",
                permissionKey: "commercial_blockers",
              },
              {
                title: "Contatos",
                fullTitle: "Contatos Comerciais",
                path: "/commercial/contacts",
                icon: Contact,
                description: "Registro de interações comerciais.",
                keywords: "contatos comercial interacoes",
                modulePermissionKey: "menu_comercial",
                permissionKey: "commercial_contacts",
              },
              {
                title: "Checklist Cliente",
                fullTitle: "Checklist do Cliente",
                path: "/commercial/checklists",
                icon: ClipboardList,
                description: "Status do checklist comercial dos clientes.",
                keywords: "checklist cliente comercial pre-venda",
                modulePermissionKey: "menu_comercial",
                permissionKey: "commercial_checklists",
                matchPrefixes: ["/commercial/checklists/"],
              },
              {
                title: "Priorização Comercial",
                path: "/commercial/priorizacao",
                icon: ListChecks,
                description: "Fila priorizada em 5 faróis e sincronização do backlog Orion.",
                keywords: "priorizacao backlog comercial orion farol planilha acordo",
                modulePermissionKey: "menu_comercial",
                permissionKey: "commercial_prioritization",
              },
            ],
          },
        ],
      },
      {
        id: "rel-cscx-op",
        title: "CS/CX — Operação",
        items: [
          {
            isGroup: true,
            groupId: "grp-cscx-op",
            title: "Operação CS/CX",
            icon: Headset,
            children: [
              {
                title: "Visão Geral",
                fullTitle: "Visão Geral CS/CX",
                path: "/cs-cx",
                icon: LayoutDashboard,
                description: "Indicadores e atalhos da operação de CS/CX.",
                keywords: "cs cx customer success overview",
                modulePermissionKey: "menu_cs_cx",
                permissionKey: "cs_cx_home",
              },
              {
                title: "Solicitações",
                path: "/cs-cx/registros",
                icon: ClipboardList,
                description: "Registros, solicitações e quadro Kanban.",
                keywords: "solicitacoes registros kanban cs cx",
                modulePermissionKey: "menu_cs_cx",
                permissionKey: "cs_cx_registros",
              },
              {
                title: "Cartórios",
                path: "/cs-cx/cartorios",
                icon: Building2,
                description: "Cadastro e histórico dos cartórios.",
                keywords: "cartorios base cadastro cs cx",
                modulePermissionKey: "menu_cs_cx",
                permissionKey: "cs_cx_cartorios",
              },
              {
                title: "Contatos CS",
                fullTitle: "Contatos CS/CX",
                path: "/cs-cx/contatos",
                icon: Contact,
                description: "Interações e contatos dos clientes.",
                keywords: "contatos cs cx clientes",
                modulePermissionKey: "menu_cs_cx",
                permissionKey: "cs_cx_contatos",
              },
              {
                title: "Agendamentos",
                path: "/cs-cx/agendamentos",
                icon: Calendar,
                description: "Agenda, calendário e compromissos de CS/CX.",
                keywords: "agendamentos agenda cs cx",
                modulePermissionKey: "menu_cs_cx",
                permissionKey: "cs_cx_agendamentos",
              },
            ],
          },
        ],
      },
      {
        id: "rel-cscx-exp",
        title: "CS/CX — Experiência",
        items: [
          {
            isGroup: true,
            groupId: "grp-cscx-exp",
            title: "Experiência & NPS",
            icon: Star,
            children: [
              {
                title: "Rotinas",
                path: "/cs-cx/rotinas",
                icon: ListChecks,
                description: "Modelos, aplicações e análises de rotinas.",
                keywords: "rotinas diagnosticos cs cx",
                modulePermissionKey: "menu_cs_cx",
                permissionKey: "cs_cx_rotinas",
              },
              {
                title: "Visitas",
                path: "/cs-cx/visitas",
                icon: MapPin,
                description: "Visitas, checklists e pendências.",
                keywords: "visitas presenciais checklist cs cx",
                modulePermissionKey: "menu_cs_cx",
                permissionKey: "cs_cx_visitas",
              },
              {
                title: "NPS",
                path: "/cs-cx/nps",
                icon: Star,
                description: "Pesquisas, histórico e indicadores NPS.",
                keywords: "nps satisfacao pesquisa nota",
                modulePermissionKey: "menu_cs_cx",
                permissionKey: "cs_cx_nps",
              },
              {
                title: "Relatórios CS",
                fullTitle: "Relatórios CS/CX",
                path: "/cs-cx/relatorios",
                icon: BarChart3,
                description: "Indicadores e exportações da área de CS/CX.",
                keywords: "relatorios cs cx indicadores",
                modulePermissionKey: "menu_cs_cx",
                permissionKey: "cs_cx_reports",
              },
              {
                title: "Administração CS",
                fullTitle: "Administração CS/CX",
                path: "/cs-cx/admin",
                icon: Settings2,
                description: "Configurações e cadastros do módulo CS/CX.",
                keywords: "administracao configuracoes cs cx",
                modulePermissionKey: "menu_cs_cx",
                permissionKey: "cs_cx_admin",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "suporte",
    title: "Suporte & Pós",
    shortTitle: "Suporte",
    icon: LifeBuoy,
    accent: "emerald",
    sections: [
      {
        id: "sup-sd",
        title: "Service Desk (SD)",
        items: [
          {
            isGroup: true,
            groupId: "grp-sd",
            title: "Service Desk",
            icon: LifeBuoy,
            children: [
              {
                title: "Visão Geral",
                fullTitle: "Visão Geral SD",
                path: "/sd",
                icon: LayoutGrid,
                description: "Central de soluções técnicas e gestão das horas do suporte.",
                keywords: "sd service desk suporte overview",
                modulePermissionKey: "menu_sd",
                isOverview: true,
              },
              {
                title: "Soluções Técnicas",
                fullTitle: "Soluções",
                path: "/sd/solucoes",
                icon: BookOpen,
                description: "Busca e cadastro de soluções técnicas.",
                keywords: "solucoes base tecnica sd diagnostico",
                modulePermissionKey: "menu_sd",
                permissionKey: "sd_solutions",
              },
              {
                title: "Gestão de Horas",
                fullTitle: "Gerenciamento de horas",
                path: "/sd/horas",
                icon: Clock3,
                description: "Lançamentos diários e resumo semanal pessoal.",
                keywords: "horas apontamento sd banco",
                modulePermissionKey: "menu_sd",
                permissionKey: "sd_time_entries",
              },
              {
                title: "Consulta de Horas",
                fullTitle: "Consulta de horas",
                path: "/sd/consulta-horas",
                icon: BarChart3,
                description: "Indicadores e lançamentos consolidados da equipe.",
                keywords: "consulta horas gerencial equipe sd",
                modulePermissionKey: "menu_sd",
                permissionKey: "sd_time_management",
              },
              {
                title: "BI de Atendimento",
                path: "/sd/bi-atendimento",
                icon: BarChart3,
                description: "Análise de performance, chamados, equipes e tipos de atendimento.",
                keywords: "bi atendimento performance sla sd",
                modulePermissionKey: "menu_sd",
                permissionKey: "sd_attendance_bi",
              },
              {
                title: "Encerramentos",
                path: "/sd/encerramentos",
                icon: FileCheck,
                description: "Chamados fechados por analista, produto, cliente e período.",
                keywords: "encerramentos fechados ellevo analista sd",
                modulePermissionKey: "menu_sd",
                permissionKey: "sd_closures",
              },
            ],
          },
        ],
      },
      {
        id: "sup-pos",
        title: "Pós-Implantação & 0800",
        items: [
          {
            title: "Panorama Pós",
            fullTitle: "Panorama Pós-Implantação",
            path: "/dashboard/pos-implantacao",
            icon: Headset,
            description: "Chamados 0800 dos pós EM ANDAMENTO por produto, tema e recorrência.",
            keywords: "panorama pos implantacao 0800 whatsapp 10 dias",
            modulePermissionKey: "dashboard",
            permissionKey: "pos_panorama",
          },
          {
            title: "Panorama Geral",
            path: "/dashboard/pos-panorama-geral",
            icon: History,
            description: "Histórico completo dos pós (em andamento + finalizados).",
            keywords: "panorama geral historico pos",
            modulePermissionKey: "dashboard",
            permissionKey: "pos_panorama_geral",
          },
          {
            title: "Consultar Chamados",
            path: "/deployments/tickets",
            icon: ClipboardList,
            description: "Busca de chamados 0800 por cliente, período e produto.",
            keywords: "chamados 0800 ellevo tickets consulta",
            modulePermissionKey: "dashboard",
            permissionKey: "chamados_query",
          },
          {
            title: "Chamados Legado",
            fullTitle: "Chamados (Legado)",
            path: "/deployments/tickets-legacy",
            icon: ClipboardList,
            description: "Busca de chamados Ellevo das famílias Control-M, Global e Siplan.",
            keywords: "chamados legado control-m global siplan ellevo",
            modulePermissionKey: "dashboard",
            permissionKey: "chamados_legacy_query",
          },
        ],
      },
    ],
  },
  {
    id: "inteligencia",
    title: "BI & Novidades",
    shortTitle: "BI & News",
    icon: BarChart3,
    accent: "indigo",
    sections: [
      {
        id: "bi-exec",
        title: "Dashboard & Relatórios",
        items: [
          {
            title: "Visão Geral",
            fullTitle: "Visão Geral Dashboard",
            path: "/dashboard",
            icon: LayoutGrid,
            description: "Visão geral e indicadores principais dos projetos.",
            keywords: "dashboard overview indicadores",
            modulePermissionKey: "dashboard",
            isOverview: true,
          },
          {
            title: "Indicadores",
            fullTitle: "Dashboard — Painel de Indicadores",
            path: "/dashboard/indicadores",
            icon: BarChart3,
            description: "Métricas e status dos projetos.",
            keywords: "indicadores health score metricas bi dashboard",
            modulePermissionKey: "dashboard",
            permissionKey: "dashboard_view",
          },
          {
            title: "Quadro Kanban",
            path: "/dashboard/kanban",
            icon: LayoutDashboard,
            description: "Acompanhamento visual do fluxo de projetos.",
            keywords: "kanban fluxo visual etapas",
            modulePermissionKey: "dashboard",
            permissionKey: "kanban",
          },
          {
            title: "Relatórios PDF",
            fullTitle: "Relatórios",
            path: "/reports",
            icon: FileText,
            description: "Análise de dados, relatórios executivos PDF e performance.",
            keywords: "relatorios pdf executivo diretoria infra",
            modulePermissionKey: "menu_implantacao",
            permissionKey: "reports",
          },
        ],
      },
      {
        id: "bi-changelog",
        title: "Orion Changelog",
        items: [
          {
            isGroup: true,
            groupId: "grp-changelog",
            title: "Atualizações Orion",
            icon: Newspaper,
            children: [
              {
                title: "Visão Geral",
                fullTitle: "Visão Geral Orion Changelog",
                path: "/atualizacoes",
                icon: LayoutDashboard,
                description: "Novidades, melhorias, correções e avisos dos sistemas Orion.",
                keywords: "changelog atualizacoes novidades orion",
                modulePermissionKey: "menu_atualizacoes",
                isOverview: true,
              },
              {
                title: "Central Atualizações",
                fullTitle: "Central de Atualizações",
                path: "/atualizacoes/inicio",
                icon: Newspaper,
                description: "Publicações por sistema, versão e tipo de atualização.",
                keywords: "central atualizacoes versoes release notes",
                modulePermissionKey: "menu_atualizacoes",
                permissionKey: "orion_updates",
                matchPrefixes: ["/atualizacoes/"],
                excludePrefixes: ["/atualizacoes/gestao"],
              },
              {
                title: "Gestão Publicações",
                fullTitle: "Gestão de Publicações",
                path: "/atualizacoes/gestao",
                icon: Settings2,
                description: "Criação, agendamento e acompanhamento das publicações.",
                keywords: "gestao publicacoes changelog editorial",
                modulePermissionKey: "menu_atualizacoes",
                permissionKey: "orion_updates_management",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "ia",
    title: "IA & Base",
    shortTitle: "IA & Base",
    icon: Sparkles,
    accent: "violet",
    sections: [
      {
        id: "ia-copiloto",
        title: "Copiloto",
        items: [
          {
            title: "Copiloto Operacional",
            path: "/copilot",
            icon: Sparkles,
            description: "Assistente de IA conectado aos dados operacionais do HUB.",
            keywords: "copiloto ia chat assistente operacional",
            requiresCopilot: true,
            badge: { text: "IA", tone: "ai" },
          },
        ],
      },
      {
        id: "ia-assistentes",
        title: "Assistentes & RAG",
        items: [
          {
            isGroup: true,
            groupId: "grp-assistentes",
            title: "Assistentes IA",
            icon: Bot,
            children: [
              {
                title: "Visão Geral",
                fullTitle: "Visão Geral Assistentes",
                path: "/assistentes",
                icon: Bot,
                description: "Base de conhecimento e configurações de assistentes IA.",
                keywords: "assistentes ia overview rag",
                modulePermissionKey: "menu_assistentes",
                isOverview: true,
              },
              {
                title: "Base Orion TN",
                fullTitle: "Base de Conhecimento Orion TN",
                path: "/assistentes/conhecimento",
                icon: BookOpen,
                description: "Revisão e atualização de tutoriais do Orion TN.",
                keywords: "base conhecimento rag tutoriais vector orion tn",
                modulePermissionKey: "menu_assistentes",
                permissionKey: "assistants_knowledge",
                matchPrefixes: [
                  "/assistentes/conhecimento/",
                  "/assistentes/base-conhecimento",
                ],
              },
              {
                title: "Logs & Analytics",
                fullTitle: "Logs & Analytics Pós-Implantação",
                path: "/assistentes/logs",
                icon: BarChart3,
                description: "Custos, desempenho, avaliações e indicadores do assistente.",
                keywords: "logs analytics custos ia pos",
                modulePermissionKey: "menu_assistentes",
                permissionKey: "pos_ai_logs",
              },
              {
                title: "Links e Chats",
                path: "/assistentes/links-chats",
                icon: Link2,
                description: "Geração de links, acessos e conversas dos clientes.",
                keywords: "links chats publico pos-chat conversas",
                modulePermissionKey: "menu_assistentes",
                permissionKey: "pos_ai_logs",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "admin",
    title: "Administração",
    shortTitle: "Admin",
    icon: Shield,
    accent: "slate",
    isAdminDomain: true,
    sections: [
      {
        id: "adm-overview",
        title: "Visão Geral",
        items: ADMIN_NAV_GROUPS[0].items.map((item) => adminItemToLeaf(item, false)),
      },
      {
        id: "adm-pessoas",
        title: "Pessoas & Acesso",
        items: [
          {
            isGroup: true,
            groupId: "grp-adm-pessoas",
            title: "Usuários & RBAC",
            icon: Users,
            children: ADMIN_NAV_GROUPS[1].items.map((item) => adminItemToLeaf(item, false)),
          },
        ],
      },
      {
        id: "adm-ia",
        title: "Copiloto IA",
        items: ADMIN_NAV_GROUPS[2].items.map((item) => adminItemToLeaf(item, false)),
      },
      {
        id: "adm-plataforma",
        title: "Plataforma & Avisos",
        items: [
          {
            isGroup: true,
            groupId: "grp-adm-sys",
            title: "Sistema & Logs",
            icon: Cpu,
            children: ADMIN_NAV_GROUPS[3].items.map((item) => adminItemToLeaf(item, false)),
          },
        ],
      },
    ],
  },
];

export interface FlattenedSidebarItem extends SidebarLeafItem {
  domainId: string;
  domainTitle: string;
  domainAccent: SidebarDomainAccent;
  sectionTitle: string;
  parentGroup?: string;
}

export interface ResolveNavigationParams {
  hasPermission: (resource: string, action: string) => boolean;
  hasCopilotAccess: boolean;
  canAccessAdmin: boolean;
}

export function isTreeGroup(entry: SidebarEntry): entry is SidebarTreeGroup {
  return "isGroup" in entry && entry.isGroup === true;
}

function canViewLeaf(
  item: SidebarLeafItem,
  params: ResolveNavigationParams,
  isAdminDomain: boolean,
): boolean {
  if (item.authOnly) return true;
  if (item.requiresCopilot) return params.hasCopilotAccess;
  if (isAdminDomain && !params.canAccessAdmin) return false;

  if (item.modulePermissionKey && !params.hasPermission(item.modulePermissionKey, "view")) {
    return false;
  }

  if (item.isOverview) {
    // Overview visibility also requires at least one non-overview screen in the same module.
    return !item.permissionKey || params.hasPermission(item.permissionKey, "view");
  }

  if (item.permissionKey) {
    const direct = params.hasPermission(item.permissionKey, "view");
    if (direct) return true;
    if (item.fallbackPermissionKeys?.length) {
      return item.fallbackPermissionKeys.some((key) => params.hasPermission(key, "view"));
    }
    return false;
  }

  return true;
}

/**
 * Resolve domínios, seções e itens visíveis respeitando estritamente o RBAC.
 * Garante que nenhum módulo/grupo/domínio apareça vazio (proteção contra o incidente de 15/07/2026).
 */
export function resolveVisibleNavigation(params: ResolveNavigationParams): SidebarDomain[] {
  // 1. Descobrir quais modulePermissionKeys têm ao menos uma tela operacional liberada
  const modulesWithAccessibleScreens = new Set<string>();
  for (const domain of SIDEBAR_DOMAINS) {
    const isAdminDomain = Boolean(domain.isAdminDomain);
    for (const section of domain.sections) {
      for (const entry of section.items) {
        const leaves = isTreeGroup(entry) ? entry.children : [entry];
        for (const leaf of leaves) {
          if (leaf.isOverview) continue;
          if (leaf.modulePermissionKey && canViewLeaf(leaf, params, isAdminDomain)) {
            modulesWithAccessibleScreens.add(leaf.modulePermissionKey);
          }
        }
      }
    }
  }

  const visibleDomains: SidebarDomain[] = [];

  for (const domain of SIDEBAR_DOMAINS) {
    const isAdminDomain = Boolean(domain.isAdminDomain);
    if (isAdminDomain && !params.canAccessAdmin) continue;

    const visibleSections: SidebarSection[] = [];
    for (const section of domain.sections) {
      const visibleEntries: SidebarEntry[] = [];

      for (const entry of section.items) {
        if (isTreeGroup(entry)) {
          const children = entry.children.filter((child) => {
            if (!canViewLeaf(child, params, isAdminDomain)) return false;
            if (
              child.isOverview &&
              child.modulePermissionKey &&
              !modulesWithAccessibleScreens.has(child.modulePermissionKey)
            ) {
              return false;
            }
            return true;
          });
          if (children.length > 0) {
            visibleEntries.push({ ...entry, children });
          }
        } else {
          if (!canViewLeaf(entry, params, isAdminDomain)) continue;
          if (
            entry.isOverview &&
            entry.modulePermissionKey &&
            !modulesWithAccessibleScreens.has(entry.modulePermissionKey)
          ) {
            continue;
          }
          visibleEntries.push(entry);
        }
      }

      if (visibleEntries.length > 0) {
        visibleSections.push({ ...section, items: visibleEntries });
      }
    }

    if (visibleSections.length > 0) {
      visibleDomains.push({ ...domain, sections: visibleSections });
    }
  }

  return visibleDomains;
}

export function flattenVisibleItems(domains: SidebarDomain[]): FlattenedSidebarItem[] {
  const result: FlattenedSidebarItem[] = [];
  for (const domain of domains) {
    for (const section of domain.sections) {
      for (const entry of section.items) {
        if (isTreeGroup(entry)) {
          for (const child of entry.children) {
            result.push({
              ...child,
              domainId: domain.id,
              domainTitle: domain.title,
              domainAccent: domain.accent,
              sectionTitle: section.title,
              parentGroup: entry.title,
            });
          }
        } else {
          result.push({
            ...entry,
            domainId: domain.id,
            domainTitle: domain.title,
            domainAccent: domain.accent,
            sectionTitle: section.title,
          });
        }
      }
    }
  }
  return result;
}

export function countDomainItems(domain: SidebarDomain): number {
  let count = 0;
  for (const section of domain.sections) {
    for (const entry of section.items) {
      count += isTreeGroup(entry) ? entry.children.length : 1;
    }
  }
  return count;
}

export function isNavItemActive(item: SidebarLeafItem, pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  if (normalized === item.path) return true;

  if (item.excludePrefixes?.some((prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`))) {
    return false;
  }

  if (item.matchPrefixes?.some((prefix) => normalized.startsWith(prefix))) {
    return true;
  }

  return false;
}

export function findActiveDomainId(
  pathname: string,
  visibleDomains: SidebarDomain[],
): string {
  const all = flattenVisibleItems(visibleDomains);
  const exact = all.find((item) => item.path === (pathname.replace(/\/+$/, "") || "/"));
  if (exact) return exact.domainId;

  const matched = all.find((item) => isNavItemActive(item, pathname));
  if (matched) return matched.domainId;

  return visibleDomains[0]?.id ?? "workspace";
}
