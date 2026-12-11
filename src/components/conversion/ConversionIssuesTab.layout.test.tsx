import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ConversionIssue } from "@/hooks/useConversionIssues";
import { ConversionIssuesTab } from "./ConversionIssuesTab";

const mockState: { issues: ConversionIssue[] } = { issues: [] };

vi.mock("@/hooks/useConversionIssues", () => ({
  ISSUE_KIND_LABELS: {
    post_golive: "Pós-Implantação",
    pending_leg: "Sistema / Perna Pendente",
    homologation_followup: "Complemento de Homologação",
  },
  useConversionIssues: () => ({
    issues: mockState.issues,
    isLoading: false,
    createIssue: { mutateAsync: vi.fn(), isPending: false },
    updateIssue: { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false },
    editIssue: { mutateAsync: vi.fn(), isPending: false },
    resolveIssue: { mutateAsync: vi.fn(), isPending: false },
    reopenIssue: { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false },
    deleteIssue: { mutateAsync: vi.fn(), isPending: false },
  }),
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ hasPermission: () => true }),
}));

vi.mock("@/hooks/useProjectsV2", () => ({
  useProjectsV2: () => ({ projects: [] }),
}));

vi.mock("@/hooks/useTeamAreas", () => ({
  useTeamAreas: () => ({ members: [] }),
}));

function makeIssue(overrides: Partial<ConversionIssue>): ConversionIssue {
  return {
    id: "issue",
    projectId: "project-1",
    queueId: null,
    roundId: null,
    clientName: "Cartório Teste",
    ticketNumber: "1234",
    projectGlobalStatus: "in_progress",
    projectConversionStatus: null,
    title: "Pendência",
    description: "Descrição",
    issueKind: "post_golive",
    status: "open",
    priority: "medium",
    ticketNumber0800: null,
    externalLink: null,
    assignedTo: null,
    assignedToName: null,
    reportedBy: "Usuario",
    createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    updatedAt: new Date(),
    resolvedAt: null,
    resolvedBy: null,
    resolvedByName: null,
    resolutionNotes: null,
    ...overrides,
  };
}

function renderTab(props: Partial<Parameters<typeof ConversionIssuesTab>[0]> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ConversionIssuesTab currentUserId="user-1" currentUserName="Usuario" {...props} />
    </QueryClientProvider>,
  );
}

describe("layout da aba de pendencias", () => {
  beforeEach(() => {
    mockState.issues = [];
  });

  it("mantem filtros compactos e responsivos", () => {
    renderTab();

    expect(screen.getByTestId("conversion-issues-tab")).toHaveClass("space-y-2");
    expect(screen.getByPlaceholderText(/Buscar por cliente/)).toHaveClass("h-10", "sm:h-8");
    const comboboxes = screen.getAllByRole("combobox");
    // Somente o select de tipo; prioridade saiu da barra.
    expect(comboboxes).toHaveLength(1);
    comboboxes.forEach((filter) => {
      expect(filter).toHaveClass("h-10", "sm:h-8");
    });
    expect(screen.getByRole("button", { name: /Relatar/ })).toHaveClass("h-10", "sm:h-8");
    expect(screen.getByRole("group", { name: "Filtrar por status" })).toHaveClass(
      "h-10",
      "sm:h-8",
    );
    expect(
      screen.getByText("Pendências continuam visíveis aqui mesmo com o projeto finalizado."),
    ).toBeInTheDocument();
  });

  it("filtra por status com o controle segmentado (padrao: abertas)", () => {
    mockState.issues = [
      makeIssue({ id: "a", title: "Aberta A", status: "open" }),
      makeIssue({ id: "b", title: "Em andamento B", status: "in_progress" }),
      makeIssue({
        id: "c",
        title: "Resolvida C",
        status: "resolved",
        resolutionNotes: "Corrigido",
      }),
    ];
    renderTab();

    expect(screen.getByRole("button", { name: "Abertas" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText("Aberta A")).toBeInTheDocument();
    expect(screen.getByText("Em andamento B")).toBeInTheDocument();
    expect(screen.queryByText("Resolvida C")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Resolvidas" }));
    expect(screen.queryByText("Aberta A")).not.toBeInTheDocument();
    expect(screen.getByText("Resolvida C")).toBeInTheDocument();
    // Resolução recolhida por padrão
    expect(screen.queryByText("Corrigido")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Resolução/ }));
    expect(screen.getByText("Corrigido")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Todas" }));
    expect(screen.getAllByTestId("conversion-issue-card")).toHaveLength(3);
  });

  it("aplica o filtro de responsavel vindo da barra de equipe", () => {
    mockState.issues = [
      makeIssue({ id: "a", title: "Do Ademar", assignedTo: "u-ademar", assignedToName: "Ademar Souza" }),
      makeIssue({ id: "b", title: "Sem dono", assignedTo: null }),
    ];

    const { unmount } = renderTab({ assigneeFilter: "u-ademar" });
    expect(screen.getByText("Do Ademar")).toBeInTheDocument();
    expect(screen.queryByText("Sem dono")).not.toBeInTheDocument();
    unmount();

    renderTab({ assigneeFilter: "unassigned" });
    expect(screen.queryByText("Do Ademar")).not.toBeInTheDocument();
    expect(screen.getByText("Sem dono")).toBeInTheDocument();
    expect(screen.getByText("Sem responsável")).toBeInTheDocument();
  });

  it("card compacto mostra no maximo 2 badges e projeto finalizado discreto", () => {
    mockState.issues = [
      makeIssue({
        id: "a",
        title: "Crítica finalizada",
        priority: "critical",
        projectGlobalStatus: "done",
      }),
      makeIssue({ id: "b", title: "Média", priority: "medium" }),
    ];
    renderTab();

    expect(screen.getByText("Crítica")).toBeInTheDocument();
    expect(screen.queryByText("Média", { selector: "div" })).not.toBeInTheDocument();
    expect(screen.getByText("Projeto finalizado")).toBeInTheDocument();
    expect(screen.getAllByText("aberta há 3d")).toHaveLength(2);
  });
});
