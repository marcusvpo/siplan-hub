import { describe, expect, it } from "vitest";
import {
  computeSafeDaysElapsed,
  formatConversionPersonName,
  formatDateOnlyPtBr,
  getConversionInitials,
  getConversionQueueStatusMeta,
  isProjectClosedWithActiveConversion,
  normalizeProjectHomologationStatus,
  resolveConversionQueueStatus,
} from "@/utils/conversion-queue-status";

describe("status da fila de conversão (desacoplada do projeto)", () => {
  it.each(["pending", "in_progress", "awaiting_homologation", "homologation", "homologation_issues"])(
    "preserva o status %s da fila mesmo quando projects.conversion_status é done",
    (queueStatus) => {
      expect(resolveConversionQueueStatus(queueStatus, "done")).toBe(queueStatus);
    },
  );

  it.each([
    ["pending", "in-progress"],
    ["in_progress", "in-progress"],
    ["awaiting_homologation", "in-progress"],
    ["homologation_issues", "blocked"],
    ["done", "done"],
    ["cancelled", "todo"],
  ])("preserva o estado específico %s enquanto o projeto está %s", (queueStatus, projectStatus) => {
    expect(resolveConversionQueueStatus(queueStatus, projectStatus)).toBe(queueStatus);
  });

  it("usa pending como fallback para registros sem status ou desconhecidos", () => {
    expect(resolveConversionQueueStatus(null, "in-progress")).toBe("pending");
    expect(resolveConversionQueueStatus(undefined, "done")).toBe("pending");
  });

  it("identifica projetos finalizados com conversão ainda ativa", () => {
    expect(isProjectClosedWithActiveConversion("done", "in-progress", "in_progress")).toBe(true);
    expect(isProjectClosedWithActiveConversion("in-progress", "done", "homologation_issues")).toBe(true);
    expect(isProjectClosedWithActiveConversion("done", "done", "done")).toBe(false);
    expect(isProjectClosedWithActiveConversion("done", "done", "cancelled")).toBe(false);
  });

  it("mapeia status de homologação canônicos e legados", () => {
    expect(normalizeProjectHomologationStatus("Adequado")).toBe("Adequado");
    expect(normalizeProjectHomologationStatus("approved")).toBe("Adequado");
    expect(normalizeProjectHomologationStatus("Parcialmente Adequado")).toBe("Parcialmente Adequado");
    expect(normalizeProjectHomologationStatus("partially_approved")).toBe("Parcialmente Adequado");
    expect(normalizeProjectHomologationStatus("with_issues")).toBe("Inadequado");
    expect(normalizeProjectHomologationStatus("Aguardando Adequação")).toBe("Aguardando Adequação");
  });

  it("retorna metadados de aprovação parcial quando homologation_issues tem homologationStatus partially_approved", () => {
    const meta = getConversionQueueStatusMeta("homologation_issues", "partially_approved");
    expect(meta.label).toBe("Parcialmente Aprovada");
  });

  it("formata YYYY-MM-DD sem deslocamento de fuso horário", () => {
    expect(formatDateOnlyPtBr("2026-09-15")).toBe("15/09/2026");
    expect(formatDateOnlyPtBr("2026-01-01")).toBe("01/01/2026");
    expect(formatDateOnlyPtBr(null)).toBe("—");
  });

  it("formata e-mails corporativos para nomes legíveis e extrai iniciais", () => {
    expect(formatConversionPersonName("ademar.souza@siplan.com.br")).toBe("Ademar Souza");
    expect(formatConversionPersonName("Luciane Lima")).toBe("Luciane Lima");
    expect(formatConversionPersonName(null)).toBe("");
    expect(getConversionInitials("ademar.souza@siplan.com.br")).toBe("AS");
    expect(getConversionInitials("Luciane Lima")).toBe("LL");
  });

  it("calcula SLA em dias de forma segura", () => {
    const now = new Date("2026-12-10T12:00:00Z").getTime();
    expect(computeSafeDaysElapsed("2026-12-06T12:00:00Z", now)).toBe(4);
    expect(computeSafeDaysElapsed("invalid-date", now)).toBe(0);
    expect(computeSafeDaysElapsed(null, now)).toBe(0);
  });
});
