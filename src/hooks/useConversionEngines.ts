import { useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type {
  ConversionEngineInsert,
  ConversionEngineUpdate,
} from "@/integrations/supabase/types";
import { toast } from "sonner";

export type EngineStatus = "in_development" | "maintenance" | "finished";
export type EngineSpecialty = "tn_rc" | "protest" | "ri_td" | "other";
export type EngineRecordType = "conversion_engine" | "other_tool";

export interface ConversionEngineItem {
  id: string;
  queueId: string | null;
  projectId: string | null;
  clientName: string | null;
  ticketNumber: string | null;
  recordType: EngineRecordType;
  sourceSystem: string | null;
  targetSystem: string | null;
  toolName: string | null;
  specialty: EngineSpecialty | null;
  devopsUrl: string | null;
  devResponsible: string | null;
  sourceDbType: string | null;
  engineStatus: EngineStatus;
  engineRequestedAt: Date | null;
  engineRequestedBy: string | null;
  engineRequestedByName: string | null;
  engineNotes: string | null;
  queueStatus: string | null;
  assignedTo: string | null;
  assignedToName: string | null;
  priority: number | null;
}

export interface EngineCatalogSummary {
  id: string;
  sourceSystem: string | null;
  targetSystem: string | null;
  status: EngineStatus;
  recordType: EngineRecordType;
  devResponsible: string | null;
}

interface ConversionEngineInputBase {
  specialty: EngineSpecialty;
  status: EngineStatus;
  devopsUrl?: string;
  devResponsible?: string;
  sourceDbType?: string;
  notes?: string;
}

export type CreateConversionEngineInput = ConversionEngineInputBase &
  (
    | {
        recordType: "conversion_engine";
        sourceSystem: string;
        targetSystem: string;
        toolName?: never;
      }
    | {
        recordType: "other_tool";
        toolName: string;
        sourceSystem?: never;
        targetSystem?: never;
      }
  );

export type UpdateConversionEngineInput = CreateConversionEngineInput;

export interface EngineKPIs {
  inDevelopment: number;
  maintenance: number;
  finished: number;
  queueDemands: number;
  total: number;
}

export const CONVERSION_ENGINES_QUERY_KEY = ["conversionEngines"] as const;
export const CONVERSION_ENGINES_SUMMARY_QUERY_KEY = ["conversionEnginesSummary"] as const;

function normalizeSystemKey(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function findMatchingCatalogEngine(
  catalog: EngineCatalogSummary[],
  sourceSystem?: string | null,
  targetSystem?: string | null,
): EngineCatalogSummary | null {
  const src = normalizeSystemKey(sourceSystem);
  const tgt = normalizeSystemKey(targetSystem);
  if (!src || !tgt) return null;

  const candidates = catalog.filter(
    (e) =>
      e.recordType === "conversion_engine" &&
      normalizeSystemKey(e.sourceSystem) === src &&
      normalizeSystemKey(e.targetSystem) === tgt,
  );
  if (candidates.length === 0) return null;
  return (
    candidates.find((c) => c.status === "finished") ||
    candidates.find((c) => c.status === "maintenance") ||
    candidates[0]
  );
}

/**
 * Hook leve para a tela de Atividades: apenas solicita criação/atualização de motor
 * sem buscar o catálogo completo de motores.
 */
export function useRequestConversionEngine() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async ({
      queueId,
      notes,
      userName,
    }: {
      queueId: string;
      notes: string;
      userName: string;
    }) => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const requestedAt = new Date().toISOString();

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: queueItem, error: queueError } = await (supabase as any)
        .from("conversion_queue")
        .select(
          `
          project_id,
          projects:project_id (system_type, legacy_system)
        `,
        )
        .eq("id", queueId)
        .single();

      if (queueError) throw queueError;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error: updateQueueError } = await (supabase as any)
        .from("conversion_queue")
        .update({
          engine_status: "pending_engine",
          engine_requested_at: requestedAt,
          engine_requested_by: user?.id,
          engine_requested_by_name: userName,
          engine_notes: notes || null,
          updated_at: requestedAt,
        })
        .eq("id", queueId);

      if (updateQueueError) throw updateQueueError;

      const enginePayload: ConversionEngineInsert = {
        queue_id: queueId,
        project_id: queueItem.project_id,
        source_system: queueItem.projects?.legacy_system || "Não informado",
        target_system: queueItem.projects?.system_type || "Não informado",
        record_type: "conversion_engine",
        tool_name: null,
        notes: notes || null,
        status: "in_development",
        created_by: user?.id || null,
        created_by_name: userName,
        created_at: requestedAt,
        updated_at: requestedAt,
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error: engineError } = await (supabase as any)
        .from("conversion_engines")
        .upsert(enginePayload, { onConflict: "queue_id" });

      if (engineError) throw engineError;
      return { queueId, projectId: queueItem.project_id as string };
    },
    onSuccess: () => {
      toast.success("Enviado para criação do conversor");
      queryClient.invalidateQueries({ queryKey: ["conversionQueue"] });
      queryClient.invalidateQueries({ queryKey: CONVERSION_ENGINES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: CONVERSION_ENGINES_SUMMARY_QUERY_KEY });
    },
    onError: (err) => {
      console.error("Error requesting engine:", err);
      toast.error("Erro ao solicitar motor");
    },
  });

  const requestEngine = useCallback(
    async (queueId: string, notes: string, userName: string) => {
      try {
        await mutation.mutateAsync({ queueId, notes, userName });
        return true;
      } catch {
        return false;
      }
    },
    [mutation],
  );

  return {
    requestEngine,
    isRequesting: mutation.isPending,
  };
}

/**
 * Consulta enxuta apenas dos pares (origem -> destino) do catálogo para auto-match nos cards da fila.
 */
export function useConversionEnginesCatalogSummary(enabled = true) {
  const { data: catalog = [] } = useQuery({
    queryKey: CONVERSION_ENGINES_SUMMARY_QUERY_KEY,
    enabled,
    staleTime: 2 * 60 * 1000,
    queryFn: async (): Promise<EngineCatalogSummary[]> => {
      const { data, error } = await supabase
        .from("conversion_engines")
        .select("id, source_system, target_system, status, record_type, dev_responsible")
        .eq("record_type", "conversion_engine");

      if (error) throw error;
      return (data || []).map((row) => ({
        id: row.id,
        sourceSystem: row.source_system,
        targetSystem: row.target_system,
        status: row.status,
        recordType: row.record_type,
        devResponsible: row.dev_responsible,
      }));
    },
  });

  return { catalog };
}

export function useConversionEngines() {
  const queryClient = useQueryClient();
  const { requestEngine } = useRequestConversionEngine();

  const {
    data: engines = [],
    isLoading: loading,
    refetch,
  } = useQuery({
    queryKey: CONVERSION_ENGINES_QUERY_KEY,
    staleTime: 30_000,
    queryFn: async (): Promise<ConversionEngineItem[]> => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any)
        .from("conversion_engines")
        .select(
          `
          id,
          queue_id,
          project_id,
          source_system,
          target_system,
          record_type,
          tool_name,
          specialty,
          devops_url,
          dev_responsible,
          source_db_type,
          notes,
          status,
          created_at,
          created_by,
          created_by_name,
          projects:project_id (
            client_name,
            ticket_number
          ),
          conversion_queue:queue_id (
            queue_status,
            assigned_to,
            assigned_to_name,
            priority
          )
        `,
        )
        .order("created_at", { ascending: false });

      if (error) throw error;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (data || []).map((row: any): ConversionEngineItem => ({
        id: row.id,
        queueId: row.queue_id,
        projectId: row.project_id,
        clientName: row.projects?.client_name || null,
        ticketNumber: row.projects?.ticket_number || null,
        recordType: row.record_type || "conversion_engine",
        sourceSystem: row.source_system,
        targetSystem: row.target_system,
        toolName: row.tool_name,
        specialty: row.specialty,
        devopsUrl: row.devops_url,
        devResponsible: row.dev_responsible || null,
        sourceDbType: row.source_db_type || null,
        engineStatus: row.status,
        engineRequestedAt: row.created_at ? new Date(row.created_at) : null,
        engineRequestedBy: row.created_by || null,
        engineRequestedByName: row.created_by_name,
        engineNotes: row.notes,
        queueStatus: row.conversion_queue?.queue_status || null,
        assignedTo: row.conversion_queue?.assigned_to || null,
        assignedToName: row.conversion_queue?.assigned_to_name || null,
        priority: row.conversion_queue?.priority ?? null,
      }));
    },
  });

  // Contagem de projetos atendidos por par (source_system -> target_system)
  const { data: projectRouteCounts = new Map<string, number>() } = useQuery({
    queryKey: ["conversionEngineProjectRouteCounts"],
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .select("legacy_system, system_type")
        .not("legacy_system", "is", null);

      if (error) throw error;
      const counts = new Map<string, number>();
      (data || []).forEach((p) => {
        const key = `${normalizeSystemKey(p.legacy_system)}||${normalizeSystemKey(p.system_type)}`;
        if (key !== "||") {
          counts.set(key, (counts.get(key) || 0) + 1);
        }
      });
      return counts;
    },
  });

  const getServedProjectsCount = useCallback(
    (sourceSystem?: string | null, targetSystem?: string | null): number => {
      const src = normalizeSystemKey(sourceSystem);
      const tgt = normalizeSystemKey(targetSystem);
      if (!src || !tgt) return 0;
      return projectRouteCounts.get(`${src}||${tgt}`) || 0;
    },
    [projectRouteCounts],
  );

  const kpis: EngineKPIs = useMemo(
    () => ({
      inDevelopment: engines.filter((e) => e.engineStatus === "in_development").length,
      maintenance: engines.filter((e) => e.engineStatus === "maintenance").length,
      finished: engines.filter((e) => e.engineStatus === "finished").length,
      queueDemands: engines.filter((e) => Boolean(e.queueId)).length,
      total: engines.length,
    }),
    [engines],
  );

  const invalidateAll = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: CONVERSION_ENGINES_QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: CONVERSION_ENGINES_SUMMARY_QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: ["conversionQueue"] });
  }, [queryClient]);

  const notifyEngineReady = async (engine: ConversionEngineItem) => {
    const recipientIds = Array.from(
      new Set([engine.assignedTo, engine.engineRequestedBy].filter(Boolean) as string[]),
    );
    if (recipientIds.length === 0 || !engine.projectId) return;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    const targets = recipientIds.filter((uid) => uid !== user?.id);
    if (targets.length === 0) return;

    const routeLabel =
      engine.recordType === "other_tool"
        ? engine.toolName || "Ferramenta"
        : `${engine.sourceSystem || "Origem"} → ${engine.targetSystem || "Destino"}`;

    await supabase.from("notifications").insert(
      targets.map((uid) => ({
        user_id: uid,
        project_id: engine.projectId,
        type: "engine_ready",
        title: `Motor finalizado: ${engine.clientName || routeLabel}`,
        message: `O motor ${routeLabel} vinculado${engine.clientName ? ` a ${engine.clientName}` : ""} foi marcado como Finalizado.`,
        action_url: `/conversion/atividades?projectId=${engine.projectId}`,
        category: "operational",
        priority: "normal",
        stage: "conversion",
      })),
    );
  };

  const createMutation = useMutation({
    mutationFn: async ({
      input,
      userName,
    }: {
      input: CreateConversionEngineInput;
      userName: string;
    }) => {
      const isOtherTool = input.recordType === "other_tool";
      const sourceSystem = isOtherTool ? null : input.sourceSystem.trim();
      const targetSystem = isOtherTool ? null : input.targetSystem.trim();
      const toolName = isOtherTool ? input.toolName.trim() : null;
      if (
        !input.specialty ||
        (isOtherTool ? !toolName : !sourceSystem || !targetSystem)
      ) {
        throw new Error("Campos obrigatórios ausentes.");
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();

      const payload: ConversionEngineInsert = {
        source_system: sourceSystem,
        target_system: targetSystem,
        record_type: input.recordType,
        tool_name: toolName,
        specialty: input.specialty,
        devops_url: input.devopsUrl?.trim() || null,
        dev_responsible: input.devResponsible?.trim() || null,
        source_db_type: input.sourceDbType?.trim() || null,
        notes: input.notes?.trim() || null,
        status: input.status,
        created_by: user?.id || null,
        created_by_name: userName,
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any)
        .from("conversion_engines")
        .insert(payload);

      if (error) throw error;
      return isOtherTool;
    },
    onSuccess: (isOtherTool) => {
      toast.success(
        isOtherTool
          ? "Ferramenta cadastrada com sucesso"
          : "Motor cadastrado com sucesso",
      );
      invalidateAll();
    },
    onError: (err, variables) => {
      console.error("Error creating engine:", err);
      toast.error(
        variables.input.recordType === "other_tool"
          ? "Erro ao cadastrar ferramenta"
          : "Erro ao cadastrar motor",
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      engineId,
      input,
    }: {
      engineId: string;
      input: UpdateConversionEngineInput;
    }) => {
      const isOtherTool = input.recordType === "other_tool";
      const sourceSystem = isOtherTool ? null : input.sourceSystem.trim();
      const targetSystem = isOtherTool ? null : input.targetSystem.trim();
      const toolName = isOtherTool ? input.toolName.trim() : null;
      if (
        !input.specialty ||
        (isOtherTool ? !toolName : !sourceSystem || !targetSystem)
      ) {
        throw new Error("Campos obrigatórios ausentes.");
      }

      const engine = engines.find((item) => item.id === engineId);
      const updatedAt = new Date().toISOString();
      const updateData: ConversionEngineUpdate = {
        source_system: sourceSystem,
        target_system: targetSystem,
        record_type: input.recordType,
        tool_name: toolName,
        specialty: input.specialty,
        devops_url: input.devopsUrl?.trim() || null,
        dev_responsible: input.devResponsible?.trim() || null,
        source_db_type: input.sourceDbType?.trim() || null,
        notes: input.notes?.trim() || null,
        status: input.status,
        updated_at: updatedAt,
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any)
        .from("conversion_engines")
        .update(updateData)
        .eq("id", engineId);

      if (error) throw error;

      if (engine?.queueId) {
        const legacyQueueStatus =
          input.status === "finished" ? "engine_ready" : "engine_in_development";
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error: queueError } = await (supabase as any)
          .from("conversion_queue")
          .update({
            engine_status: legacyQueueStatus,
            engine_notes: updateData.notes,
            updated_at: updatedAt,
          })
          .eq("id", engine.queueId);

        if (queueError) throw queueError;
      }

      if (
        engine &&
        engine.engineStatus !== "finished" &&
        input.status === "finished"
      ) {
        await notifyEngineReady(engine);
      }

      return isOtherTool;
    },
    onSuccess: (isOtherTool) => {
      toast.success(
        isOtherTool
          ? "Ferramenta atualizada com sucesso"
          : "Motor atualizado com sucesso",
      );
      invalidateAll();
    },
    onError: (err, variables) => {
      console.error("Error updating engine:", err);
      toast.error(
        variables.input.recordType === "other_tool"
          ? "Erro ao atualizar ferramenta"
          : "Erro ao atualizar motor",
      );
    },
  });

  const quickStatusMutation = useMutation({
    mutationFn: async ({
      engine,
      status,
    }: {
      engine: ConversionEngineItem;
      status: EngineStatus;
    }) => {
      const updatedAt = new Date().toISOString();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any)
        .from("conversion_engines")
        .update({ status, updated_at: updatedAt })
        .eq("id", engine.id);

      if (error) throw error;

      if (engine.queueId) {
        const legacyQueueStatus =
          status === "finished" ? "engine_ready" : "engine_in_development";
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase as any)
          .from("conversion_queue")
          .update({
            engine_status: legacyQueueStatus,
            updated_at: updatedAt,
          })
          .eq("id", engine.queueId);
      }

      if (engine.engineStatus !== "finished" && status === "finished") {
        await notifyEngineReady(engine);
      }
    },
    onSuccess: () => {
      toast.success("Status do motor atualizado");
      invalidateAll();
    },
    onError: (err) => {
      console.error("Error updating engine status:", err);
      toast.error("Erro ao atualizar status do motor");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (engineId: string) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any)
        .from("conversion_engines")
        .delete()
        .eq("id", engineId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Cadastro excluído com sucesso");
      invalidateAll();
    },
    onError: (err) => {
      console.error("Error deleting engine:", err);
      toast.error("Erro ao excluir motor");
    },
  });

  const createEngine = useCallback(
    async (input: CreateConversionEngineInput, userName: string): Promise<boolean> => {
      try {
        await createMutation.mutateAsync({ input, userName });
        return true;
      } catch {
        return false;
      }
    },
    [createMutation],
  );

  const updateEngine = useCallback(
    async (engineId: string, input: UpdateConversionEngineInput): Promise<boolean> => {
      try {
        await updateMutation.mutateAsync({ engineId, input });
        return true;
      } catch {
        return false;
      }
    },
    [updateMutation],
  );

  const quickUpdateStatus = useCallback(
    async (engine: ConversionEngineItem, status: EngineStatus): Promise<boolean> => {
      try {
        await quickStatusMutation.mutateAsync({ engine, status });
        return true;
      } catch {
        return false;
      }
    },
    [quickStatusMutation],
  );

  const deleteEngine = useCallback(
    async (engineId: string): Promise<boolean> => {
      try {
        await deleteMutation.mutateAsync(engineId);
        return true;
      } catch {
        return false;
      }
    },
    [deleteMutation],
  );

  return {
    engines,
    loading,
    creating: createMutation.isPending,
    updating: updateMutation.isPending || quickStatusMutation.isPending,
    deleting: deleteMutation.isPending,
    kpis,
    getServedProjectsCount,
    createEngine,
    requestEngine,
    updateEngine,
    quickUpdateStatus,
    deleteEngine,
    refetch,
  };
}
