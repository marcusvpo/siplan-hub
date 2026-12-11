import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import { ConversionDetailDrawer } from "./ConversionDetailDrawer";

vi.mock("@/hooks/useConversionPosts", () => ({
  useConversionPosts: () => ({
    posts: [],
    loading: false,
    createPost: vi.fn(),
    deletePost: vi.fn(),
    uploadImage: vi.fn(),
  }),
}));

vi.mock("@/hooks/useHomologationEvents", () => ({
  useHomologationEvents: () => ({ events: [], loading: false }),
}));

vi.mock("@/hooks/useHomologationRounds", () => ({
  useHomologationRounds: () => ({ rounds: [], isLoading: false }),
  openConversionArtifact: vi.fn(),
}));

vi.mock("@/hooks/useConversionEngines", () => ({
  useRequestConversionEngine: () => ({ requestEngine: vi.fn(), isRequesting: false }),
}));

vi.mock("@/hooks/useTeamAreas", () => ({
  useTeamAreas: () => ({ members: [] }),
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ hasPermission: () => true }),
}));

vi.mock("@/hooks/useCompleteConversion", () => ({
  useCompleteConversion: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/components/conversion/NewPostForm", () => ({
  NewPostForm: () => <div data-testid="new-post-form" />,
}));

vi.mock("@/components/conversion/ConversionPostFeed", () => ({
  ConversionPostFeed: () => <div data-testid="post-feed" />,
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
  currentRoundNumber: 1,
};

function renderDrawer(item: ConversionQueueItem = baseItem) {
  return render(
    <MemoryRouter>
      <ConversionDetailDrawer
        open
        onOpenChange={vi.fn()}
        item={item}
        currentUserId="user-1"
        currentUserName="Ademar Souza"
        onAssignToMe={vi.fn()}
        onTransfer={vi.fn()}
        onUpdateStatus={vi.fn()}
        onUpdatePriority={vi.fn()}
        onRemoveFromQueue={vi.fn()}
        onOpenSendHomologation={vi.fn()}
      />
    </MemoryRouter>,
  );
}

describe("ConversionDetailDrawer", () => {
  it("tem só as abas Detalhes, Rodadas e Histórico, com o feed dentro de Detalhes", () => {
    renderDrawer();
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(tabs).toHaveLength(3);
    expect(tabs[0]).toMatch(/Detalhes/);
    expect(tabs[1]).toMatch(/Rodadas/);
    expect(tabs[2]).toMatch(/Histórico/);

    const feed = screen.getByTestId("conversion-feed-section");
    expect(within(feed).getByText(/Feed da conversão/)).toBeInTheDocument();
    expect(within(feed).getByTestId("new-post-form")).toBeInTheDocument();
    expect(within(feed).getByTestId("post-feed")).toBeInTheDocument();
    expect(screen.queryByText("Observações técnicas da conversão")).not.toBeInTheDocument();
  });

  it("usa o vocabulário Implantação, sem Go-Live", () => {
    renderDrawer();
    expect(screen.getByText(/Implantação:/)).toBeInTheDocument();
    expect(screen.queryByText(/Go-Live/)).not.toBeInTheDocument();
  });

  it("botão Concluir abre o modal de conclusão", () => {
    renderDrawer();
    fireEvent.click(screen.getByRole("button", { name: /Concluir conversão/ }));
    expect(screen.getByTestId("complete-conversion-dialog")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: /Concluir com pendências/ })).toBeInTheDocument();
  });

});
