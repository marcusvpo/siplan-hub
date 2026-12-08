import React, { useState } from "react";
import { Check, ChevronDown, ChevronUp, Copy, Eye, EyeOff, MessageSquare, Star } from "lucide-react";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import { getOperationalSystemStyle } from "@/components/Operational/OperationalBadges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DTC_SATISFACTION_LABELS,
  formatDateBr,
  formatPeriodBr,
  getPostSpecialistsBySystem,
  lexicalToSafeHtml,
  openWhatsappDirectChat,
  type DtcSignedAttachment,
  type KnowledgeTransitionDocument,
} from "@/modules/dtc";
import type { ProjectV2 } from "@/types/ProjectV2";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { DtcSignedAttachmentsCard } from "./DtcSignedAttachmentsCard";

interface TransitionDocumentViewerProps {
  doc: KnowledgeTransitionDocument;
  project: ProjectV2;
  signedAttachments: DtcSignedAttachment[];
  postSpecialists?: string[];
  status: "draft" | "completed";
}

function SectionHeading({ number, title }: { number: string; title: string }) {
  return (
    <div className="mb-3 flex items-center gap-2.5 border-b pb-2">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground">
        {number}
      </span>
      <h2 className="text-sm font-bold text-foreground sm:text-base">{title}</h2>
    </div>
  );
}

export function TransitionDocumentViewer({
  doc,
  project,
  signedAttachments,
  postSpecialists,
  status,
}: TransitionDocumentViewerProps) {
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showEmptyTopics, setShowEmptyTopics] = useState(false);

  const systemStyle = getOperationalSystemStyle(project.systemType);
  const serventia = (project.clientName || "Serventia").trim();
  const systemBase = (project.systemType || "Sistema").trim();
  const submodule = (doc.submodule || "").trim();
  const systemFull = submodule ? `${systemBase} — ${submodule}` : systemBase;
  const responsible = (
    project.stages?.implementation?.phase1?.responsible ||
    project.responsibleImplementation ||
    project.projectLeader ||
    "Não definido"
  ).trim();
  const deliveryBr = formatDateBr(doc.deliveryDate) || "Não informada";
  const postPeriod = formatPeriodBr(doc.postStartDate, doc.postEndDate) || "Não definido";
  const movementsPeriod = formatPeriodBr(
    doc.movementsPeriodStart,
    doc.movementsPeriodEnd,
  );
  const keyUserMembers = (doc.localTeam || []).filter(
    (m) => m.isKeyUser && (m.name || "").trim().length > 0,
  );
  const specialists =
    postSpecialists && postSpecialists.length > 0
      ? postSpecialists
      : getPostSpecialistsBySystem(project.systemType);
  const channelText =
    specialists.length > 0
      ? `Help Desk (0800) · Especialistas: ${specialists.join(", ")}`
      : "Help Desk (0800)";

  const handleCopy = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.success("Copiado para a área de transferência.");
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
    } catch {
      toast.error("Não foi possível copiar.");
    }
  };

  const hasOperationalSection =
    (doc.pendingItems || []).length > 0 ||
    (doc.improvementSuggestions || []).length > 0 ||
    (doc.pendingTickets || []).length > 0;
  const finalSectionNum = hasOperationalSection ? "08" : "07";
  const customStartIndex = hasOperationalSection ? 9 : 8;
  const extraSystems = (doc.installedSystems || []).filter(
    (s) => s.name && s.name.toLowerCase() !== systemBase.toLowerCase(),
  );

  const clientScalarCards = [
    { label: "Oficial / Tabelião", value: doc.clientOficial || "Não informado", phone: "" },
    ...(doc.clientResponsible
      ? [
          {
            label: "Contato Principal",
            value: doc.clientResponsiblePhone
              ? `${doc.clientResponsible} · ${doc.clientResponsiblePhone}`
              : doc.clientResponsible,
            phone: doc.clientResponsiblePhone || "",
          },
        ]
      : []),
    { label: "Telefone", value: doc.clientPhone || "Não informado", phone: doc.clientPhone || "" },
    { label: "E-mail", value: doc.clientEmail || "Não informado", phone: "" },
  ];

  const topicsWithHtml = (doc.situationTopics || []).map((topic) => ({
    topic,
    safeHtml: lexicalToSafeHtml(topic.content).trim(),
  }));
  const filledTopics = topicsWithHtml.filter((t) => t.safeHtml.length > 0);
  const emptyTopics = topicsWithHtml.filter((t) => t.safeHtml.length === 0);
  const visibleTopics =
    filledTopics.length === 0 || showEmptyTopics ? topicsWithHtml : filledTopics;

  return (
    <div className="space-y-6">
      {/* Capa Corporativa */}
      <Card className="overflow-hidden border-muted/70 shadow-sm">
        <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-start sm:p-6">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-primary">
                Documento de Transição de Conhecimento
              </span>
              <Badge
                variant="outline"
                className={cn("text-[10px] font-bold", systemStyle.softClass)}
              >
                <span className={cn("mr-1.5 h-1.5 w-1.5 rounded-full", systemStyle.dotClass)} />
                {systemFull}
              </Badge>
              <Badge
                className={cn(
                  "rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                  status === "completed"
                    ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "border-slate-500/20 bg-slate-500/10 text-slate-600 dark:text-slate-300",
                )}
              >
                {status === "completed" ? "Finalizado" : "Rascunho"}
              </Badge>
            </div>
            <h2 className="break-words text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              {serventia}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {project.ticketNumber && (
                <span className="inline-flex items-center gap-1">
                  Chamado:
                  <EllevoTicketLink
                    ticketNumber={project.ticketNumber}
                    className="font-bold text-foreground"
                    showIcon={false}
                  />
                </span>
              )}
              {doc.installedVersion && (
                <>
                  <span>·</span>
                  <span>
                    Versão <strong className="font-mono text-foreground">{doc.installedVersion}</strong>
                  </span>
                </>
              )}
              {doc.conversionSummary && (
                <>
                  <span>·</span>
                  <span>{doc.conversionSummary}</span>
                </>
              )}
              {extraSystems.length > 0 && (
                <>
                  <span>·</span>
                  <span>
                    Módulos adicionais:{" "}
                    <strong className="text-foreground">
                      {extraSystems
                        .map((s) => (s.version ? `${s.name} (${s.version})` : s.name))
                        .join(", ")}
                    </strong>
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="shrink-0 rounded-lg border bg-muted/30 px-4 py-2.5 text-left sm:text-right">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-primary">
              Data de Entrega
            </span>
            <strong className="text-base font-extrabold text-foreground sm:text-lg">
              {deliveryBr}
            </strong>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 bg-primary px-5 py-3.5 text-primary-foreground sm:grid-cols-3 sm:px-6">
          <div>
            <span className="block text-[9px] font-bold uppercase tracking-wider opacity-75">
              Implantador Responsável
            </span>
            <span className="text-xs font-semibold">{responsible}</span>
          </div>
          <div>
            <span className="block text-[9px] font-bold uppercase tracking-wider opacity-75">
              Equipe de Apoio
            </span>
            <span className="text-xs font-semibold">{doc.supportTeam || "—"}</span>
          </div>
          <div>
            <span className="block text-[9px] font-bold uppercase tracking-wider opacity-75">
              Pós-Implantação (10 dias úteis)
            </span>
            <span className="text-xs font-semibold">{postPeriod}</span>
          </div>
        </div>
      </Card>

      {/* Documentos Assinados Anexados */}
      {signedAttachments.length > 0 && (
        <DtcSignedAttachmentsCard
          projectId={project.id}
          attachments={signedAttachments}
          readOnly
        />
      )}

      {/* 01. Dados do Cliente */}
      <section>
        <SectionHeading number="01" title="Dados do Cliente" />
        <div
          className={cn(
            "grid grid-cols-1 gap-2.5 sm:grid-cols-2",
            clientScalarCards.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3",
          )}
        >
          {clientScalarCards.map((item) => (
            <div
              key={item.label}
              className="flex flex-col justify-between rounded-lg border border-l-[3px] border-l-primary bg-card px-3.5 py-2.5 shadow-sm"
            >
              <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {item.label}
              </span>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="min-w-0 break-words text-xs font-semibold text-foreground sm:text-sm">
                  {item.value}
                </span>
                {item.phone && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => openWhatsappDirectChat(item.phone)}
                    className="h-6 w-6 shrink-0 text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700"
                    title="Abrir conversa no WhatsApp"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Key Users em card full-width dedicado (evita esticar os cards acima) */}
        <div className="mt-2.5 rounded-lg border border-l-[3px] border-l-primary bg-card px-3.5 py-3 shadow-sm">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Key Users ({keyUserMembers.length})
            </span>
          </div>
          {keyUserMembers.length === 0 ? (
            <span className="text-xs italic text-muted-foreground">
              Nenhum Key User marcado na Equipe Local.
            </span>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {keyUserMembers.map((member) => (
                <div
                  key={member.id}
                  className="inline-flex items-center gap-1.5 rounded-md border border-primary/20 bg-primary/[0.04] px-2.5 py-1 text-xs font-semibold text-foreground"
                >
                  <Star className="h-3 w-3 shrink-0 fill-primary text-primary" />
                  <span>{member.name}</span>
                  {member.phone && (
                    <button
                      type="button"
                      onClick={() => openWhatsappDirectChat(member.phone)}
                      className="ml-0.5 inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400"
                      title={`WhatsApp: ${member.phone}`}
                    >
                      <MessageSquare className="h-2.5 w-2.5" />
                      <span className="hidden sm:inline">{member.phone}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 02. Acessos & Credenciais */}
      <section>
        <SectionHeading number="02" title="Acessos & Credenciais" />
        {doc.accessCards.length === 0 ? (
          <p className="text-xs italic text-muted-foreground">
            Nenhum acesso cadastrado para este projeto.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {doc.accessCards.map((card) => (
              <Card key={card.id} className="overflow-hidden border-muted/70 shadow-sm">
                <div className="bg-primary px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-primary-foreground">
                  {card.title}
                </div>
                <CardContent className="divide-y p-0">
                  {card.rows.map((row) => {
                    const key = `${card.id}:${row.id}`;
                    const isSecret = Boolean(row.isSecret);
                    const isRevealed = Boolean(revealedSecrets[key]);
                    const isCopied = copiedKey === key;
                    return (
                      <div
                        key={row.id}
                        className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs"
                      >
                        <span className="shrink-0 font-semibold text-muted-foreground">
                          {row.label}
                        </span>
                        <div className="flex min-w-0 items-center gap-1 rounded bg-muted/50 px-2 py-1 font-mono text-[11px] text-foreground">
                          <span className="truncate">
                            {isSecret && !isRevealed ? "••••••••" : row.value || "—"}
                          </span>
                          {isSecret && row.value && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 shrink-0"
                              onClick={() =>
                                setRevealedSecrets((prev) => ({
                                  ...prev,
                                  [key]: !prev[key],
                                }))
                              }
                              aria-label={isRevealed ? "Ocultar senha" : "Mostrar senha"}
                            >
                              {isRevealed ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          )}
                          {row.value && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 shrink-0"
                              onClick={() => void handleCopy(key, row.value)}
                              aria-label="Copiar valor"
                            >
                              {isCopied ? (
                                <Check className="h-3 w-3 text-emerald-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* 03. Situação da Implantação */}
      <section>
        <SectionHeading number="03" title="Situação da Implantação" />
        <div className="space-y-3.5">
          {visibleTopics.map(({ topic, safeHtml }) => (
            <div
              key={topic.id}
              className="overflow-hidden rounded-xl border border-l-4 border-l-primary bg-card shadow-sm"
            >
              <div className="border-b bg-muted/35 px-4 py-2.5">
                <h3 className="text-sm font-bold tracking-tight text-foreground sm:text-[15px]">
                  {topic.title}
                </h3>
              </div>
              <div className="px-4 py-3.5">
                {safeHtml ? (
                  <div
                    className="prose prose-sm max-w-none text-sm leading-7 text-foreground/95 dark:prose-invert [&_li]:my-0.5 [&_ol]:my-2 [&_ol]:ml-5 [&_ol]:list-decimal [&_p:last-child]:mb-0 [&_p]:mb-2.5 [&_strong]:font-bold [&_strong]:text-foreground [&_ul]:my-2 [&_ul]:ml-5 [&_ul]:list-disc"
                    dangerouslySetInnerHTML={{ __html: safeHtml }}
                  />
                ) : (
                  <p className="text-sm italic text-muted-foreground">
                    Sem detalhamento registrado.
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>

        {filledTopics.length > 0 && emptyTopics.length > 0 && (
          <div className="mt-2.5 flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowEmptyTopics((v) => !v)}
              className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              {showEmptyTopics ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  Ocultar {emptyTopics.length} tópico(s) sem detalhamento
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  Mostrar {emptyTopics.length} tópico(s) sem detalhamento
                </>
              )}
            </Button>
          </div>
        )}

        {(doc.dailyLogs || []).length > 0 && (
          <div className="mt-3.5 rounded-xl border bg-muted/20 p-4">
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-foreground">
              Acompanhamento Diário ({doc.dailyLogs.length})
            </h3>
            <div className="space-y-2">
              {doc.dailyLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col gap-1 rounded-lg border bg-card px-3.5 py-2.5 text-sm sm:flex-row sm:items-start sm:gap-3"
                >
                  <span className="shrink-0 font-mono text-xs font-bold text-primary">
                    {log.date ? formatDateBr(log.date) : "Sem data"}
                  </span>
                  <p className="whitespace-pre-line leading-relaxed text-foreground/95">
                    {log.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 04. Movimentações Pós-Virada */}
      <section>
        <SectionHeading number="04" title="Movimentações Pós-Virada" />
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {doc.movementsMetrics.map((metric) => (
            <div
              key={metric.id}
              className={cn(
                "rounded-xl p-4 text-white shadow-sm",
                metric.variant === "dark"
                  ? "bg-slate-800 dark:bg-slate-900"
                  : metric.variant === "muted"
                    ? "bg-slate-600 dark:bg-slate-700"
                    : "bg-primary",
              )}
            >
              <div className="font-mono text-2xl font-extrabold leading-none sm:text-3xl">
                {Number(metric.value) || 0}
              </div>
              <div className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-white/85">
                {metric.label}
              </div>
            </div>
          ))}
        </div>
        {(movementsPeriod || doc.movementsNotes?.trim()) && (
          <div className="mt-3 rounded-lg border border-l-[3px] border-l-primary bg-card px-3.5 py-2.5 text-xs text-muted-foreground">
            {movementsPeriod && (
              <p>
                Período apurado:{" "}
                <strong className="text-foreground">{movementsPeriod}</strong>
              </p>
            )}
            {doc.movementsNotes?.trim() && (
              <p className="mt-1 whitespace-pre-line text-foreground">
                {doc.movementsNotes.trim()}
              </p>
            )}
          </div>
        )}
      </section>

      {/* 05. Equipe Local da Serventia */}
      <section>
        <SectionHeading number="05" title="Equipe Local da Serventia" />
        {doc.localTeam.length === 0 ? (
          <p className="text-xs italic text-muted-foreground">
            Nenhum colaborador local registrado.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {doc.localTeam.map((member) => (
              <div
                key={member.id}
                className={cn(
                  "rounded-lg border bg-card p-3.5 shadow-sm",
                  member.isKeyUser && "border-primary/40 bg-primary/[0.02]",
                )}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <strong className="text-xs font-bold text-foreground sm:text-sm">
                    {member.name || "Colaborador"}
                  </strong>
                  {member.isKeyUser && (
                    <Badge
                      variant="outline"
                      className="gap-1 border-primary/30 bg-primary/10 text-[10px] font-bold text-primary"
                    >
                      <Star className="h-3 w-3 fill-primary" />
                      Key User
                    </Badge>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                    {member.role || "Equipe Local"}
                  </span>
                  {member.department && (
                    <Badge variant="secondary" className="px-1.5 py-0 text-[10px] font-normal">
                      {member.department}
                    </Badge>
                  )}
                  {member.phone && (
                    <button
                      type="button"
                      onClick={() => openWhatsappDirectChat(member.phone)}
                      className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400"
                      title="Abrir no WhatsApp"
                    >
                      <MessageSquare className="h-2.5 w-2.5" />
                      {member.phone}
                    </button>
                  )}
                </div>
                {member.description && (
                  <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                    {member.description}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 06. Pontos Positivos & Ganhos Operacionais */}
      <section className="space-y-4">
        <SectionHeading number="06" title="Pontos Positivos & Ganhos Operacionais" />
        {doc.positivePoints.filter((p) => p.trim()).length === 0 &&
        (doc.operationalGains || []).length === 0 ? (
          <p className="text-xs italic text-muted-foreground">
            Nenhum ponto positivo ou ganho operacional registrado.
          </p>
        ) : (
          <div className="space-y-3">
            {doc.positivePoints
              .filter((p) => p.trim())
              .map((point, idx) => (
                <div
                  key={`pos-${idx}`}
                  className="rounded-lg border border-l-[3px] border-l-primary bg-card px-3.5 py-2.5 text-xs text-foreground shadow-sm"
                >
                  {point.trim()}
                </div>
              ))}
            {(doc.operationalGains || []).map((gain) => {
              const safeHtml = lexicalToSafeHtml(gain.description);
              return (
                <div
                  key={gain.id}
                  className="rounded-lg border border-l-[3px] border-l-emerald-600 bg-card p-3.5 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-foreground sm:text-sm">
                      {gain.title || "Ganho Operacional"}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {gain.product && (
                        <Badge variant="outline" className="text-[10px] font-semibold">
                          {gain.product}
                        </Badge>
                      )}
                      {gain.department && (
                        <Badge variant="secondary" className="text-[10px] font-normal">
                          {gain.department}
                        </Badge>
                      )}
                    </div>
                  </div>
                  {safeHtml && (
                    <div
                      className="prose prose-sm mt-2 max-w-none text-sm leading-relaxed text-foreground/95 dark:prose-invert [&_ol]:ml-5 [&_ol]:list-decimal [&_p:last-child]:mb-0 [&_p]:mb-2 [&_strong]:font-bold [&_strong]:text-foreground [&_ul]:ml-5 [&_ul]:list-disc"
                      dangerouslySetInnerHTML={{ __html: safeHtml }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 07. Pendências, Sugestões & Chamados (0800) */}
      {hasOperationalSection && (
        <section className="space-y-4">
          <SectionHeading number="07" title="Pendências, Sugestões & Chamados (0800)" />

          {(doc.pendingItems || []).length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Pendências da Implantação ({doc.pendingItems.length})
              </h3>
              {doc.pendingItems.map((item) => {
                const safeHtml = lexicalToSafeHtml(item.description);
                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-l-[3px] border-l-amber-500 bg-card p-3.5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <h4 className="text-xs font-bold text-foreground sm:text-sm">
                          {item.title || "Pendência"}
                        </h4>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          {item.product && (
                            <Badge variant="outline" className="text-[10px]">
                              {item.product}
                            </Badge>
                          )}
                          {item.department && (
                            <Badge variant="secondary" className="text-[10px] font-normal">
                              {item.department}
                            </Badge>
                          )}
                          {item.assignedTo && (
                            <span className="text-muted-foreground">
                              Responsável: <strong className="text-foreground">{item.assignedTo}</strong>
                            </span>
                          )}
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          "shrink-0 text-[10px] font-bold uppercase",
                          item.status === "Resolvido"
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                            : item.status === "Em andamento"
                              ? "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400"
                              : item.status === "Cancelado"
                                ? "border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-300"
                                : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
                        )}
                      >
                        {item.status || "Pendente"}
                      </Badge>
                    </div>
                    {safeHtml && (
                      <div
                        className="prose prose-sm mt-2 max-w-none text-sm leading-relaxed text-foreground/95 dark:prose-invert [&_ol]:ml-5 [&_ol]:list-decimal [&_p:last-child]:mb-0 [&_p]:mb-2 [&_strong]:font-bold [&_strong]:text-foreground [&_ul]:ml-5 [&_ul]:list-disc"
                        dangerouslySetInnerHTML={{ __html: safeHtml }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {(doc.improvementSuggestions || []).length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Sugestões de Melhoria ({doc.improvementSuggestions.length})
              </h3>
              {doc.improvementSuggestions.map((sugg) => {
                const safeHtml = lexicalToSafeHtml(sugg.description);
                return (
                  <div
                    key={sugg.id}
                    className="rounded-lg border border-l-[3px] border-l-blue-500 bg-card p-3.5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-foreground sm:text-sm">
                        {sugg.title || "Sugestão de Melhoria"}
                      </h4>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {sugg.product && (
                          <Badge variant="outline" className="text-[10px]">
                            {sugg.product}
                          </Badge>
                        )}
                        {sugg.department && (
                          <Badge variant="secondary" className="text-[10px] font-normal">
                            {sugg.department}
                          </Badge>
                        )}
                      </div>
                    </div>
                    {safeHtml && (
                      <div
                        className="prose prose-sm mt-2 max-w-none text-sm leading-relaxed text-foreground/95 dark:prose-invert [&_ol]:ml-5 [&_ol]:list-decimal [&_p:last-child]:mb-0 [&_p]:mb-2 [&_strong]:font-bold [&_strong]:text-foreground [&_ul]:ml-5 [&_ul]:list-disc"
                        dangerouslySetInnerHTML={{ __html: safeHtml }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {(doc.pendingTickets || []).length > 0 && (
            <div className="space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Chamados Pendentes no 0800 ({doc.pendingTickets.length})
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {doc.pendingTickets.map((ticket) => (
                  <div
                    key={ticket.id}
                    className="flex flex-col justify-between gap-1.5 rounded-lg border bg-card p-3 text-xs shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      {ticket.number ? (
                        <EllevoTicketLink
                          ticketNumber={ticket.number}
                          className="font-mono font-bold text-primary"
                        />
                      ) : (
                        <span className="font-bold text-muted-foreground">Sem nº</span>
                      )}
                      <Badge variant="outline" className="text-[10px] font-semibold">
                        {ticket.status === "closed"
                          ? "Resolvido"
                          : ticket.status === "in_progress"
                            ? "Em Tratativa"
                            : "Aberto"}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">
                      {ticket.description || "Sem descrição."}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 08 (ou 07). Satisfação & Considerações Finais */}
      <section className="space-y-4">
        <SectionHeading number={finalSectionNum} title="Satisfação & Considerações Finais" />

        {typeof doc.clientSatisfactionScore === "number" && doc.clientSatisfactionScore > 0 && (
          <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs">
            <span className="font-bold uppercase tracking-wider text-muted-foreground">
              Satisfação do Cliente:
            </span>
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={cn(
                    "h-4 w-4",
                    star <= (doc.clientSatisfactionScore || 0)
                      ? "fill-amber-400 text-amber-400"
                      : "fill-none text-muted-foreground/30",
                  )}
                />
              ))}
            </div>
            <strong className="text-amber-700 dark:text-amber-300">
              {doc.clientSatisfactionScore}/5 ·{" "}
              {DTC_SATISFACTION_LABELS[doc.clientSatisfactionScore] || ""}
            </strong>
          </div>
        )}

        <div className="rounded-lg border border-l-4 border-l-primary bg-card p-4 shadow-sm">
          {lexicalToSafeHtml(doc.finalConsiderations) ? (
            <div
              className="prose prose-sm max-w-none text-sm leading-7 text-foreground/95 dark:prose-invert [&_ol]:ml-5 [&_ol]:list-decimal [&_p:last-child]:mb-0 [&_p]:mb-2.5 [&_strong]:font-bold [&_strong]:text-foreground [&_ul]:ml-5 [&_ul]:list-disc"
              dangerouslySetInnerHTML={{
                __html: lexicalToSafeHtml(doc.finalConsiderations),
              }}
            />
          ) : (
            <p className="text-xs italic text-muted-foreground">
              Sem considerações finais registradas.
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-lg border border-l-[3px] border-l-primary bg-card px-3.5 py-2.5">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Período Pós-Implantação (10 dias úteis)
            </span>
            <strong className="text-xs text-foreground">{postPeriod}</strong>
          </div>
          <div className="rounded-lg border border-l-[3px] border-l-primary bg-card px-3.5 py-2.5">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Canal Pós-Período
            </span>
            <strong className="text-xs text-foreground">{channelText}</strong>
          </div>
        </div>
      </section>

      {/* Seções Complementares */}
      {doc.customSections.map((sec, idx) => {
        const num = String(customStartIndex + idx).padStart(2, "0");
        const html = lexicalToSafeHtml(sec.content);
        return (
          <section key={sec.id}>
            <SectionHeading number={num} title={sec.title || "Seção Complementar"} />
            <div className="rounded-lg border border-l-[3px] border-l-primary bg-card p-4 shadow-sm">
              {html ? (
                <div
                  className="prose prose-sm max-w-none text-sm leading-7 text-foreground/95 dark:prose-invert [&_ol]:ml-5 [&_ol]:list-decimal [&_p:last-child]:mb-0 [&_p]:mb-2.5 [&_strong]:font-bold [&_strong]:text-foreground [&_ul]:ml-5 [&_ul]:list-disc"
                  dangerouslySetInnerHTML={{ __html: html }}
                />
              ) : (
                <p className="text-xs italic text-muted-foreground">Sem conteúdo.</p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
