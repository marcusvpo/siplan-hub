import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type {
  NotificationRoutingRuleRow,
  NotificationRoutingRuleUpdate,
} from "@/integrations/supabase/types";

export interface ResolvedRoutingInAppUser {
  id: string;
  full_name: string;
  email: string;
  reason: string;
  on_vacation: boolean;
}

export interface ResolvedRoutingRecipients {
  is_active: boolean;
  event_key: string;
  system_type: string | null;
  system_slug: string | null;
  inapp_user_ids: string[];
  inapp_users: ResolvedRoutingInAppUser[];
  to_emails: string[];
  cc_emails: string[];
  all_emails: string[];
}

export const ROUTING_RULES_QUERY_KEY = ["notificationRoutingRules"] as const;

export function useNotificationRoutingRules() {
  const queryClient = useQueryClient();

  const rulesQuery = useQuery<NotificationRoutingRuleRow[]>({
    queryKey: ROUTING_RULES_QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notification_routing_rules")
        .select("*")
        .order("event_label", { ascending: true });

      if (error) throw error;
      return (data ?? []) as NotificationRoutingRuleRow[];
    },
    staleTime: 60_000,
  });

  const updateRule = useMutation({
    mutationFn: async ({
      id,
      updates,
    }: {
      id: string;
      updates: NotificationRoutingRuleUpdate;
    }) => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const { data, error } = await supabase
        .from("notification_routing_rules")
        .update({
          ...updates,
          updated_at: new Date().toISOString(),
          updated_by: user?.id ?? null,
        })
        .eq("id", id)
        .select("*")
        .single();

      if (error) throw error;
      return data as NotificationRoutingRuleRow;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ROUTING_RULES_QUERY_KEY });
    },
  });

  return {
    rules: rulesQuery.data ?? [],
    isLoading: rulesQuery.isLoading,
    error: rulesQuery.error,
    refetch: rulesQuery.refetch,
    updateRule,
  };
}

export function usePreviewRoutingRecipients(
  eventKey: string | null,
  systemType?: string | null,
  projectId?: string | null
) {
  return useQuery<ResolvedRoutingRecipients | null>({
    queryKey: ["previewRoutingRecipients", eventKey, systemType ?? null, projectId ?? null],
    enabled: Boolean(eventKey),
    queryFn: async () => {
      if (!eventKey) return null;
      const { data, error } = await supabase.rpc("resolve_event_routing_recipients", {
        p_event_key: eventKey,
        p_project_id: projectId ?? null,
        p_system_type: systemType ?? null,
      });

      if (error) throw error;
      return (data ?? null) as ResolvedRoutingRecipients | null;
    },
    staleTime: 15_000,
  });
}
