import { plainTextToLexicalJson, richTextToPlainText } from "@/lib/lexical";
import type { ProjectV2 } from "@/types/ProjectV2";
import { formatPhoneBr } from "./formatters";
import type {
  DtcAccessCard,
  DtcAccessRow,
  DtcDailyLogItem,
  DtcImprovementSuggestion,
  DtcInstalledSystemItem,
  DtcLocalTeamMember,
  DtcOperationalGain,
  DtcPendingItem,
  DtcSupportTicket,
  KnowledgeTransitionDocument,
} from "./types";

export interface LegacyDtcKeyUser {
  name: string;
  phone?: string;
}

export interface LegacyDtcRemoteAccess {
  system?: string;
  id?: string;
  password?: string;
}

export interface LegacyDtcEmployee {
  name?: string;
  department?: string;
  role?: string;
}

export interface LegacyDtcLogItem {
  date?: string;
  description?: string;
}

export interface LegacyDtcGainItem {
  title?: string;
  product?: string;
  department?: string;
  description?: string;
}

export interface LegacyDtcPendingItem {
  title?: string;
  status?: string;
  department?: string;
  assignedTo?: string;
  product?: string;
  description?: string;
}

export interface LegacyDtcSuggestionItem {
  title?: string;
  status?: string;
  department?: string;
  assignedTo?: string;
  product?: string;
  description?: string;
}

export interface LegacyDtcTicket {
  number?: string;
  description?: string;
  status?: "open" | "in_progress" | "closed" | string;
}

export interface LegacyDtcData {
  responsible?: string;
  analystResponsible?: string;
  serventia?: string;
  oficial?: string;
  clientResponsible?: string;
  clientResponsiblePhone?: string;
  keyUsers?: string;
  keyUsersList?: LegacyDtcKeyUser[];
  clientPhone?: string;
  clientEmail?: string;
  systemsInstalled?: string;
  systemVersions?: string;
  systemVersionsList?: Record<string, string>;
  postgresVersion?: string;
  postgresAccessData?: string;
  postgresHost?: string;
  postgresUser?: string;
  postgresPassword?: string;
  hadConversion?: boolean;
  convertedData?: string;
  remoteAccessData?: string;
  remoteAccessList?: LegacyDtcRemoteAccess[];
  supportCallNumber?: string;
  implantationProcess?: string;
  implantationProcessLogs?: LegacyDtcLogItem[];
  implantationGainsList?: LegacyDtcGainItem[];
  implantationPendingList?: LegacyDtcPendingItem[];
  implantationSuggestionsList?: LegacyDtcSuggestionItem[];
  clientSatisfactionScore?: number;
  postImplantationProcess?: string;
  employees?: string;
  employeesList?: LegacyDtcEmployee[];
  finalConsiderations?: string;
  tickets?: LegacyDtcTicket[];
  status?: "draft" | "submitted" | "approved" | string;
  submittedAt?: string;
  submittedBy?: string;
  approvedAt?: string;
  approvedBy?: string;
  soLogin?: string;
  soPassword?: string;
  osType?: string;
  osVersion?: string;
}

function hasRichTextContent(val?: string | null): boolean {
  if (!val || !val.trim()) return false;
  return richTextToPlainText(val).trim().length > 0;
}

/**
 * Indica se o objeto legado em `project.customFields.dtc` possui dados reais preenchidos
 * (diferenciando de aberturas acidentais que só salvaram os valores padrão).
 */
export function hasSubstantialLegacyDtc(raw: unknown): raw is LegacyDtcData {
  if (!raw || typeof raw !== "object") return false;
  const legacy = raw as LegacyDtcData;

  if (hasRichTextContent(legacy.implantationProcess)) return true;
  if (hasRichTextContent(legacy.finalConsiderations)) return true;
  if (hasRichTextContent(legacy.postImplantationProcess)) return true;
  if ((legacy.convertedData || "").trim().length > 0) return true;
  if (typeof legacy.clientSatisfactionScore === "number" && legacy.clientSatisfactionScore > 0) {
    return true;
  }

  if (
    Array.isArray(legacy.implantationGainsList) &&
    legacy.implantationGainsList.some((g) => (g?.title || "").trim() || hasRichTextContent(g?.description))
  ) {
    return true;
  }
  if (
    Array.isArray(legacy.implantationPendingList) &&
    legacy.implantationPendingList.some((p) => (p?.title || "").trim() || hasRichTextContent(p?.description))
  ) {
    return true;
  }
  if (
    Array.isArray(legacy.implantationSuggestionsList) &&
    legacy.implantationSuggestionsList.some((s) => (s?.title || "").trim() || hasRichTextContent(s?.description))
  ) {
    return true;
  }
  if (
    Array.isArray(legacy.tickets) &&
    legacy.tickets.some((t) => (t?.number || "").trim() || (t?.description || "").trim())
  ) {
    return true;
  }
  if (
    Array.isArray(legacy.keyUsersList) &&
    legacy.keyUsersList.some((k) => (k?.name || "").trim())
  ) {
    return true;
  }
  if (
    Array.isArray(legacy.employeesList) &&
    legacy.employeesList.some((e) => (e?.name || "").trim())
  ) {
    return true;
  }
  if (
    Array.isArray(legacy.implantationProcessLogs) &&
    legacy.implantationProcessLogs.some((l) => (l?.description || "").trim())
  ) {
    return true;
  }

  return false;
}

function normalizePersonKey(name: string): string {
  return (name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/^(dr\.?|dra\.?|sr\.?|sra\.?)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseInstalledSystems(
  legacy: LegacyDtcData,
  project: ProjectV2,
): DtcInstalledSystemItem[] {
  const versionsMap = legacy.systemVersionsList || {};
  const fromStr = (legacy.systemsInstalled || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const names = fromStr.length > 0 ? fromStr : [project.systemType].filter(Boolean);
  const seen = new Set<string>();
  const result: DtcInstalledSystemItem[] = [];

  for (const name of names) {
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      name,
      version: (versionsMap[name] || "").trim() || undefined,
    });
  }

  return result;
}

function mergeLegacyAccessCards(
  existingCards: DtcAccessCard[],
  legacy: LegacyDtcData,
): DtcAccessCard[] {
  const cards = [...existingCards];
  const hasOsCard = cards.some(
    (c) =>
      c.id.startsWith("sync-os") ||
      c.id.startsWith("legacy-os") ||
      /servidor|linux|windows/i.test(c.title),
  );
  const hasPgCard = cards.some(
    (c) => c.id.includes("postgres") || /postgres/i.test(c.title),
  );

  if (!hasOsCard && (legacy.osType || legacy.osVersion || legacy.soLogin || legacy.soPassword)) {
    const rows: DtcAccessRow[] = [];
    if (legacy.osType || legacy.osVersion) {
      rows.push({
        id: "legacy-os-type",
        label: "Sistema",
        value: [legacy.osType, legacy.osVersion].filter(Boolean).join(" "),
        kind: "text",
      });
    }
    if (legacy.soLogin) {
      rows.push({ id: "legacy-os-login", label: "Usuário", value: legacy.soLogin, kind: "text" });
    }
    if (legacy.soPassword) {
      rows.push({
        id: "legacy-os-pass",
        label: "Senha",
        value: legacy.soPassword,
        kind: "password",
        isSecret: true,
      });
    }
    if (rows.length > 0) {
      cards.push({
        id: "legacy-os",
        title: legacy.osType ? `Servidor ${legacy.osType}` : "Servidor Principal",
        rows,
        source: "manual",
      });
    }
  }

  if (
    !hasPgCard &&
    (legacy.postgresHost ||
      legacy.postgresVersion ||
      legacy.postgresUser ||
      legacy.postgresPassword ||
      legacy.postgresAccessData)
  ) {
    const rows: DtcAccessRow[] = [];
    const rawHost = (legacy.postgresHost || "").trim();
    const hostPortMatch = rawHost.match(/^(.+?):(\d{2,5})$/);
    if (hostPortMatch) {
      rows.push({ id: "legacy-pg-host", label: "Host / IP", value: hostPortMatch[1], kind: "ip" });
      rows.push({ id: "legacy-pg-port", label: "Porta", value: hostPortMatch[2], kind: "port" });
    } else if (rawHost) {
      rows.push({ id: "legacy-pg-host", label: "Host / IP", value: rawHost, kind: "ip" });
    }
    if (legacy.postgresVersion) {
      rows.push({
        id: "legacy-pg-ver",
        label: "Versão",
        value: legacy.postgresVersion,
        kind: "text",
      });
    }
    if (legacy.postgresUser) {
      rows.push({
        id: "legacy-pg-user",
        label: "Usuário",
        value: legacy.postgresUser,
        kind: "text",
      });
    }
    if (legacy.postgresPassword) {
      rows.push({
        id: "legacy-pg-pass",
        label: "Senha",
        value: legacy.postgresPassword,
        kind: "password",
        isSecret: true,
      });
    }
    if (legacy.postgresAccessData && !rawHost) {
      rows.push({
        id: "legacy-pg-extra",
        label: "Dados de Acesso",
        value: legacy.postgresAccessData,
        kind: "text",
      });
    }
    if (rows.length > 0) {
      cards.push({
        id: "legacy-postgres",
        title: "PostgreSQL",
        rows,
        source: "manual",
      });
    }
  }

  const hasRemoteCard = cards.some((c) => c.id.includes("remote") || /anydesk|teamviewer|rustdesk/i.test(c.title));
  if (!hasRemoteCard && Array.isArray(legacy.remoteAccessList) && legacy.remoteAccessList.length > 0) {
    legacy.remoteAccessList.forEach((remote, idx) => {
      const rows: DtcAccessRow[] = [];
      if (remote.id) {
        rows.push({ id: `legacy-rem-${idx}-id`, label: "ID", value: remote.id, kind: "text" });
      }
      if (remote.password) {
        rows.push({
          id: `legacy-rem-${idx}-pass`,
          label: "Senha",
          value: remote.password,
          kind: "password",
          isSecret: true,
        });
      }
      if (rows.length > 0) {
        cards.push({
          id: `legacy-remote-${idx}`,
          title: remote.system || "Acesso Remoto",
          rows,
          source: "manual",
        });
      }
    });
  }

  return cards;
}

function mergeLegacyTeam(legacy: LegacyDtcData): DtcLocalTeamMember[] {
  const byKey = new Map<string, DtcLocalTeamMember>();
  const orderedKeys: string[] = [];

  for (const emp of legacy.employeesList || []) {
    const name = (emp?.name || "").trim();
    if (!name) continue;
    const key = normalizePersonKey(name);
    if (!key) continue;
    if (!byKey.has(key)) {
      orderedKeys.push(key);
      byKey.set(key, {
        id: `legacy-team-${orderedKeys.length}`,
        name,
        role: (emp.role || "").trim() || "Equipe Local",
        department: (emp.department || "").trim() || undefined,
        isKeyUser: false,
        description: "",
      });
    }
  }

  for (const ku of legacy.keyUsersList || []) {
    const name = (ku?.name || "").trim();
    if (!name) continue;
    const key = normalizePersonKey(name);
    if (!key) continue;
    const formattedPhone = formatPhoneBr(ku.phone || "");
    const existing = byKey.get(key);
    if (existing) {
      existing.isKeyUser = true;
      if (formattedPhone && !existing.phone) existing.phone = formattedPhone;
    } else {
      orderedKeys.push(key);
      byKey.set(key, {
        id: `legacy-team-${orderedKeys.length}`,
        name,
        role: "Key User",
        phone: formattedPhone || undefined,
        isKeyUser: true,
        description: "",
      });
    }
  }

  return orderedKeys.map((k) => byKey.get(k)!);
}

/**
 * Converte um DTC legado (armazenado em `projects.custom_fields.dtc`) para o modelo unificado
 * `KnowledgeTransitionDocument`, preservando 100% do conteúdo sem duplicar registros.
 */
export function adaptLegacyDtcToDocument(
  legacy: LegacyDtcData,
  project: ProjectV2,
  base: KnowledgeTransitionDocument,
): KnowledgeTransitionDocument {
  const installedSystems = parseInstalledSystems(legacy, project);
  const primaryVersion =
    (legacy.systemVersionsList && project.systemType && legacy.systemVersionsList[project.systemType]) ||
    installedSystems.find((s) => s.version)?.version ||
    (legacy.systemVersions || "").trim();

  const installedVersion = base.installedVersion || primaryVersion || "";

  let conversionSummary = base.conversionSummary;
  const convertedData = (legacy.convertedData || "").trim();
  if (legacy.hadConversion && convertedData) {
    conversionSummary = conversionSummary
      ? `${conversionSummary} · Dados: ${convertedData}`
      : convertedData;
  }

  const situationTopics = base.situationTopics.map((topic) => {
    if (topic.id === "sit-conversao" && legacy.hadConversion && convertedData) {
      return { ...topic, content: plainTextToLexicalJson(`Dados convertidos: ${convertedData}`) };
    }
    if (topic.id === "sit-implantacao" && hasRichTextContent(legacy.implantationProcess)) {
      return { ...topic, content: legacy.implantationProcess! };
    }
    if (topic.id === "sit-observacoes" && hasRichTextContent(legacy.postImplantationProcess)) {
      return { ...topic, content: legacy.postImplantationProcess! };
    }
    return topic;
  });

  const dailyLogs: DtcDailyLogItem[] = (legacy.implantationProcessLogs || [])
    .filter((l) => (l?.description || "").trim().length > 0)
    .map((l, idx) => ({
      id: `legacy-log-${idx + 1}`,
      date: (l.date || "").trim(),
      description: (l.description || "").trim(),
    }));

  const operationalGains: DtcOperationalGain[] = (legacy.implantationGainsList || [])
    .filter((g) => (g?.title || "").trim() || hasRichTextContent(g?.description))
    .map((g, idx) => ({
      id: `legacy-gain-${idx + 1}`,
      title: (g.title || "").trim(),
      product: (g.product || "").trim() || undefined,
      department: (g.department || "").trim() || undefined,
      description: g.description || "",
    }));

  const pendingItems: DtcPendingItem[] = (legacy.implantationPendingList || [])
    .filter((p) => (p?.title || "").trim() || hasRichTextContent(p?.description))
    .map((p, idx) => ({
      id: `legacy-pend-${idx + 1}`,
      title: (p.title || "").trim(),
      status: (p.status || "").trim() || "Pendente",
      product: (p.product || "").trim() || undefined,
      department: (p.department || "").trim() || undefined,
      assignedTo: (p.assignedTo || "").trim() || undefined,
      description: p.description || "",
    }));

  const improvementSuggestions: DtcImprovementSuggestion[] = (
    legacy.implantationSuggestionsList || []
  )
    .filter((s) => (s?.title || "").trim() || hasRichTextContent(s?.description))
    .map((s, idx) => ({
      id: `legacy-sugg-${idx + 1}`,
      title: (s.title || "").trim(),
      status: (s.status || "").trim() || "Pendente",
      product: (s.product || "").trim() || undefined,
      department: (s.department || "").trim() || undefined,
      assignedTo: (s.assignedTo || "").trim() || undefined,
      description: s.description || "",
    }));

  const pendingTickets: DtcSupportTicket[] = (legacy.tickets || [])
    .filter((t) => (t?.number || "").trim() || (t?.description || "").trim())
    .map((t, idx) => ({
      id: `legacy-ticket-${idx + 1}`,
      number: (t.number || "").trim(),
      description: (t.description || "").trim(),
      status:
        t.status === "in_progress" || t.status === "closed" ? t.status : "open",
    }));

  const overridden = new Set(base.overriddenFields || []);
  if (installedVersion) overridden.add("installedVersion");
  if (conversionSummary) overridden.add("conversionSummary");

  return {
    ...base,
    installedVersion,
    installedSystems,
    conversionSummary,
    clientOficial: (legacy.oficial || "").trim() || base.clientOficial,
    clientResponsible: (legacy.clientResponsible || "").trim() || undefined,
    clientResponsiblePhone:
      formatPhoneBr(legacy.clientResponsiblePhone || "") || undefined,
    clientPhone: formatPhoneBr(legacy.clientPhone || "") || base.clientPhone,
    clientEmail: (legacy.clientEmail || "").trim() || base.clientEmail,
    accessCards: mergeLegacyAccessCards(base.accessCards, legacy),
    situationTopics,
    dailyLogs,
    localTeam: mergeLegacyTeam(legacy),
    operationalGains,
    pendingItems,
    improvementSuggestions,
    pendingTickets,
    clientSatisfactionScore:
      typeof legacy.clientSatisfactionScore === "number" &&
      legacy.clientSatisfactionScore > 0
        ? legacy.clientSatisfactionScore
        : undefined,
    finalConsiderations: hasRichTextContent(legacy.finalConsiderations)
      ? legacy.finalConsiderations!
      : base.finalConsiderations,
    overriddenFields: Array.from(overridden),
  };
}
