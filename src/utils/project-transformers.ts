import { supabase } from "@/integrations/supabase/client";
import {
  ProjectV2,
  ProjectUpdate,
  StageStatus,
  InfraStageV2,
  AdherenceStageV2,
  EnvironmentStageV2,
  ConversionStageV2,
  ModelosEditorStageV2,
  ImplementationStageV2,
  PostStageV2,
  RichContent,
  ContentBlock,
  AuditEntry
} from "@/types/ProjectV2";
import { normalizeSpecialty, normalizeSystemType, getSpecialtyForSystem } from "./projectSpecialty";
import { sanitizeOrionAdminConfig } from "@/lib/secondary-products";

export function calculateHealthScore(row: Record<string, unknown>): "ok" | "warning" | "critical" {
  const now = new Date();
  const lastUpdate = row.updated_at ? new Date(row.updated_at as string) : new Date();
  const diffDays = (now.getTime() - lastUpdate.getTime()) / (1000 * 3600 * 24);

  if (row.global_status === "done") return "ok";
  if (diffDays > 7) return "critical";
  if (diffDays > 3) return "warning";
  return "ok";
}

function normalizeImplementationPhaseFromDb(rawPhase: unknown): ImplementationStageV2['phase1'] | undefined {
  if (!rawPhase || typeof rawPhase !== 'object') return undefined;
  const normalized = { ...(rawPhase as Record<string, any>) };

  normalized.startDate = parseDbDateValue(normalized.startDate);
  normalized.endDate = parseDbDateValue(normalized.endDate);

  if (normalized.confirmedAt !== undefined && normalized.confirmedAt !== null && normalized.confirmedAt !== '') {
    if (normalized.confirmedAt instanceof Date) {
      if (isNaN(normalized.confirmedAt.getTime())) {
        normalized.confirmedAt = undefined;
      }
    } else if (typeof normalized.confirmedAt === 'string') {
      const parsedConfirmed = new Date(normalized.confirmedAt);
      normalized.confirmedAt = isNaN(parsedConfirmed.getTime())
        ? undefined
        : normalized.confirmedAt;
    } else {
      const parsedConfirmed = new Date(normalized.confirmedAt);
      normalized.confirmedAt = isNaN(parsedConfirmed.getTime())
        ? undefined
        : parsedConfirmed.toISOString();
    }
  } else if (normalized.confirmedAt === '' || normalized.confirmedAt === null) {
    normalized.confirmedAt = undefined;
  }

  if (Array.isArray(normalized.additionalResponsibles)) {
    normalized.additionalResponsibles = normalized.additionalResponsibles.map((item: any) => ({
      ...item,
      startDate: parseDbDateValue(item?.startDate),
      endDate: parseDbDateValue(item?.endDate),
    }));
  }

  return normalized as ImplementationStageV2['phase1'];
}

function parseDbDateValue(raw: unknown): Date | undefined {
  if (!raw) return undefined;
  if (raw instanceof Date) return isNaN(raw.getTime()) ? undefined : raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return new Date(`${trimmed}T12:00:00.000Z`);
    }
    const parsed = new Date(trimmed);
    return isNaN(parsed.getTime()) ? undefined : parsed;
  }
  return undefined;
}

// Transform DB row to Project V3 interface
export function transformToProjectV3(row: Record<string, unknown>): ProjectV2 {
  // Helper to create a basic stage
  // We need to cast to specific stage types because createStage is generic
  const createStage = <T extends { status: StageStatus }>(prefix: string): T => {
    const stage = {
      status: (row[`${prefix}_status`] as StageStatus) || 'todo',
      responsible: (row[`${prefix}_responsible`] as string) || '',
      startDate: parseDbDateValue(row[`${prefix}_start_date`]),
      endDate: parseDbDateValue(row[`${prefix}_end_date`]),
      observations: (row[`${prefix}_observations`] as string) || '',
      // Spread other specific fields
      ...Object.keys(row).reduce((acc, key) => {
        if (key.startsWith(prefix + '_') &&
          key !== `${prefix}_status` &&
          key !== `${prefix}_responsible` &&
          key !== `${prefix}_start_date` &&
          key !== `${prefix}_end_date` &&
          key !== `${prefix}_observations`) {
          // Convert snake_case to camelCase for the property name
          const propName = key.replace(prefix + '_', '').replace(/_([a-z])/g, (g) => g[1].toUpperCase());
          acc[propName] = row[key];
        }
        return acc;
      }, {} as Record<string, unknown>)
    };
    return stage as unknown as T;
  };

  // Mock Rich Content if not present
  let notesData: { blocks: ContentBlock[], id?: string } | undefined;

  if (typeof row.notes === 'string') {
    try {
      notesData = JSON.parse(row.notes);
    } catch (e) {
      console.error("Error parsing project notes:", e);
      notesData = undefined;
    }
  } else {
    notesData = row.notes as { blocks: ContentBlock[], id?: string } | undefined;
  }

  const notes: RichContent = {
    id: notesData?.id || crypto.randomUUID(),
    projectId: row.id as string,
    blocks: notesData?.blocks ? notesData.blocks : [
      { id: '1', type: 'paragraph', content: (row.description as string) || '' }
    ],
    lastEditedBy: (row.last_update_by as string) || 'Sistema',
    lastEditedAt: row.updated_at ? new Date(row.updated_at as string) : new Date()
  };

  // Map timeline events to AuditEntry
  // Timeline events are no longer fetched in the main query for performance
  // They should be fetched separately using useTimelineEvents hook when needed
  const auditLog: AuditEntry[] = [];

  return {
    id: row.id as string,
    clientName: row.client_name as string,
    ticketNumber: row.ticket_number as string,
    systemType: normalizeSystemType(row.system_type as string),
    implantationType: (row.implantation_type as ProjectV2['implantationType']) || "new",
    projectType: (row.project_type as ProjectV2['projectType']) || "new",

    // New fields
    opNumber: row.op_number as number | undefined,
    salesOrderNumber: row.sales_order_number as number | undefined,
    soldHours: row.sold_hours as number | undefined,
    workHours: row.work_hours as number | undefined,
    legacySystem: row.legacy_system as string | undefined,
    specialty: normalizeSpecialty(row.specialty as string | undefined) || getSpecialtyForSystem(row.system_type as string) || undefined,
    products: (row.products as string[]) || [],

    healthScore: calculateHealthScore(row),
    globalStatus: (row.global_status as ProjectV2['globalStatus']) || "in-progress",
    overallProgress: (row.overall_progress as number) || 0,

    projectLeader: (row.project_leader as string) || '',
    clientPrimaryContact: (row.client_primary_contact as string) || '',
    clientEmail: row.client_email as string,
    clientPhone: row.client_phone as string,
    responsibleInfra: (row.infra_responsible as string) || '',
    responsibleAdherence: (row.adherence_responsible as string) || '',
    responsibleConversion: (row.conversion_responsible as string) || '',
    responsibleImplementation: (row.implementation_responsible as string) || '',
    responsiblePost: (row.post_responsible as string) || '',
    responsibleEnvironment: (row.environment_responsible as string) || '',

    startDateActual: row.start_date_actual ? new Date(row.start_date_actual as string) : undefined,
    endDateActual: row.end_date_actual ? new Date(row.end_date_actual as string) : undefined,
    createdAt: new Date(row.created_at as string),
    lastUpdatedAt: new Date(row.updated_at as string),
    lastUpdatedBy: (row.last_update_by as string) || 'Sistema',
    infraDispatchedAt: (row as any).infra_dispatched_at
      ? new Date((row as any).infra_dispatched_at as string)
      : undefined,
    infraDispatchDone: Boolean((row as any).infra_dispatch_done),
    infraDispatchedBy: (row as any).infra_dispatched_by as string | undefined,
    adherenceDispatchedAt: (row as any).adherence_dispatched_at
      ? new Date((row as any).adherence_dispatched_at as string)
      : undefined,
    adherenceDispatchDone: Boolean((row as any).adherence_dispatch_done),
    adherenceDispatchedBy: (row as any).adherence_dispatched_by as string | undefined,
    environmentDispatchedAt: (row as any).environment_dispatched_at
      ? new Date((row as any).environment_dispatched_at as string)
      : undefined,
    environmentDispatchDone: Boolean((row as any).environment_dispatch_done),
    environmentDispatchedBy: (row as any).environment_dispatched_by as string | undefined,
    conversionDispatchedAt: (row as any).conversion_dispatched_at
      ? new Date((row as any).conversion_dispatched_at as string)
      : undefined,
    conversionDispatchDone: Boolean((row as any).conversion_dispatch_done),
    conversionDispatchedBy: (row as any).conversion_dispatched_by as string | undefined,

    stages: {
      infra: {
        ...createStage<InfraStageV2>('infra'),
        infraDispatchedAt: (row as any).infra_dispatched_at
          ? new Date((row as any).infra_dispatched_at as string)
          : undefined,
        infraDispatchDone: Boolean((row as any).infra_dispatch_done),
        infraDispatchedBy: (row as any).infra_dispatched_by as string | undefined,
      },
      adherence: {
        ...createStage<AdherenceStageV2>('adherence'),
        devEstimatedDate: parseDbDateValue(row.adherence_dev_estimated_date),
        adherenceDispatchedAt: (row as any).adherence_dispatched_at
          ? new Date((row as any).adherence_dispatched_at as string)
          : undefined,
        adherenceDispatchDone: Boolean((row as any).adherence_dispatch_done),
        adherenceDispatchedBy: (row as any).adherence_dispatched_by as string | undefined,
      },
      environment: {
        ...createStage<EnvironmentStageV2>('environment'),
        realDate: parseDbDateValue(row.environment_real_date),
        environmentDispatchedAt: (row as any).environment_dispatched_at
          ? new Date((row as any).environment_dispatched_at as string)
          : undefined,
        environmentDispatchDone: Boolean((row as any).environment_dispatch_done),
        environmentDispatchedBy: (row as any).environment_dispatched_by as string | undefined,
        anydeskId: (row.custom_fields as any)?.environment_anydesk_id || "",
        anydeskPassword: (row.custom_fields as any)?.environment_anydesk_password || "",
        soLogin: (row.custom_fields as any)?.environment_so_login || "",
        soPassword: (row.custom_fields as any)?.environment_so_password || "",
        osType: (row.custom_fields as any)?.environment_os_type || "",
        osCredentials: (row.custom_fields as any)?.environment_os_credentials || [],
        remoteAccessList: (row.custom_fields as any)?.environment_remote_access_list || [],
        postgresVersion: (row.custom_fields as any)?.environment_postgres_version || "",
        postgresAccessData: (row.custom_fields as any)?.environment_postgres_access_data || "",
        postgresHost: (row.custom_fields as any)?.environment_postgres_host || "",
        postgresUser: (row.custom_fields as any)?.environment_postgres_user || "",
        postgresPassword: (row.custom_fields as any)?.environment_postgres_password || "",
        orionAdminConfig: sanitizeOrionAdminConfig((row.custom_fields as any)?.environment_orion_admin_config),
        orionAdminConfigured: Boolean((row.custom_fields as any)?.environment_orion_admin_configured),
        orionAdminConfiguredAt: (row.custom_fields as any)?.environment_orion_admin_configured_at || undefined,
        orionAdminConfiguredBy: (row.custom_fields as any)?.environment_orion_admin_configured_by || undefined,
        screenshots: (row.custom_fields as any)?.environment_screenshots || [],
        kanbanStatus: (
          row.environment_status === 'in-progress' ||
          row.environment_status === 'done' ||
          Boolean(
            (row.custom_fields as any)?.implementation_phase1?.startDate ||
            (row.custom_fields as any)?.implementation_phase1?.start_date ||
            row.implementation_start_date
          )
        )
          ? (((row.custom_fields as any)?.environment_kanban_status as ("not_started" | "in_progress" | "completed") | undefined) || (row.environment_status === 'done' ? 'completed' : row.environment_status === 'in-progress' ? 'in_progress' : 'not_started'))
          : undefined,
        hasPendings: Boolean((row.custom_fields as any)?.environment_has_pendings),
        timeline: Array.isArray((row.custom_fields as any)?.environment_timeline)
          ? (row.custom_fields as any).environment_timeline
          : [],
      },
      conversion: {
        ...createStage<ConversionStageV2>('conversion'),
        homologationDate: parseDbDateValue(row.conversion_homologation_date),
        sentAt: parseDbDateValue(row.conversion_sent_at),
        finishedAt: parseDbDateValue(row.conversion_finished_at),
        conversionDispatchedAt: (row as any).conversion_dispatched_at
          ? new Date((row as any).conversion_dispatched_at as string)
          : undefined,
        conversionDispatchDone: Boolean((row as any).conversion_dispatch_done),
        conversionDispatchedBy: (row as any).conversion_dispatched_by as string | undefined,
      },
      implementation: (() => {
        const impl = createStage<ImplementationStageV2>('implementation');
        if (impl && typeof impl === 'object') {
          const normalizedP1 = normalizeImplementationPhaseFromDb((impl as any).phase1);
          if (normalizedP1) {
            (impl as any).phase1 = normalizedP1;
          }
          const normalizedP2 = normalizeImplementationPhaseFromDb((impl as any).phase2);
          if (normalizedP2) {
            (impl as any).phase2 = normalizedP2;
          }
        }
        return impl;
      })(),
      modelosEditor: createStage<ModelosEditorStageV2>('modelos_editor'),
      post: (() => {
        const postStage = createStage<PostStageV2>('post');
        if (postStage && (postStage as any).supportEndDate && !((postStage as any).supportEndDate instanceof Date)) {
          postStage.supportEndDate = parseDbDateValue((postStage as any).supportEndDate);
        }
        return postStage;
      })(),
    },

    timeline: [], // Fetch separately or include if joined
    auditLog: auditLog,

    notes: notes,

    relatedTickets: (row.related_tickets as { name: string; number: string }[]) || [],
    secondaryTicketsCount: typeof row.secondary_tickets_count === "number" ? row.secondary_tickets_count : 0,
    secondaryTicketsPendingCount:
      typeof row.secondary_tickets_pending_count === "number" ? row.secondary_tickets_pending_count : 0,
    secondaryProductsNames: Array.isArray(row.secondary_products_names)
      ? (row.secondary_products_names as string[])
      : [],

    tags: (row.tags as string[]) || [],
    priority: (row.priority as ProjectV2['priority']) || "normal",
    customFields: (row.custom_fields as Record<string, unknown>) || {},

    isDeleted: (row.is_deleted as boolean) || false,
    isArchived: (row.is_archived as boolean) || false,
  };
}

// Safe date formatter - prevents Invalid Date and standardizes output
export function formatDateForDB(date: Date | string | null | undefined): string | null {
  if (date === null || date === undefined) return null;
  if (typeof date === 'string') {
    if (!date) return null;
    const d = new Date(date);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (date instanceof Date) {
    return isNaN(date.getTime()) ? null : date.toISOString();
  }
  return null;
}

// Resolve responsible names to profile UUIDs
export async function resolveResponsibleIds(dbRow: Record<string, unknown>): Promise<void> {
  const fields = [
    { nameCol: 'project_leader', idCol: 'project_leader_id' },
    { nameCol: 'infra_responsible', idCol: 'infra_responsible_id' },
    { nameCol: 'adherence_responsible', idCol: 'adherence_responsible_id' },
    { nameCol: 'environment_responsible', idCol: 'environment_responsible_id' },
    { nameCol: 'conversion_responsible', idCol: 'conversion_responsible_id' },
    { nameCol: 'implementation_responsible', idCol: 'implementation_responsible_id' },
    { nameCol: 'post_responsible', idCol: 'post_responsible_id' },
    { nameCol: 'conversion_homologation_responsible', idCol: 'conversion_homologation_responsible_id' },
  ];
  const names = fields
    .filter(f => typeof dbRow[f.nameCol] === 'string' && dbRow[f.nameCol])
    .map(f => dbRow[f.nameCol] as string);
  if (names.length === 0) return;
  const uniqueNames = [...new Set(names)];
  const { data: mappings } = await supabase
    .from('responsible_name_mapping')
    .select('name, user_id')
    .in('name', uniqueNames);
  if (!mappings || mappings.length === 0) return;
  const nameToId = new Map(mappings.map(m => [m.name, m.user_id]));
  for (const field of fields) {
    const name = dbRow[field.nameCol] as string;
    if (name && nameToId.has(name)) {
      dbRow[field.idCol] = nameToId.get(name);
    }
  }
}

// Helper to resolve stage start/end dates with auto-fill logic
function resolveStageDates(
  newStatus: StageStatus | undefined,
  oldStatus: StageStatus | undefined,
  startDate: Date | string | null | undefined,
  endDate: Date | string | null | undefined
): { startDate: string | null; endDate: string | null } {
  let finalStart: string | null = null;
  let finalEnd: string | null = null;

  if (newStatus === 'in-progress' && oldStatus !== 'in-progress' && !startDate) {
    finalStart = new Date().toISOString();
  } else {
    finalStart = formatDateForDB(startDate);
  }

  if (newStatus === 'done' && oldStatus !== 'done' && !endDate) {
    finalEnd = new Date().toISOString();
  } else {
    finalEnd = formatDateForDB(endDate);
  }

  return { startDate: finalStart, endDate: finalEnd };
}

// Stage-specific flattener helpers
function mapInfraStage(infra: InfraStageV2 | undefined, oldInfra?: InfraStageV2): Record<string, unknown> {
  if (!infra) return {};
  const { startDate, endDate } = resolveStageDates(infra.status, oldInfra?.status, infra.startDate, infra.endDate);

  const result: Record<string, unknown> = {
    infra_status: infra.status,
    infra_responsible: infra.responsible,
    infra_start_date: startDate,
    infra_end_date: endDate,
    infra_observations: infra.observations,
    infra_technical_notes: infra.technicalNotes,
    infra_workstations_status: infra.workstationsStatus,
    infra_server_status: infra.serverStatus,
    infra_workstations_count: infra.workstationsCount,
    infra_blocking_reason: infra.blockingReason,
    infra_approved_by_infra: infra.approvedByInfra,
    infra_server_in_use: infra.serverInUse,
    infra_server_needed: infra.serverNeeded,
    infra_public_link_closed: infra.publicLinkClosed !== undefined ? infra.publicLinkClosed : oldInfra?.publicLinkClosed,
    ...(infra.publicLinkToken !== undefined
      ? { infra_public_link_token: infra.publicLinkToken }
      : oldInfra?.publicLinkToken !== undefined
        ? { infra_public_link_token: oldInfra.publicLinkToken }
        : {}),
    infra_client_responsible: infra.clientResponsible,
    infra_dispatched_at: infra.infraDispatchedAt !== undefined ? formatDateForDB(infra.infraDispatchedAt) : (oldInfra?.infraDispatchedAt !== undefined ? formatDateForDB(oldInfra.infraDispatchedAt) : undefined),
    infra_dispatch_done: infra.infraDispatchDone !== undefined ? infra.infraDispatchDone : oldInfra?.infraDispatchDone,
    infra_dispatched_by: infra.infraDispatchedBy !== undefined ? infra.infraDispatchedBy : oldInfra?.infraDispatchedBy,
  };

  if (infra.servers !== undefined) {
    result.infra_servers = infra.servers;
  } else if (oldInfra?.servers !== undefined) {
    result.infra_servers = oldInfra.servers;
  }

  if (infra.workstations !== undefined) {
    result.infra_workstations = infra.workstations;
  } else if (oldInfra?.workstations !== undefined) {
    result.infra_workstations = oldInfra.workstations;
  }

  return result;
}

function mapAdherenceStage(adherence: AdherenceStageV2 | undefined, oldAdherence?: AdherenceStageV2): Record<string, unknown> {
  if (!adherence) return {};
  const { startDate, endDate } = resolveStageDates(adherence.status, oldAdherence?.status, adherence.startDate, adherence.endDate);

  return {
    adherence_status: adherence.status,
    adherence_responsible: adherence.responsible,
    adherence_start_date: startDate,
    adherence_end_date: endDate,
    adherence_observations: adherence.observations,
    adherence_has_product_gap: adherence.hasProductGap,
    adherence_gap_description: adherence.gapDescription,
    adherence_dev_ticket: adherence.devTicket,
    adherence_dev_estimated_date: formatDateForDB(adherence.devEstimatedDate),
    adherence_gap_priority: adherence.gapPriority,
    adherence_analysis_complete: adherence.analysisComplete,
    adherence_conformity_standards: adherence.conformityStandards,
    adherence_dispatched_at: adherence.adherenceDispatchedAt !== undefined ? formatDateForDB(adherence.adherenceDispatchedAt) : (oldAdherence?.adherenceDispatchedAt !== undefined ? formatDateForDB(oldAdherence.adherenceDispatchedAt) : undefined),
    adherence_dispatch_done: adherence.adherenceDispatchDone !== undefined ? adherence.adherenceDispatchDone : oldAdherence?.adherenceDispatchDone,
    adherence_dispatched_by: adherence.adherenceDispatchedBy !== undefined ? adherence.adherenceDispatchedBy : oldAdherence?.adherenceDispatchedBy,
  };
}

function mapEnvironmentStage(environment: EnvironmentStageV2 | undefined, oldEnvironment?: EnvironmentStageV2): Record<string, unknown> {
  if (!environment) return {};
  const { startDate, endDate } = resolveStageDates(environment.status, oldEnvironment?.status, environment.startDate, environment.endDate);

  return {
    environment_status: environment.status,
    environment_responsible: environment.responsible,
    environment_start_date: startDate,
    environment_end_date: endDate,
    environment_real_date: formatDateForDB(environment.realDate),
    environment_observations: environment.observations,
    environment_os_version: environment.osVersion,
    environment_version: environment.version,
    environment_test_available: environment.testAvailable,
    environment_preparation_checklist: environment.preparationChecklist,
    environment_approved_by_infra: environment.approvedByInfra,
    environment_dispatched_at: environment.environmentDispatchedAt !== undefined ? formatDateForDB(environment.environmentDispatchedAt) : (oldEnvironment?.environmentDispatchedAt !== undefined ? formatDateForDB(oldEnvironment.environmentDispatchedAt) : undefined),
    environment_dispatch_done: environment.environmentDispatchDone !== undefined ? environment.environmentDispatchDone : oldEnvironment?.environmentDispatchDone,
    environment_dispatched_by: environment.environmentDispatchedBy !== undefined ? environment.environmentDispatchedBy : oldEnvironment?.environmentDispatchedBy,
  };
}

function mapConversionStage(conversion: ConversionStageV2 | undefined, oldConversion?: ConversionStageV2): Record<string, unknown> {
  if (!conversion) return {};
  const { startDate, endDate } = resolveStageDates(conversion.status, oldConversion?.status, conversion.startDate, conversion.endDate);
  const sentAt = conversion.sentAt !== undefined ? conversion.sentAt : oldConversion?.sentAt;

  return {
    conversion_status: conversion.status,
    conversion_responsible: conversion.responsible,
    conversion_start_date: startDate,
    conversion_end_date: endDate,
    conversion_observations: conversion.observations,
    conversion_complexity: conversion.complexity,
    conversion_data_volume_gb: conversion.dataVolumeGb ?? null,
    conversion_tool_used: conversion.toolUsed,
    // Quando o estágio não traz nenhuma das chaves de data da homologação (ex.: payload em que
    // os campos sincronizados pela Conversão foram removidos), não sobrescreve a coluna com null.
    conversion_homologation_date:
      "homologationDate" in conversion || "homologationFinishedAt" in conversion
        ? formatDateForDB(conversion.homologationDate ?? conversion.homologationFinishedAt)
        : undefined,
    conversion_deviations: conversion.deviations,
    conversion_homologation_status: conversion.homologationStatus,
    conversion_homologation_responsible: conversion.homologationResponsible,
    conversion_sent_at: formatDateForDB(sentAt),
    conversion_finished_at: formatDateForDB(conversion.finishedAt),
    conversion_homologation_complete: conversion.homologationComplete,
    conversion_homologation_workflow_status: conversion.homologationWorkflowStatus,
    conversion_record_count: conversion.recordCount,
    conversion_dispatched_at: conversion.conversionDispatchedAt !== undefined ? formatDateForDB(conversion.conversionDispatchedAt) : (oldConversion?.conversionDispatchedAt !== undefined ? formatDateForDB(oldConversion.conversionDispatchedAt) : undefined),
    conversion_dispatch_done: conversion.conversionDispatchDone !== undefined ? conversion.conversionDispatchDone : oldConversion?.conversionDispatchDone,
    conversion_dispatched_by: conversion.conversionDispatchedBy !== undefined ? conversion.conversionDispatchedBy : oldConversion?.conversionDispatchedBy,
  };
}

function mapImplementationStage(implementation: ImplementationStageV2 | undefined, oldImplementation?: ImplementationStageV2): Record<string, unknown> {
  if (!implementation) return {};
  const { startDate: stageStartDate, endDate: stageEndDate } = resolveStageDates(
    implementation.status,
    oldImplementation?.status,
    implementation.startDate,
    implementation.endDate
  );

  const effectivePhase1 = implementation.phase1 !== undefined
    ? implementation.phase1
    : oldImplementation?.phase1;

  const hasClearedStartDate =
    !effectivePhase1?.startDate &&
    (
      (Boolean(oldImplementation?.phase1?.startDate) && implementation.phase1 !== undefined && !implementation.phase1.startDate) ||
      (Boolean(implementation.phase1) && "startDate" in implementation.phase1 && !implementation.phase1.startDate)
    );

  const startDate = effectivePhase1?.startDate
    ? formatDateForDB(effectivePhase1.startDate)
    : hasClearedStartDate
      ? null
      : stageStartDate;

  const hasClearedEndDate =
    !effectivePhase1?.endDate &&
    (
      (Boolean(oldImplementation?.phase1?.endDate) && implementation.phase1 !== undefined && !implementation.phase1.endDate) ||
      (Boolean(implementation.phase1) && "endDate" in implementation.phase1 && !implementation.phase1.endDate)
    );

  const endDate = effectivePhase1?.endDate
    ? formatDateForDB(effectivePhase1.endDate)
    : hasClearedEndDate
      ? null
      : stageEndDate;

  const resolvedResponsible =
    implementation.phase1?.responsible ??
    implementation.responsible ??
    oldImplementation?.phase1?.responsible;

  const result: Record<string, unknown> = {
    implementation_status: implementation.status,
    implementation_start_date: startDate,
    implementation_end_date: endDate,
    implementation_observations: implementation.observations,
  };

  if (resolvedResponsible !== undefined) {
    result.implementation_responsible = resolvedResponsible;
  }

  if (implementation.phase1 !== undefined) {
    result.implementation_phase1 = implementation.phase1;
  } else if (oldImplementation?.phase1 !== undefined) {
    result.implementation_phase1 = oldImplementation.phase1;
  }

  if (implementation.phase2 !== undefined) {
    result.implementation_phase2 = implementation.phase2;
  } else if (oldImplementation?.phase2 !== undefined) {
    result.implementation_phase2 = oldImplementation.phase2;
  }

  return result;
}

function mapModelosEditorStage(modelosEditor: ModelosEditorStageV2 | undefined, oldModelosEditor?: ModelosEditorStageV2): Record<string, unknown> {
  if (!modelosEditor) return {};
  const { startDate, endDate } = resolveStageDates(modelosEditor.status, oldModelosEditor?.status, modelosEditor.startDate, modelosEditor.endDate);

  const result: Record<string, unknown> = {
    modelos_editor_status: modelosEditor.status,
    modelos_editor_responsible: modelosEditor.responsible,
    modelos_editor_start_date: startDate,
    modelos_editor_end_date: endDate,
    modelos_editor_observations: modelosEditor.observations,
  };

  // sentFiles tambem e co-gerenciado: o worker marca isDone (concluido) via RPC ao
  // gerar o modelo. Por isso so escrevemos quando sentFiles vem EXPLICITO no update
  // (evita um save de datas/status apagar o isDone marcado pelo worker).
  if (modelosEditor.sentFiles !== undefined) {
    result.modelos_editor_sent_files = modelosEditor.sentFiles;
  }

  // IMPORTANTE: modelos_editor_available_files e co-gerenciado com o worker da VM
  // (que faz append atomico do JSON gerado via RPC). Por isso NAO reescrevemos a
  // coluna em todo save - so quando availableFiles vem EXPLICITO no update. Isso
  // evita sobrescrever/apagar modelos gerados pelo worker (lost-update). Deletes e
  // uploads manuais passam por RPCs atomicos (remove_available_model / append_available_model).
  if (modelosEditor.availableFiles !== undefined) {
    result.modelos_editor_available_files = modelosEditor.availableFiles;
  }

  return result;
}

function mapPostStage(post: PostStageV2 | undefined, oldPost?: PostStageV2): Record<string, unknown> {
  if (!post) return {};
  const { startDate, endDate } = resolveStageDates(post.status, oldPost?.status, post.startDate, post.endDate);

  return {
    post_status: post.status,
    post_responsible: post.responsible,
    post_start_date: startDate,
    post_end_date: endDate,
    post_observations: post.observations,
    post_support_period_days: post.supportPeriodDays ?? null,
    post_support_end_date: formatDateForDB(post.supportEndDate ?? post.endDate),
    post_benefits_delivered: post.benefitsDelivered,
    post_challenges_found: post.challengesFound,
    post_roi_estimated: post.roiEstimated,
    post_client_satisfaction: post.clientSatisfaction,
    post_recommendations: post.recommendations,
    post_followup_needed: post.followupNeeded,
    post_followup_date: formatDateForDB(post.followupDate),
  };
}

// Transform Project V3 to DB row
export function transformToDB(project: ProjectUpdate, currentProject?: ProjectV2): Record<string, unknown> {
  const dbRow: Record<string, unknown> = {};

  // All guards use !== undefined to allow saving falsy values (0, "", false)
  if (project.clientName !== undefined) dbRow.client_name = project.clientName;
  if (project.ticketNumber !== undefined) dbRow.ticket_number = project.ticketNumber;
  if (project.relatedTickets !== undefined) dbRow.related_tickets = project.relatedTickets;
  if (project.systemType !== undefined) dbRow.system_type = normalizeSystemType(project.systemType);
  if (project.implantationType !== undefined) dbRow.implantation_type = project.implantationType;
  if (project.projectType !== undefined) dbRow.project_type = project.projectType;
  // Automated Global Status Calculation
  let calculatedGlobalStatus = project.globalStatus;
  if (project.stages !== undefined || project.globalStatus !== undefined || currentProject !== undefined) {
    const getStageStatus = (stageName: keyof ProjectV2['stages']): string => {
      return project.stages?.[stageName]?.status 
        || currentProject?.stages?.[stageName]?.status 
        || "todo";
    };
    
    if (getStageStatus("post") === "done") {
      calculatedGlobalStatus = "done";
    } else if (project.globalStatus === "archived") {
      calculatedGlobalStatus = "archived";
    } else if (
      project.globalStatus === "blocked" || 
      (currentProject?.globalStatus === "blocked" && project.globalStatus !== "in-progress" && project.globalStatus !== "done")
    ) {
      calculatedGlobalStatus = "blocked";
    } else {
      calculatedGlobalStatus = "in-progress";
    }
  }
  if (calculatedGlobalStatus !== undefined) dbRow.global_status = calculatedGlobalStatus;



  if (project.overallProgress !== undefined) dbRow.overall_progress = project.overallProgress;

  if (project.opNumber !== undefined) dbRow.op_number = project.opNumber;
  if (project.salesOrderNumber !== undefined) dbRow.sales_order_number = project.salesOrderNumber;
  if (project.soldHours !== undefined) dbRow.sold_hours = project.soldHours;
  if (project.workHours !== undefined) dbRow.work_hours = project.workHours;
  if (project.legacySystem !== undefined) dbRow.legacy_system = project.legacySystem;
  if (project.specialty !== undefined) {
    dbRow.specialty = normalizeSpecialty(project.specialty) || null;
  } else if (dbRow.system_type) {
    dbRow.specialty = getSpecialtyForSystem(dbRow.system_type as string) || null;
  }
  if (project.products !== undefined) dbRow.products = project.products;

  // Missing field mappings added
  if (project.description !== undefined) dbRow.description = project.description;
  if (project.specialConsiderations !== undefined) dbRow.special_considerations = project.specialConsiderations;
  if (project.contractValue !== undefined) dbRow.contract_value = project.contractValue;
  if (project.paymentMethod !== undefined) dbRow.payment_method = project.paymentMethod;
  if (project.externalId !== undefined) dbRow.external_id = project.externalId;

  if (project.projectLeader !== undefined) dbRow.project_leader = project.projectLeader;
  if (project.clientPrimaryContact !== undefined) dbRow.client_primary_contact = project.clientPrimaryContact;
  if (project.clientEmail !== undefined) dbRow.client_email = project.clientEmail;
  if (project.clientPhone !== undefined) dbRow.client_phone = project.clientPhone;
  if (project.responsibleInfra !== undefined) dbRow.infra_responsible = project.responsibleInfra;
  if (project.responsibleAdherence !== undefined) dbRow.adherence_responsible = project.responsibleAdherence;
  if (project.responsibleEnvironment !== undefined) dbRow.environment_responsible = project.responsibleEnvironment;
  if (project.responsibleConversion !== undefined) dbRow.conversion_responsible = project.responsibleConversion;
  if (project.responsibleImplementation !== undefined) dbRow.implementation_responsible = project.responsibleImplementation;
  if (project.responsiblePost !== undefined) dbRow.post_responsible = project.responsiblePost;

  // Automated Realized End Date
  const wasPostDone = currentProject?.stages?.post?.status === "done";
  const isPostDone = project.stages?.post?.status === "done" || (project.stages?.post?.status === undefined && wasPostDone);
  
  let finalEndDateActual = project.endDateActual;
  if (isPostDone && !wasPostDone) {
    finalEndDateActual = new Date();
  } else if (!isPostDone && wasPostDone) {
    finalEndDateActual = null as any; // clear End Date if Post is no longer done
  }

  if (project.startDateActual !== undefined) dbRow.start_date_actual = formatDateForDB(project.startDateActual);
  if (finalEndDateActual !== undefined) dbRow.end_date_actual = formatDateForDB(finalEndDateActual);

  // Infra dispatch guard
  if (project.stages?.infra?.infraDispatchedAt !== undefined) {
    dbRow.infra_dispatched_at = formatDateForDB(project.stages.infra.infraDispatchedAt);
  } else if (project.infraDispatchedAt !== undefined) {
    dbRow.infra_dispatched_at = formatDateForDB(project.infraDispatchedAt);
  }
  if (project.stages?.infra?.infraDispatchDone !== undefined) {
    dbRow.infra_dispatch_done = project.stages.infra.infraDispatchDone;
  } else if (project.infraDispatchDone !== undefined) {
    dbRow.infra_dispatch_done = project.infraDispatchDone;
  }
  if (project.stages?.infra?.infraDispatchedBy !== undefined) {
    dbRow.infra_dispatched_by = project.stages.infra.infraDispatchedBy;
  } else if (project.infraDispatchedBy !== undefined) {
    dbRow.infra_dispatched_by = project.infraDispatchedBy;
  }

  // Adherence dispatch guard
  if (project.stages?.adherence?.adherenceDispatchedAt !== undefined) {
    dbRow.adherence_dispatched_at = formatDateForDB(project.stages.adherence.adherenceDispatchedAt);
  } else if (project.adherenceDispatchedAt !== undefined) {
    dbRow.adherence_dispatched_at = formatDateForDB(project.adherenceDispatchedAt);
  }
  if (project.stages?.adherence?.adherenceDispatchDone !== undefined) {
    dbRow.adherence_dispatch_done = project.stages.adherence.adherenceDispatchDone;
  } else if (project.adherenceDispatchDone !== undefined) {
    dbRow.adherence_dispatch_done = project.adherenceDispatchDone;
  }
  if (project.stages?.adherence?.adherenceDispatchedBy !== undefined) {
    dbRow.adherence_dispatched_by = project.stages.adherence.adherenceDispatchedBy;
  } else if (project.adherenceDispatchedBy !== undefined) {
    dbRow.adherence_dispatched_by = project.adherenceDispatchedBy;
  }

  // Environment dispatch guard
  if (project.stages?.environment?.environmentDispatchedAt !== undefined) {
    dbRow.environment_dispatched_at = formatDateForDB(project.stages.environment.environmentDispatchedAt);
  } else if (project.environmentDispatchedAt !== undefined) {
    dbRow.environment_dispatched_at = formatDateForDB(project.environmentDispatchedAt);
  }
  if (project.stages?.environment?.environmentDispatchDone !== undefined) {
    dbRow.environment_dispatch_done = project.stages.environment.environmentDispatchDone;
  } else if (project.environmentDispatchDone !== undefined) {
    dbRow.environment_dispatch_done = project.environmentDispatchDone;
  }
  if (project.stages?.environment?.environmentDispatchedBy !== undefined) {
    dbRow.environment_dispatched_by = project.stages.environment.environmentDispatchedBy;
  } else if (project.environmentDispatchedBy !== undefined) {
    dbRow.environment_dispatched_by = project.environmentDispatchedBy;
  }

  // Conversion dispatch guard
  if (project.stages?.conversion?.conversionDispatchedAt !== undefined) {
    dbRow.conversion_dispatched_at = formatDateForDB(project.stages.conversion.conversionDispatchedAt);
  } else if (project.conversionDispatchedAt !== undefined) {
    dbRow.conversion_dispatched_at = formatDateForDB(project.conversionDispatchedAt);
  }
  if (project.stages?.conversion?.conversionDispatchDone !== undefined) {
    dbRow.conversion_dispatch_done = project.stages.conversion.conversionDispatchDone;
  } else if (project.conversionDispatchDone !== undefined) {
    dbRow.conversion_dispatch_done = project.conversionDispatchDone;
  }
  if (project.stages?.conversion?.conversionDispatchedBy !== undefined) {
    dbRow.conversion_dispatched_by = project.stages.conversion.conversionDispatchedBy;
  } else if (project.conversionDispatchedBy !== undefined) {
    dbRow.conversion_dispatched_by = project.conversionDispatchedBy;
  }

  if (project.tags !== undefined) dbRow.tags = project.tags;
  if (project.priority !== undefined) dbRow.priority = project.priority;
  if (project.customFields !== undefined) dbRow.custom_fields = project.customFields;

  if (project.isDeleted !== undefined) {
    dbRow.is_deleted = project.isDeleted;
    if (project.isDeleted && !currentProject?.isDeleted) {
      dbRow.deleted_at = new Date().toISOString();
      if (project.deletedBy) dbRow.deleted_by = project.deletedBy;
    }
  }
  if (project.isArchived !== undefined) {
    dbRow.is_archived = project.isArchived;
    if (project.isArchived && !currentProject?.isArchived) {
      dbRow.archived_at = new Date().toISOString();
    }
  }

  // Stages flattening
  if (project.stages) {
    const stages = project.stages;
    const oldStages = currentProject?.stages;

    Object.assign(dbRow, {
      ...mapInfraStage(stages.infra, oldStages?.infra),
      ...mapAdherenceStage(stages.adherence, oldStages?.adherence),
      ...mapEnvironmentStage(stages.environment, oldStages?.environment),
      ...mapConversionStage(stages.conversion, oldStages?.conversion),
      ...mapImplementationStage(stages.implementation, oldStages?.implementation),
      ...mapModelosEditorStage(stages.modelosEditor, oldStages?.modelosEditor),
      ...mapPostStage(stages.post, oldStages?.post),
    });

    if (stages.environment) {
      const currentCustomFields = (dbRow.custom_fields !== undefined ? dbRow.custom_fields : project.customFields !== undefined ? project.customFields : currentProject?.customFields) || {};
      const anydeskId = stages.environment.anydeskId;
      const anydeskPassword = stages.environment.anydeskPassword;
      const soLogin = stages.environment.soLogin;
      const soPassword = stages.environment.soPassword;
      const osType = stages.environment.osType;
      const osCredentials = stages.environment.osCredentials;
      const remoteAccessList = stages.environment.remoteAccessList;
      const postgresVersion = stages.environment.postgresVersion;
      const postgresAccessData = stages.environment.postgresAccessData;
      const postgresHost = stages.environment.postgresHost;
      const postgresUser = stages.environment.postgresUser;
      const postgresPassword = stages.environment.postgresPassword;
      const orionAdminConfig = stages.environment.orionAdminConfig;
      const orionAdminConfigured = stages.environment.orionAdminConfigured;
      const orionAdminConfiguredAt = stages.environment.orionAdminConfiguredAt;
      const orionAdminConfiguredBy = stages.environment.orionAdminConfiguredBy;
      const screenshots = stages.environment.screenshots;
      const kanbanStatus = stages.environment.kanbanStatus;
      const hasPendings = stages.environment.hasPendings;
      const timeline = stages.environment.timeline;

      dbRow.custom_fields = {
        ...(currentCustomFields as any),
        ...(anydeskId !== undefined ? { environment_anydesk_id: anydeskId } : {}),
        ...(anydeskPassword !== undefined ? { environment_anydesk_password: anydeskPassword } : {}),
        ...(soLogin !== undefined ? { environment_so_login: soLogin } : {}),
        ...(soPassword !== undefined ? { environment_so_password: soPassword } : {}),
        ...(osType !== undefined ? { environment_os_type: osType } : {}),
        ...(osCredentials !== undefined ? { environment_os_credentials: osCredentials } : {}),
        ...(remoteAccessList !== undefined ? { environment_remote_access_list: remoteAccessList } : {}),
        ...(postgresVersion !== undefined ? { environment_postgres_version: postgresVersion } : {}),
        ...(postgresAccessData !== undefined ? { environment_postgres_access_data: postgresAccessData } : {}),
        ...(postgresHost !== undefined ? { environment_postgres_host: postgresHost } : {}),
        ...(postgresUser !== undefined ? { environment_postgres_user: postgresUser } : {}),
        ...(postgresPassword !== undefined ? { environment_postgres_password: postgresPassword } : {}),
        ...(orionAdminConfig !== undefined ? { environment_orion_admin_config: sanitizeOrionAdminConfig(orionAdminConfig) } : {}),
        ...(orionAdminConfigured !== undefined ? { environment_orion_admin_configured: orionAdminConfigured } : {}),
        ...(orionAdminConfiguredAt !== undefined ? { environment_orion_admin_configured_at: orionAdminConfiguredAt } : {}),
        ...(orionAdminConfiguredBy !== undefined ? { environment_orion_admin_configured_by: orionAdminConfiguredBy } : {}),
        ...(screenshots !== undefined ? { environment_screenshots: screenshots } : {}),
        ...(kanbanStatus !== undefined ? { environment_kanban_status: kanbanStatus } : {}),
        ...(hasPendings !== undefined ? { environment_has_pendings: hasPendings } : {}),
        ...(timeline !== undefined ? { environment_timeline: timeline } : {}),
      };
    }
  }

  // Notes
  if (project.notes) {
    // Ensure notes is passed as a plain object for JSONB column
    // Supabase client handles the serialization
    dbRow.notes = project.notes;
  }

  // Ensure last_update_by is always set (required by DB)
  // Note: The actual user name should be set by the calling code
  if (project.lastUpdatedBy) {
    dbRow.last_update_by = project.lastUpdatedBy;
  }

  return dbRow;
}


/**
 * Campos da Etapa 3 mantidos pelo banco (trigger de sincronização Conversão → projeto)
 * quando o projeto possui item na fila de conversão. No formulário eles ficam somente
 * leitura; por isso não devem ser regravados pelo autosave, para não sobrescrever com
 * um valor antigo o que a Gestão de Conversão/Homologação acabou de atualizar.
 */
export const CONVERSION_SYNCED_STAGE_FIELDS = [
  "homologationStatus",
  "homologationResponsible",
  "homologationDate",
  "homologationFinishedAt",
  "homologationWorkflowStatus",
  "homologationComplete",
] as const satisfies ReadonlyArray<keyof ConversionStageV2>;

/** Remove do payload (sem mutar) os campos da Etapa 3 sincronizados pela Conversão. */
export function stripConversionSyncedFields<T extends Pick<ProjectV2, "stages">>(project: T): T {
  const conversion = project.stages?.conversion;
  if (!conversion) return project;
  const nextConversion = { ...conversion } as Record<string, unknown>;
  for (const field of CONVERSION_SYNCED_STAGE_FIELDS) {
    delete nextConversion[field];
  }
  return {
    ...project,
    stages: {
      ...project.stages,
      conversion: nextConversion as unknown as ConversionStageV2,
    },
  };
}
