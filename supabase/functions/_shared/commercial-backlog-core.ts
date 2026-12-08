/**
 * Motor puro Zero-Storage Financeiro para ingestão da aba "Orion" (.xlsx)
 * Compartilhado entre Edge Function (Deno) e testes unitários (Vitest/Node).
 *
 * REGRA INVIOLÁVEL (ADR-0002):
 * Valores monetários (Valor mensal / Horas de implantação em R$) são lidos
 * exclusivamente em memória volátil para calcular o Farol de Priorização e
 * descartados imediatamente antes da saída.
 */

export type CommercialPriorityLevel =
  | "acordo_comercial"
  | "maxima"
  | "alta"
  | "padrao"
  | "aguardar";

export type CommercialSheetStatus =
  | "pending"
  | "partial_delivered"
  | "awaiting_billing"
  | "do_not_prioritize"
  | "removed_from_sheet";

export type OrionSystemType = "Orion TN" | "Orion PRO" | "Orion REG";

export interface PriorityRulesConfig {
  weight_mrr: number;
  weight_impl: number;
  maxima_mrr_threshold: number;
  alta_mrr_threshold: number;
  mrr_reference_ceiling: number;
  impl_per_week_ceiling: number;
  system_baseline_weeks: Record<string, number>;
  alert_stalled_days_priority: number;
}

export interface HubProjectSnapshot {
  id: string;
  client_name: string;
  ticket_number: string | null;
  system_type: string;
  sales_order_number: number | null;
  op_number: number | null;
  legacy_system: string | null;
  sold_hours: number | null;
  global_status: string | null;
  infra_status: string | null;
  adherence_status: string | null;
  conversion_status: string | null;
  environment_status: string | null;
  modelos_editor_status: string | null;
  implementation_status: string | null;
  post_status: string | null;
  implementation_phase1?: {
    startDate?: string | null;
    endDate?: string | null;
    responsible?: string | null;
    isConfirmed?: boolean | null;
  } | null;
  implementation_phase2?: {
    startDate?: string | null;
    endDate?: string | null;
    responsible?: string | null;
    isConfirmed?: boolean | null;
  } | null;
  updated_at?: string | null;
}

export interface SyncContext {
  rules?: Partial<PriorityRulesConfig>;
  projects?: HubProjectSnapshot[];
  cod_pn_by_ticket?: Record<string, string>;
  vacations?: Array<{
    implantador_name: string;
    start_date: string;
    end_date: string;
    description?: string | null;
  }>;
  agenda_entries?: Array<{
    user_name: string;
    date: string;
    subject?: string | null;
  }>;
  existing_agreements?: Array<{
    cod_pn: string;
    system_type: string;
    sales_order_number_sheet: number;
    commercial_agreement: boolean;
    commercial_agreement_reason?: string | null;
  }>;
}

export interface SanitizedBacklogEntry {
  cod_pn: string;
  client_name_sheet: string;
  system_type: OrionSystemType;
  sales_order_number_sheet: number;
  contract_number: string | null;
  sale_date: string | null;
  training_date_sheet: string | null;
  sheet_status: CommercialSheetStatus;
  partial_delivery_note: string | null;
  matched_project_id: string | null;
  match_method: "sales_order" | "cod_pn" | "fuzzy_name" | "unmatched";
  divergences: Array<{ type: string; detail: string }>;
  priority_level: CommercialPriorityLevel;
  internal_rank_order: number;
  priority_reasons: string[];
  commercial_agreement: boolean;
  commercial_agreement_reason: string | null;
  criticality_flags: Array<{ level: "danger" | "warn"; text: string }>;
}

export interface ZipTextReader {
  readText(path: string): Promise<string | null>;
}

const DEFAULT_RULES: PriorityRulesConfig = {
  weight_mrr: 0.6,
  weight_impl: 0.4,
  maxima_mrr_threshold: 3500,
  alta_mrr_threshold: 1500,
  mrr_reference_ceiling: 9000,
  impl_per_week_ceiling: 15000,
  system_baseline_weeks: {
    "Orion TN": 2,
    "Orion PRO": 1,
    "Orion REG": 1.5,
  },
  alert_stalled_days_priority: 15,
};

const HOLIDAYS = [
  { start: "2026-12-25", end: "2026-12-25", label: "Natal (25/12)" },
  { start: "2027-01-01", end: "2027-01-01", label: "Ano Novo (01/01)" },
  { start: "2027-02-08", end: "2027-02-10", label: "Carnaval (08–10/02)" },
  { start: "2027-03-26", end: "2027-03-26", label: "Sexta-feira Santa (26/03)" },
  { start: "2027-04-21", end: "2027-04-21", label: "Tiradentes (21/04)" },
];

export function normalizeText(val: unknown): string {
  return String(val ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function normalizeClientNameForMatch(val: unknown): string {
  return normalizeText(val)
    .replace(/\b0?(\d+)(?:o|a)?\b/g, "$1")
    .replace(/\btabelionato\b|\btabeliao\b|\btab\b/g, "tab")
    .replace(/\bprotesto\b|\bprot\b/g, "prot")
    .replace(/\bletras\b|\btitulos\b|\bde\b|\bdo\b|\bda\b|\bdos\b|\bdas\b|\be\b|\bsp\b|\bcomarca\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function splitOrionSystems(raw: unknown): OrionSystemType[] {
  const norm = normalizeText(raw);
  if (!norm) return [];
  const found = new Set<OrionSystemType>();
  if (/\borion\s*tn\b|\btabnot\b|\bnotas\b/.test(norm)) found.add("Orion TN");
  if (/\borion\s*pro\b|\bprotesto\b/.test(norm)) found.add("Orion PRO");
  if (/\borion\s*reg\b|\breg\s*td|\btdpj\b|\btd\s*pj\b/.test(norm)) found.add("Orion REG");
  return Array.from(found);
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[^A-Za-z]/g, "").toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

export function isYellowRgb(rgbRaw: string): boolean {
  const clean = rgbRaw.replace(/^#/, "").toUpperCase();
  const hex = clean.length === 8 ? clean.slice(2) : clean;
  if (!/^[0-9A-F]{6}$/.test(hex)) return false;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  // Amarelo típico do Excel: R alto (>=220), G alto (>=195), B baixo (<=160) e diferença R/G - B >= 75
  return r >= 220 && g >= 195 && b <= 160 && Math.min(r, g) - b >= 75;
}

function parseYellowStyleIndices(stylesXml: string | null): Set<number> {
  const yellowStyleIds = new Set<number>();
  if (!stylesXml) return yellowStyleIds;

  const fillsMatch = stylesXml.match(/<fills\b[^>]*>([\s\S]*?)<\/fills>/);
  const yellowFillIds = new Set<number>();
  if (fillsMatch) {
    const fillTags = fillsMatch[1].match(/<fill\b[^>]*>[\s\S]*?<\/fill>/g) || [];
    fillTags.forEach((fillXml, idx) => {
      if (!/patternType="solid"/i.test(fillXml)) return;
      const fgMatch = fillXml.match(/<fgColor\b([^>]*)\/?>/);
      if (!fgMatch) return;
      const attrs = fgMatch[1];
      const rgbMatch = attrs.match(/rgb="([^"]+)"/i);
      if (rgbMatch && isYellowRgb(rgbMatch[1])) {
        yellowFillIds.add(idx);
        return;
      }
      const indexedMatch = attrs.match(/indexed="(\d+)"/i);
      if (indexedMatch && ["5", "13", "43", "44", "51"].includes(indexedMatch[1])) {
        yellowFillIds.add(idx);
      }
    });
  }

  const xfsMatch = stylesXml.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/);
  if (xfsMatch) {
    const xfTags = xfsMatch[1].match(/<xf\b[^>]*\/?>/g) || [];
    xfTags.forEach((xfXml, idx) => {
      const fillIdMatch = xfXml.match(/fillId="(\d+)"/i);
      if (fillIdMatch && yellowFillIds.has(Number(fillIdMatch[1]))) {
        yellowStyleIds.add(idx);
      }
    });
  }

  return yellowStyleIds;
}

function parseSharedStrings(xml: string | null): string[] {
  if (!xml) return [];
  const out: string[] = [];
  const siMatches = xml.match(/<si\b[^>]*>[\s\S]*?<\/si>/g) || [];
  for (const si of siMatches) {
    const tMatches = [...si.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)];
    out.push(tMatches.map((m) => decodeXmlEntities(m[1])).join(""));
  }
  return out;
}

function parseExcelDate(raw: unknown): string | null {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!s) return null;
  // ISO YYYY-MM-DD
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  // BR DD/MM/YYYY
  const br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (br) {
    const year = br[3].length === 2 ? `20${br[3]}` : br[3];
    return `${year}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
  }
  // Serial date Excel (ex: 46358)
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const serial = Number(s);
    if (serial > 30000 && serial < 70000) {
      const utcMs = Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000;
      return new Date(utcMs).toISOString().slice(0, 10);
    }
  }
  return null;
}

function parseMoneyVolatile(raw: unknown): number | null {
  if (raw == null) return null;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  const s = String(raw).trim();
  if (!s || s === "-" || /^sim$/i.test(s) || /^n[aã]o$/i.test(s)) return null;
  const cleaned = s.replace(/R\$/gi, "").replace(/\s+/g, "");
  // Formato BR 1.234,56
  if (/^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(cleaned)) {
    return Number(cleaned.replace(/\./g, "").replace(",", "."));
  }
  if (/^\d+,\d{1,2}$/.test(cleaned)) {
    return Number(cleaned.replace(",", "."));
  }
  const num = Number(cleaned.replace(/,/g, ""));
  return Number.isFinite(num) ? num : null;
}

function parseOrderInt(raw: unknown): number {
  if (raw == null) return 0;
  const digits = String(raw).replace(/\D/g, "");
  if (!digits) return 0;
  const n = parseInt(digits, 10);
  return Number.isFinite(n) && n > 0 && n <= 2147483647 ? n : 0;
}

function rangesOverlap(s1?: string | null, e1?: string | null, s2?: string | null, e2?: string | null): boolean {
  if (!s1 || !s2) return false;
  const a1 = s1.slice(0, 10);
  const b1 = (e1 || s1).slice(0, 10);
  const a2 = s2.slice(0, 10);
  const b2 = (e2 || s2).slice(0, 10);
  return a1 <= b2 && a2 <= b1;
}

interface VolatileSheetRow {
  rowNumber: number;
  clientName: string;
  priorityCol: string;
  codPn: string;
  mrrVolatile: number;
  implValVolatile: number | null;
  trainingDate: string | null;
  saleDate: string | null;
  systems: OrionSystemType[];
  salesOrderNumber: number;
  contractNumber: string | null;
  extraNote: string | null;
  isYellow: boolean;
}

export async function parseOrionSheetFromZip(reader: ZipTextReader): Promise<{
  rows: VolatileSheetRow[];
  sheetFound: string;
}> {
  const workbookXml = await reader.readText("xl/workbook.xml");
  const relsXml = await reader.readText("xl/_rels/workbook.xml.rels");
  if (!workbookXml || !relsXml) {
    throw new Error("Arquivo .xlsx inválido: estrutura xl/workbook.xml ausente.");
  }

  // Localizar estritamente a aba "Orion" (ignora IA, Outros Sistemas e demais)
  const sheetTags = [...workbookXml.matchAll(/<sheet\b([^>]*)\/?>/g)];
  let orionRelId: string | null = null;
  let orionSheetName = "";
  for (const m of sheetTags) {
    const attrs = m[1];
    const nameMatch = attrs.match(/name="([^"]+)"/i);
    const relMatch = attrs.match(/r:id="([^"]+)"/i);
    if (!nameMatch || !relMatch) continue;
    const sheetName = decodeXmlEntities(nameMatch[1]).trim();
    if (normalizeText(sheetName) === "orion") {
      orionRelId = relMatch[1];
      orionSheetName = sheetName;
      break;
    }
  }

  if (!orionRelId) {
    throw new Error('Aba obrigatória "Orion" não encontrada na planilha .xlsx.');
  }

  const relRegex = new RegExp(`<Relationship\\b[^>]*Id="${orionRelId}"[^>]*Target="([^"]+)"`, "i");
  const relAltRegex = new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${orionRelId}"`, "i");
  const targetMatch = relsXml.match(relRegex) || relsXml.match(relAltRegex);
  if (!targetMatch) {
    throw new Error('Não foi possível resolver o arquivo interno da aba "Orion".');
  }
  const targetPath = targetMatch[1].replace(/^\/+/, "");
  const sheetPath = targetPath.startsWith("xl/") ? targetPath : `xl/${targetPath}`;

  const [sheetXml, sharedStringsXml, stylesXml] = await Promise.all([
    reader.readText(sheetPath),
    reader.readText("xl/sharedStrings.xml"),
    reader.readText("xl/styles.xml"),
  ]);

  if (!sheetXml) {
    throw new Error(`Worksheet da aba "Orion" não encontrada em ${sheetPath}.`);
  }

  const sharedStrings = parseSharedStrings(sharedStringsXml);
  const yellowStyles = parseYellowStyleIndices(stylesXml);

  const rowBlocks = [...sheetXml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)];
  const matrix: Array<{ rowNumber: number; cells: Map<number, string>; yellowCells: number }> = [];

  for (const rb of rowBlocks) {
    const rAttr = rb[1];
    const rNumMatch = rAttr.match(/\br="(\d+)"/);
    const rowNumber = rNumMatch ? Number(rNumMatch[1]) : matrix.length + 1;
    const cells = new Map<number, string>();
    let yellowCells = 0;

    const cellBlocks = [...rb[2].matchAll(/<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g)];
    for (const cb of cellBlocks) {
      const cAttr = cb[1];
      const cInner = cb[2] || "";
      const refMatch = cAttr.match(/\br="([A-Z]+\d+)"/i);
      if (!refMatch) continue;
      const colIdx = colRefToIndex(refMatch[1]);
      const typeMatch = cAttr.match(/\bt="([^"]+)"/i);
      const styleMatch = cAttr.match(/\bs="(\d+)"/i);
      if (styleMatch && yellowStyles.has(Number(styleMatch[1]))) {
        yellowCells++;
      }

      const cellType = typeMatch ? typeMatch[1] : "";
      let val = "";
      if (cellType === "s") {
        const vMatch = cInner.match(/<v>(\d+)<\/v>/);
        if (vMatch) val = sharedStrings[Number(vMatch[1])] ?? "";
      } else if (cellType === "inlineStr") {
        const tMatches = [...cInner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)];
        val = tMatches.map((m) => decodeXmlEntities(m[1])).join("");
      } else {
        const vMatch = cInner.match(/<v>([\s\S]*?)<\/v>/);
        if (vMatch) val = decodeXmlEntities(vMatch[1]);
      }
      if (val !== "") cells.set(colIdx, val.trim());
    }
    matrix.push({ rowNumber, cells, yellowCells });
  }

  if (matrix.length === 0) return { rows: [], sheetFound: orionSheetName };

  // Descobrir cabeçalho (primeira linha contendo "cliente")
  let headerIdx = 0;
  for (let i = 0; i < Math.min(5, matrix.length); i++) {
    const joined = Array.from(matrix[i].cells.values()).map(normalizeText).join(" ");
    if (joined.includes("cliente")) {
      headerIdx = i;
      break;
    }
  }

  const colMap: Record<string, number> = {};
  for (const [colIdx, text] of matrix[headerIdx].cells.entries()) {
    const h = normalizeText(text);
    if (h.includes("cliente")) colMap.client = colIdx;
    else if (h.includes("prioridade")) colMap.priority = colIdx;
    else if (h.includes("cod") && h.includes("pn")) colMap.codPn = colIdx;
    else if (h === "valor" || h.startsWith("valor ")) colMap.mrr = colIdx;
    else if (h.includes("treinamento")) colMap.trainingDate = colIdx;
    else if (h.includes("data de venda") || h === "venda") colMap.saleDate = colIdx;
    else if (h.includes("sistema")) colMap.system = colIdx;
    else if (h.includes("pedido")) colMap.order = colIdx;
    else if (h.includes("contrato")) colMap.contract = colIdx;
    else if (h.includes("horas") && h.includes("implanta")) colMap.implVal = colIdx;
    else if (h.includes("coluna1") || h.includes("observa") || h.includes("obs")) colMap.note = colIdx;
  }

  const clientCol = colMap.client ?? 0;
  const rows: VolatileSheetRow[] = [];

  for (let i = headerIdx + 1; i < matrix.length; i++) {
    const r = matrix[i];
    const clientName = (r.cells.get(clientCol) || "").trim();
    if (!clientName) continue;
    // Ignorar linhas separadoras de ano (ex: "2026")
    if (/^20\d{2}$/.test(clientName)) continue;

    const systemRaw = colMap.system != null ? r.cells.get(colMap.system) || "" : "";
    const systems = splitOrionSystems(systemRaw);
    if (systems.length === 0) continue;

    const codPnRaw = colMap.codPn != null ? r.cells.get(colMap.codPn) || "" : "";
    const codPn = codPnRaw.trim().toUpperCase() || `ROW_${r.rowNumber}`;

    rows.push({
      rowNumber: r.rowNumber,
      clientName,
      priorityCol: colMap.priority != null ? r.cells.get(colMap.priority) || "" : "",
      codPn,
      mrrVolatile: colMap.mrr != null ? parseMoneyVolatile(r.cells.get(colMap.mrr)) ?? 0 : 0,
      implValVolatile: colMap.implVal != null ? parseMoneyVolatile(r.cells.get(colMap.implVal)) : null,
      trainingDate: colMap.trainingDate != null ? parseExcelDate(r.cells.get(colMap.trainingDate)) : null,
      saleDate: colMap.saleDate != null ? parseExcelDate(r.cells.get(colMap.saleDate)) : null,
      systems,
      salesOrderNumber: colMap.order != null ? parseOrderInt(r.cells.get(colMap.order)) : 0,
      contractNumber: colMap.contract != null ? (r.cells.get(colMap.contract) || "").trim() || null : null,
      extraNote: colMap.note != null ? (r.cells.get(colMap.note) || "").trim() || null : null,
      isYellow: r.yellowCells >= 3,
    });
  }

  return { rows, sheetFound: orionSheetName };
}

export function buildZeroStorageBacklogEntries(
  volatileRows: VolatileSheetRow[],
  context: SyncContext,
): { entries: SanitizedBacklogEntry[]; rowsRead: number } {
  const rules: PriorityRulesConfig = {
    ...DEFAULT_RULES,
    ...(context.rules || {}),
    system_baseline_weeks: {
      ...DEFAULT_RULES.system_baseline_weeks,
      ...(context.rules?.system_baseline_weeks || {}),
    },
  };

  const projects = context.projects || [];
  const codPnByTicket = context.cod_pn_by_ticket || {};
  const vacations = context.vacations || [];
  const existingAgreements = new Map<string, { reason: string | null }>();
  for (const ea of context.existing_agreements || []) {
    const key = `${ea.cod_pn}|${ea.system_type}|${ea.sales_order_number_sheet || 0}`;
    existingAgreements.set(key, { reason: ea.commercial_agreement_reason || null });
  }

  // Mapa de intervalos de projetos para detectar conflito de agenda entre implantações
  const projectIntervals: Array<{
    projectId: string;
    clientName: string;
    responsible: string;
    startDate: string;
    endDate: string;
  }> = [];

  for (const p of projects) {
    const p1 = p.implementation_phase1;
    if (p1?.responsible && p1?.startDate) {
      projectIntervals.push({
        projectId: p.id,
        clientName: p.client_name,
        responsible: p1.responsible.trim(),
        startDate: p1.startDate.slice(0, 10),
        endDate: (p1.endDate || p1.startDate).slice(0, 10),
      });
    }
    const p2 = p.implementation_phase2;
    if (p2?.responsible && p2?.startDate) {
      projectIntervals.push({
        projectId: p.id,
        clientName: p.client_name,
        responsible: p2.responsible.trim(),
        startDate: p2.startDate.slice(0, 10),
        endDate: (p2.endDate || p2.startDate).slice(0, 10),
      });
    }
  }

  const entries: SanitizedBacklogEntry[] = [];

  for (const row of volatileRows) {
    const clientNorm = normalizeClientNameForMatch(row.clientName);
    const fullNoteNorm = normalizeText(`${row.clientName} ${row.extraNote || ""}`);
    const doNotPrioritize = /nao\s*priorizar/.test(fullNoteNorm);
    const deliveredOnlyPro = /entregue\s*so\s*o\s*protesto/.test(fullNoteNorm);
    const sheetPriorityMarked = Boolean(row.priorityCol && !/^n[aã]o$/i.test(row.priorityCol.trim()));

    const baselineWeeks = row.systems.reduce((acc, sys) => {
      return acc + Number(rules.system_baseline_weeks[sys] ?? 1.5);
    }, 0);

    const mrrScore = Math.min(
      100,
      Math.round((Math.log1p(Math.max(0, row.mrrVolatile)) / Math.log1p(rules.mrr_reference_ceiling)) * 100),
    );
    const implPerWeek =
      row.implValVolatile != null && baselineWeeks > 0 ? row.implValVolatile / baselineWeeks : null;
    const implScore =
      implPerWeek != null
        ? Math.min(100, Math.round((implPerWeek / rules.impl_per_week_ceiling) * 100))
        : Math.min(85, Math.round(mrrScore * 0.85));

    const internalWeighted = Math.min(
      99,
      Math.max(1, Math.round(rules.weight_mrr * mrrScore + rules.weight_impl * implScore)),
    );

    for (const sys of row.systems) {
      // Correlação em 3 níveis
      let matched: HubProjectSnapshot | undefined;
      let matchMethod: "sales_order" | "cod_pn" | "fuzzy_name" | "unmatched" = "unmatched";

      if (row.salesOrderNumber > 0) {
        matched = projects.find(
          (p) => p.system_type === sys && Number(p.sales_order_number || 0) === row.salesOrderNumber,
        );
        if (matched) matchMethod = "sales_order";
      }

      if (!matched && row.codPn && !row.codPn.startsWith("ROW_")) {
        matched = projects.find((p) => {
          if (p.system_type !== sys) return false;
          const tPn = p.ticket_number ? codPnByTicket[p.ticket_number] : null;
          return tPn && tPn.toUpperCase() === row.codPn.toUpperCase();
        });
        if (matched) matchMethod = "cod_pn";
      }

      if (!matched && clientNorm.length >= 4) {
        matched = projects.find((p) => {
          if (p.system_type !== sys) return false;
          const pNorm = normalizeClientNameForMatch(p.client_name);
          return pNorm === clientNorm || (pNorm.length >= 6 && (pNorm.includes(clientNorm) || clientNorm.includes(pNorm)));
        });
        if (matched) matchMethod = "fuzzy_name";
      }

      // Divergências de cadastro
      const divergences: Array<{ type: string; detail: string }> = [];
      if (matched) {
        if (
          row.salesOrderNumber > 0 &&
          matched.sales_order_number &&
          Number(matched.sales_order_number) !== row.salesOrderNumber
        ) {
          divergences.push({
            type: "Nº Pedido",
            detail: `Planilha informa pedido ${row.salesOrderNumber}, mas o HUB registra ${matched.sales_order_number}.`,
          });
        }
        const hubPn = matched.ticket_number ? codPnByTicket[matched.ticket_number] : null;
        if (hubPn && row.codPn && !row.codPn.startsWith("ROW_") && hubPn.toUpperCase() !== row.codPn.toUpperCase()) {
          divergences.push({
            type: "Cód. PN",
            detail: `Planilha informa ${row.codPn}, mas o 0800/HUB registra ${hubPn}.`,
          });
        }
      } else if (row.salesOrderNumber > 0) {
        // Verifica se existe projeto com mesmo pedido em OUTRO sistema (ex.: Caçapava TN vs REG)
        const otherSys = projects.find(
          (p) => Number(p.sales_order_number || 0) === row.salesOrderNumber && !row.systems.includes(p.system_type as OrionSystemType),
        );
        if (otherSys) {
          divergences.push({
            type: "Sistema",
            detail: `Planilha lista "${sys}" no pedido ${row.salesOrderNumber}, mas no HUB consta "${otherSys.system_type}".`,
          });
        }
      }

      // Status na planilha
      let sheetStatus: CommercialSheetStatus = "pending";
      if (row.isYellow) sheetStatus = "awaiting_billing";
      else if (doNotPrioritize) sheetStatus = "do_not_prioritize";
      else if (deliveredOnlyPro && sys === "Orion PRO") sheetStatus = "partial_delivered";

      // Preservar acordo comercial existente no HUB ou marcado na planilha
      const entryKey = `${row.codPn}|${sys}|${row.salesOrderNumber}`;
      const existingAgreement = existingAgreements.get(entryKey);
      const isAgreement = Boolean(existingAgreement) || sheetPriorityMarked;
      const agreementReason =
        existingAgreement?.reason ||
        (sheetPriorityMarked ? `Prioridade indicada na planilha comercial (${row.priorityCol})` : null);

      // Classificação dos 5 Faróis Humanos (ZERO R$)
      let priorityLevel: CommercialPriorityLevel = "padrao";
      let internalRankOrder = 400;
      const priorityReasons: string[] = [];

      if (isAgreement) {
        priorityLevel = "acordo_comercial";
        internalRankOrder = 100;
        priorityReasons.push("Acordo Comercial negociado diretamente com o cliente");
      } else if (doNotPrioritize || (matched?.global_status === "blocked" && row.mrrVolatile < rules.alta_mrr_threshold)) {
        priorityLevel = "aguardar";
        internalRankOrder = 500;
        priorityReasons.push(
          doNotPrioritize
            ? 'Marcado como "não priorizar" na planilha comercial'
            : "Projeto pausado no HUB aguardando retomada",
        );
      } else if (row.mrrVolatile >= rules.maxima_mrr_threshold) {
        priorityLevel = "maxima";
        internalRankOrder = 299 - internalWeighted;
        priorityReasons.push("Altíssimo impacto no faturamento mensal e de implantação");
        if (implPerWeek != null && implPerWeek >= rules.impl_per_week_ceiling * 0.7) {
          priorityReasons.push("Alto volume de implantação para o porte do sistema");
        }
      } else if (row.mrrVolatile >= rules.alta_mrr_threshold) {
        priorityLevel = "alta";
        internalRankOrder = 399 - internalWeighted;
        priorityReasons.push("Impacto financeiro relevante no faturamento mensal");
      } else {
        priorityLevel = "padrao";
        internalRankOrder = 400;
        if (row.systems.length > 1) {
          priorityReasons.push("Combo multi-sistema normalizado pelo esforço — fila cronológica");
        }
        priorityReasons.push(
          row.saleDate
            ? `Fluxo cronológico pela Data de Venda (${row.saleDate.split("-").reverse().join("/")})`
            : "Fluxo cronológico padrão",
        );
      }

      // Provocações Operacionais + Radar de Conflitos
      const criticalityFlags: Array<{ level: "danger" | "warn"; text: string }> = [];
      if (!matched && sheetStatus === "pending") {
        criticalityFlags.push({
          level: "warn",
          text: `Pré-Projeto Comercial sem cadastro ativo em /projects no HUB (${sys}).`,
        });
      }
      for (const div of divergences) {
        criticalityFlags.push({ level: "warn", text: `Divergência (${div.type}): ${div.detail}` });
      }
      if (matched) {
        const legacyNorm = normalizeText(matched.legacy_system);
        if (
          ["acordo_comercial", "maxima", "alta"].includes(priorityLevel) &&
          /\b(viscon|argon|mam\s*cart)\b/.test(legacyNorm) &&
          matched.conversion_status !== "done"
        ) {
          criticalityFlags.push({
            level: "warn",
            text: `Gargalo de conversão: legado concorrente (${matched.legacy_system}) sem conversão concluída.`,
          });
        }
        if (matched.infra_status === "blocked" || matched.infra_status === "waiting_adjustment") {
          criticalityFlags.push({ level: "warn", text: "Infraestrutura bloqueada ou aguardando adequação." });
        }
        if (matched.adherence_status === "blocked" || matched.adherence_status === "waiting_adjustment") {
          criticalityFlags.push({ level: "warn", text: "Aderência bloqueada ou em adequação." });
        }

        // Radar de Conflitos de Agenda / Férias / Feriados
        const p1 = matched.implementation_phase1;
        if (p1?.responsible && p1?.startDate) {
          const resp = p1.responsible.trim();
          const sDate = p1.startDate.slice(0, 10);
          const eDate = (p1.endDate || p1.startDate).slice(0, 10);

          for (const other of projectIntervals) {
            if (other.projectId === matched.id) continue;
            if (other.responsible === resp && rangesOverlap(sDate, eDate, other.startDate, other.endDate)) {
              criticalityFlags.push({
                level: "danger",
                text: `Conflito de agenda (${resp}): sobrepõe ${other.clientName} (${other.startDate} a ${other.endDate}).`,
              });
              break;
            }
          }
          for (const vac of vacations) {
            if (vac.implantador_name === resp && rangesOverlap(sDate, eDate, vac.start_date, vac.end_date)) {
              criticalityFlags.push({
                level: "danger",
                text: `Conflito de férias (${resp}): sobrepõe período ${vac.start_date} a ${vac.end_date}.`,
              });
            }
          }
          for (const hol of HOLIDAYS) {
            if (rangesOverlap(sDate, eDate, hol.start, hol.end)) {
              criticalityFlags.push({
                level: "warn",
                text: `Feriado no período planejado: ${hol.label}.`,
              });
            }
          }
        }
      }

      entries.push({
        cod_pn: row.codPn,
        client_name_sheet: row.clientName,
        system_type: sys,
        sales_order_number_sheet: row.salesOrderNumber,
        contract_number: row.contractNumber,
        sale_date: row.saleDate,
        training_date_sheet: row.trainingDate,
        sheet_status: sheetStatus,
        partial_delivery_note: row.extraNote,
        matched_project_id: matched?.id ?? null,
        match_method: matchMethod,
        divergences,
        priority_level: priorityLevel,
        internal_rank_order: internalRankOrder,
        priority_reasons: priorityReasons,
        commercial_agreement: isAgreement,
        commercial_agreement_reason: agreementReason,
        criticality_flags: criticalityFlags,
      });
    }
  }

  // Assertiva final inviolável Zero-Storage Financeiro
  const serialized = JSON.stringify(entries);
  if (/R\$\s*\d/.test(serialized) || /"mrrVolatile"|"implValVolatile"/.test(serialized)) {
    throw new Error("Violação Zero-Storage Financeiro detectada antes da persistência.");
  }

  return { entries, rowsRead: volatileRows.length };
}
