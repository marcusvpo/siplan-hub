import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { formatChamadosProductLabel, type ChamadosCatalog } from "@/lib/chamados-catalog";
import { Chamado0800, useChamadoTramites } from "@/hooks/useChamados0800";
import { Clock3, Loader2, ShieldCheck, User } from "lucide-react";
import { useMemo } from "react";
import { useOperationalCollaborators } from "@/hooks/useOperationalMapping";
import { normalizeOperationalText, normalizeOrionSystemSlug } from "@/utils/operational-stage-helpers";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";

export const fmtDateBr = (iso?: string): string => {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
};

const fmtDateTimeBr = (value?: string): string => {
  if (!value) return "Data não informada";
  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (!match) return value;
  const [, y, m, d, hour, minute, second] = match;
  const time = hour && minute ? ` ${hour}:${minute}${second ? `:${second}` : ""}` : "";
  return `${d}/${m}/${y}${time}`;
};

const formatTicketDuration = (start?: string, end?: string): string => {
  if (!start) return "—";
  const startTime = new Date(start).getTime();
  const endTime = end ? new Date(end).getTime() : Date.now();
  if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) return "—";

  const days = Math.max(0, Math.round((endTime - startTime) / 86_400_000));
  return `${days} ${days === 1 ? "dia" : "dias"}`;
};

export function statusBadgeClass(status?: string): string {
  const s = (status || "").toLowerCase();
  if (s.includes("conclu")) return "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400";
  if (s.includes("não iniciado") || s.includes("nao iniciado"))
    return "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300";
  return "bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400";
}

interface Chamado0800DetailDialogProps {
  chamado: Chamado0800 | null;
  onClose: () => void;
  showTramites?: boolean;
  catalog?: ChamadosCatalog;
}

/** Modal de detalhes de um chamado 0800 (usado na etapa 7 e na Análise Pós). */
export function Chamado0800DetailDialog({
  chamado,
  onClose,
  showTramites = false,
  catalog = "orion",
}: Chamado0800DetailDialogProps) {
  const { tramites, isLoading: tramitesLoading, error: tramitesError } =
    useChamadoTramites(chamado?.numeroChamado, showTramites);
  const { data: collaborators = [] } = useOperationalCollaborators();

  const mappedSpecialists = useMemo(() => {
    if (!chamado) return [];
    const rawProduct = formatChamadosProductLabel(chamado.software || chamado.produto, catalog);
    const targetOrionSlug = normalizeOrionSystemSlug(rawProduct);
    const normProduct = normalizeOperationalText(rawProduct);
    if (!normProduct || normProduct === "—") return [];

    return collaborators
      .filter((c) => {
        if (!c.is_active) return false;
        const matchesSystem = c.operationalSystems.some(
          (s) =>
            (targetOrionSlug && s.slug === targetOrionSlug) ||
            normalizeOperationalText(s.name) === normProduct ||
            normProduct.includes(normalizeOperationalText(s.name))
        );
        if (!matchesSystem) return false;
        return c.operationalRoles.some((r) =>
          ["lider_tecnico", "pos_implantacao", "implantador", "analista_sd"].includes(r.slug)
        );
      })
      .sort((a, b) => {
        const rank = (c: typeof a) => {
          const slugs = c.operationalRoles.map((r) => r.slug);
          if (slugs.includes("lider_tecnico")) return 1;
          if (slugs.includes("pos_implantacao")) return 2;
          if (slugs.includes("implantador")) return 3;
          return 4;
        };
        return rank(a) - rank(b) || a.full_name.localeCompare(b.full_name, "pt-BR");
      })
      .slice(0, 6);
  }, [chamado, catalog, collaborators]);

  const descricao = (
    <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/20 p-3 text-sm whitespace-pre-wrap break-words">
      {chamado?.descricao || "Sem descrição."}
    </div>
  );

  return (
    <Dialog open={!!chamado} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[94vh] w-[calc(100vw-1rem)] max-w-5xl overflow-x-hidden overflow-y-auto p-4 sm:w-[calc(100vw-2rem)] sm:p-6">
        {chamado && (
          <>
            <DialogHeader>
              <DialogTitle className="pr-8 leading-snug">
                <EllevoTicketLink
                  ticketNumber={chamado.numeroChamado}
                  className="mr-2 font-mono text-indigo-600 dark:text-indigo-400"
                />
                <span className="break-words">{chamado.titulo || "(sem título)"}</span>
              </DialogTitle>
              <DialogDescription asChild>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={cn("pointer-events-none", statusBadgeClass(chamado.status))}>
                    {chamado.status || "—"}
                  </Badge>
                  {chamado.natureza && <span>{chamado.natureza}</span>}
                  {chamado.criticidade && <span>· {chamado.criticidade}</span>}
                  {chamado.tema && (
                    <Badge variant="outline" className="pointer-events-none font-normal">
                      tema: {chamado.tema}
                    </Badge>
                  )}
                </div>
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-1 gap-x-4 gap-y-3 text-sm sm:grid-cols-2 sm:gap-y-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Serventia</p>
                <p className="break-words">{chamado.nomeCliente || "—"}</p>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Solicitante</p>
                <p className="flex min-w-0 items-start gap-1">
                  <User className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="break-words">{chamado.solicitante || "—"}</span>
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Abertura</p>
                <p>{fmtDateBr(chamado.dataAbertura)}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Encerramento</p>
                <p>{chamado.dataEncerramento ? fmtDateBr(chamado.dataEncerramento) : "Em aberto"}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  {chamado.dataEncerramento ? "Tempo até o encerramento" : "Tempo em aberto"}
                </p>
                <p className="flex items-center gap-1">
                  <Clock3 className="h-3.5 w-3.5 text-muted-foreground" />
                  {formatTicketDuration(chamado.dataAbertura, chamado.dataEncerramento)}
                </p>
              </div>
              {chamado.produto && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Produto</p>
                  <p>{formatChamadosProductLabel(chamado.produto, catalog)}</p>
                </div>
              )}
              {chamado.software && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Módulo / Software</p>
                  <p>{chamado.software}</p>
                </div>
              )}
              {chamado.equipeResponsavel && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Equipe responsável</p>
                  <p>{chamado.equipeResponsavel}</p>
                </div>
              )}
              {chamado.analistaResponsavel && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Analista responsável</p>
                  <p>{chamado.analistaResponsavel}</p>
                </div>
              )}
            </div>

            {mappedSpecialists.length > 0 && (
              <div className="rounded-lg border border-border/70 bg-muted/30 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  Especialistas Mapeados no HUB para este Produto
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {mappedSpecialists.map((spec) => {
                    const topRole =
                      spec.operationalRoles.find((r) => r.slug === "lider_tecnico")?.name ||
                      spec.operationalRoles.find((r) => r.slug === "pos_implantacao")?.name ||
                      spec.operationalRoles.find((r) => r.slug === "implantador")?.name ||
                      spec.operationalRoles[0]?.name ||
                      "SD";
                    return (
                      <Badge
                        key={spec.id}
                        variant="outline"
                        className="gap-1 bg-background px-2 py-0.5 text-[11px] font-medium"
                      >
                        <span className="font-semibold text-foreground">{spec.full_name}</span>
                        <span className="text-[10px] text-muted-foreground">· {topRole}</span>
                      </Badge>
                    );
                  })}
                </div>
              </div>
            )}

            {showTramites ? (
              <Tabs defaultValue="descricao" className="min-w-0">
                <TabsList className="grid h-9 w-full grid-cols-2 p-0.5 sm:flex sm:w-auto">
                  <TabsTrigger value="descricao" className="h-8 min-w-0 px-2 py-1 text-xs sm:h-7 sm:px-3">
                    Descrição
                  </TabsTrigger>
                  <TabsTrigger value="tramites" className="h-8 min-w-0 px-2 py-1 text-xs sm:h-7 sm:px-3">
                    Trâmites{tramites.length > 0 ? ` (${tramites.length})` : ""}
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="descricao" className="mt-2">
                  {descricao}
                </TabsContent>

                <TabsContent value="tramites" className="mt-2">
                  {tramitesLoading ? (
                    <div className="flex min-h-24 items-center justify-center gap-2 rounded-lg border text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Carregando trâmites...
                    </div>
                  ) : tramitesError ? (
                    <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                      Não foi possível carregar os trâmites deste chamado.
                    </div>
                  ) : tramites.length === 0 ? (
                    <div className="rounded-lg border p-4 text-center text-sm text-muted-foreground">
                      Nenhum trâmite sincronizado para este chamado.
                    </div>
                  ) : (
                    <div className="max-h-[38vh] space-y-2 overflow-y-auto pr-1">
                      {tramites.map((tramite, index) => (
                        <article
                          key={tramite.sequenciaTramite}
                          className="rounded-lg border border-neutral-200 dark:border-neutral-800"
                        >
                          <header className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-3 py-2">
                            <div className="flex items-center gap-2 text-xs font-semibold">
                              <span>Trâmite {tramite.numeroTramite ?? tramites.length - index}</span>
                              {tramite.atividade && (
                                <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-normal">
                                  {tramite.atividade}
                                </Badge>
                              )}
                            </div>
                            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                              <Clock3 className="h-3 w-3" />
                              {fmtDateTimeBr(tramite.dataTramite)}
                            </span>
                          </header>

                          {(tramite.responsavel || tramite.equipeResponsavel) && (
                            <div className="flex flex-wrap gap-x-3 gap-y-1 px-3 pt-2 text-[11px] text-muted-foreground">
                              {tramite.responsavel && <span>Responsável: {tramite.responsavel}</span>}
                              {tramite.equipeResponsavel && <span>Equipe: {tramite.equipeResponsavel}</span>}
                            </div>
                          )}

                          <div className="whitespace-pre-wrap break-words px-3 py-2.5 text-sm">
                            {tramite.descricao || "Trâmite sem descrição."}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            ) : (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">
                  Descrição
                </p>
                {descricao}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
