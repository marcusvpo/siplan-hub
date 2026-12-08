import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { generatePdfBlob } from "@/modules/pdf";
import { KnowledgeTransitionReportTemplate } from "@/modules/pdf/templates/KnowledgeTransitionReportTemplate";
import {
  buildInitialTransitionDocument,
  buildTransitionInteractiveHtml,
  normalizeTransitionDocument,
  type DtcAttachmentCategory,
  type DtcSignedAttachment,
  type KnowledgeTransitionDocument,
  type ProjectKnowledgeTransitionRecord,
} from "@/modules/dtc";
import type { ProjectV2 } from "@/types/ProjectV2";
import type { Json, ProjectKnowledgeTransitionRow } from "@/integrations/supabase/types";

export const DTC_MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024; // 15 MB por arquivo
export const DTC_SMTP_SAFE_TOTAL_BYTES = 18 * 1024 * 1024; // Alerta de teto seguro SMTP

function sanitizeSlug(name: string): string {
  return (name || "Cartorio")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w-]+/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 60);
}

function sanitizeFileName(name: string): string {
  return (name || "documento")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w.\-() ]+/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 140);
}

export function formatDtcBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export async function getDtcFileSignedUrl(storagePath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from("project-files")
    .createSignedUrl(storagePath, 3600);
  if (error) throw error;
  return data.signedUrl;
}

export async function downloadDtcFile(storagePath: string, fileName: string): Promise<void> {
  const { data, error } = await supabase.storage
    .from("project-files")
    .download(storagePath);
  if (error) throw error;
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName || "documento";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function parseSignedAttachments(raw: unknown): DtcSignedAttachment[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is DtcSignedAttachment =>
      Boolean(item) &&
      typeof item === "object" &&
      typeof (item as DtcSignedAttachment).storagePath === "string" &&
      Boolean((item as DtcSignedAttachment).storagePath),
  );
}

function mapRow(row: ProjectKnowledgeTransitionRow): ProjectKnowledgeTransitionRecord {
  return {
    ...row,
    document_data: (row.document_data || {}) as unknown as KnowledgeTransitionDocument,
    signed_attachments: parseSignedAttachments(row.signed_attachments),
  };
}

export interface DtcDispatchRecipient {
  email: string;
  name: string;
}

export interface DtcLibraryItem {
  id: string;
  projectId: string;
  clientName: string;
  ticketNumber: string;
  systemType: string;
  submodule: string;
  installedVersion: string;
  status: "draft" | "completed";
  implementerName: string;
  officialName: string;
  deliveryDate: string;
  postStartDate: string;
  postEndDate: string;
  updatedAt: string;
  submittedAt: string | null;
  submittedByName: string | null;
  emailDispatchDone: boolean;
  emailDispatchedAt: string | null;
  emailDispatchedBy: string | null;
  emailDispatchSkipped: boolean;
  emailDispatchSkipReason: string | null;
  dispatchToRecipients: DtcDispatchRecipient[];
  dispatchCcRecipients: DtcDispatchRecipient[];
  dispatchAllRecipients: DtcDispatchRecipient[];
  dispatchAttachmentsCount: number;
  attachmentsCount: number;
  gainsCount: number;
  positivePointsCount: number;
  openPendingCount: number;
  totalPendingCount: number;
  suggestionsCount: number;
  openTicketsCount: number;
  localTeamCount: number;
  satisfactionScore: number | null;
  pdfStoragePath: string | null;
  htmlStoragePath: string | null;
}

export interface DtcAvailableProject {
  id: string;
  client_name: string;
  ticket_number: string | null;
  system_type: string;
  implementation_responsible: string | null;
}

export function useKnowledgeTransitionsLibrary() {
  return useQuery({
    queryKey: ["projectKnowledgeTransitionsLibrary"],
    queryFn: async (): Promise<DtcLibraryItem[]> => {
      const [{ data: rows, error }, { data: profilesData }, { data: dispatchRows }] =
        await Promise.all([
          supabase
            .from("project_knowledge_transitions")
            .select(
              `
              id,
              project_id,
              status,
              document_data,
              signed_attachments,
              pdf_storage_path,
              html_storage_path,
              email_dispatched_at,
              email_dispatch_done,
              email_dispatched_by,
              email_dispatch_skipped,
              email_dispatch_skip_reason,
              submitted_at,
              submitted_by,
              updated_by,
              updated_at,
              projects (
                id,
                client_name,
                ticket_number,
                system_type,
                implementation_responsible,
                implementation_phase1,
                project_leader,
                post_responsible,
                is_deleted
              )
            `,
            )
            .order("updated_at", { ascending: false }),
          supabase.from("profiles").select("id, full_name, email"),
          supabase
            .from("automation_dispatches")
            .select("project_id, dispatched_at, dispatched_by, recipients, metadata")
            .eq("automation_type", "transicao_conhecimento_concluida")
            .order("dispatched_at", { ascending: false }),
        ]);

      if (error) throw error;

      const profileMap = new Map<string, string>();
      const emailToNameMap = new Map<string, string>();
      for (const p of profilesData || []) {
        if (p.id && p.full_name) profileMap.set(p.id, p.full_name);
        if (p.email && p.full_name) {
          emailToNameMap.set(p.email.trim().toLowerCase(), p.full_name);
        }
      }

      const dispatchByProject = new Map<
        string,
        {
          dispatchedAt: string | null;
          dispatchedBy: string | null;
          toRecipients: DtcDispatchRecipient[];
          ccRecipients: DtcDispatchRecipient[];
          allRecipients: DtcDispatchRecipient[];
          attachmentsCount: number;
        }
      >();

      const resolveEmail = (rawEmail: string): DtcDispatchRecipient => {
        const clean = rawEmail.trim().toLowerCase();
        return {
          email: clean,
          name: emailToNameMap.get(clean) || clean.split("@")[0] || clean,
        };
      };

      for (const d of dispatchRows || []) {
        if (!d.project_id || dispatchByProject.has(d.project_id)) continue;
        const meta = (d.metadata || {}) as Record<string, unknown>;
        const rawTo = Array.isArray(meta.to_emails)
          ? (meta.to_emails as unknown[]).filter((x): x is string => typeof x === "string" && x.trim().length > 0)
          : [];
        const rawCc = Array.isArray(meta.cc_emails)
          ? (meta.cc_emails as unknown[]).filter((x): x is string => typeof x === "string" && x.trim().length > 0)
          : [];
        const rawAll = Array.isArray(d.recipients)
          ? (d.recipients as unknown[]).filter((x): x is string => typeof x === "string" && x.trim().length > 0)
          : [];

        const toList = (rawTo.length > 0 ? rawTo : rawAll).map(resolveEmail);
        const toSet = new Set(toList.map((r) => r.email));
        const ccList = rawCc
          .map(resolveEmail)
          .filter((r) => !toSet.has(r.email));
        const allList = Array.from(
          new Map(
            [...toList, ...ccList, ...rawAll.map(resolveEmail)].map((r) => [r.email, r]),
          ).values(),
        );
        const attCount = Array.isArray(meta.attachments)
          ? meta.attachments.length
          : typeof meta.signed_attachments_count === "number"
            ? meta.signed_attachments_count
            : 0;

        dispatchByProject.set(d.project_id, {
          dispatchedAt: d.dispatched_at ?? null,
          dispatchedBy: d.dispatched_by ?? null,
          toRecipients: toList,
          ccRecipients: ccList,
          allRecipients: allList,
          attachmentsCount: attCount,
        });
      }

      const items: DtcLibraryItem[] = [];
      for (const raw of rows || []) {
        const projRaw = Array.isArray(raw.projects) ? raw.projects[0] : raw.projects;
        if (!projRaw || projRaw.is_deleted) continue;

        const doc = (raw.document_data || {}) as Partial<KnowledgeTransitionDocument>;
        const phase1 = projRaw.implementation_phase1 as Record<string, unknown> | null;
        const implementerName = String(
          (phase1?.responsible as string | undefined) ||
            projRaw.implementation_responsible ||
            projRaw.project_leader ||
            "Não definido",
        ).trim();

        const attachments = parseSignedAttachments(raw.signed_attachments);
        const gains = Array.isArray(doc.operationalGains) ? doc.operationalGains : [];
        const positives = Array.isArray(doc.positivePoints)
          ? doc.positivePoints.filter((p) => typeof p === "string" && p.trim().length > 0)
          : [];
        const pendings = Array.isArray(doc.pendingItems) ? doc.pendingItems : [];
        const openPendings = pendings.filter((p) => {
          const st = (p?.status || "").toLowerCase();
          return st !== "resolvido" && st !== "cancelado";
        });
        const suggestions = Array.isArray(doc.improvementSuggestions)
          ? doc.improvementSuggestions
          : [];
        const tickets = Array.isArray(doc.pendingTickets) ? doc.pendingTickets : [];
        const openTickets = tickets.filter((t) => t?.status !== "closed");
        const localTeam = Array.isArray(doc.localTeam) ? doc.localTeam : [];

        const authorId = raw.submitted_by || raw.updated_by || null;
        const satisfaction =
          typeof doc.clientSatisfactionScore === "number" && doc.clientSatisfactionScore > 0
            ? doc.clientSatisfactionScore
            : null;

        const dispatchInfo = dispatchByProject.get(raw.project_id);
        const effectiveDispatchDone = Boolean(raw.email_dispatch_done || dispatchInfo);

        items.push({
          id: raw.id,
          projectId: raw.project_id,
          clientName: projRaw.client_name || "Serventia",
          ticketNumber: projRaw.ticket_number || "",
          systemType: projRaw.system_type || "Sistema",
          submodule: (doc.submodule || "").trim(),
          installedVersion: (doc.installedVersion || "").trim(),
          status: raw.status === "completed" ? "completed" : "draft",
          implementerName,
          officialName: (doc.clientOficial || doc.clientResponsible || "").trim(),
          deliveryDate: (doc.deliveryDate || "").trim(),
          postStartDate: (doc.postStartDate || "").trim(),
          postEndDate: (doc.postEndDate || "").trim(),
          updatedAt: raw.updated_at,
          submittedAt: raw.submitted_at,
          submittedByName: authorId ? profileMap.get(authorId) ?? null : null,
          emailDispatchDone: effectiveDispatchDone,
          emailDispatchedAt: raw.email_dispatched_at || dispatchInfo?.dispatchedAt || null,
          emailDispatchedBy: raw.email_dispatched_by || dispatchInfo?.dispatchedBy || null,
          emailDispatchSkipped: Boolean(raw.email_dispatch_skipped),
          emailDispatchSkipReason: raw.email_dispatch_skip_reason ?? null,
          dispatchToRecipients: dispatchInfo?.toRecipients || [],
          dispatchCcRecipients: dispatchInfo?.ccRecipients || [],
          dispatchAllRecipients: dispatchInfo?.allRecipients || [],
          dispatchAttachmentsCount: dispatchInfo?.attachmentsCount || 0,
          attachmentsCount: attachments.length,
          gainsCount: gains.length,
          positivePointsCount: positives.length,
          openPendingCount: openPendings.length,
          totalPendingCount: pendings.length,
          suggestionsCount: suggestions.length,
          openTicketsCount: openTickets.length,
          localTeamCount: localTeam.length,
          satisfactionScore: satisfaction,
          pdfStoragePath: raw.pdf_storage_path,
          htmlStoragePath: raw.html_storage_path,
        });
      }

      return items;
    },
  });
}

export function useProjectsAvailableForDtc(existingProjectIds: string[]) {
  return useQuery({
    queryKey: ["projectsAvailableForDtc", existingProjectIds.length],
    queryFn: async (): Promise<DtcAvailableProject[]> => {
      const { data, error } = await supabase
        .from("projects")
        .select("id, client_name, ticket_number, system_type, implementation_responsible")
        .eq("is_deleted", false)
        .order("client_name", { ascending: true });

      if (error) throw error;
      const existing = new Set(existingProjectIds);
      return (data || []).filter((p) => !existing.has(p.id)) as DtcAvailableProject[];
    },
  });
}

export function useProjectKnowledgeTransition(projectId: string | null) {
  return useQuery({
    queryKey: ["projectKnowledgeTransition", projectId],
    queryFn: async (): Promise<ProjectKnowledgeTransitionRecord | null> => {
      if (!projectId) return null;
      const { data, error } = await supabase
        .from("project_knowledge_transitions")
        .select("*")
        .eq("project_id", projectId)
        .maybeSingle();

      if (error) throw error;
      if (!data) return null;
      return mapRow(data as ProjectKnowledgeTransitionRow);
    },
    enabled: !!projectId,
  });
}

export function useCreateProjectKnowledgeTransition() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (project: ProjectV2): Promise<ProjectKnowledgeTransitionRecord> => {
      const initialDoc = buildInitialTransitionDocument(project);
      const { data, error } = await supabase
        .from("project_knowledge_transitions")
        .upsert(
          {
            project_id: project.id,
            status: "draft",
            document_data: initialDoc as unknown as Json,
            signed_attachments: [] as unknown as Json,
            created_by: user?.id ?? null,
            updated_by: user?.id ?? null,
          },
          { onConflict: "project_id" },
        )
        .select("*")
        .single();

      if (error) throw error;
      return mapRow(data as ProjectKnowledgeTransitionRow);
    },
    onSuccess: (_data, project) => {
      queryClient.invalidateQueries({
        queryKey: ["projectKnowledgeTransition", project.id],
      });
      queryClient.invalidateQueries({
        queryKey: ["projectKnowledgeTransitionsLibrary"],
      });
    },
  });
}

export function useSaveProjectKnowledgeTransition() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async ({
      projectId,
      documentData,
    }: {
      projectId: string;
      documentData: KnowledgeTransitionDocument;
    }): Promise<ProjectKnowledgeTransitionRecord> => {
      const { data, error } = await supabase
        .from("project_knowledge_transitions")
        .update({
          document_data: documentData as unknown as Json,
          updated_by: user?.id ?? null,
        })
        .eq("project_id", projectId)
        .select("*")
        .single();

      if (error) throw error;
      return mapRow(data as ProjectKnowledgeTransitionRow);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(
        ["projectKnowledgeTransition", data.project_id],
        data,
      );
      queryClient.invalidateQueries({
        queryKey: ["projectKnowledgeTransitionsLibrary"],
      });
    },
  });
}

export function useUploadDtcAttachments() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async ({
      projectId,
      files,
      category,
      existingAttachments,
    }: {
      projectId: string;
      files: File[];
      category: DtcAttachmentCategory;
      existingAttachments: DtcSignedAttachment[];
    }): Promise<ProjectKnowledgeTransitionRecord> => {
      if (files.length === 0) {
        throw new Error("Selecione ao menos um arquivo para anexar.");
      }

      const oversized = files.find((f) => f.size > DTC_MAX_ATTACHMENT_BYTES);
      if (oversized) {
        throw new Error(
          `O arquivo "${oversized.name}" ultrapassa o limite de 15 MB por documento.`,
        );
      }

      const actorName =
        (user?.user_metadata?.full_name as string | undefined) ||
        user?.email ||
        "Implantador";

      const uploaded: DtcSignedAttachment[] = [];

      for (const file of files) {
        const id = crypto.randomUUID();
        const safeName = sanitizeFileName(file.name);
        const storagePath = `transitions/${projectId}/attachments/${id}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("project-files")
          .upload(storagePath, file, {
            contentType: file.type || "application/octet-stream",
            upsert: false,
          });

        if (uploadError) throw uploadError;

        uploaded.push({
          id,
          name: file.name,
          category,
          storagePath,
          mimeType: file.type || "application/octet-stream",
          size: file.size,
          uploadedAt: new Date().toISOString(),
          uploadedBy: actorName,
        });
      }

      const merged = [...existingAttachments, ...uploaded];

      const { data, error } = await supabase
        .from("project_knowledge_transitions")
        .update({
          signed_attachments: merged as unknown as Json,
          updated_by: user?.id ?? null,
        })
        .eq("project_id", projectId)
        .select("*")
        .single();

      if (error) throw error;
      return mapRow(data as ProjectKnowledgeTransitionRow);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(
        ["projectKnowledgeTransition", data.project_id],
        data,
      );
      queryClient.invalidateQueries({
        queryKey: ["projectKnowledgeTransitionsLibrary"],
      });
    },
  });
}

export function useUpdateDtcAttachmentMeta() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async ({
      projectId,
      attachmentId,
      patch,
      existingAttachments,
    }: {
      projectId: string;
      attachmentId: string;
      patch: Partial<Pick<DtcSignedAttachment, "category" | "label">>;
      existingAttachments: DtcSignedAttachment[];
    }): Promise<ProjectKnowledgeTransitionRecord> => {
      const updated = existingAttachments.map((item) =>
        item.id === attachmentId ? { ...item, ...patch } : item,
      );

      const { data, error } = await supabase
        .from("project_knowledge_transitions")
        .update({
          signed_attachments: updated as unknown as Json,
          updated_by: user?.id ?? null,
        })
        .eq("project_id", projectId)
        .select("*")
        .single();

      if (error) throw error;
      return mapRow(data as ProjectKnowledgeTransitionRow);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(
        ["projectKnowledgeTransition", data.project_id],
        data,
      );
      queryClient.invalidateQueries({
        queryKey: ["projectKnowledgeTransitionsLibrary"],
      });
    },
  });
}

export function useDeleteDtcAttachment() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async ({
      projectId,
      attachment,
      existingAttachments,
    }: {
      projectId: string;
      attachment: DtcSignedAttachment;
      existingAttachments: DtcSignedAttachment[];
    }): Promise<ProjectKnowledgeTransitionRecord> => {
      const { error: storageError } = await supabase.storage
        .from("project-files")
        .remove([attachment.storagePath]);

      if (storageError) {
        console.error("Erro ao remover anexo do Storage:", storageError);
      }

      const remaining = existingAttachments.filter((a) => a.id !== attachment.id);

      const { data, error } = await supabase
        .from("project_knowledge_transitions")
        .update({
          signed_attachments: remaining as unknown as Json,
          updated_by: user?.id ?? null,
        })
        .eq("project_id", projectId)
        .select("*")
        .single();

      if (error) throw error;
      return mapRow(data as ProjectKnowledgeTransitionRow);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(
        ["projectKnowledgeTransition", data.project_id],
        data,
      );
      queryClient.invalidateQueries({
        queryKey: ["projectKnowledgeTransitionsLibrary"],
      });
    },
  });
}

export function useFinalizeProjectKnowledgeTransition() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async ({
      project,
      documentData,
      signedAttachments = [],
      postSpecialists,
    }: {
      project: ProjectV2;
      documentData: KnowledgeTransitionDocument;
      signedAttachments?: DtcSignedAttachment[];
      postSpecialists?: string[];
    }): Promise<ProjectKnowledgeTransitionRecord> => {
      const normalizedDoc = normalizeTransitionDocument(documentData, project);
      const slug = sanitizeSlug(project.clientName);
      const pdfPath = `transitions/${project.id}/DTC_${slug}.pdf`;
      const htmlPath = `transitions/${project.id}/DTC_${slug}.html`;

      const pdfElement = React.createElement(KnowledgeTransitionReportTemplate, {
        doc: normalizedDoc,
        project,
        signedAttachments,
        postSpecialists,
      });
      const pdfBlob = await generatePdfBlob(pdfElement);
      const htmlContent = buildTransitionInteractiveHtml(normalizedDoc, project, {
        signedAttachments,
        postSpecialists,
      });
      const htmlBlob = new Blob([htmlContent], { type: "text/html;charset=utf-8" });

      const [pdfUpload, htmlUpload] = await Promise.all([
        supabase.storage.from("project-files").upload(pdfPath, pdfBlob, {
          contentType: "application/pdf",
          upsert: true,
        }),
        supabase.storage.from("project-files").upload(htmlPath, htmlBlob, {
          contentType: "text/html;charset=utf-8",
          upsert: true,
        }),
      ]);

      if (pdfUpload.error) throw pdfUpload.error;
      if (htmlUpload.error) throw htmlUpload.error;

      const actorName =
        (user?.user_metadata?.full_name as string | undefined) ||
        user?.email ||
        "Sistema";

      const { data, error } = await supabase
        .from("project_knowledge_transitions")
        .update({
          status: "completed",
          document_data: normalizedDoc as unknown as Json,
          signed_attachments: signedAttachments as unknown as Json,
          pdf_storage_path: pdfPath,
          html_storage_path: htmlPath,
          submitted_at: new Date().toISOString(),
          submitted_by: user?.id ?? null,
          updated_by: user?.id ?? null,
          email_dispatched_by: actorName,
        })
        .eq("project_id", project.id)
        .select("*")
        .single();

      if (error) throw error;
      return mapRow(data as ProjectKnowledgeTransitionRow);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(
        ["projectKnowledgeTransition", data.project_id],
        data,
      );
      queryClient.invalidateQueries({
        queryKey: ["projectDetails", data.project_id],
      });
      queryClient.invalidateQueries({
        queryKey: ["projectKnowledgeTransitionsLibrary"],
      });
    },
  });
}

export function useReopenProjectKnowledgeTransition() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (projectId: string): Promise<ProjectKnowledgeTransitionRecord> => {
      const { data, error } = await supabase
        .from("project_knowledge_transitions")
        .update({
          status: "draft",
          updated_by: user?.id ?? null,
        })
        .eq("project_id", projectId)
        .select("*")
        .single();

      if (error) throw error;
      return mapRow(data as ProjectKnowledgeTransitionRow);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(
        ["projectKnowledgeTransition", data.project_id],
        data,
      );
      queryClient.invalidateQueries({
        queryKey: ["projectKnowledgeTransitionsLibrary"],
      });
    },
  });
}
