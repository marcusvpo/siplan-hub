import { useState, useCallback, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { activityLogger } from "@/services/activityLogger";
import { syncProjectObservationsInDb } from "@/utils/project-observations-sync";
import { format } from "date-fns";
import { toast } from "sonner";
import { resolveConversionQueueStatus } from "@/utils/conversion-queue-status";

// Types based on actual database schema
export interface ConversionQueueItem {
  id: string;
  projectId: string;
  clientName?: string;
  ticketNumber?: string;
  systemType?: string;
  legacySystem?: string;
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
  notes: string | null;
  engineStatus: string | null;
  deploymentDate: string | null;
  createdAt: Date;
  updatedAt: Date;
  homologationAnalyst?: string | null;
  homologationAnalystName?: string | null;
  homologationSentAt?: Date | null;
  homologationStatus?: string | null;
}

interface ConversionKPIs {
  totalInQueue: number;
  pending: number;
  inProgress: number;
  completed: number;
  myQueueCount: number;
}

interface UseConversionQueueOptions {
  userId?: string;
}

export function useConversionQueue(options: UseConversionQueueOptions = {}) {
  const { userId } = options;
  const [queue, setQueue] = useState<ConversionQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchQueue = useCallback(async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("conversion_queue")
        .select(`
          *,
          projects!inner (
            client_name,
            ticket_number,
            system_type,
            legacy_system,
            conversion_status,
            implementation_phase1
          )
        `)
        .order("priority", { ascending: true })
        .order("sent_at", { ascending: true });

      if (error) throw error;


      const items: ConversionQueueItem[] = (data || []).map((item: any) => ({
        id: item.id,
        projectId: item.project_id,
        clientName: item.projects?.client_name,
        ticketNumber: item.projects?.ticket_number,
        systemType: item.projects?.system_type,
        legacySystem: item.projects?.legacy_system,
        sentBy: item.sent_by,
        sentByName: item.sent_by_name,
        sentAt: new Date(item.sent_at),
        queueStatus: resolveConversionQueueStatus(
          item.queue_status,
          item.projects?.conversion_status,
        ),
        priority: item.priority,
        assignedTo: item.assigned_to,
        assignedToName: item.assigned_to_name,
        assignedAt: item.assigned_at ? new Date(item.assigned_at) : null,
        startedAt: item.started_at ? new Date(item.started_at) : null,
        estimatedCompletion: item.estimated_completion
          ? new Date(item.estimated_completion)
          : null,
        completedAt: item.completed_at ? new Date(item.completed_at) : null,
        notes: item.notes,
        engineStatus: item.engine_status || null,
        deploymentDate: (() => {
          try {
            const phase1 = item.projects?.implementation_phase1;
            if (phase1 && typeof phase1 === 'object' && (phase1 as Record<string, unknown>).startDate) {
              return (phase1 as Record<string, unknown>).startDate as string;
            }
          } catch { /* ignore parse errors */ }
          return null;
        })(),
        createdAt: new Date(item.created_at),
        updatedAt: new Date(item.updated_at),
        homologationAnalyst: item.homologation_analyst,
        homologationAnalystName: item.homologation_analyst_name,
        homologationSentAt: item.homologation_sent_at ? new Date(item.homologation_sent_at) : null,
        homologationStatus: item.homologation_status,
      }));

      setQueue(items);
      setError(null);
    } catch (err) {
      console.error("Error fetching conversion queue:", err);
      setError("Erro ao carregar fila de conversão");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  // Computed queues
  const myQueue = useMemo(
    () =>
      queue.filter(
        (item) =>
          item.assignedTo === userId &&
          item.queueStatus !== "done" &&
          item.queueStatus !== "cancelled" &&
          item.queueStatus !== "awaiting_homologation" &&
          item.queueStatus !== "homologation"
      ),
    [queue, userId]
  );

  // General queue: all active conversions (not done or cancelled)
  // This allows all teams to see the full queue and track who is handling each conversion
  const generalQueue = useMemo(
    () =>
      queue.filter(
        (item) =>
          item.queueStatus !== "done" &&
          item.queueStatus !== "cancelled" &&
          item.queueStatus !== "awaiting_homologation" &&
          item.queueStatus !== "homologation"
      ),
    [queue]
  );

  // Items in homologation - using queue_status field
  const homologationQueue = useMemo(
    () =>
      queue.filter(
        (item) =>
          item.queueStatus === "homologation" ||
          item.queueStatus === "awaiting_homologation" ||
          item.queueStatus === "homologation_issues" ||
          (item.queueStatus === "done" && item.homologationStatus === "approved")
      ),
    [queue]
  );

  // KPIs
  const kpis: ConversionKPIs = useMemo(() => {
    const pending = queue.filter((i) => i.queueStatus === "pending").length;
    const inProgress = queue.filter(
      (i) => i.queueStatus === "in_progress"
    ).length;
    const completed = queue.filter((i) => i.queueStatus === "done").length;

    return {
      totalInQueue: queue.length,
      pending,
      inProgress,
      completed,
      myQueueCount: myQueue.length,
    };
  }, [queue, myQueue]);

  // Send to conversion (idempotente e resiliente a duplicatas)
  const sendToConversion = useCallback(
    async (
      projectId: string,
      sentByName: string,
      sentBy?: string,
      priority: number = 3
    ) => {
      try {
        // 1. Verifica se o projeto já está na fila de conversão
        const { data: existingQueueItem, error: selectError } = await supabase
          .from("conversion_queue")
          .select("id, queue_status, assigned_to, assigned_to_name")
          .eq("project_id", projectId)
          .maybeSingle();

        if (selectError) throw selectError;

        let shouldNotify = false;

        if (existingQueueItem) {
          // Se já existe, preserva o status e responsável se em andamento, atualizando metadados/prioridade
          const updates: Record<string, unknown> = {
            priority,
            sent_by: sentBy || null,
            sent_by_name: sentByName,
            updated_at: new Date().toISOString(),
          };

          // Se estiver cancelado, reabre como 'pending'
          if (existingQueueItem.queue_status === "cancelled") {
            updates.queue_status = "pending";
            updates.sent_at = new Date().toISOString();
            shouldNotify = true;
          }

          const { error: updateError } = await supabase
            .from("conversion_queue")
            .update(updates)
            .eq("id", existingQueueItem.id);

          if (updateError) throw updateError;
        } else {
          // Inserção atômica com upsert para prevenir race condition de cliques múltiplos
          const { error: insertError } = await supabase
            .from("conversion_queue")
            .upsert(
              {
                project_id: projectId,
                sent_by: sentBy || null,
                sent_by_name: sentByName,
                priority,
                queue_status: "pending",
                sent_at: new Date().toISOString(),
              },
              { onConflict: "project_id" }
            );

          if (insertError) throw insertError;
          shouldNotify = true;
        }

        // 2. Garante que a tabela projects reflita conversion_sent_at e conversion_status
        const nowIso = new Date().toISOString();
        const { error: projectError } = await supabase
          .from("projects")
          .update({
            conversion_sent_at: nowIso,
            conversion_status: "in-progress",
            updated_at: nowIso,
          })
          .eq("id", projectId);

        if (projectError) {
          console.warn("Could not immediately update project conversion fields:", projectError);
        }

        // 3. Notificação para a equipe de conversão (somente em novos envios ou reativações)
        if (shouldNotify) {
          const { data: projectData } = await supabase
            .from("projects")
            .select("client_name, ticket_number")
            .eq("id", projectId)
            .single();

          const clientName = projectData?.client_name || "Cliente";
          const ticketNumber = projectData?.ticket_number || "";

          await supabase.from("notifications").insert({
            team: "conversion",
            project_id: projectId,
            type: "new_demand",
            title: "Nova conversão na fila",
            message: `${clientName}${ticketNumber ? ` (#${ticketNumber})` : ""} foi enviado para a fila de conversão por ${sentByName}.`,
            action_url: "/conversion/atividades",
          });
        }

        await fetchQueue();
        return true;
      } catch (err) {
        console.error("Error sending to conversion:", err);
        return false;
      }
    },
    [fetchQueue]
  );

  // Assign to me - also updates the project's conversion responsible
  const assignToMe = useCallback(
    async (queueId: string, userId: string, userName: string, projectId: string) => {
      try {
        // Update conversion queue
        const { error: queueError } = await supabase
          .from("conversion_queue")
          .update({
            assigned_to: userId,
            assigned_to_name: userName,
            assigned_at: new Date().toISOString(),
            queue_status: "in_progress",
            started_at: new Date().toISOString(),
          })
          .eq("id", queueId);

        if (queueError) throw queueError;

        // Also update the project's conversion responsible field
        const { error: projectError } = await supabase
          .from("projects")
          .update({
            conversion_responsible: userName,
            conversion_start_date: new Date().toISOString(),
            conversion_status: "in-progress",
            updated_at: new Date().toISOString(),
          })
          .eq("id", projectId);

        if (projectError) {
          console.error("Error updating project responsible:", projectError);
          // Don't fail the whole operation, just log it
        }

        // Log the assignment action
        activityLogger.logConversionAction(
          "conversion_queue_assigned",
          projectId,
          "",
          { assignedTo: userName, queueId },
        );

        // Espelha automaticamente em Observações Gerais ao assumir conversão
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

        await fetchQueue();
        return true;
      } catch (err) {
        console.error("Error assigning:", err);
        return false;
      }
    },
    [fetchQueue],
  );

  // Transfer to another user
  const transferTo = useCallback(
    async (queueId: string, newUserId: string, newUserName: string, projectId?: string) => {
      try {
        const { error } = await supabase
          .from("conversion_queue")
          .update({
            assigned_to: newUserId,
            assigned_to_name: newUserName,
            assigned_at: new Date().toISOString(),
          })
          .eq("id", queueId);

        if (error) throw error;

        // Also update the project's conversion responsible if projectId is provided
        if (projectId) {
          const { error: projectError } = await supabase
            .from("projects")
            .update({
              conversion_responsible: newUserName,
              updated_at: new Date().toISOString(),
            })
            .eq("id", projectId);

          if (projectError) {
            console.error("Error updating project responsible on transfer:", projectError);
          } else {
            const today = format(new Date(), "dd/MM");
            void syncProjectObservationsInDb({
              projectId,
              actorName: newUserName || "Equipe de Conversão",
              explicitEvents: [
                {
                  stageKey: "conversion",
                  text: `${today} - Conversão transferida para ${newUserName}.`,
                },
              ],
            });
          }
        }

        // Log the transfer action
        activityLogger.logConversionAction(
          "conversion_queue_transferred",
          projectId || "",
          "",
          { transferredTo: newUserName, queueId },
        );

        await fetchQueue();
        return true;
      } catch (err) {
        console.error("Error transferring:", err);
        return false;
      }
    },
    [fetchQueue],
  );

  // Update status
  const updateQueueStatus = useCallback(
    async (queueId: string, status: string) => {
      try {
        const updates: Record<string, unknown> = {
          queue_status: status,
        };

        if (status === "done") {
          updates.completed_at = new Date().toISOString();
        }

        const { error } = await supabase
          .from("conversion_queue")
          .update(updates)
          .eq("id", queueId);

        if (error) throw error;

        if (status === "done") {
          const item = queue.find((q) => q.id === queueId);
          if (item?.projectId) {
            const nowIso = new Date().toISOString();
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
        }

        await fetchQueue();
        return true;
      } catch (err) {
        console.error("Error updating status:", err);
        return false;
      }
    },
    [fetchQueue, queue]
  );

  // Update priority
  const updatePriority = useCallback(
    async (queueId: string, priority: number) => {
      try {
        const { error } = await supabase
          .from("conversion_queue")
          .update({ priority })
          .eq("id", queueId);

        if (error) throw error;
        await fetchQueue();
        return true;
      } catch (err) {
        console.error("Error updating priority:", err);
        return false;
      }
    },
    [fetchQueue]
  );

  // Update notes
  const updateNotes = useCallback(
    async (queueId: string, notes: string) => {
      try {
        const { error } = await supabase
          .from("conversion_queue")
          .update({ notes })
          .eq("id", queueId);

        if (error) throw error;
        await fetchQueue();
        return true;
      } catch (err) {
        console.error("Error updating notes:", err);
        return false;
      }
    },
    [fetchQueue]
  );

  // Send to homologation
  const sendToHomologation = useCallback(
    async (
      queueId: string,
      projectId: string,
      analystId?: string | null,
      analystName?: string | null,
      sentByName?: string
    ) => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        // Update conversion queue
        const { error: queueError } = await supabase
          .from("conversion_queue")
          .update({
            queue_status: "awaiting_homologation",
            homologation_analyst: analystId || null,
            homologation_analyst_name: analystName || null,
            homologation_sent_at: new Date().toISOString(),
            homologation_status: "pending",
          })
          .eq("id", queueId);

        if (queueError) throw queueError;

        // Log the action in homologation_events
        const { error: logError } = await supabase
          .from("homologation_events")
          .insert({
            project_id: projectId,
            from_status: "in_progress",
            to_status: "awaiting_homologation",
            performed_by: user?.id || null,
            performed_by_name: sentByName || "Analista de Conversão",
            notes: analystName
              ? `Enviado para homologação e atribuído ao implantador ${analystName}.`
              : "Enviado para homologação (Fila em Aberto).",
            issues_count: 0,
          });

        if (logError) {
          console.error("Error creating homologation log event:", logError);
        }

        // Create notification for the implantador team or specific analyst removed by request


        await fetchQueue();
        return true;
      } catch (err) {
        console.error("Error sending to homologation:", err);
        return false;
      }
    },
    [fetchQueue]
  );

  // Approve homologation
  const approveHomologation = useCallback(
    async (queueId: string) => {
      return updateQueueStatus(queueId, "done");
    },
    [updateQueueStatus]
  );

  // Helper to get item by project ID
  const getItemByProjectId = useCallback(
    (projectId: string) => {
      return queue.find((item) => item.projectId === projectId);
    },
    [queue]
  );

  // Remove or unassign from queue
  const removeFromQueue = useCallback(
    async (queueId: string, projectId: string) => {
      try {
        // Fetch current item to check if it's assigned
        const { data: queueItem } = await supabase
          .from("conversion_queue")
          .select("assigned_to, queue_status")
          .eq("id", queueId)
          .single();

        if (queueItem && queueItem.assigned_to) {
          // If assigned, we return it to the Pending state (unassign)
          const { error: queueError } = await supabase
            .from("conversion_queue")
            .update({
              assigned_to: null,
              assigned_to_name: null,
              assigned_at: null,
              started_at: null,
              queue_status: "pending",
            })
            .eq("id", queueId);

          if (queueError) throw queueError;

          // Update project to remove the responsible person but keep it in-progress
          const { error: projectError } = await supabase
            .from("projects")
            .update({
              conversion_responsible: null,
              conversion_start_date: null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", projectId);

          if (projectError) {
            console.error("Error updating project on queue reset:", projectError);
          }

          activityLogger.logConversionAction(
            "conversion_queue_unassigned",
            projectId,
            "",
            { queueId }
          );

          await fetchQueue();
          toast.success("Conversão devolvida para a fila de Pendentes");
          return true;
        } else {
          // If not assigned, delete completely from queue
          const { error: deleteError } = await supabase
            .from("conversion_queue")
            .delete()
            .eq("id", queueId);

          if (deleteError) throw deleteError;

          // Update project to reset conversion state
          const { error: projectError } = await supabase
            .from("projects")
            .update({
              conversion_sent_at: null,
              conversion_status: "todo",
              conversion_responsible: null,
              conversion_start_date: null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", projectId);

          if (projectError) {
            console.error("Error updating project on removal from queue:", projectError);
          }

          activityLogger.logConversionAction(
            "conversion_queue_removed",
            projectId,
            "",
            { queueId }
          );

          await fetchQueue();
          toast.success("Removido da fila com sucesso");
          return true;
        }
      } catch (err) {
        console.error("Error updating queue item:", err);
        toast.error("Erro ao atualizar fila de conversão");
        return false;
      }
    },
    [fetchQueue]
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
    sendToHomologation,
    approveHomologation,
    getItemByProjectId,
    refetch: fetchQueue,
  };
}
