import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { createDefaultObservationsState } from "@/utils/default-project-observations";
import { richTextToPlainText } from "@/lib/lexical";

const mockProjectRows: Array<Record<string, unknown>> = [];
const mockUpdateOutcomes: Array<Array<{ id: string }>> = [];
const mockUpdateCalls: Array<{ payload: Record<string, unknown>; eqs: Record<string, unknown> }> = [];

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn((table: string) => {
      if (table === "projects") {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn(async () => ({
            data: mockProjectRows.shift() ?? null,
            error: null,
          })),
          update: vi.fn((payload: Record<string, unknown>) => {
            const eqs: Record<string, unknown> = {};
            const chain = {
              eq: vi.fn((col: string, val: unknown) => {
                eqs[col] = val;
                return chain;
              }),
              select: vi.fn(async () => {
                mockUpdateCalls.push({ payload, eqs });
                return {
                  data: mockUpdateOutcomes.shift() ?? [{ id: "proj-ext-1" }],
                  error: null,
                };
              }),
              then: (resolve: (val: { error: null }) => void) => {
                mockUpdateCalls.push({ payload, eqs });
                resolve({ error: null });
              },
            };
            return chain;
          }),
        };
      }
      if (table === "conversion_queue") {
        const queueChain = {
          select: vi.fn().mockReturnThis(),
          order: vi.fn(() => queueChain),
          then: (resolve: (val: { data: unknown[]; error: null }) => void) =>
            resolve({ data: [], error: null }),
          update: vi.fn(() => ({
            eq: vi.fn().mockResolvedValue({ error: null }),
          })),
        };
        return queueChain;
      }
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockResolvedValue({ data: [], error: null }),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        insert: vi.fn().mockResolvedValue({ error: null }),
      };
    }),
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: "u-actor", email: "actor@siplan.com.br" } },
      }),
    },
    channel: vi.fn(() => ({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockReturnThis(),
    })),
    removeChannel: vi.fn(),
  },
}));

vi.mock("@/services/activityLogger", () => ({
  activityLogger: {
    logConversionAction: vi.fn(),
  },
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u-conv", email: "conv@siplan.com.br", user_metadata: { full_name: "Ademar Souza" } },
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

import { syncProjectObservationsInDb } from "@/utils/project-observations-sync";
import { useConversionQueue } from "@/hooks/useConversionQueue";

function makeDbProjectRow(updatedAt: string, adherenceResponsible: string): Record<string, unknown> {
  const initialLex = createDefaultObservationsState({
    id: "proj-ext-1",
    systemType: "Orion PRO",
    globalStatus: "in-progress",
    stages: {
      infra: { status: "todo" },
      adherence: { status: "in-progress", hasProductGap: false, analysisComplete: false },
      conversion: { status: "todo" },
      environment: { status: "todo", approvedByInfra: false, testAvailable: false },
      implementation: {
        status: "todo",
        phase1: { status: "todo", isConfirmed: false },
        phase2: { status: "todo", isConfirmed: false },
      },
      post: { status: "todo", followupNeeded: false },
    },
  });

  return {
    id: "proj-ext-1",
    client_name: "Cartório Concorrência",
    ticket_number: "900111",
    system_type: "Orion PRO",
    global_status: "in-progress",
    created_at: "2026-11-20T12:00:00.000Z",
    updated_at: updatedAt,
    adherence_status: "in-progress",
    adherence_responsible: adherenceResponsible,
    adherence_end_date: "2026-12-09",
    conversion_status: "in-progress",
    conversion_responsible: "Luciane Lima",
    notes: {
      id: "n-ext",
      projectId: "proj-ext-1",
      blocks: [{ id: "b1", type: "paragraph", content: initialLex }],
      lastEditedBy: "Sistema",
      lastEditedAt: updatedAt,
    },
  };
}

describe("syncProjectObservationsInDb (concorrência otimista) e chamadores externos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockProjectRows.length = 0;
    mockUpdateOutcomes.length = 0;
    mockUpdateCalls.length = 0;
  });

  it("faz 1 única nova tentativa quando updated_at sofre conflito concorrente e grava com o updated_at fresco", async () => {
    mockProjectRows.push(
      makeDbProjectRow("2026-11-23T10:00:00.000Z", "Ricardo Vieira"),
      makeDbProjectRow("2026-11-23T10:00:05.000Z", "Julio Araujo"),
    );
    // 1ª tentativa retorna 0 linhas (conflito); 2ª tentativa retorna 1 linha (sucesso)
    mockUpdateOutcomes.push([], [{ id: "proj-ext-1" }]);

    await syncProjectObservationsInDb({
      projectId: "proj-ext-1",
      actorName: "Agenda dos Analistas",
    });

    expect(mockUpdateCalls).toHaveLength(2);
    expect(mockUpdateCalls[0].eqs.updated_at).toBe("2026-11-23T10:00:00.000Z");
    expect(mockUpdateCalls[1].eqs.updated_at).toBe("2026-11-23T10:00:05.000Z");
    const savedNotes = mockUpdateCalls[1].payload.notes as { blocks: Array<{ content: string }> };
    expect(richTextToPlainText(savedNotes.blocks[0].content)).toContain(
      "Análise de Aderência: Em análise com Julio Araujo (agendado para 09/12)",
    );
  });

  it("aborta silenciosamente após a 2ª tentativa se o conflito persistir", async () => {
    mockProjectRows.push(
      makeDbProjectRow("2026-11-23T10:00:00.000Z", "Ricardo Vieira"),
      makeDbProjectRow("2026-11-23T10:00:05.000Z", "Julio Araujo"),
    );
    mockUpdateOutcomes.push([], []);

    await expect(
      syncProjectObservationsInDb({
        projectId: "proj-ext-1",
        actorName: "Agenda dos Analistas",
      }),
    ).resolves.toBeUndefined();

    expect(mockUpdateCalls).toHaveLength(2);
  });

  it("useConversionQueue.transferTo aciona sincronização de observações no DB com sub-bullet de transferência", async () => {
    mockProjectRows.push(makeDbProjectRow("2026-11-23T11:00:00.000Z", "Ricardo Vieira"));
    mockUpdateOutcomes.push([{ id: "proj-ext-1" }]);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useConversionQueue(), { wrapper });

    await act(async () => {
      const ok = await result.current.transferTo("queue-1", "u-luciane", "Luciane Lima", "proj-ext-1");
      expect(ok).toBe(true);
    });

    // Aguarda microtask do void syncProjectObservationsInDb
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    const notesUpdate = mockUpdateCalls.find((c) => Boolean(c.payload.notes));
    expect(notesUpdate).toBeDefined();
    const savedNotes = notesUpdate!.payload.notes as { blocks: Array<{ content: string }> };
    expect(richTextToPlainText(savedNotes.blocks[0].content)).toContain(
      "Conversão transferida para Luciane Lima.",
    );
  });
});
