import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export type CompleteConversionIssuePriority = "low" | "medium" | "high" | "critical";

/** Pendência enviada à RPC `complete_conversion` (vira `conversion_issues`). */
export interface CompleteConversionIssueInput {
  title: string;
  description?: string | null;
  priority?: CompleteConversionIssuePriority;
  /** Padrão no banco: analista da fila. */
  assigned_to?: string | null;
  ticket_number_0800?: string | null;
  source_round_item_id?: string | null;
}

export interface CompleteConversionArgs {
  p_queue_id: string;
  p_issues: CompleteConversionIssueInput[];
  /** Só para invalidar o cache do projeto; não vai para a RPC. */
  projectId?: string | null;
}

export interface CompleteConversionReturns {
  queue_id: string;
  issues_created: number;
  completed_with_issues: boolean;
}

const COMPLETE_ERROR_MESSAGES: Record<string, string> = {
  already_done: "Esta conversão já foi concluída.",
  forbidden: "Você não tem permissão para concluir esta conversão.",
  issue_title_required: "Toda pendência precisa de um título.",
  not_authenticated: "Sessão expirada. Faça login novamente.",
  queue_not_found: "Registro da fila de conversão não encontrado.",
};

export function formatCompleteConversionError(err: unknown): string {
  const message =
    err && typeof err === "object" && "message" in err &&
    typeof (err as { message?: unknown }).message === "string"
      ? (err as { message: string }).message
      : "";
  for (const [key, translated] of Object.entries(COMPLETE_ERROR_MESSAGES)) {
    if (message.includes(key)) return translated;
  }
  return "Não foi possível concluir a conversão.";
}

type CompleteConversionRpc = (
  fn: "complete_conversion",
  args: { p_queue_id: string; p_issues: CompleteConversionIssueInput[] },
) => Promise<{ data: unknown; error: unknown }>;

export function useCompleteConversion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (args: CompleteConversionArgs): Promise<CompleteConversionReturns> => {
      // A RPC ainda não está no types.ts gerado: cast mínimo.
      const rpc = supabase.rpc.bind(supabase) as unknown as CompleteConversionRpc;
      const { data, error } = await rpc("complete_conversion", {
        p_queue_id: args.p_queue_id,
        p_issues: args.p_issues ?? [],
      });
      if (error) throw error;
      return data as CompleteConversionReturns;
    },
    onSuccess: (result, variables) => {
      queryClient.invalidateQueries({ queryKey: ["conversionQueue"] });
      queryClient.invalidateQueries({ queryKey: ["conversionIssues"] });
      queryClient.invalidateQueries({ queryKey: ["conversionPendingRoundItemsCount"] });
      queryClient.invalidateQueries({ queryKey: ["homologationRounds"] });
      queryClient.invalidateQueries({ queryKey: ["homologationEvents"] });
      queryClient.invalidateQueries({ queryKey: ["projectsList"] });
      queryClient.invalidateQueries({ queryKey: ["myDay"] });
      queryClient.invalidateQueries({
        queryKey: variables.projectId ? ["projectDetails", variables.projectId] : ["projectDetails"],
      });

      const count = result?.issues_created ?? 0;
      toast.success(
        count > 0
          ? `Conversão concluída com ${count} pendência${count === 1 ? "" : "s"}`
          : "Conversão concluída",
      );
    },
    onError: (err) => {
      console.error("Error completing conversion:", err);
      toast.error(formatCompleteConversionError(err));
    },
  });
}
