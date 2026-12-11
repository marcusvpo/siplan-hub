import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import { ConversionHomologationsTab } from "./ConversionHomologationsTab";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockResolvedValue({
        data: [
          { project_id: "p-issues", status: "pending" },
          { project_id: "p-issues", status: "pending" },
          { project_id: "p-issues", status: "pending" },
        ],
        error: null,
      }),
    })),
  },
}));

const DAY = 86_400_000;

function makeItem(overrides: Partial<ConversionQueueItem>): ConversionQueueItem {
  const now = new Date();
  return {
    id: "q-1",
    projectId: "p-1",
    clientName: "Cartório Teste",
    systemType: "Orion TN",
    sentBy: null,
    sentByName: "Implantador",
    sentAt: now,
    queueStatus: "pending",
    priority: 3,
    assignedTo: "conv-1",
    assignedToName: "Ademar Souza",
    assignedAt: now,
    startedAt: now,
    estimatedCompletion: null,
    completedAt: null,
    notes: null,
    engineStatus: null,
    deploymentDate: null,
    createdAt: now,
    updatedAt: now,
    homologationAnalyst: null,
    homologationAnalystName: null,
    homologationSentAt: new Date(now.getTime() - 2 * DAY),
    homologationStatus: null,
    currentRoundNumber: 1,
    lastHomologationScope: "Completa",
    ...overrides,
  };
}

const items: ConversionQueueItem[] = [
  makeItem({ id: "awaiting-free", projectId: "p-a", clientName: "Cartório Aguardando", queueStatus: "awaiting_homologation" }),
  makeItem({
    id: "awaiting-linked",
    projectId: "p-b",
    clientName: "Cartório Vinculado",
    queueStatus: "awaiting_homologation",
    homologationAnalyst: "impl-1",
    homologationAnalystName: "Ricardo Vieira",
  }),
  makeItem({
    id: "homologating",
    projectId: "p-c",
    clientName: "Cartório Homologando",
    queueStatus: "homologation",
    homologationAnalyst: "impl-2",
    homologationAnalystName: "Rodrigo Brites",
  }),
  makeItem({
    id: "issues",
    projectId: "p-issues",
    clientName: "Cartório Devolvido",
    queueStatus: "homologation_issues",
    homologationStatus: "rejected",
  }),
  makeItem({
    id: "partial",
    projectId: "p-partial",
    clientName: "Cartório Parcial",
    queueStatus: "homologation_issues",
    homologationStatus: "partially_approved",
    currentRoundNumber: 2,
  }),
  makeItem({ id: "approved", projectId: "p-d", clientName: "Cartório Aprovado", queueStatus: "approved", homologationStatus: "approved" }),
  makeItem({
    id: "done-recent",
    projectId: "p-e",
    clientName: "Cartório Concluído Recente",
    queueStatus: "done",
    homologationStatus: "approved",
    completedAt: new Date(Date.now() - 5 * DAY),
  }),
  makeItem({
    id: "done-old",
    projectId: "p-f",
    clientName: "Cartório Concluído Antigo",
    queueStatus: "done",
    homologationStatus: "approved",
    completedAt: new Date(Date.now() - 60 * DAY),
  }),
  makeItem({ id: "pending", projectId: "p-g", clientName: "Cartório Na Fila", queueStatus: "pending" }),
  makeItem({ id: "in-progress", projectId: "p-h", clientName: "Cartório Convertendo", queueStatus: "in_progress" }),
];

function renderTab(props: Partial<React.ComponentProps<typeof ConversionHomologationsTab>> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onOpenDetails = vi.fn();
  const onResendRound = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <ConversionHomologationsTab
        items={items}
        canWrite
        onOpenDetails={onOpenDetails}
        onResendRound={onResendRound}
        {...props}
      />
    </QueryClientProvider>,
  );
  return { onOpenDetails, onResendRound };
}

describe("ConversionHomologationsTab", () => {
  it("distribui cada status na raia correta", () => {
    renderTab();

    const implementation = screen.getByTestId("conversion-homologation-lane-implementation");
    const adjustments = screen.getByTestId("conversion-homologation-lane-adjustments");
    const approved = screen.getByTestId("conversion-homologation-lane-approved");

    expect(within(implementation).getByText("Cartório Aguardando")).toBeInTheDocument();
    expect(within(implementation).getByText("Aguardando implantador assumir")).toBeInTheDocument();
    expect(within(implementation).getByText("Cartório Vinculado")).toBeInTheDocument();
    expect(
      within(implementation).getByText("Vinculada a Ricardo Vieira, não iniciada"),
    ).toBeInTheDocument();
    expect(within(implementation).getByText("Cartório Homologando")).toBeInTheDocument();
    expect(within(implementation).getByText("Homologando · Rodrigo Brites")).toBeInTheDocument();
    expect(within(implementation).getByText("Vez do implantador")).toBeInTheDocument();

    expect(within(adjustments).getByText("Cartório Devolvido")).toBeInTheDocument();
    expect(within(adjustments).getByText("Cartório Parcial")).toBeInTheDocument();
    expect(within(adjustments).getByText("Aprovada parcialmente")).toBeInTheDocument();
    expect(within(adjustments).getByText("Vez da Conversão")).toBeInTheDocument();

    expect(within(approved).getByText("Cartório Aprovado")).toBeInTheDocument();
    expect(within(approved).getByText("Cartório Concluído Recente")).toBeInTheDocument();
    expect(within(approved).queryByText("Cartório Concluído Antigo")).not.toBeInTheDocument();
    expect(within(approved).getByText("Pronta para a virada")).toBeInTheDocument();

    expect(screen.queryByText("Cartório Na Fila")).not.toBeInTheDocument();
    expect(screen.queryByText("Cartório Convertendo")).not.toBeInTheDocument();
  });

  it("mostra o histórico de concluídas antigas sob demanda", () => {
    renderTab();
    const approved = screen.getByTestId("conversion-homologation-lane-approved");
    fireEvent.click(within(approved).getByRole("button", { name: "Mostrar histórico (1)" }));
    expect(within(approved).getByText("Cartório Concluído Antigo")).toBeInTheDocument();
  });

  it("oferece Reenviar R#N+1 para devolvidas quando pode escrever", () => {
    const { onResendRound, onOpenDetails } = renderTab();
    const adjustments = screen.getByTestId("conversion-homologation-lane-adjustments");

    const resend = within(adjustments).getByRole("button", { name: "Reenviar R#2" });
    fireEvent.click(resend);
    expect(onResendRound).toHaveBeenCalledWith(expect.objectContaining({ id: "issues" }));
    expect(onOpenDetails).not.toHaveBeenCalled();

    expect(within(adjustments).getByRole("button", { name: "Reenviar R#3" })).toBeInTheDocument();
  });

  it("oculta Reenviar sem permissão de escrita", () => {
    renderTab({ canWrite: false });
    expect(screen.queryByRole("button", { name: /Reenviar R#/ })).not.toBeInTheDocument();
  });

  it("exibe a contagem de apontamentos pendentes por projeto", async () => {
    renderTab();
    const adjustments = screen.getByTestId("conversion-homologation-lane-adjustments");
    await waitFor(() =>
      expect(within(adjustments).getByText("3 apontamentos")).toBeInTheDocument(),
    );
  });

  it("abre os detalhes ao clicar no card", () => {
    const { onOpenDetails } = renderTab();
    fireEvent.click(screen.getByText("Cartório Aprovado"));
    expect(onOpenDetails).toHaveBeenCalledWith(expect.objectContaining({ id: "approved" }));
  });

  it("destaca com a etiqueta Minha as conversões do usuário logado", () => {
    renderTab({
      currentUserId: "conv-2",
      items: [
        makeItem({ id: "mine", projectId: "p-m", clientName: "Cartório Meu", queueStatus: "awaiting_homologation", assignedTo: "conv-2" }),
        makeItem({ id: "other", projectId: "p-o", clientName: "Cartório Outro", queueStatus: "awaiting_homologation" }),
      ],
    });
    const mine = screen.getByTestId("conversion-homologation-card-mine");
    const other = screen.getByTestId("conversion-homologation-card-other");
    expect(mine).toHaveClass("border-l-2", "border-l-primary");
    expect(within(mine).getByText("Minha")).toBeInTheDocument();
    expect(within(other).queryByText("Minha")).not.toBeInTheDocument();
  });
});
