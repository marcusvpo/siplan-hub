import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { ConversionIssuesTab } from "./ConversionIssuesTab";

vi.mock("@/hooks/useConversionIssues", () => ({
  ISSUE_KIND_LABELS: {
    post_golive: "Pós-GoLive",
    pending_leg: "Sistema / Perna Pendente",
    homologation_followup: "Complemento de Homologação",
  },
  useConversionIssues: () => ({
    issues: [],
    isLoading: false,
    createIssue: { mutateAsync: vi.fn(), isPending: false },
    updateIssue: { mutateAsync: vi.fn(), isPending: false },
    editIssue: { mutateAsync: vi.fn(), isPending: false },
    resolveIssue: { mutateAsync: vi.fn(), isPending: false },
    reopenIssue: { mutateAsync: vi.fn(), isPending: false },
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

describe("layout da aba de pendencias", () => {
  it("mantem filtros compactos e responsivos", () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ConversionIssuesTab
          currentUserId="user-1"
          currentUserName="Usuario"
        />
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("conversion-issues-tab")).toHaveClass(
      "space-y-2",
    );
    expect(screen.getByPlaceholderText(/Buscar por cliente/)).toHaveClass(
      "h-10",
      "sm:h-8",
    );
    screen.getAllByRole("combobox").forEach((filter) => {
      expect(filter).toHaveClass("h-10", "sm:h-8");
    });
    expect(screen.getByRole("button", { name: /Relatar/ })).toHaveClass(
      "h-10",
      "sm:h-8",
    );
  });
});
