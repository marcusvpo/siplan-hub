import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type {
  AssumeHomologationRoundReturns,
  ConversionArtifactInput,
  ConversionArtifactRow,
  ConversionHomologationRoundRow,
  ConversionHomologationRoundStatus,
  ConversionRoundItemRow,
  CreateHomologationRoundArgs,
  CreateHomologationRoundReturns,
  ReleaseHomologationRoundReturns,
  SubmitHomologationVerdictArgs,
  SubmitHomologationVerdictReturns,
} from "@/integrations/supabase/types";
import { toast } from "sonner";
import { getConversionQueueStatusMeta } from "@/utils/conversion-queue-status";

export type HomologationRoundWithDetails = ConversionHomologationRoundRow & {
  items: ConversionRoundItemRow[];
  artifacts: ConversionArtifactRow[];
};

const RPC_ERROR_MESSAGES: Record<string, string> = {
  not_authenticated: "Sessão expirada. Faça login novamente.",
  forbidden: "Você não tem permissão para executar esta ação.",
  queue_not_found: "Registro da fila de conversão não encontrado.",
  queue_without_project: "Item da fila sem projeto vinculado.",
  queue_closed: "Esta conversão já está encerrada ou cancelada.",
  round_already_open: "Já existe uma rodada aberta aguardando ou em homologação.",
  analyst_not_found: "Implantador selecionado não encontrado ou inativo.",
  round_not_available: "Esta rodada já foi assumida por outro implantador ou não está mais disponível.",
  round_not_found: "Rodada de homologação não encontrada.",
  round_not_in_review: "A rodada não está em validação para ser devolvida.",
  round_already_reviewed: "Esta rodada já recebeu parecer.",
  round_assigned_to_other_analyst: "Esta rodada está atribuída a outro implantador.",
  review_summary_required: "Informe o parecer de homologação antes de enviar.",
  pending_items_block_approval:
    "Existem apontamentos pendentes. Valide-os ou utilize 'Aprovar parcialmente'.",
  issues_required: "Registre ao menos um apontamento para devolver para ajustes.",
};

export function formatHomologationRpcError(err: unknown, fallback: string): string {
  const message =
    err && typeof err === "object" && "message" in err && typeof (err as { message?: unknown }).message === "string"
      ? (err as { message: string }).message
      : "";
  for (const [key, translated] of Object.entries(RPC_ERROR_MESSAGES)) {
    if (message.includes(key)) return translated;
  }
  return message || fallback;
}

export function useHomologationRounds(projectId?: string | null, queueId?: string | null) {
  const queryClient = useQueryClient();
  const enabled = Boolean(projectId || queueId);

  const query = useQuery({
    queryKey: ["homologationRounds", projectId || null, queueId || null],
    enabled,
    queryFn: async (): Promise<HomologationRoundWithDetails[]> => {
      let roundsQuery = supabase
        .from("conversion_homologation_rounds")
        .select("*")
        .order("round_number", { ascending: false });

      if (queueId) {
        roundsQuery = roundsQuery.eq("queue_id", queueId);
      } else if (projectId) {
        roundsQuery = roundsQuery.eq("project_id", projectId);
      }

      const { data: roundsData, error: roundsError } = await roundsQuery;
      if (roundsError) throw roundsError;

      const rounds = (roundsData || []) as ConversionHomologationRoundRow[];
      if (rounds.length === 0) return [];

      const roundIds = rounds.map((r) => r.id);

      const [itemsRes, artifactsRes] = await Promise.all([
        supabase
          .from("conversion_round_items")
          .select("*")
          .in("round_id", roundIds)
          .order("created_at", { ascending: true }),
        supabase
          .from("conversion_artifacts")
          .select("*")
          .in("round_id", roundIds)
          .order("created_at", { ascending: true }),
      ]);

      if (itemsRes.error) throw itemsRes.error;
      if (artifactsRes.error) throw artifactsRes.error;

      const itemsByRound = new Map<string, ConversionRoundItemRow[]>();
      ((itemsRes.data || []) as ConversionRoundItemRow[]).forEach((item) => {
        const list = itemsByRound.get(item.round_id) || [];
        list.push(item);
        itemsByRound.set(item.round_id, list);
      });

      const artifactsByRound = new Map<string, ConversionArtifactRow[]>();
      ((artifactsRes.data || []) as ConversionArtifactRow[]).forEach((artifact) => {
        if (!artifact.round_id) return;
        const list = artifactsByRound.get(artifact.round_id) || [];
        list.push(artifact);
        artifactsByRound.set(artifact.round_id, list);
      });

      return rounds.map((round) => ({
        ...round,
        items: itemsByRound.get(round.id) || [],
        artifacts: artifactsByRound.get(round.id) || [],
      }));
    },
  });

  const invalidateAll = (targetProjectId?: string | null) => {
    queryClient.invalidateQueries({ queryKey: ["homologationRounds"] });
    queryClient.invalidateQueries({ queryKey: ["conversionQueue"] });
    queryClient.invalidateQueries({ queryKey: ["conversionPendingRoundItemsCount"] });
    queryClient.invalidateQueries({ queryKey: ["homologationEvents"] });
    queryClient.invalidateQueries({ queryKey: ["projectsList"] });
    queryClient.invalidateQueries({ queryKey: ["myDay"] });
    const pid = targetProjectId || projectId;
    if (pid) {
      queryClient.invalidateQueries({ queryKey: ["projectDetails", pid] });
    }
  };

  const createRound = useMutation({
    mutationFn: async (args: CreateHomologationRoundArgs): Promise<CreateHomologationRoundReturns> => {
      const { data, error } = await supabase.rpc("create_homologation_round", {
        p_queue_id: args.p_queue_id,
        p_scope_label: args.p_scope_label,
        p_portal_url: args.p_portal_url,
        p_legacy_system: args.p_legacy_system,
        p_homologation_username: args.p_homologation_username,
        p_homologation_password: args.p_homologation_password,
        p_include_credentials_in_email: args.p_include_credentials_in_email,
        p_ellevo_os_number: args.p_ellevo_os_number,
        p_delivery_notes: args.p_delivery_notes,
        p_assigned_analyst_id: args.p_assigned_analyst_id,
        p_artifacts: args.p_artifacts ?? [],
        p_fixed_item_ids: args.p_fixed_item_ids ?? [],
      });
      if (error) throw error;
      return data as unknown as CreateHomologationRoundReturns;
    },
    onSuccess: (result) => {
      invalidateAll(result?.project_id);
      toast.success(
        result?.round_number && result.round_number > 1
          ? `Rodada #${result.round_number} reenviada para homologação!`
          : "Base enviada para homologação (Rodada #1)!",
      );
    },
    onError: (err) => {
      console.error("Error creating homologation round:", err);
      toast.error(formatHomologationRpcError(err, "Erro ao enviar rodada para homologação."));
    },
  });

  const assumeRound = useMutation({
    mutationFn: async (roundId: string): Promise<AssumeHomologationRoundReturns> => {
      const { data, error } = await supabase.rpc("assume_homologation_round", {
        p_round_id: roundId,
      });
      if (error) throw error;
      return data as unknown as AssumeHomologationRoundReturns;
    },
    onSuccess: () => {
      invalidateAll();
      toast.success("Homologação assumida com sucesso!");
    },
    onError: (err) => {
      console.error("Error assuming homologation round:", err);
      toast.error(formatHomologationRpcError(err, "Erro ao assumir homologação."));
    },
  });

  const releaseRound = useMutation({
    mutationFn: async (roundId: string): Promise<ReleaseHomologationRoundReturns> => {
      const { data, error } = await supabase.rpc("release_homologation_round", {
        p_round_id: roundId,
      });
      if (error) throw error;
      return data as unknown as ReleaseHomologationRoundReturns;
    },
    onSuccess: () => {
      invalidateAll();
      toast.success("Rodada liberada para a fila aberta de homologação.");
    },
    onError: (err) => {
      console.error("Error releasing homologation round:", err);
      toast.error(formatHomologationRpcError(err, "Erro ao devolver rodada para a fila."));
    },
  });

  const submitVerdict = useMutation({
    mutationFn: async (args: SubmitHomologationVerdictArgs): Promise<SubmitHomologationVerdictReturns> => {
      const { data, error } = await supabase.rpc("submit_homologation_verdict", {
        p_round_id: args.p_round_id,
        p_verdict: args.p_verdict,
        p_review_summary_html: args.p_review_summary_html,
        p_review_summary_text: args.p_review_summary_text,
        p_keep_environment_active: args.p_keep_environment_active ?? false,
        p_approved_scope_notes: args.p_approved_scope_notes ?? null,
        p_items: args.p_items ?? [],
        p_artifacts: args.p_artifacts ?? [],
        p_finalize_queue: args.p_finalize_queue ?? true,
      });
      if (error) throw error;
      return data as unknown as SubmitHomologationVerdictReturns;
    },
    onSuccess: (result) => {
      invalidateAll(result?.project_id);
      if (result?.verdict === "approved") {
        toast.success("Homologação aprovada com sucesso!");
      } else if (result?.verdict === "partially_approved") {
        toast.success("Aprovação parcial registrada e enviada à Conversão.");
      } else {
        toast.success("Parecer com inconsistências devolvido à Conversão.");
      }
    },
    onError: (err) => {
      console.error("Error submitting homologation verdict:", err);
      toast.error(formatHomologationRpcError(err, "Erro ao enviar parecer de homologação."));
    },
  });

  return {
    rounds: query.data || [],
    currentRound: (query.data || [])[0] || null,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
    createRound,
    assumeRound,
    releaseRound,
    submitVerdict,
  };
}

/**
 * Faz upload de evidências/documentos leves (.docx, .pdf, imagens) no bucket privado
 * `project-files` e retorna o objeto pronto para `conversion_artifacts`.
 * Nunca usar para backups/bases grandes (estes ficam como links SharePoint/OneDrive).
 */
export async function uploadHomologationDocument(
  file: File,
  projectId: string,
  kind: ConversionArtifactInput["kind"] = "inconsistencies_doc",
): Promise<ConversionArtifactInput | null> {
  const lowerName = file.name.toLowerCase();
  if (!lowerName.endsWith(".docx") && !lowerName.endsWith(".pdf")) {
    toast.error("Formato inválido. Envie apenas documentos .docx ou .pdf.");
    return null;
  }

  const maxBytes = 15 * 1024 * 1024; // 15 MB
  if (file.size > maxBytes) {
    toast.error("Arquivo acima de 15 MB. Para arquivos grandes, informe o link do SharePoint/OneDrive.");
    return null;
  }

  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `conversion-homologation/${projectId}/${Date.now()}-${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from("project-files")
      .upload(storagePath, file, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });

    if (uploadError) throw uploadError;

    const { data: signedData, error: signedError } = await supabase.storage
      .from("project-files")
      .createSignedUrl(storagePath, 60 * 60 * 24 * 7);

    if (signedError || !signedData?.signedUrl) {
      throw signedError || new Error("Não foi possível gerar link assinado do anexo.");
    }

    return {
      kind,
      label: file.name,
      url: signedData.signedUrl,
      storage_path: storagePath,
    };
  } catch (err) {
    console.error("Error uploading homologation document:", err);
    toast.error("Erro ao anexar documento.");
    return null;
  }
}

// ---------------------------------------------------------------------------
// Vocabulário de status na visão do implantador (spec do refit da Conversão)
// ---------------------------------------------------------------------------

export interface HomologationStatusView {
  label: string;
  badgeClass: string;
  borderClass: string;
}

/** Status da fila com o vocabulário único (ex.: "Homologando", "Devolvida para ajustes"). */
export function getHomologationQueueStatusView(
  queueStatus: string | null | undefined,
  homologationStatus?: string | null,
): HomologationStatusView {
  const meta = getConversionQueueStatusMeta(queueStatus, homologationStatus);
  let label = meta.label;
  switch (queueStatus) {
    case "pending":
      label = "Aguardando";
      break;
    case "in_progress":
      label = "Em andamento";
      break;
    case "awaiting_homologation":
      label = "Aguardando implantador";
      break;
    case "homologation":
      label = "Homologando";
      break;
    case "homologation_issues":
      label =
        homologationStatus === "partially_approved"
          ? "Aprovada parcialmente"
          : "Devolvida para ajustes";
      break;
    case "approved":
      label = "Aprovada · pronta p/ virada";
      break;
    case "done":
      label = "Concluída";
      break;
    default:
      break;
  }
  return { label, badgeClass: meta.badgeClass, borderClass: meta.borderClass };
}

const ROUND_STATUS_VIEW: Record<ConversionHomologationRoundStatus, HomologationStatusView> = {
  awaiting_homologation: {
    label: "Aguardando implantador",
    badgeClass:
      "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800/60 dark:bg-indigo-950/30 dark:text-indigo-300",
    borderClass: "border-l-indigo-500",
  },
  in_review: {
    label: "Homologando",
    badgeClass:
      "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800/60 dark:bg-violet-950/30 dark:text-violet-300",
    borderClass: "border-l-violet-500",
  },
  returned_issues: {
    label: "Devolvida para ajustes",
    badgeClass:
      "border-red-200 bg-red-50 text-red-800 dark:border-red-800/60 dark:bg-red-950/30 dark:text-red-300",
    borderClass: "border-l-red-500",
  },
  partially_approved: {
    label: "Aprovada parcialmente",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300",
    borderClass: "border-l-amber-500",
  },
  approved: {
    label: "Aprovada · pronta p/ virada",
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300",
    borderClass: "border-l-emerald-500",
  },
};

/** Status de uma rodada (conversion_homologation_rounds.status) com o vocabulário único. */
export function getHomologationRoundStatusView(
  status: ConversionHomologationRoundStatus,
): HomologationStatusView {
  return ROUND_STATUS_VIEW[status] ?? ROUND_STATUS_VIEW.awaiting_homologation;
}

/** "hoje", "há 1d", "há 5d". */
export function formatSentAgo(days: number): string {
  if (!Number.isFinite(days) || days <= 0) return "hoje";
  return `há ${days}d`;
}

export async function openConversionArtifact(artifact: {
  url: string;
  storage_path?: string | null;
}) {
  if (artifact.storage_path) {
    const { data, error } = await supabase.storage
      .from("project-files")
      .createSignedUrl(artifact.storage_path, 3600);
    if (!error && data?.signedUrl) {
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
      return;
    }
  }
  window.open(artifact.url, "_blank", "noopener,noreferrer");
}
