import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import type { HomologationRoundWithDetails } from "@/hooks/useHomologationRounds";
import { CompleteConversionDialog } from "./CompleteConversionDialog";

const mutate = vi.fn();
let mockRounds: HomologationRoundWithDetails[] = [];

vi.mock("@/hooks/useCompleteConversion", () => ({
  useCompleteConversion: () => ({ mutate, isPending: false }),
}));

vi.mock("@/hooks/useHomologationRounds", () => ({
  useHomologationRounds: () => ({ rounds: mockRounds, isLoading: false }),
}));

const baseItem: ConversionQueueItem = {
  id: "queue-1",
  projectId: "project-1",
  clientName: "Cartório de Teste",
  ticketNumber: "123456",
  systemType: "Orion REG",
  legacySystem: "Sistema Antigo",
  sentBy: null,
  sentByName: "Sistema",
  sentAt: new Date("2026-12-01T12:00:00Z"),
  queueStatus: "approved",
  priority: 3,
  assignedTo: "user-1",
  assignedToName: "Ademar Souza",
  assignedAt: null,
  startedAt: null,
  estimatedCompletion: null,
  completedAt: null,
  notes: null,
  engineStatus: null,
  deploymentDate: "2027-01-18",
  createdAt: new Date("2026-12-01T12:00:00Z"),
  updatedAt: new Date("2026-12-01T12:00:00Z"),
  currentRoundNumber: 2,
  currentRoundId: "round-2",
};

function makeRound(items: HomologationRoundWithDetails["items"]): HomologationRoundWithDetails {
  return {
    id: "round-2",
    round_number: 2,
    items,
    artifacts: [],
  } as unknown as HomologationRoundWithDetails;
}

function makeItem(
  id: string,
  status: "pending" | "fixed" | "validated",
  routine: string | null,
  description: string,
): HomologationRoundWithDetails["items"][number] {
  return {
    id,
    round_id: "round-2",
    project_id: "project-1",
    routine_name: routine,
    description,
    status,
    evidence_urls: [],
    resolution_note: null,
    resolved_by: null,
    resolved_by_name: null,
    resolved_at: null,
    created_by: null,
    created_by_name: null,
    created_at: "2026-12-05T12:00:00Z",
    updated_at: "2026-12-05T12:00:00Z",
  } as HomologationRoundWithDetails["items"][number];
}

function renderDialog() {
  return render(<CompleteConversionDialog open onOpenChange={vi.fn()} item={baseItem} />);
}

describe("CompleteConversionDialog", () => {
  beforeEach(() => {
    mutate.mockReset();
    mockRounds = [];
  });

  it("usa o layout com corpo rolável e mostra o resumo", () => {
    renderDialog();
    expect(screen.getByTestId("complete-conversion-dialog")).toHaveClass(
      "flex",
      "flex-col",
      "overflow-hidden",
      "p-0",
      "sm:max-h-[90dvh]",
    );
    expect(screen.getByTestId("complete-conversion-body")).toHaveClass(
      "min-h-0",
      "flex-1",
      "overflow-y-auto",
    );
    expect(screen.getByText("Cartório de Teste")).toBeInTheDocument();
    expect(screen.getByText("Rodada #2")).toBeInTheDocument();
  });

  it("com o switch desligado conclui direto, sem pendências", () => {
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: /Concluir conversão/ }));
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0][0]).toMatchObject({ p_queue_id: "queue-1", p_issues: [] });
  });

  it("com o switch ligado e sem pendências bloqueia o botão", () => {
    renderDialog();
    fireEvent.click(screen.getByRole("switch", { name: /Concluir com pendências/ }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Marque ou adicione ao menos uma pendência.",
    );
    const submit = screen.getByRole("button", { name: /Concluir conversão/ });
    expect(submit).toBeDisabled();
    fireEvent.click(submit);
    expect(mutate).not.toHaveBeenCalled();

    // Pendência sem título também bloqueia.
    fireEvent.click(screen.getByRole("button", { name: /Adicionar pendência/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("Informe o título");
    expect(screen.getByRole("button", { name: /Concluir com 1 pendência/ })).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Título/), { target: { value: "Ajustar selos" } });
    fireEvent.click(screen.getByRole("button", { name: /Concluir com 1 pendência/ }));
    expect(mutate.mock.calls[0][0].p_issues).toEqual([
      {
        title: "Ajustar selos",
        description: null,
        priority: "medium",
        ticket_number_0800: null,
      },
    ]);
  });

  it("apontamento aberto aparece pré-marcado e vai no payload com source_round_item_id", () => {
    const longDescription = "x".repeat(120);
    mockRounds = [
      makeRound([
        makeItem("item-1", "pending", "Livro 2", "Matrículas sem averbação"),
        makeItem("item-2", "pending", null, longDescription),
        makeItem("item-3", "fixed", "Selos", "Já corrigido"),
      ]),
    ];
    renderDialog();
    fireEvent.click(screen.getByRole("switch", { name: /Concluir com pendências/ }));

    const first = screen.getByRole("checkbox", { name: /Livro 2/ });
    expect(first).toBeChecked();
    expect(screen.queryByText("Já corrigido")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Concluir com 2 pendências/ }));
    expect(mutate.mock.calls[0][0].p_issues).toEqual([
      {
        title: "Livro 2",
        description: "Matrículas sem averbação",
        priority: "medium",
        source_round_item_id: "item-1",
      },
      {
        title: "x".repeat(80),
        description: longDescription,
        priority: "medium",
        source_round_item_id: "item-2",
      },
    ]);
  });

  it("desmarcar um apontamento o tira do payload", () => {
    mockRounds = [makeRound([makeItem("item-1", "pending", "Livro 2", "Matrículas")])];
    renderDialog();
    fireEvent.click(screen.getByRole("switch", { name: /Concluir com pendências/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Livro 2/ }));
    expect(screen.getByRole("button", { name: /Concluir conversão/ })).toBeDisabled();
  });
});
