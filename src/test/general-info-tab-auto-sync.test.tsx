import { useEffect } from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ProjectV2 } from "@/types/ProjectV2";
import {
  createDefaultObservationsState,
  LEXICAL_FORMAT_BOLD,
  LEXICAL_FORMAT_STRIKETHROUGH,
} from "@/utils/default-project-observations";
import { appendStageSubBulletToLexical } from "@/utils/project-observations-sync";
import { richTextToPlainText } from "@/lib/lexical";

const mockCanEditProjects = vi.fn(() => true);
const mockEditorMountCount = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      insert: vi.fn().mockResolvedValue({ data: null, error: null }),
      update: vi.fn().mockReturnThis(),
    })),
  },
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    canEditProjects: mockCanEditProjects(),
  }),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: {
      id: "user-1",
      email: "analista@siplan.com.br",
      user_metadata: { full_name: "Maria Santos" },
    },
  }),
}));

vi.mock("@/hooks/useOperationalMapping", () => ({
  useOperationalCollaborators: () => ({ data: [] }),
}));

vi.mock("@/hooks/useModelGenerationJobs", () => ({
  useModelWorkerStatus: () => ({ online: false }),
}));

vi.mock("@/hooks/useImproveTextJobs", () => ({
  useImproveTextJobs: () => ({
    enqueueJob: { mutate: vi.fn() },
    activeJob: null,
  }),
}));

vi.mock("@/components/ProjectManagement/Forms/ProjectHeaderForm", () => ({
  ProjectHeaderForm: () => <div data-testid="mock-project-header-form" />,
}));

vi.mock("@/components/ProjectManagement/Forms/StageNotesAccordion", () => ({
  StageNotesAccordion: () => <div data-testid="mock-stage-notes-accordion" />,
}));

vi.mock("@/components/ui/rich-text-editor", () => ({
  RichTextEditor: ({
    content,
    onChange,
  }: {
    content: string | object;
    onChange?: (val: string) => void;
  }) => {
    useEffect(() => {
      mockEditorMountCount();
    }, []);
    const serialized = typeof content === "string" ? content : JSON.stringify(content);
    return (
      <div>
        <div data-testid="mock-rich-text-editor">{richTextToPlainText(serialized)}</div>
        {onChange && (
          <button
            type="button"
            data-testid="mock-type-local"
            onClick={() => onChange('{"root":{"children":[{"type":"paragraph","version":1,"children":[{"type":"text","version":1,"text":"Digitando localmente"}]}],"type":"root","version":1}}')}
          >
            Digitar
          </button>
        )}
      </div>
    );
  },
}));

vi.mock("@/components/ui/voice-dictation-button", () => ({
  VoiceDictationButton: () => null,
}));

vi.mock("@/components/ProjectManagement/Forms/ObservationsHistoryDialog", () => ({
  ObservationsHistoryDialog: () => null,
}));

import { GeneralInfoTab } from "@/components/ProjectManagement/Tabs/GeneralInfoTab";

function buildProject(overrides: Partial<ProjectV2> = {}): ProjectV2 {
  return {
    id: "proj-tab-1",
    clientName: "Cartório AutoSync",
    ticketNumber: "800001",
    systemType: "Orion PRO",
    implantationType: "new",
    tags: [],
    priority: "normal",
    projectType: "new",
    healthScore: "ok",
    globalStatus: "in-progress",
    overallProgress: 30,
    projectLeader: "Maria Santos",
    legacySystem: "Cartório Legado",
    soldHours: 40,
    createdAt: new Date("2026-11-20T12:00:00Z"),
    lastUpdatedAt: new Date("2026-11-23T12:00:00Z"),
    lastUpdatedBy: "Maria Santos",
    isDeleted: false,
    isArchived: false,
    stages: {
      infra: {
        status: "in-progress",
        startDate: new Date("2026-11-20T12:00:00Z"),
      },
      adherence: {
        status: "in-progress",
        responsible: "Ricardo Vieira",
        endDate: new Date("2026-12-02T12:00:00Z"),
        hasProductGap: false,
        analysisComplete: false,
      },
      conversion: { status: "todo" },
      environment: { status: "todo", approvedByInfra: false, testAvailable: false },
      implementation: {
        status: "todo",
        phase1: { status: "todo", isConfirmed: false },
        phase2: { status: "todo", isConfirmed: false },
      },
      post: { status: "todo", followupNeeded: false },
    },
    ...overrides,
  };
}

describe("GeneralInfoTab — sincronização automática em tempo real", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCanEditProjects.mockReturnValue(true);
  });

  it("não exibe banner nem botões manuais e sincroniza automaticamente preservando sub-bullets manuais", async () => {
    const initial = buildProject();
    const oldLex = appendStageSubBulletToLexical(
      createDefaultObservationsState(initial),
      "adherence",
      "21/11 - Alinhado escopo com o tabelião",
    );

    const projectWithDriftedStage: ProjectV2 = {
      ...initial,
      stages: {
        ...initial.stages,
        adherence: {
          ...initial.stages.adherence,
          status: "done",
          responsible: "Ricardo Vieira",
          endDate: new Date("2026-12-04T12:00:00Z"),
          analysisComplete: true,
        },
      },
      notes: {
        id: "notes-1",
        projectId: initial.id,
        blocks: [{ id: "b1", type: "paragraph", content: oldLex }],
        lastEditedBy: "Maria Santos",
        lastEditedAt: new Date("2026-11-23T12:00:00Z"),
      },
    };

    const onUpdate = vi.fn();

    render(
      <MemoryRouter>
        <GeneralInfoTab project={projectWithDriftedStage} onUpdate={onUpdate} />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/Deseja sincronizar as linhas/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /Atualizar linhas/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Sincronizar etapas/i })).toBeNull();

    await waitFor(() => {
      const editorText = screen.getByTestId("mock-rich-text-editor").textContent || "";
      expect(editorText).toContain("Análise de Aderência: Adequado por Ricardo Vieira em 04/12");
      expect(editorText).toContain("21/11 - Alinhado escopo com o tabelião");
    });
  });

  it("reflete atualizações externas de etapas e notes em tempo real sem reabrir o modal", async () => {
    const initial = buildProject();
    const initialLex = createDefaultObservationsState(initial);
    const projectV1: ProjectV2 = {
      ...initial,
      notes: {
        id: "notes-1",
        projectId: initial.id,
        blocks: [{ id: "b1", type: "paragraph", content: initialLex }],
        lastEditedBy: "Maria Santos",
        lastEditedAt: new Date("2026-11-23T12:00:00Z"),
      },
    };

    const onUpdate = vi.fn();

    const { rerender } = render(
      <MemoryRouter>
        <GeneralInfoTab project={projectV1} onUpdate={onUpdate} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("mock-rich-text-editor").textContent).toContain(
      "Análise de Aderência: Em análise com Ricardo Vieira (agendado para 02/12)",
    );

    const projectV2: ProjectV2 = {
      ...projectV1,
      stages: {
        ...projectV1.stages,
        adherence: {
          ...projectV1.stages.adherence,
          endDate: new Date("2026-12-10T12:00:00Z"),
        },
      },
    };
    projectV2.notes = {
      ...projectV1.notes!,
      blocks: [{ id: "b2", type: "paragraph", content: createDefaultObservationsState(projectV2) }],
      lastEditedAt: new Date("2026-11-24T12:00:00Z"),
    };

    rerender(
      <MemoryRouter>
        <GeneralInfoTab project={projectV2} onUpdate={onUpdate} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("mock-rich-text-editor").textContent).toContain(
        "Análise de Aderência: Em análise com Ricardo Vieira (agendado para 10/12)",
      );
    });
  });

  it("em modo somente leitura exibe as etapas sincronizadas sem disparar onUpdate", async () => {
    mockCanEditProjects.mockReturnValue(false);
    const initial = buildProject();
    const oldLex = createDefaultObservationsState(initial);
    const readOnlyProject: ProjectV2 = {
      ...initial,
      stages: {
        ...initial.stages,
        infra: {
          status: "done",
          responsible: "Alex Silva",
          endDate: new Date("2026-11-28T12:00:00Z"),
        },
      },
      notes: {
        id: "notes-ro",
        projectId: initial.id,
        blocks: [{ id: "b1", type: "paragraph", content: oldLex }],
        lastEditedBy: "Maria Santos",
        lastEditedAt: new Date("2026-11-23T12:00:00Z"),
      },
    };

    const onUpdate = vi.fn();

    render(
      <MemoryRouter>
        <GeneralInfoTab project={readOnlyProject} onUpdate={onUpdate} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("mock-rich-text-editor").textContent).toContain(
      "Análise de Infra: Concluída por Alex Silva em 28/11",
    );
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("preserva sufixo manual inline, data tachada da Fase 1 e nota manual em etapa todo ao reabrir GeneralInfoTab", async () => {
    const initial = buildProject({
      stages: {
        ...buildProject().stages,
        conversion: { status: "todo" },
        implementation: {
          status: "todo",
          phase1: {
            status: "todo",
            isConfirmed: true,
            confirmedAt: new Date("2026-11-23T12:00:00Z"),
            startDate: new Date("2026-12-08T12:00:00Z"),
            endDate: new Date("2026-12-12T12:00:00Z"),
            responsible: "Rodrigo Brites",
          },
          phase2: { status: "todo", isConfirmed: false },
        },
      },
    });

    const parsed = JSON.parse(createDefaultObservationsState(initial));
    // Sufixo manual inline em Aderência
    parsed.root.children[1].children[1].children.push({
      detail: 0,
      format: 0,
      mode: "normal",
      style: "",
      text: "- aguardar confirmação do tabelião",
      type: "text",
      version: 1,
    });
    // Nota manual em Conversão (todo)
    parsed.root.children[1].children[2].children = [
      { detail: 0, format: 1, mode: "normal", style: "", text: "Conversão:", type: "text", version: 1 },
      { detail: 0, format: 0, mode: "normal", style: "", text: " Aguardando envio do backup", type: "text", version: 1 },
    ];
    // Data tachada anterior na Fase 1
    parsed.root.children[3].children[0].children = [
      { detail: 0, format: LEXICAL_FORMAT_BOLD, mode: "normal", style: "", text: "Implantação:", type: "text", version: 1 },
      { detail: 0, format: 0, mode: "normal", style: "", text: " ", type: "text", version: 1 },
      { detail: 0, format: 0, mode: "normal", style: "color: #10B981;", text: "Confirmada", type: "text", version: 1 },
      { detail: 0, format: 0, mode: "normal", style: "", text: " - ", type: "text", version: 1 },
      { detail: 0, format: LEXICAL_FORMAT_STRIKETHROUGH, mode: "normal", style: "", text: "01/12 a 05/12", type: "text", version: 1 },
      { detail: 0, format: 0, mode: "normal", style: "", text: " ", type: "text", version: 1 },
      { detail: 0, format: LEXICAL_FORMAT_BOLD, mode: "normal", style: "", text: "08/12 a 12/12", type: "text", version: 1 },
      { detail: 0, format: 0, mode: "normal", style: "", text: " (confirmada em 23/11) ", type: "text", version: 1 },
    ];

    const projectWithManualPreservations: ProjectV2 = {
      ...initial,
      notes: {
        id: "notes-preserve",
        projectId: initial.id,
        blocks: [{ id: "b1", type: "paragraph", content: JSON.stringify(parsed) }],
        lastEditedBy: "Maria Santos",
        lastEditedAt: new Date("2026-11-23T12:00:00Z"),
      },
    };

    const onUpdate = vi.fn();
    render(
      <MemoryRouter>
        <GeneralInfoTab project={projectWithManualPreservations} onUpdate={onUpdate} />
      </MemoryRouter>,
    );

    const text = screen.getByTestId("mock-rich-text-editor").textContent || "";
    expect(text).toContain("aguardar confirmação do tabelião");
    expect(text).toContain("Conversão: Aguardando envio do backup");
    expect(text).toContain("01/12 a 05/12 08/12 a 12/12");
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("não remonta indevidamente o Lexical durante edição local quando chega refetch em background", async () => {
    const initial = buildProject();
    const initialLex = createDefaultObservationsState(initial);
    const projectV1: ProjectV2 = {
      ...initial,
      notes: {
        id: "notes-local",
        projectId: initial.id,
        blocks: [{ id: "b1", type: "paragraph", content: initialLex }],
        lastEditedBy: "Maria Santos",
        lastEditedAt: new Date("2026-11-23T12:00:00Z"),
      },
    };

    const { rerender } = render(
      <MemoryRouter>
        <GeneralInfoTab project={projectV1} onUpdate={vi.fn()} />
      </MemoryRouter>,
    );

    const mountsBeforeEdit = mockEditorMountCount.mock.calls.length;

    // Simula digitação local no editor
    fireEvent.click(screen.getByTestId("mock-type-local"));
    await waitFor(() => {
      expect(screen.getByTestId("mock-rich-text-editor").textContent).toContain(
        "Digitando localmente",
      );
    });

    // Chega refetch em background com notes antigo enquanto há edição local pendente
    const bgRefetchProject: ProjectV2 = {
      ...projectV1,
      lastUpdatedAt: new Date("2026-11-24T12:00:00Z"),
      notes: {
        ...projectV1.notes!,
        blocks: [{ id: "b-bg", type: "paragraph", content: initialLex }],
        lastEditedAt: new Date("2026-11-24T12:00:00Z"),
      },
    };

    rerender(
      <MemoryRouter>
        <GeneralInfoTab project={bgRefetchProject} onUpdate={vi.fn()} />
      </MemoryRouter>,
    );

    expect(mockEditorMountCount.mock.calls.length).toBe(mountsBeforeEdit);
    expect(screen.getByTestId("mock-rich-text-editor").textContent).toContain(
      "Digitando localmente",
    );
  });

  it("usa 'Sincronização Automática' como lastEditedBy no auto-sync silencioso ao abrir e mantém nome do usuário em edição manual", async () => {
    const initial = buildProject();
    const oldLex = createDefaultObservationsState(initial);
    const driftedProject: ProjectV2 = {
      ...initial,
      stages: {
        ...initial.stages,
        infra: {
          status: "done",
          responsible: "Alex Silva",
          endDate: new Date("2026-11-29T12:00:00Z"),
        },
      },
      notes: {
        id: "notes-author",
        projectId: initial.id,
        blocks: [{ id: "b1", type: "paragraph", content: oldLex }],
        lastEditedBy: "Maria Santos",
        lastEditedAt: new Date("2026-11-23T12:00:00Z"),
      },
    };

    const onUpdate = vi.fn();
    render(
      <MemoryRouter>
        <GeneralInfoTab project={driftedProject} onUpdate={onUpdate} />
      </MemoryRouter>,
    );

    await waitFor(
      () => {
        expect(onUpdate).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    const autoSyncPayload = onUpdate.mock.calls[0][0] as ProjectV2;
    expect(autoSyncPayload.notes?.lastEditedBy).toBe("Sincronização Automática");

    onUpdate.mockClear();
    fireEvent.click(screen.getByTestId("mock-type-local"));
    await waitFor(
      () => {
        expect(onUpdate).toHaveBeenCalled();
      },
      { timeout: 2000 },
    );
    const manualEditPayload = onUpdate.mock.calls[0][0] as ProjectV2;
    expect(manualEditPayload.notes?.lastEditedBy).toBe("Maria Santos");
  });
});
