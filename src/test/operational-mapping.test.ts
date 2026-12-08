import { describe, expect, it } from "vitest";
import { SYSTEM_BADGE_STYLES } from "@/constants/implantadorSpecialties";
import { getOperationalSystemStyle } from "@/components/Operational/OperationalBadges";
import { PERMISSION_RESOURCES } from "@/constants/permissions";
import { getPostSpecialistsBySystem } from "@/modules/dtc/presets";

describe("Mapeamento Operacional — Cores oficiais Orion, RBAC e DTC", () => {
  it("mantém o padrão oficial de cores Orion (TN vermelho, PRO azul, REG verde) em implantadorSpecialties", () => {
    expect(SYSTEM_BADGE_STYLES["Orion TN"].dotColor).toContain("#d3123f");
    expect(SYSTEM_BADGE_STYLES["Orion TN"].badgeClass).toContain("rose");
    expect(SYSTEM_BADGE_STYLES["Orion PRO"].dotColor).toContain("blue");
    expect(SYSTEM_BADGE_STYLES["Orion REG"].dotColor).toContain("emerald");
  });

  it("aplica as cores oficiais Orion e diferenciação grafite para sistemas legados em OperationalBadges", () => {
    const tn = getOperationalSystemStyle({
      name: "Orion TN",
      category: "orion",
      family: "Orion",
      color_key: "orion_tn",
    });
    const pro = getOperationalSystemStyle({
      name: "Orion PRO",
      category: "orion",
      family: "Orion",
      color_key: "orion_pro",
    });
    const reg = getOperationalSystemStyle({
      name: "Orion REG",
      category: "orion",
      family: "Orion",
      color_key: "orion_reg",
    });
    const legacy = getOperationalSystemStyle({
      name: "Siplan WebRI",
      category: "legacy",
      family: "Siplan",
      color_key: "legacy_siplan",
    });

    expect(tn.dotClass).toBe("bg-[#d3123f]");
    expect(pro.dotClass).toBe("bg-blue-600");
    expect(reg.dotClass).toBe("bg-emerald-600");
    expect(legacy.dotClass).toBe("bg-slate-500");
    expect(legacy.softClass).toContain("slate");
  });

  it("declara operational_mapping no catálogo de permissões sob Administração", () => {
    const def = PERMISSION_RESOURCES.find((r) => r.resource === "operational_mapping");
    expect(def).toBeDefined();
    expect(def?.category).toBe("Administração");
    expect(def?.actions).toEqual(["view", "manage"]);
  });

  it("remove Alana Silva e inclui Tiago Fanti no preset de Pós-Implantação de Orion PRO", () => {
    const proSpecialists = getPostSpecialistsBySystem("Orion PRO");
    expect(proSpecialists).not.toContain("Alana Silva");
    expect(proSpecialists).toContain("Marcos Fernandes");
    expect(proSpecialists).toContain("Tiago Fanti");
  });
});
