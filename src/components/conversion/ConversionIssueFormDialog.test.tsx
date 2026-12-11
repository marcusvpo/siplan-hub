import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ConversionIssueFormDialog } from "./ConversionIssueFormDialog";

const createMutateAsync = vi.fn();

vi.mock("@/hooks/useConversionIssues", () => ({
  ISSUE_KIND_LABELS: {
    post_golive: "Pós-Implantação",
    pending_leg: "Sistema / Perna Pendente",
    homologation_followup: "Complemento de Homologação",
  },
  useConversionIssues: () => ({
    createIssue: { mutateAsync: createMutateAsync, isPending: false },
    editIssue: { mutateAsync: vi.fn(), isPending: false },
  }),
}));

vi.mock("@/hooks/useTeamAreas", () => ({
  useTeamAreas: () => ({
    members: [{ id: "u-ademar", name: "Ademar Souza", area: "conversion" }],
  }),
}));

function renderDialog(props: Partial<Parameters<typeof ConversionIssueFormDialog>[0]> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onCreated = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <ConversionIssueFormDialog
        open
        onOpenChange={onOpenChange}
        projectId="project-1"
        projectName="Cartório Finalizado"
        queueId="queue-1"
        defaultAssigneeId="u-ademar"
        onCreated={onCreated}
        reportedByName="Usuario"
        {...props}
      />
    </QueryClientProvider>,
  );
  return { onCreated, onOpenChange };
}

describe("ConversionIssueFormDialog", () => {
  beforeEach(() => {
    createMutateAsync.mockReset();
    createMutateAsync.mockResolvedValue({ project_id: "project-1" });
  });

  it("usa o padrão de rolagem e mostra o projeto fixo", () => {
    renderDialog();

    expect(screen.getByTestId("conversion-issue-form-dialog")).toHaveClass(
      "flex",
      "flex-col",
      "overflow-hidden",
      "p-0",
      "sm:p-0",
      "max-w-2xl",
    );
    expect(screen.getByTestId("conversion-issue-form-body")).toHaveClass(
      "min-h-0",
      "flex-1",
      "overflow-y-auto",
    );
    expect(screen.getByTestId("conversion-issue-form-project")).toHaveTextContent(
      "Cartório Finalizado",
    );
    expect(screen.queryByText("Selecione o projeto")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Responsável" })).toHaveTextContent(
      "Ademar Souza",
    );
    expect(screen.getByText("Chamado 0800")).toBeInTheDocument();
  });

  it("cria a pendência com projeto, fila e responsável e chama onCreated", async () => {
    const { onCreated, onOpenChange } = renderDialog();

    fireEvent.change(screen.getByLabelText(/Título/), { target: { value: "Faltou acervo" } });
    fireEvent.change(screen.getByLabelText(/Descrição/), {
      target: { value: "Livros antigos não migrados" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar pendência" }));

    await waitFor(() => expect(createMutateAsync).toHaveBeenCalledTimes(1));
    expect(createMutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: "project-1",
        queueId: "queue-1",
        title: "Faltou acervo",
        assignedTo: "u-ademar",
        assignedToName: "Ademar Souza",
        status: "open",
        reportedBy: "Usuario",
      }),
    );
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
