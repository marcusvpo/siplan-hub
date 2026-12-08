import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import CommercialPrioritization from "@/pages/commercial/CommercialPrioritization";

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    hasPermission: () => true,
  }),
}));

vi.mock("@/hooks/useCommercialBacklog", () => ({
  useCommercialBacklogEntries: () => ({
    data: [
      {
        id: "entry-mobile-1",
        cod_pn: "C000301",
        client_name_sheet: "NOVA ODESSA - TABELIONATO DE NOTAS E PROTESTO DE TITULOS",
        system_type: "Orion TN",
        sales_order_number_sheet: 7072,
        contract_number: "9964/2026",
        sale_date: "2026-11-18",
        training_date_sheet: null,
        sheet_status: "pending",
        partial_delivery_note: null,
        matched_project_id: null,
        match_method: "unmatched",
        divergences: [],
        priority_level: "acordo_comercial",
        internal_rank_order: 100,
        priority_reasons: ["Acordo Comercial negociado diretamente com o cliente"],
        commercial_agreement: true,
        commercial_agreement_reason: "Prioridade acordada pelo comercial",
        commercial_agreement_by: null,
        commercial_agreement_at: null,
        criticality_flags: [{ level: "warn", text: "Pré-Projeto Comercial sem cadastro ativo em /projects no HUB." }],
        last_synced_at: "2026-12-07T16:00:00Z",
        created_at: "2026-12-07T16:00:00Z",
        updated_at: "2026-12-07T16:00:00Z",
        project: null,
      },
    ],
    isLoading: false,
    error: null,
  }),
  useCommercialBacklogSyncRuns: () => ({ data: [], isLoading: false }),
  useCommercialPriorityRules: () => ({
    data: {
      id: "rule-1",
      name: "Régua Comercial Padrão",
      is_active: true,
      weight_mrr: 0.6,
      weight_impl: 0.4,
      maxima_mrr_threshold: 3500,
      alta_mrr_threshold: 1500,
      mrr_reference_ceiling: 9000,
      impl_per_week_ceiling: 15000,
      system_baseline_weeks: { "Orion TN": 2, "Orion PRO": 1, "Orion REG": 1.5 },
      alert_stalled_days_priority: 15,
      updated_by: null,
      created_at: "2026-12-07T16:00:00Z",
      updated_at: "2026-12-07T16:00:00Z",
    },
    isLoading: false,
  }),
  useSyncCommercialBacklog: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateCommercialAgreement: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateCommercialPriorityRules: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

describe("CommercialPrioritization — Responsividade Mobile (>=320px)", () => {
  it("renderiza sem overflow horizontal, exibe os 5 Faróis e abre modal de Acordo Comercial", () => {
    Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: 320 });
    window.dispatchEvent(new Event("resize"));

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={qc}>
        <CommercialPrioritization />
      </QueryClientProvider>,
    );

    expect(container.firstElementChild?.className).toContain("overflow-x-hidden");
    expect(screen.getAllByText("Acordo Comercial").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Prioridade Máxima")).toBeInTheDocument();
    expect(screen.getByText("Prioridade Alta")).toBeInTheDocument();
    expect(screen.getByText("Prioridade Padrão")).toBeInTheDocument();
    expect(screen.getByText("Aguardar / Pausado")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Editar Acordo/i }));
    expect(screen.getByLabelText(/Justificativa do Acordo Comercial/i)).toBeInTheDocument();
  });
});
