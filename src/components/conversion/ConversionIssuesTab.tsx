import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import {
  useConversionIssues,
  ISSUE_KIND_LABELS,
  type ConversionIssue,
} from "@/hooks/useConversionIssues";
import { supabase } from "@/integrations/supabase/client";
import { useTeamAreas } from "@/hooks/useTeamAreas";
import { usePermissions } from "@/hooks/usePermissions";
import type { ConversionIssueKind } from "@/types/conversion";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertCircle,
  Search,
  Plus,
  User,
  Calendar,
  CheckCircle,
  MoreVertical,
  UserCheck,
  ExternalLink,
  Pencil,
  RotateCcw,
  Trash2,
  Loader2,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface ConversionIssuesTabProps {
  currentUserId: string;
  currentUserName: string;
  /** @deprecated Mantido apenas por compatibilidade; o controle real usa RBAC (usePermissions). */
  isConversionTeam?: boolean;
}

const PRIORITIES = {
  low: {
    label: "Baixa",
    color:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/40 dark:text-slate-300 dark:border-slate-700",
    bar: "border-l-slate-400",
  },
  medium: {
    label: "Média",
    color:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/30 dark:text-blue-300 dark:border-blue-900/40",
    bar: "border-l-blue-500",
  },
  high: {
    label: "Alta",
    color:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-900/40",
    bar: "border-l-amber-500",
  },
  critical: {
    label: "Crítica",
    color:
      "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/30 dark:text-red-300 dark:border-red-900/40",
    bar: "border-l-red-500",
  },
};

const STATUSES = {
  open: {
    label: "Aberta",
    color: "bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-300",
  },
  in_progress: {
    label: "Em Resolução",
    color: "bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300",
  },
  resolved: {
    label: "Resolvida",
    color:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
  },
  closed: {
    label: "Fechada",
    color: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
};

interface SelectableProject {
  id: string;
  client_name: string;
  ticket_number: string | null;
  system_type: string | null;
  global_status: string | null;
}

export function ConversionIssuesTab({
  currentUserId,
  currentUserName,
}: ConversionIssuesTabProps) {
  const { hasPermission } = usePermissions();
  const canCreate = hasPermission("conversion_home", "create") || hasPermission("conversion_home", "edit");
  const canEdit = hasPermission("conversion_home", "edit") || hasPermission("conversion_home", "execute");
  const canDelete = hasPermission("conversion_home", "delete");

  const {
    issues,
    isLoading,
    createIssue,
    updateIssue,
    editIssue,
    resolveIssue,
    reopenIssue,
    deleteIssue,
  } = useConversionIssues();
  const { members = [] } = useTeamAreas();

  // Filtros
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("active");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [kindFilter, setKindFilter] = useState<string>("all");

  // Modais
  const [formDialogOpen, setFormDialogOpen] = useState(false);
  const [editingIssue, setEditingIssue] = useState<ConversionIssue | null>(null);
  const [resolveDialogOpen, setResolveDialogOpen] = useState(false);
  const [selectedIssue, setSelectedIssue] = useState<ConversionIssue | null>(null);
  const [deletingIssue, setDeletingIssue] = useState<ConversionIssue | null>(null);

  // Busca de todos os projetos (inclusive encerrados) para o seletor
  const [projectSearch, setProjectSearch] = useState("");
  const { data: allProjects = [] } = useQuery({
    queryKey: ["conversionIssuesAllProjects"],
    enabled: formDialogOpen,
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

  // Estado do formulário criar/editar
  const [formState, setFormState] = useState({
    projectId: "",
    title: "",
    description: "",
    issueKind: "post_golive" as ConversionIssueKind,
    priority: "medium" as ConversionIssue["priority"],
    ticketNumber0800: "",
    externalLink: "",
    assignedTo: "unassigned",
  });
  const [resolutionNotes, setResolutionNotes] = useState("");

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

  const filteredIssues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return issues.filter((issue) => {
      const matchesStatus =
        statusFilter === "all"
          ? true
          : statusFilter === "active"
            ? issue.status === "open" || issue.status === "in_progress"
            : issue.status === statusFilter;
      const matchesPriority =
        priorityFilter === "all" || issue.priority === priorityFilter;
      const matchesKind =
        kindFilter === "all" || issue.issueKind === kindFilter;
      const matchesSearch =
        !q ||
        issue.title.toLowerCase().includes(q) ||
        issue.description.toLowerCase().includes(q) ||
        issue.clientName?.toLowerCase().includes(q) ||
        issue.ticketNumber?.toLowerCase().includes(q) ||
        issue.ticketNumber0800?.toLowerCase().includes(q);
      return matchesStatus && matchesPriority && matchesKind && matchesSearch;
    });
  }, [issues, searchQuery, statusFilter, priorityFilter, kindFilter]);

  const openCreateDialog = () => {
    setEditingIssue(null);
    setProjectSearch("");
    setFormState({
      projectId: "",
      title: "",
      description: "",
      issueKind: "post_golive",
      priority: "medium",
      ticketNumber0800: "",
      externalLink: "",
      assignedTo: "unassigned",
    });
    setFormDialogOpen(true);
  };

  const openEditDialog = (issue: ConversionIssue) => {
    setEditingIssue(issue);
    setProjectSearch("");
    setFormState({
      projectId: issue.projectId,
      title: issue.title,
      description: issue.description,
      issueKind: issue.issueKind,
      priority: issue.priority,
      ticketNumber0800: issue.ticketNumber0800 || "",
      externalLink: issue.externalLink || "",
      assignedTo: issue.assignedTo || "unassigned",
    });
    setFormDialogOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.title.trim() || !formState.description.trim()) {
      toast.error("Preencha o título e a descrição da pendência.");
      return;
    }
    if (!editingIssue && !formState.projectId) {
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

    const assignedMember =
      formState.assignedTo !== "unassigned"
        ? conversionMembers.find((m) => m.id === formState.assignedTo)
        : null;

    if (editingIssue) {
      await editIssue.mutateAsync({
        id: editingIssue.id,
        targetProjectId: editingIssue.projectId,
        title: formState.title,
        description: formState.description,
        issueKind: formState.issueKind,
        priority: formState.priority,
        ticketNumber0800: formState.ticketNumber0800 || null,
        externalLink: formState.externalLink || null,
        assignedTo: assignedMember?.id || null,
        assignedToName: assignedMember?.name || null,
      });
    } else {
      await createIssue.mutateAsync({
        projectId: formState.projectId,
        title: formState.title,
        description: formState.description,
        issueKind: formState.issueKind,
        status: "open",
        priority: formState.priority,
        ticketNumber0800: formState.ticketNumber0800 || null,
        externalLink: formState.externalLink || null,
        assignedTo: assignedMember?.id || null,
        assignedToName: assignedMember?.name || null,
        reportedBy: currentUserName,
      });
    }
    setFormDialogOpen(false);
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIssue || !resolutionNotes.trim()) {
      toast.error("Informe a nota de resolução.");
      return;
    }
    await resolveIssue.mutateAsync({
      id: selectedIssue.id,
      notes: resolutionNotes,
      resolvedByUserId: currentUserId,
      resolvedByName: currentUserName,
      targetProjectId: selectedIssue.projectId,
    });
    setResolveDialogOpen(false);
    setSelectedIssue(null);
    setResolutionNotes("");
  };

  return (
    <div data-testid="conversion-issues-tab" className="space-y-2 pb-4">
      {/* Barra de filtros */}
      <div className="flex flex-col gap-1.5 rounded-lg border bg-muted/20 p-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative min-w-0 flex-1 sm:min-w-[200px]">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por cliente, título ou chamado..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-10 pl-8 text-base sm:h-8 sm:text-xs"
          />
        </div>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-10 w-full text-xs sm:h-8 sm:w-[150px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Abertas / Em Resolução</SelectItem>
            <SelectItem value="open">Apenas Abertas</SelectItem>
            <SelectItem value="in_progress">Em Resolução</SelectItem>
            <SelectItem value="resolved">Resolvidas</SelectItem>
            <SelectItem value="closed">Fechadas</SelectItem>
            <SelectItem value="all">Todos os Status</SelectItem>
          </SelectContent>
        </Select>

        <Select value={kindFilter} onValueChange={setKindFilter}>
          <SelectTrigger className="h-10 w-full text-xs sm:h-8 sm:w-[180px]">
            <SelectValue placeholder="Tipo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os Tipos</SelectItem>
            <SelectItem value="post_golive">Pós-GoLive</SelectItem>
            <SelectItem value="pending_leg">Sistema / Perna Pendente</SelectItem>
            <SelectItem value="homologation_followup">Complemento de Homologação</SelectItem>
          </SelectContent>
        </Select>

        <Select value={priorityFilter} onValueChange={setPriorityFilter}>
          <SelectTrigger className="h-10 w-full text-xs sm:h-8 sm:w-[130px]">
            <SelectValue placeholder="Prioridade" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Prioridades</SelectItem>
            <SelectItem value="critical">Crítica</SelectItem>
            <SelectItem value="high">Alta</SelectItem>
            <SelectItem value="medium">Média</SelectItem>
            <SelectItem value="low">Baixa</SelectItem>
          </SelectContent>
        </Select>

        {canCreate && (
          <Button
            type="button"
            size="sm"
            onClick={openCreateDialog}
            className="h-10 gap-1.5 text-xs sm:h-8"
          >
            <Plus className="h-3.5 w-3.5" />
            Relatar Pendência
          </Button>
        )}
      </div>

      {/* Lista */}
      {isLoading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : filteredIssues.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-10 text-center">
            <AlertCircle className="mb-2 h-10 w-10 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">
              Nenhuma pendência encontrada com os filtros atuais.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {filteredIssues.map((issue) => {
            const pMeta = PRIORITIES[issue.priority] || PRIORITIES.medium;
            const sMeta = STATUSES[issue.status] || STATUSES.open;
            const isClosedProject = issue.projectGlobalStatus === "done";
            const isResolved = issue.status === "resolved" || issue.status === "closed";

            return (
              <Card
                key={issue.id}
                className={cn("overflow-hidden border-l-4", pMeta.bar)}
              >
                <CardContent className="flex flex-col justify-between gap-3 p-3 sm:flex-row sm:items-start sm:p-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className={cn("text-[10px]", pMeta.color)}>
                        {pMeta.label}
                      </Badge>
                      <Badge variant="secondary" className={cn("text-[10px]", sMeta.color)}>
                        {sMeta.label}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {ISSUE_KIND_LABELS[issue.issueKind] || "Pós-GoLive"}
                      </Badge>
                      {isClosedProject && !isResolved && (
                        <Badge
                          variant="outline"
                          className="border-amber-300 bg-amber-50 text-[10px] text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                        >
                          Projeto Finalizado
                        </Badge>
                      )}
                      {issue.ticketNumber0800 && (
                        <EllevoTicketLink
                          ticketNumber={issue.ticketNumber0800}
                          className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]"
                        />
                      )}
                    </div>

                    <div>
                      <h4 className="break-words text-sm font-semibold text-foreground">
                        {issue.title}
                      </h4>
                      <p className="text-xs font-medium text-muted-foreground">
                        {issue.clientName || "Projeto"}
                        {issue.ticketNumber ? ` · OS #${issue.ticketNumber}` : ""}
                      </p>
                    </div>

                    <p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">
                      {issue.description}
                    </p>

                    {issue.externalLink && (
                      <a
                        href={issue.externalLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Abrir link / evidência externa
                      </a>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <User className="h-3 w-3" />
                        Relatado por <strong>{issue.reportedBy}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {format(issue.createdAt, "dd/MM/yyyy", { locale: ptBR })}
                      </span>
                      {issue.assignedToName && (
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="h-3 w-3" />
                          Responsável: <strong>{issue.assignedToName}</strong>
                        </span>
                      )}
                    </div>

                    {issue.resolutionNotes && (
                      <div className="rounded-md border border-emerald-200 bg-emerald-50/60 p-2 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                        <strong>Resolução{issue.resolvedByName ? ` (${issue.resolvedByName})` : ""}:</strong>{" "}
                        {issue.resolutionNotes}
                      </div>
                    )}
                  </div>

                  {(canEdit || canDelete) && (
                    <div className="flex shrink-0 items-center gap-1.5">
                      {canEdit && !isResolved && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-9 gap-1 text-xs"
                          onClick={() => {
                            setSelectedIssue(issue);
                            setResolutionNotes("");
                            setResolveDialogOpen(true);
                          }}
                        >
                          <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
                          Resolver
                        </Button>
                      )}

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9"
                            aria-label="Ações da pendência"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {canEdit && (
                            <DropdownMenuItem onClick={() => openEditDialog(issue)}>
                              <Pencil className="mr-2 h-3.5 w-3.5" />
                              Editar
                            </DropdownMenuItem>
                          )}
                          {canEdit && issue.status === "open" && (
                            <DropdownMenuItem
                              onClick={() =>
                                updateIssue.mutate({
                                  id: issue.id,
                                  targetProjectId: issue.projectId,
                                  updates: {
                                    status: "in_progress",
                                    assigned_to: currentUserId,
                                    assigned_to_name: currentUserName,
                                  },
                                })
                              }
                            >
                              <UserCheck className="mr-2 h-3.5 w-3.5" />
                              Assumir e Iniciar
                            </DropdownMenuItem>
                          )}
                          {canEdit && isResolved && (
                            <DropdownMenuItem
                              onClick={() =>
                                reopenIssue.mutate({
                                  id: issue.id,
                                  targetProjectId: issue.projectId,
                                })
                              }
                            >
                              <RotateCcw className="mr-2 h-3.5 w-3.5" />
                              Reabrir Pendência
                            </DropdownMenuItem>
                          )}
                          {canDelete && (
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => setDeletingIssue(issue)}
                            >
                              <Trash2 className="mr-2 h-3.5 w-3.5" />
                              Excluir
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal Criar / Editar Pendência */}
      <Dialog open={formDialogOpen} onOpenChange={setFormDialogOpen}>
        <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-lg overflow-hidden p-0">
          <form
            onSubmit={handleSaveForm}
            className="flex max-h-[calc(100dvh-1rem)] flex-col"
          >
            <div className="overflow-y-auto p-4 sm:p-6">
              <DialogHeader>
                <DialogTitle>
                  {editingIssue ? "Editar Pendência" : "Relatar Pendência / Complemento"}
                </DialogTitle>
                <DialogDescription>
                  Registre pendências pós-GoLive, sistemas/pernas pendentes ou complementos de homologação — inclusive para projetos já finalizados.
                </DialogDescription>
              </DialogHeader>

              <div className="mt-4 space-y-3">
                {!editingIssue && (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">
                      Projeto / Cartório <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      value={projectSearch}
                      onChange={(e) => setProjectSearch(e.target.value)}
                      placeholder="Filtrar projeto por nome ou OS..."
                      className="h-10 text-base sm:h-9 sm:text-xs"
                    />
                    <Select
                      value={formState.projectId}
                      onValueChange={(v) =>
                        setFormState((prev) => ({ ...prev, projectId: v }))
                      }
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
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Tipo</Label>
                    <Select
                      value={formState.issueKind}
                      onValueChange={(v) =>
                        setFormState((prev) => ({
                          ...prev,
                          issueKind: v as ConversionIssueKind,
                        }))
                      }
                    >
                      <SelectTrigger className="h-10 text-base sm:h-9 sm:text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="post_golive">Pós-GoLive</SelectItem>
                        <SelectItem value="pending_leg">Sistema / Perna Pendente</SelectItem>
                        <SelectItem value="homologation_followup">
                          Complemento de Homologação
                        </SelectItem>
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
                        <SelectItem value="low">Baixa</SelectItem>
                        <SelectItem value="medium">Média</SelectItem>
                        <SelectItem value="high">Alta</SelectItem>
                        <SelectItem value="critical">Crítica</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">
                    Título <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    value={formState.title}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="Ex.: Falta migrar acervo de escrituras antigas"
                    className="h-10 text-base sm:h-9 sm:text-sm"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">
                    Descrição <span className="text-destructive">*</span>
                  </Label>
                  <Textarea
                    value={formState.description}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        description: e.target.value,
                      }))
                    }
                    rows={3}
                    placeholder="Detalhe o problema, tabela/módulo afetado e contexto..."
                    className="text-base sm:text-sm"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Chamado 0800 / Ellevo</Label>
                    <Input
                      value={formState.ticketNumber0800}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          ticketNumber0800: e.target.value,
                        }))
                      }
                      placeholder="Opcional"
                      className="h-10 text-base sm:h-9 sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Responsável</Label>
                    <Select
                      value={formState.assignedTo}
                      onValueChange={(v) =>
                        setFormState((prev) => ({ ...prev, assignedTo: v }))
                      }
                    >
                      <SelectTrigger className="h-10 text-base sm:h-9 sm:text-xs">
                        <SelectValue placeholder="Não atribuído" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unassigned">Não atribuído</SelectItem>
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
                  <Label className="text-xs font-medium">
                    Link Externo (SharePoint / OneDrive / Evidência)
                  </Label>
                  <Input
                    value={formState.externalLink}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        externalLink: e.target.value,
                      }))
                    }
                    placeholder="https://..."
                    className="h-10 text-base sm:h-9 sm:text-sm"
                  />
                </div>
              </div>
            </div>

            <DialogFooter className="border-t bg-muted/20 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6">
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormDialogOpen(false)}
                className="h-10 sm:h-9"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={createIssue.isPending || editIssue.isPending}
                className="h-10 sm:h-9"
              >
                {(createIssue.isPending || editIssue.isPending) && (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                )}
                {editingIssue ? "Salvar Alterações" : "Cadastrar Pendência"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Resolver */}
      <Dialog open={resolveDialogOpen} onOpenChange={setResolveDialogOpen}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-md">
          <form onSubmit={handleResolveSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Resolver Pendência</DialogTitle>
              <DialogDescription>{selectedIssue?.title}</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">
                Nota de Resolução <span className="text-destructive">*</span>
              </Label>
              <Textarea
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                rows={4}
                placeholder="Descreva o que foi corrigido ou entregue..."
                className="text-base sm:text-sm"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setResolveDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={resolveIssue.isPending}>
                {resolveIssue.isPending && (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                )}
                Confirmar Resolução
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmação de Exclusão */}
      <AlertDialog
        open={Boolean(deletingIssue)}
        onOpenChange={(open) => !open && setDeletingIssue(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir pendência?</AlertDialogTitle>
            <AlertDialogDescription>
              A pendência "{deletingIssue?.title}" será removida permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (!deletingIssue) return;
                await deleteIssue.mutateAsync({
                  id: deletingIssue.id,
                  targetProjectId: deletingIssue.projectId,
                });
                setDeletingIssue(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
