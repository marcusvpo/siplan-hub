import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { activityLogger } from "@/services/activityLogger";
import { syncProjectObservationsInDb } from "@/utils/project-observations-sync";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  isConversionQueueActiveStatus,
  normalizeConversionWorkStage,
  resolveConversionQueueStatus,
  type ConversionWorkStage,
} from "@/utils/conversion-queue-status";

export interface ConversionQueueItem {
  id: string;
  projectId: string;
  clientName?: string;
  ticketNumber?: string;
  systemType?: string;
  legacySystem?: string;
  projectGlobalStatus?: string | null;
  projectConversionStatus?: string | null;
  /** Status da etapa Implantação & Treinamento no projeto. */
  projectImplementationStatus?: string | null;
  /** Status da etapa Pós-Implantação no projeto. */
  projectPostStatus?: string | null;
  implementationResponsible?: string | null;
  implementationResponsibleId?: string | null;
  sentBy: string | null;
  sentByName: string;
  sentAt: Date;
  queueStatus: string;
  priority: number;
  assignedTo: string | null;
  assignedToName: string | null;
  assignedAt: Date | null;
  startedAt: Date | null;
  estimatedCompletion: Date | null;
  completedAt: Date | null;
  /** Conversão concluída com pendências sinalizadas no momento da conclusão. */
  completedWithIssues?: boolean;
  notes: string | null;
  engineStatus: string | null;
  engineNotes?: string | null;
  deploymentDate: string | null;
  createdAt: Date;
  updatedAt: Date;
  homologationAnalyst?: string | null;
  homologationAnalystName?: string | null;
  homologationSentAt?: Date | null;
  homologationStatus?: string | null;
  currentRoundId?: string | null;
  currentRoundNumber?: number;
  lastHomologationScope?: string | null;
  /** Subetapa operacional do trabalho da Conversão (termo, coleta, convertendo). */
  workStage?: ConversionWorkStage | null;
}

export interface ConversionKPIs {
  totalInQueue: number;
  activeInQueue: number;
  pending: number;
  inProgress: number;
  awaitingHomologation: number;
  inHomologation: number;
  homologationIssues: number;
  completed: number;
  cancelled: number;
  myQueueCount: number;
}

interface UseConversionQueueOptions {
  userId?: string;
  enabled?: boolean;
}

export const CONVERSION_QUEUE_QUERY_KEY = ["conversionQueue"] as const;

export function useConversionQueue(options: UseConversionQueueOptions = {}) {
  const { userId, enabled = true } = options;
  const queryClient = useQueryClient();

  const {
    data: queue = [],
    isLoading: loading,
    error: queryError,
    refetch,
  } = useQuery({
    queryKey: CONVERSION_QUEUE_QUERY_KEY,
    enabled,
    staleTime: 30_000,
    queryFn: async (): Promise<ConversionQueueItem[]> => {
      const { data, error } = await supabase
        .from("conversion_queue")
        .select(
          `
          *,
          projects!inner (
            client_name,
            ticket_number,
            system_type,
            legacy_system,
            global_status,
            conversion_status,
            implementation_status,
            post_status,
            implementation_responsible,
            implementation_responsible_id,
            implementation_phase1
          )
        `,
        )
        .order("priority", { ascending: true })
        .order("sent_at", { ascending: true });

      if (error) throw error;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (data || []).map((item: any): ConversionQueueItem => ({
        id: item.id,
        projectId: item.project_id,
        clientName: item.projects?.client_name,
        ticketNumber: item.projects?.ticket_number,
        systemType: item.projects?.system_type,
        legacySystem: item.projects?.legacy_system,
        projectGlobalStatus: item.projects?.global_status ?? null,
        projectConversionStatus: item.projects?.conversion_status ?? null,
        projectImplementationStatus: item.projects?.implementation_status ?? null,
        projectPostStatus: item.projects?.post_status ?? null,
        implementationResponsible: item.projects?.implementation_responsible ?? null,
        implementationResponsibleId: item.projects?.implementation_responsible_id ?? null,
        sentBy: item.sent_by,
        sentByName: item.sent_by_name,
        sentAt: new Date(item.sent_at),
        queueStatus: resolveConversionQueueStatus(item.queue_status),
        priority: item.priority ?? 3,
        assignedTo: item.assigned_to,
        assignedToName: item.assigned_to_name,
        assignedAt: item.assigned_at ? new Date(item.assigned_at) : null,
        startedAt: item.started_at ? new Date(item.started_at) : null,
        estimatedCompletion: item.estimated_completion
          ? new Date(item.estimated_completion)
          : null,
        completedAt: item.completed_at ? new Date(item.completed_at) : null,
        completedWithIssues: item.completed_with_issues === true,
        notes: item.notes,
        engineStatus: item.engine_status || null,
        engineNotes: item.engine_notes || null,
        deploymentDate: (() => {
          try {
            const phase1 = item.projects?.implementation_phase1;
            if (
              phase1 &&
              typeof phase1 === "object" &&
              (phase1 as Record<string, unknown>).startDate
            ) {
              return String((phase1 as Record<string, unknown>).startDate);
            }
          } catch {
            /* ignore */
          }
          return null;
        })(),
        createdAt: new Date(item.created_at),
        updatedAt: new Date(item.updated_at),
        homologationAnalyst: item.homologation_analyst,
        homologationAnalystName: item.homologation_analyst_name,
        homologationSentAt: item.homologation_sent_at
          ? new Date(item.homologation_sent_at)
          : null,
        homologationStatus: item.homologation_status,
        currentRoundId: item.current_round_id ?? null,
        currentRoundNumber: item.current_round_number ?? 0,
        lastHomologationScope: item.last_homologation_scope ?? null,
        workStage: normalizeConversionWorkStage(item.work_stage),
      }));
    },
  });

  const error = queryError ? "Erro ao carregar fila de conversão" : null;

  const invalidateQueueAndProject = useCallback(
    async (projectId?: string | null) => {
      await queryClient.invalidateQueries({ queryKey: CONVERSION_QUEUE_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["myDay"] });
      if (projectId) {
        queryClient.invalidateQueries({ queryKey: ["projectDetails", projectId] });
        queryClient.invalidateQueries({ queryKey: ["projectsList"] });
        queryClient.invalidateQueries({ queryKey: ["homologationEvents", projectId] });
      }
    },
    [queryClient],
  );

  // Computed queues
  const myQueue = useMemo(
    () =>
      queue.filter(
        (item) =>
          item.assignedTo === userId &&
          item.queueStatus !== "done" &&
          item.queueStatus !== "cancelled" &&
          item.queueStatus !== "awaiting_homologation" &&
          item.queueStatus !== "homologation",
      ),
    [queue, userId],
  );

  const generalQueue = useMemo(
    () =>
      queue.filter(
        (item) =>
          item.queueStatus !== "done" &&
          item.queueStatus !== "cancelled" &&
          item.queueStatus !== "awaiting_homologation" &&
          item.queueStatus !== "homologation",
      ),
    [queue],
  );

  const homologationQueue = useMemo(
    () =>
      queue.filter(
        (item) =>
          item.queueStatus === "homologation" ||
          item.queueStatus === "awaiting_homologation" ||
          item.queueStatus === "homologation_issues" ||
          item.queueStatus === "approved" ||
          (item.queueStatus === "done" && item.homologationStatus === "approved"),
      ),
    [queue],
  );

  const kpis: ConversionKPIs = useMemo(() => {
    const pending = queue.filter((i) => i.queueStatus === "pending").length;
    const inProgress = queue.filter((i) => i.queueStatus === "in_progress").length;
    const awaitingHomologation = queue.filter(
      (i) => i.queueStatus === "awaiting_homologation",
    ).length;
    const inHomologation = queue.filter((i) => i.queueStatus === "homologation").length;
    const homologationIssues = queue.filter(
      (i) => i.queueStatus === "homologation_issues",
    ).length;
    const completed = queue.filter((i) => i.queueStatus === "done").length;
    const cancelled = queue.filter((i) => i.queueStatus === "cancelled").length;
    const activeInQueue = queue.filter((i) =>
      isConversionQueueActiveStatus(i.queueStatus),
    ).length;

    return {
      totalInQueue: queue.length,
      activeInQueue,
      pending,
      inProgress,
      awaitingHomologation,
      inHomologation,
      homologationIssues,
      completed,
      cancelled,
      myQueueCount: myQueue.length,
    };
  }, [queue, myQueue]);

  // Send to conversion (idempotente e resiliente a duplicatas)
  const sendToConversion = useCallback(
    async (
      projectId: string,
      sentByName: string,
      sentBy?: string,
      priority: number = 3,
    ) => {
      try {
        const { data: existingQueueItem, error: selectError } = await supabase
          .from("conversion_queue")
          .select("id, queue_status, assigned_to, assigned_to_name")
          .eq("project_id", projectId)
          .maybeSingle();

        if (selectError) throw selectError;

        const nowIso = new Date().toISOString();

        if (existingQueueItem) {
          const updates: Record<string, unknown> = {
            priority,
            sent_by: sentBy || null,
            sent_by_name: sentByName,
            updated_at: nowIso,
          };

          if (existingQueueItem.queue_status === "cancelled") {
            updates.queue_status = "pending";
            updates.sent_at = nowIso;
          }

          const { error: updateError } = await supabase
            .from("conversion_queue")
            .update(updates)
            .eq("id", existingQueueItem.id);

          if (updateError) throw updateError;
        } else {
          const { error: insertError } = await supabase
            .from("conversion_queue")
            .upsert(
              {
                project_id: projectId,
                sent_by: sentBy || null,
                sent_by_name: sentByName,
                priority,
                queue_status: "pending",
                sent_at: nowIso,
              },
              { onConflict: "project_id" },
            );

          if (insertError) throw insertError;
        }

        const { error: projectError } = await supabase
          .from("projects")
          .update({
            conversion_sent_at: nowIso,
            conversion_status: "in-progress",
            updated_at: nowIso,
          })
          .eq("id", projectId);

        if (projectError) {
          console.warn(
            "Could not immediately update project conversion fields:",
            projectError,
          );
        }

        await invalidateQueueAndProject(projectId);
        return true;
      } catch (err) {
        console.error("Error sending to conversion:", err);
        return false;
      }
    },
    [invalidateQueueAndProject],
  );

  // Assign to me
  const assignToMe = useCallback(
    async (queueId: string, targetUserId: string, userName: string, projectId: string) => {
      try {
        const nowIso = new Date().toISOString();
        const { error: queueError } = await supabase
          .from("conversion_queue")
          .update({
            assigned_to: targetUserId,
            assigned_to_name: userName,
            assigned_at: nowIso,
            queue_status: "in_progress",
            started_at: nowIso,
            updated_at: nowIso,
          })
          .eq("id", queueId);

        if (queueError) throw queueError;

        const { error: projectError } = await supabase
          .from("projects")
          .update({
            conversion_responsible: userName,
            conversion_start_date: nowIso,
            conversion_status: "in-progress",
            updated_at: nowIso,
          })
          .eq("id", projectId);

        if (projectError) {
          console.error("Error updating project responsible:", projectError);
        }

        activityLogger.logConversionAction(
          "conversion_queue_assigned",
          projectId,
          "",
          { assignedTo: userName, queueId },
        );

        const today = format(new Date(), "dd/MM");
        void syncProjectObservationsInDb({
          projectId,
          actorName: userName,
          explicitEvents: [
            {
              stageKey: "conversion",
              text: `${today} - Conversão assumida por ${userName} na fila (/conversion/atividades).`,
            },
          ],
        });

        await invalidateQueueAndProject(projectId);
        return true;
      } catch (err) {
        console.error("Error assigning:", err);
        return false;
      }
    },
    [invalidateQueueAndProject],
  );

  // Transfer to another user (sempre exige/resolve projectId, registra motivo e bloqueia auto-transferência)
  const transferTo = useCallback(
    async (
      queueId: string,
      newUserId: string,
      newUserName: string,
      projectId?: string,
      transferNotes?: string,
    ) => {
      try {
        const currentItem = queue.find((q) => q.id === queueId);
        const resolvedProjectId = projectId || currentItem?.projectId;

        if (currentItem?.assignedTo && currentItem.assignedTo === newUserId) {
          toast.info("Este projeto já está atribuído a esse analista.");
          return false;
        }

        const nowIso = new Date().toISOString();
        const wasPending = currentItem?.queueStatus === "pending";
        const trimmedNotes = transferNotes?.trim() || "";

        const queueUpdates: Record<string, unknown> = {
          assigned_to: newUserId,
          assigned_to_name: newUserName,
          assigned_at: nowIso,
          updated_at: nowIso,
        };

        if (wasPending) {
          queueUpdates.queue_status = "in_progress";
          queueUpdates.started_at = nowIso;
        }

        const { error } = await supabase
          .from("conversion_queue")
          .update(queueUpdates)
          .eq("id", queueId);

        if (error) throw error;

        const {
          data: { user },
        } = await supabase.auth.getUser();
        const actorName =
          user?.user_metadata?.full_name || user?.email || "Equipe de Conversão";

        if (resolvedProjectId) {
          const projectUpdate: Record<string, unknown> = {
            conversion_responsible: newUserName,
            updated_at: nowIso,
          };
          if (wasPending) {
            projectUpdate.conversion_status = "in-progress";
            projectUpdate.conversion_start_date = nowIso;
          }

          const { error: projectError } = await supabase
            .from("projects")
            .update(projectUpdate)
            .eq("id", resolvedProjectId);

          if (projectError) {
            console.error(
              "Error updating project responsible on transfer:",
              projectError,
            );
          } else {
            const today = format(new Date(), "dd/MM");
            void syncProjectObservationsInDb({
              projectId: resolvedProjectId,
              actorName,
              explicitEvents: [
                {
                  stageKey: "conversion",
                  text: `${today} - Conversão transferida para ${newUserName}${trimmedNotes ? ` (${trimmedNotes})` : ""}.`,
                },
              ],
            });
          }

          // Persiste motivo/histórico em homologation_events
          if (user?.id) {
            await supabase.from("homologation_events").insert({
              project_id: resolvedProjectId,
              queue_id: queueId,
              from_status: currentItem?.queueStatus || "pending",
              to_status: wasPending ? "in_progress" : currentItem?.queueStatus || "in_progress",
              performed_by: user.id,
              performed_by_name: actorName,
              notes: trimmedNotes
                ? `Conversão transferida para ${newUserName}. Motivo: ${trimmedNotes}`
                : `Conversão transferida para ${newUserName}.`,
              issues_count: 0,
            });
          }
        }

        activityLogger.logConversionAction(
          "conversion_queue_transferred",
          resolvedProjectId || "",
          "",
          { transferredTo: newUserName, queueId, notes: trimmedNotes || undefined },
        );

        await invalidateQueueAndProject(resolvedProjectId);
        return true;
      } catch (err) {
        console.error("Error transferring:", err);
        return false;
      }
    },
    [invalidateQueueAndProject, queue],
  );

  // Update status
  const updateQueueStatus = useCallback(
    async (queueId: string, status: string) => {
      try {
        const nowIso = new Date().toISOString();
        const updates: Record<string, unknown> = {
          queue_status: status,
          updated_at: nowIso,
        };

        if (status === "done") {
          updates.completed_at = nowIso;
        }

        const { error } = await supabase
          .from("conversion_queue")
          .update(updates)
          .eq("id", queueId);

        if (error) throw error;

        const item = queue.find((q) => q.id === queueId);

        if (status === "done" && item?.projectId) {
          await supabase
            .from("projects")
            .update({
              conversion_status: "done",
              conversion_finished_at: nowIso,
              updated_at: nowIso,
            })
            .eq("id", item.projectId);

          const today = format(new Date(), "dd/MM");
          void syncProjectObservationsInDb({
            projectId: item.projectId,
            actorName: item.assignedToName || "Equipe de Conversão",
            explicitEvents: [
              {
                stageKey: "conversion",
                text: `${today} - Conversão finalizada${item.assignedToName ? ` por ${item.assignedToName}` : ""} (/conversion/atividades).`,
              },
            ],
          });
        }

        await invalidateQueueAndProject(item?.projectId);
        return true;
      } catch (err) {
        console.error("Error updating status:", err);
        return false;
      }
    },
    [invalidateQueueAndProject, queue],
  );

  // Update priority
  const updatePriority = useCallback(
    async (queueId: string, priority: number) => {
      try {
        const { error } = await supabase
          .from("conversion_queue")
          .update({ priority, updated_at: new Date().toISOString() })
          .eq("id", queueId);

        if (error) throw error;
        const item = queue.find((q) => q.id === queueId);
        await invalidateQueueAndProject(item?.projectId);
        return true;
      } catch (err) {
        console.error("Error updating priority:", err);
        return false;
      }
    },
    [invalidateQueueAndProject, queue],
  );

  // Update notes
  const updateNotes = useCallback(
    async (queueId: string, notes: string) => {
      try {
        const { error } = await supabase
          .from("conversion_queue")
          .update({ notes, updated_at: new Date().toISOString() })
          .eq("id", queueId);

        if (error) throw error;
        const item = queue.find((q) => q.id === queueId);
        await invalidateQueueAndProject(item?.projectId);
        return true;
      } catch (err) {
        console.error("Error updating notes:", err);
        return false;
      }
    },
    [invalidateQueueAndProject, queue],
  );

  // Atualiza a subetapa operacional (termo / coleta da base / convertendo)
  const updateWorkStage = useCallback(
    async (queueId: string, workStage: ConversionWorkStage | null) => {
      try {
        const { error } = await supabase
          .from("conversion_queue")
          .update({ work_stage: workStage, updated_at: new Date().toISOString() })
          .eq("id", queueId);

        if (error) throw error;
        const item = queue.find((q) => q.id === queueId);
        await invalidateQueueAndProject(item?.projectId);
        return true;
      } catch (err) {
        console.error("Error updating work stage:", err);
        toast.error("Não foi possível atualizar a etapa da conversão.");
        return false;
      }
    },
    [invalidateQueueAndProject, queue],
  );

  // Approve homologation (finaliza fila)
  const approveHomologation = useCallback(
    async (queueId: string) => {
      return updateQueueStatus(queueId, "done");
    },
    [updateQueueStatus],
  );

  // Helper to get item by project ID
  const getItemByProjectId = useCallback(
    (projectId: string) => {
      return queue.find((item) => item.projectId === projectId);
    },
    [queue],
  );

  // Remove or unassign from queue
  const removeFromQueue = useCallback(
    async (queueId: string, projectId: string) => {
      try {
        const { data: queueItem } = await supabase
          .from("conversion_queue")
          .select("assigned_to, queue_status")
          .eq("id", queueId)
          .single();

        const nowIso = new Date().toISOString();

        if (queueItem && queueItem.assigned_to) {
          const { error: queueError } = await supabase
            .from("conversion_queue")
            .update({
              assigned_to: null,
              assigned_to_name: null,
              assigned_at: null,
              started_at: null,
              queue_status: "pending",
              updated_at: nowIso,
            })
            .eq("id", queueId);

          if (queueError) throw queueError;

          const { error: projectError } = await supabase
            .from("projects")
            .update({
              conversion_responsible: null,
              conversion_start_date: null,
              updated_at: nowIso,
            })
            .eq("id", projectId);

          if (projectError) {
            console.error("Error updating project on queue reset:", projectError);
          }

          activityLogger.logConversionAction(
            "conversion_queue_unassigned",
            projectId,
            "",
            { queueId },
          );

          await invalidateQueueAndProject(projectId);
          toast.success("Conversão devolvida para a fila de Aguardando");
          return true;
        } else {
          const { error: deleteError } = await supabase
            .from("conversion_queue")
            .delete()
            .eq("id", queueId);

          if (deleteError) throw deleteError;

          const { error: projectError } = await supabase
            .from("projects")
            .update({
              conversion_sent_at: null,
              conversion_status: "todo",
              conversion_responsible: null,
              conversion_start_date: null,
              updated_at: nowIso,
            })
            .eq("id", projectId);

          if (projectError) {
            console.error("Error updating project on removal from queue:", projectError);
          }

          activityLogger.logConversionAction(
            "conversion_queue_removed",
            projectId,
            "",
            { queueId },
          );

          await invalidateQueueAndProject(projectId);
          toast.success("Removido da fila com sucesso");
          return true;
        }
      } catch (err) {
        console.error("Error updating queue item:", err);
        toast.error("Erro ao atualizar fila de conversão");
        return false;
      }
    },
    [invalidateQueueAndProject],
  );

  return {
    queue,
    myQueue,
    generalQueue,
    homologationQueue,
    kpis,
    loading,
    error,
    sendToConversion,
    assignToMe,
    transferTo,
    removeFromQueue,
    updateQueueStatus,
    updatePriority,
    updateNotes,
    updateWorkStage,
    approveHomologation,
    getItemByProjectId,
    refetch,
  };
}
