import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { CommercialBacklogEntryRow, CommercialPriorityLevel } from "@/integrations/supabase/types";
import type { ProjectV2 } from "@/types/ProjectV2";
import { ProjectCardV3 } from "@/components/ProjectManagement/ProjectCardV3";
import { AdvancedFilters } from "@/components/ProjectManagement/AdvancedFilters";
import { ProjectGrid } from "@/components/ProjectManagement/ProjectGrid";
import { ProjectModal } from "@/components/ProjectManagement/ProjectModal";
import { useFilterStore } from "@/stores/filterStore";
import {
  compareProjectsByCommercialPriority,
  PRIORITY_FAROL_LIST,
} from "@/utils/commercial-priority-farol";

const mockHasPermission = vi.fn();
const mockNavigate = vi.fn();
const mockUpdateAgreementMutateAsync = vi.fn();
const mockUseCommercialBacklogByProjectMap = vi.fn();
const mockUseProjectCommercialBacklog = vi.fn();
const mockUseProjectsList = vi.fn();
const mockUseProjectDetails = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    canDeleteProjects: false,
    canEditProjects: true,
    hasPermission: mockHasPermission,
  }),
}));

vi.mock("@/hooks/useCommercialBacklog", () => ({
  useCommercialBacklogByProjectMap: (enabled?: boolean) =>
    mockUseCommercialBacklogByProjectMap(enabled),
  useProjectCommercialBacklog: (projectId?: string | null, enabled?: boolean) =>
    mockUseProjectCommercialBacklog(projectId, enabled),
  useUpdateCommercialAgreement: () => ({
    mutateAsync: mockUpdateAgreementMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@/hooks/useProjectsList", () => ({
  useProjectsList: () => mockUseProjectsList(),
}));

vi.mock("@/hooks/useProjectDetails", () => ({
  useProjectDetails: (projectId: string | null) => mockUseProjectDetails(projectId),
}));

vi.mock("@/hooks/useProjectsV2", () => ({
  useProjectsV2: () => ({
    updateProject: { mutate: vi.fn() },
    deleteProject: { mutate: vi.fn() },
  }),
}));

vi.mock("@/hooks/useConversionQueue", () => ({
  useConversionQueue: () => ({
    getItemByProjectId: () => undefined,
    removeFromQueue: vi.fn(),
  }),
}));

vi.mock("@/services/projectLogService", () => ({
  recordProjectButtonLog: vi.fn(),
  recordProjectViewLog: vi.fn(),
}));

vi.mock("@/components/ProjectManagement/PosSaudeBadge", () => ({
  PosSaudeBadge: () => null,
}));

vi.mock("@/components/ProjectManagement/SiplanSkillsCardBadge", () => ({
  SiplanSkillsCardBadge: () => null,
}));

vi.mock("@/components/ProjectManagement/SiplanSkillsHeaderButton", () => ({
  SiplanSkillsHeaderButton: () => null,
}));

vi.mock("@/components/ProjectManagement/OrionAdminAnimatedButton", () => ({
  OrionAdminAnimatedButton: () => null,
}));

vi.mock("@/components/ProjectManagement/Tabs/GeneralInfoTab", () => ({
  GeneralInfoTab: () => <div data-testid="mock-general-info-tab">GeneralInfoTab</div>,
}));

vi.mock("@/components/ProjectManagement/ProjectNotesSearchDialog", () => ({
  ProjectNotesSearchDialog: () => null,
}));

const stage = (status: string) => ({ status });

function makeProject(id: string, clientName: string, ticketNumber = "751001"): ProjectV2 {
  return {
    id,
    clientName,
    ticketNumber,
    systemType: "Orion TN",
    products: [],
    implantationType: "new",
    tags: [],
    priority: "normal",
    projectType: "new",
    healthScore: "ok",
    globalStatus: "in-progress",
    overallProgress: 40,
    projectLeader: "Marcus Ortiz",
    createdAt: new Date("2026-08-01T12:00:00Z"),
    lastUpdatedAt: new Date("2026-12-07T12:00:00Z"),
    lastUpdatedBy: "Sistema",
    stages: {
      infra: stage("done"),
      adherence: stage("done"),
      conversion: stage("in-progress"),
      environment: stage("todo"),
      modelosEditor: stage("todo"),
      implementation: stage("todo"),
      post: stage("todo"),
    },
    isDeleted: false,
    isArchived: false,
  } as unknown as ProjectV2;
}

function makeBacklogEntry(
  overrides: Partial<CommercialBacklogEntryRow> = {},
): CommercialBacklogEntryRow {
  return {
    id: "entry-1",
    cod_pn: "C002768",
    client_name_sheet: "SÃO JOSÉ DOS CAMPOS - 1º TABELIONATO DE NOTAS",
    system_type: "Orion TN",
    sales_order_number_sheet: 6938,
    contract_number: "12682/2026",
    sale_date: "2026-08-25",
    training_date_sheet: null,
    sheet_status: "pending",
    partial_delivery_note: null,
    matched_project_id: "proj-1",
    match_method: "sales_order",
    divergences: [],
    priority_level: "maxima",
    internal_rank_order: 210,
    priority_reasons: ["Altíssimo impacto no faturamento mensal e de implantação"],
    commercial_agreement: false,
    commercial_agreement_reason: null,
    commercial_agreement_by: null,
    commercial_agreement_at: null,
    criticality_flags: [],
    last_synced_at: "2026-12-08T10:00:00Z",
    created_at: "2026-12-08T10:00:00Z",
    updated_at: "2026-12-08T10:00:00Z",
    ...overrides,
  };
}

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Entrega 3 — Priorização Comercial Zero-Storage em /projects", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockHasPermission.mockReset();
    mockNavigate.mockReset();
    mockUpdateAgreementMutateAsync.mockReset();
    mockUseCommercialBacklogByProjectMap.mockReset();
    mockUseProjectCommercialBacklog.mockReset();
    mockUseProjectsList.mockReset();
    mockUseProjectDetails.mockReset();

    mockHasPermission.mockImplementation((_res: string, action: string) => action === "view");
    mockUseCommercialBacklogByProjectMap.mockReturnValue({ data: new Map(), isLoading: false });
    mockUseProjectCommercialBacklog.mockReturnValue({ data: undefined, isLoading: false });
    mockUseProjectsList.mockReturnValue({
      projects: [],
      isLoading: false,
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
    });
    mockUseProjectDetails.mockReturnValue({ project: null, isLoading: false });

    useFilterStore.setState({
      searchQuery: "",
      viewPreset: "active",
      healthScore: "all",
      currentStage: "all",
      stageStatus: "all",
      projectLeader: "",
      systemType: "",
      commercialFarol: "all",
      sortOrder: "uat-desc",
      dateFrom: "",
      dateTo: "",
      savedFilters: [],
      activeFilterId: null,
      isFilterPanelOpen: false,
      status: "all",
    });
  });

  it("renderiza os 5 Faróis humanos no ProjectCardV3 sem expor R$ nem siglas P0/P1/P2/P3/Override", () => {
    const levels: CommercialPriorityLevel[] = [
      "acordo_comercial",
      "maxima",
      "alta",
      "padrao",
      "aguardar",
    ];

    for (const level of levels) {
      const farol = PRIORITY_FAROL_LIST.find((f) => f.level === level)!;
      const { container, unmount } = renderWithProviders(
        <ProjectCardV3
          project={makeProject("proj-1", "CARTÓRIO TESTE")}
          onClick={vi.fn()}
          onAction={vi.fn()}
          commercialEntry={makeBacklogEntry({ priority_level: level })}
        />,
      );

      const farolBadge = screen.getByTestId("commercial-farol-badge");
      expect(farolBadge).toHaveTextContent(farol.label);
      expect(farolBadge.parentElement).toBe(screen.getByText("Orion TN").parentElement);
      const htmlText = container.textContent ?? "";
      expect(htmlText).not.toMatch(/R\$/i);
      expect(htmlText).not.toMatch(/\b(P0|P1|P2|P3|Override)\b/);
      unmount();
    }
  });

  it("exibe Provocações Operacionais (danger/warn) no ProjectCardV3, abre popover por toque e respeita 320px", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 320 });
    window.dispatchEvent(new Event("resize"));

    const onCardClick = vi.fn();
    renderWithProviders(
      <ProjectCardV3
        project={makeProject("proj-1", "SÃO JOSÉ DOS CAMPOS - 1º TABELIONATO")}
        onClick={onCardClick}
        onAction={vi.fn()}
        commercialEntry={makeBacklogEntry({
          criticality_flags: [
            { level: "danger", text: "Conflito de agenda (Ricardo Vieira): sobrepõe outro cartório." },
            { level: "warn", text: "Gargalo de conversão: legado concorrente (Viscon) sem conversão concluída." },
          ],
        })}
      />,
    );

    const card = screen.getByTestId("project-card");
    expect(card).toHaveClass("min-w-0", "overflow-hidden");

    const trigger = screen.getByTestId("commercial-provocations-trigger");
    expect(trigger).toHaveAttribute("data-severity", "danger");
    expect(trigger).toHaveTextContent("1 Conflito · +1");

    fireEvent.click(trigger);
    expect(onCardClick).not.toHaveBeenCalled();

    const popover = screen.getByTestId("commercial-provocations-popover");
    expect(popover).toHaveTextContent("Conflito de agenda (Ricardo Vieira)");
    expect(popover).toHaveTextContent("legado concorrente (Viscon)");
  });

  it("oculta badge de Farol e Provocações no ProjectCardV3 quando commercial_prioritization:view é false", () => {
    mockHasPermission.mockReturnValue(false);

    renderWithProviders(
      <ProjectCardV3
        project={makeProject("proj-1", "CARTÓRIO SEM PERMISSÃO")}
        onClick={vi.fn()}
        onAction={vi.fn()}
        commercialEntry={makeBacklogEntry({
          priority_level: "maxima",
          criticality_flags: [{ level: "danger", text: "Conflito de férias" }],
        })}
      />,
    );

    expect(screen.queryByTestId("commercial-farol-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("commercial-provocations-trigger")).not.toBeInTheDocument();
  });

  it("ordena projetos por internal_rank_order ASC, sale_date ASC e deixa projetos sem vínculo ao final", () => {
    const pSemVinculo = makeProject("p-none", "Alpha Sem Vínculo");
    const pPadraoAntigo = makeProject("p-padrao-old", "Cartório Padrão Antigo");
    const pPadraoNovo = makeProject("p-padrao-new", "Cartório Padrão Novo");
    const pMaxima = makeProject("p-max", "Cartório Máxima");
    const pAcordo = makeProject("p-acordo", "Cartório Acordo");

    const map = new Map<string, CommercialBacklogEntryRow>([
      ["p-padrao-new", makeBacklogEntry({ matched_project_id: "p-padrao-new", priority_level: "padrao", internal_rank_order: 400, sale_date: "2026-10-10" })],
      ["p-padrao-old", makeBacklogEntry({ matched_project_id: "p-padrao-old", priority_level: "padrao", internal_rank_order: 400, sale_date: "2026-06-01" })],
      ["p-max", makeBacklogEntry({ matched_project_id: "p-max", priority_level: "maxima", internal_rank_order: 210, sale_date: "2026-09-15" })],
      ["p-acordo", makeBacklogEntry({ matched_project_id: "p-acordo", priority_level: "acordo_comercial", internal_rank_order: 100, sale_date: "2026-11-20" })],
    ]);

    const sorted = [pSemVinculo, pPadraoNovo, pMaxima, pPadraoAntigo, pAcordo].sort((a, b) =>
      compareProjectsByCommercialPriority(a, b, map),
    );

    expect(sorted.map((p) => p.id)).toEqual([
      "p-acordo",
      "p-max",
      "p-padrao-old",
      "p-padrao-new",
      "p-none",
    ]);
  });

  it("exibe filtro de Farol e ordenação Prioridade Comercial em AdvancedFilters apenas quando autorizado (mobile 320px)", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 320 });
    window.dispatchEvent(new Event("resize"));

    const { rerender } = renderWithProviders(
      <AdvancedFilters leaders={[]} systemTypes={[]} showCommercialPriority={false} />,
    );
    expect(screen.queryByTestId("commercial-farol-filter")).not.toBeInTheDocument();

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <AdvancedFilters leaders={[]} systemTypes={[]} showCommercialPriority />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByTestId("commercial-farol-filter")).toBeInTheDocument();

    act(() => useFilterStore.getState().setCommercialFarol("with_alerts"));
    expect(screen.getByText("Farol: Com Alertas / Conflitos")).toBeInTheDocument();
  });

  it("filtra por Farol / Alertas e ordena por Prioridade Comercial no ProjectGrid respeitando RBAC", () => {
    const p1 = makeProject("proj-1", "Cartório Máxima");
    const p2 = makeProject("proj-2", "Cartório Acordo");
    const p3 = makeProject("proj-3", "Cartório Sem Planilha");

    const map = new Map<string, CommercialBacklogEntryRow>([
      [
        "proj-1",
        makeBacklogEntry({
          id: "e-1",
          matched_project_id: "proj-1",
          priority_level: "maxima",
          internal_rank_order: 210,
          sale_date: "2026-08-25",
          criticality_flags: [{ level: "warn", text: "Gargalo de conversão (Viscon)" }],
        }),
      ],
      [
        "proj-2",
        makeBacklogEntry({
          id: "e-2",
          matched_project_id: "proj-2",
          priority_level: "acordo_comercial",
          internal_rank_order: 100,
          sale_date: "2026-11-18",
          commercial_agreement: true,
          commercial_agreement_reason: "Prioridade acordada pelo comercial",
          criticality_flags: [],
        }),
      ],
    ]);

    mockUseProjectsList.mockReturnValue({
      projects: [p1, p2, p3],
      isLoading: false,
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
    });
    mockUseCommercialBacklogByProjectMap.mockImplementation((enabled: boolean) => ({
      data: enabled ? map : new Map(),
      isLoading: false,
    }));

    act(() => useFilterStore.getState().setSortOrder("commercial-priority"));
    renderWithProviders(<ProjectGrid />);

    const orderedTitles = screen
      .getAllByRole("heading", { level: 3 })
      .map((el) => el.textContent);
    expect(orderedTitles).toEqual([
      "Cartório Acordo",
      "Cartório Máxima",
      "Cartório Sem Planilha",
    ]);

    act(() => useFilterStore.getState().setCommercialFarol("with_alerts"));
    expect(screen.getAllByRole("heading", { level: 3 }).map((el) => el.textContent)).toEqual([
      "Cartório Máxima",
    ]);

    act(() => useFilterStore.getState().setCommercialFarol("acordo_comercial"));
    expect(screen.getAllByRole("heading", { level: 3 }).map((el) => el.textContent)).toEqual([
      "Cartório Acordo",
    ]);
  });

  it("renderiza seção Prioridade Comercial & Provocações no ProjectModal com gate RBAC view/edit e Acordo Comercial", async () => {
    const project = makeProject("proj-1", "CARTÓRIO MODAL TESTE");
    const entry = makeBacklogEntry({
      priority_level: "alta",
      sheet_status: "partial_delivered",
      partial_delivery_note: "Entregue só o Protesto",
      match_method: "cod_pn",
      priority_reasons: ["Impacto financeiro relevante no faturamento mensal"],
      criticality_flags: [
        { level: "danger", text: "Conflito de férias (Ricardo Vieira)" },
        { level: "warn", text: "Infraestrutura bloqueada ou aguardando adequação." },
      ],
      divergences: [{ type: "Nº Pedido", detail: "Planilha informa 7018, HUB registra 7010." }],
    });

    mockUseProjectDetails.mockReturnValue({ project, isLoading: false });
    mockUseProjectCommercialBacklog.mockReturnValue({ data: entry, isLoading: false });
    mockUpdateAgreementMutateAsync.mockResolvedValue({ ...entry, commercial_agreement: true });

    // 1. Apenas view -> mantém aba Informações Gerais limpa no topo; clique na tag do cabeçalho abre popup
    mockHasPermission.mockImplementation((_res: string, action: string) => action === "view");
    const { rerender } = renderWithProviders(
      <ProjectModal project={project} open onOpenChange={vi.fn()} onUpdate={vi.fn()} />,
    );

    expect(screen.getByTestId("mock-general-info-tab")).toBeInTheDocument();
    expect(screen.queryByTestId("commercial-priority-panel")).not.toBeInTheDocument();

    const headerFarolButton = screen.getByTestId("modal-header-farol-badge");
    expect(headerFarolButton).toHaveTextContent("Prioridade Alta");
    expect(headerFarolButton).toHaveTextContent("2");
    fireEvent.click(headerFarolButton);

    const popup = screen.getByTestId("commercial-priority-popup");
    expect(popup).toBeInTheDocument();
    const panel = screen.getByTestId("commercial-priority-panel");
    expect(panel).toHaveTextContent("Prioridade Alta");
    expect(panel).toHaveTextContent("Planilha: Entregue Parcial");
    expect(panel).toHaveTextContent("Vínculo: Cód. PN");
    expect(panel).toHaveTextContent("Conflito de férias (Ricardo Vieira)");
    expect(panel).toHaveTextContent("Planilha informa 7018, HUB registra 7010.");
    expect(screen.queryByTestId("modal-commercial-agreement-button")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("open-commercial-prioritization-link"));
    expect(mockNavigate).toHaveBeenCalledWith("/commercial/priorizacao");

    // 2. view + edit -> habilita criar/salvar Acordo Comercial no popup
    mockHasPermission.mockImplementation(
      (_res: string, action: string) => action === "view" || action === "edit",
    );
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <ProjectModal project={project} open onOpenChange={vi.fn()} onUpdate={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByTestId("modal-header-farol-badge"));
    fireEvent.click(screen.getByTestId("modal-commercial-agreement-button"));
    const textarea = screen.getByLabelText(/Justificativa do Acordo Comercial/i);
    fireEvent.change(textarea, {
      target: { value: "Compromisso comercial de virada prioritária em janeiro." },
    });
    fireEvent.click(screen.getByTestId("modal-save-agreement-button"));

    await waitFor(() => {
      expect(mockUpdateAgreementMutateAsync).toHaveBeenCalledWith({
        id: "entry-1",
        commercial_agreement: true,
        commercial_agreement_reason: "Compromisso comercial de virada prioritária em janeiro.",
      });
    });

    // 3. Sem view -> oculta totalmente o painel e o badge do cabeçalho
    mockHasPermission.mockReturnValue(false);
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <ProjectModal project={project} open onOpenChange={vi.fn()} onUpdate={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.queryByTestId("commercial-priority-panel")).not.toBeInTheDocument();
    expect(screen.queryByTestId("modal-header-farol-badge")).not.toBeInTheDocument();
  });
});
