import { CALENDAR_MEMBERS } from "@/types/calendar";
import { IMPLANTADOR_SPECIALTIES } from "@/constants/implantadorSpecialties";
import type { OperationalCollaborator } from "@/hooks/useOperationalMapping";
import { getCollaboratorVacationStatus, type Vacation } from "@/hooks/useVacations";
import type { OperationalSystemRow } from "@/integrations/supabase/types";

export type StageResponsibleRole =
  | "infra"
  | "adherence"
  | "conversion"
  | "homologation"
  | "environment"
  | "implementation"
  | "post"
  | "secondary_sd";

export interface StageResponsibleContext {
  role: StageResponsibleRole;
  systemType?: string | null;
}

export interface RankedResponsibleOption {
  id: string;
  name: string;
  subtitle: string;
  badge?: string;
  onVacationLabel?: string | null;
  isRecommended: boolean;
}

export interface ExtractedAnalystMention {
  mentionId: string;
  label: string;
}

export function normalizeOperationalText(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function normalizeOrionSystemSlug(systemType?: string | null): string | null {
  const norm = normalizeOperationalText(systemType);
  if (!norm) return null;
  if (norm.includes("orion tn") || norm.includes("modelos tn") || norm.includes("tabnot") || norm === "orion-tn") {
    return "orion-tn";
  }
  if (norm.includes("orion pro") || norm.includes("protesto") || norm === "orion-pro") {
    return "orion-pro";
  }
  if (norm.includes("orion reg") || norm.includes("reg") || norm === "orion-reg") {
    return "orion-reg";
  }
  return norm.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || null;
}

export function extractAnalystMentionsFromLexical(rawContent: string): ExtractedAnalystMention[] {
  if (!rawContent || !rawContent.trim().startsWith("{")) return [];
  try {
    const parsed = JSON.parse(rawContent) as Record<string, unknown>;
    const found: ExtractedAnalystMention[] = [];
    const seen = new Set<string>();

    const walk = (node: unknown) => {
      if (!node || typeof node !== "object") return;
      const obj = node as Record<string, unknown>;
      if (obj.type === "mention" && obj.mentionKind === "analyst") {
        const mentionId = String(obj.mentionId || "").trim();
        const label = String(obj.label || "").trim();
        const dedupKey = (mentionId || label).toLowerCase();
        if (dedupKey && !seen.has(dedupKey)) {
          seen.add(dedupKey);
          found.push({ mentionId, label });
        }
      }
      if (Array.isArray(obj.children)) {
        for (const child of obj.children) walk(child);
      }
      if (obj.root && typeof obj.root === "object") {
        walk(obj.root);
      }
    };

    walk(parsed);
    return found;
  } catch {
    return [];
  }
}

function hasRoleSlug(collab: OperationalCollaborator, slug: string): boolean {
  return collab.operationalRoles.some((r) => r.slug === slug);
}

function hasAnyRoleSlug(collab: OperationalCollaborator, slugs: string[]): boolean {
  return collab.operationalRoles.some((r) => slugs.includes(r.slug));
}

function hasSystemSlug(collab: OperationalCollaborator, targetSlug: string | null): boolean {
  if (!targetSlug) return false;
  return collab.operationalSystems.some(
    (s) => s.slug === targetSlug || normalizeOrionSystemSlug(s.name) === targetSlug
  );
}

function matchesLegacyImplantadorSpecialty(fullName: string, systemType?: string | null): boolean {
  const targetSlug = normalizeOrionSystemSlug(systemType);
  if (!targetSlug) return false;
  const normName = normalizeOperationalText(fullName);
  const spec = IMPLANTADOR_SPECIALTIES.find((item) => {
    const normSpec = normalizeOperationalText(item.name);
    return normSpec === normName || normName.includes(normSpec) || normSpec.includes(normName);
  });
  if (!spec) return false;
  return spec.specialties.some((sys) => normalizeOrionSystemSlug(sys) === targetSlug);
}

function isPureServiceDeskCollaborator(collab: OperationalCollaborator): boolean {
  const isConversion = hasRoleSlug(collab, "conversao") || collab.teams.includes("conversion") || collab.team === "conversion";
  if (isConversion) return false;
  const hasSdRole = hasAnyRoleSlug(collab, ["analista_sd", "lider_tecnico", "pos_implantacao"]);
  const hasSdTeam = collab.teams.includes("sd") || collab.team === "sd";
  const hasOtherNonSdRole = hasAnyRoleSlug(collab, [
    "implantador",
    "infra_ambiente",
    "implantacao_bko",
    "gestao_bko",
    "diretoria",
    "product_manager",
    "produtos_dev",
    "pm_produtos",
    "dev_produtos",
  ]);
  return (hasSdRole || hasSdTeam) && !hasOtherNonSdRole;
}

/**
 * Filtra e ordena colaboradores ativos para o seletor de responsável conforme a etapa e o sistema do projeto.
 * INVARIANTE RÍGIDO: Na Etapa 3 (Conversão), analistas exclusivos do Service Desk (SD) NUNCA são sugeridos ou listados.
 */
export function filterStageResponsibleCollaborators(
  collaborators: OperationalCollaborator[],
  context: StageResponsibleContext,
  vacations: Vacation[] = [],
  referenceDate: Date = new Date()
): { recommended: RankedResponsibleOption[]; others: RankedResponsibleOption[]; groupLabel: string } {
  const active = collaborators.filter((c) => c.is_active);
  const targetSlug = normalizeOrionSystemSlug(context.systemType);

  const buildOption = (collab: OperationalCollaborator, isRecommended: boolean, badge?: string): RankedResponsibleOption => {
    const vac = getCollaboratorVacationStatus(
      vacations,
      { userId: collab.id, fullName: collab.full_name },
      referenceDate,
      14
    );
    const rolesText = collab.operationalRoles.map((r) => r.name).join(" · ");
    const systemsText = collab.operationalSystems
      .filter((s) => s.category === "orion")
      .map((s) => s.name)
      .join(", ");
    const subtitle = [rolesText, systemsText].filter(Boolean).join(" — ") || collab.team || "Colaborador";

    return {
      id: collab.id,
      name: collab.full_name,
      subtitle,
      badge,
      onVacationLabel: vac.isActiveNow ? vac.label : null,
      isRecommended,
    };
  };

  let groupLabel = "Recomendados para esta etapa";
  const recommended: RankedResponsibleOption[] = [];
  const others: RankedResponsibleOption[] = [];

  for (const collab of active) {
    const normName = normalizeOperationalText(collab.full_name);

    if (context.role === "infra" || context.role === "environment") {
      groupLabel = "Recomendados · Infra & Ambiente";
      const match = hasRoleSlug(collab, "infra_ambiente") || collab.teams.includes("infra") || collab.team === "infra";
      if (match) {
        recommended.push(buildOption(collab, true, "Infra"));
      } else {
        others.push(buildOption(collab, false));
      }
      continue;
    }

    if (context.role === "conversion") {
      groupLabel = "Equipe de Conversão";
      // REGRA PÉTREA: SD nunca atua em Conversão
      if (isPureServiceDeskCollaborator(collab)) {
        continue;
      }
      const match =
        hasRoleSlug(collab, "conversao") ||
        collab.teams.includes("conversion") ||
        collab.team === "conversion";
      if (match) {
        recommended.push(buildOption(collab, true, "Conversão"));
      } else {
        others.push(buildOption(collab, false));
      }
      continue;
    }

    if (context.role === "adherence" || context.role === "homologation" || context.role === "implementation") {
      groupLabel = context.systemType
        ? `Especialistas · ${context.systemType}`
        : "Equipe de Implantação";
      const isImpl =
        hasRoleSlug(collab, "implantador") ||
        IMPLANTADOR_SPECIALTIES.some((s) => normalizeOperationalText(s.name) === normName);
      const matchesSys = hasSystemSlug(collab, targetSlug) || matchesLegacyImplantadorSpecialty(collab.full_name, context.systemType);

      if (isImpl && (!targetSlug || matchesSys)) {
        recommended.push(buildOption(collab, true, matchesSys && context.systemType ? context.systemType : "Implantador"));
      } else if (isImpl) {
        recommended.push(buildOption(collab, true, "Implantador"));
      } else {
        others.push(buildOption(collab, false));
      }
      continue;
    }

    if (context.role === "post") {
      groupLabel = context.systemType
        ? `Pós-Implantação · ${context.systemType}`
        : "Equipe de Pós-Implantação";
      const isPost = hasRoleSlug(collab, "pos_implantacao");
      const matchesSys = hasSystemSlug(collab, targetSlug);
      if (isPost && (!targetSlug || matchesSys)) {
        const isLeader = hasRoleSlug(collab, "lider_tecnico");
        recommended.push(buildOption(collab, true, isLeader ? "Líder + Pós" : "Pós"));
      } else {
        others.push(buildOption(collab, false));
      }
      continue;
    }

    if (context.role === "secondary_sd") {
      groupLabel = context.systemType
        ? `Fila Remota SD · ${context.systemType}`
        : "Fila Remota SD";
      const isBrunoFernandes = normName.includes("bruno fernandes");
      const isSd = hasAnyRoleSlug(collab, ["lider_tecnico", "analista_sd", "pos_implantacao"]) || collab.teams.includes("sd");
      const matchesSys = hasSystemSlug(collab, targetSlug);

      if (isBrunoFernandes) {
        recommended.push(buildOption(collab, true, "Infra / SD"));
      } else if (isSd && (!targetSlug || matchesSys)) {
        const isLeader = hasRoleSlug(collab, "lider_tecnico");
        recommended.push(buildOption(collab, true, isLeader ? "Líder SD" : "SD"));
      } else {
        others.push(buildOption(collab, false));
      }
      continue;
    }

    others.push(buildOption(collab, false));
  }

  recommended.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  others.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  return { recommended, others, groupLabel };
}

/**
 * Preserva exatamente os IDs oficiais de CALENDAR_MEMBERS para os 5 implantadores
 * (mantendo 100% de compatibilidade com o Gantt de /calendar) e gera slug determinístico para os demais.
 */
export function resolveVacationImplantadorId(fullName: string): string {
  const norm = normalizeOperationalText(fullName);
  const calendarMatch = CALENDAR_MEMBERS.find(
    (m) => normalizeOperationalText(m.name) === norm
  );
  if (calendarMatch) return calendarMatch.id;

  return norm.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "colaborador";
}

export type CoverageRiskLevel = "na" | "critical" | "warning" | "healthy";

export interface CoverageCellData {
  roleSlug: string;
  applicable: boolean;
  totalActive: number;
  availableCount: number;
  vacationConflicts: Array<{ name: string; label: string }>;
  members: Array<{ id: string; name: string; vacationLabel: string | null }>;
  risk: CoverageRiskLevel;
}

export interface CoverageSystemRow {
  system: OperationalSystemRow;
  cells: Record<string, CoverageCellData>;
  hasCritical: boolean;
  hasWarning: boolean;
  vacationConflictCount: number;
}

export const COVERAGE_RADAR_ROLE_COLUMNS = [
  { slug: "implantador", label: "Implantador", orionOnly: true },
  { slug: "pos_implantacao", label: "Pós-Implantação", orionOnly: true },
  { slug: "lider_tecnico", label: "Líder Técnico", orionOnly: false },
  { slug: "analista_sd", label: "Analista SD", orionOnly: false },
  { slug: "pm_produtos", label: "Produtos / PM", orionOnly: true },
] as const;

export function computeCoverageRiskMatrix(
  systems: OperationalSystemRow[],
  collaborators: OperationalCollaborator[],
  vacations: Vacation[],
  referenceDate: Date = new Date()
): CoverageSystemRow[] {
  const activeCollaborators = collaborators.filter((c) => c.is_active);
  const activeSystems = systems
    .filter((s) => s.is_active)
    .sort((a, b) => {
      if (a.category !== b.category) return a.category === "orion" ? -1 : 1;
      return a.display_order - b.display_order || a.name.localeCompare(b.name, "pt-BR");
    });

  return activeSystems.map((system) => {
    const cells: Record<string, CoverageCellData> = {};
    let hasCritical = false;
    let hasWarning = false;
    let vacationConflictCount = 0;

    for (const col of COVERAGE_RADAR_ROLE_COLUMNS) {
      const applicable = !(col.orionOnly && system.category === "legacy");
      if (!applicable) {
        cells[col.slug] = {
          roleSlug: col.slug,
          applicable: false,
          totalActive: 0,
          availableCount: 0,
          vacationConflicts: [],
          members: [],
          risk: "na",
        };
        continue;
      }

      const matched = activeCollaborators.filter((collab) => {
        const hasSys = collab.operationalSystems.some((s) => s.id === system.id || s.slug === system.slug);
        if (!hasSys) return false;
        if (col.slug === "pm_produtos") {
          return hasAnyRoleSlug(collab, [
            "product_manager",
            "produtos_dev",
            "pm_produtos",
            "dev_produtos",
          ]);
        }
        return hasRoleSlug(collab, col.slug);
      });

      const members = matched.map((m) => {
        const vac = getCollaboratorVacationStatus(
          vacations,
          { userId: m.id, fullName: m.full_name },
          referenceDate,
          30
        );
        return {
          id: m.id,
          name: m.full_name,
          vacationLabel: vac.isActiveNow || vac.isUpcoming ? vac.label : null,
        };
      });

      const vacationConflicts = members
        .filter((m) => Boolean(m.vacationLabel))
        .map((m) => ({ name: m.name, label: m.vacationLabel! }));

      const availableCount = members.filter((m) => !m.vacationLabel).length;
      let risk: CoverageRiskLevel = "healthy";
      if (members.length === 0 || availableCount === 0) {
        risk = "critical";
        hasCritical = true;
      } else if (members.length === 1 || availableCount === 1 || vacationConflicts.length > 0) {
        risk = "warning";
        hasWarning = true;
      }

      vacationConflictCount += vacationConflicts.length;

      cells[col.slug] = {
        roleSlug: col.slug,
        applicable: true,
        totalActive: members.length,
        availableCount,
        vacationConflicts,
        members,
        risk,
      };
    }

    return {
      system,
      cells,
      hasCritical,
      hasWarning,
      vacationConflictCount,
    };
  });
}
