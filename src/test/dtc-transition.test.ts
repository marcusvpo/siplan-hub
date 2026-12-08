import { describe, expect, it } from "vitest";
import {
  adaptLegacyDtcToDocument,
  buildInitialTransitionDocument,
  buildTransitionInteractiveHtml,
  calculatePostImplantationWindow,
  collectDtcWhatsappContacts,
  deriveKeyUsersFromTeam,
  extractAccessCardsFromProject,
  extractHubContextSummary,
  formatDateBr,
  formatPhoneBr,
  getMovementPresetForSystem,
  hasSubstantialLegacyDtc,
  isMovementPresetStandardized,
  lexicalToSafeHtml,
  mergeHubSyncIntoDocument,
} from "@/modules/dtc";
import type { ProjectV2 } from "@/types/ProjectV2";

function makeProject(overrides: Partial<ProjectV2> = {}): ProjectV2 {
  return {
    id: "proj-1",
    clientName: "1º Tabelionato de Notas, Protesto e TD/PJ de Guarujá - SP",
    ticketNumber: "760753",
    systemType: "Orion REG",
    legacySystem: "WebTD - Dados e Imagens",
    implantationType: "migration_competitor",
    tags: [],
    priority: "normal",
    projectType: "migration",
    healthScore: "ok",
    globalStatus: "in-progress",
    overallProgress: 90,
    projectLeader: "Julio Araujo",
    responsibleImplementation: "Julio Araujo",
    responsibleEnvironment: "Alex Silva",
    responsibleConversion: "Hugo Januário",
    createdAt: new Date("2026-10-01T12:00:00Z"),
    lastUpdatedAt: new Date("2026-11-13T12:00:00Z"),
    lastUpdatedBy: "Julio Araujo",
    isDeleted: false,
    isArchived: false,
    stages: {
      infra: { status: "done", responsible: "Alex Silva" },
      adherence: { status: "done", hasProductGap: false, analysisComplete: true },
      environment: {
        status: "done",
        responsible: "Bruno Fernandes",
        approvedByInfra: true,
        testAvailable: true,
        version: "03.07.01",
        postgresHost: "192.168.1.21:5433",
        postgresUser: "postgres",
        postgresPassword: "secret-pg",
        osCredentials: [
          {
            id: "srv-1",
            title: "Servidor Windows",
            serverName: "TNGUARUJA-PRINCIPAL",
            serverIp: "192.168.1.18",
            osType: "Windows",
            login: "administrator",
            password: "secret-win",
          },
        ],
        remoteAccessList: [
          { system: "TeamViewer", id: "1684842008", password: "secret-tv" },
          { system: "AnyDesk", id: "1036943705", password: "secret-ad" },
        ],
      },
      conversion: {
        status: "done",
        responsible: "Hugo Januário",
        recordCount: 15000,
      },
      implementation: {
        status: "done",
        responsible: "Julio Araujo",
        startDate: new Date("2026-11-09T12:00:00Z"),
        endDate: new Date("2026-11-13T12:00:00Z"),
        phase1: {
          status: "done",
          responsible: "Julio Araujo",
          startDate: new Date("2026-11-09T12:00:00Z"),
          endDate: new Date("2026-11-13T12:00:00Z"),
          additionalResponsibles: [
            { id: "a1", responsible: "Diego Ortiz", role: "Apoio" },
          ],
        },
        phase2: { status: "todo" },
      },
      post: { status: "todo", followupNeeded: false },
    },
    ...overrides,
  };
}

describe("Módulo DTC (Documento de Transição de Conhecimento)", () => {
  it("calcula janela de pós-implantação com 10 dias úteis iniciando no próximo dia útil", () => {
    // Sexta-feira 13/11/2026 -> Segunda 16/11/2026 até Sexta 27/11/2026
    expect(calculatePostImplantationWindow("2026-11-13")).toEqual({
      start: "2026-11-16",
      end: "2026-11-27",
    });

    // Quarta-feira 11/11/2026 -> Quinta 12/11/2026 até Quarta 25/11/2026 (10 dias úteis)
    expect(calculatePostImplantationWindow("2026-11-11")).toEqual({
      start: "2026-11-12",
      end: "2026-11-25",
    });
  });

  it("deriva Key Users automaticamente da Equipe Local sem duplicar", () => {
    expect(deriveKeyUsersFromTeam([])).toBe("");
    expect(
      deriveKeyUsersFromTeam([
        { id: "1", name: "Andrea", role: "Escrevente", isKeyUser: true, description: "" },
        { id: "2", name: "Sophia", role: "Escrevente", isKeyUser: false, description: "" },
      ]),
    ).toBe("Andrea");
    expect(
      deriveKeyUsersFromTeam([
        { id: "1", name: "Andrea", role: "Escrevente", isKeyUser: true, description: "" },
        { id: "2", name: "Luciana", role: "Financeiro", isKeyUser: true, description: "" },
        { id: "3", name: "andrea", role: "Apoio", isKeyUser: true, description: "" },
      ]),
    ).toBe("Andrea, Luciana");
  });

  it("adapta indicadores de Movimentações Pós-Virada de acordo com o sistema", () => {
    const reg = getMovementPresetForSystem("Orion REG (TDPJ)");
    const tn = getMovementPresetForSystem("Orion TN");
    const pro = getMovementPresetForSystem("Orion PRO");
    const gen = getMovementPresetForSystem("WEB RC");

    expect(reg.some((m) => m.label.includes("TD") || m.label.includes("PJ"))).toBe(true);
    expect(tn.some((m) => m.label.includes("Escrituras"))).toBe(true);
    expect(pro.some((m) => m.label.includes("Protestos"))).toBe(true);
    expect(gen.map((m) => m.label)).toContain("Atos Recepcionados");
  });

  it("formata telefone com DDD, datas BR e converte Lexical em HTML seguro", () => {
    expect(formatPhoneBr("1333083300")).toBe("(13) 3308-3300");
    expect(formatPhoneBr("13991234567")).toBe("(13) 99123-4567");
    expect(formatDateBr("2026-11-16")).toBe("16/11/2026");

    const lexicalSample = JSON.stringify({
      root: {
        type: "root",
        version: 1,
        children: [
          {
            type: "paragraph",
            version: 1,
            children: [{ type: "text", text: "Texto <seguro>", format: 1, version: 1 }],
          },
          {
            type: "list",
            listType: "bullet",
            tag: "ul",
            version: 1,
            children: [
              {
                type: "listitem",
                version: 1,
                children: [{ type: "text", text: "Item 1", format: 0, version: 1 }],
              },
            ],
          },
        ],
      },
    });
    const html = lexicalToSafeHtml(lexicalSample);
    expect(html).toContain("<strong>Texto &lt;seguro&gt;</strong>");
    expect(html).toContain("<ul><li>Item 1</li></ul>");
  });

  it("extrai acessos com label Senha correta e preserva campos editados manualmente no resync", () => {
    const project = makeProject();
    const cards = extractAccessCardsFromProject(project);

    const tv = cards.find((c) => c.title === "TeamViewer");
    const pg = cards.find((c) => c.title === "PostgreSQL");
    expect(tv?.rows.find((r) => r.label === "Senha")?.isSecret).toBe(true);
    expect(pg?.rows.find((r) => r.label === "Porta")?.value).toBe("5433");

    const initial = buildInitialTransitionDocument(project);
    expect(initial.postStartDate).toBe("2026-11-16");
    expect(initial.postEndDate).toBe("2026-11-27");
    expect(initial.clientOficial).toBe("");
    expect(initial.clientPhone).toBe("");

    const edited = {
      ...initial,
      installedVersion: "03.08.00-custom",
      overriddenFields: ["installedVersion"],
    };
    const updatedProject = makeProject({
      stages: {
        ...project.stages,
        environment: { ...project.stages.environment, version: "03.09.99" },
      },
    });
    const { next } = mergeHubSyncIntoDocument(edited, updatedProject);
    expect(next.installedVersion).toBe("03.08.00-custom");
  });

  it("gera HTML interativo com Movimentações Pós-Virada, Help Desk (0800), Key User e botão de olho", () => {
    const project = makeProject();
    const doc = buildInitialTransitionDocument(project);
    doc.localTeam = [
      {
        id: "t1",
        name: "Andrea",
        role: "Escrevente",
        isKeyUser: true,
        description: "Recepção e registro.",
      },
    ];

    const html = buildTransitionInteractiveHtml(doc, project, {
      signedAttachments: [
        {
          id: "att-1",
          name: "RAT_Guaruja_Assinado.pdf",
          category: "rat",
          storagePath: "transitions/proj-1/attachments/att-1-RAT_Guaruja_Assinado.pdf",
          mimeType: "application/pdf",
          size: 320000,
          uploadedAt: "2026-11-13T18:00:00Z",
          uploadedBy: "Julio Araujo",
        },
      ],
      postSpecialists: ["Luiz Lucente", "Romario Lima"],
    });
    expect(html).toContain("Movimentações Pós-Virada");
    expect(html).toContain("Help Desk (0800)");
    expect(html).toContain("16/11/2026 a 27/11/2026");
    expect(html).toContain("d-eye-btn");
    expect(html).toContain("Andrea");
    expect(html).toContain("Key User");
    expect(html).toContain("Documentos Assinados Anexados");
    expect(html).toContain("RAT_Guaruja_Assinado.pdf");
    expect(html).toContain("Luiz Lucente, Romario Lima");
  });

  it("sincroniza specialty, fallback de servidores da Etapa 1, contexto HUB e flag de padronização Orion REG", () => {
    expect(isMovementPresetStandardized("Orion REG")).toBe(true);
    expect(isMovementPresetStandardized("Orion TN")).toBe(false);
    expect(isMovementPresetStandardized("Orion PRO")).toBe(false);

    const project = makeProject({
      specialty: "TDPJ Especial",
      secondaryProductsNames: ["Orion GED"],
      clientPrimaryContact: "Dr. João",
      clientPhone: "13991234567",
      stages: {
        ...makeProject().stages,
        infra: {
          status: "done",
          responsible: "Alex Silva",
          serverStatus: "Adequado",
          workstationsCount: 14,
          servers: [{ hostname: "SRV-CARTORIO-01", os: "Windows Server 2022", backup: "Diário" }],
        },
        adherence: {
          status: "done",
          responsible: "Bruno Fernandes",
          hasProductGap: true,
          devTicket: "998877",
          gapDescription: "Ajuste de selo digital",
          analysisComplete: true,
        },
        environment: {
          status: "done",
          approvedByInfra: true,
          testAvailable: true,
        },
      },
    });

    const initial = buildInitialTransitionDocument(project);
    expect(initial.submodule).toBe("TDPJ Especial");
    expect(initial.clientOficial).toBe("Dr. João");
    expect(initial.clientPhone).toBe("(13) 99123-4567");
    expect(initial.accessCards.some((c) => c.id === "sync-infra-srv-0")).toBe(true);
    expect(initial.supportTeam).toContain("Bruno Fernandes");

    const ctx = extractHubContextSummary(project);
    expect(ctx.hasAdherenceGap).toBe(true);
    expect(ctx.adherenceDevTicket).toBe("998877");
    expect(ctx.secondaryProducts).toEqual(["Orion GED"]);
    expect(ctx.infraSummary).toContain("14 estações");
  });

  it("identifica DTC legado substancial vs rascunho vazio e adapta sem perda nem duplicação", () => {
    expect(hasSubstantialLegacyDtc(null)).toBe(false);
    expect(hasSubstantialLegacyDtc({ status: "draft", serventia: "Teste" })).toBe(false);

    const legacyGuarulhos = {
      status: "draft",
      oficial: "Paulo",
      clientResponsible: "Everton",
      clientResponsiblePhone: "(11) 99465-6454",
      clientPhone: "(11) 2475-0477",
      clientEmail: "tabeliao@3cartorioguarulhos.com.br",
      systemsInstalled: "Orion TN, LCW, SGA",
      systemVersionsList: { "Orion TN": "05.84.01 de 17/04/2026" },
      hadConversion: true,
      convertedData: "Fichas, Mensalistas, Selos",
      employeesList: [
        { name: "Everton", role: "Adm", department: "Administrativo" },
        { name: "Cristiane", role: "Escrevente", department: "Notas" },
      ],
      keyUsersList: [
        { name: "Dr. Paulo", phone: "(11) 98207-9861" },
        { name: "Everton", phone: "(11) 99465-6454" },
        { name: "Cristiane", phone: "(11) 98994-1502" },
      ],
      implantationProcess: "Relato técnico detalhado da implantação em Guarulhos.",
      implantationGainsList: [
        { title: "DUT com IA", product: "Orion TN", department: "Firmas", description: "Agilizou o balcão." },
      ],
      implantationPendingList: [
        { title: "Conversão de termos", status: "Em andamento", product: "Orion TN", department: "Firmas", description: "Aguardando espaço." },
      ],
      implantationSuggestionsList: [
        { title: "Contabilizar atos LCW", status: "Pendente", product: "LCW", department: "Firmas", description: "Conforme normas CGJ." },
      ],
      tickets: [{ number: "725999", description: "Ajuste selo", status: "open" }],
      clientSatisfactionScore: 5,
      finalConsiderations: "Implantação entregue com excelente aceitação.",
    };

    expect(hasSubstantialLegacyDtc(legacyGuarulhos)).toBe(true);

    const proj = makeProject({
      clientName: "GUARULHOS - 3º TABELIÃO DE NOTAS",
      systemType: "Orion TN",
      stages: {
        ...makeProject().stages,
        environment: { status: "done", approvedByInfra: true, testAvailable: true },
      },
    });
    const base = buildInitialTransitionDocument(proj);
    const adapted = adaptLegacyDtcToDocument(legacyGuarulhos, proj, base);

    // Merge deduplicado: Everton + Cristiane + Dr. Paulo = 3 (não 5)
    expect(adapted.localTeam).toHaveLength(3);
    const everton = adapted.localTeam.find((m) => m.name === "Everton");
    expect(everton?.isKeyUser).toBe(true);
    expect(everton?.department).toBe("Administrativo");
    expect(everton?.phone).toBe("(11) 99465-6454");

    expect(adapted.installedSystems).toHaveLength(3);
    expect(adapted.operationalGains).toHaveLength(1);
    expect(adapted.pendingItems).toHaveLength(1);
    expect(adapted.improvementSuggestions).toHaveLength(1);
    expect(adapted.pendingTickets).toHaveLength(1);
    expect(adapted.clientSatisfactionScore).toBe(5);
    expect(adapted.finalConsiderations).toContain("excelente aceitação");

    const contacts = collectDtcWhatsappContacts(adapted);
    expect(contacts.length).toBeGreaterThanOrEqual(3);

    const html = buildTransitionInteractiveHtml(adapted, proj);
    expect(html).toContain("DUT com IA");
    expect(html).toContain("Conversão de termos");
    expect(html).toContain("Contabilizar atos LCW");
    expect(html).toContain("725999");
    expect(html).toContain("5/5");
  });
});
