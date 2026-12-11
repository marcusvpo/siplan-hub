import { describe, expect, it } from "vitest";
import {
  computeSafeDaysElapsed,
  formatConversionPersonName,
  formatDateOnlyPtBr,
  getConversionInitials,
  getConversionQueueStatusMeta,
  getHomologationDeadline,
  getLastBusinessDayBefore,
  getStalePendingReason,
  isActiveConversionQueueItem,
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
    expect(meta.label).toBe("Aprovada parcialmente");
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

function isoLocal(date: Date | null): string | null {
  if (!date) return null;
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${mm}-${dd}`;
}

describe("prazo da homologação (último dia útil antes da Implantação Fase 1)", () => {
  it("início na segunda → sexta anterior", () => {
    expect(isoLocal(getLastBusinessDayBefore("2026-11-16"))).toBe("2026-11-13");
  });

  it("início na quarta → terça", () => {
    expect(isoLocal(getLastBusinessDayBefore("2026-11-18"))).toBe("2026-11-17");
  });

  it("início na segunda após feriado na sexta → quinta", () => {
    // 03/04/2026 (sexta) é feriado (Paixão de Cristo)
    expect(isoLocal(getLastBusinessDayBefore("2026-04-06"))).toBe("2026-04-02");
  });

  it("trata startDate ISO com hora UTC sem deslocar o dia", () => {
    expect(isoLocal(getLastBusinessDayBefore("2026-11-16T15:00:00.000Z"))).toBe("2026-11-13");
  });

  it("retorna null sem data", () => {
    expect(getLastBusinessDayBefore(null)).toBeNull();
    expect(getLastBusinessDayBefore("")).toBeNull();
  });

  it("monta o rótulo com o dia da semana real", () => {
    const now = new Date(2026, 10, 1, 12).getTime();
    expect(getHomologationDeadline("2026-11-18", now).label).toBe("até 17/11 (Ter)");
    expect(getHomologationDeadline("2026-11-16", now).label).toBe("até 13/11 (Sex)");
    expect(getHomologationDeadline(null, now).label).toBe("Sem data de implantação");
  });

  it("marca como vencido quando o prazo já passou", () => {
    const now = new Date(2026, 10, 20, 12).getTime();
    const info = getHomologationDeadline("2026-11-18", now);
    expect(info.tone).toBe("overdue");
    expect(info.label).toBe("vencido em 17/11");
  });
});

describe("Novas Conversões: pendentes fora da fila", () => {
  const base = { queueStatus: "pending" };

  it("projeto pausado (blocked)", () => {
    expect(getStalePendingReason({ ...base, projectGlobalStatus: "blocked" })).toBe("paused");
  });

  it("Implantação ou Pós-Implantação iniciada, ou projeto concluído", () => {
    expect(getStalePendingReason({ ...base, projectGlobalStatus: "done" })).toBe(
      "implementation_started",
    );
    expect(
      getStalePendingReason({ ...base, projectImplementationStatus: "in-progress" }),
    ).toBe("implementation_started");
    expect(getStalePendingReason({ ...base, projectImplementationStatus: "done" })).toBe(
      "implementation_started",
    );
    expect(getStalePendingReason({ ...base, projectPostStatus: "in-progress" })).toBe(
      "implementation_started",
    );
  });

  it("pendente com projeto em andamento normal continua na fila", () => {
    const item = {
      ...base,
      projectGlobalStatus: "in-progress",
      projectImplementationStatus: "todo",
      projectPostStatus: "todo",
    };
    expect(getStalePendingReason(item)).toBeNull();
    expect(isActiveConversionQueueItem(item)).toBe(true);
  });

  it("só se aplica a itens pending", () => {
    const item = { queueStatus: "in_progress", projectImplementationStatus: "done" };
    expect(getStalePendingReason(item)).toBeNull();
    expect(isActiveConversionQueueItem(item)).toBe(true);
    expect(
      isActiveConversionQueueItem({ ...base, projectImplementationStatus: "done" }),
    ).toBe(false);
  });
});
