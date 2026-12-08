import { useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";

export interface CopilotAccess {
  userId: string;
  enabled: boolean;
  dailyTokenLimit: number;
  tokensUsedToday: number;
  periodResetAt: string;
}

export interface CopilotJob {
  id: string;
  userId: string;
  question: string;
  status: "pending" | "processing" | "done" | "error" | "cancelled";
  resultText?: string;
  errorMessage?: string;
  progress?: string;
  tokensIn: number;
  tokensOut: number;
  tokensCharged: number;
  createdAt: string;
  finishedAt?: string;
  feedback?: number;
  followups?: string[];
}


const mapAccess = (a: any): CopilotAccess => ({
  userId: a.user_id,
  enabled: !!a.enabled,
  dailyTokenLimit: a.daily_token_limit ?? 0,
  tokensUsedToday: a.tokens_used_today ?? 0,
  periodResetAt: a.period_reset_at,
});


const mapJob = (j: any): CopilotJob => ({
  id: j.id,
  userId: j.user_id,
  question: j.question,
  status: j.status,
  resultText: j.result_text ?? undefined,
  errorMessage: j.error_message ?? undefined,
  progress: j.progress ?? undefined,
  tokensIn: j.tokens_in ?? 0,
  tokensOut: j.tokens_out ?? 0,
  tokensCharged: j.tokens_charged ?? 0,
  createdAt: j.created_at,
  finishedAt: j.finished_at ?? undefined,
  feedback: j.feedback ?? undefined,
  followups: j.followups
    ? String(j.followups)
        .split("|")
        .map((s: string) => s.trim())
        .filter(Boolean)
    : undefined,
});

/**
 * Copiloto Operacional: chat com IA sobre o portfolio de projetos.
 * O frontend apenas enfileira a pergunta (copilot_jobs); o mesmo worker da VM que
 * gera modelos monta o contexto dos projetos, roda o Codex e devolve a resposta.
 * Acesso e cota diaria de tokens sao controlados por copilot_access (tela admin).
 */
export function useCopilot() {
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();
  // Sufixo unico por instancia do hook: a pagina /copilot e o widget flutuante
  // podem montar o hook ao mesmo tempo; canais com o mesmo nome colidiriam.
  const channelIdRef = useRef(Math.random().toString(36).slice(2));

  // Cota/permissao do usuario atual. A linha pode nao existir (=> sem acesso).
  const {
    data: access,
    isLoading: accessLoading,
    isFetching: accessFetching,
    error: accessError,
    refetch: refetchAccess,
  } = useQuery({
    queryKey: ["copilotAccess", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("copilot_access")
        .select("*")
        .eq("user_id", userId as string)
        .maybeSingle();
      if (error) throw error;
      return data ? mapAccess(data) : null;
    },
  });

  const { data: jobs = [], isLoading: jobsLoading } = useQuery({
    queryKey: ["copilotJobs", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("copilot_jobs")
        .select("*")
        .eq("user_id", userId as string)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []).map(mapJob);
    },
    refetchInterval: (query) => {
      const data = query.state.data as CopilotJob[] | undefined;
      const active = data?.some((j) => j.status === "pending" || j.status === "processing");
      return active ? 4000 : false;
    },
  });

  const enqueue = useMutation({
    mutationFn: async (input: { question: string; scope?: string }) => {
      const { data, error } = await supabase
        .from("copilot_jobs")
        .insert({ user_id: userId, question: input.question, scope: input.scope ?? null })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["copilotJobs", userId] });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "erro desconhecido";
      // A RLS barra o INSERT quando o usuario nao tem acesso ou estourou a cota.
      if (/row-level security|violates|policy/i.test(msg)) {
        toast.error("Sem acesso ao copiloto ou cota diaria de tokens atingida.");
      } else {
        toast.error(`Nao foi possivel enviar a pergunta: ${msg}`);
      }
    },
  });

  // Resumo diario do portfolio (gerado pelo worker). Mostra o mais recente.
  const {
    data: digest,
    isFetching: digestFetching,
    error: digestError,
    refetch: refetchDigest,
  } = useQuery({
    queryKey: ["copilotDigest", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("copilot_digests")
        .select("for_date, content")
        .order("for_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as { for_date: string; content: string } | null;
    },
  });

  const setFeedback = async (jobId: string, value: number) => {
    // toggle: clicar de novo no mesmo remove a avaliacao
    queryClient.setQueryData<CopilotJob[]>(["copilotJobs", userId], (prev = []) =>
      prev.map((j) => (j.id === jobId ? { ...j, feedback: j.feedback === value ? undefined : value } : j))
    );
    const current = (queryClient.getQueryData<CopilotJob[]>(["copilotJobs", userId]) || []).find(
      (j) => j.id === jobId
    );
    try {
      await supabase.from("copilot_jobs").update({ feedback: current?.feedback ?? null }).eq("id", jobId);
    } catch (err) {
      console.error("Erro ao salvar feedback:", err);
    }
  };

  const clearConversation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("copilot_jobs").delete().eq("user_id", userId as string);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.setQueryData<CopilotJob[]>(["copilotJobs", userId], []);
      toast.success("Conversa limpa.");
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "erro desconhecido";
      toast.error(`Nao foi possivel limpar: ${msg}`);
    },
  });

  const cancelJob = async (job: CopilotJob) => {
    try {
      if (job.status === "pending") {
        await supabase
          .from("copilot_jobs")
          .update({ status: "cancelled", finished_at: new Date().toISOString() })
          .eq("id", job.id);
      } else if (job.status === "processing") {
        await supabase.from("copilot_jobs").update({ cancel_requested: true }).eq("id", job.id);
        toast.info("Cancelamento solicitado.");
      }
    } catch (err) {
      console.error("Erro ao cancelar job do copiloto:", err);
    }
  };

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`copilot-jobs-${userId}-${channelIdRef.current}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "copilot_jobs", filter: `user_id=eq.${userId}` },
        (payload) => {
          const raw = payload.new as Record<string, unknown> | null;
          const oldRaw = payload.old as Record<string, unknown> | null;
          queryClient.setQueryData<CopilotJob[]>(["copilotJobs", userId], (prev = []) => {
            if (payload.eventType === "DELETE") {
              return prev.filter((j) => j.id !== (oldRaw?.id as string));
            }
            if (!raw) return prev;
            const mapped = mapJob(raw);
            const idx = prev.findIndex((j) => j.id === mapped.id);
            if (idx === -1) return [...prev, mapped];
            // Merge (nao sobrescreve): em updates parciais o Postgres omite colunas
            // grandes/TOAST inalteradas (ex.: result_text ao curtir), que chegam como
            // undefined. Mantemos o valor anterior nesses campos.
            const definedUpdates = Object.fromEntries(
              Object.entries(mapped).filter(([, value]) => value !== undefined),
            );
            const merged: CopilotJob = { ...prev[idx], ...definedUpdates };
            const copy = prev.slice();
            copy[idx] = merged;
            return copy;
          });
          // Ao concluir um job, atualiza a cota consumida.
          if (raw?.status === "done" || raw?.status === "error") {
            queryClient.invalidateQueries({ queryKey: ["copilotAccess", userId] });
          }
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);

  const activeJob = jobs.find((j) => j.status === "processing" || j.status === "pending");

  return {
    access,
    accessLoading,
    jobs,
    jobsLoading,
    enqueue,
    cancelJob,
    clearConversation,
    setFeedback,
    digest,
    activeJob,
    hasAccess: !!access?.enabled,
    error: accessError ?? digestError,
    isRefreshing: accessFetching || digestFetching,
    refreshSummary: async () => {
      await Promise.all([refetchAccess(), refetchDigest()]);
    },
  };
}

export interface OperationalWeeklyBriefing {
  user_name: string;
  role_slugs: string[];
  role_labels: string[];
  system_names: string[];
  orion_systems: string[];
  is_global_scope: boolean;
  active_projects_count: number;
  blocked_projects_count: number;
  stage_focus: {
    infra_in_progress?: number;
    adherence_in_progress?: number;
    conversion_in_progress?: number;
    environment_in_progress?: number;
    implementation_in_progress?: number;
    post_in_progress?: number;
  };
  upcoming_golives: Array<{
    id: string;
    client_name: string;
    system_type: string;
    phase1_start: string;
    phase1_end: string | null;
    responsible: string;
  }>;
  active_post_projects: Array<{
    id: string;
    client_name: string;
    system_type: string;
    post_start: string | null;
    post_end: string | null;
    post_responsible: string;
  }>;
  upcoming_vacations: Array<{
    id: string;
    collaborator_name: string;
    role_label: string | null;
    start_date: string;
    end_date: string;
    is_active_now: boolean;
  }>;
  generated_at: string;
}

export function useMyOperationalBriefing() {
  const { user } = useAuth();
  return useQuery<OperationalWeeklyBriefing | null>({
    queryKey: ["myOperationalBriefing", user?.id],
    enabled: Boolean(user?.id),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_my_operational_briefing");
      if (error) throw error;
      if (!data || (data as Record<string, unknown>).error) return null;
      return data as OperationalWeeklyBriefing;
    },
  });
}
