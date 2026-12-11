import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ConversionEngineItem } from "@/hooks/useConversionEngines";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import Conversion from "./Conversion";
import ConversionEngines from "./ConversionEngines";

const renderWithProviders = (ui: React.ReactElement) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
};

const mocks = vi.hoisted(() => ({
  useConversionQueue: vi.fn(),
  useConversionEngines: vi.fn(),
  updateEngine: vi.fn(),
  deleteEngine: vi.fn(),
  createEngine: vi.fn(),
}));

vi.mock("@/hooks/useConversionQueue", () => ({
  useConversionQueue: () => mocks.useConversionQueue(),
}));

vi.mock("@/hooks/useConversionEngines", () => ({
  useConversionEngines: () => mocks.useConversionEngines(),
  useConversionEnginesCatalogSummary: () => ({ catalog: [] }),
  useRequestConversionEngine: () => ({ requestEngine: vi.fn(), isRequesting: false }),
  findMatchingCatalogEngine: () => null,
}));

vi.mock("@/hooks/useHomologationRounds", () => ({
  useHomologationRounds: () => ({
    rounds: [],
    currentRound: null,
    isLoading: false,
    createRound: { mutateAsync: vi.fn(), isPending: false },
    assumeRound: { mutateAsync: vi.fn(), isPending: false },
    releaseRound: { mutateAsync: vi.fn(), isPending: false },
    submitVerdict: { mutateAsync: vi.fn(), isPending: false },
  }),
  openConversionArtifact: vi.fn(),
}));

vi.mock("@/hooks/useOperationalImplementers", () => ({
  useOperationalImplementers: () => ({
    implementers: [],
    isLoading: false,
    getImplementersForSystem: () => [],
    normalizeSystemToSlug: () => null,
  }),
}));

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => true,
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    team: "conversion",
    fullName: "Analista Mobile",
    user: {
      id: "user-1",
      email: "analista@siplan.com.br",
      user_metadata: { full_name: "Analista Mobile" },
    },
  }),
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ hasPermission: () => true }),
}));

vi.mock("@/hooks/useTeamAreas", () => ({
  useTeamAreas: () => ({ members: [] }),
}));

vi.mock("@/hooks/useConversionIssues", () => ({
  useConversionIssues: () => ({ issues: [] }),
}));

vi.mock("@/components/conversion/ConversionIssuesTab", () => ({
  ConversionIssuesTab: () => <div data-testid="mock-conversion-issues" />,
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const createQueueItem = (
  id: string,
  clientName: string,
  queueStatus: string,
): ConversionQueueItem => ({
  id,
  projectId: `project-${id}`,
  clientName,
  ticketNumber: `80${id}`,
  systemType: "Orion TN com identificação extensa",
  legacySystem: "Sistema legado com nome muito comprido",
  sentBy: null,
  sentByName: "Equipe de implantação",
  sentAt: new Date("2026-08-20T12:00:00Z"),
  queueStatus,
  priority: 2,
  assignedTo: queueStatus === "pending" ? null : "user-1",
  assignedToName: queueStatus === "pending" ? null : "Analista Mobile",
  assignedAt: null,
  startedAt: null,
  estimatedCompletion: null,
  completedAt: null,
  notes: null,
  engineStatus: null,
  deploymentDate: "2026-09-15",
  createdAt: new Date("2026-08-20T12:00:00Z"),
  updatedAt: new Date("2026-08-20T12:00:00Z"),
});

const queue = [
  createQueueItem(
    "1",
    "Cartório de Registro de Imóveis com nome muito extenso para o celular",
    "pending",
  ),
  createQueueItem("2", "Projeto em andamento", "in_progress"),
  {
    ...createQueueItem("3", "Projeto concluído histórico", "done"),
    assignedToName: "ademar.souza@siplan.com.br",
  },
];

const engines: ConversionEngineItem[] = [1, 2, 3, 4].map((index) => ({
  id: `engine-${index}`,
  queueId: `queue-${index}`,
  projectId: `project-${index}`,
  clientName:
    index === 1
      ? "Cartório de Registro de Imóveis e Tabelionato com nome muito extenso"
      : `Cliente do motor ${index}`,
  ticketNumber: `900${index}`,
  recordType: index === 4 ? "other_tool" : "conversion_engine",
  sourceSystem: index === 4 ? null : "Sistema legado com identificação extensa",
  targetSystem: index === 4 ? null : "Orion TN",
  toolName: index === 4 ? "Extrator de imagens legado" : null,
  specialty:
    index === 1
      ? "tn_rc"
      : index === 2
        ? "protest"
        : index === 3
          ? "ri_td"
          : "other",
  devopsUrl: "https://dev.azure.com/siplan/motores",
  devResponsible: null,
  sourceDbType: null,
  engineStatus: index === 1 ? "maintenance" : "in_development",
  engineRequestedAt: new Date("2026-08-25T12:00:00Z"),
  engineRequestedBy: null,
  engineRequestedByName: "Analista Mobile",
  engineNotes: "Observação longa sobre o desenvolvimento que precisa quebrar no celular.",
  queueStatus: "in_progress",
  assignedTo: null,
  assignedToName: "Responsável pela conversão",
  priority: 2,
}));

describe("Telas de conversão no mobile", () => {
  beforeEach(() => {
    mocks.updateEngine.mockReset();
    mocks.updateEngine.mockResolvedValue(true);
    mocks.deleteEngine.mockReset();
    mocks.deleteEngine.mockResolvedValue(true);
    mocks.createEngine.mockReset();
    mocks.createEngine.mockResolvedValue(true);
    mocks.useConversionQueue.mockReturnValue({
      queue,
      myQueue: [],
      generalQueue: queue.slice(0, 2),
      homologationQueue: [],
      kpis: {
        totalInQueue: 3,
        activeInQueue: 2,
        pending: 1,
        inProgress: 1,
        awaitingHomologation: 0,
        inHomologation: 0,
        homologationIssues: 0,
        completed: 1,
        cancelled: 0,
        myQueueCount: 0,
      },
      loading: false,
      assignToMe: vi.fn(),
      transferTo: vi.fn(),
      updateQueueStatus: vi.fn(),
      updatePriority: vi.fn(),
      updateNotes: vi.fn(),
      sendToHomologation: vi.fn(),
      approveHomologation: vi.fn(),
      removeFromQueue: vi.fn(),
      refetch: vi.fn(),
    });
    mocks.useConversionEngines.mockReturnValue({
      engines,
      loading: false,
      kpis: {
        inDevelopment: 3,
        maintenance: 1,
        finished: 0,
        total: 4,
      },
      creating: false,
      updating: false,
      deleting: false,
      createEngine: mocks.createEngine,
      requestEngine: vi.fn(),
      updateEngine: mocks.updateEngine,
      deleteEngine: mocks.deleteEngine,
      refetch: vi.fn(),
    });
  });

  it("empilha as etapas e cartões sem comprimí-los e mantém scroll por coluna", () => {
    renderWithProviders(<Conversion />);

    expect(screen.getByTestId("conversion-activities-page")).toHaveClass(
      "min-w-0",
      "px-4",
      "py-3",
      "sm:px-6",
      "sm:py-4",
      "md:h-full",
      "md:max-h-[calc(100dvh-4rem-env(safe-area-inset-bottom))]",
      "md:min-h-0",
      "md:overflow-hidden",
    );
    expect(screen.getByTestId("conversion-activities-page")).toHaveAttribute(
      "data-viewport",
      "mobile",
    );
    expect(screen.getByTestId("conversion-activities-kpis")).toHaveClass(
      "grid-cols-2",
      "sm:grid-cols-3",
      "lg:grid-cols-6",
    );
    expect(screen.getByTestId("conversion-activities-filters")).toHaveClass(
      "flex-col",
      "gap-1.5",
      "sm:flex-row",
    );
    expect(screen.getByLabelText("Buscar atividades")).toHaveClass("h-10", "sm:h-8");
    expect(screen.getByLabelText("Filtrar atividades por status")).toHaveClass("h-10", "sm:h-8");
    expect(screen.getByLabelText("Filtrar atividades por sistema")).toHaveClass("h-10", "sm:h-8");

    expect(screen.getByTestId("conversion-mobile-stage-pills")).toBeInTheDocument();

    // Por padrão, exibe 4 colunas ativas amplas (Concluídas fica oculta até ser ativada)
    const lanes = screen.getAllByTestId("conversion-kanban-lane");
    expect(lanes).toHaveLength(4);
    lanes.forEach((lane) => {
      expect(lane).toHaveClass("min-h-0", "flex-1", "md:overflow-y-auto");
      expect(lane).not.toHaveClass("grid");
    });
    expect(screen.queryByTestId("conversion-kanban-column-done")).not.toBeInTheDocument();

    const cards = screen.getAllByTestId("conversion-queue-card");
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveClass(
      "shrink-0",
      "min-w-0",
      "overflow-hidden",
      "border-l-[3px]",
      "bg-card",
      "text-card-foreground",
    );
    expect(
      screen.getByText(
        "Cartório de Registro de Imóveis com nome muito extenso para o celular",
      ),
    ).toHaveClass("line-clamp-2", "min-w-0");
  });

  it("expande a etapa selecionada no filtro e pelos KPIs clicáveis", async () => {
    renderWithProviders(<Conversion />);

    fireEvent.click(screen.getByLabelText("Filtrar atividades por status"));
    fireEvent.click(await screen.findByRole("option", { name: "Em Andamento" }));

    const board = screen.getByTestId("conversion-mobile-kanban");
    const expandedLane = screen.getByTestId("conversion-kanban-lane");

    expect(board).toHaveAttribute("data-filter-transition", "smooth");
    expect(expandedLane).toHaveClass("min-h-0", "flex-1", "overflow-y-auto");
    expect(screen.getAllByTestId("conversion-queue-card")).toHaveLength(1);

    // Clicar no KPI "Concluídas" filtra diretamente para done e formata nome do e-mail
    const kpiStrip = screen.getByTestId("conversion-activities-kpis");
    fireEvent.click(within(kpiStrip).getByRole("button", { name: /Concluídas/ }));

    expect(screen.getByText("Projeto concluído histórico")).toBeInTheDocument();
    expect(screen.getByText("Ademar Souza")).toBeInTheDocument();
  });

  it("alterna entre Kanban e Lista e permite revelar coluna Concluídas", () => {
    renderWithProviders(<Conversion />);

    fireEvent.click(screen.getByRole("button", { name: /Concluídas \(1\)/ }));
    expect(screen.getByTestId("conversion-kanban-column-done")).toBeInTheDocument();
    expect(screen.getAllByTestId("conversion-kanban-lane")).toHaveLength(5);

    fireEvent.click(screen.getByRole("button", { name: /Lista/ }));
    expect(screen.getByTestId("conversion-list-view")).toBeInTheDocument();
    expect(screen.queryByTestId("conversion-mobile-kanban")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Kanban/ }));
    expect(screen.getByTestId("conversion-mobile-kanban")).toBeInTheDocument();
  });

  it("mantem homologacoes e pendencias no topo com rolagem propria", () => {
    renderWithProviders(<Conversion />);

    expect(screen.getByTestId("conversion-homologations-panel")).toHaveClass(
      "min-h-0",
      "flex-1",
      "overflow-y-auto",
    );
    expect(screen.getByTestId("conversion-issues-panel")).toHaveClass(
      "min-h-0",
      "flex-1",
      "overflow-y-auto",
    );
    expect(screen.getByRole("tab", { name: /Homologa/ })).toHaveClass("min-h-8");
    expect(screen.getByRole("tab", { name: /Pend/ })).toHaveClass("min-h-8");
  });

  it("pagina motores em blocos de três e mantém os cartões fluidos", () => {
    renderWithProviders(<ConversionEngines />);

    expect(screen.getByTestId("conversion-engines-page")).toHaveClass(
      "min-w-0",
      "overflow-x-hidden",
      "space-y-2.5",
    );
    expect(screen.getByTestId("conversion-engines-kpis")).toHaveClass(
      "grid-cols-2",
      "lg:grid-cols-4",
    );
    expect(screen.getByTestId("conversion-engines-filters")).toHaveClass(
      "flex-col",
      "sm:flex-row",
      "p-1.5",
    );
    expect(screen.getByLabelText("Buscar motores")).toHaveClass(
      "h-10",
      "sm:h-8",
    );
    expect(screen.getByTestId("conversion-engines-grid")).toHaveClass(
      "grid-cols-1",
      "md:grid-cols-2",
      "xl:grid-cols-3",
      "gap-2",
    );
    expect(screen.getAllByTestId("conversion-engine-route")[0]).toHaveClass(
      "grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]",
    );
    expect(screen.getAllByTestId("conversion-engine-card")).toHaveLength(3);
    expect(screen.getByLabelText("Motores por página")).toHaveTextContent("3");
    expect(screen.getByTestId("conversion-engines-pagination")).toHaveTextContent(
      "Mostrando 1–3 de 4",
    );
    expect(screen.getByLabelText("Filtrar motores por especialidade")).toHaveTextContent(
      "Todas as especialidades",
    );
    expect(screen.getAllByTestId("conversion-engine-name")[0]).toHaveClass(
      "break-words",
      "line-clamp-2",
      "text-sm",
    );
    expect(screen.getAllByTestId("conversion-engine-metadata")[0]).toHaveClass(
      "grid-cols-1",
      "sm:grid-cols-2",
    );

    fireEvent.click(screen.getByRole("button", { name: "Próxima página de motores" }));

    expect(screen.getAllByTestId("conversion-engine-card")).toHaveLength(1);
    expect(screen.getByText("Página 2 de 2")).toBeInTheDocument();
    expect(screen.getByText("Outra ferramenta")).toBeInTheDocument();
    expect(screen.getByText("Outros")).toBeInTheDocument();
    expect(screen.getByText("Extrator de imagens legado")).toBeInTheDocument();
    expect(screen.getByTestId("conversion-engine-tool")).toHaveClass("min-w-0");
  });

  it("filtra os motores pela especialidade e permite limpar a seleção", async () => {
    renderWithProviders(<ConversionEngines />);

    fireEvent.click(screen.getByLabelText("Filtrar motores por especialidade"));
    fireEvent.click(await screen.findByRole("option", { name: "Protesto" }));

    expect(screen.getAllByTestId("conversion-engine-card")).toHaveLength(1);
    expect(screen.getByTestId("conversion-engines-pagination")).toHaveTextContent(
      "Mostrando 1–1 de 1",
    );

    fireEvent.click(screen.getByRole("button", { name: "Limpar" }));

    expect(screen.getAllByTestId("conversion-engine-card")).toHaveLength(3);
    expect(screen.getByLabelText("Filtrar motores por especialidade")).toHaveTextContent(
      "Todas as especialidades",
    );
  });

  it("cadastra um motor manual pelo fluxo origem para conversão", async () => {
    renderWithProviders(<ConversionEngines />);

    fireEvent.click(screen.getByRole("button", { name: "Motor" }));

    const dialog = screen.getByTestId("conversion-engine-create-dialog");
    expect(dialog).toHaveClass(
      "max-h-[calc(100dvh-1rem)]",
      "w-[calc(100vw-1rem)]",
      "overflow-hidden",
    );
    expect(within(dialog).getByTestId("conversion-engine-create-route")).toHaveClass(
      "grid-cols-1",
      "sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]",
    );
    expect(within(dialog).getByLabelText("Status do motor")).toHaveTextContent(
      "Em desenvolvimento",
    );

    fireEvent.click(within(dialog).getByLabelText("Especialidade do motor"));
    fireEvent.click(await screen.findByRole("option", { name: "Protesto" }));

    fireEvent.change(within(dialog).getByLabelText(/Sistema de origem/), {
      target: { value: "Legado ABC" },
    });
    fireEvent.change(within(dialog).getByLabelText(/Sistema de conversão/), {
      target: { value: "Orion TN" },
    });
    fireEvent.change(within(dialog).getByLabelText("Link DevOps"), {
      target: { value: "https://dev.azure.com/siplan/motor-abc" },
    });
    fireEvent.change(within(dialog).getByLabelText("Observações"), {
      target: { value: "Importação inicial" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cadastrar motor" }));

    await waitFor(() => {
      expect(mocks.createEngine).toHaveBeenCalledWith(
        {
          recordType: "conversion_engine",
          sourceSystem: "Legado ABC",
          targetSystem: "Orion TN",
          specialty: "protest",
          status: "in_development",
          devopsUrl: "https://dev.azure.com/siplan/motor-abc",
          notes: "Importação inicial",
        },
        "Analista Mobile",
      );
    });
  });

  it("troca o trajeto por nome ao cadastrar outra ferramenta", async () => {
    renderWithProviders(<ConversionEngines />);

    fireEvent.click(screen.getByRole("button", { name: "Motor" }));

    const dialog = screen.getByTestId("conversion-engine-create-dialog");
    fireEvent.click(within(dialog).getByLabelText("Outro tipo de ferramenta"));

    expect(within(dialog).queryByLabelText(/Sistema de origem/)).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/Sistema de conversão/)).not.toBeInTheDocument();
    expect(within(dialog).getByTestId("conversion-engine-create-tool")).toHaveClass(
      "min-w-0",
    );

    fireEvent.change(within(dialog).getByLabelText(/Nome da ferramenta/), {
      target: { value: "Extrator de imagens" },
    });
    fireEvent.click(within(dialog).getByLabelText("Especialidade do motor"));
    fireEvent.click(await screen.findByRole("option", { name: "Outros" }));
    fireEvent.change(within(dialog).getByLabelText("Observações"), {
      target: { value: "Extrai imagens dos livros digitalizados." },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cadastrar ferramenta" }));

    await waitFor(() => {
      expect(mocks.createEngine).toHaveBeenCalledWith(
        {
          recordType: "other_tool",
          toolName: "Extrator de imagens",
          specialty: "other",
          status: "in_development",
          devopsUrl: "",
          notes: "Extrai imagens dos livros digitalizados.",
        },
        "Analista Mobile",
      );
    });
  });

  it("edita todos os dados do motor em um modal seguro para o viewport", async () => {
    renderWithProviders(<ConversionEngines />);

    fireEvent.click(screen.getAllByRole("button", { name: "Editar" })[0]);

    const dialog = screen.getByTestId("conversion-engine-dialog");
    expect(dialog).toHaveClass(
      "max-h-[calc(100dvh-1rem)]",
      "w-[calc(100vw-1rem)]",
      "min-w-0",
      "overflow-hidden",
    );
    expect(within(dialog).getByLabelText(/Sistema de origem/)).toHaveValue(
      "Sistema legado com identificação extensa",
    );
    expect(within(dialog).getByLabelText("Editar especialidade do motor")).toHaveTextContent(
      "TN/RC",
    );
    expect(within(dialog).getByLabelText("Link DevOps")).toHaveValue(
      "https://dev.azure.com/siplan/motores",
    );
    expect(within(dialog).getByRole("button", { name: "Cancelar" })).toHaveClass(
      "w-full",
      "sm:w-auto",
    );
    expect(within(dialog).getByRole("button", { name: "Salvar alterações" })).toHaveClass(
      "w-full",
      "sm:w-auto",
    );

    fireEvent.change(within(dialog).getByLabelText(/Sistema de origem/), {
      target: { value: "Legado atualizado" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => {
      expect(mocks.updateEngine).toHaveBeenCalledWith("engine-1", {
        recordType: "conversion_engine",
        sourceSystem: "Legado atualizado",
        targetSystem: "Orion TN",
        specialty: "tn_rc",
        status: "maintenance",
        devopsUrl: "https://dev.azure.com/siplan/motores",
        notes: "Observação longa sobre o desenvolvimento que precisa quebrar no celular.",
      });
    });
  });

  it("edita uma ferramenta sem exibir os campos de conversão", async () => {
    renderWithProviders(<ConversionEngines />);

    fireEvent.click(screen.getByRole("button", { name: "Próxima página de motores" }));
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));

    const dialog = screen.getByTestId("conversion-engine-dialog");
    expect(within(dialog).getByLabelText("Outro tipo de ferramenta")).toBeChecked();
    expect(within(dialog).getByLabelText(/Nome da ferramenta/)).toHaveValue(
      "Extrator de imagens legado",
    );
    expect(within(dialog).queryByLabelText(/Sistema de origem/)).not.toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText(/Nome da ferramenta/), {
      target: { value: "Extrator de imagens atualizado" },
    });
    fireEvent.click(within(dialog).getByLabelText("Editar especialidade do motor"));
    fireEvent.click(await screen.findByRole("option", { name: "RI/TD" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() => {
      expect(mocks.updateEngine).toHaveBeenCalledWith("engine-4", {
        recordType: "other_tool",
        toolName: "Extrator de imagens atualizado",
        specialty: "ri_td",
        status: "in_development",
        devopsUrl: "https://dev.azure.com/siplan/motores",
        notes: "Observação longa sobre o desenvolvimento que precisa quebrar no celular.",
      });
    });
  });

  it("exclui um motor somente depois da confirmação", async () => {
    renderWithProviders(<ConversionEngines />);

    fireEvent.click(screen.getAllByRole("button", { name: "Excluir" })[0]);

    const confirmation = screen.getByRole("alertdialog");
    expect(within(confirmation).getByText("Excluir motor?")).toBeInTheDocument();
    expect(confirmation).toHaveTextContent("Essa ação não pode ser desfeita");
    fireEvent.click(within(confirmation).getByRole("button", { name: "Excluir motor" }));

    await waitFor(() => {
      expect(mocks.deleteEngine).toHaveBeenCalledWith("engine-1");
    });
  });
});
