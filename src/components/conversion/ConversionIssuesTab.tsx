import { useState, useMemo } from "react";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import {
  useConversionIssues,
  ISSUE_KIND_LABELS,
  type ConversionIssue,
} from "@/hooks/useConversionIssues";
import { usePermissions } from "@/hooks/usePermissions";
import type { ConversionIssueKind } from "@/types/conversion";
import {
  computeSafeDaysElapsed,
  formatConversionPersonName,
  getConversionInitials,
} from "@/utils/conversion-queue-status";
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
  Search,
  Plus,
  CheckCircle,
  MoreVertical,
  UserCheck,
  ExternalLink,
  Pencil,
  RotateCcw,
  Trash2,
  Loader2,
  ChevronDown,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { ConversionIssueFormDialog } from "./ConversionIssueFormDialog";

/** Filtro de responsável vindo da barra de equipe da página. */
export type ConversionIssuesAssigneeFilter = "all" | "unassigned" | string;

interface ConversionIssuesTabProps {
  currentUserId: string;
  currentUserName: string;
  /** @deprecated Mantido apenas por compatibilidade; o controle real usa RBAC (usePermissions). */
  isConversionTeam?: boolean;
  /**
   * Filtra por `assigned_to`: "all" (padrão), "unassigned" (sem responsável)
   * ou o id do usuário selecionado na barra de equipe.
   */
  assigneeFilter?: ConversionIssuesAssigneeFilter;
}

type StatusFilter = "active" | "resolved" | "all";

const STATUS_FILTER_OPTIONS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: "active", label: "Abertas" },
  { value: "resolved", label: "Resolvidas" },
  { value: "all", label: "Todas" },
];

const PRIORITY_LABELS: Record<ConversionIssue["priority"], string> = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
  critical: "Crítica",
};

/** Prioridade só vira badge no card quando exige atenção (alta/crítica). */
const PRIORITY_BADGE_CLASS: Partial<Record<ConversionIssue["priority"], string>> = {
  high: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300",
  critical:
    "border-red-200 bg-red-50 text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300",
};

/** Uma cor de acento por estado, aplicada na borda esquerda fina do card. */
const STATUS_BORDER_CLASS: Record<ConversionIssue["status"], string> = {
  open: "border-l-amber-500",
  in_progress: "border-l-blue-500",
  resolved: "border-l-emerald-500",
  closed: "border-l-emerald-500",
};

const ISSUE_KINDS: ConversionIssueKind[] = [
  "post_golive",
  "pending_leg",
  "homologation_followup",
];

const DESCRIPTION_CLAMP_THRESHOLD = 160;

interface IssueCardProps {
  issue: ConversionIssue;
  canEdit: boolean;
  canDelete: boolean;
  onResolve: (issue: ConversionIssue) => void;
  onEdit: (issue: ConversionIssue) => void;
  onAssume: (issue: ConversionIssue) => void;
  onReopen: (issue: ConversionIssue) => void;
  onDelete: (issue: ConversionIssue) => void;
}

function IssueCard({
  issue,
  canEdit,
  canDelete,
  onResolve,
  onEdit,
  onAssume,
  onReopen,
  onDelete,
}: IssueCardProps) {
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [resolutionExpanded, setResolutionExpanded] = useState(false);

  const isResolved = issue.status === "resolved" || issue.status === "closed";
  const isClosedProject = issue.projectGlobalStatus === "done";
  const priorityBadgeClass = PRIORITY_BADGE_CLASS[issue.priority];
  const assigneeName = formatConversionPersonName(issue.assignedToName);
  const daysOpen = computeSafeDaysElapsed(issue.createdAt);
  const hasLongDescription =
    issue.description.length > DESCRIPTION_CLAMP_THRESHOLD ||
    issue.description.includes("\n");
  const showActions = canEdit || canDelete;

  return (
    <div
      data-testid="conversion-issue-card"
      className={cn(
        "rounded-xl border border-l-[3px] bg-card p-3",
        STATUS_BORDER_CLASS[issue.status] ?? "border-l-amber-500",
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          {/* Linha 1: título + no máximo 2 badges */}
          <div className="flex flex-wrap items-center gap-1.5">
            <h4 className="min-w-0 break-words text-sm font-semibold text-foreground">
              {issue.title}
            </h4>
            <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-medium">
              {ISSUE_KIND_LABELS[issue.issueKind] || ISSUE_KIND_LABELS.post_golive}
            </Badge>
            {priorityBadgeClass && (
              <Badge
                variant="outline"
                className={cn("px-1.5 py-0 text-[10px] font-medium", priorityBadgeClass)}
              >
                {PRIORITY_LABELS[issue.priority]}
              </Badge>
            )}
          </div>

          {/* Linha 2: Cartório · Nº Chamado · chamado 0800 */}
          <p className="flex flex-wrap items-center gap-x-1 text-[11px] text-muted-foreground">
            <span className="font-medium text-foreground/80">
              {issue.clientName || "Projeto"}
            </span>
            {issue.ticketNumber && <span>· Nº Chamado #{issue.ticketNumber}</span>}
            {issue.ticketNumber0800 && (
              <>
                <span>· Chamado 0800</span>
                <EllevoTicketLink
                  ticketNumber={issue.ticketNumber0800}
                  className="font-mono text-[11px]"
                />
              </>
            )}
          </p>
        </div>

        {showActions && (
          <div className="flex shrink-0 items-center gap-1">
            {canEdit && !isResolved && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 gap-1 px-2 text-xs"
                onClick={() => onResolve(issue)}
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
                  className="h-8 w-8"
                  aria-label="Ações da pendência"
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canEdit && (
                  <DropdownMenuItem onClick={() => onEdit(issue)}>
                    <Pencil className="mr-2 h-3.5 w-3.5" />
                    Editar
                  </DropdownMenuItem>
                )}
                {canEdit && issue.status === "open" && (
                  <DropdownMenuItem onClick={() => onAssume(issue)}>
                    <UserCheck className="mr-2 h-3.5 w-3.5" />
                    Assumir
                  </DropdownMenuItem>
                )}
                {canEdit && isResolved && (
                  <DropdownMenuItem onClick={() => onReopen(issue)}>
                    <RotateCcw className="mr-2 h-3.5 w-3.5" />
                    Reabrir
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={() => onDelete(issue)}
                  >
                    <Trash2 className="mr-2 h-3.5 w-3.5" />
                    Excluir
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {/* Descrição */}
      {issue.description && (
        <div className="mt-1.5">
          <p
            className={cn(
              "whitespace-pre-wrap break-words text-xs text-muted-foreground",
              !descriptionExpanded && "line-clamp-2",
            )}
          >
            {issue.description}
          </p>
          {hasLongDescription && (
            <button
              type="button"
              className="mt-0.5 text-[11px] font-medium text-primary hover:underline"
              onClick={() => setDescriptionExpanded((prev) => !prev)}
            >
              {descriptionExpanded ? "ver menos" : "ver mais"}
            </button>
          )}
        </div>
      )}

      {issue.externalLink && (
        <a
          href={issue.externalLink}
          target="_blank"
          rel="noreferrer"
          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
        >
          <ExternalLink className="h-3 w-3" />
          Link / evidência externa
        </a>
      )}

      {/* Rodapé: responsável, idade e projeto finalizado */}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        {assigneeName ? (
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="flex h-5 w-5 items-center justify-center rounded-full bg-muted text-[9px] font-semibold text-foreground/80"
            >
              {getConversionInitials(assigneeName)}
            </span>
            <span className="font-medium text-foreground/80">{assigneeName}</span>
          </span>
        ) : (
          <span className="italic">Sem responsável</span>
        )}
        <span title={format(issue.createdAt, "dd/MM/yyyy", { locale: ptBR })}>
          {daysOpen === 0 ? "aberta hoje" : `aberta há ${daysOpen}d`}
        </span>
        {isClosedProject && (
          <span className="rounded border px-1.5 py-0 text-[10px] text-muted-foreground">
            Projeto finalizado
          </span>
        )}
      </div>

      {/* Resolução (só quando resolvida, recolhida por padrão) */}
      {isResolved && issue.resolutionNotes && (
        <div className="mt-2 border-t pt-1.5">
          <button
            type="button"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            aria-expanded={resolutionExpanded}
            onClick={() => setResolutionExpanded((prev) => !prev)}
          >
            <ChevronDown
              className={cn("h-3 w-3", resolutionExpanded && "rotate-180")}
            />
            Resolução
            {issue.resolvedByName
              ? ` · ${formatConversionPersonName(issue.resolvedByName)}`
              : ""}
            {issue.resolvedAt
              ? ` · ${format(issue.resolvedAt, "dd/MM/yyyy", { locale: ptBR })}`
              : ""}
          </button>
          {resolutionExpanded && (
            <p className="mt-1 whitespace-pre-wrap break-words text-xs text-muted-foreground">
              {issue.resolutionNotes}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function ConversionIssuesTab({
  currentUserId,
  currentUserName,
  assigneeFilter = "all",
}: ConversionIssuesTabProps) {
  const { hasPermission } = usePermissions();
  const canCreate = hasPermission("conversion_home", "create") || hasPermission("conversion_home", "edit");
  const canEdit = hasPermission("conversion_home", "edit") || hasPermission("conversion_home", "execute");
  const canDelete = hasPermission("conversion_home", "delete");

  const {
    issues,
    isLoading,
    updateIssue,
    resolveIssue,
    reopenIssue,
    deleteIssue,
  } = useConversionIssues();

  // Filtros
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [kindFilter, setKindFilter] = useState<string>("all");

  // Modais
  const [formDialogOpen, setFormDialogOpen] = useState(false);
  const [editingIssue, setEditingIssue] = useState<ConversionIssue | null>(null);
  const [resolveDialogOpen, setResolveDialogOpen] = useState(false);
  const [selectedIssue, setSelectedIssue] = useState<ConversionIssue | null>(null);
  const [deletingIssue, setDeletingIssue] = useState<ConversionIssue | null>(null);

  const [resolutionNotes, setResolutionNotes] = useState("");

  const filteredIssues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return issues.filter((issue) => {
      const isActive = issue.status === "open" || issue.status === "in_progress";
      const matchesStatus =
        statusFilter === "all" ? true : statusFilter === "active" ? isActive : !isActive;
      const matchesKind = kindFilter === "all" || issue.issueKind === kindFilter;
      const matchesAssignee =
        assigneeFilter === "all"
          ? true
          : assigneeFilter === "unassigned"
            ? !issue.assignedTo
            : issue.assignedTo === assigneeFilter;
      const matchesSearch =
        !q ||
        issue.title.toLowerCase().includes(q) ||
        issue.description.toLowerCase().includes(q) ||
        issue.clientName?.toLowerCase().includes(q) ||
        issue.ticketNumber?.toLowerCase().includes(q) ||
        issue.ticketNumber0800?.toLowerCase().includes(q);
      return matchesStatus && matchesKind && matchesAssignee && matchesSearch;
    });
  }, [issues, searchQuery, statusFilter, kindFilter, assigneeFilter]);

  const openCreateDialog = () => {
    if (!canCreate) return;
    setEditingIssue(null);
    setFormDialogOpen(true);
  };

  const openEditDialog = (issue: ConversionIssue) => {
    if (!canEdit) return;
    setEditingIssue(issue);
    setFormDialogOpen(true);
  };

  const openResolveDialog = (issue: ConversionIssue) => {
    if (!canEdit) return;
    setSelectedIssue(issue);
    setResolutionNotes("");
    setResolveDialogOpen(true);
  };

  const handleAssume = (issue: ConversionIssue) => {
    if (!canEdit) return;
    updateIssue.mutate({
      id: issue.id,
      targetProjectId: issue.projectId,
      updates: {
        status: "in_progress",
        assigned_to: currentUserId,
        assigned_to_name: currentUserName,
      },
    });
  };

  const handleReopen = (issue: ConversionIssue) => {
    if (!canEdit) return;
    reopenIssue.mutate({ id: issue.id, targetProjectId: issue.projectId });
  };

  const handleRequestDelete = (issue: ConversionIssue) => {
    if (!canDelete) return;
    setDeletingIssue(issue);
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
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
      {/* Toolbar */}
      <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative min-w-0 flex-1 sm:min-w-[220px]">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por cliente, título ou chamado..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-10 pl-8 text-base sm:h-8 sm:text-xs"
          />
        </div>

        <div
          role="group"
          aria-label="Filtrar por status"
          className="inline-flex h-10 shrink-0 items-center rounded-md border bg-muted/30 p-0.5 sm:h-8"
        >
          {STATUS_FILTER_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={statusFilter === option.value}
              onClick={() => setStatusFilter(option.value)}
              className={cn(
                "h-full flex-1 rounded px-3 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:flex-none",
                statusFilter === option.value &&
                  "bg-background text-foreground shadow-sm",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <Select value={kindFilter} onValueChange={setKindFilter}>
          <SelectTrigger
            aria-label="Filtrar por tipo"
            className="h-10 w-full text-xs sm:h-8 sm:w-[200px]"
          >
            <SelectValue placeholder="Tipo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os tipos</SelectItem>
            {ISSUE_KINDS.map((kind) => (
              <SelectItem key={kind} value={kind}>
                {ISSUE_KIND_LABELS[kind]}
              </SelectItem>
            ))}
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
            Relatar pendência
          </Button>
        )}
      </div>

      <p className="text-[11px] text-muted-foreground">
        Pendências continuam visíveis aqui mesmo com o projeto finalizado.
      </p>

      {/* Lista */}
      {isLoading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : filteredIssues.length === 0 ? (
        <div className="rounded-xl border border-dashed py-8 text-center text-xs text-muted-foreground">
          Nenhuma pendência encontrada com os filtros atuais.
        </div>
      ) : (
        <div className="space-y-2">
          {filteredIssues.map((issue) => (
            <IssueCard
              key={issue.id}
              issue={issue}
              canEdit={canEdit}
              canDelete={canDelete}
              onResolve={openResolveDialog}
              onEdit={openEditDialog}
              onAssume={handleAssume}
              onReopen={handleReopen}
              onDelete={handleRequestDelete}
            />
          ))}
        </div>
      )}

      {/* Modal Criar / Editar Pendência (componente reutilizável) */}
      <ConversionIssueFormDialog
        open={formDialogOpen}
        onOpenChange={setFormDialogOpen}
        projectId=""
        allowProjectSelection
        issue={editingIssue}
        reportedByName={currentUserName}
      />

      {/* Modal Resolver (mesmo padrão de header/footer fixos) */}
      <Dialog open={resolveDialogOpen} onOpenChange={setResolveDialogOpen}>
        <DialogContent className="flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-md flex-col gap-0 overflow-hidden p-0 sm:max-h-[90dvh] sm:p-0">
          <DialogHeader className="shrink-0 border-b px-4 py-3 pr-14 sm:px-6">
            <DialogTitle className="text-base">Resolver pendência</DialogTitle>
            <DialogDescription className="text-xs">{selectedIssue?.title}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResolveSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-4 py-4 sm:px-6">
              <Label className="text-xs font-medium">
                Nota de resolução <span className="text-destructive">*</span>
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
            <div className="flex shrink-0 flex-col-reverse gap-2 border-t bg-muted/20 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6">
              <Button
                type="button"
                variant="outline"
                onClick={() => setResolveDialogOpen(false)}
                className="h-10 text-xs sm:h-8"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={resolveIssue.isPending}
                className="h-10 text-xs sm:h-8"
              >
                {resolveIssue.isPending && (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                )}
                Confirmar resolução
              </Button>
            </div>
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
                if (!deletingIssue || !canDelete) return;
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
