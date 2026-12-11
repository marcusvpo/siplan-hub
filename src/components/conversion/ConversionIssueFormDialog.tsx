import { useContext, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useConversionIssues,
  ISSUE_KIND_LABELS,
  type ConversionIssue,
} from "@/hooks/useConversionIssues";
import { CONVERSION_QUEUE_QUERY_KEY } from "@/hooks/useConversionQueue";
import { useTeamAreas } from "@/hooks/useTeamAreas";
import { AuthContext } from "@/contexts/AuthContextValue";
import { supabase } from "@/integrations/supabase/client";
import type { ConversionIssueKind } from "@/types/conversion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

const ISSUE_KINDS: ConversionIssueKind[] = [
  "post_golive",
  "pending_leg",
  "homologation_followup",
];

const ISSUE_PRIORITY_LABELS: Record<ConversionIssue["priority"], string> = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
  critical: "Crítica",
};

interface SelectableProject {
  id: string;
  client_name: string;
  ticket_number: string | null;
  system_type: string | null;
  global_status: string | null;
}

interface IssueFormState {
  projectId: string;
  title: string;
  description: string;
  issueKind: ConversionIssueKind;
  priority: ConversionIssue["priority"];
  ticketNumber0800: string;
  externalLink: string;
  assignedTo: string;
}

export interface ConversionIssueFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  projectName?: string;
  queueId?: string | null;
  defaultAssigneeId?: string | null;
  onCreated?: () => void;
  /**
   * Modo da aba de Pendências: quando `projectId` vem vazio, exibe o seletor
   * de projetos (inclusive finalizados). Sem esta flag o projeto é fixo.
   */
  allowProjectSelection?: boolean;
  /** Pendência existente a editar. Ausente = criação. */
  issue?: ConversionIssue | null;
  /** Nome de quem relata. Se omitido, usa o usuário logado. */
  reportedByName?: string;
}

function buildInitialState(
  issue: ConversionIssue | null | undefined,
  projectId: string,
  defaultAssigneeId: string | null | undefined,
): IssueFormState {
  if (issue) {
    return {
      projectId: issue.projectId,
      title: issue.title,
      description: issue.description,
      issueKind: issue.issueKind,
      priority: issue.priority,
      ticketNumber0800: issue.ticketNumber0800 || "",
      externalLink: issue.externalLink || "",
      assignedTo: issue.assignedTo || "unassigned",
    };
  }
  return {
    projectId,
    title: "",
    description: "",
    issueKind: "post_golive",
    priority: "medium",
    ticketNumber0800: "",
    externalLink: "",
    assignedTo: defaultAssigneeId || "unassigned",
  };
}

/**
 * Formulário de criação/edição de pendência da Conversão (`conversion_issues`).
 * Reutilizado pela aba Pendências e pelo resgate de conversões finalizadas.
 * A pendência não reabre a fila: a conversão continua `done`.
 */
export function ConversionIssueFormDialog({
  open,
  onOpenChange,
  projectId,
  projectName,
  queueId = null,
  defaultAssigneeId = null,
  onCreated,
  allowProjectSelection = false,
  issue = null,
  reportedByName,
}: ConversionIssueFormDialogProps) {
  const auth = useContext(AuthContext);
  const queryClient = useQueryClient();
  const { createIssue, editIssue } = useConversionIssues(projectId || undefined);
  const { members = [] } = useTeamAreas();

  const isEditing = Boolean(issue);
  const canSelectProject = !isEditing && allowProjectSelection && !projectId;
  // Sem AuthProvider (testes isolados) não há como checar RBAC: o chamador já controla o botão.
  const canSave = auth
    ? isEditing
      ? auth.hasPermission("conversion_home", "edit") ||
        auth.hasPermission("conversion_home", "execute")
      : auth.hasPermission("conversion_home", "create") ||
        auth.hasPermission("conversion_home", "edit")
    : true;
  const reporterName =
    reportedByName ||
    auth?.fullName ||
    (auth?.user?.user_metadata?.full_name as string | undefined) ||
    auth?.user?.email ||
    "Analista";

  const [formState, setFormState] = useState<IssueFormState>(() =>
    buildInitialState(issue, projectId, defaultAssigneeId),
  );
  const [projectSearch, setProjectSearch] = useState("");

  useEffect(() => {
    if (!open) return;
    setFormState(buildInitialState(issue, projectId, defaultAssigneeId));
    setProjectSearch("");
  }, [open, issue, projectId, defaultAssigneeId]);

  // Busca de todos os projetos (inclusive encerrados) apenas no modo seletor
  const { data: allProjects = [] } = useQuery({
    queryKey: ["conversionIssuesAllProjects"],
    enabled: open && canSelectProject,
    staleTime: 2 * 60 * 1000,
    queryFn: async (): Promise<SelectableProject[]> => {
      const { data, error } = await supabase
        .from("projects")
        .select("id, client_name, ticket_number, system_type, global_status")
        .eq("is_deleted", false)
        .order("client_name");
      if (error) throw error;
      return (data || []) as SelectableProject[];
    },
  });

  const conversionMembers = useMemo(() => {
    const conv = members.filter((m) => m.area === "conversion");
    return conv.length > 0 ? conv : members;
  }, [members]);

  const filteredProjectsForSelect = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return allProjects.slice(0, 80);
    return allProjects
      .filter(
        (p) =>
          p.client_name?.toLowerCase().includes(q) ||
          p.ticket_number?.toLowerCase().includes(q) ||
          p.system_type?.toLowerCase().includes(q),
      )
      .slice(0, 80);
  }, [allProjects, projectSearch]);

  const fixedProjectLabel = issue?.clientName || projectName || "Projeto selecionado";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) {
      toast.error("Você não tem permissão para registrar pendências.");
      return;
    }
    if (!formState.title.trim() || !formState.description.trim()) {
      toast.error("Preencha o título e a descrição da pendência.");
      return;
    }
    if (!isEditing && !formState.projectId) {
      toast.error("Selecione o projeto.");
      return;
    }
    if (
      formState.externalLink.trim() &&
      !/^https?:\/\//i.test(formState.externalLink.trim())
    ) {
      toast.error("O link externo deve começar com http:// ou https://.");
      return;
    }

    const assignedId = formState.assignedTo !== "unassigned" ? formState.assignedTo : null;
    const assignedMember = assignedId ? members.find((m) => m.id === assignedId) : null;

    try {
      if (issue) {
        await editIssue.mutateAsync({
          id: issue.id,
          targetProjectId: issue.projectId,
          title: formState.title,
          description: formState.description,
          issueKind: formState.issueKind,
          priority: formState.priority,
          ticketNumber0800: formState.ticketNumber0800 || null,
          externalLink: formState.externalLink || null,
          assignedTo: assignedId,
          assignedToName: assignedMember?.name || null,
        });
      } else {
        await createIssue.mutateAsync({
          projectId: formState.projectId,
          queueId: queueId ?? null,
          title: formState.title,
          description: formState.description,
          issueKind: formState.issueKind,
          status: "open",
          priority: formState.priority,
          ticketNumber0800: formState.ticketNumber0800 || null,
          externalLink: formState.externalLink || null,
          assignedTo: assignedId,
          assignedToName: assignedMember?.name || null,
          reportedBy: reporterName,
        });
        // A pendência muda o agrupamento das conversões finalizadas.
        queryClient.invalidateQueries({ queryKey: CONVERSION_QUEUE_QUERY_KEY });
        onCreated?.();
      }
      onOpenChange(false);
    } catch {
      // Erro já exibido pelo hook
    }
  };

  const isSaving = createIssue.isPending || editIssue.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="conversion-issue-form-dialog"
        className="flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0 sm:max-h-[90dvh] sm:p-0"
      >
        <DialogHeader className="shrink-0 border-b px-4 py-3 pr-14 sm:px-6">
          <DialogTitle className="text-base">
            {isEditing ? "Editar pendência" : "Relatar pendência"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Pós-Implantação, perna faltante ou complemento de homologação, inclusive para
            projetos já finalizados.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
          <div
            data-testid="conversion-issue-form-body"
            className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-6"
          >
            {canSelectProject ? (
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">
                  Projeto / Cartório <span className="text-destructive">*</span>
                </Label>
                <Input
                  value={projectSearch}
                  onChange={(e) => setProjectSearch(e.target.value)}
                  placeholder="Filtrar projeto por nome ou Nº Chamado..."
                  className="h-10 text-base sm:h-9 sm:text-xs"
                />
                <Select
                  value={formState.projectId}
                  onValueChange={(v) => setFormState((prev) => ({ ...prev, projectId: v }))}
                >
                  <SelectTrigger className="h-10 text-base sm:h-9 sm:text-xs">
                    <SelectValue placeholder="Selecione o projeto" />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredProjectsForSelect.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.client_name}
                        {p.ticket_number ? ` (#${p.ticket_number})` : ""}
                        {p.global_status === "done" ? " · Finalizado" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-1">
                <span className="text-[11px] text-muted-foreground">Projeto / Cartório</span>
                <p
                  data-testid="conversion-issue-form-project"
                  className="rounded-md border bg-muted/30 px-3 py-2 text-sm font-medium"
                >
                  {fixedProjectLabel}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Tipo</Label>
                <Select
                  value={formState.issueKind}
                  onValueChange={(v) =>
                    setFormState((prev) => ({ ...prev, issueKind: v as ConversionIssueKind }))
                  }
                >
                  <SelectTrigger className="h-10 text-base sm:h-9 sm:text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ISSUE_KINDS.map((kind) => (
                      <SelectItem key={kind} value={kind}>
                        {ISSUE_KIND_LABELS[kind]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Prioridade</Label>
                <Select
                  value={formState.priority}
                  onValueChange={(v) =>
                    setFormState((prev) => ({
                      ...prev,
                      priority: v as ConversionIssue["priority"],
                    }))
                  }
                >
                  <SelectTrigger className="h-10 text-base sm:h-9 sm:text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(ISSUE_PRIORITY_LABELS) as ConversionIssue["priority"][]).map(
                      (priority) => (
                        <SelectItem key={priority} value={priority}>
                          {ISSUE_PRIORITY_LABELS[priority]}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="conversion-issue-title" className="text-xs font-medium">
                Título <span className="text-destructive">*</span>
              </Label>
              <Input
                id="conversion-issue-title"
                value={formState.title}
                onChange={(e) => setFormState((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Ex.: Falta migrar acervo de escrituras antigas"
                className="h-10 text-base sm:h-9 sm:text-sm"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="conversion-issue-description" className="text-xs font-medium">
                Descrição <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="conversion-issue-description"
                value={formState.description}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, description: e.target.value }))
                }
                rows={4}
                placeholder="Detalhe o problema, tabela/módulo afetado e contexto..."
                className="text-base sm:text-sm"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="conversion-issue-ticket" className="text-xs font-medium">
                  Chamado 0800
                </Label>
                <Input
                  id="conversion-issue-ticket"
                  value={formState.ticketNumber0800}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, ticketNumber0800: e.target.value }))
                  }
                  placeholder="Opcional"
                  className="h-10 text-base sm:h-9 sm:text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Responsável</Label>
                <Select
                  value={formState.assignedTo}
                  onValueChange={(v) => setFormState((prev) => ({ ...prev, assignedTo: v }))}
                >
                  <SelectTrigger
                    aria-label="Responsável"
                    className="h-10 text-base sm:h-9 sm:text-xs"
                  >
                    <SelectValue placeholder="Sem responsável" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Sem responsável</SelectItem>
                    {conversionMembers.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="conversion-issue-link" className="text-xs font-medium">
                Link externo (SharePoint / OneDrive / evidência)
              </Label>
              <Input
                id="conversion-issue-link"
                value={formState.externalLink}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, externalLink: e.target.value }))
                }
                placeholder="https://..."
                className="h-10 text-base sm:h-9 sm:text-sm"
              />
            </div>
          </div>

          <div className="flex shrink-0 flex-col-reverse gap-2 border-t bg-muted/20 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-10 text-xs sm:h-8"
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSaving || !canSave} className="h-10 text-xs sm:h-8">
              {isSaving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              {isEditing ? "Salvar alterações" : "Cadastrar pendência"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
