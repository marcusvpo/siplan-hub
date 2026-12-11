export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ConversionEngineRow = {
  id: string;
  queue_id: string | null;
  project_id: string | null;
  source_system: string | null;
  target_system: string | null;
  record_type: "conversion_engine" | "other_tool";
  tool_name: string | null;
  specialty: "tn_rc" | "protest" | "ri_td" | "other" | null;
  devops_url: string | null;
  notes: string | null;
  dev_responsible: string | null;
  source_db_type: string | null;
  status: "in_development" | "maintenance" | "finished";
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
};

export type ConversionEngineInsert = {
  id?: string;
  queue_id?: string | null;
  project_id?: string | null;
  source_system?: string | null;
  target_system?: string | null;
  record_type?: "conversion_engine" | "other_tool";
  tool_name?: string | null;
  specialty?: "tn_rc" | "protest" | "ri_td" | "other" | null;
  devops_url?: string | null;
  notes?: string | null;
  dev_responsible?: string | null;
  source_db_type?: string | null;
  status?: "in_development" | "maintenance" | "finished";
  created_by?: string | null;
  created_by_name?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type ConversionEngineUpdate = Partial<ConversionEngineInsert>;

export type ConversionHomologationRoundStatus =
  | "awaiting_homologation"
  | "in_review"
  | "returned_issues"
  | "partially_approved"
  | "approved";

export type ConversionHomologationRoundRow = {
  id: string;
  queue_id: string;
  project_id: string;
  round_number: number;
  scope_label: string;
  status: ConversionHomologationRoundStatus;
  portal_url: string | null;
  legacy_system: string | null;
  homologation_username: string | null;
  homologation_password: string | null;
  include_credentials_in_email: boolean;
  ellevo_os_number: string | null;
  delivery_notes: string | null;
  assigned_analyst_id: string | null;
  assigned_analyst_name: string | null;
  sent_by: string | null;
  sent_by_name: string;
  sent_at: string;
  started_at: string | null;
  reviewed_by: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  review_summary_html: string | null;
  review_summary_text: string | null;
  keep_environment_active: boolean;
  approved_scope_notes: string | null;
  created_at: string;
  updated_at: string;
};

// Escrita somente via RPC (create_homologation_round / submit_homologation_verdict).
export type ConversionHomologationRoundInsert = Partial<ConversionHomologationRoundRow> & {
  queue_id: string;
  project_id: string;
  round_number: number;
  sent_by_name: string;
};

export type ConversionHomologationRoundUpdate = Partial<ConversionHomologationRoundRow>;

export type ConversionRoundItemStatus = "pending" | "fixed" | "validated";

export type ConversionRoundItemRow = {
  id: string;
  round_id: string;
  project_id: string;
  routine_name: string | null;
  description: string;
  status: ConversionRoundItemStatus;
  evidence_urls: string[];
  resolution_note: string | null;
  resolved_by: string | null;
  resolved_by_name: string | null;
  resolved_at: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
};

export type ConversionRoundItemInsert = {
  id?: string;
  round_id: string;
  project_id: string;
  routine_name?: string | null;
  description: string;
  status?: ConversionRoundItemStatus;
  evidence_urls?: string[];
  resolution_note?: string | null;
  resolved_by?: string | null;
  resolved_by_name?: string | null;
  resolved_at?: string | null;
  created_by?: string | null;
  created_by_name?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type ConversionRoundItemUpdate = Partial<ConversionRoundItemInsert>;

export type ConversionArtifactKind =
  | "legacy_backup_link"
  | "converted_base_link"
  | "inconsistencies_doc"
  | "evidence_link"
  | "other";

export type ConversionArtifactRow = {
  id: string;
  round_id: string | null;
  issue_id: string | null;
  project_id: string;
  kind: ConversionArtifactKind;
  label: string;
  url: string;
  storage_path: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
};

export type ConversionArtifactInsert = {
  id?: string;
  round_id?: string | null;
  issue_id?: string | null;
  project_id: string;
  kind: ConversionArtifactKind;
  label: string;
  url: string;
  storage_path?: string | null;
  created_by?: string | null;
  created_by_name?: string | null;
  created_at?: string;
};

export type ConversionArtifactUpdate = Partial<ConversionArtifactInsert>;

export type ConversionArtifactInput = {
  kind: ConversionArtifactKind;
  label: string;
  url: string;
  storage_path?: string | null;
};

export type CreateHomologationRoundArgs = {
  p_queue_id: string;
  p_scope_label: string;
  p_portal_url: string | null;
  p_legacy_system: string | null;
  p_homologation_username: string | null;
  p_homologation_password: string | null;
  p_include_credentials_in_email: boolean;
  p_ellevo_os_number: string | null;
  p_delivery_notes: string | null;
  p_assigned_analyst_id: string | null;
  p_artifacts?: ConversionArtifactInput[];
  p_fixed_item_ids?: string[];
};

export type CreateHomologationRoundReturns = {
  round_id: string;
  round_number: number;
  queue_id: string;
  project_id: string;
  status: ConversionHomologationRoundStatus;
  fixed_items: number;
  pending_items: number;
  event_key: string;
  emit: Json;
};

export type HomologationRoundIdArgs = { p_round_id: string };

export type HomologationVerdict = "approved" | "partially_approved" | "issues_found";

export type HomologationVerdictItemInput =
  | { routine_name?: string | null; description: string; evidence_urls?: string[] }
  | { id: string; status: "validated" | "pending"; resolution_note?: string | null };

export type SubmitHomologationVerdictArgs = {
  p_round_id: string;
  p_verdict: HomologationVerdict;
  p_review_summary_html: string;
  p_review_summary_text: string;
  p_keep_environment_active?: boolean;
  p_approved_scope_notes?: string | null;
  p_items?: HomologationVerdictItemInput[];
  p_artifacts?: ConversionArtifactInput[];
  p_finalize_queue?: boolean;
};

export type AssumeHomologationRoundReturns = {
  round_id: string;
  round_number: number;
  queue_id: string;
  status: "in_review";
  assigned_analyst_id: string;
  assigned_analyst_name: string | null;
};

export type ReleaseHomologationRoundReturns = {
  round_id: string;
  round_number: number;
  queue_id: string;
  status: "awaiting_homologation";
};

export type SubmitHomologationVerdictReturns = {
  round_id: string;
  round_number: number;
  queue_id: string;
  project_id: string;
  round_status: ConversionHomologationRoundStatus;
  queue_status: string;
  verdict: HomologationVerdict;
  new_items: number;
  pending_items: number;
  finalized: boolean;
  event_key: string;
  emit: Json;
};

export type ChamadoProcessoVendaRow = {
  numero_chamado: string;
  codigo_cliente: string | null;
  nome_cliente: string | null;
  razao_social_cliente: string | null;
  data_pedido_venda: string | null;
  numero_pedido_venda: string | null;
  titulo: string | null;
  descricao: string | null;
  natureza: string | null;
  status: string | null;
  software: string | null;
  produto: string | null;
  criticidade: string | null;
  equipe_responsavel: string | null;
  analista_responsavel: string | null;
  data_abertura: string | null;
  data_encerramento: string | null;
  aberto_em: string | null;
  encerrado_em: string | null;
  sla_primeira_resposta_prevista_em: string | null;
  sla_primeira_resposta_real_em: string | null;
  sla_vencimento_em: string | null;
  sla_vencimento_pausado: boolean;
  sla_vencimento_manual: boolean;
  sla_tempo_primeira_resposta_minutos: number | null;
  sla_tempo_vencimento_minutos: number | null;
  sla_tempo_restante_minutos: number | null;
  sla_retorno_previsto_em: string | null;
  sla_retorno_real_em: string | null;
  synced_at: string;
};

export type ChamadoProcessoVendaInsert = Partial<ChamadoProcessoVendaRow> & {
  numero_chamado: string;
};

export type ChamadoProcessoVendaUpdate = Partial<ChamadoProcessoVendaRow>;

export type MyDayTaskRow = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  due_at: string;
  priority: "low" | "medium" | "high" | "critical";
  status: "pending" | "completed";
  linked_path: string | null;
  recurrence: "none" | "daily" | "weekly" | "monthly";
  reminder_minutes: number | null;
  snoozed_until: string | null;
  recurrence_parent_id: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type MyDayTaskInsert = {
  id?: string;
  user_id: string;
  title: string;
  description?: string | null;
  due_at: string;
  priority?: MyDayTaskRow["priority"];
  status?: MyDayTaskRow["status"];
  linked_path?: string | null;
  recurrence?: MyDayTaskRow["recurrence"];
  reminder_minutes?: number | null;
  snoozed_until?: string | null;
  recurrence_parent_id?: string | null;
  completed_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type MyDayTaskUpdate = Partial<MyDayTaskInsert>;

export type MyDayPreferencesRow = {
  user_id: string;
  density: "compact" | "comfortable";
  widget_order: string[];
  hidden_widgets: string[];
  widget_layout: Json;
  quick_links: string[] | null;
  notifications_enabled: boolean;
  created_at: string;
  updated_at: string;
};

export type MyDayPreferencesInsert = {
  user_id: string;
  density?: MyDayPreferencesRow["density"];
  widget_order?: string[];
  hidden_widgets?: string[];
  widget_layout?: Json;
  quick_links?: string[] | null;
  notifications_enabled?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type MyDayPreferencesUpdate = Partial<MyDayPreferencesInsert>;

export type MyDayBoardRow = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  color: string;
  is_default: boolean;
  position: number;
  created_at: string;
  updated_at: string;
};

export type MyDayBoardInsert = {
  id?: string;
  user_id: string;
  name: string;
  description?: string | null;
  color?: string;
  is_default?: boolean;
  position?: number;
  created_at?: string;
  updated_at?: string;
};

export type MyDayBoardUpdate = Partial<MyDayBoardInsert>;

export type MyDayBoardColumnRow = {
  id: string;
  board_id: string;
  user_id: string;
  title: string;
  color: string;
  is_completion: boolean;
  position: number;
  created_at: string;
  updated_at: string;
};

export type MyDayBoardColumnInsert = {
  id?: string;
  board_id: string;
  user_id: string;
  title: string;
  color?: string;
  is_completion?: boolean;
  position?: number;
  created_at?: string;
  updated_at?: string;
};

export type MyDayBoardColumnUpdate = Partial<MyDayBoardColumnInsert>;

export type MyDayBoardCardRow = {
  id: string;
  board_id: string;
  column_id: string;
  user_id: string;
  title: string;
  description: string | null;
  priority: "low" | "medium" | "high" | "critical";
  due_at: string | null;
  labels: string[];
  checklist: Json;
  linked_path: string | null;
  position: number;
  archived_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type MyDayBoardCardInsert = {
  id?: string;
  board_id: string;
  column_id: string;
  user_id: string;
  title: string;
  description?: string | null;
  priority?: MyDayBoardCardRow["priority"];
  due_at?: string | null;
  labels?: string[];
  checklist?: Json;
  linked_path?: string | null;
  position?: number;
  archived_at?: string | null;
  completed_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type MyDayBoardCardUpdate = Partial<MyDayBoardCardInsert>;

export type CsCxContactRow = {
  id: string;
  legacy_id: number | null;
  contact_date: string;
  notes: string | null;
  pending_items: string | null;
  product_id: string;
  contact_person: string;
  contact_details: string | null;
  registry_office_id: string;
  ticket_number: string | null;
  legacy_user_id: number | null;
  author_profile_id: string | null;
  created_at: string | null;
  updated_at: string | null;
  source_hash: string | null;
  source_present: boolean;
  last_synced_at: string;
  origin: "legacy" | "hub";
  is_alert: boolean;
};

export type CsCxContactInsert = {
  id?: string;
  legacy_id?: number | null;
  contact_date: string;
  notes?: string | null;
  pending_items?: string | null;
  product_id: string;
  contact_person: string;
  contact_details?: string | null;
  registry_office_id: string;
  ticket_number?: string | null;
  legacy_user_id?: number | null;
  author_profile_id?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  source_hash?: string | null;
  source_present?: boolean;
  last_synced_at?: string;
  origin?: CsCxContactRow["origin"];
  is_alert?: boolean;
};

export type CsCxContactUpdate = Partial<CsCxContactInsert>;

export type CsCxRegistryOfficeRow = {
  id: string;
  legacy_id: number | null;
  name: string;
  notary_name: string | null;
  sap_code: string | null;
  active: boolean;
  analysis_at: string | null;
  analysis_notes: string | null;
  notes: string | null;
  contact_details: string | null;
  legacy_analyst_user_id: number | null;
  analyst_profile_id: string | null;
  created_at: string | null;
  updated_at: string;
  source_hash: string | null;
  source_present: boolean;
  last_synced_at: string;
  origin: "legacy" | "hub";
  created_by: string | null;
  is_analyzed: boolean;
};

export type CsCxRegistryOfficeInsert = {
  id?: string;
  legacy_id?: number | null;
  name: string;
  notary_name?: string | null;
  sap_code?: string | null;
  active?: boolean;
  analysis_at?: string | null;
  analysis_notes?: string | null;
  notes?: string | null;
  contact_details?: string | null;
  legacy_analyst_user_id?: number | null;
  analyst_profile_id?: string | null;
  created_at?: string | null;
  updated_at?: string;
  source_hash?: string | null;
  source_present?: boolean;
  last_synced_at?: string;
  origin?: CsCxRegistryOfficeRow["origin"];
  created_by?: string | null;
  is_analyzed?: boolean;
};

export type CsCxRegistryOfficeUpdate = Partial<CsCxRegistryOfficeInsert>;

export type CsCxSaveRegistryOfficeV5Args = {
  p_id: string | null;
  p_name: string;
  p_sap_code: string | null;
  p_contact_details: string | null;
  p_notes: string | null;
  p_active: boolean;
  p_products: Json;
  p_responsibles: Json;
  p_responsible_profile_ids: string[];
  p_notary_name: string | null;
};

export type CsCxSaveRegistryOfficeV5Returns = string;

export type OrionUpdateProductRow = {
  id: number;
  name: string;
  slug: "oriontn" | "orionpro" | "orionreg";
  description: string | null;
  active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
};
export type OrionUpdateProductInsert = Omit<OrionUpdateProductRow, "id" | "created_at" | "updated_at"> & {
  id?: number;
  created_at?: string;
  updated_at?: string;
};
export type OrionUpdateProductUpdate = Partial<OrionUpdateProductInsert>;

export type OrionUpdateVersionRow = {
  id: number;
  product_id: number;
  code: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};
export type OrionUpdateVersionInsert = Omit<OrionUpdateVersionRow, "id" | "created_by" | "created_at" | "updated_at"> & {
  id?: number;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
};
export type OrionUpdateVersionUpdate = Partial<OrionUpdateVersionInsert>;

export type OrionUpdateMediaRow = {
  id: string;
  storage_path: string;
  uploaded_by: string;
  created_at: string;
};
export type OrionUpdateMediaInsert = Omit<OrionUpdateMediaRow, "id" | "uploaded_by" | "created_at"> & {
  id?: string;
  uploaded_by?: string;
  created_at?: string;
};
export type OrionUpdateMediaUpdate = Partial<OrionUpdateMediaInsert>;

export type OrionUpdatePostRow = {
  id: number;
  version_id: number;
  title: string;
  subtitle: string;
  slug: string;
  post_type: "novidade" | "melhoria" | "correcao" | "aviso";
  body: string;
  cover_media_id: string | null;
  status: "rascunho" | "agendado" | "publicado" | "arquivado";
  published_at: string | null;
  author_id: string | null;
  created_at: string;
  updated_at: string;
};
export type OrionUpdatePostInsert = Omit<OrionUpdatePostRow, "id" | "subtitle" | "body" | "status" | "author_id" | "created_at" | "updated_at"> & {
  id?: number;
  subtitle?: string;
  body?: string;
  status?: OrionUpdatePostRow["status"];
  author_id?: string | null;
  created_at?: string;
  updated_at?: string;
};
export type OrionUpdatePostUpdate = Partial<OrionUpdatePostInsert>;

export type OrionUpdateReadRow = {
  post_id: number;
  user_id: string;
  read_at: string;
};
export type OrionUpdateReadInsert = Omit<OrionUpdateReadRow, "user_id" | "read_at"> & {
  user_id?: string;
  read_at?: string;
};
export type OrionUpdateReadUpdate = Partial<OrionUpdateReadInsert>;

export type OrionUpdateReactionRow = {
  post_id: number;
  user_id: string;
  type: "like" | "dislike";
  reason: string | null;
  updated_at: string;
};
export type OrionUpdateReactionInsert = Omit<OrionUpdateReactionRow, "user_id" | "updated_at"> & {
  user_id?: string;
  updated_at?: string;
};
export type OrionUpdateReactionUpdate = Partial<OrionUpdateReactionInsert>;

export type OrionUpdateShareRow = {
  id: string;
  post_id: number;
  user_id: string;
  channel: "copiar" | "nativo";
  created_at: string;
};
export type OrionUpdateShareInsert = Omit<OrionUpdateShareRow, "user_id" | "created_at"> & {
  user_id?: string;
  created_at?: string;
};
export type OrionUpdateShareUpdate = Partial<OrionUpdateShareInsert>;

export type OrionUpdateSuggestionRow = {
  id: string;
  user_id: string;
  name: string;
  registry_office: string;
  suggestion: string;
  created_at: string;
};
export type OrionUpdateSuggestionInsert = Omit<OrionUpdateSuggestionRow, "user_id" | "created_at"> & {
  user_id?: string;
  created_at?: string;
};
export type OrionUpdateSuggestionUpdate = Partial<OrionUpdateSuggestionInsert>;

export type OrionUpdateAuditRow = {
  id: number;
  user_id: string | null;
  action: string;
  entity: string;
  entity_id: number | null;
  details: Json;
  created_at: string;
};
export type OrionUpdateAuditInsert = Omit<OrionUpdateAuditRow, "id" | "user_id" | "details" | "created_at"> & {
  id?: number;
  user_id?: string | null;
  details?: Json;
  created_at?: string;
};
export type OrionUpdateAuditUpdate = Partial<OrionUpdateAuditInsert>;

export type SecondaryTicketHubStatus =
  | "pending"
  | "in_progress"
  | "deployed_field"
  | "handed_to_sd"
  | "completed_sd"
  | "blocked_client"
  | "cancelled";

export type SecondaryProductCatalogRow = {
  id: string;
  code: string;
  name: string;
  category: "primary" | "secondary" | "ignored";
  match_patterns: string[];
  only_system_type: string | null;
  requires_orion_admin: boolean;
  priority: number;
  active: boolean;
  created_at: string;
  updated_at: string;
};
export type SecondaryProductCatalogInsert = Omit<
  SecondaryProductCatalogRow,
  "id" | "match_patterns" | "requires_orion_admin" | "priority" | "active" | "created_at" | "updated_at"
> & {
  id?: string;
  match_patterns?: string[];
  requires_orion_admin?: boolean;
  priority?: number;
  active?: boolean;
  created_at?: string;
  updated_at?: string;
};
export type SecondaryProductCatalogUpdate = Partial<SecondaryProductCatalogInsert>;

export type SecondaryTicketRow = {
  id: string;
  ticket_number: string;
  product_code: string | null;
  product_name: string;
  client_name: string;
  codigo_cliente: string | null;
  op_number: number | null;
  sales_order_number: number | null;
  titulo_chamado: string | null;
  hub_status: SecondaryTicketHubStatus;
  responsible: string | null;
  observations: string | null;
  tramited_to_cs: boolean;
  ellevo_status: string | null;
  ellevo_team: string | null;
  ellevo_analyst: string | null;
  ellevo_opened_at: string | null;
  ellevo_closed_at: string | null;
  ellevo_last_tramite: string | null;
  ellevo_last_tramite_at: string | null;
  ellevo_synced_at: string | null;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
};
export type SecondaryTicketInsert = {
  id?: string;
  ticket_number: string;
  product_code?: string | null;
  product_name: string;
  client_name: string;
  codigo_cliente?: string | null;
  op_number?: number | null;
  sales_order_number?: number | null;
  titulo_chamado?: string | null;
  hub_status?: SecondaryTicketHubStatus;
  responsible?: string | null;
  observations?: string | null;
  tramited_to_cs?: boolean;
  ellevo_status?: string | null;
  ellevo_team?: string | null;
  ellevo_analyst?: string | null;
  ellevo_opened_at?: string | null;
  ellevo_closed_at?: string | null;
  ellevo_last_tramite?: string | null;
  ellevo_last_tramite_at?: string | null;
  ellevo_synced_at?: string | null;
  created_at?: string;
  updated_at?: string;
  updated_by?: string | null;
};
export type SecondaryTicketUpdate = Partial<SecondaryTicketInsert>;

export type ProjectSecondaryTicketLinkRow = {
  project_id: string;
  secondary_ticket_id: string;
  link_source: "auto" | "manual";
  created_at: string;
};
export type ProjectSecondaryTicketLinkInsert = {
  project_id: string;
  secondary_ticket_id: string;
  link_source?: "auto" | "manual";
  created_at?: string;
};
export type ProjectSecondaryTicketLinkUpdate = Partial<ProjectSecondaryTicketLinkInsert>;

export type AutomationDispatchRow = {
  id: string;
  project_id: string | null;
  client_name: string;
  system_type: string;
  automation_type: string;
  dispatched_at: string;
  dispatched_by: string | null;
  metadata: Json | null;
  created_at: string;
};
export type AutomationDispatchInsert = {
  id?: string;
  project_id?: string | null;
  client_name: string;
  system_type: string;
  automation_type?: string;
  dispatched_at?: string;
  dispatched_by?: string | null;
  metadata?: Json | null;
  created_at?: string;
};
export type AutomationDispatchUpdate = Partial<AutomationDispatchInsert>;

export type NotificationRow = {
  id: string;
  user_id: string | null;
  project_id: string | null;
  type: string;
  category: "operational" | "changelog" | "alert" | "system";
  stage: "infra" | "adherence" | "conversion" | "environment" | "implementation" | "post" | "general" | null;
  priority: "urgent" | "high" | "normal" | "low";
  permission_resource: string | null;
  title: string;
  message: string;
  read: boolean;
  action_url: string | null;
  metadata: Json | null;
  created_at: string;
  updated_at: string;
};

export type NotificationInsert = {
  id?: string;
  user_id?: string | null;
  project_id?: string | null;
  type: string;
  category?: NotificationRow["category"];
  stage?: NotificationRow["stage"];
  priority?: NotificationRow["priority"];
  permission_resource?: string | null;
  title: string;
  message: string;
  read?: boolean;
  action_url?: string | null;
  metadata?: Json | null;
  created_at?: string;
  updated_at?: string;
};

export type NotificationUpdate = Partial<NotificationInsert>;

export type UserTopicAffinityRow = {
  user_id: string;
  topic: string;
  action_count: number;
  total_dwell_seconds: number;
  affinity_score: number;
  last_interacted_at: string;
  updated_at: string;
};

export type UserTopicAffinityInsert = {
  user_id: string;
  topic: string;
  action_count?: number;
  total_dwell_seconds?: number;
  affinity_score?: number;
  last_interacted_at?: string;
  updated_at?: string;
};

export type UserTopicAffinityUpdate = Partial<UserTopicAffinityInsert>;

export type InternalIntegrationSecretRow = {
  key_name: string;
  secret_value: string;
  updated_at: string;
};

export type InternalIntegrationSecretInsert = {
  key_name: string;
  secret_value: string;
  updated_at?: string;
};

export type InternalIntegrationSecretUpdate = Partial<InternalIntegrationSecretInsert>;

export type ProjectCredentialsRow = {
  project_id: string;
  credentials: Json;
  updated_by: string | null;
  updated_at: string;
};

export type ProjectCredentialsInsert = {
  project_id: string;
  credentials?: Json;
  updated_by?: string | null;
  updated_at?: string;
};

export type ProjectCredentialsUpdate = Partial<ProjectCredentialsInsert>;


/**
 * O arquivo gerado do projeto estava vazio antes desta mudança. Estes aliases
 * mantêm os consumidores legados sem tipagem até ser possível regenerar todo o
 * schema, enquanto o novo cadastro de motores permanece tipado explicitamente.
 */

type UntypedSupabaseShape = any;

export type Database = UntypedSupabaseShape;


export type AnalystAgendaEntryRow = {
  id: string;
  user_id: string;
  user_name: string;
  ticket_number: string;
  ticket_catalog: "orion" | "legacy";
  client_name: string;
  client_code: string | null;
  subject: string;
  activity_type: string;
  date: string;
  start_time: string | null;
  end_time: string | null;
  is_all_day: boolean;
  observations: string | null;
  ticket_data: Json;
  bulk_group_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AnalystAgendaEntryInsert = {
  id?: string;
  user_id: string;
  user_name: string;
  ticket_number: string;
  ticket_catalog?: "orion" | "legacy";
  client_name: string;
  client_code?: string | null;
  subject: string;
  activity_type?: string;
  date: string;
  start_time?: string | null;
  end_time?: string | null;
  is_all_day?: boolean;
  observations?: string | null;
  ticket_data?: Json;
  bulk_group_id?: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type AnalystAgendaEntryUpdate = Partial<AnalystAgendaEntryInsert>;


export type ProjectRow = {
  id: string;
  client_name: string;
  ticket_number?: string | null;
  system_type?: string | null;
  specialty?: string | null;
  global_status?: string | null;
  overall_progress?: number | null;
  priority?: string | null;
  project_leader?: string | null;
  client_primary_contact?: string | null;
  client_email?: string | null;
  client_phone?: string | null;
  start_date_actual?: string | null;
  end_date_actual?: string | null;
  infra_status?: string | null;
  infra_responsible?: string | null;
  infra_start_date?: string | null;
  infra_end_date?: string | null;
  infra_dispatched_at: string | null;
  infra_dispatch_done: boolean | null;
  infra_dispatched_by: string | null;
  infra_public_link_closed?: boolean | null;
  infra_public_link_token?: string | null;
  adherence_status?: string | null;
  adherence_responsible?: string | null;
  adherence_start_date?: string | null;
  adherence_end_date?: string | null;
  adherence_dispatched_at: string | null;
  adherence_dispatch_done: boolean | null;
  adherence_dispatched_by: string | null;
  environment_status?: string | null;
  environment_responsible?: string | null;
  environment_start_date?: string | null;
  environment_end_date?: string | null;
  environment_dispatched_at: string | null;
  environment_dispatch_done: boolean | null;
  environment_dispatched_by: string | null;
  conversion_status?: string | null;
  conversion_responsible?: string | null;
  conversion_start_date?: string | null;
  conversion_end_date?: string | null;
  conversion_dispatched_at: string | null;
  conversion_dispatch_done: boolean | null;
  conversion_dispatched_by: string | null;
  is_deleted?: boolean | null;
  is_archived?: boolean | null;
  custom_fields?: Json | null;
  created_at: string;
  updated_at: string;
  [key: string]: any;
};

export type ProjectInsert = Partial<ProjectRow>;
export type ProjectUpdate = Partial<ProjectRow>;

export type TimelineEventType =
  | "auto"
  | "comment"
  | "field_change"
  | "status_change"
  | "file_upload"
  | "file_delete"
  | "bulk_edit"
  | "project_created"
  | "project_deleted"
  | "project_view"
  | "stage_change"
  | "secondary_product"
  | "roadmap_change"
  | "skills_action"
  | "button_action"
  | "ai_action"
  | "sync_action";

export type TimelineEventRow = {
  id: string;
  project_id: string;
  type: TimelineEventType | string;
  author: string;
  message: string;
  timestamp: string;
  metadata: Json | null;
};

export type TimelineEventInsert = {
  id?: string;
  project_id: string;
  type: TimelineEventType | string;
  author: string;
  message: string;
  timestamp?: string;
  metadata?: Json | null;
};

export type TimelineEventUpdate = Partial<TimelineEventInsert>;

export type AssistantKnowledgeFileRow = {
  id: string;
  article_id: string;
  file_path: string;
  file_name: string;
  modulo: string;
  secao: string;
  tem_video: boolean;
  categoria: string;
  sha256_hash: string;
  openai_file_id: string | null;
  vector_store_id: string;
  token_count: number | null;
  sync_status: string;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AssistantKnowledgeFileInsert = {
  id?: string;
  article_id: string;
  file_path: string;
  file_name: string;
  modulo: string;
  secao: string;
  tem_video?: boolean;
  categoria: string;
  sha256_hash: string;
  openai_file_id?: string | null;
  vector_store_id?: string;
  token_count?: number | null;
  sync_status?: string;
  last_synced_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type AssistantKnowledgeFileUpdate = Partial<AssistantKnowledgeFileInsert>;

export type CsCxNpsInvitationRow = {
  id: string;
  public_token: string;
  questionnaire_id: string;
  registry_office_id: string;
  product_id: string | null;
  contact_id: string | null;
  recipient_name: string;
  recipient_email: string | null;
  questionnaire_snapshot: Json;
  status: "PENDENTE" | "RESPONDIDO" | "CANCELADO";
  expires_at: string;
  responded_at: string | null;
  response_id: string | null;
  cancelled_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  first_accessed_at: string | null;
  last_accessed_at: string | null;
  access_count: number;
  last_access_city: string | null;
  last_access_region: string | null;
  last_access_country_code: string | null;
  last_access_timezone: string | null;
};

export type CsCxNpsInvitationInsert = {
  id?: string;
  public_token?: string;
  questionnaire_id: string;
  registry_office_id: string;
  product_id?: string | null;
  contact_id?: string | null;
  recipient_name: string;
  recipient_email?: string | null;
  questionnaire_snapshot: Json;
  status?: "PENDENTE" | "RESPONDIDO" | "CANCELADO";
  expires_at?: string;
  responded_at?: string | null;
  response_id?: string | null;
  cancelled_at?: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
  first_accessed_at?: string | null;
  last_accessed_at?: string | null;
  access_count?: number;
  last_access_city?: string | null;
  last_access_region?: string | null;
  last_access_country_code?: string | null;
  last_access_timezone?: string | null;
};

export type CsCxNpsInvitationUpdate = Partial<CsCxNpsInvitationInsert>;

export type CsCxNpsAccessEventRow = {
  id: string;
  invitation_id: string;
  accessed_at: string;
  city: string | null;
  region: string | null;
  country_code: string | null;
  timezone: string | null;
};

export type CsCxNpsAccessEventInsert = {
  id?: string;
  invitation_id: string;
  accessed_at?: string;
  city?: string | null;
  region?: string | null;
  country_code?: string | null;
  timezone?: string | null;
};

export type CsCxNpsAccessEventUpdate = Partial<CsCxNpsAccessEventInsert>;

export type ProjectKnowledgeTransitionRow = {
  id: string;
  project_id: string;
  status: "draft" | "completed";
  document_data: Json;
  signed_attachments: Json;
  pdf_storage_path: string | null;
  html_storage_path: string | null;
  email_dispatched_at: string | null;
  email_dispatch_done: boolean;
  email_dispatched_by: string | null;
  email_dispatch_skipped: boolean;
  email_dispatch_skip_reason: string | null;
  submitted_at: string | null;
  submitted_by: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ProjectKnowledgeTransitionInsert = {
  id?: string;
  project_id: string;
  status?: "draft" | "completed";
  document_data?: Json;
  signed_attachments?: Json;
  pdf_storage_path?: string | null;
  html_storage_path?: string | null;
  email_dispatched_at?: string | null;
  email_dispatch_done?: boolean;
  email_dispatched_by?: string | null;
  email_dispatch_skipped?: boolean;
  email_dispatch_skip_reason?: string | null;
  submitted_at?: string | null;
  submitted_by?: string | null;
  created_by?: string | null;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type ProjectKnowledgeTransitionUpdate = Partial<ProjectKnowledgeTransitionInsert>;

export type OperationalSystemRow = {
  id: string;
  slug: string;
  name: string;
  category: "orion" | "legacy";
  family: string;
  color_key: string;
  segment: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type OperationalSystemInsert = {
  id?: string;
  slug: string;
  name: string;
  category: "orion" | "legacy";
  family?: string;
  color_key?: string;
  segment?: string | null;
  display_order?: number;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type OperationalSystemUpdate = Partial<OperationalSystemInsert>;

export type OperationalRoleRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  badge_color: string;
  is_leadership: boolean;
  receives_dtc_transition: boolean;
  dtc_bucket: "diretoria" | "produtos" | "pos_implantacao" | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type OperationalRoleInsert = {
  id?: string;
  slug: string;
  name: string;
  description?: string | null;
  badge_color?: string;
  is_leadership?: boolean;
  receives_dtc_transition?: boolean;
  dtc_bucket?: "diretoria" | "produtos" | "pos_implantacao" | null;
  display_order?: number;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type OperationalRoleUpdate = Partial<OperationalRoleInsert>;

export type UserOperationalRoleRow = {
  user_id: string;
  role_id: string;
  created_at: string;
};

export type UserOperationalRoleInsert = {
  user_id: string;
  role_id: string;
  created_at?: string;
};

export type UserOperationalRoleUpdate = Partial<UserOperationalRoleInsert>;

export type UserOperationalSystemRow = {
  user_id: string;
  system_id: string;
  is_primary: boolean;
  created_at: string;
};

export type UserOperationalSystemInsert = {
  user_id: string;
  system_id: string;
  is_primary?: boolean;
  created_at?: string;
};

export type UserOperationalSystemUpdate = Partial<UserOperationalSystemInsert>;

export type NotificationRoutingRuleRow = {
  id: string;
  event_key: string;
  event_label: string;
  description: string | null;
  stage: string;
  is_active: boolean;
  filter_by_project_system: boolean;
  inapp_role_slugs: string[];
  inapp_teams: string[];
  email_to_role_slugs: string[];
  email_cc_role_slugs: string[];
  include_project_implementer: boolean;
  include_stage_responsible: boolean;
  include_admins_inapp: boolean;
  extra_emails: string[];
  extra_cc_emails: string[];
  updated_at: string;
  updated_by: string | null;
};

export type NotificationRoutingRuleInsert = {
  id?: string;
  event_key: string;
  event_label: string;
  description?: string | null;
  stage?: string;
  is_active?: boolean;
  filter_by_project_system?: boolean;
  inapp_role_slugs?: string[];
  inapp_teams?: string[];
  email_to_role_slugs?: string[];
  email_cc_role_slugs?: string[];
  include_project_implementer?: boolean;
  include_stage_responsible?: boolean;
  include_admins_inapp?: boolean;
  extra_emails?: string[];
  extra_cc_emails?: string[];
  updated_at?: string;
  updated_by?: string | null;
};

export type NotificationRoutingRuleUpdate = Partial<NotificationRoutingRuleInsert>;

export type ImplantadorVacationRow = {
  id: string;
  implantador_name: string;
  implantador_id: string | null;
  user_id: string | null;
  role_label: string | null;
  start_date: string;
  end_date: string;
  description: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ImplantadorVacationInsert = {
  id?: string;
  implantador_name: string;
  implantador_id?: string | null;
  user_id?: string | null;
  role_label?: string | null;
  start_date: string;
  end_date: string;
  description?: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type ImplantadorVacationUpdate = Partial<ImplantadorVacationInsert>;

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

export type CommercialPriorityRuleRow = {
  id: string;
  is_active: boolean;
  weight_mrr: number;
  weight_impl: number;
  maxima_mrr_threshold: number;
  alta_mrr_threshold: number;
  mrr_reference_ceiling: number;
  impl_per_week_ceiling: number;
  system_baseline_weeks: Record<string, number>;
  alert_stalled_days_priority: number;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type CommercialPriorityRuleInsert = {
  id?: string;
  is_active?: boolean;
  weight_mrr?: number;
  weight_impl?: number;
  maxima_mrr_threshold?: number;
  alta_mrr_threshold?: number;
  mrr_reference_ceiling?: number;
  impl_per_week_ceiling?: number;
  system_baseline_weeks?: Record<string, number>;
  alert_stalled_days_priority?: number;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type CommercialPriorityRuleUpdate = Partial<CommercialPriorityRuleInsert>;

export type CommercialBacklogEntryRow = {
  id: string;
  cod_pn: string;
  client_name_sheet: string;
  system_type: "Orion TN" | "Orion PRO" | "Orion REG";
  sales_order_number_sheet: number;
  contract_number: string | null;
  sale_date: string | null;
  training_date_sheet: string | null;
  sheet_status: CommercialSheetStatus;
  partial_delivery_note: string | null;
  matched_project_id: string | null;
  match_method: "sales_order" | "cod_pn" | "fuzzy_name" | "unmatched" | null;
  divergences: unknown;
  priority_level: CommercialPriorityLevel;
  internal_rank_order: number;
  priority_reasons: string[];
  commercial_agreement: boolean;
  commercial_agreement_reason: string | null;
  commercial_agreement_by: string | null;
  commercial_agreement_at: string | null;
  criticality_flags: unknown;
  last_synced_at: string;
  created_at: string;
  updated_at: string;
};

export type CommercialBacklogEntryInsert = {
  id?: string;
  cod_pn: string;
  client_name_sheet: string;
  system_type: "Orion TN" | "Orion PRO" | "Orion REG";
  sales_order_number_sheet?: number;
  contract_number?: string | null;
  sale_date?: string | null;
  training_date_sheet?: string | null;
  sheet_status?: CommercialSheetStatus;
  partial_delivery_note?: string | null;
  matched_project_id?: string | null;
  match_method?: "sales_order" | "cod_pn" | "fuzzy_name" | "unmatched" | null;
  divergences?: unknown;
  priority_level?: CommercialPriorityLevel;
  internal_rank_order?: number;
  priority_reasons?: string[];
  commercial_agreement?: boolean;
  commercial_agreement_reason?: string | null;
  commercial_agreement_by?: string | null;
  commercial_agreement_at?: string | null;
  criticality_flags?: unknown;
  last_synced_at?: string;
  created_at?: string;
  updated_at?: string;
};

export type CommercialBacklogEntryUpdate = Partial<CommercialBacklogEntryInsert>;

export type CommercialBacklogSyncRunRow = {
  id: string;
  source: "power_automate" | "windows_sync" | "hub_upload" | "n8n_webhook" | "recalc";
  file_sha256: string | null;
  triggered_by: string | null;
  rows_read: number;
  entries_upserted: number;
  matched_count: number;
  unmatched_count: number;
  divergences_count: number;
  status: "success" | "error";
  error_message: string | null;
  created_at: string;
};

export type CommercialBacklogSyncRunInsert = {
  id?: string;
  source: "power_automate" | "windows_sync" | "hub_upload" | "n8n_webhook" | "recalc";
  file_sha256?: string | null;
  triggered_by?: string | null;
  rows_read?: number;
  entries_upserted?: number;
  matched_count?: number;
  unmatched_count?: number;
  divergences_count?: number;
  status: "success" | "error";
  error_message?: string | null;
  created_at?: string;
};

export type CommercialBacklogSyncRunUpdate = Partial<CommercialBacklogSyncRunInsert>;

export type Tables<TableName extends string> =
  TableName extends "projects" ? ProjectRow
    : TableName extends "timeline_events" ? TimelineEventRow
    :
  TableName extends "analyst_agenda_entries" ? AnalystAgendaEntryRow
    : TableName extends "conversion_engines" ? ConversionEngineRow
    : TableName extends "conversion_homologation_rounds" ? ConversionHomologationRoundRow
    : TableName extends "conversion_round_items" ? ConversionRoundItemRow
    : TableName extends "conversion_artifacts" ? ConversionArtifactRow
    : TableName extends "chamados_processo_venda" ? ChamadoProcessoVendaRow
      : TableName extends "my_day_tasks" ? MyDayTaskRow
        : TableName extends "my_day_preferences" ? MyDayPreferencesRow
          : TableName extends "my_day_boards" ? MyDayBoardRow
            : TableName extends "my_day_board_columns" ? MyDayBoardColumnRow
              : TableName extends "my_day_board_cards" ? MyDayBoardCardRow
                : TableName extends "cs_cx_contacts" ? CsCxContactRow
                  : TableName extends "cs_cx_registry_offices" ? CsCxRegistryOfficeRow
                  : TableName extends "orion_update_products" ? OrionUpdateProductRow
                    : TableName extends "orion_update_versions" ? OrionUpdateVersionRow
                      : TableName extends "orion_update_media" ? OrionUpdateMediaRow
                        : TableName extends "orion_update_posts" ? OrionUpdatePostRow
                          : TableName extends "orion_update_reads" ? OrionUpdateReadRow
                            : TableName extends "orion_update_reactions" ? OrionUpdateReactionRow
                              : TableName extends "orion_update_shares" ? OrionUpdateShareRow
                                : TableName extends "orion_update_suggestions" ? OrionUpdateSuggestionRow
                                  : TableName extends "orion_update_audit" ? OrionUpdateAuditRow
                                    : TableName extends "secondary_product_catalog" ? SecondaryProductCatalogRow
                                      : TableName extends "secondary_tickets" ? SecondaryTicketRow
                                        : TableName extends "project_secondary_ticket_links" ? ProjectSecondaryTicketLinkRow
                                      : TableName extends "automation_dispatches" ? AutomationDispatchRow
                                         : TableName extends "notifications" ? NotificationRow
                                           : TableName extends "user_topic_affinities" ? UserTopicAffinityRow
                                             : TableName extends "assistant_knowledge_files" ? AssistantKnowledgeFileRow
                                              : TableName extends "cs_cx_nps_invitations" ? CsCxNpsInvitationRow
                                              : TableName extends "cs_cx_nps_access_events" ? CsCxNpsAccessEventRow
                                              : TableName extends "project_credentials" ? ProjectCredentialsRow
                                              : TableName extends "project_knowledge_transitions" ? ProjectKnowledgeTransitionRow
                                              : TableName extends "operational_systems" ? OperationalSystemRow
                                              : TableName extends "operational_roles" ? OperationalRoleRow
                                              : TableName extends "user_operational_roles" ? UserOperationalRoleRow
                                              : TableName extends "user_operational_systems" ? UserOperationalSystemRow
                                              : TableName extends "notification_routing_rules" ? NotificationRoutingRuleRow
                                              : TableName extends "implantador_vacations" ? ImplantadorVacationRow
                                              : TableName extends "commercial_priority_rules" ? CommercialPriorityRuleRow
                                              : TableName extends "commercial_backlog_entries" ? CommercialBacklogEntryRow
                                              : TableName extends "commercial_backlog_sync_runs" ? CommercialBacklogSyncRunRow
                                    : UntypedSupabaseShape;

export type TablesInsert<TableName extends string> =
  TableName extends "projects" ? ProjectInsert
    : TableName extends "timeline_events" ? TimelineEventInsert
    :
  TableName extends "analyst_agenda_entries" ? AnalystAgendaEntryInsert
    : TableName extends "conversion_engines" ? ConversionEngineInsert
    : TableName extends "conversion_homologation_rounds" ? ConversionHomologationRoundInsert
    : TableName extends "conversion_round_items" ? ConversionRoundItemInsert
    : TableName extends "conversion_artifacts" ? ConversionArtifactInsert
    : TableName extends "chamados_processo_venda" ? ChamadoProcessoVendaInsert
      : TableName extends "my_day_tasks" ? MyDayTaskInsert
        : TableName extends "my_day_preferences" ? MyDayPreferencesInsert
          : TableName extends "my_day_boards" ? MyDayBoardInsert
            : TableName extends "my_day_board_columns" ? MyDayBoardColumnInsert
              : TableName extends "my_day_board_cards" ? MyDayBoardCardInsert
                : TableName extends "cs_cx_contacts" ? CsCxContactInsert
                  : TableName extends "cs_cx_registry_offices" ? CsCxRegistryOfficeInsert
                  : TableName extends "orion_update_products" ? OrionUpdateProductInsert
                    : TableName extends "orion_update_versions" ? OrionUpdateVersionInsert
                      : TableName extends "orion_update_media" ? OrionUpdateMediaInsert
                        : TableName extends "orion_update_posts" ? OrionUpdatePostInsert
                          : TableName extends "orion_update_reads" ? OrionUpdateReadInsert
                            : TableName extends "orion_update_reactions" ? OrionUpdateReactionInsert
                              : TableName extends "orion_update_shares" ? OrionUpdateShareInsert
                                : TableName extends "orion_update_suggestions" ? OrionUpdateSuggestionInsert
                                  : TableName extends "orion_update_audit" ? OrionUpdateAuditInsert
                                    : TableName extends "secondary_product_catalog" ? SecondaryProductCatalogInsert
                                      : TableName extends "secondary_tickets" ? SecondaryTicketInsert
                                        : TableName extends "project_secondary_ticket_links" ? ProjectSecondaryTicketLinkInsert
                                      : TableName extends "automation_dispatches" ? AutomationDispatchInsert
                                         : TableName extends "notifications" ? NotificationInsert
                                           : TableName extends "user_topic_affinities" ? UserTopicAffinityInsert
                                             : TableName extends "assistant_knowledge_files" ? AssistantKnowledgeFileInsert
                                              : TableName extends "cs_cx_nps_invitations" ? CsCxNpsInvitationInsert
                                              : TableName extends "cs_cx_nps_access_events" ? CsCxNpsAccessEventInsert
                                              : TableName extends "project_credentials" ? ProjectCredentialsInsert
                                              : TableName extends "project_knowledge_transitions" ? ProjectKnowledgeTransitionInsert
                                              : TableName extends "operational_systems" ? OperationalSystemInsert
                                              : TableName extends "operational_roles" ? OperationalRoleInsert
                                              : TableName extends "user_operational_roles" ? UserOperationalRoleInsert
                                              : TableName extends "user_operational_systems" ? UserOperationalSystemInsert
                                              : TableName extends "notification_routing_rules" ? NotificationRoutingRuleInsert
                                              : TableName extends "implantador_vacations" ? ImplantadorVacationInsert
                                              : TableName extends "commercial_priority_rules" ? CommercialPriorityRuleInsert
                                              : TableName extends "commercial_backlog_entries" ? CommercialBacklogEntryInsert
                                              : TableName extends "commercial_backlog_sync_runs" ? CommercialBacklogSyncRunInsert
                                    : UntypedSupabaseShape;

export type TablesUpdate<TableName extends string> =
  TableName extends "projects" ? ProjectUpdate
    : TableName extends "timeline_events" ? TimelineEventUpdate
    :
  TableName extends "analyst_agenda_entries" ? AnalystAgendaEntryUpdate
    : TableName extends "conversion_engines" ? ConversionEngineUpdate
    : TableName extends "conversion_homologation_rounds" ? ConversionHomologationRoundUpdate
    : TableName extends "conversion_round_items" ? ConversionRoundItemUpdate
    : TableName extends "conversion_artifacts" ? ConversionArtifactUpdate
    : TableName extends "chamados_processo_venda" ? ChamadoProcessoVendaUpdate
      : TableName extends "my_day_tasks" ? MyDayTaskUpdate
        : TableName extends "my_day_preferences" ? MyDayPreferencesUpdate
          : TableName extends "my_day_boards" ? MyDayBoardUpdate
            : TableName extends "my_day_board_columns" ? MyDayBoardColumnUpdate
              : TableName extends "my_day_board_cards" ? MyDayBoardCardUpdate
                : TableName extends "cs_cx_contacts" ? CsCxContactUpdate
                  : TableName extends "cs_cx_registry_offices" ? CsCxRegistryOfficeUpdate
                  : TableName extends "orion_update_products" ? OrionUpdateProductUpdate
                    : TableName extends "orion_update_versions" ? OrionUpdateVersionUpdate
                      : TableName extends "orion_update_media" ? OrionUpdateMediaUpdate
                        : TableName extends "orion_update_posts" ? OrionUpdatePostUpdate
                          : TableName extends "orion_update_reads" ? OrionUpdateReadUpdate
                            : TableName extends "orion_update_reactions" ? OrionUpdateReactionUpdate
                              : TableName extends "orion_update_shares" ? OrionUpdateShareUpdate
                                : TableName extends "orion_update_suggestions" ? OrionUpdateSuggestionUpdate
                                  : TableName extends "orion_update_audit" ? OrionUpdateAuditUpdate
                                    : TableName extends "secondary_product_catalog" ? SecondaryProductCatalogUpdate
                                      : TableName extends "secondary_tickets" ? SecondaryTicketUpdate
                                        : TableName extends "project_secondary_ticket_links" ? ProjectSecondaryTicketLinkUpdate
                                      : TableName extends "automation_dispatches" ? AutomationDispatchUpdate
                                         : TableName extends "notifications" ? NotificationUpdate
                                           : TableName extends "user_topic_affinities" ? UserTopicAffinityUpdate
                                             : TableName extends "assistant_knowledge_files" ? AssistantKnowledgeFileUpdate
                                              : TableName extends "cs_cx_nps_invitations" ? CsCxNpsInvitationUpdate
                                              : TableName extends "cs_cx_nps_access_events" ? CsCxNpsAccessEventUpdate
                                              : TableName extends "project_credentials" ? ProjectCredentialsUpdate
                                              : TableName extends "project_knowledge_transitions" ? ProjectKnowledgeTransitionUpdate
                                              : TableName extends "operational_systems" ? OperationalSystemUpdate
                                              : TableName extends "operational_roles" ? OperationalRoleUpdate
                                              : TableName extends "user_operational_roles" ? UserOperationalRoleUpdate
                                              : TableName extends "user_operational_systems" ? UserOperationalSystemUpdate
                                              : TableName extends "notification_routing_rules" ? NotificationRoutingRuleUpdate
                                              : TableName extends "implantador_vacations" ? ImplantadorVacationUpdate
                                              : TableName extends "commercial_priority_rules" ? CommercialPriorityRuleUpdate
                                              : TableName extends "commercial_backlog_entries" ? CommercialBacklogEntryUpdate
                                              : TableName extends "commercial_backlog_sync_runs" ? CommercialBacklogSyncRunUpdate
                                    : UntypedSupabaseShape;
