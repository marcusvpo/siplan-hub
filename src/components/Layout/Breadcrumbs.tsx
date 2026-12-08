import { useLocation, Link } from "react-router-dom";
import { ChevronRight, Home } from "lucide-react";
import { useProjectsV2 } from "@/hooks/useProjectsV2";
import { cn } from "@/lib/utils";

export function Breadcrumbs() {
  const location = useLocation();
  const pathnames = location.pathname.split("/").filter((x) => x);
  const { projects } = useProjectsV2();

  const breadcrumbMap: Record<string, string> = {
    "meu-dia": "Meu Dia",
    quadro: "Meu Quadro",
    implantacao: "Implantação",
    calendario: "Calendário",
    calendar: "Calendário de Projetos",
    "agenda-analistas": "Agenda dos Analistas",
    projects: "Projetos",
    reports: "Relatórios",
    deployments: "Próximas Implantações",
    "secondary-products": "Produtos Secundários",
    "environment-config": "Config. Ambiente",
    latest: "Últimas Implantações",
    commercial: "Comercial",
    customers: "Painel de Clientes",
    blockers: "Bloqueios",
    contacts: "Contatos",
    checklists: "Checklist do Cliente",
    priorizacao: "Priorização Comercial",
    conversion: "Conversão",
    sd: "SD",
    solucoes: "Soluções",
    horas: "Gerenciamento de Horas",
    "consulta-horas": "Consulta Gerencial de Horas",
    "bi-atendimento": "BI de Atendimento",
    encerramentos: "Encerramentos",
    atividades: "Gestão de Atividades",
    engines: "Motores",
    implantadores: "Implantadores",
    aderencia: "Editor de Aderência",
    finalizadas: "Aderências Finalizadas",
    treinamento: "Roteiro de Treinamento",
    transicao: "Documento de Transição",
    homologation: "Homologação",
    "cs-cx": "CS/CX",
    registros: "Solicitações",
    cartorios: "Cartórios",
    contatos: "Contatos",
    agendamentos: "Agendamentos",
    rotinas: "Rotinas",
    visitas: "Visitas",
    nps: "NPS",
    relatorios: "Relatórios",
    admin: "Administração",
    dashboard: "Dashboard",
    indicadores: "Painel de Indicadores",
    "orion-tn-models": "Modelos Orion TN",
    editor: "Editor de Modelos",
    assistentes: "Assistentes",
    conhecimento: "Base de Conhecimento",
    logs: "Logs & Analytics",
    "links-chats": "Links e Chats",
    atualizacoes: "Orion Changelog",
    inicio: "Central de Atualizações",
    gestao: "Gestão de Publicações",
  };

  const getBreadcrumbName = (value: string) => {
    if (breadcrumbMap[value]) {
      return breadcrumbMap[value];
    }

    // Check if value is a UUID (length 36, exactly 5 segments separated by hyphens)
    const isUuid = value.length === 36 && value.split("-").length === 5;
    if (isUuid) {
      const foundProject = projects?.find((p) => p.id === value);
      return foundProject ? foundProject.clientName : "Carregando...";
    }

    // Fallback: capitalize first letter and replace hyphens with spaces
    return value.charAt(0).toUpperCase() + value.slice(1).replace(/-/g, " ");
  };

  const defaultBreadcrumbs = pathnames.map((value, index) => ({
    value,
    to: `/${pathnames.slice(0, index + 1).join("/")}`,
    name: getBreadcrumbName(value),
  }));

  const syntheticRoot = (() => {
    if (
      location.pathname === "/projects" ||
      location.pathname.startsWith("/projects/") ||
      location.pathname === "/calendar" ||
      location.pathname === "/reports" ||
      location.pathname === "/deployments" ||
      location.pathname === "/deployments/latest"
    ) {
      return { value: "implantacao", to: "/implantacao", name: "Implantação" };
    }

    return null;
  })();

  const breadcrumbs = location.pathname.startsWith("/deployments/tickets")
    ? [
        { value: "dashboard", to: "/dashboard", name: "Dashboard" },
        {
          value: pathnames.at(-1) ?? "tickets",
          to: location.pathname,
          name: location.pathname.endsWith("tickets-legacy")
            ? "Chamados (Legado)"
            : "Consultar Chamados",
        },
      ]
    : location.pathname === "/deployments/secondary-products"
      ? [
          { value: "implantacao", to: "/implantacao", name: "Implantação" },
          {
            value: "secondary-products",
            to: "/deployments/secondary-products",
            name: "Produtos Secundários",
          },
        ]
      : location.pathname === "/deployments/environment-config"
        ? [
            { value: "implantacao", to: "/implantacao", name: "Implantação" },
            {
              value: "environment-config",
              to: "/deployments/environment-config",
              name: "Config. Ambiente",
            },
          ]
      : syntheticRoot
        ? [syntheticRoot, ...defaultBreadcrumbs]
        : defaultBreadcrumbs;

  return (
    <nav
      aria-label="Breadcrumb"
      className="flex min-w-0 flex-1 items-center overflow-hidden text-sm text-muted-foreground"
    >
      <Link
        to="/"
        className="flex shrink-0 items-center transition-colors hover:text-foreground"
      >
        <Home className="h-4 w-4" />
      </Link>
      {breadcrumbs.length > 0 && (
        <ChevronRight className="mx-1.5 h-4 w-4 shrink-0 sm:mx-2" />
      )}

      {breadcrumbs.map(({ to, name }, index) => {
        const isLast = index === breadcrumbs.length - 1;

        return (
          <div
            key={to}
            className={cn(
              "min-w-0 items-center",
              isLast ? "flex flex-1" : "hidden sm:flex",
            )}
          >
            {isLast ? (
              <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground sm:max-w-[240px] sm:text-sm md:max-w-[360px]" title={name}>
                {name}
              </span>
            ) : (
              <Link
                to={to}
                className="hover:text-foreground transition-colors max-w-[90px] sm:max-w-[200px] truncate text-xs sm:text-sm"
                title={name}
              >
                {name}
              </Link>
            )}
            {!isLast && <ChevronRight className="mx-2 h-4 w-4 shrink-0" />}
          </div>
        );
      })}

    </nav>
  );
}
