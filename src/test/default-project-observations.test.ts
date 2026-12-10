import { describe, expect, it } from "vitest";
import {
  createDefaultObservationsState,
  formatShortDate,
  isLexicalContentEmpty,
  isValidLexicalState,
  prependDefaultObservationsToLexical,
  syncProjectStagesIntoObservations,
  STAGE_TRAFFIC_LIGHT_COLORS,
} from "@/utils/default-project-observations";
import { richTextToPlainText } from "@/lib/lexical";
import type { ProjectV2 } from "@/types/ProjectV2";

function makeBaseProject(overrides: Partial<ProjectV2> = {}): Partial<ProjectV2> {
  return {
    id: "proj-1",
    clientName: "Cartório Teste",
    systemType: "Orion PRO",
    legacySystem: "Cartório Moderno",
    soldHours: 40,
    createdAt: new Date("2026-11-23T10:00:00Z"),
    stages: {
      infra: {
        status: "in-progress",
        infraDispatchedAt: new Date("2026-11-23T10:00:00Z"),
      },
      adherence: {
        status: "in-progress",
        hasProductGap: false,
        analysisComplete: false,
        adherenceDispatchedAt: new Date("2026-11-23T10:00:00Z"),
      },
      conversion: {
        status: "todo",
      },
      environment: {
        status: "todo",
        approvedByInfra: false,
        testAvailable: false,
      },
      implementation: {
        status: "todo",
        phase1: {
          status: "todo",
          isConfirmed: false,
        },
      },
      post: {
        status: "todo",
      },
    } as ProjectV2["stages"],
    ...overrides,
  };
}

describe("default-project-observations", () => {
  it("gera SerializedEditorState Lexical válido com estrutura padrão e espaço normal fora do bold", () => {
    const json = createDefaultObservationsState();
    expect(isValidLexicalState(json)).toBe(true);
    expect(isLexicalContentEmpty(json)).toBe(false);

    const parsed = JSON.parse(json);
    const rootChildren = parsed.root.children;
    expect(rootChildren[0].type).toBe("heading");
    expect(rootChildren[0].tag).toBe("h3");
    expect(rootChildren[1].type).toBe("list");
    expect(rootChildren[1].listType).toBe("check");
    expect(rootChildren[2].type).toBe("heading");
    expect(rootChildren[3].type).toBe("list");
    expect(rootChildren[3].listType).toBe("bullet");

    // Primeiro item do checklist tem texto bold + nó de espaço normal fora do bold
    const infraItem = rootChildren[1].children[0];
    expect(infraItem.children[0].format).toBe(1);
    expect(infraItem.children[1].format).toBe(0);
    expect(infraItem.children[1].text).toBe(" ");

    // Sub-item aninhado de Homologação presente
    const plain = richTextToPlainText(json);
    expect(plain).toContain("Pré-Implantação");
    expect(plain).toContain("Análise de Infra:");
    expect(plain).toContain("Homologação:");
    expect(plain).toContain("Implantação & Agenda");
    expect(plain).toContain("Implantação:");
    expect(plain).toContain("Implantador:");
    expect(plain).toContain("Observações:");
    expect(plain).not.toContain("—");
  });

  it("inclui Modelos Editor (Orion TN) EXCLUSIVAMENTE para projetos Orion TN", () => {
    const proJson = createDefaultObservationsState(makeBaseProject({ systemType: "Orion PRO" }));
    const regJson = createDefaultObservationsState(makeBaseProject({ systemType: "Orion REG" }));
    const tnJson = createDefaultObservationsState(makeBaseProject({ systemType: "Orion TN" }));

    expect(richTextToPlainText(proJson)).not.toContain("Modelos Editor");
    expect(richTextToPlainText(regJson)).not.toContain("Modelos Editor");
    expect(richTextToPlainText(tnJson)).toContain("Modelos Editor (Orion TN):");
  });

  it("preenche dinamicamente disparos automáticos e Matriz RACI quando etapas estão em andamento sem responsável", () => {
    const tnProject = makeBaseProject({ systemType: "Orion TN" });
    const plainTn = richTextToPlainText(createDefaultObservationsState(tnProject));
    expect(plainTn).toContain("Passado ao Alex Silva e Bruno Fernandes em 23/11");
    expect(plainTn).toContain("Aguardando agenda dos implantadores - Rodrigo Brites / Ricardo Vieira");
    expect(plainTn).not.toContain("—");

    const regProject = makeBaseProject({ systemType: "Orion REG" });
    const plainReg = richTextToPlainText(createDefaultObservationsState(regProject));
    expect(plainReg).toContain("Julio Araujo");
  });

  it("detecta corretamente conteúdos vazios vs preenchidos em isLexicalContentEmpty", () => {
    expect(isLexicalContentEmpty(null)).toBe(true);
    expect(isLexicalContentEmpty(undefined)).toBe(true);
    expect(isLexicalContentEmpty("")).toBe(true);
    expect(isLexicalContentEmpty("   ")).toBe(true);
    expect(
      isLexicalContentEmpty(
        JSON.stringify({
          root: {
            children: [{ type: "paragraph", children: [], version: 1 }],
            type: "root",
            version: 1,
          },
        }),
      ),
    ).toBe(true);

    expect(isLexicalContentEmpty("Cliente pediu contato após 14h")).toBe(false);
    expect(isLexicalContentEmpty(createDefaultObservationsState())).toBe(false);
  });

  it("sincroniza linhas das etapas de forma não-destrutiva preservando sub-bullets manuais", () => {
    const initial = makeBaseProject({ systemType: "Orion PRO" });
    const baseJson = JSON.parse(createDefaultObservationsState(initial));

    // Insere um sub-bullet manual logo após Análise de Infra
    baseJson.root.children[1].children.splice(1, 0, {
      type: "listitem",
      value: 2,
      direction: null,
      format: "",
      indent: 0,
      version: 1,
      children: [
        {
          type: "list",
          listType: "bullet",
          tag: "ul",
          start: 1,
          direction: "ltr",
          format: "",
          indent: 0,
          version: 1,
          children: [
            {
              type: "listitem",
              value: 1,
              direction: "ltr",
              format: "",
              indent: 0,
              version: 1,
              children: [
                {
                  type: "text",
                  text: "21/11 — Cobrado TI do cartório sobre firewall",
                  format: 2,
                  style: "color: #6B7280;",
                  detail: 0,
                  mode: "normal",
                  version: 1,
                },
              ],
            },
          ],
        },
      ],
    });

    const updatedProject = makeBaseProject({
      systemType: "Orion PRO",
      stages: {
        ...initial.stages!,
        infra: {
          status: "done",
          responsible: "Alex Silva",
          endDate: new Date("2026-11-24T12:00:00Z"),
        },
      },
    });

    const { content, updatedCount } = syncProjectStagesIntoObservations(
      JSON.stringify(baseJson),
      updatedProject,
    );

    expect(updatedCount).toBeGreaterThan(0);
    expect(isValidLexicalState(content)).toBe(true);

    const plain = richTextToPlainText(content);
    expect(plain).toContain("Concluída por Alex Silva em 24/11");
    expect(plain).toContain("21/11 — Cobrado TI do cartório sobre firewall");

    const parsedUpdated = JSON.parse(content);
    expect(parsedUpdated.root.children[1].children[0].checked).toBe(true);
  });

  it("insere modelo padrão no topo preservando texto existente abaixo", () => {
    const merged = prependDefaultObservationsToLexical("Texto antigo do analista");
    expect(isValidLexicalState(merged)).toBe(true);
    const plain = richTextToPlainText(merged);
    expect(plain).toContain("Pré-Implantação");
    expect(plain).toContain("Histórico / Anotações Anteriores");
    expect(plain).toContain("Texto antigo do analista");
  });

  it("expõe as 4 cores exatas do semáforo de etapas do HUB", () => {
    expect(STAGE_TRAFFIC_LIGHT_COLORS.map((c) => c.hex)).toEqual([
      "#10B981",
      "#3B82F6",
      "#F59E0B",
      "#F97316",
    ]);
  });

  it("formata strings YYYY-MM-DD sem deslocamento de timezone (-1 dia)", () => {
    expect(formatShortDate("2026-12-01")).toBe("01/12");
    expect(formatShortDate("2026-01-01")).toBe("01/01");
    expect(formatShortDate("2026-03-15")).toBe("15/03");
    expect(formatShortDate(null)).toBeNull();
  });

  it("gera Aderência usando Agendado Para (endDate) sem '(disparado em)' em todos os status", () => {
    const inProgWithResp = richTextToPlainText(
      createDefaultObservationsState(
        makeBaseProject({
          stages: {
            ...makeBaseProject().stages!,
            adherence: {
              status: "in-progress",
              responsible: "Ricardo Vieira",
              endDate: "2026-12-05" as unknown as Date,
              adherenceDispatchedAt: new Date("2026-11-20T12:00:00Z"),
              hasProductGap: true,
              devTicket: "DEV-42",
              analysisComplete: false,
            },
          },
        }),
      ),
    );
    expect(inProgWithResp).toContain(
      "Análise de Aderência: Em análise com Ricardo Vieira (agendado para 05/12) • Gap de produto (DEV-42)",
    );
    expect(inProgWithResp).not.toContain("disparado em");

    const inProgNoRespWithDate = richTextToPlainText(
      createDefaultObservationsState(
        makeBaseProject({
          stages: {
            ...makeBaseProject().stages!,
            adherence: {
              status: "in-progress",
              endDate: "2026-12-06" as unknown as Date,
              hasProductGap: false,
              analysisComplete: false,
            },
          },
        }),
      ),
    );
    expect(inProgNoRespWithDate).toContain("Análise de Aderência: Em análise (agendado para 06/12)");

    const blockedWithDate = richTextToPlainText(
      createDefaultObservationsState(
        makeBaseProject({
          stages: {
            ...makeBaseProject().stages!,
            adherence: {
              status: "waiting_adjustment",
              responsible: "Rodrigo Brites",
              endDate: "2026-12-08" as unknown as Date,
              hasProductGap: false,
              analysisComplete: false,
            },
          },
        }),
      ),
    );
    expect(blockedWithDate).toContain(
      "Análise de Aderência: Em adequação com Rodrigo Brites (agendado para 08/12)",
    );

    const doneWithDate = richTextToPlainText(
      createDefaultObservationsState(
        makeBaseProject({
          stages: {
            ...makeBaseProject().stages!,
            adherence: {
              status: "done",
              responsible: "Julio Araujo",
              endDate: "2026-12-10" as unknown as Date,
              hasProductGap: false,
              analysisComplete: true,
            },
          },
        }),
      ),
    );
    expect(doneWithDate).toContain("Análise de Aderência: Adequado por Julio Araujo em 10/12");
  });

  it("usa 'enviado em' e prioriza startDate/endDate em Infra, Conversão e Ambiente", () => {
    const project = makeBaseProject({
      stages: {
        ...makeBaseProject().stages!,
        infra: {
          status: "blocked",
          responsible: "Alex Silva",
          startDate: "2026-11-25" as unknown as Date,
          blockingReason: "client-access",
        },
        conversion: {
          status: "in-progress",
          responsible: "Ademar Souza",
          startDate: "2026-11-26" as unknown as Date,
          homologationStatus: "Aguardando Adequação",
          homologationResponsible: "Julio Araujo",
          homologationDate: "2026-12-02" as unknown as Date,
        },
        environment: {
          status: "in-progress",
          responsible: "Bruno Fernandes",
          startDate: "2026-11-27" as unknown as Date,
          approvedByInfra: false,
          testAvailable: false,
        },
      },
    });
    const plain = richTextToPlainText(createDefaultObservationsState(project));
    expect(plain).toContain(
      "Análise de Infra: Bloqueado (com Alex Silva - enviado em 25/11 - Aguardando acesso remoto do cliente)",
    );
    expect(plain).toContain(
      "Conversão: Em andamento com Ademar Souza (enviado em 26/11 • Legado: Cartório Moderno)",
    );
    expect(plain).toContain(
      "Homologação: Aguardando Adequação com Julio Araujo (agendado para 02/12)",
    );
    expect(plain).toContain(
      "Config. Ambiente: Em andamento com Bruno Fernandes (enviado em 27/11)",
    );
    expect(plain).not.toContain("disparado em");
  });

  it("evita falso positivo de Homologação em Orion REG quando campos estão vazios e formata Agendada corretamente", () => {
    const emptyReg = makeBaseProject({
      systemType: "Orion REG",
      stages: {
        ...makeBaseProject().stages!,
        conversion: { status: "todo" },
      },
    });
    const plainEmptyReg = richTextToPlainText(createDefaultObservationsState(emptyReg));
    expect(plainEmptyReg).toContain("Homologação: Não iniciada");
    expect(plainEmptyReg).not.toContain("Homologação: Agendada");

    const scheduledReg = makeBaseProject({
      systemType: "Orion REG",
      stages: {
        ...makeBaseProject().stages!,
        conversion: {
          status: "in-progress",
          homologationDate: "2026-12-09" as unknown as Date,
        },
      },
    });
    const plainScheduledReg = richTextToPlainText(createDefaultObservationsState(scheduledReg));
    expect(plainScheduledReg).toContain("Homologação: Agendada com Julio Araujo para 09/12");
  });

  it("reflete início/término em Modelos Editor e sincroniza projetos Modelos TN", () => {
    const modelosInitial = makeBaseProject({
      systemType: "Modelos TN",
      stages: {
        ...makeBaseProject().stages!,
        modelosEditor: {
          status: "in-progress",
          responsible: "Erik Marques",
          startDate: "2026-11-20" as unknown as Date,
          endDate: "2026-11-28" as unknown as Date,
          sentFiles: [
            { id: "1", name: "a.docx", path: "p/a", size: 10, uploadedAt: "2026-11-20", isDone: true },
            { id: "2", name: "b.docx", path: "p/b", size: 10, uploadedAt: "2026-11-20", isDone: false },
          ],
        },
      },
    });

    const initialLex = createDefaultObservationsState(modelosInitial);
    const plainInitial = richTextToPlainText(initialLex);
    expect(plainInitial).toContain(
      "Modelos Editor (Orion TN): Em andamento (com Erik Marques • início em 20/11 • término em 28/11 • 1/2 minutas)",
    );

    const modelosDone = makeBaseProject({
      systemType: "Modelos TN",
      stages: {
        ...modelosInitial.stages!,
        modelosEditor: {
          ...modelosInitial.stages!.modelosEditor!,
          status: "done",
          endDate: "2026-11-29" as unknown as Date,
          sentFiles: [
            { id: "1", name: "a.docx", path: "p/a", size: 10, uploadedAt: "2026-11-20", isDone: true },
            { id: "2", name: "b.docx", path: "p/b", size: 10, uploadedAt: "2026-11-20", isDone: true },
          ],
        },
      },
    });

    const { content, updatedCount } = syncProjectStagesIntoObservations(initialLex, modelosDone);
    expect(updatedCount).toBeGreaterThan(0);
    expect(richTextToPlainText(content)).toContain(
      "Modelos Editor (Orion TN): Concluída (com Erik Marques • em 29/11 • 2/2 minutas)",
    );
  });

  it("suporta data única na Fase 1 e resume Fase 2 quando preenchida", () => {
    const project = makeBaseProject({
      stages: {
        ...makeBaseProject().stages!,
        implementation: {
          status: "todo",
          phase1: {
            status: "todo",
            isConfirmed: false,
            startDate: "2026-12-07" as unknown as Date,
          },
          phase2: {
            status: "in-progress",
            isConfirmed: true,
            startDate: "2026-12-14" as unknown as Date,
            endDate: "2026-12-16" as unknown as Date,
          },
        },
      },
    });

    const plain = richTextToPlainText(createDefaultObservationsState(project));
    expect(plain).toContain("Implantação: Prevista - 07/12 • Fase 2: Em andamento (14/12 a 16/12)");
  });

  it("respeita onlyStageKeys em syncProjectStagesIntoObservations sem tocar outras âncoras", () => {
    const initial = makeBaseProject({
      stages: {
        ...makeBaseProject().stages!,
        adherence: {
          status: "in-progress",
          responsible: "Ricardo Vieira",
          endDate: "2026-12-02" as unknown as Date,
          hasProductGap: false,
          analysisComplete: false,
        },
        conversion: { status: "todo" },
      },
    });
    const parsed = JSON.parse(createDefaultObservationsState(initial));
    // Adiciona anotação manual em Conversão (etapa todo)
    parsed.root.children[1].children[2].children = [
      { detail: 0, format: 1, mode: "normal", style: "", text: "Conversão:", type: "text", version: 1 },
      { detail: 0, format: 0, mode: "normal", style: "", text: " Aguardando backup do cliente", type: "text", version: 1 },
    ];

    const updated = makeBaseProject({
      stages: {
        ...initial.stages!,
        adherence: {
          ...initial.stages!.adherence,
          status: "done",
          endDate: "2026-12-06" as unknown as Date,
        },
      },
    });

    const { content, updatedCount } = syncProjectStagesIntoObservations(
      JSON.stringify(parsed),
      updated,
      { onlyStageKeys: ["adherence"] },
    );

    expect(updatedCount).toBe(1);
    const plain = richTextToPlainText(content);
    expect(plain).toContain("Análise de Aderência: Adequado por Ricardo Vieira em 06/12");
    expect(plain).toContain("Conversão: Aguardando backup do cliente");
  });

  it("Sondas D / D2 (sem previousProject): não vaza motivo de bloqueio ou ')' ao sair de Infra blocked/waiting_adjustment nem texto de parênteses em Aderência", () => {
    const blockedInfra = makeBaseProject({
      systemType: "Orion TN",
      stages: {
        ...makeBaseProject().stages!,
        infra: {
          status: "blocked",
          responsible: "Ana",
          startDate: "2026-11-20" as unknown as Date,
          blockingReason: "client-access",
        },
        adherence: {
          status: "in-progress",
          hasProductGap: false,
          analysisComplete: false,
          adherenceDispatchedAt: "2026-11-23" as unknown as Date,
        },
      },
    });
    const blockedLex = createDefaultObservationsState(blockedInfra);
    expect(richTextToPlainText(blockedLex)).toContain(
      "Análise de Infra: Bloqueado (com Ana - enviado em 20/11 - Aguardando acesso remoto do cliente)",
    );

    // 1. Transição Infra blocked -> in-progress e -> done SEM previousProject
    const infraInProgress = makeBaseProject({
      ...blockedInfra,
      stages: {
        ...blockedInfra.stages!,
        infra: {
          status: "in-progress",
          responsible: "Ana",
          startDate: "2026-11-20" as unknown as Date,
        },
      },
    });
    const syncedInProg = syncProjectStagesIntoObservations(blockedLex, infraInProgress).content;
    const plainInProg = richTextToPlainText(syncedInProg);
    expect(plainInProg).toContain("Análise de Infra: Em andamento com Ana (enviado em 20/11)");
    expect(plainInProg).not.toContain("Aguardando acesso remoto do cliente");
    expect(plainInProg).not.toContain("))");

    const infraDone = makeBaseProject({
      ...blockedInfra,
      stages: {
        ...blockedInfra.stages!,
        infra: {
          status: "done",
          responsible: "Ana",
          endDate: "2026-11-25" as unknown as Date,
        },
      },
    });
    const syncedDone = syncProjectStagesIntoObservations(blockedLex, infraDone).content;
    const plainDone = richTextToPlainText(syncedDone);
    expect(plainDone).toContain("Análise de Infra: Concluída por Ana em 25/11");
    expect(plainDone).not.toContain("Aguardando acesso remoto do cliente");
    expect(plainDone).not.toContain("em 25/11 -");

    // 2. Infra waiting_adjustment -> done SEM previousProject
    const waitingInfra = makeBaseProject({
      stages: {
        ...makeBaseProject().stages!,
        infra: {
          status: "waiting_adjustment",
          responsible: "Alex Silva",
          startDate: "2026-11-21" as unknown as Date,
          blockingReason: "network-unstable",
        },
      },
    });
    const waitingLex = createDefaultObservationsState(waitingInfra);
    const waitingDone = syncProjectStagesIntoObservations(waitingLex, infraDone).content;
    expect(richTextToPlainText(waitingDone)).not.toContain("Instabilidade de rede");

    // 3. Infra blocked COM sufixo manual real fora dos parênteses -> remove motivo antigo e preserva sufixo
    const parsedWithManual = JSON.parse(blockedLex);
    parsedWithManual.root.children[1].children[0].children.push({
      detail: 0,
      format: 0,
      mode: "normal",
      style: "",
      text: " - cliente volta dia 15",
      type: "text",
      version: 1,
    });
    const syncedDoneWithSuffix = syncProjectStagesIntoObservations(
      JSON.stringify(parsedWithManual),
      infraDone,
    ).content;
    const plainDoneWithSuffix = richTextToPlainText(syncedDoneWithSuffix);
    expect(plainDoneWithSuffix).toContain(
      "Análise de Infra: Concluída por Ana em 25/11 - cliente volta dia 15",
    );
    expect(plainDoneWithSuffix).not.toContain("Aguardando acesso remoto do cliente");

    // 4. Aderência sem responsável -> passa a ter responsável e data (sem vazamento de parênteses)
    const adherenceAssigned = makeBaseProject({
      ...blockedInfra,
      stages: {
        ...blockedInfra.stages!,
        adherence: {
          status: "in-progress",
          responsible: "Rodrigo Brites",
          endDate: "2026-12-04" as unknown as Date,
          hasProductGap: false,
          analysisComplete: false,
        },
      },
    });
    const syncedAdh = syncProjectStagesIntoObservations(blockedLex, adherenceAssigned).content;
    const plainAdh = richTextToPlainText(syncedAdh);
    expect(plainAdh).toContain("Análise de Aderência: Em análise com Rodrigo Brites (agendado para 04/12)");
    expect(plainAdh).not.toContain("Ricardo Vieira em 23/11)");
  });
});
