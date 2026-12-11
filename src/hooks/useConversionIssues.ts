import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { ConversionIssueKind } from "@/types/conversion";
import { toast } from "sonner";

export interface ConversionIssue {
  id: string;
  projectId: string;
  queueId: string | null;
  roundId: string | null;
  clientName?: string;
  ticketNumber?: string;
  projectGlobalStatus?: string | null;
  projectConversionStatus?: string | null;
  title: string;
  description: string;
  issueKind: ConversionIssueKind;
  status: "open" | "in_progress" | "resolved" | "closed";
  priority: "low" | "medium" | "high" | "critical";
  ticketNumber0800: string | null;
  externalLink: string | null;
  assignedTo: string | null;
  assignedToName: string | null;
  reportedBy: string;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
  resolvedBy: string | null;
  resolvedByName: string | null;
  resolutionNotes: string | null;
}

export interface CreateConversionIssueInput {
  projectId: string;
  queueId?: string | null;
  roundId?: string | null;
  title: string;
  description: string;
  issueKind?: ConversionIssueKind;
  status: ConversionIssue["status"];
  priority: ConversionIssue["priority"];
  ticketNumber0800: string | null;
  externalLink?: string | null;
  assignedTo: string | null;
  assignedToName?: string | null;
  reportedBy: string;
}

export interface EditConversionIssueInput {
  id: string;
  targetProjectId: string;
  title: string;
  description: string;
  issueKind: ConversionIssueKind;
  priority: ConversionIssue["priority"];
  ticketNumber0800: string | null;
  externalLink: string | null;
  assignedTo: string | null;
  assignedToName: string | null;
}

const PRIORITY_WEIGHT: Record<ConversionIssue["priority"], number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export const ISSUE_KIND_LABELS: Record<ConversionIssueKind, string> = {
  post_golive: "Pós-Implantação",
  pending_leg: "Sistema / Perna Pendente",
  homologation_followup: "Complemento de Homologação",
};

export function useConversionIssues(projectId?: string) {
  const queryClient = useQueryClient();
  const queryKey = projectId
    ? (["conversionIssues", projectId] as const)
    : (["conversionIssues"] as const);

  const {
    data: issues = [],
    isLoading,
    error,
  } = useQuery({
    queryKey,
    queryFn: async (): Promise<ConversionIssue[]> => {
      let query = supabase.from("conversion_issues").select(`
          *,
          projects (
            client_name,
            ticket_number,
            global_status,
            conversion_status
          )
        `);

      if (projectId) {
        query = query.eq("project_id", projectId);
      }

      const { data, error: fetchError } = await query.order("created_at", {
        ascending: false,
      });

      if (fetchError) throw fetchError;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mapped = (data || []).map((item: any): ConversionIssue => ({
        id: item.id,
        projectId: item.project_id,
        queueId: item.queue_id ?? null,
        roundId: item.round_id ?? null,
        clientName: item.projects?.client_name,
        ticketNumber: item.projects?.ticket_number,
        projectGlobalStatus: item.projects?.global_status ?? null,
        projectConversionStatus: item.projects?.conversion_status ?? null,
        title: item.title,
        description: item.description,
        issueKind: (item.issue_kind as ConversionIssueKind) || "post_golive",
        status: item.status,
        priority: item.priority,
        ticketNumber0800: item.ticket_number_0800,
        externalLink: item.external_link ?? null,
        assignedTo: item.assigned_to,
        assignedToName: item.assigned_to_name ?? null,
        reportedBy: item.reported_by,
        createdAt: new Date(item.created_at),
        updatedAt: new Date(item.updated_at),
        resolvedAt: item.resolved_at ? new Date(item.resolved_at) : null,
        resolvedBy: item.resolved_by,
        resolvedByName: item.resolved_by_name ?? null,
        resolutionNotes: item.resolution_notes,
      }));

      return mapped.sort((a, b) => {
        const pDiff = (PRIORITY_WEIGHT[a.priority] ?? 2) - (PRIORITY_WEIGHT[b.priority] ?? 2);
        if (pDiff !== 0) return pDiff;
        return b.createdAt.getTime() - a.createdAt.getTime();
      });
    },
  });

  const invalidateQueries = (targetProjectId?: string) => {
    queryClient.invalidateQueries({ queryKey: ["conversionIssues"] });
    queryClient.invalidateQueries({ queryKey: ["myDay"] });
    if (targetProjectId) {
      queryClient.invalidateQueries({ queryKey: ["conversionIssues", targetProjectId] });
    }
    if (targetProjectId || projectId) {
      queryClient.invalidateQueries({
        queryKey: ["projectDetails", targetProjectId || projectId],
      });
    }
  };

  const createIssue = useMutation({
    mutationFn: async (issue: CreateConversionIssueInput) => {
      const normalizedLink = issue.externalLink?.trim() || null;
      const { data, error: insertError } = await supabase
        .from("conversion_issues")
        .insert({
          project_id: issue.projectId,
          queue_id: issue.queueId ?? null,
          round_id: issue.roundId ?? null,
          title: issue.title.trim(),
          description: issue.description.trim(),
          issue_kind: issue.issueKind || "post_golive",
          status: issue.status,
          priority: issue.priority,
          ticket_number_0800: issue.ticketNumber0800?.trim() || null,
          external_link: normalizedLink,
          assigned_to: issue.assignedTo,
          assigned_to_name: issue.assignedToName ?? null,
          reported_by: issue.reportedBy,
        })
        .select()
        .single();

      if (insertError) throw insertError;
      return data;
    },
    onSuccess: (data) => {
      invalidateQueries(data.project_id);
      toast.success("Pendência de conversão cadastrada com sucesso!");
    },
    onError: (err) => {
      console.error("Error creating conversion issue:", err);
      toast.error("Erro ao cadastrar pendência de conversão.");
    },
  });

  const updateIssue = useMutation({
    mutationFn: async ({
      id,
      updates,
      targetProjectId,
    }: {
      id: string;
      updates: Record<string, unknown>;
      targetProjectId: string;
    }) => {
      const { data, error: updateError } = await supabase
        .from("conversion_issues")
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select()
        .single();

      if (updateError) throw updateError;
      return { data, targetProjectId };
    },
    onSuccess: ({ targetProjectId }) => {
      invalidateQueries(targetProjectId);
      toast.success("Pendência atualizada com sucesso!");
    },
    onError: (err) => {
      console.error("Error updating conversion issue:", err);
      toast.error("Erro ao atualizar pendência.");
    },
  });

  const editIssue = useMutation({
    mutationFn: async (input: EditConversionIssueInput) => {
      const { data, error: updateError } = await supabase
        .from("conversion_issues")
        .update({
          title: input.title.trim(),
          description: input.description.trim(),
          issue_kind: input.issueKind,
          priority: input.priority,
          ticket_number_0800: input.ticketNumber0800?.trim() || null,
          external_link: input.externalLink?.trim() || null,
          assigned_to: input.assignedTo,
          assigned_to_name: input.assignedToName,
          updated_at: new Date().toISOString(),
        })
        .eq("id", input.id)
        .select()
        .single();

      if (updateError) throw updateError;
      return { data, targetProjectId: input.targetProjectId };
    },
    onSuccess: ({ targetProjectId }) => {
      invalidateQueries(targetProjectId);
      toast.success("Pendência editada com sucesso!");
    },
    onError: (err) => {
      console.error("Error editing conversion issue:", err);
      toast.error("Erro ao salvar alterações na pendência.");
    },
  });

  const resolveIssue = useMutation({
    mutationFn: async ({
      id,
      notes,
      resolvedByUserId,
      resolvedByName,
      targetProjectId,
    }: {
      id: string;
      notes: string;
      resolvedByUserId: string;
      resolvedByName?: string | null;
      targetProjectId: string;
    }) => {
      const { data, error: resolveError } = await supabase
        .from("conversion_issues")
        .update({
          status: "resolved",
          resolution_notes: notes.trim(),
          resolved_at: new Date().toISOString(),
          resolved_by: resolvedByUserId,
          resolved_by_name: resolvedByName ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select()
        .single();

      if (resolveError) throw resolveError;
      return { data, targetProjectId };
    },
    onSuccess: ({ targetProjectId }) => {
      invalidateQueries(targetProjectId);
      toast.success("Pendência marcada como resolvida!");
    },
    onError: (err) => {
      console.error("Error resolving conversion issue:", err);
      toast.error("Erro ao resolver pendência.");
    },
  });

  const reopenIssue = useMutation({
    mutationFn: async ({
      id,
      targetProjectId,
    }: {
      id: string;
      targetProjectId: string;
    }) => {
      const { data, error: reopenError } = await supabase
        .from("conversion_issues")
        .update({
          status: "open",
          resolved_at: null,
          resolved_by: null,
          resolved_by_name: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select()
        .single();

      if (reopenError) throw reopenError;
      return { data, targetProjectId };
    },
    onSuccess: ({ targetProjectId }) => {
      invalidateQueries(targetProjectId);
      toast.success("Pendência reaberta!");
    },
    onError: (err) => {
      console.error("Error reopening conversion issue:", err);
      toast.error("Erro ao reabrir pendência.");
    },
  });

  const deleteIssue = useMutation({
    mutationFn: async ({
      id,
      targetProjectId,
    }: {
      id: string;
      targetProjectId: string;
    }) => {
      const { error: deleteError } = await supabase
        .from("conversion_issues")
        .delete()
        .eq("id", id);

      if (deleteError) throw deleteError;
      return { id, targetProjectId };
    },
    onSuccess: ({ targetProjectId }) => {
      invalidateQueries(targetProjectId);
      toast.success("Pendência excluída com sucesso.");
    },
    onError: (err) => {
      console.error("Error deleting conversion issue:", err);
      toast.error("Erro ao excluir pendência.");
    },
  });

  return {
    issues,
    isLoading,
    error,
    createIssue,
    updateIssue,
    editIssue,
    resolveIssue,
    reopenIssue,
    deleteIssue,
    refetch: () => queryClient.invalidateQueries({ queryKey }),
  };
}
