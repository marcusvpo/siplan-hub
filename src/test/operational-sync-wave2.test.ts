import { describe, it, expect } from "vitest";
import {
  computeCoverageRiskMatrix,
  extractAnalystMentionsFromLexical,
  filterStageResponsibleCollaborators,
  resolveVacationImplantadorId,
} from "@/utils/operational-stage-helpers";
import { getCollaboratorVacationStatus, type Vacation } from "@/hooks/useVacations";
import type { OperationalCollaborator } from "@/hooks/useOperationalMapping";
import type { OperationalRoleRow, OperationalSystemRow } from "@/integrations/supabase/types";

const makeRole = (slug: string, name: string): OperationalRoleRow => ({
  id: `role-${slug}`,
  slug,
  name,
  description: null,
  badge_color: "slate",
  is_leadership: slug === "lider_tecnico",
  receives_dtc_transition: slug === "pos_implantacao" || slug === "pm_produtos",
  dtc_bucket: slug === "pos_implantacao" ? "pos_implantacao" : slug === "pm_produtos" ? "produtos" : null,
  display_order: 1,
  is_active: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
});

const makeSystem = (
  slug: string,
  name: string,
  category: "orion" | "legacy"
): OperationalSystemRow & { is_primary: boolean } => ({
  id: `sys-${slug}`,
  slug,
  name,
  category,
  segment: category === "orion" ? "Notas" : "Legado",
  family: category === "orion" ? null : "Siplan",
  color_key: category === "orion" ? "orion_tn" : "legacy_siplan",
  display_order: 1,
  is_active: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  is_primary: true,
});

const makeCollaborator = (
  id: string,
  fullName: string,
  options: {
    teams?: string[];
    roles?: OperationalRoleRow[];
    systems?: (OperationalSystemRow & { is_primary: boolean })[];
    isActive?: boolean;
  } = {}
): OperationalCollaborator => ({
  id,
  email: `${id}@siplan.com.br`,
  full_name: fullName,
  role: "user",
  team: options.teams?.[0] ?? null,
  teams: options.teams ?? [],
  is_active: options.isActive ?? true,
  deactivated_at: options.isActive === false ? "2026-10-01T00:00:00Z" : null,
  mapping_completed: true,
  mapping_notes: null,
  created_at: "2026-01-01T00:00:00Z",
  operationalRoles: options.roles ?? [],
  operationalSystems: options.systems ?? [],
});

describe("Operational Sync Wave 2 — Helpers & Invariants", () => {
  it("extrai menções @analyst do JSON Lexical sem duplicatas e ignora #stage", () => {
    const lexical = JSON.stringify({
      root: {
        type: "root",
        children: [
          {
            type: "paragraph",
            children: [
              { type: "mention", mentionKind: "analyst", mentionId: "u-1", label: "Alex Silva" },
              { type: "mention", mentionKind: "stage", mentionId: "infra", label: "Infraestrutura" },
              { type: "mention", mentionKind: "analyst", mentionId: "u-1", label: "Alex Silva" },
              { type: "mention", mentionKind: "analyst", mentionId: "u-2", label: "Bruno Fernandes" },
            ],
          },
        ],
      },
    });

    const extracted = extractAnalystMentionsFromLexical(lexical);
    expect(extracted).toEqual([
      { mentionId: "u-1", label: "Alex Silva" },
      { mentionId: "u-2", label: "Bruno Fernandes" },
    ]);
    expect(extractAnalystMentionsFromLexical("texto simples")).toEqual([]);
  });

  it("INVARIANTE: Etapa 3 (Conversão) recomenda apenas equipe de Conversão e NUNCA inclui analistas exclusivos do SD", () => {
    const sysTn = makeSystem("orion-tn", "Orion TN", "orion");
    const sysWinProt = makeSystem("winprot", "WinProt", "legacy");

    const collaborators: OperationalCollaborator[] = [
      makeCollaborator("u-ademar", "Ademar Souza", {
        teams: ["conversion"],
        roles: [makeRole("conversao", "Conversão")],
      }),
      makeCollaborator("u-luciane", "Luciane Lima", {
        teams: ["conversion"],
        roles: [makeRole("conversao", "Conversão")],
      }),
      makeCollaborator("u-sd-only", "Analista SD Legado", {
        teams: ["sd"],
        roles: [makeRole("analista_sd", "Analista SD")],
        systems: [sysWinProt],
      }),
      makeCollaborator("u-sd-leader", "Marcos Fernandes", {
        teams: ["sd"],
        roles: [makeRole("lider_tecnico", "Líder Técnico"), makeRole("pos_implantacao", "Pós-Implantação")],
        systems: [sysTn],
      }),
      makeCollaborator("u-inactive", "Hugo Januário", {
        teams: ["conversion"],
        roles: [makeRole("conversao", "Conversão")],
        isActive: false,
      }),
    ];

    const result = filterStageResponsibleCollaborators(collaborators, {
      role: "conversion",
      systemType: "Orion TN",
    });

    expect(result.recommended.map((r) => r.name)).toEqual(["Ademar Souza", "Luciane Lima"]);
    const allNames = [...result.recommended, ...result.others].map((r) => r.name);
    expect(allNames).not.toContain("Analista SD Legado");
    expect(allNames).not.toContain("Marcos Fernandes");
    expect(allNames).not.toContain("Hugo Januário");
  });

  it("Etapa 6 (Pós) recomenda apenas Pós-Implantação ativos do sistema Orion do projeto", () => {
    const sysReg = makeSystem("orion-reg", "Orion REG", "orion");
    const sysPro = makeSystem("orion-pro", "Orion PRO", "orion");

    const collaborators: OperationalCollaborator[] = [
      makeCollaborator("u-luiz", "Luiz Lucente", {
        teams: ["sd"],
        roles: [makeRole("lider_tecnico", "Líder Técnico"), makeRole("pos_implantacao", "Pós-Implantação")],
        systems: [sysReg],
      }),
      makeCollaborator("u-tiago", "Tiago Fanti", {
        teams: ["sd"],
        roles: [makeRole("pos_implantacao", "Pós-Implantação")],
        systems: [sysPro],
      }),
    ];

    const result = filterStageResponsibleCollaborators(collaborators, {
      role: "post",
      systemType: "Orion REG",
    });

    expect(result.recommended.map((r) => r.name)).toEqual(["Luiz Lucente"]);
    expect(result.recommended[0].badge).toBe("Líder + Pós");
  });

  it("preserva os IDs oficiais de CALENDAR_MEMBERS e calcula status de férias corretamente", () => {
    expect(resolveVacationImplantadorId("Julio Araujo")).toBe("julio-araujo");
    expect(resolveVacationImplantadorId("Rodrigo Mizuno")).toBe("rodrigo-mizuno");
    expect(resolveVacationImplantadorId("Bruno Fernandes")).toBe("bruno-fernandes");

    const vacations: Vacation[] = [
      {
        id: "v-1",
        implantador_name: "Luiz Lucente",
        implantador_id: "luiz-lucente",
        user_id: "u-luiz",
        role_label: "Líder Técnico",
        start_date: "2026-12-01",
        end_date: "2026-12-15",
        description: "Férias de dezembro",
        created_by: null,
        created_at: "2026-11-01T00:00:00Z",
        updated_at: "2026-11-01T00:00:00Z",
      },
    ];

    const activeStatus = getCollaboratorVacationStatus(
      vacations,
      { userId: "u-luiz", fullName: "Luiz Lucente" },
      new Date("2026-12-05T12:00:00Z")
    );
    expect(activeStatus.isActiveNow).toBe(true);
    expect(activeStatus.label).toContain("01/12 a 15/12");

    const upcomingStatus = getCollaboratorVacationStatus(
      vacations,
      { userId: "u-luiz", fullName: "Luiz Lucente" },
      new Date("2026-11-20T12:00:00Z")
    );
    expect(upcomingStatus.isActiveNow).toBe(false);
    expect(upcomingStatus.isUpcoming).toBe(true);
  });

  it("Radar de Cobertura marca Implantador/Pós como N/A em sistemas Legados e detecta Bus Factor 1 + férias", () => {
    const sysReg = makeSystem("orion-reg", "Orion REG", "orion");
    const sysLegacy = makeSystem("winprot", "WinProt", "legacy");

    const collaborators: OperationalCollaborator[] = [
      makeCollaborator("u-luiz", "Luiz Lucente", {
        teams: ["sd"],
        roles: [makeRole("lider_tecnico", "Líder Técnico"), makeRole("pos_implantacao", "Pós-Implantação")],
        systems: [sysReg],
      }),
      makeCollaborator("u-sd-1", "Analista Legado 1", {
        teams: ["sd"],
        roles: [makeRole("analista_sd", "Analista SD")],
        systems: [sysLegacy],
      }),
    ];

    const vacations: Vacation[] = [
      {
        id: "v-luiz",
        implantador_name: "Luiz Lucente",
        implantador_id: "luiz-lucente",
        user_id: "u-luiz",
        role_label: "Líder Técnico",
        start_date: "2026-12-02",
        end_date: "2026-12-12",
        description: null,
        created_by: null,
        created_at: "2026-11-01T00:00:00Z",
        updated_at: "2026-11-01T00:00:00Z",
      },
    ];

    const matrix = computeCoverageRiskMatrix(
      [sysReg, sysLegacy],
      collaborators,
      vacations,
      new Date("2026-11-30T12:00:00Z")
    );

    const regRow = matrix.find((r) => r.system.slug === "orion-reg")!;
    const legacyRow = matrix.find((r) => r.system.slug === "winprot")!;

    // Legado não exige Implantador nem Pós
    expect(legacyRow.cells.implantador.applicable).toBe(false);
    expect(legacyRow.cells.implantador.risk).toBe("na");
    expect(legacyRow.cells.pos_implantacao.applicable).toBe(false);
    expect(legacyRow.cells.analista_sd.risk).toBe("warning"); // Bus Factor 1

    // Orion REG tem 1 Pós entrando em férias em 2 dias -> disponível 0 -> crítico!
    expect(regRow.cells.pos_implantacao.totalActive).toBe(1);
    expect(regRow.cells.pos_implantacao.availableCount).toBe(0);
    expect(regRow.cells.pos_implantacao.risk).toBe("critical");
    expect(regRow.cells.pos_implantacao.vacationConflicts).toHaveLength(1);
  });
});
