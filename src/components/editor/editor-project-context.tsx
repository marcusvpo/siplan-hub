import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { ProjectV2 } from "@/types/ProjectV2";
import { useOperationalCollaborators } from "@/hooks/useOperationalMapping";
import { normalizeOrionSystemSlug } from "@/utils/operational-stage-helpers";

export interface HubAnalystOption {
  id: string;
  userId?: string;
  name: string;
  role: string;
  systems?: string[];
  isSystemSpecialist?: boolean;
}

export interface EditorProjectContextValue {
  project?: Partial<ProjectV2>;
  onNavigateToStage?: (stageId: string, route?: string) => void;
  analysts?: HubAnalystOption[];
}

const EditorProjectContext = createContext<EditorProjectContextValue>({});

export function EditorProjectProvider({
  value,
  children,
}: {
  value: EditorProjectContextValue;
  children: ReactNode;
}) {
  const { data: collaborators = [] } = useOperationalCollaborators();

  const mergedValue = useMemo<EditorProjectContextValue>(() => {
    if (value.analysts && value.analysts.length > 0) {
      return value;
    }

    const activeCollaborators = collaborators.filter((c) => c.is_active);
    if (activeCollaborators.length === 0) {
      return { ...value, analysts: HUB_ANALYSTS };
    }

    const targetSystemSlug = normalizeOrionSystemSlug(value.project?.systemType);

    const dynamicAnalysts: HubAnalystOption[] = activeCollaborators.map((c) => {
      const roleNames = c.operationalRoles.map((r) => r.name);
      const systemNames = c.operationalSystems.map((s) => s.name);
      const isSystemSpecialist = Boolean(
        targetSystemSlug &&
          c.operationalSystems.some(
            (s) => s.slug === targetSystemSlug || normalizeOrionSystemSlug(s.name) === targetSystemSlug
          )
      );
      const roleSummary =
        roleNames.length > 0
          ? `${roleNames.join(" · ")}${systemNames.length > 0 ? ` — ${systemNames.slice(0, 3).join(", ")}` : ""}`
          : c.team || "Colaborador Siplan HUB";

      return {
        id: c.id,
        userId: c.id,
        name: c.full_name,
        role: roleSummary,
        systems: systemNames,
        isSystemSpecialist,
      };
    });

    dynamicAnalysts.sort((a, b) => {
      if (Boolean(a.isSystemSpecialist) !== Boolean(b.isSystemSpecialist)) {
        return a.isSystemSpecialist ? -1 : 1;
      }
      return a.name.localeCompare(b.name, "pt-BR");
    });

    return { ...value, analysts: dynamicAnalysts };
  }, [value, collaborators]);

  return (
    <EditorProjectContext.Provider value={mergedValue}>
      {children}
    </EditorProjectContext.Provider>
  );
}

export function useEditorProjectContext(): EditorProjectContextValue {
  return useContext(EditorProjectContext);
}

export const HUB_ANALYSTS: HubAnalystOption[] = [
  { id: "alex-silva", name: "Alex Silva", role: "Infra & Ambiente (Etapas 1 e 4)" },
  { id: "bruno-fernandes", name: "Bruno Fernandes", role: "Infra, Ambiente & SD" },
  { id: "ademar-souza", name: "Ademar Souza", role: "Conversão de Dados (Etapa 3)" },
  { id: "luciane-lima", name: "Luciane Lima", role: "Conversão de Dados (Etapa 3)" },
  { id: "maria-santos", name: "Maria Santos", role: "Agendas, Alocação & CS/NPS" },
  { id: "lunna-santana", name: "Lunna Santana", role: "Agendas, Homologação & CS" },
  { id: "julio-araujo", name: "Julio Araujo", role: "Implantador Sênior — Orion REG" },
  { id: "rodrigo-brites", name: "Rodrigo Brites", role: "Implantador Sênior — Orion PRO / TN" },
  { id: "rodrigo-mizuno", name: "Rodrigo Mizuno", role: "Implantador Sênior — Orion PRO" },
  { id: "ricardo-vieira", name: "Ricardo Vieira", role: "Implantador Sênior — Orion TN" },
  { id: "erik-marques", name: "Erik Marques", role: "Modelos TN, Pós TN & Aderência" },
  { id: "bruna-pomini", name: "Bruna Pomini", role: "CS/CX & Pós-Implantação PRO" },
  { id: "henrique-troiano", name: "Henrique Troiano", role: "Pós-Implantação TN" },
  { id: "carlos-neves", name: "Carlos Neves", role: "Líder Técnico SD / Pós TN" },
  { id: "carlos-silva", name: "Carlos Silva", role: "Líder Técnico SD / Pós TN" },
  { id: "marcos-fernandes", name: "Marcos Fernandes", role: "Líder Técnico SD / Pós PRO" },
  { id: "tiago-fanti", name: "Tiago Fanti", role: "Analista SD / Pós PRO" },
  { id: "luiz-lucente", name: "Luiz Lucente", role: "Líder Técnico SD / Pós REG" },
  { id: "romario-lima", name: "Romario Lima", role: "Líder Técnico SD / Pós REG" },
];

export interface HubStageMentionOption {
  id: string;
  label: string;
  stageId: string;
  route?: string;
  routeLabel: string;
  orionTnOnly?: boolean;
}

export const HUB_STAGE_MENTIONS: HubStageMentionOption[] = [
  {
    id: "infra",
    label: "Infraestrutura",
    stageId: "infra",
    routeLabel: "Aba Etapas → 1. Infraestrutura",
  },
  {
    id: "adherence",
    label: "Aderência",
    stageId: "adherence",
    route: "/implantadores/aderencia",
    routeLabel: "Ir para /implantadores/aderencia",
  },
  {
    id: "conversion",
    label: "Conversão",
    stageId: "conversion",
    route: "/conversion/atividades",
    routeLabel: "Ir para /conversion/atividades",
  },
  {
    id: "homologation",
    label: "Homologação",
    stageId: "conversion",
    route: "/conversion/atividades",
    routeLabel: "Ir para Conversão & Homologação",
  },
  {
    id: "environment",
    label: "Ambiente",
    stageId: "environment",
    route: "/deployments/environment-config",
    routeLabel: "Ir para Kanban de Ambiente",
  },
  {
    id: "modelosEditor",
    label: "ModelosTN",
    stageId: "modelosEditor",
    route: "/orion-tn-models",
    routeLabel: "Ir para /orion-tn-models",
    orionTnOnly: true,
  },
  {
    id: "implementation",
    label: "Implantação",
    stageId: "implementation",
    routeLabel: "Aba Etapas → 5. Implantação",
  },
  {
    id: "post",
    label: "Pós-Implantação",
    stageId: "post",
    route: "/dashboard/pos-implantacao",
    routeLabel: "Ir para Pós-Implantação",
  },
];
