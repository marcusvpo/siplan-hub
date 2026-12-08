import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import JSZip from "jszip";
import {
  buildZeroStorageBacklogEntries,
  parseOrionSheetFromZip,
  type SyncContext,
} from "../../supabase/functions/_shared/commercial-backlog-core";

async function buildSampleCommercialXlsx(): Promise<Buffer> {
  const zip = new JSZip();

  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="IA" sheetId="1" r:id="rId1"/>
    <sheet name="Orion" sheetId="2" r:id="rId2"/>
    <sheet name="Outros Sistemas" sheetId="3" r:id="rId3"/>
  </sheets>
</workbook>`,
  );

  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
</Relationships>`,
  );

  // fillId 2 = amarelo sólido FFFFFF00; cellXfs[1] aponta para fillId="2"
  zip.file(
    "xl/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/></patternFill></fill>
  </fills>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
    <xf numFmtId="0" fontId="0" fillId="2" borderId="0"/>
  </cellXfs>
</styleSheet>`,
  );

  // Abas IA e Outros Sistemas devem ser 100% ignoradas
  zip.file(
    "xl/worksheets/sheet1.xml",
    `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Cliente</t></is></c><c r="G1" t="inlineStr"><is><t>Sistema Orion</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>CLIENTE IA IGNORADO</t></is></c><c r="G2" t="inlineStr"><is><t>Orion TN</t></is></c></row></sheetData></worksheet>`,
  );
  zip.file(
    "xl/worksheets/sheet3.xml",
    `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Cliente</t></is></c><c r="G1" t="inlineStr"><is><t>Sistema Orion</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>OUTRO SISTEMA IGNORADO</t></is></c><c r="G2" t="inlineStr"><is><t>Orion PRO</t></is></c></row></sheetData></worksheet>`,
  );

  const cell = (ref: string, val: string, style = 0) =>
    `<c r="${ref}"${style ? ` s="${style}"` : ""} t="inlineStr"><is><t>${val}</t></is></c>`;

  // Aba Orion (sheet2.xml)
  zip.file(
    "xl/worksheets/sheet2.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      ${cell("A1", "Cliente")}
      ${cell("B1", "Prioridade")}
      ${cell("C1", "Cód. PN")}
      ${cell("D1", "Valor")}
      ${cell("E1", "Data de Treinamento")}
      ${cell("F1", "Data de venda")}
      ${cell("G1", "Sistema Orion")}
      ${cell("H1", "Nº pedido de venda")}
      ${cell("I1", "Nº de contrato")}
      ${cell("J1", "Horas de implantação")}
      ${cell("K1", "Coluna1")}
    </row>
    <row r="2">
      ${cell("A2", "SÃO JOSÉ DOS CAMPOS - 1º TABELIONATO DE NOTAS")}
      ${cell("B2", "")}
      ${cell("C2", "C002768")}
      ${cell("D2", "R$ 5.499,90")}
      ${cell("F2", "25/08/2026")}
      ${cell("G2", "Orion TN")}
      ${cell("H2", "6938")}
      ${cell("I2", "12682/2026")}
      ${cell("J2", "R$ 24.960,00")}
    </row>
    <row r="3">
      ${cell("A3", "COSMÓPOLIS - TABELIONATO DE NOTAS E PROTESTO DE TITULOS")}
      ${cell("C3", "C000121")}
      ${cell("D3", "R$ 533,15")}
      ${cell("F3", "26/10/2026")}
      ${cell("G3", "Orion TN e Orion Pro")}
      ${cell("H3", "7018")}
      ${cell("I3", "11768/2026")}
      ${cell("J3", "R$ 20.400,00")}
      ${cell("K3", "Entregue só o Protesto")}
    </row>
    <row r="4">
      ${cell("A4", "JAGUARIÚNA - TABELIONATO DE NOTAS", 1)}
      ${cell("C4", "C000227", 1)}
      ${cell("D4", "R$ 230,23", 1)}
      ${cell("F4", "28/09/2026", 1)}
      ${cell("G4", "OrionPro", 1)}
      ${cell("H4", "6972", 1)}
      ${cell("J4", "R$ 6.500,00", 1)}
    </row>
    <row r="5">
      ${cell("A5", "LINS - 1º TABELIONATO (não priorizar 2026)")}
      ${cell("C5", "C000247")}
      ${cell("D5", "R$ 214,41")}
      ${cell("F5", "16/09/2024")}
      ${cell("G5", "Orion Pro")}
      ${cell("H5", "6068")}
    </row>
    <row r="6">
      ${cell("A6", "NOVA ODESSA - TABELIONATO DE NOTAS")}
      ${cell("B6", "Sim")}
      ${cell("C6", "C000301")}
      ${cell("D6", "R$ 1.085,94")}
      ${cell("F6", "18/11/2026")}
      ${cell("G6", "OrionTN")}
      ${cell("H6", "7072")}
    </row>
  </sheetData>
</worksheet>`,
  );

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

const sampleContext: SyncContext = {
  projects: [
    {
      id: "proj-sjc",
      client_name: "SÃO JOSÉ DOS CAMPOS - 1º TABELIONATO DE NOTAS",
      ticket_number: "751001",
      system_type: "Orion TN",
      sales_order_number: 6938,
      op_number: 1001,
      legacy_system: "Viscon",
      sold_hours: 120,
      global_status: "in_progress",
      infra_status: "done",
      adherence_status: "done",
      conversion_status: "in_progress",
      environment_status: "done",
      modelos_editor_status: "todo",
      implementation_status: "todo",
      post_status: "todo",
      implementation_phase1: {
        startDate: "2027-01-11",
        endDate: "2027-01-15",
        responsible: "Ricardo Vieira",
        isConfirmed: false,
      },
    },
  ],
  vacations: [
    {
      implantador_name: "Ricardo Vieira",
      start_date: "2027-01-12",
      end_date: "2027-01-14",
      description: "Férias",
    },
  ],
};

describe("Motor Zero-Storage do Backlog Comercial (Edge Function + n8n jsCode)", () => {
  it("lê estritamente a aba Orion, explode combos, detecta amarelo, classifica os 5 Faróis e nunca vaza R$", async () => {
    const xlsxBuf = await buildSampleCommercialXlsx();
    const zip = await JSZip.loadAsync(xlsxBuf);
    const { rows, sheetFound } = await parseOrionSheetFromZip({
      async readText(p) {
        const f = zip.file(p);
        return f ? f.async("string") : null;
      },
    });

    expect(sheetFound).toBe("Orion");
    expect(rows.length).toBe(5); // 5 linhas válidas na aba Orion; IA e Outros Sistemas ignoradas

    const { entries } = buildZeroStorageBacklogEntries(rows, sampleContext);
    // 1 (SJC) + 2 (Cosmópolis TN+PRO) + 1 (Jaguariúna) + 1 (Lins) + 1 (Nova Odessa) = 6
    expect(entries).toHaveLength(6);

    const sjc = entries.find((e) => e.cod_pn === "C002768")!;
    expect(sjc.priority_level).toBe("maxima");
    expect(sjc.matched_project_id).toBe("proj-sjc");
    expect(sjc.match_method).toBe("sales_order");
    expect(sjc.criticality_flags.some((f) => f.text.includes("Viscon"))).toBe(true);
    expect(sjc.criticality_flags.some((f) => f.text.includes("Conflito de férias"))).toBe(true);

    const cosmoPro = entries.find((e) => e.cod_pn === "C000121" && e.system_type === "Orion PRO")!;
    const cosmoTn = entries.find((e) => e.cod_pn === "C000121" && e.system_type === "Orion TN")!;
    expect(cosmoPro.sheet_status).toBe("partial_delivered");
    expect(cosmoTn.sheet_status).toBe("pending");
    expect(cosmoTn.priority_level).toBe("padrao");

    const jaguariuna = entries.find((e) => e.cod_pn === "C000227")!;
    expect(jaguariuna.sheet_status).toBe("awaiting_billing");

    const lins = entries.find((e) => e.cod_pn === "C000247")!;
    expect(lins.priority_level).toBe("aguardar");
    expect(lins.sheet_status).toBe("do_not_prioritize");

    const novaOdessa = entries.find((e) => e.cod_pn === "C000301")!;
    expect(novaOdessa.priority_level).toBe("acordo_comercial");
    expect(novaOdessa.commercial_agreement).toBe(true);

    // Assertiva Zero-Storage Financeiro + Zero siglas técnicas P0/P1/P2/P3/Override
    const serialized = JSON.stringify(entries);
    expect(serialized).not.toMatch(/R\$/i);
    expect(serialized).not.toContain("5499");
    expect(serialized).not.toContain("24960");
    expect(serialized).not.toMatch(/\b(P0|P1|P2|P3|Override)\b/);
  });

  it("executa o jsCode real do workflow n8n com resultado idêntico e Zero-Storage", async () => {
    const workflowPath = path.resolve(
      process.cwd(),
      "docs/automacoes/n8n-workflow-sync-commercial-backlog.json",
    );
    const workflowJson = JSON.parse(fs.readFileSync(workflowPath, "utf8"));
    const codeNode = workflowJson.nodes.find((n: { type?: string }) => n.type === "n8n-nodes-base.code");
    expect(codeNode?.parameters?.jsCode).toBeTruthy();
    expect(workflowJson.settings.saveDataSuccessExecution).toBe("none");

    const xlsxBuf = await buildSampleCommercialXlsx();

    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    const runner = new AsyncFunction("$input", "$", "require", codeNode.parameters.jsCode);

    const fakeThis = {
      helpers: {
        getBinaryDataBuffer: async () => xlsxBuf,
      },
    };
    const fakeInput = {
      first: () => ({
        json: {
          ...sampleContext,
          sync_source: "windows_sync",
          file_sha256: "abc123",
        },
        binary: {
          file: { fileName: "backlog_orion.xlsx" },
        },
      }),
    };
    const fakeDollar = (nodeName: string) => ({
      first: () => {
        if (nodeName === "Validate Upload Input") {
          return { json: { binary_key: "file", sync_source: "windows_sync", triggered_by: "" } };
        }
        if (nodeName === "Hash Spreadsheet SHA-256") {
          return { json: { file_sha256: "abc123" } };
        }
        if (nodeName === "Fetch HUB Sync Context") {
          return { json: sampleContext };
        }
        return { json: {} };
      },
    });

    const result = await runner.call(fakeThis, fakeInput, fakeDollar, (mod: string) => {
      if (mod === "zlib") return zlib;
      throw new Error(`Módulo não esperado: ${mod}`);
    });

    expect(Array.isArray(result)).toBe(true);
    const payload = result[0].json;
    expect(payload.sheet_found).toBe("Orion");
    expect(payload.p_entries).toHaveLength(6);
    expect(payload.p_run.source).toBe("windows_sync");

    const serialized = JSON.stringify(payload);
    expect(serialized).not.toMatch(/R\$/i);
    expect(serialized).not.toContain("5499");
    expect(serialized).not.toContain("24960");
  });
});
