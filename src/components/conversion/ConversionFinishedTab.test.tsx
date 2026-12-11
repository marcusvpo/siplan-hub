import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import { ConversionFinishedTab } from "./ConversionFinishedTab";

vi.mock("@/hooks/useConversionIssues", () => ({
  useConversionIssues: () => ({
    issues: [
      { id: "i-1", projectId: "p-issue", status: "open" },
      { id: "i-2", projectId: "p-issue", status: "in_progress" },
      { id: "i-3", projectId: "p-clean", status: "resolved" },
    ],
  }),
}));

vi.mock("./ConversionIssueFormDialog", () => ({
  ConversionIssueFormDialog: ({
    open,
    projectId,
    projectName,
    defaultAssigneeId,
  }: {
    open: boolean;
    projectId: string;
    projectName?: string;
    defaultAssigneeId?: string | null;
  }) =>
    open ? (
      <div
        data-testid="mock-issue-form-dialog"
        data-project-id={projectId}
        data-assignee={defaultAssigneeId ?? ""}
      >
        {projectName}
      </div>
    ) : null,
}));

function makeItem(overrides: Partial<ConversionQueueItem>): ConversionQueueItem {
  const now = new Date("2026-12-01T12:00:00Z");
  return {
    id: "q-1",
    projectId: "p-1",
    clientName: "Cartório Teste",
    systemType: "Orion TN",
    sentBy: null,
    sentByName: "Implantador",
    sentAt: now,
    queueStatus: "done",
    priority: 3,
    assignedTo: "conv-1",
    assignedToName: "Ademar Souza",
    assignedAt: now,
    startedAt: now,
    estimatedCompletion: null,
    completedAt: now,
    notes: null,
    engineStatus: null,
    deploymentDate: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

const items: ConversionQueueItem[] = [
  makeItem({ id: "done-issue", projectId: "p-issue", clientName: "Cartório Com Pendência" }),
  makeItem({ id: "done-clean", projectId: "p-clean", clientName: "Cartório Finalizado" }),
  makeItem({
    id: "stale",
    projectId: "p-stale",
    clientName: "Cartório Implantação Concluída",
    queueStatus: "pending",
    assignedTo: null,
    assignedToName: null,
    completedAt: null,
    projectImplementationStatus: "done",
  }),
  makeItem({
    id: "pending-ok",
    projectId: "p-new",
    clientName: "Cartório Novo",
    queueStatus: "pending",
    projectImplementationStatus: "todo",
  }),
];

function renderTab() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onOpenDetails = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <ConversionFinishedTab
        items={items}
        canWrite
        currentUserId="conv-1"
        onOpenDetails={onOpenDetails}
      />
    </QueryClientProvider>,
  );
  return { onOpenDetails };
}

describe("ConversionFinishedTab", () => {
  it("mostra finalizadas com pendência no topo, fora do colapsável", () => {
    const { onOpenDetails } = renderTab();
    const top = screen.getByTestId("conversion-finished-with-issues");
    expect(within(top).getByText("Cartório Com Pendência")).toBeInTheDocument();
    expect(within(top).getByText("Pendência · 2")).toBeInTheDocument();

    const collapsible = screen.getByTestId("conversion-finished-collapsible");
    expect(within(collapsible).queryByText("Cartório Com Pendência")).not.toBeInTheDocument();

    fireEvent.click(within(top).getByText("Cartório Com Pendência"));
    expect(onOpenDetails).toHaveBeenCalledWith(expect.objectContaining({ id: "done-issue" }));
  });

  it("deixa as concluídas sem pendência no colapsável fechado", () => {
    renderTab();
    const toggle = screen.getByRole("button", { name: /100% finalizadas \(1\)/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Cartório Finalizado")).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(
      within(screen.getByTestId("conversion-finished-finalized-list")).getByText(
        "Cartório Finalizado",
      ),
    ).toBeInTheDocument();
  });

  it("mostra pendente com Implantação concluída em Fora da fila", () => {
    renderTab();
    const outOfQueue = screen.getByTestId("conversion-finished-out-of-queue");
    expect(within(outOfQueue).getByText("Cartório Implantação Concluída")).toBeInTheDocument();
    expect(within(outOfQueue).getByText("Implantação já iniciada")).toBeInTheDocument();
    expect(screen.queryByText("Cartório Novo")).not.toBeInTheDocument();
  });

  it("abre o diálogo de pendência com o projeto e o responsável preenchidos", () => {
    const { onOpenDetails } = renderTab();
    const top = screen.getByTestId("conversion-finished-with-issues");
    fireEvent.click(within(top).getByText("Registrar pendência"));

    const dialog = screen.getByTestId("mock-issue-form-dialog");
    expect(dialog).toHaveAttribute("data-project-id", "p-issue");
    expect(dialog).toHaveAttribute("data-assignee", "conv-1");
    expect(onOpenDetails).not.toHaveBeenCalled();
  });
});
