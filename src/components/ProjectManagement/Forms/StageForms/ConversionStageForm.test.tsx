import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { ConversionStageV2 } from "@/types/ProjectV2";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import {
  stripConversionSyncedFields,
  transformToDB,
  transformToProjectV3,
} from "@/utils/project-transformers";
import { ConversionStageForm } from "./ConversionStageForm";

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ hasPermission: () => true, canEditProjects: true }),
}));

vi.mock("@/hooks/useConversionIssues", () => ({
  useConversionIssues: () => ({
    issues: [
      { id: "i1", status: "open" },
      { id: "i2", status: "in_progress" },
      { id: "i3", status: "resolved" },
    ],
  }),
}));

vi.mock("@/utils/conversion-queue-status", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/utils/conversion-queue-status")>();
  return {
    ...original,
    getHomologationDeadline: () => ({
      deadline: new Date(2026, 11, 18),
      daysRemaining: 7,
      tone: "warning",
      label: "até 18/12",
      textClass: "",
    }),
  };
});

vi.mock("@/components/ui/autocomplete-input", () => ({
  AutocompleteInput: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <input
      aria-label="Responsável Homolog."
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

const baseStage: ConversionStageV2 = {
  status: "in-progress",
  homologationStatus: "Inadequado",
  homologationResponsible: "Luciane Lima",
  homologationDate: new Date(2026, 11, 18),
};

const conversionItem = {
  id: "queue-1",
  projectId: "project-1",
  systemType: "Orion TN",
  sentBy: null,
  sentByName: "Implantador",
  sentAt: new Date(2026, 10, 1),
  queueStatus: "homologation_issues",
  priority: 3,
  assignedTo: "user-1",
  assignedToName: "Bruno Fernandes",
  assignedAt: new Date(2026, 10, 2),
  startedAt: new Date(2026, 10, 2),
  estimatedCompletion: null,
  completedAt: null,
  notes: null,
  engineStatus: null,
  deploymentDate: "2026-12-21",
  createdAt: new Date(2026, 10, 1),
  updatedAt: new Date(2026, 11, 10),
  homologationStatus: "returned_issues",
  currentRoundNumber: 2,
  workStage: "converting",
} as ConversionQueueItem;

function renderForm(props: {
  stage?: ConversionStageV2;
  item?: ConversionQueueItem;
  onUpdate?: (u: Partial<ConversionStageV2>) => void;
}) {
  return render(
    <MemoryRouter>
      <ConversionStageForm
        stage={props.stage ?? baseStage}
        canEditProjects
        isInConversionQueue={Boolean(props.item)}
        sendingToConversion={false}
        conversionItem={props.item}
        projectId="project-1"
        systemType="Orion TN"
        onUpdate={props.onUpdate ?? vi.fn()}
        onSendToConversion={vi.fn()}
        onRemoveFromQueue={vi.fn().mockResolvedValue(true)}
      />
    </MemoryRouter>,
  );
}

describe("ConversionStageForm", () => {
  it("com item na fila mostra o resumo da conversão e deixa os campos de homologação somente leitura", () => {
    renderForm({ item: conversionItem });

    const summary = screen.getByTestId("conversion-summary");
    expect(within(summary).getByText("Resumo da Conversão")).toBeInTheDocument();
    expect(within(summary).getByText(/Rodada #2 · Devolvida para ajustes/)).toBeInTheDocument();
    expect(within(summary).getByText("até 18/12")).toBeInTheDocument();
    expect(within(summary).getByText("Bruno Fernandes")).toBeInTheDocument();
    expect(within(summary).getByText("Convertendo")).toBeInTheDocument();
    expect(within(summary).getByText("2")).toBeInTheDocument();
    expect(within(summary).getByRole("link", { name: /Abrir na Conversão/ })).toHaveAttribute(
      "href",
      "/conversion/atividades?projectId=project-1",
    );

    expect(screen.getByTestId("homologation-status-readonly")).toHaveTextContent("Inadequado");
    expect(screen.getByTestId("homologation-responsible-readonly")).toHaveTextContent(
      "Luciane Lima",
    );
    expect(screen.getByTestId("homologation-deadline-readonly")).toHaveTextContent("18/12/2026");
    expect(screen.getByText("Prazo da homologação")).toBeInTheDocument();
    expect(screen.queryByText("Agendado Para (Homolog.)")).not.toBeInTheDocument();
    expect(screen.getAllByText("Sincronizado da Conversão")).toHaveLength(3);

    expect(screen.queryByRole("combobox", { name: "Status Homologação" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Responsável Homolog.")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Prazo da homologação")).not.toBeInTheDocument();
  });

  it("sem implantador definido mostra todos os implantadores do sistema", () => {
    renderForm({
      item: conversionItem,
      stage: { ...baseStage, homologationResponsible: undefined },
    });

    expect(screen.getByTestId("homologation-responsible-readonly")).toHaveTextContent(
      "Todos implantadores do sistema Orion TN",
    );
  });

  it("sem item na fila mantém os campos editáveis e não mostra o resumo", () => {
    renderForm({});

    expect(screen.queryByTestId("conversion-summary")).not.toBeInTheDocument();
    expect(screen.queryByText("Sincronizado da Conversão")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Status Homologação" })).toBeInTheDocument();
    expect(screen.getByLabelText("Responsável Homolog.")).toHaveValue("Luciane Lima");
    expect(screen.getByLabelText("Prazo da homologação")).toBeEnabled();
  });
});

describe("Etapa 3 sincronizada pela Conversão (transformers)", () => {
  it("lê as colunas sincronizadas para o estágio de conversão", () => {
    const project = transformToProjectV3({
      id: "project-1",
      client_name: "Cliente",
      conversion_status: "in-progress",
      conversion_responsible: "Bruno Fernandes",
      conversion_start_date: "2026-11-02",
      conversion_homologation_status: "Parcialmente Adequado",
      conversion_homologation_workflow_status: "partially_approved",
      conversion_homologation_responsible: "Luciane Lima",
      conversion_homologation_date: "2026-12-18",
      conversion_homologation_complete: false,
    });

    const stage = project.stages.conversion;
    expect(stage.status).toBe("in-progress");
    expect(stage.responsible).toBe("Bruno Fernandes");
    expect(stage.startDate).toBeInstanceOf(Date);
    expect(stage.homologationStatus).toBe("Parcialmente Adequado");
    expect(stage.homologationWorkflowStatus).toBe("partially_approved");
    expect(stage.homologationResponsible).toBe("Luciane Lima");
    expect(stage.homologationDate).toBeInstanceOf(Date);
    expect(stage.homologationComplete).toBe(false);
  });

  it("não regrava os campos sincronizados quando removidos do payload", () => {
    const project = transformToProjectV3({
      id: "project-1",
      client_name: "Cliente",
      conversion_status: "in-progress",
      conversion_homologation_status: "Inadequado",
      conversion_homologation_responsible: "Luciane Lima",
      conversion_homologation_date: "2026-12-18",
    });

    const stripped = stripConversionSyncedFields(project);
    expect(project.stages.conversion.homologationStatus).toBe("Inadequado");
    expect("homologationStatus" in stripped.stages.conversion).toBe(false);

    const row = JSON.parse(JSON.stringify(transformToDB(stripped, project)));
    expect(row).not.toHaveProperty("conversion_homologation_status");
    expect(row).not.toHaveProperty("conversion_homologation_responsible");
    expect(row).not.toHaveProperty("conversion_homologation_date");
    expect(row.conversion_status).toBe("in-progress");
  });
});
