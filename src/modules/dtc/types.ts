export type DtcStatus = "draft" | "completed";

export type DtcAttachmentCategory =
  | "rat"
  | "migracao_dados"
  | "treinamentos"
  | "outro";

export const DTC_ATTACHMENT_CATEGORY_LABELS: Record<DtcAttachmentCategory, string> = {
  rat: "RAT Assinado",
  migracao_dados: "Migração / Catálogo de Conversão",
  treinamentos: "Formalização de Treinamentos",
  outro: "Outro Documento",
};

export interface DtcSignedAttachment {
  id: string;
  name: string;
  label?: string;
  category: DtcAttachmentCategory;
  storagePath: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  uploadedBy: string;
}

export type DtcAccessFieldKind = "text" | "ip" | "port" | "password";

export interface DtcAccessRow {
  id: string;
  label: string;
  value: string;
  isSecret?: boolean;
  kind?: DtcAccessFieldKind;
}

export interface DtcAccessCard {
  id: string;
  title: string;
  rows: DtcAccessRow[];
  source?: "sync" | "manual";
}

export interface DtcSituationTopic {
  id: string;
  title: string;
  /** Conteúdo serializado do Lexical (RichTextEditor) ou texto legado. */
  content: string;
}

export type DtcMovementVariant = "primary" | "dark" | "muted";

export interface DtcMovementMetric {
  id: string;
  label: string;
  value: number;
  variant: DtcMovementVariant;
}

export interface DtcInstalledSystemItem {
  name: string;
  version?: string;
}

export interface DtcDailyLogItem {
  id: string;
  date: string;
  description: string;
}

export interface DtcOperationalGain {
  id: string;
  title: string;
  product?: string;
  department?: string;
  /** Conteúdo serializado do Lexical (RichTextEditor) ou texto simples. */
  description: string;
}

export interface DtcPendingItem {
  id: string;
  title: string;
  status: string;
  product?: string;
  department?: string;
  assignedTo?: string;
  /** Conteúdo serializado do Lexical (RichTextEditor) ou texto simples. */
  description: string;
}

export interface DtcImprovementSuggestion {
  id: string;
  title: string;
  status?: string;
  product?: string;
  department?: string;
  assignedTo?: string;
  /** Conteúdo serializado do Lexical (RichTextEditor) ou texto simples. */
  description: string;
}

export interface DtcSupportTicket {
  id: string;
  number: string;
  description: string;
  status: "open" | "in_progress" | "closed";
}

export interface DtcLocalTeamMember {
  id: string;
  name: string;
  role: string;
  department?: string;
  phone?: string;
  isKeyUser: boolean;
  description: string;
}

export interface DtcCustomSection {
  id: string;
  title: string;
  /** Conteúdo serializado do Lexical (RichTextEditor) ou texto simples. */
  content: string;
}

export interface KnowledgeTransitionDocument {
  submodule: string;
  installedVersion: string;
  installedSystems?: DtcInstalledSystemItem[];
  deliveryDate: string;
  supportTeam: string;
  conversionSummary: string;
  postStartDate: string;
  postEndDate: string;
  clientOficial: string;
  clientResponsible?: string;
  clientResponsiblePhone?: string;
  clientPhone: string;
  clientEmail: string;
  accessCards: DtcAccessCard[];
  situationTopics: DtcSituationTopic[];
  dailyLogs: DtcDailyLogItem[];
  movementsPeriodStart: string;
  movementsPeriodEnd: string;
  movementsMetrics: DtcMovementMetric[];
  movementsNotes: string;
  localTeam: DtcLocalTeamMember[];
  positivePoints: string[];
  operationalGains: DtcOperationalGain[];
  pendingItems: DtcPendingItem[];
  improvementSuggestions: DtcImprovementSuggestion[];
  pendingTickets: DtcSupportTicket[];
  clientSatisfactionScore?: number;
  /** Conteúdo serializado do Lexical (RichTextEditor). */
  finalConsiderations: string;
  customSections: DtcCustomSection[];
  /** Chaves de campos editados manualmente pelo implantador para proteção no resync. */
  overriddenFields: string[];
  lastSyncedAt?: string;
}

export interface ProjectKnowledgeTransitionRecord {
  id: string;
  project_id: string;
  status: DtcStatus;
  document_data: KnowledgeTransitionDocument;
  signed_attachments: DtcSignedAttachment[];
  pdf_storage_path: string | null;
  html_storage_path: string | null;
  email_dispatched_at: string | null;
  email_dispatch_done: boolean;
  email_dispatched_by: string | null;
  email_dispatch_skipped?: boolean;
  email_dispatch_skip_reason?: string | null;
  submitted_at: string | null;
  submitted_by: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}
