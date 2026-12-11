import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CheckCircle2, Loader2, Plus, Trash2 } from "lucide-react";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import { useHomologationRounds } from "@/hooks/useHomologationRounds";
import {
  useCompleteConversion,
  type CompleteConversionIssueInput,
  type CompleteConversionIssuePriority,
} from "@/hooks/useCompleteConversion";
import {
  formatConversionPersonName,
  getConversionQueueStatusMeta,
} from "@/utils/conversion-queue-status";

const PRIORITY_OPTIONS: { value: CompleteConversionIssuePriority; label: string }[] = [
  { value: "low", label: "Baixa" },
  { value: "medium", label: "Média" },
  { value: "high", label: "Alta" },
  { value: "critical", label: "Crítica" },
];

interface DraftIssue {
  key: string;
  title: string;
  description: string;
  priority: CompleteConversionIssuePriority;
  ticket: string;
}

let draftSeq = 0;
const newDraft = (): DraftIssue => ({
  key: `draft-${++draftSeq}`,
  title: "",
  description: "",
  priority: "medium",
  ticket: "",
});

/** Título da pendência gerada a partir de um apontamento de homologação. */
function getRoundItemIssueTitle(item: {
  routine_name: string | null;
  description: string;
}): string {
  const routine = item.routine_name?.trim();
  if (routine) return routine;
  return item.description.trim().slice(0, 80);
}

interface CompleteConversionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: ConversionQueueItem | null;
  onCompleted?: () => void;
}

export function CompleteConversionDialog({
  open,
  onOpenChange,
  item,
  onCompleted,
}: CompleteConversionDialogProps) {
  const completeConversion = useCompleteConversion();
  const { rounds } = useHomologationRounds(
    open ? item?.projectId || null : null,
    open ? item?.id || null : null,
  );

  const [withIssues, setWithIssues] = useState(false);
  const [uncheckedItemIds, setUncheckedItemIds] = useState<Set<string>>(() => new Set());
  const [drafts, setDrafts] = useState<DraftIssue[]>([]);

  const itemId = item?.id ?? null;
  useEffect(() => {
    if (!open) return;
    setWithIssues(false);
    setUncheckedItemIds(new Set());
    setDrafts([]);
  }, [open, itemId]);

  const currentRound = useMemo(() => {
    if (rounds.length === 0) return null;
    if (item?.currentRoundId) {
      const match = rounds.find((r) => r.id === item.currentRoundId);
      if (match) return match;
    }
    return [...rounds].sort((a, b) => b.round_number - a.round_number)[0];
  }, [rounds, item?.currentRoundId]);

  const openRoundItems = useMemo(
    () => (currentRound?.items ?? []).filter((it) => it.status === "pending"),
    [currentRound],
  );

  if (!item) return null;

  const statusMeta = getConversionQueueStatusMeta(item.queueStatus, item.homologationStatus);
  const analystName = formatConversionPersonName(item.assignedToName) || "analista da conversão";
  const roundNumber = currentRound?.round_number ?? item.currentRoundNumber ?? 0;

  const checkedRoundItems = openRoundItems.filter((it) => !uncheckedItemIds.has(it.id));
  const draftsMissingTitle = drafts.some((d) => !d.title.trim());
  const issueCount = checkedRoundItems.length + drafts.length;

  let validationMessage: string | null = null;
  if (withIssues) {
    if (issueCount === 0) {
      validationMessage = "Marque ou adicione ao menos uma pendência.";
    } else if (draftsMissingTitle) {
      validationMessage = "Informe o título de todas as pendências.";
    }
  }

  const isPending = completeConversion.isPending;
  const canSubmit = !isPending && !validationMessage;

  const toggleRoundItem = (id: string, checked: boolean) => {
    setUncheckedItemIds((prev) => {
      const next = new Set(prev);
      if (checked) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const updateDraft = (key: string, patch: Partial<DraftIssue>) => {
    setDrafts((prev) => prev.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  };

  const buildIssues = (): CompleteConversionIssueInput[] => {
    if (!withIssues) return [];
    const fromItems: CompleteConversionIssueInput[] = checkedRoundItems.map((it) => ({
      title: getRoundItemIssueTitle(it),
      description: it.description,
      priority: "medium",
      source_round_item_id: it.id,
    }));
    const fromDrafts: CompleteConversionIssueInput[] = drafts.map((d) => ({
      title: d.title.trim(),
      description: d.description.trim() || null,
      priority: d.priority,
      ticket_number_0800: d.ticket.trim() || null,
    }));
    return [...fromItems, ...fromDrafts];
  };

  const handleSubmit = () => {
    if (!canSubmit) return;
    completeConversion.mutate(
      { p_queue_id: item.id, p_issues: buildIssues(), projectId: item.projectId },
      {
        onSuccess: () => {
          onOpenChange(false);
          onCompleted?.();
        },
      },
    );
  };

  const submitLabel =
    withIssues && issueCount > 0
      ? `Concluir com ${issueCount} pendência${issueCount === 1 ? "" : "s"}`
      : "Concluir conversão";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
    >
      <DialogContent
        data-testid="complete-conversion-dialog"
        className="flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0 sm:max-h-[90dvh] sm:p-0"
      >
        <DialogHeader className="shrink-0 space-y-1.5 border-b p-4 text-left sm:px-6">
          <DialogTitle className="flex items-center gap-2 pr-8 text-base">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            Concluir conversão
          </DialogTitle>
          <DialogDescription className="text-xs">
            Confirme a conclusão e, se ficou algo para depois, registre as pendências.
          </DialogDescription>
        </DialogHeader>

        <div
          data-testid="complete-conversion-body"
          className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:px-6"
        >
          {/* Resumo */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border bg-muted/20 p-3 text-xs sm:grid-cols-3">
            <div className="space-y-0.5">
              <span className="block text-[11px] text-muted-foreground">Cliente</span>
              <p className="break-words font-medium">{item.clientName || "Projeto"}</p>
            </div>
            <div className="space-y-0.5">
              <span className="block text-[11px] text-muted-foreground">Rodada atual</span>
              <p className="font-medium">
                {roundNumber > 0 ? `Rodada #${roundNumber}` : "Nenhuma rodada"}
              </p>
            </div>
            <div className="space-y-0.5">
              <span className="block text-[11px] text-muted-foreground">Status</span>
              <p className="font-medium">{statusMeta.label}</p>
            </div>
          </div>

          {/* Switch */}
          <div className="flex items-start justify-between gap-3 rounded-xl border p-3">
            <div className="space-y-0.5">
              <Label htmlFor="complete-with-issues" className="text-sm font-medium">
                Concluir com pendências
              </Label>
              <p className="text-[11px] text-muted-foreground">
                As pendências ficam na aba Pendências e o card aparece em Finalizadas com a
                etiqueta de pendência.
              </p>
            </div>
            <Switch
              id="complete-with-issues"
              checked={withIssues}
              onCheckedChange={setWithIssues}
              disabled={isPending}
            />
          </div>

          {withIssues && (
            <div className="space-y-3">
              {openRoundItems.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Apontamentos ainda abertos da homologação
                  </p>
                  {openRoundItems.map((it) => {
                    const checked = !uncheckedItemIds.has(it.id);
                    const checkboxId = `round-item-${it.id}`;
                    return (
                      <label
                        key={it.id}
                        htmlFor={checkboxId}
                        className="flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-xs"
                      >
                        <Checkbox
                          id={checkboxId}
                          checked={checked}
                          onCheckedChange={(v) => toggleRoundItem(it.id, v === true)}
                          aria-label={`Incluir pendência: ${getRoundItemIssueTitle(it)}`}
                          className="mt-0.5"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{getRoundItemIssueTitle(it)}</span>
                          <span className="block break-words text-muted-foreground">
                            {it.description}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              {drafts.map((d, index) => (
                <div
                  key={d.key}
                  data-testid="complete-conversion-draft"
                  className="space-y-2 rounded-xl border bg-card p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold">Pendência {index + 1}</p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-muted-foreground"
                      aria-label="Remover pendência"
                      onClick={() => setDrafts((prev) => prev.filter((x) => x.key !== d.key))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`${d.key}-title`} className="text-[11px]">
                      Título *
                    </Label>
                    <Input
                      id={`${d.key}-title`}
                      value={d.title}
                      onChange={(e) => updateDraft(d.key, { title: e.target.value })}
                      placeholder="O que ficou pendente"
                      className="h-10 text-base sm:h-8 sm:text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`${d.key}-description`} className="text-[11px]">
                      Descrição
                    </Label>
                    <Textarea
                      id={`${d.key}-description`}
                      value={d.description}
                      onChange={(e) => updateDraft(d.key, { description: e.target.value })}
                      rows={2}
                      className="text-base sm:text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-[11px]">Prioridade</Label>
                      <Select
                        value={d.priority}
                        onValueChange={(v) =>
                          updateDraft(d.key, { priority: v as CompleteConversionIssuePriority })
                        }
                      >
                        <SelectTrigger className="h-10 text-base sm:h-8 sm:text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PRIORITY_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`${d.key}-ticket`} className="text-[11px]">
                        Nº Chamado 0800 (opcional)
                      </Label>
                      <Input
                        id={`${d.key}-ticket`}
                        value={d.ticket}
                        onChange={(e) => updateDraft(d.key, { ticket: e.target.value })}
                        inputMode="numeric"
                        className="h-10 text-base sm:h-8 sm:text-xs"
                      />
                    </div>
                  </div>
                </div>
              ))}

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 gap-1.5 text-xs sm:h-8"
                onClick={() => setDrafts((prev) => [...prev, newDraft()])}
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar pendência
              </Button>

              <p className="text-[11px] text-muted-foreground">
                Responsável pelas pendências: <strong>{analystName}</strong> (analista da
                conversão).
              </p>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-2 border-t p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-end sm:px-6">
          {validationMessage && (
            <p role="alert" className="text-xs text-destructive sm:mr-auto">
              {validationMessage}
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            className="h-10 text-xs sm:h-9"
            disabled={isPending}
            onClick={() => onOpenChange(false)}
          >
            Voltar
          </Button>
          <Button
            type="button"
            className="h-10 gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700 sm:h-9"
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            {submitLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
