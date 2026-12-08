import React from "react";
import {
  ArrowDown,
  ArrowUp,
  Lightbulb,
  ListChecks,
  Plus,
  Ticket,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useTeamMembers } from "@/hooks/useTeamMembers";
import {
  DTC_DEPARTMENT_OPTIONS,
  DTC_PENDING_STATUS_OPTIONS,
  DTC_PRODUCT_OPTIONS,
  type DtcImprovementSuggestion,
  type DtcOperationalGain,
  type DtcPendingItem,
  type DtcSupportTicket,
} from "@/modules/dtc";
import { cn } from "@/lib/utils";

interface OperationalGainsEditorProps {
  gains: DtcOperationalGain[];
  onChange: (next: DtcOperationalGain[]) => void;
  disabled?: boolean;
  projectId: string;
  requestedBy?: string;
  syncEpoch: number;
}

export function DtcOperationalGainsEditor({
  gains,
  onChange,
  disabled,
  projectId,
  requestedBy,
  syncEpoch,
}: OperationalGainsEditorProps) {
  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= gains.length) return;
    const copy = [...gains];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onChange(copy);
  };

  return (
    <div className="space-y-3 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <Label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
            Ganhos Operacionais Estruturados ({gains.length})
          </Label>
          <p className="text-[11px] text-muted-foreground">
            Detalhe ganhos por produto e setor com contexto completo da melhoria entregue.
          </p>
        </div>
        {!disabled && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              onChange([
                ...gains,
                {
                  id: `gain-${crypto.randomUUID()}`,
                  title: "",
                  product: "",
                  department: "",
                  description: "",
                },
              ])
            }
            className="h-8 gap-1.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar Ganho
          </Button>
        )}
      </div>

      {gains.length === 0 ? (
        <p className="rounded-lg border border-dashed bg-muted/10 py-3 text-center text-xs text-muted-foreground">
          Nenhum ganho operacional detalhado cadastrado.
        </p>
      ) : (
        <div className="space-y-3">
          {gains.map((gain, idx) => (
            <div key={gain.id} className="space-y-2.5 rounded-lg border bg-card p-3">
              <div className="flex items-center gap-2">
                <Input
                  value={gain.title}
                  onChange={(e) =>
                    onChange(
                      gains.map((g) =>
                        g.id === gain.id ? { ...g, title: e.target.value } : g,
                      ),
                    )
                  }
                  disabled={disabled}
                  placeholder="Título do ganho (ex.: Preenchimento de DUT pela IA)"
                  className="h-8 flex-1 text-xs font-semibold"
                />
                {!disabled && (
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      disabled={idx === 0}
                      onClick={() => moveItem(idx, -1)}
                      title="Mover para cima"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      disabled={idx === gains.length - 1}
                      onClick={() => moveItem(idx, 1)}
                      title="Mover para baixo"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => onChange(gains.filter((g) => g.id !== gain.id))}
                      title="Remover ganho"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Select
                  value={gain.product || "none"}
                  onValueChange={(val) =>
                    onChange(
                      gains.map((g) =>
                        g.id === gain.id
                          ? { ...g, product: val === "none" ? "" : val }
                          : g,
                      ),
                    )
                  }
                  disabled={disabled}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Produto" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" className="text-xs">
                      Produto não especificado
                    </SelectItem>
                    {DTC_PRODUCT_OPTIONS.map((prod) => (
                      <SelectItem key={prod} value={prod} className="text-xs">
                        {prod}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={gain.department || "none"}
                  onValueChange={(val) =>
                    onChange(
                      gains.map((g) =>
                        g.id === gain.id
                          ? { ...g, department: val === "none" ? "" : val }
                          : g,
                      ),
                    )
                  }
                  disabled={disabled}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Setor" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" className="text-xs">
                      Setor não especificado
                    </SelectItem>
                    {DTC_DEPARTMENT_OPTIONS.map((dep) => (
                      <SelectItem key={dep} value={dep} className="text-xs">
                        {dep}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <RichTextEditor
                key={`${gain.id}-${syncEpoch}`}
                content={gain.description}
                onChange={(description) =>
                  onChange(
                    gains.map((g) => (g.id === gain.id ? { ...g, description } : g)),
                  )
                }
                editable={!disabled}
                enableVoice={!disabled}
                projectId={projectId}
                requestedBy={requestedBy}
                placeholder="Descreva o ganho operacional obtido pelo cartório..."
                compact
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface PendingSuggestionsTicketsEditorProps {
  pendingItems: DtcPendingItem[];
  suggestions: DtcImprovementSuggestion[];
  tickets: DtcSupportTicket[];
  onChangePending: (next: DtcPendingItem[]) => void;
  onChangeSuggestions: (next: DtcImprovementSuggestion[]) => void;
  onChangeTickets: (next: DtcSupportTicket[]) => void;
  disabled?: boolean;
  projectId: string;
  requestedBy?: string;
  syncEpoch: number;
}

export function DtcPendingSuggestionsTicketsEditor({
  pendingItems,
  suggestions,
  tickets,
  onChangePending,
  onChangeSuggestions,
  onChangeTickets,
  disabled,
  projectId,
  requestedBy,
  syncEpoch,
}: PendingSuggestionsTicketsEditorProps) {
  const { members = [] } = useTeamMembers();

  const movePending = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pendingItems.length) return;
    const copy = [...pendingItems];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onChangePending(copy);
  };

  const moveSuggestion = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= suggestions.length) return;
    const copy = [...suggestions];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onChangeSuggestions(copy);
  };

  return (
    <Card className="border-muted/60 shadow-sm">
      <CardHeader className="border-b bg-muted/20 px-4 py-3">
        <CardTitle className="text-sm font-bold text-foreground">
          07. Pendências, Sugestões de Melhoria &amp; Chamados (0800)
        </CardTitle>
        <CardDescription className="text-xs">
          Registre pendências abertas da implantação, sugestões de produto e chamados em
          tratativa no 0800 para passagem ao Pós-Implantação e Service Desk.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 p-4">
        {/* 7.1 Pendências da Implantação */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <ListChecks className="h-3.5 w-3.5 text-amber-600" />
              Pendências da Implantação ({pendingItems.length})
            </Label>
            {!disabled && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  onChangePending([
                    ...pendingItems,
                    {
                      id: `pend-${crypto.randomUUID()}`,
                      title: "",
                      status: "Pendente",
                      product: "",
                      department: "",
                      assignedTo: "",
                      description: "",
                    },
                  ])
                }
                className="h-8 gap-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar Pendência
              </Button>
            )}
          </div>

          {pendingItems.length === 0 ? (
            <p className="rounded-lg border border-dashed bg-muted/10 py-3 text-center text-xs text-muted-foreground">
              Nenhuma pendência da implantação registrada.
            </p>
          ) : (
            <div className="space-y-3">
              {pendingItems.map((item, idx) => (
                <div
                  key={item.id}
                  className="space-y-2.5 rounded-lg border border-l-[3px] border-l-amber-500 bg-card p-3"
                >
                  <div className="flex items-center gap-2">
                    <Input
                      value={item.title}
                      onChange={(e) =>
                        onChangePending(
                          pendingItems.map((p) =>
                            p.id === item.id ? { ...p, title: e.target.value } : p,
                          ),
                        )
                      }
                      disabled={disabled}
                      placeholder="Título da pendência (ex.: Conversão de imagens pendentes)"
                      className="h-8 flex-1 text-xs font-semibold"
                    />
                    {!disabled && (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={idx === 0}
                          onClick={() => movePending(idx, -1)}
                          title="Mover para cima"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={idx === pendingItems.length - 1}
                          onClick={() => movePending(idx, 1)}
                          title="Mover para baixo"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={() =>
                            onChangePending(pendingItems.filter((p) => p.id !== item.id))
                          }
                          title="Remover pendência"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <Select
                      value={item.status || "Pendente"}
                      onValueChange={(status) =>
                        onChangePending(
                          pendingItems.map((p) =>
                            p.id === item.id ? { ...p, status } : p,
                          ),
                        )
                      }
                      disabled={disabled}
                    >
                      <SelectTrigger
                        className={cn(
                          "h-8 text-xs font-semibold",
                          item.status === "Resolvido" &&
                            "border-emerald-500/40 text-emerald-700 dark:text-emerald-400",
                          item.status === "Em andamento" &&
                            "border-blue-500/40 text-blue-700 dark:text-blue-400",
                          item.status === "Pendente" &&
                            "border-amber-500/40 text-amber-700 dark:text-amber-400",
                        )}
                      >
                        <SelectValue placeholder="Status" />
                      </SelectTrigger>
                      <SelectContent>
                        {DTC_PENDING_STATUS_OPTIONS.map((st) => (
                          <SelectItem key={st} value={st} className="text-xs">
                            {st}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select
                      value={item.product || "none"}
                      onValueChange={(val) =>
                        onChangePending(
                          pendingItems.map((p) =>
                            p.id === item.id
                              ? { ...p, product: val === "none" ? "" : val }
                              : p,
                          ),
                        )
                      }
                      disabled={disabled}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Produto" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none" className="text-xs">
                          Produto
                        </SelectItem>
                        {DTC_PRODUCT_OPTIONS.map((prod) => (
                          <SelectItem key={prod} value={prod} className="text-xs">
                            {prod}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select
                      value={item.department || "none"}
                      onValueChange={(val) =>
                        onChangePending(
                          pendingItems.map((p) =>
                            p.id === item.id
                              ? { ...p, department: val === "none" ? "" : val }
                              : p,
                          ),
                        )
                      }
                      disabled={disabled}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Setor" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none" className="text-xs">
                          Setor
                        </SelectItem>
                        {DTC_DEPARTMENT_OPTIONS.map((dep) => (
                          <SelectItem key={dep} value={dep} className="text-xs">
                            {dep}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select
                      value={item.assignedTo || "none"}
                      onValueChange={(val) =>
                        onChangePending(
                          pendingItems.map((p) =>
                            p.id === item.id
                              ? { ...p, assignedTo: val === "none" ? "" : val }
                              : p,
                          ),
                        )
                      }
                      disabled={disabled}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Responsável" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none" className="text-xs">
                          Não atribuído
                        </SelectItem>
                        {item.assignedTo &&
                          !members.some((m) => m.name === item.assignedTo) && (
                            <SelectItem value={item.assignedTo} className="text-xs">
                              {item.assignedTo}
                            </SelectItem>
                          )}
                        {members.map((m) => (
                          <SelectItem key={m.id} value={m.name} className="text-xs">
                            {m.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <RichTextEditor
                    key={`${item.id}-${syncEpoch}`}
                    content={item.description}
                    onChange={(description) =>
                      onChangePending(
                        pendingItems.map((p) =>
                          p.id === item.id ? { ...p, description } : p,
                        ),
                      )
                    }
                    editable={!disabled}
                    enableVoice={!disabled}
                    projectId={projectId}
                    requestedBy={requestedBy}
                    placeholder="Detalhe a pendência, o contexto e o próximo passo esperado..."
                    compact
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 7.2 Sugestões de Melhoria */}
        <div className="space-y-3 border-t pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <Lightbulb className="h-3.5 w-3.5 text-blue-600" />
              Sugestões de Melhoria ({suggestions.length})
            </Label>
            {!disabled && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  onChangeSuggestions([
                    ...suggestions,
                    {
                      id: `sugg-${crypto.randomUUID()}`,
                      title: "",
                      status: "Pendente",
                      product: "",
                      department: "",
                      description: "",
                    },
                  ])
                }
                className="h-8 gap-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar Sugestão
              </Button>
            )}
          </div>

          {suggestions.length === 0 ? (
            <p className="rounded-lg border border-dashed bg-muted/10 py-3 text-center text-xs text-muted-foreground">
              Nenhuma sugestão de melhoria registrada.
            </p>
          ) : (
            <div className="space-y-3">
              {suggestions.map((sugg, idx) => (
                <div
                  key={sugg.id}
                  className="space-y-2.5 rounded-lg border border-l-[3px] border-l-blue-500 bg-card p-3"
                >
                  <div className="flex items-center gap-2">
                    <Input
                      value={sugg.title}
                      onChange={(e) =>
                        onChangeSuggestions(
                          suggestions.map((s) =>
                            s.id === sugg.id ? { ...s, title: e.target.value } : s,
                          ),
                        )
                      }
                      disabled={disabled}
                      placeholder="Título da sugestão de melhoria"
                      className="h-8 flex-1 text-xs font-semibold"
                    />
                    {!disabled && (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={idx === 0}
                          onClick={() => moveSuggestion(idx, -1)}
                          title="Mover para cima"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={idx === suggestions.length - 1}
                          onClick={() => moveSuggestion(idx, 1)}
                          title="Mover para baixo"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={() =>
                            onChangeSuggestions(
                              suggestions.filter((s) => s.id !== sugg.id),
                            )
                          }
                          title="Remover sugestão"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Select
                      value={sugg.product || "none"}
                      onValueChange={(val) =>
                        onChangeSuggestions(
                          suggestions.map((s) =>
                            s.id === sugg.id
                              ? { ...s, product: val === "none" ? "" : val }
                              : s,
                          ),
                        )
                      }
                      disabled={disabled}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Produto" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none" className="text-xs">
                          Produto
                        </SelectItem>
                        {DTC_PRODUCT_OPTIONS.map((prod) => (
                          <SelectItem key={prod} value={prod} className="text-xs">
                            {prod}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select
                      value={sugg.department || "none"}
                      onValueChange={(val) =>
                        onChangeSuggestions(
                          suggestions.map((s) =>
                            s.id === sugg.id
                              ? { ...s, department: val === "none" ? "" : val }
                              : s,
                          ),
                        )
                      }
                      disabled={disabled}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Setor" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none" className="text-xs">
                          Setor
                        </SelectItem>
                        {DTC_DEPARTMENT_OPTIONS.map((dep) => (
                          <SelectItem key={dep} value={dep} className="text-xs">
                            {dep}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <RichTextEditor
                    key={`${sugg.id}-${syncEpoch}`}
                    content={sugg.description}
                    onChange={(description) =>
                      onChangeSuggestions(
                        suggestions.map((s) =>
                          s.id === sugg.id ? { ...s, description } : s,
                        ),
                      )
                    }
                    editable={!disabled}
                    enableVoice={!disabled}
                    projectId={projectId}
                    requestedBy={requestedBy}
                    placeholder="Descreva a sugestão de melhoria para produto ou processo..."
                    compact
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 7.3 Chamados Pendentes no 0800 */}
        <div className="space-y-3 border-t pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <Ticket className="h-3.5 w-3.5 text-primary" />
              Chamados Pendentes no 0800 ({tickets.length})
            </Label>
            {!disabled && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  onChangeTickets([
                    ...tickets,
                    {
                      id: `ticket-${crypto.randomUUID()}`,
                      number: "",
                      description: "",
                      status: "open",
                    },
                  ])
                }
                className="h-8 gap-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar Chamado
              </Button>
            )}
          </div>

          {tickets.length === 0 ? (
            <p className="rounded-lg border border-dashed bg-muted/10 py-3 text-center text-xs text-muted-foreground">
              Nenhum chamado pendente no 0800 vinculado.
            </p>
          ) : (
            <>
              {/* Mobile cards */}
              <div className="space-y-2.5 md:hidden">
                {tickets.map((ticket) => (
                  <div
                    key={ticket.id}
                    className="space-y-2.5 rounded-lg border bg-card p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Input
                        value={ticket.number}
                        onChange={(e) =>
                          onChangeTickets(
                            tickets.map((t) =>
                              t.id === ticket.id ? { ...t, number: e.target.value } : t,
                            ),
                          )
                        }
                        disabled={disabled}
                        placeholder="Nº do Chamado (ex.: 765432)"
                        className="h-9 flex-1 font-mono text-xs font-bold"
                      />
                      {ticket.number && (
                        <EllevoTicketLink
                          ticketNumber={ticket.number}
                          className="shrink-0 text-xs font-bold text-primary"
                        />
                      )}
                    </div>
                    <Textarea
                      value={ticket.description}
                      onChange={(e) =>
                        onChangeTickets(
                          tickets.map((t) =>
                            t.id === ticket.id
                              ? { ...t, description: e.target.value }
                              : t,
                          ),
                        )
                      }
                      disabled={disabled}
                      rows={2}
                      placeholder="Descrição do chamado ou tratativa pendente..."
                      className="text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <Select
                        value={ticket.status}
                        onValueChange={(status: DtcSupportTicket["status"]) =>
                          onChangeTickets(
                            tickets.map((t) =>
                              t.id === ticket.id ? { ...t, status } : t,
                            ),
                          )
                        }
                        disabled={disabled}
                      >
                        <SelectTrigger className="h-9 flex-1 text-xs font-semibold">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="open" className="text-xs">
                            Aberto
                          </SelectItem>
                          <SelectItem value="in_progress" className="text-xs">
                            Em Tratativa
                          </SelectItem>
                          <SelectItem value="closed" className="text-xs">
                            Resolvido
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      {!disabled && (
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-9 w-9 shrink-0 text-destructive"
                          onClick={() =>
                            onChangeTickets(tickets.filter((t) => t.id !== ticket.id))
                          }
                          title="Remover chamado"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden overflow-hidden rounded-lg border md:block">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b bg-muted/40">
                      <th className="w-44 p-2.5 font-bold text-muted-foreground">
                        Chamado / Nº
                      </th>
                      <th className="p-2.5 font-bold text-muted-foreground">
                        Descrição da Pendência
                      </th>
                      <th className="w-40 p-2.5 font-bold text-muted-foreground">
                        Status
                      </th>
                      {!disabled && <th className="w-10 p-2.5" />}
                    </tr>
                  </thead>
                  <tbody>
                    {tickets.map((ticket) => (
                      <tr key={ticket.id} className="border-b last:border-0">
                        <td className="p-2">
                          <div className="flex items-center gap-1.5">
                            <Input
                              value={ticket.number}
                              onChange={(e) =>
                                onChangeTickets(
                                  tickets.map((t) =>
                                    t.id === ticket.id
                                      ? { ...t, number: e.target.value }
                                      : t,
                                  ),
                                )
                              }
                              disabled={disabled}
                              placeholder="Ex.: 765432"
                              className="h-8 font-mono text-xs font-bold"
                            />
                            {ticket.number && (
                              <EllevoTicketLink
                                ticketNumber={ticket.number}
                                showIcon
                                className="shrink-0 text-primary"
                              >
                                <span className="sr-only">Abrir no Ellevo</span>
                              </EllevoTicketLink>
                            )}
                          </div>
                        </td>
                        <td className="p-2">
                          <Input
                            value={ticket.description}
                            onChange={(e) =>
                              onChangeTickets(
                                tickets.map((t) =>
                                  t.id === ticket.id
                                    ? { ...t, description: e.target.value }
                                    : t,
                                ),
                              )
                            }
                            disabled={disabled}
                            placeholder="Descrição da pendência / tratativa no 0800"
                            className="h-8 text-xs"
                          />
                        </td>
                        <td className="p-2">
                          <Select
                            value={ticket.status}
                            onValueChange={(status: DtcSupportTicket["status"]) =>
                              onChangeTickets(
                                tickets.map((t) =>
                                  t.id === ticket.id ? { ...t, status } : t,
                                ),
                              )
                            }
                            disabled={disabled}
                          >
                            <SelectTrigger className="h-8 text-xs font-semibold">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="open" className="text-xs">
                                Aberto
                              </SelectItem>
                              <SelectItem value="in_progress" className="text-xs">
                                Em Tratativa
                              </SelectItem>
                              <SelectItem value="closed" className="text-xs">
                                Resolvido
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </td>
                        {!disabled && (
                          <td className="p-2 text-center">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              onClick={() =>
                                onChangeTickets(
                                  tickets.filter((t) => t.id !== ticket.id),
                                )
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
