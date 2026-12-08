import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import CommercialPrioritization from "@/pages/commercial/CommercialPrioritization";

const mockHasPermission = vi.fn();

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    hasPermission: mockHasPermission,
  }),
}));

vi.mock("@/hooks/useCommercialBacklog", () => ({
  useCommercialBacklogEntries: () => ({
    data: [
      {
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
        last_synced_at: "2026-12-07T16:00:00Z",
        created_at: "2026-12-07T16:00:00Z",
        updated_at: "2026-12-07T16:00:00Z",
        project: {
          id: "proj-1",
          client_name: "SÃO JOSÉ DOS CAMPOS - 1º TABELIONATO DE NOTAS",
          ticket_number: "751001",
          system_type: "Orion TN",
          global_status: "in_progress",
          sales_order_number: 6938,
          implementation_status: "todo",
          conversion_status: "in_progress",
        },
      },
    ],
    isLoading: false,
    error: null,
  }),
  useCommercialBacklogSyncRuns: () => ({ data: [], isLoading: false }),
  useCommercialPriorityRules: () => ({ data: null, isLoading: false }),
  useSyncCommercialBacklog: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateCommercialAgreement: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateCommercialPriorityRules: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <CommercialPrioritization />
    </QueryClientProvider>,
  );
}

describe("CommercialPrioritization — Permissões RBAC", () => {
  beforeEach(() => {
    mockHasPermission.mockReset();
  });

  it("oculta ações privilegiadas quando usuário possui apenas permissão view", () => {
    mockHasPermission.mockImplementation((_res: string, action: string) => action === "view");
    renderPage();

    expect(screen.getByText("Priorização Comercial")).toBeInTheDocument();
    expect(screen.getByText("SÃO JOSÉ DOS CAMPOS - 1º TABELIONATO DE NOTAS")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Sincronizar Planilha/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Configurar Régua/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Acordo Comercial$/i })).not.toBeInTheDocument();
  });

  it("exibe apenas Sincronizar Planilha quando usuário tem view + execute", () => {
    mockHasPermission.mockImplementation((_res: string, action: string) => action === "view" || action === "execute");
    renderPage();

    expect(screen.getByRole("button", { name: /Sincronizar Planilha/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Configurar Régua/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Acordo Comercial$/i })).not.toBeInTheDocument();
  });

  it("exibe todas as ações quando usuário tem view + edit + execute + manage", () => {
    mockHasPermission.mockReturnValue(true);
    renderPage();

    expect(screen.getByRole("button", { name: /Sincronizar Planilha/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Configurar Régua/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Acordo Comercial$/i })).toBeInTheDocument();
  });
});
