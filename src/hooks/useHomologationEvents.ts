import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface HomologationEvent {
  id: string;
  projectId: string;
  queueId: string | null;
  roundId: string | null;
  timestamp: Date;
  fromStatus: string;
  toStatus: string;
  performedBy: string | null;
  performedByName: string;
  notes: string | null;
  issuesCount: number;
}

interface RawEvent {
  id: string;
  project_id: string;
  queue_id?: string | null;
  round_id?: string | null;
  timestamp: string;
  from_status: string;
  to_status: string;
  performed_by: string | null;
  performed_by_name: string;
  notes: string | null;
  issues_count: number;
}

function mapEvent(raw: RawEvent): HomologationEvent {
  return {
    id: raw.id,
    projectId: raw.project_id,
    queueId: raw.queue_id ?? null,
    roundId: raw.round_id ?? null,
    timestamp: new Date(raw.timestamp),
    fromStatus: raw.from_status,
    toStatus: raw.to_status,
    performedBy: raw.performed_by,
    performedByName: raw.performed_by_name,
    notes: raw.notes,
    issuesCount: raw.issues_count || 0,
  };
}

export function useHomologationEvents(projectId: string | null) {
  const queryClient = useQueryClient();

  const {
    data: events = [],
    isLoading: loading,
    refetch,
  } = useQuery({
    queryKey: ["homologationEvents", projectId],
    enabled: Boolean(projectId),
    queryFn: async (): Promise<HomologationEvent[]> => {
      if (!projectId) return [];
      const { data, error } = await supabase
        .from("homologation_events")
        .select("*")
        .eq("project_id", projectId)
        .order("timestamp", { ascending: false });

      if (error) throw error;
      return (data || []).map((row) => mapEvent(row as RawEvent));
    },
  });

  const logEvent = useCallback(
    async (params: {
      fromStatus: string;
      toStatus: string;
      notes: string | null;
      issuesCount?: number;
      performedByName: string;
      queueId?: string | null;
      roundId?: string | null;
    }) => {
      if (!projectId) return null;

      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        const { data, error } = await supabase
          .from("homologation_events")
          .insert({
            project_id: projectId,
            queue_id: params.queueId ?? null,
            round_id: params.roundId ?? null,
            from_status: params.fromStatus,
            to_status: params.toStatus,
            performed_by: user?.id || null,
            performed_by_name: params.performedByName,
            notes: params.notes,
            issues_count: params.issuesCount || 0,
          })
          .select()
          .single();

        if (error) throw error;
        const newEvent = mapEvent(data as RawEvent);
        queryClient.invalidateQueries({ queryKey: ["homologationEvents", projectId] });
        return newEvent;
      } catch (err) {
        console.error("Error logging homologation event:", err);
        toast.error("Erro ao registrar evento de homologação");
        return null;
      }
    },
    [projectId, queryClient],
  );

  return {
    events: projectId ? events : [],
    loading: projectId ? loading : false,
    logEvent,
    refetch,
  };
}
