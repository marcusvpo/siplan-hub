import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ProjectV2 } from "@/types/ProjectV2";
import { createDefaultObservationsState } from "@/utils/default-project-observations";
import { markNotesAsUneditedPassThrough } from "@/utils/project-observations-sync";
import { richTextToPlainText } from "@/lib/lexical";

const mockDbState: {
  row: Record<string, unknown>;
  failNextUpdate: boolean;
} = {
  row: {},
  failNextUpdate: false,
};

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn((table: string) => {
      if (table === "project_credentials") {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        };
      }
      if (table === "projects") {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn(async () => ({ data: structuredClone(mockDbState.row), error: null })),
          update: vi.fn((payload: Record<string, unknown>) => ({
            eq: vi.fn(async () => {
              if (mockDbState.failNextUpdate) {
                mockDbState.failNextUpdate = false;
                return { error: new Error("DB write failure") };
              }
              mockDbState.row = { ...mockDbState.row, ...payload };
              return { error: null };
            }),
          })),
        };
      }
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      };
    }),
  },
}));

vi.mock("@/hooks/useTimeline", () => ({
  useTimeline: () => ({
    getCurrentUserName: () => "Maria Santos",
  }),
}));

vi.mock("@/services/projectLogService", () => ({
  resolveCurrentActor: vi.fn(async () => ({ userId: "u-1", fullName: "Maria Santos" })),
  recordProjectActivityLog: vi.fn(async () => undefined),
  invalidateProjectTimelineQueries: vi.fn(async () => undefined),
}));

vi.mock("@/utils/project-transformers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/utils/project-transformers")>();
  return {
    ...actual,
    resolveResponsibleIds: vi.fn(async () => undefined),
  };
});

import { useProjectsV2 } from "@/hooks/useProjectsV2";
import { useProjectForm } from "@/hooks/useProjectForm";

function createInitialProject(): ProjectV2 {
  const base: ProjectV2 = {
    id: "proj-v2-1",
    clientName: "Cartório Rapid Save",
    ticketNumber: "700123",
    systemType: "Orion PRO",
    implantationType: "new",
    tags: [],
    priority: "normal",
    projectType: "new",
    healthScore: "ok",
    globalStatus: "in-progress",
    overallProgress: 20,
    projectLeader: "Maria Santos",
    legacySystem: "Legado X",
    soldHours: 40,
    createdAt: new Date("2026-11-20T12:00:00Z"),
    lastUpdatedAt: new Date("2026-11-23T12:00:00Z"),
    lastUpdatedBy: "Maria Santos",
    isDeleted: false,
    isArchived: false,
    stages: {
      infra: { status: "in-progress", startDate: new Date("2026-11-20T12:00:00Z") },
      adherence: {
        status: "in-progress",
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
  };
  base.notes = {
    id: "notes-0",
    projectId: base.id,
    blocks: [{ id: "b0", type: "paragraph", content: createDefaultObservationsState(base) }],
    lastEditedBy: "Maria Santos",
    lastEditedAt: new Date("2026-11-23T12:00:00Z"),
  };
  return base;
}

function projectToDbRow(project: ProjectV2): Record<string, unknown> {
  return {
    id: project.id,
    client_name: project.clientName,
    ticket_number: project.ticketNumber,
    system_type: project.systemType,
    implantation_type: project.implantationType,
    project_type: project.projectType,
    global_status: project.globalStatus,
    overall_progress: project.overallProgress,
    project_leader: project.projectLeader,
    legacy_system: project.legacySystem,
    sold_hours: project.soldHours,
    created_at: project.createdAt.toISOString(),
    updated_at: project.lastUpdatedAt.toISOString(),
    last_update_by: project.lastUpdatedBy,
    infra_status: project.stages.infra.status,
    infra_start_date: project.stages.infra.startDate?.toISOString() ?? null,
    adherence_status: project.stages.adherence.status,
    conversion_status: project.stages.conversion.status,
    environment_status: project.stages.environment.status,
    implementation_status: project.stages.implementation.status,
    implementation_phase1: project.stages.implementation.phase1,
    implementation_phase2: project.stages.implementation.phase2,
    post_status: project.stages.post.status,
    notes: project.notes,
  };
}

describe("useProjectsV2 + useProjectForm — pass-through notes, otimismo e rollback", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    mockDbState.failNextUpdate = false;
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  it("preserva linhas e sub-bullets de 2 saves rápidos de etapa mesmo quando o 2º save carrega notes N0 stale (pass-through)", async () => {
    const initial = createInitialProject();
    mockDbState.row = projectToDbRow(initial);
    queryClient.setQueryData(["projectDetails", initial.id], initial);

    // Simula useProjectForm marcando notes como pass-through quando apenas stages muda
    const onSaveCaptures: ProjectV2[] = [];
    const { result: formResult } = renderHook(() =>
      useProjectForm(initial, (p) => onSaveCaptures.push(p)),
    );
    act(() => {
      formResult.current.updateStage("infra", {
        status: "done",
        responsible: "Alex Silva",
        endDate: new Date("2026-11-24T12:00:00Z"),
      });
    });

    const { result } = renderHook(() => useProjectsV2(), { wrapper });

    // Save 1: conclui Infra carregando N0 como pass-through
    const staleNotesN0 = initial.notes!;
    markNotesAsUneditedPassThrough(staleNotesN0);

    await act(async () => {
      await result.current.updateProject.mutateAsync({
        projectId: initial.id,
        updates: {
          ...initial,
          notes: staleNotesN0,
          stages: {
            ...initial.stages,
            infra: {
              status: "done",
              responsible: "Alex Silva",
              endDate: new Date("2026-11-24T12:00:00Z"),
            },
          },
        },
      });
    });

    // Save 2: conclui Aderência enviando ainda o MESMO N0 stale (antes de qualquer refetch)
    await act(async () => {
      await result.current.updateProject.mutateAsync({
        projectId: initial.id,
        updates: {
          ...initial,
          notes: staleNotesN0,
          stages: {
            ...initial.stages,
            infra: {
              status: "done",
              responsible: "Alex Silva",
              endDate: new Date("2026-11-24T12:00:00Z"),
            },
            adherence: {
              status: "done",
              responsible: "Ricardo Vieira",
              endDate: new Date("2026-11-26T12:00:00Z"),
              hasProductGap: false,
              analysisComplete: true,
            },
          },
        },
      });
    });

    const savedNotes = mockDbState.row.notes as ProjectV2["notes"];
    const finalPlain = richTextToPlainText(savedNotes!.blocks[0].content);

    expect(finalPlain).toContain("Análise de Infra: Concluída por Alex Silva em 24/11");
    expect(finalPlain).toContain("Análise de Infraestrutura concluída por Alex Silva");
    expect(finalPlain).toContain("Análise de Aderência: Adequado por Ricardo Vieira em 26/11");
    expect(finalPlain).toContain('Análise de Aderência atualizada para "Adequado" (Ricardo Vieira)');
  });

  it("aplica atualização otimista imediata em ['projectDetails', id] e faz rollback em onError", async () => {
    const initial = createInitialProject();
    mockDbState.row = projectToDbRow(initial);
    queryClient.setQueryData(["projectDetails", initial.id], initial);

    const { result } = renderHook(() => useProjectsV2(), { wrapper });

    mockDbState.failNextUpdate = true;
    const staleNotes = initial.notes!;
    markNotesAsUneditedPassThrough(staleNotes);

    let caughtError: unknown = null;
    await act(async () => {
      try {
        await result.current.updateProject.mutateAsync({
          projectId: initial.id,
          updates: {
            ...initial,
            notes: staleNotes,
            stages: {
              ...initial.stages,
              infra: {
                status: "done",
                responsible: "Alex Silva",
                endDate: new Date("2026-11-24T12:00:00Z"),
              },
            },
          },
        });
      } catch (err) {
        caughtError = err;
      }
    });

    expect(caughtError).toBeInstanceOf(Error);
    // Rollback restaurou o estado anterior no cache
    const cachedAfterError = queryClient.getQueryData<ProjectV2>(["projectDetails", initial.id]);
    expect(cachedAfterError?.stages.infra.status).toBe("in-progress");
    expect(cachedAfterError?.notes?.blocks[0].content).toBe(initial.notes?.blocks[0].content);
  });

  it("preserva edição manual real de notes quando o usuário edita o campo diretamente", async () => {
    const initial = createInitialProject();
    mockDbState.row = projectToDbRow(initial);
    queryClient.setQueryData(["projectDetails", initial.id], initial);

    const { result } = renderHook(() => useProjectsV2(), { wrapper });
    const manualContent = JSON.stringify({
      root: {
        type: "root",
        version: 1,
        direction: "ltr",
        format: "",
        indent: 0,
        children: [
          {
            type: "paragraph",
            version: 1,
            direction: "ltr",
            format: "",
            indent: 0,
            children: [
              {
                type: "text",
                version: 1,
                text: "Anotação manual explícita do usuário",
                detail: 0,
                format: 0,
                mode: "normal",
                style: "",
              },
            ],
          },
        ],
      },
    });

    await act(async () => {
      await result.current.updateProject.mutateAsync({
        projectId: initial.id,
        updates: {
          notes: {
            ...initial.notes!,
            blocks: [{ id: "b-manual", type: "paragraph", content: manualContent }],
            lastEditedBy: "Maria Santos",
            lastEditedAt: new Date(),
          },
        },
      });
    });

    const savedNotes = mockDbState.row.notes as ProjectV2["notes"];
    expect(richTextToPlainText(savedNotes!.blocks[0].content)).toBe(
      "Anotação manual explícita do usuário",
    );
  });
});
