import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import { SendHomologationRoundDialog } from "./SendHomologationRoundDialog";

const mutateAsync = vi.fn();

vi.mock("@/hooks/useHomologationRounds", () => ({
  useHomologationRounds: () => ({
    rounds: [],
    createRound: { mutateAsync, isPending: false },
  }),
}));

vi.mock("@/hooks/useOperationalImplementers", () => ({
  useOperationalImplementers: () => ({
    implementers: [],
    isLoading: false,
    getImplementersForSystem: () => [
      { id: "imp-1", name: "Julio Araujo", email: "", systemSlugs: ["orion-reg"] },
    ],
    normalizeSystemToSlug: () => "orion-reg",
  }),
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
  queueStatus: "in_progress",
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
  currentRoundNumber: 0,
};

function renderDialog(item: ConversionQueueItem = baseItem) {
  return render(<SendHomologationRoundDialog open onOpenChange={vi.fn()} item={item} />);
}

describe("layout do modal Enviar para Homologação", () => {
  it("mantém cabeçalho e rodapé fixos com corpo rolável", () => {
    renderDialog();

    expect(screen.getByTestId("send-homologation-dialog")).toHaveClass(
      "flex",
      "flex-col",
      "overflow-hidden",
      "p-0",
      "sm:p-0",
      "sm:max-h-[90dvh]",
    );

    expect(screen.getByTestId("send-homologation-body")).toHaveClass(
      "min-h-0",
      "flex-1",
      "overflow-y-auto",
    );

    expect(screen.getByRole("button", { name: /Enviar Rodada #1/ })).toBeInTheDocument();
  });

  it("mascara a senha e permite revelar", () => {
    renderDialog();

    const password = screen.getByTestId("send-homologation-password");
    expect(password).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByRole("button", { name: "Mostrar senha" }));
    expect(password).toHaveAttribute("type", "text");
  });

  it("exibe presets da primeira rodada e a dica do Orion REG", () => {
    renderDialog();

    expect(screen.getByRole("button", { name: "Base completa" })).toBeInTheDocument();
    expect(
      screen.getByText("Orion REG: homologação exclusiva do Julio Araujo"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("send-homologation-recipients")).toHaveTextContent(
      "Todos os implantadores ativos do sistema Orion REG (Julio Araujo)",
    );
  });

  it("usa 'Todos implantadores do sistema' como padrão, sem pré-selecionar a sugestão", () => {
    renderDialog({ ...baseItem, homologationAnalyst: "imp-1" });

    expect(screen.getByRole("combobox", { name: /Implantador/ })).toHaveTextContent(
      "Todos implantadores do sistema Orion REG",
    );
    expect(screen.getByTestId("send-homologation-suggestion")).toHaveTextContent(
      "Sugestão pelo roteamento: Julio Araujo",
    );

    fireEvent.click(screen.getByRole("button", { name: "Usar sugestão" }));
    expect(screen.getByTestId("send-homologation-recipients")).toHaveTextContent(
      "Quem será avisado: Julio Araujo",
    );
    expect(screen.queryByTestId("send-homologation-suggestion")).not.toBeInTheDocument();
  });

  it("mostra o nome do sistema na opção padrão e o vocabulário de Implantação", () => {
    renderDialog({ ...baseItem, systemType: "Orion PRO" });

    expect(screen.getByRole("combobox", { name: /Implantador/ })).toHaveTextContent(
      "Todos implantadores do sistema Orion PRO",
    );
    expect(screen.getByText("Nº Chamado")).toBeInTheDocument();
    expect(screen.getByText("Implantação · prazo da homologação")).toBeInTheDocument();
    expect(screen.getByText("Nº Chamado 0800 da rodada")).toBeInTheDocument();
    expect(screen.getByTestId("send-homologation-deadline")).toHaveTextContent(
      "último dia útil antes do início da Implantação",
    );
    const dialogText = screen.getByTestId("send-homologation-dialog").textContent ?? "";
    expect(dialogText).not.toMatch(/go-live|nextcloud|ellevo|Fila geral/i);
  });

  it("avisa quando o projeto não tem data de Implantação Fase 1", () => {
    renderDialog({ ...baseItem, deploymentDate: null });

    const warning = screen.getByTestId("send-homologation-no-deployment-date");
    expect(warning).toHaveTextContent("Projeto sem data de Implantação Fase 1 em Projetos");
    expect(screen.getByRole("link", { name: /Abrir projeto/ })).toHaveAttribute(
      "href",
      "/projects?id=project-1",
    );
  });

  it("usa os presets e o rótulo de reenvio quando N > 1", () => {
    renderDialog({ ...baseItem, currentRoundNumber: 1, queueStatus: "homologation_issues" });

    expect(screen.getByRole("button", { name: "Reenvio de correções" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reenviar Rodada #2/ })).toBeInTheDocument();
  });
});
