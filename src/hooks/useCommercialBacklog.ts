import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type {
  CommercialBacklogEntryRow,
  CommercialBacklogSyncRunRow,
  CommercialPriorityRuleRow,
} from "@/integrations/supabase/types";

export interface CommercialBacklogEntryWithProject extends CommercialBacklogEntryRow {
  project?: {
    id: string;
    client_name: string;
    ticket_number: string | null;
    system_type: string;
    global_status: string | null;
    sales_order_number: number | null;
    implementation_status: string | null;
    conversion_status: string | null;
  } | null;
}

export interface SyncBacklogResponse {
  ok: boolean;
  mode?: "n8n_webhook" | "edge_direct";
  sheetFound?: string;
  zeroStorage?: boolean;
  fileSha256?: string;
  stats?: {
    rows_read?: number;
    entries_upserted?: number;
    matched_count?: number;
    unmatched_count?: number;
    divergences_count?: number;
    removed_count?: number;
  };
  entries_upserted?: number;
  matched_count?: number;
  unmatched_count?: number;
  divergences_count?: number;
  conflicts_count?: number;
  error?: string;
  message?: string;
}

export const COMMERCIAL_BACKLOG_KEYS = {
  entries: ["commercialBacklogEntries"] as const,
  byProjectMap: ["commercialBacklogByProjectMap"] as const,
  byProjectPrefix: ["commercialBacklogByProject"] as const,
  byProject: (projectId: string | null | undefined) =>
    ["commercialBacklogByProject", projectId ?? "none"] as const,
  runs: ["commercialBacklogSyncRuns"] as const,
  rules: ["commercialPriorityRules"] as const,
};

const LIGHTWEIGHT_ENTRY_SELECT =
  "id, cod_pn, client_name_sheet, system_type, sales_order_number_sheet, contract_number, sale_date, training_date_sheet, sheet_status, partial_delivery_note, matched_project_id, match_method, divergences, priority_level, internal_rank_order, priority_reasons, commercial_agreement, commercial_agreement_reason, commercial_agreement_by, commercial_agreement_at, criticality_flags, last_synced_at, created_at, updated_at";

export function useCommercialBacklogEntries() {
  return useQuery({
    queryKey: COMMERCIAL_BACKLOG_KEYS.entries,
    queryFn: async (): Promise<CommercialBacklogEntryWithProject[]> => {
      const { data, error } = await supabase
        .from("commercial_backlog_entries")
        .select(
          `
          *,
          project:projects!commercial_backlog_entries_matched_project_id_fkey (
            id,
            client_name,
            ticket_number,
            system_type,
            global_status,
            sales_order_number,
            implementation_status,
            conversion_status
          )
        `,
        )
        .order("internal_rank_order", { ascending: true })
        .order("sale_date", { ascending: true, nullsFirst: false });

      if (error) throw error;
      return (data ?? []) as unknown as CommercialBacklogEntryWithProject[];
    },
    staleTime: 1000 * 60 * 2,
  });
}

export function useCommercialBacklogByProjectMap(enabled = true) {
  return useQuery({
    queryKey: COMMERCIAL_BACKLOG_KEYS.byProjectMap,
    enabled,
    queryFn: async (): Promise<Map<string, CommercialBacklogEntryRow>> => {
      const { data, error } = await supabase
        .from("commercial_backlog_entries")
        .select(LIGHTWEIGHT_ENTRY_SELECT)
        .not("matched_project_id", "is", null)
        .neq("sheet_status", "removed_from_sheet")
        .order("internal_rank_order", { ascending: true })
        .order("sale_date", { ascending: true, nullsFirst: false });

      if (error) throw error;

      const map = new Map<string, CommercialBacklogEntryRow>();
      for (const row of (data ?? []) as unknown as CommercialBacklogEntryRow[]) {
        if (row.matched_project_id && !map.has(row.matched_project_id)) {
          map.set(row.matched_project_id, row);
        }
      }
      return map;
    },
    staleTime: 1000 * 60 * 2,
  });
}

export function useProjectCommercialBacklog(projectId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: COMMERCIAL_BACKLOG_KEYS.byProject(projectId),
    enabled: Boolean(enabled && projectId),
    queryFn: async (): Promise<CommercialBacklogEntryRow | null> => {
      if (!projectId) return null;
      const { data, error } = await supabase
        .from("commercial_backlog_entries")
        .select(LIGHTWEIGHT_ENTRY_SELECT)
        .eq("matched_project_id", projectId)
        .neq("sheet_status", "removed_from_sheet")
        .order("internal_rank_order", { ascending: true })
        .order("sale_date", { ascending: true, nullsFirst: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return (data ?? null) as unknown as CommercialBacklogEntryRow | null;
    },
    staleTime: 1000 * 60 * 2,
  });
}

export function useCommercialBacklogSyncRuns() {
  return useQuery({
    queryKey: COMMERCIAL_BACKLOG_KEYS.runs,
    queryFn: async (): Promise<CommercialBacklogSyncRunRow[]> => {
      const { data, error } = await supabase
        .from("commercial_backlog_sync_runs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20);

      if (error) throw error;
      return (data ?? []) as CommercialBacklogSyncRunRow[];
    },
    staleTime: 1000 * 60,
  });
}

export function useCommercialPriorityRules(enabled = true) {
  return useQuery({
    queryKey: COMMERCIAL_BACKLOG_KEYS.rules,
    enabled,
    queryFn: async (): Promise<CommercialPriorityRuleRow | null> => {
      const { data, error } = await supabase
        .from("commercial_priority_rules")
        .select("*")
        .eq("is_active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return (data ?? null) as CommercialPriorityRuleRow | null;
    },
    staleTime: 1000 * 60 * 5,
  });
}

export function useSyncCommercialBacklog() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (file: File): Promise<SyncBacklogResponse> => {
      const formData = new FormData();
      formData.append("file", file, file.name);
      formData.append("source", "hub_upload");

      const { data, error } = await supabase.functions.invoke<SyncBacklogResponse>("sync-commercial-backlog", {
        body: formData,
      });

      if (error) {
        throw new Error(error.message || "Falha ao sincronizar a planilha comercial.");
      }
      if (!data?.ok) {
        throw new Error(data?.message || "A sincronização retornou um erro inesperado.");
      }
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: COMMERCIAL_BACKLOG_KEYS.entries });
      queryClient.invalidateQueries({ queryKey: COMMERCIAL_BACKLOG_KEYS.byProjectMap });
      queryClient.invalidateQueries({ queryKey: COMMERCIAL_BACKLOG_KEYS.byProjectPrefix });
      queryClient.invalidateQueries({ queryKey: COMMERCIAL_BACKLOG_KEYS.runs });
      queryClient.invalidateQueries({ queryKey: ["projectsList"] });
    },
  });
}

export function useUpdateCommercialAgreement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      id: string;
      commercial_agreement: boolean;
      commercial_agreement_reason: string | null;
    }) => {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id ?? null;

      const updatePayload = params.commercial_agreement
        ? {
            commercial_agreement: true,
            commercial_agreement_reason: params.commercial_agreement_reason,
            commercial_agreement_by: userId,
            commercial_agreement_at: new Date().toISOString(),
            priority_level: "acordo_comercial" as const,
            internal_rank_order: 100,
          }
        : {
            commercial_agreement: false,
            commercial_agreement_reason: null,
            commercial_agreement_by: null,
            commercial_agreement_at: null,
            priority_level: "padrao" as const,
            internal_rank_order: 400,
          };

      const { data, error } = await supabase
        .from("commercial_backlog_entries")
        .update(updatePayload)
        .eq("id", params.id)
        .select("*")
        .single();

      if (error) throw error;
      return data as CommercialBacklogEntryRow;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: COMMERCIAL_BACKLOG_KEYS.entries });
      queryClient.invalidateQueries({ queryKey: COMMERCIAL_BACKLOG_KEYS.byProjectMap });
      queryClient.invalidateQueries({ queryKey: COMMERCIAL_BACKLOG_KEYS.byProjectPrefix });
    },
  });
}

export function useUpdateCommercialPriorityRules() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      id: string;
      weight_mrr: number;
      weight_impl: number;
      maxima_mrr_threshold: number;
      alta_mrr_threshold: number;
      mrr_reference_ceiling: number;
      impl_per_week_ceiling: number;
      alert_stalled_days_priority: number;
    }) => {
      const { data: userData } = await supabase.auth.getUser();
      const { id, ...fields } = params;
      const { data, error } = await supabase
        .from("commercial_priority_rules")
        .update({
          ...fields,
          updated_by: userData.user?.id ?? null,
        })
        .eq("id", id)
        .select("*")
        .single();

      if (error) throw error;
      return data as CommercialPriorityRuleRow;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: COMMERCIAL_BACKLOG_KEYS.rules });
    },
  });
}
