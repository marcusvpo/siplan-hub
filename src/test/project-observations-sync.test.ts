import { describe, expect, it } from "vitest";
import {
  createDefaultObservationsState,
  isLexicalContentEmpty,
  isValidLexicalState,
  LEXICAL_FORMAT_BOLD,
  LEXICAL_FORMAT_STRIKETHROUGH,
} from "@/utils/default-project-observations";
import {
  appendStageSubBulletToLexical,
  buildSyncedNotesForProjectUpdate,
  computeObservationsDrift,
} from "@/utils/project-observations-sync";
import { richTextToPlainText } from "@/lib/lexical";
import type { ProjectV2 } from "@/types/ProjectV2";

function makeProject(overrides: Partial<ProjectV2> = {}): ProjectV2 {
  return {
    id: "proj-sync-1",
    clientName: "Cartório Simulação",
    ticketNumber: "755241",
    systemType: "Orion TN",
    implantationType: "new",
    tags: [],
    priority: "normal",
    projectType: "new",
    healthScore: "ok",
    globalStatus: "in-progress",
    overallProgress: 20,
    projectLeader: "Bruno Fernandes",
    legacySystem: "Escriba",
    soldHours: 120,
    createdAt: new Date("2026-11-20T10:00:00Z"),
    lastUpdatedAt: new Date("2026-11-23T10:00:00Z"),
    lastUpdatedBy: "Bruno Fernandes",
    isDeleted: false,
    isArchived: false,
    stages: {
      infra: { status: "in-progress", infraDispatchedAt: new Date("2026-11-20T10:00:00Z") },
      adherence: {
        status: "in-progress",
        hasProductGap: false,
        analysisComplete: false,
        adherenceDispatchedAt: new Date("2026-11-20T10:00:00Z"),
      },
      conversion: { status: "todo" },
      environment: { status: "todo", approvedByInfra: false, testAvailable: false },
      modelosEditor: { status: "todo" },
      implementation: {
        status: "todo",
        phase1: {
          status: "todo",
          isConfirmed: false,
          startDate: new Date("2026-12-01T12:00:00Z"),
          endDate: new Date("2026-12-05T12:00:00Z"),
        },
        phase2: {
          status: "todo",
          isConfirmed: false,
        },
      },
      post: { status: "todo", followupNeeded: false },
    },
    ...overrides,
  };
}

describe("project-observations-sync (simulação ponta a ponta)", () => {
  it("detecta desatualização (drift) quando etapas avançam e zera drift após sincronização", () => {
    const initial = makeProject();
    const initialLex = createDefaultObservationsState(initial);

    const advanced: ProjectV2 = {
      ...initial,
      stages: {
        ...initial.stages,
        infra: {
          ...initial.stages.infra,
          status: "done",
          responsible: "Alex Silva",
          endDate: new Date("2026-11-23T12:00:00Z"),
        },
        implementation: {
          ...initial.stages.implementation,
          phase1: {
            ...initial.stages.implementation.phase1!,
            isConfirmed: true,
            confirmedAt: new Date("2026-11-23T12:00:00Z"),
            responsible: "Rodrigo Brites",
          },
        },
      },
    };

    const driftBefore = computeObservationsDrift(initialLex, advanced);
    expect(driftBefore.hasDrift).toBe(true);
    expect(driftBefore.driftedStages.map((d) => d.stageKey)).toContain("infra");
    expect(driftBefore.driftedStages.map((d) => d.stageKey)).toContain("implementation");

    const syncedNotes = buildSyncedNotesForProjectUpdate({
      previousProject: initial,
      nextProject: {
        ...advanced,
        notes: {
          id: "n1",
          projectId: advanced.id,
          blocks: [{ id: "b1", type: "paragraph", content: initialLex }],
          lastEditedBy: "Maria Santos",
          lastEditedAt: new Date(),
        },
      },
      actorName: "Alex Silva",
    });

    expect(syncedNotes).not.toBeNull();
    const syncedContent = syncedNotes!.blocks[0].content;
    expect(isValidLexicalState(syncedContent)).toBe(true);

    const driftAfter = computeObservationsDrift(syncedContent, advanced);
    expect(driftAfter.hasDrift).toBe(false);
  });

  it("espelha automaticamente Aderência, Conversão (assumir/finalizar) e Reagendamento Fase 1 com data antiga tachada", () => {
    const p0 = makeProject();
    const lex0 = createDefaultObservationsState(p0);
    // Adiciona sub-bullet manual para garantir preservação
    const lexWithManual = appendStageSubBulletToLexical(
      lex0,
      "conversion",
      "21/11 — Cobrado TI do cartório sobre senha do backup",
    );

    const p1: ProjectV2 = {
      ...p0,
      notes: {
        id: "n1",
        projectId: p0.id,
        blocks: [{ id: "b1", type: "paragraph", content: lexWithManual }],
        lastEditedBy: "Maria Santos",
        lastEditedAt: new Date(),
      },
      stages: {
        ...p0.stages,
        adherence: {
          ...p0.stages.adherence,
          status: "done",
          responsible: "Ricardo Vieira",
          analysisComplete: true,
        },
        conversion: {
          ...p0.stages.conversion,
          status: "done",
          responsible: "Ademar Souza",
        },
        implementation: {
          ...p0.stages.implementation,
          phase1: {
            status: "todo",
            isConfirmed: true,
            confirmedAt: new Date("2026-11-23T12:00:00Z"),
            startDate: new Date("2026-12-08T12:00:00Z"),
            endDate: new Date("2026-12-12T12:00:00Z"),
            responsible: "Rodrigo Brites",
          },
        },
      },
    };

    const synced = buildSyncedNotesForProjectUpdate({
      previousProject: p0,
      nextProject: p1,
      actorName: "Maria Santos",
    });

    expect(synced).not.toBeNull();
    const nextLex = synced!.blocks[0].content;
    expect(isValidLexicalState(nextLex)).toBe(true);

    const plain = richTextToPlainText(nextLex);
    // Sub-bullet manual preservado
    expect(plain).toContain("21/11 — Cobrado TI do cartório sobre senha do backup");
    // Eventos automáticos anexados
    expect(plain).toContain('Análise de Aderência atualizada para "Adequado"');
    expect(plain).toContain("Conversão assumida por Ademar Souza");
    expect(plain).toContain("Conversão finalizada por Ademar Souza");
    expect(plain).toContain("Implantação Fase 1 confirmada");
    // Responsável atualizado
    expect(plain).toContain("Rodrigo Brites");

    // Confirma data antiga tachada (format=4) e nova data em negrito (format=1)
    const parsed = JSON.parse(nextLex);
    const agendaList = parsed.root.children[3];
    const statusWindowItem = agendaList.children[0];
    const hasStrikeOld = statusWindowItem.children.some(
      (n: { format?: number; text?: string }) =>
        n.format === LEXICAL_FORMAT_STRIKETHROUGH && n.text === "01/12 a 05/12",
    );
    const hasBoldNew = statusWindowItem.children.some(
      (n: { format?: number; text?: string }) =>
        n.format === LEXICAL_FORMAT_BOLD && n.text === "08/12 a 12/12",
    );
    expect(hasStrikeOld).toBe(true);
    expect(hasBoldNew).toBe(true);
  });

  it("valida e extrai texto de nós MentionNode (@analista e #etapa) no Lexical", () => {
    const withMentions = JSON.stringify({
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
                text: "Alinhar com ",
                detail: 0,
                format: 0,
                mode: "normal",
                style: "",
              },
              {
                type: "mention",
                version: 1,
                mentionKind: "analyst",
                mentionId: "alex-silva",
                label: "Alex Silva",
              },
              {
                type: "text",
                version: 1,
                text: " sobre ",
                detail: 0,
                format: 0,
                mode: "normal",
                style: "",
              },
              {
                type: "mention",
                version: 1,
                mentionKind: "stage",
                mentionId: "adherence",
                label: "Aderência",
                route: "/implantadores/aderencia",
              },
            ],
          },
        ],
      },
    });

    expect(isValidLexicalState(withMentions)).toBe(true);
    expect(isLexicalContentEmpty(withMentions)).toBe(false);
    expect(richTextToPlainText(withMentions)).toBe("Alinhar com @Alex Silva sobre #Aderência");
  });

  it("computeObservationsDrift detecta mudança de data dentro de parênteses e de implantador, preservando sufixo manual", () => {
    const p0 = makeProject({
      stages: {
        ...makeProject().stages,
        adherence: {
          status: "in-progress",
          responsible: "Ricardo Vieira",
          endDate: "2026-12-02" as unknown as Date,
          hasProductGap: false,
          analysisComplete: false,
        },
        implementation: {
          status: "todo",
          phase1: {
            status: "todo",
            isConfirmed: false,
            responsible: "Rodrigo Brites",
            startDate: "2026-12-01" as unknown as Date,
            endDate: "2026-12-05" as unknown as Date,
          },
          phase2: {
            status: "todo",
            isConfirmed: false,
          },
        },
      },
    });

    const lex0 = createDefaultObservationsState(p0);

    // 1. Mudança apenas na data dentro dos parênteses de Aderência + mudança de Implantador
    const p1: ProjectV2 = {
      ...p0,
      stages: {
        ...p0.stages,
        adherence: {
          ...p0.stages.adherence,
          endDate: "2026-12-09" as unknown as Date,
        },
        implementation: {
          ...p0.stages.implementation,
          phase1: {
            ...p0.stages.implementation.phase1!,
            responsible: "Julio Araujo",
          },
        },
      },
    };

    const driftChanged = computeObservationsDrift(lex0, p1);
    expect(driftChanged.hasDrift).toBe(true);
    expect(driftChanged.driftedStages.map((d) => d.stageKey)).toContain("adherence");
    expect(driftChanged.driftedStages.map((d) => d.stageKey)).toContain("implementer");

    // 2. Texto extra digitado manualmente após o bloco esperado não deve gerar drift
    const parsedWithSuffix = JSON.parse(lex0);
    const adherenceItem = parsedWithSuffix.root.children[1].children[1];
    adherenceItem.children.push({
      detail: 0,
      format: 0,
      mode: "normal",
      style: "",
      text: " - aguardando retorno do tabelião",
      type: "text",
      version: 1,
    });

    const driftWithManualSuffix = computeObservationsDrift(JSON.stringify(parsedWithSuffix), p0);
    expect(driftWithManualSuffix.hasDrift).toBe(false);
  });

  it("preserva data tachada da Fase 1 e nota manual em etapa todo ao editar outra etapa, sem falso drift", () => {
    const p0 = makeProject({
      stages: {
        ...makeProject().stages,
        conversion: { status: "todo" },
        implementation: {
          status: "todo",
          phase1: {
            status: "todo",
            isConfirmed: false,
            startDate: new Date("2026-12-01T12:00:00Z"),
            endDate: new Date("2026-12-05T12:00:00Z"),
            responsible: "Rodrigo Brites",
          },
          phase2: { status: "todo", isConfirmed: false },
        },
      },
    });
    const baseLex = createDefaultObservationsState(p0);
    const pRescheduled: ProjectV2 = {
      ...p0,
      notes: {
        id: "n-resched",
        projectId: p0.id,
        blocks: [{ id: "b1", type: "paragraph", content: baseLex }],
        lastEditedBy: "Maria Santos",
        lastEditedAt: new Date(),
      },
      stages: {
        ...p0.stages,
        implementation: {
          ...p0.stages.implementation,
          phase1: {
            ...p0.stages.implementation.phase1!,
            isConfirmed: true,
            confirmedAt: new Date("2026-11-23T12:00:00Z"),
            startDate: new Date("2026-12-08T12:00:00Z"),
            endDate: new Date("2026-12-12T12:00:00Z"),
          },
        },
      },
    };

    const rescheduledNotes = buildSyncedNotesForProjectUpdate({
      previousProject: p0,
      nextProject: pRescheduled,
      actorName: "Maria Santos",
    });
    expect(rescheduledNotes).not.toBeNull();

    // Insere nota manual na etapa Conversão (todo)
    const parsedAfterResched = JSON.parse(rescheduledNotes!.blocks[0].content);
    parsedAfterResched.root.children[1].children[2].children = [
      { detail: 0, format: 1, mode: "normal", style: "", text: "Conversão:", type: "text", version: 1 },
      { detail: 0, format: 0, mode: "normal", style: "", text: " Aguardando envio do banco pelo cartório", type: "text", version: 1 },
    ];
    const lexWithStrikeAndTodoNote = JSON.stringify(parsedAfterResched);

    // Não deve acusar falso drift sobre a data tachada da Fase 1 nem sobre nota manual em etapa todo
    const driftCheck = computeObservationsDrift(lexWithStrikeAndTodoNote, pRescheduled);
    expect(driftCheck.hasDrift).toBe(false);

    // Agora edita apenas Aderência
    const pEditAdherence: ProjectV2 = {
      ...pRescheduled,
      notes: {
        ...rescheduledNotes!,
        blocks: [{ id: "b1", type: "paragraph", content: lexWithStrikeAndTodoNote }],
      },
      stages: {
        ...pRescheduled.stages,
        adherence: {
          ...pRescheduled.stages.adherence,
          status: "done",
          responsible: "Ricardo Vieira",
          endDate: new Date("2026-12-03T12:00:00Z"),
          analysisComplete: true,
        },
      },
    };

    const syncedAfterAdherence = buildSyncedNotesForProjectUpdate({
      previousProject: pRescheduled,
      nextProject: pEditAdherence,
      actorName: "Ricardo Vieira",
    });
    expect(syncedAfterAdherence).not.toBeNull();
    const finalLex = syncedAfterAdherence!.blocks[0].content;
    const finalPlain = richTextToPlainText(finalLex);

    expect(finalPlain).toContain("Análise de Aderência: Adequado por Ricardo Vieira em 03/12");
    expect(finalPlain).toContain("Conversão: Aguardando envio do banco pelo cartório");

    const parsedFinal = JSON.parse(finalLex);
    const statusWindowItem = parsedFinal.root.children[3].children[0];
    const stillHasStrike = statusWindowItem.children.some(
      (n: { format?: number; text?: string }) =>
        n.format === LEXICAL_FORMAT_STRIKETHROUGH && n.text === "01/12 a 05/12",
    );
    expect(stillHasStrike).toBe(true);
  });

  it("sincroniza corretamente reversão de etapa de done para todo via buildSyncedNotesForProjectUpdate", () => {
    const pDone = makeProject({
      stages: {
        ...makeProject().stages,
        infra: {
          status: "done",
          responsible: "Alex Silva",
          endDate: new Date("2026-11-24T12:00:00Z"),
        },
      },
    });
    const doneLex = createDefaultObservationsState(pDone);

    const pReverted: ProjectV2 = {
      ...pDone,
      notes: {
        id: "n-rev",
        projectId: pDone.id,
        blocks: [{ id: "b1", type: "paragraph", content: doneLex }],
        lastEditedBy: "Alex Silva",
        lastEditedAt: new Date(),
      },
      stages: {
        ...pDone.stages,
        infra: {
          status: "todo",
        },
      },
    };

    const synced = buildSyncedNotesForProjectUpdate({
      previousProject: pDone,
      nextProject: pReverted,
      actorName: "Alex Silva",
    });

    expect(synced).not.toBeNull();
    const plain = richTextToPlainText(synced!.blocks[0].content);
    expect(plain).toContain("Análise de Infra: Não iniciada");
    const parsed = JSON.parse(synced!.blocks[0].content);
    expect(parsed.root.children[1].children[0].checked).toBe(false);
  });

  it("Sonda A: reagendamento da Fase 1 com Fase 2 preenchida preserva '• Fase 2:' e janela anterior tachada com zero drift", () => {
    const p0 = makeProject({
      stages: {
        ...makeProject().stages,
        implementation: {
          status: "todo",
          phase1: {
            status: "todo",
            isConfirmed: false,
            startDate: new Date("2026-12-01T12:00:00Z"),
            endDate: new Date("2026-12-05T12:00:00Z"),
            responsible: "Rodrigo Brites",
          },
          phase2: {
            status: "in-progress",
            isConfirmed: true,
            startDate: new Date("2026-12-15T12:00:00Z"),
            endDate: new Date("2026-12-17T12:00:00Z"),
          },
        },
      },
    });
    const lex0 = createDefaultObservationsState(p0);

    const p1: ProjectV2 = {
      ...p0,
      notes: {
        id: "n-sonda-a",
        projectId: p0.id,
        blocks: [{ id: "b1", type: "paragraph", content: lex0 }],
        lastEditedBy: "Maria Santos",
        lastEditedAt: new Date(),
      },
      stages: {
        ...p0.stages,
        implementation: {
          ...p0.stages.implementation,
          phase1: {
            ...p0.stages.implementation.phase1!,
            startDate: new Date("2026-12-08T12:00:00Z"),
            endDate: new Date("2026-12-12T12:00:00Z"),
          },
        },
      },
    };

    const synced = buildSyncedNotesForProjectUpdate({
      previousProject: p0,
      nextProject: p1,
      actorName: "Maria Santos",
    });

    expect(synced).not.toBeNull();
    const content = synced!.blocks[0].content;
    const plain = richTextToPlainText(content);
    expect(plain).toContain("• Fase 2: Em andamento (15/12 a 17/12)");

    const parsed = JSON.parse(content);
    const implItem = parsed.root.children[3].children[0];
    expect(
      implItem.children.some(
        (n: { format?: number; text?: string }) =>
          n.format === LEXICAL_FORMAT_STRIKETHROUGH && n.text === "01/12 a 05/12",
      ),
    ).toBe(true);
    expect(
      implItem.children.some(
        (n: { format?: number; text?: string }) =>
          n.format === LEXICAL_FORMAT_BOLD && n.text === "08/12 a 12/12",
      ),
    ).toBe(true);

    const drift = computeObservationsDrift(content, p1);
    expect(drift.hasDrift).toBe(false);
    expect(drift.driftedStages.map((d) => d.stageKey)).not.toContain("implementation");
  });

  it("Sonda B: reagendamento da Fase 1 seguido de confirmação e mudança de status mantém janela anterior tachada com zero drift", () => {
    const p0 = makeProject({
      stages: {
        ...makeProject().stages,
        implementation: {
          status: "todo",
          phase1: {
            status: "todo",
            isConfirmed: false,
            startDate: new Date("2026-12-01T12:00:00Z"),
            endDate: new Date("2026-12-05T12:00:00Z"),
            responsible: "Rodrigo Brites",
          },
          phase2: { status: "todo", isConfirmed: false },
        },
      },
    });
    const lex0 = createDefaultObservationsState(p0);

    // 1. Reagenda Fase 1
    const p1: ProjectV2 = {
      ...p0,
      notes: {
        id: "n-sonda-b",
        projectId: p0.id,
        blocks: [{ id: "b1", type: "paragraph", content: lex0 }],
        lastEditedBy: "Maria Santos",
        lastEditedAt: new Date(),
      },
      stages: {
        ...p0.stages,
        implementation: {
          ...p0.stages.implementation,
          phase1: {
            ...p0.stages.implementation.phase1!,
            startDate: new Date("2026-12-08T12:00:00Z"),
            endDate: new Date("2026-12-12T12:00:00Z"),
          },
        },
      },
    };
    const notes1 = buildSyncedNotesForProjectUpdate({
      previousProject: p0,
      nextProject: p1,
      actorName: "Maria Santos",
    })!;

    // 2. Confirma Fase 1
    const p2: ProjectV2 = {
      ...p1,
      notes: notes1,
      stages: {
        ...p1.stages,
        implementation: {
          ...p1.stages.implementation,
          phase1: {
            ...p1.stages.implementation.phase1!,
            isConfirmed: true,
            confirmedAt: new Date("2026-11-24T12:00:00Z"),
          },
        },
      },
    };
    const notes2 = buildSyncedNotesForProjectUpdate({
      previousProject: p1,
      nextProject: p2,
      actorName: "Maria Santos",
    })!;
    expect(computeObservationsDrift(notes2.blocks[0].content, p2).hasDrift).toBe(false);

    // 3. Muda status para in-progress e depois done
    const p3: ProjectV2 = {
      ...p2,
      notes: notes2,
      stages: {
        ...p2.stages,
        implementation: {
          ...p2.stages.implementation,
          status: "in-progress",
          phase1: { ...p2.stages.implementation.phase1!, status: "in-progress" },
        },
      },
    };
    const notes3 = buildSyncedNotesForProjectUpdate({
      previousProject: p2,
      nextProject: p3,
      actorName: "Maria Santos",
    })!;
    expect(computeObservationsDrift(notes3.blocks[0].content, p3).hasDrift).toBe(false);

    const p4: ProjectV2 = {
      ...p3,
      notes: notes3,
      stages: {
        ...p3.stages,
        implementation: {
          ...p3.stages.implementation,
          status: "done",
          phase1: { ...p3.stages.implementation.phase1!, status: "done" },
        },
      },
    };
    const notes4 = buildSyncedNotesForProjectUpdate({
      previousProject: p3,
      nextProject: p4,
      actorName: "Maria Santos",
    })!;

    const finalContent = notes4.blocks[0].content;
    const parsedFinal = JSON.parse(finalContent);
    const implItem = parsedFinal.root.children[3].children[0];
    expect(
      implItem.children.some(
        (n: { format?: number; text?: string }) =>
          n.format === LEXICAL_FORMAT_STRIKETHROUGH && n.text === "01/12 a 05/12",
      ),
    ).toBe(true);
    expect(richTextToPlainText(finalContent)).toContain("Concluída - 01/12 a 05/12 08/12 a 12/12");
    expect(computeObservationsDrift(finalContent, p4).hasDrift).toBe(false);
  });

  it("Sonda C: preserva sufixo manual inline '- aguardando VPN do cliente' quando Infra muda de in-progress para done com zero drift", () => {
    const p0 = makeProject({
      stages: {
        ...makeProject().stages,
        infra: {
          status: "in-progress",
          responsible: "Alex Silva",
          startDate: new Date("2026-11-20T12:00:00Z"),
        },
      },
    });
    const parsed0 = JSON.parse(createDefaultObservationsState(p0));
    parsed0.root.children[1].children[0].children.push({
      detail: 0,
      format: 0,
      mode: "normal",
      style: "",
      text: "- aguardando VPN do cliente",
      type: "text",
      version: 1,
    });

    const p1: ProjectV2 = {
      ...p0,
      notes: {
        id: "n-sonda-c",
        projectId: p0.id,
        blocks: [{ id: "b1", type: "paragraph", content: JSON.stringify(parsed0) }],
        lastEditedBy: "Maria Santos",
        lastEditedAt: new Date(),
      },
      stages: {
        ...p0.stages,
        infra: {
          status: "done",
          responsible: "Alex Silva",
          startDate: new Date("2026-11-20T12:00:00Z"),
          endDate: new Date("2026-11-24T12:00:00Z"),
        },
      },
    };

    const synced = buildSyncedNotesForProjectUpdate({
      previousProject: p0,
      nextProject: p1,
      actorName: "Alex Silva",
    });

    expect(synced).not.toBeNull();
    const content = synced!.blocks[0].content;
    const plain = richTextToPlainText(content);
    expect(plain).toContain("Análise de Infra: Concluída por Alex Silva em 24/11 - aguardando VPN do cliente");
    expect(computeObservationsDrift(content, p1).hasDrift).toBe(false);
  });

  it("Sonda D3 (com previousProject): Infra blocked/waiting_adjustment -> in-progress/done não vaza motivo de bloqueio, e preserva sufixo real fora dos parênteses", () => {
    const pBlocked = makeProject({
      stages: {
        ...makeProject().stages,
        infra: {
          status: "blocked",
          responsible: "Ana",
          startDate: new Date("2026-11-20T12:00:00Z"),
          blockingReason: "client-access",
        },
      },
    });
    const blockedLex = createDefaultObservationsState(pBlocked);

    // 1. blocked -> in-progress
    const pInProg: ProjectV2 = {
      ...pBlocked,
      notes: {
        id: "n-d3-1",
        projectId: pBlocked.id,
        blocks: [{ id: "b1", type: "paragraph", content: blockedLex }],
        lastEditedBy: "Maria Santos",
        lastEditedAt: new Date(),
      },
      stages: {
        ...pBlocked.stages,
        infra: {
          status: "in-progress",
          responsible: "Ana",
          startDate: new Date("2026-11-20T12:00:00Z"),
        },
      },
    };
    const syncedInProg = buildSyncedNotesForProjectUpdate({
      previousProject: pBlocked,
      nextProject: pInProg,
      actorName: "Ana",
    })!;
    const plainInProg = richTextToPlainText(syncedInProg.blocks[0].content);
    expect(plainInProg).toContain("Análise de Infra: Em andamento com Ana (enviado em 20/11)");
    expect(plainInProg).not.toContain("Aguardando acesso remoto do cliente");
    expect(computeObservationsDrift(syncedInProg.blocks[0].content, pInProg).hasDrift).toBe(false);

    // 2. blocked -> done
    const pDone: ProjectV2 = {
      ...pBlocked,
      notes: {
        id: "n-d3-2",
        projectId: pBlocked.id,
        blocks: [{ id: "b1", type: "paragraph", content: blockedLex }],
        lastEditedBy: "Maria Santos",
        lastEditedAt: new Date(),
      },
      stages: {
        ...pBlocked.stages,
        infra: {
          status: "done",
          responsible: "Ana",
          endDate: new Date("2026-11-25T12:00:00Z"),
        },
      },
    };
    const syncedDone = buildSyncedNotesForProjectUpdate({
      previousProject: pBlocked,
      nextProject: pDone,
      actorName: "Ana",
    })!;
    const plainDone = richTextToPlainText(syncedDone.blocks[0].content);
    expect(plainDone).toContain("Análise de Infra: Concluída por Ana em 25/11");
    expect(plainDone).not.toContain("Aguardando acesso remoto do cliente");
    expect(computeObservationsDrift(syncedDone.blocks[0].content, pDone).hasDrift).toBe(false);

    // 3. waiting_adjustment -> done
    const pWaiting = makeProject({
      stages: {
        ...makeProject().stages,
        infra: {
          status: "waiting_adjustment",
          responsible: "Ana",
          startDate: new Date("2026-11-20T12:00:00Z"),
          blockingReason: "os-upgrade",
        },
      },
    });
    const waitingLex = createDefaultObservationsState(pWaiting);
    const syncedFromWaiting = buildSyncedNotesForProjectUpdate({
      previousProject: pWaiting,
      nextProject: {
        ...pDone,
        notes: {
          id: "n-d3-3",
          projectId: pWaiting.id,
          blocks: [{ id: "b1", type: "paragraph", content: waitingLex }],
          lastEditedBy: "Ana",
          lastEditedAt: new Date(),
        },
      },
      actorName: "Ana",
    })!;
    expect(richTextToPlainText(syncedFromWaiting.blocks[0].content)).not.toContain(
      "Atualização de sistema operacional",
    );
    expect(computeObservationsDrift(syncedFromWaiting.blocks[0].content, pDone).hasDrift).toBe(false);

    // 4. blocked COM sufixo manual real fora dos parênteses -> done preserva sufixo e zero drift
    const parsedBlockedWithSuffix = JSON.parse(blockedLex);
    parsedBlockedWithSuffix.root.children[1].children[0].children.push({
      detail: 0,
      format: 0,
      mode: "normal",
      style: "",
      text: " - cliente volta dia 15",
      type: "text",
      version: 1,
    });
    const syncedSuffix = buildSyncedNotesForProjectUpdate({
      previousProject: pBlocked,
      nextProject: {
        ...pDone,
        notes: {
          id: "n-d3-4",
          projectId: pBlocked.id,
          blocks: [{ id: "b1", type: "paragraph", content: JSON.stringify(parsedBlockedWithSuffix) }],
          lastEditedBy: "Maria Santos",
          lastEditedAt: new Date(),
        },
      },
      actorName: "Ana",
    })!;
    const plainSuffix = richTextToPlainText(syncedSuffix.blocks[0].content);
    expect(plainSuffix).toContain("Análise de Infra: Concluída por Ana em 25/11 - cliente volta dia 15");
    expect(plainSuffix).not.toContain("Aguardando acesso remoto do cliente");
    expect(computeObservationsDrift(syncedSuffix.blocks[0].content, pDone).hasDrift).toBe(false);
  });
});
