import type { ProjectV2 } from "@/types/ProjectV2";
import { getSpecialtyForSystem } from "@/utils/projectSpecialty";
import {
  formatDateBr,
  formatPhoneBr,
  parseIsoDateLocal,
  toDateInputValue,
} from "./formatters";
import { getDefaultSituationTopics, getMovementPresetForSystem } from "./presets";
import { adaptLegacyDtcToDocument, hasSubstantialLegacyDtc } from "./legacyAdapter";
import type {
  DtcAccessCard,
  DtcAccessRow,
  DtcInstalledSystemItem,
  DtcLocalTeamMember,
  KnowledgeTransitionDocument,
} from "./types";

/** Retorna o próximo dia útil (segunda a sexta) após a data ISO fornecida. */
export function nextBusinessDayIso(isoDate: string): string {
  const base = parseIsoDateLocal(isoDate);
  if (!base) return "";
  const cursor = new Date(base.getTime());
  cursor.setDate(cursor.getDate() + 1);
  while (cursor.getDay() === 0 || cursor.getDay() === 6) {
    cursor.setDate(cursor.getDate() + 1);
  }
  return toDateInputValue(cursor);
}

/** Soma N dias úteis (segunda a sexta) à data ISO informada. */
export function addBusinessDaysIso(startIso: string, businessDays: number): string {
  const base = parseIsoDateLocal(startIso);
  if (!base) return "";
  const cursor = new Date(base.getTime());
  while (cursor.getDay() === 0 || cursor.getDay() === 6) {
    cursor.setDate(cursor.getDate() + 1);
  }
  let remaining = Math.max(0, Math.trunc(businessDays));
  while (remaining > 0) {
    cursor.setDate(cursor.getDate() + 1);
    if (cursor.getDay() !== 0 && cursor.getDay() !== 6) {
      remaining -= 1;
    }
  }
  return toDateInputValue(cursor);
}

/**
 * Calcula a janela de Pós-Implantação (10 dias úteis / 2 semanas completas)
 * a partir do último dia da implantação (ex.: sexta 13/11 -> segunda 16/11 até sexta 27/11).
 */
export function calculatePostImplantationWindow(
  implementationEndDate?: Date | string | null,
): { start: string; end: string } {
  const endIso = toDateInputValue(implementationEndDate);
  if (!endIso) return { start: "", end: "" };
  const start = nextBusinessDayIso(endIso);
  if (!start) return { start: "", end: "" };
  const end = addBusinessDaysIso(start, 9);
  return { start, end };
}

/** Deriva o texto de Key Users a partir dos colaboradores marcados na Equipe Local. */
export function deriveKeyUsersFromTeam(team: DtcLocalTeamMember[]): string {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const member of team) {
    if (!member.isKeyUser) continue;
    const clean = (member.name || "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(clean);
  }
  return names.join(", ");
}

/** Consolida equipe de apoio envolvida nas etapas do projeto, excluindo o implantador líder. */
export function extractSupportTeamFromProject(project: ProjectV2): string {
  const primaryLeader = (
    project.stages?.implementation?.phase1?.responsible ||
    project.responsibleImplementation ||
    project.projectLeader ||
    ""
  )
    .trim()
    .toLowerCase();

  const seen = new Set<string>();
  const names: string[] = [];

  const pushName = (raw?: string | null) => {
    const clean = (raw || "").trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (key === primaryLeader || seen.has(key)) return;
    seen.add(key);
    names.push(clean);
  };

  for (const item of project.stages?.implementation?.phase1?.additionalResponsibles || []) {
    pushName(item.responsible);
  }
  pushName(project.stages?.environment?.responsible);
  pushName(project.stages?.conversion?.responsible);
  pushName(project.stages?.conversion?.homologationResponsible);
  pushName(project.stages?.infra?.responsible);
  pushName(project.stages?.adherence?.responsible);
  pushName(project.stages?.modelosEditor?.responsible);
  pushName(project.stages?.post?.responsible);

  return names.join(" / ");
}

function makeRow(
  id: string,
  label: string,
  value: string,
  kind: DtcAccessRow["kind"] = "text",
  isSecret = false,
): DtcAccessRow {
  return { id, label, value, kind, isSecret };
}

function isSecretLabel(label: string): boolean {
  return /senha|pass|token|chave|secret/i.test(label || "");
}

/** Converte os dados da Etapa 4 (Preparação de Ambiente) em cards estruturados de acesso. */
export function extractAccessCardsFromProject(project: ProjectV2): DtcAccessCard[] {
  const env = project.stages?.environment;
  if (!env) return [];

  const cards: DtcAccessCard[] = [];

  // 1. Blocos múltiplos de servidores (osCredentials)
  if (Array.isArray(env.osCredentials) && env.osCredentials.length > 0) {
    env.osCredentials.forEach((cred, index) => {
      const rows: DtcAccessRow[] = [];
      if (cred.serverName) rows.push(makeRow(`${cred.id}-name`, "Nome", cred.serverName, "text"));
      if (cred.serverIp) rows.push(makeRow(`${cred.id}-ip`, "IP", cred.serverIp, "ip"));
      if (cred.osType) rows.push(makeRow(`${cred.id}-os`, "Sistema", cred.osType, "text"));
      if (cred.login) rows.push(makeRow(`${cred.id}-login`, "Usuário", cred.login, "text"));
      if (cred.password) rows.push(makeRow(`${cred.id}-pass`, "Senha", cred.password, "password", true));

      for (const extra of cred.fields || []) {
        if (!extra.label && !extra.value) continue;
        const secret = isSecretLabel(extra.label);
        const kind: DtcAccessRow["kind"] = secret
          ? "password"
          : /porta|port/i.test(extra.label)
            ? "port"
            : /\bip\b|host/i.test(extra.label)
              ? "ip"
              : "text";
        rows.push(makeRow(extra.id || `${cred.id}-${rows.length}`, extra.label || "Campo", extra.value || "", kind, secret));
      }

      if (rows.length > 0) {
        const defaultTitle = cred.osType
          ? `Servidor ${cred.osType}`
          : `Servidor ${index + 1}`;
        cards.push({
          id: `sync-os-${cred.id || index}`,
          title: (cred.title || "").trim() || defaultTitle,
          rows,
          source: "sync",
        });
      }
    });
  } else if (env.soLogin || env.soPassword || env.osType || env.osVersion) {
    // Fallback legado de SO único
    const rows: DtcAccessRow[] = [];
    if (env.osType || env.osVersion) {
      rows.push(makeRow("so-type", "Sistema", [env.osType, env.osVersion].filter(Boolean).join(" "), "text"));
    }
    if (env.soLogin) rows.push(makeRow("so-login", "Usuário", env.soLogin, "text"));
    if (env.soPassword) rows.push(makeRow("so-pass", "Senha", env.soPassword, "password", true));
    cards.push({
      id: "sync-os-legacy",
      title: env.osType ? `Servidor ${env.osType}` : "Servidor Principal",
      rows,
      source: "sync",
    });
  } else if (
    Array.isArray(project.stages?.infra?.servers) &&
    project.stages.infra.servers.length > 0
  ) {
    // Fallback inteligente da Etapa 1 (Infraestrutura) quando a Etapa 4 ainda não detalhou SO
    project.stages.infra.servers.forEach((srv, index) => {
      const rows: DtcAccessRow[] = [];
      if (srv.hostname) rows.push(makeRow(`infra-srv-${index}-host`, "Hostname", srv.hostname, "text"));
      if (srv.os) rows.push(makeRow(`infra-srv-${index}-os`, "Sistema", srv.os, "text"));
      if (srv.network) rows.push(makeRow(`infra-srv-${index}-net`, "Rede", srv.network, "text"));
      if (srv.backup) rows.push(makeRow(`infra-srv-${index}-bkp`, "Backup", srv.backup, "text"));
      if (rows.length > 0) {
        cards.push({
          id: `sync-infra-srv-${index}`,
          title: (srv.hostname || "").trim() || `Servidor ${index + 1} (Infra)`,
          rows,
          source: "sync",
        });
      }
    });
  }

  // 2. PostgreSQL
  if (
    env.postgresHost ||
    env.postgresUser ||
    env.postgresPassword ||
    env.postgresVersion ||
    env.postgresAccessData
  ) {
    const rows: DtcAccessRow[] = [];
    const rawHost = (env.postgresHost || "").trim();
    const hostPortMatch = rawHost.match(/^(.+?):(\d{2,5})$/);
    if (hostPortMatch) {
      rows.push(makeRow("pg-host", "Host / IP", hostPortMatch[1], "ip"));
      rows.push(makeRow("pg-port", "Porta", hostPortMatch[2], "port"));
    } else if (rawHost) {
      rows.push(makeRow("pg-host", "Host / IP", rawHost, "ip"));
    }
    if (env.postgresVersion) rows.push(makeRow("pg-ver", "Versão", env.postgresVersion, "text"));
    if (env.postgresUser) rows.push(makeRow("pg-user", "Usuário", env.postgresUser, "text"));
    if (env.postgresPassword) rows.push(makeRow("pg-pass", "Senha", env.postgresPassword, "password", true));
    if (env.postgresAccessData && !rawHost) {
      rows.push(makeRow("pg-extra", "Dados de Acesso", env.postgresAccessData, "text"));
    }
    cards.push({
      id: "sync-postgres",
      title: "PostgreSQL",
      rows,
      source: "sync",
    });
  }

  // 3. Acessos Remotos (AnyDesk / TeamViewer / RustDesk / VPN)
  if (Array.isArray(env.remoteAccessList) && env.remoteAccessList.length > 0) {
    env.remoteAccessList.forEach((remote, index) => {
      const rows: DtcAccessRow[] = [];
      if (remote.id) rows.push(makeRow(`remote-${index}-id`, "ID", remote.id, "text"));
      if (remote.password) {
        rows.push(makeRow(`remote-${index}-pass`, "Senha", remote.password, "password", true));
      }
      if (remote.vpnFiles && remote.vpnFiles.length > 0) {
        rows.push(
          makeRow(
            `remote-${index}-vpn`,
            "Arquivos VPN",
            remote.vpnFiles.map((f) => f.name).join(", "),
            "text",
          ),
        );
      }
      if (rows.length > 0) {
        cards.push({
          id: `sync-remote-${index}-${(remote.system || "acesso").toLowerCase()}`,
          title: remote.system || "Acesso Remoto",
          rows,
          source: "sync",
        });
      }
    });
  } else if (env.anydeskId || env.anydeskPassword) {
    const rows: DtcAccessRow[] = [];
    if (env.anydeskId) rows.push(makeRow("ad-id", "ID", env.anydeskId, "text"));
    if (env.anydeskPassword) rows.push(makeRow("ad-pass", "Senha", env.anydeskPassword, "password", true));
    cards.push({
      id: "sync-remote-anydesk-legacy",
      title: "AnyDesk",
      rows,
      source: "sync",
    });
  }

  return cards;
}

function buildConversionSummaryFromProject(project: ProjectV2): string {
  const parts: string[] = [];
  if (project.legacySystem) parts.push(project.legacySystem.trim());
  const conv = project.stages?.conversion;
  if (conv?.toolUsed) parts.push(`Conversor: ${conv.toolUsed.trim()}`);
  if (typeof conv?.recordCount === "number" && conv.recordCount > 0) {
    parts.push(`${conv.recordCount.toLocaleString("pt-BR")} registros`);
  }
  if (typeof conv?.dataVolumeGb === "number" && conv.dataVolumeGb > 0) {
    parts.push(`${conv.dataVolumeGb} GB`);
  }
  if (conv?.homologationStatus) {
    parts.push(`Homologação: ${conv.homologationStatus}`);
  }
  if (conv?.homologationDate) {
    parts.push(`Homologado em ${formatDateBr(toDateInputValue(conv.homologationDate))}`);
  }
  if (parts.length === 0 && conv?.status === "done") {
    parts.push("Conversão concluída");
  }
  return parts.join(" · ");
}

export interface DtcHubContextSummary {
  serventia: string;
  ticketNumber: string;
  systemType: string;
  implementerName: string;
  secondaryProducts: string[];
  phase2Period: string;
  hasAdherenceGap: boolean;
  adherenceDevTicket: string;
  adherenceGapDescription: string;
  infraSummary: string;
}

/** Consolida metadados somente-leitura das etapas do HUB para evitar campos duplicados na UI. */
export function extractHubContextSummary(project: ProjectV2): DtcHubContextSummary {
  const implementerName = (
    project.stages?.implementation?.phase1?.responsible ||
    project.responsibleImplementation ||
    project.projectLeader ||
    "Não definido"
  ).trim();

  const p2Start = toDateInputValue(project.stages?.implementation?.phase2?.startDate);
  const p2End = toDateInputValue(project.stages?.implementation?.phase2?.endDate);
  const phase2Period =
    p2Start && p2End
      ? `${formatDateBr(p2Start)} a ${formatDateBr(p2End)}`
      : p2Start
        ? formatDateBr(p2Start)
        : "";

  const infraParts: string[] = [];
  if (project.stages?.infra?.serverStatus) {
    infraParts.push(`Servidor: ${project.stages.infra.serverStatus}`);
  }
  if (
    typeof project.stages?.infra?.workstationsCount === "number" &&
    project.stages.infra.workstationsCount > 0
  ) {
    infraParts.push(`${project.stages.infra.workstationsCount} estações`);
  }

  return {
    serventia: (project.clientName || "").trim(),
    ticketNumber: (project.ticketNumber || "").trim(),
    systemType: (project.systemType || "Sistema").trim(),
    implementerName,
    secondaryProducts: Array.isArray(project.secondaryProductsNames)
      ? project.secondaryProductsNames.filter(Boolean)
      : [],
    phase2Period,
    hasAdherenceGap: Boolean(project.stages?.adherence?.hasProductGap),
    adherenceDevTicket: (project.stages?.adherence?.devTicket || "").trim(),
    adherenceGapDescription: (project.stages?.adherence?.gapDescription || "").trim(),
    infraSummary: infraParts.join(" · "),
  };
}

function resolveDeliveryDateIso(project: ProjectV2): string {
  return toDateInputValue(
    project.stages?.implementation?.phase1?.endDate ||
      project.stages?.implementation?.endDate ||
      project.endDateActual,
  );
}

function resolvePhase1StartIso(project: ProjectV2): string {
  return toDateInputValue(
    project.stages?.implementation?.phase1?.startDate ||
      project.stages?.implementation?.startDate ||
      project.startDateActual,
  );
}

/** Constrói o documento inicial do DTC maximizando o aproveitamento dos dados já existentes no HUB. */
export function buildInitialTransitionDocument(project: ProjectV2): KnowledgeTransitionDocument {
  const deliveryDate = resolveDeliveryDateIso(project);
  const phase1Start = resolvePhase1StartIso(project);

  const existingPostStart = toDateInputValue(project.stages?.post?.startDate);
  const existingPostEnd = toDateInputValue(
    project.stages?.post?.endDate || project.stages?.post?.supportEndDate,
  );
  const calculatedPost = calculatePostImplantationWindow(deliveryDate);

  const postStartDate = existingPostStart || calculatedPost.start;
  const postEndDate =
    existingPostEnd ||
    (postStartDate ? addBusinessDaysIso(postStartDate, 9) : calculatedPost.end);

  const defaultSubmodule =
    (project.specialty || "").trim() || getSpecialtyForSystem(project.systemType) || "";

  const installedSystems: DtcInstalledSystemItem[] = [];
  if (project.systemType) {
    installedSystems.push({
      name: project.systemType,
      version: (project.stages?.environment?.version || "").trim() || undefined,
    });
  }
  for (const sec of project.secondaryProductsNames || []) {
    if (sec && !installedSystems.some((s) => s.name.toLowerCase() === sec.toLowerCase())) {
      installedSystems.push({ name: sec });
    }
  }

  const base: KnowledgeTransitionDocument = {
    submodule: defaultSubmodule,
    installedVersion: (project.stages?.environment?.version || "").trim(),
    installedSystems,
    deliveryDate,
    supportTeam: extractSupportTeamFromProject(project),
    conversionSummary: buildConversionSummaryFromProject(project),
    postStartDate,
    postEndDate,
    // Dados do Cliente: aproveita se porventura existir no HUB; caso contrário preenchimento manual
    clientOficial: (
      project.clientPrimaryContact ||
      project.stages?.infra?.clientResponsible ||
      ""
    ).trim(),
    clientResponsible: (project.clientPrimaryContact || "").trim() || undefined,
    clientResponsiblePhone: "",
    clientPhone: formatPhoneBr(project.clientPhone || ""),
    clientEmail: (project.clientEmail || "").trim(),
    accessCards: extractAccessCardsFromProject(project),
    situationTopics: getDefaultSituationTopics(),
    dailyLogs: [],
    movementsPeriodStart: phase1Start,
    movementsPeriodEnd: deliveryDate,
    movementsMetrics: getMovementPresetForSystem(project.systemType),
    movementsNotes: "",
    localTeam: [],
    positivePoints: [],
    operationalGains: [],
    pendingItems: [],
    improvementSuggestions: [],
    pendingTickets: [],
    clientSatisfactionScore: undefined,
    finalConsiderations: "",
    customSections: [],
    overriddenFields: [],
    lastSyncedAt: new Date().toISOString(),
  };

  if (hasSubstantialLegacyDtc(project.customFields?.dtc)) {
    return adaptLegacyDtcToDocument(project.customFields.dtc, project, base);
  }

  return base;
}

/**
 * Garante compatibilidade ao ler documentos salvos anteriormente ou com campos parciais.
 */
export function normalizeTransitionDocument(
  raw: Partial<KnowledgeTransitionDocument> | null | undefined,
  project: ProjectV2,
): KnowledgeTransitionDocument {
  const base = buildInitialTransitionDocument(project);
  if (!raw) return base;

  return {
    ...base,
    ...raw,
    clientPhone: formatPhoneBr(raw.clientPhone ?? ""),
    clientResponsiblePhone: formatPhoneBr(raw.clientResponsiblePhone ?? ""),
    installedSystems: Array.isArray(raw.installedSystems)
      ? raw.installedSystems
      : base.installedSystems,
    accessCards: Array.isArray(raw.accessCards) ? raw.accessCards : base.accessCards,
    situationTopics:
      Array.isArray(raw.situationTopics) && raw.situationTopics.length > 0
        ? raw.situationTopics
        : base.situationTopics,
    dailyLogs: Array.isArray(raw.dailyLogs) ? raw.dailyLogs : [],
    movementsMetrics:
      Array.isArray(raw.movementsMetrics) && raw.movementsMetrics.length > 0
        ? raw.movementsMetrics
        : base.movementsMetrics,
    localTeam: Array.isArray(raw.localTeam)
      ? raw.localTeam.map((m) => ({
          ...m,
          phone: m.phone ? formatPhoneBr(m.phone) : m.phone,
        }))
      : [],
    positivePoints: Array.isArray(raw.positivePoints) ? raw.positivePoints : [],
    operationalGains: Array.isArray(raw.operationalGains) ? raw.operationalGains : [],
    pendingItems: Array.isArray(raw.pendingItems) ? raw.pendingItems : [],
    improvementSuggestions: Array.isArray(raw.improvementSuggestions)
      ? raw.improvementSuggestions
      : [],
    pendingTickets: Array.isArray(raw.pendingTickets) ? raw.pendingTickets : [],
    customSections: Array.isArray(raw.customSections) ? raw.customSections : [],
    overriddenFields: Array.isArray(raw.overriddenFields) ? raw.overriddenFields : [],
  };
}

/**
 * Ressincroniza campos derivados do HUB sem sobrescrever campos alterados manualmente
 * (presentes em `overriddenFields`) nem apagar cards manuais de acesso.
 */
export function mergeHubSyncIntoDocument(
  current: KnowledgeTransitionDocument,
  project: ProjectV2,
): { next: KnowledgeTransitionDocument; updatedCount: number } {
  const fresh = buildInitialTransitionDocument(project);
  const overridden = new Set(current.overriddenFields || []);
  let updatedCount = 0;

  const next: KnowledgeTransitionDocument = {
    ...current,
    lastSyncedAt: new Date().toISOString(),
  };

  const syncScalars: Array<keyof KnowledgeTransitionDocument> = [
    "installedVersion",
    "deliveryDate",
    "supportTeam",
    "conversionSummary",
    "postStartDate",
    "postEndDate",
    "movementsPeriodStart",
    "movementsPeriodEnd",
  ];

  for (const field of syncScalars) {
    if (overridden.has(field)) continue;
    const incoming = fresh[field];
    if (typeof incoming === "string" && incoming && incoming !== current[field]) {
      (next[field] as string) = incoming;
      updatedCount += 1;
    }
  }

  // Mescla cards de acesso da Etapa 4 sem apagar edições manuais
  const existingCards = [...(current.accessCards || [])];
  const existingById = new Map(existingCards.map((c, idx) => [c.id, idx]));

  for (const freshCard of fresh.accessCards) {
    if (overridden.has(`access:${freshCard.id}`)) continue;
    const idx = existingById.get(freshCard.id);
    if (idx === undefined) {
      existingCards.push(freshCard);
      updatedCount += 1;
    } else if (JSON.stringify(existingCards[idx].rows) !== JSON.stringify(freshCard.rows)) {
      existingCards[idx] = freshCard;
      updatedCount += 1;
    }
  }
  next.accessCards = existingCards;

  return { next, updatedCount };
}
