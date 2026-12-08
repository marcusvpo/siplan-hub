import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  FilterX,
  Lightbulb,
  ListChecks,
  Loader2,
  Mail,
  MailCheck,
  MailX,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Star,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import { DtcLibraryDetailModal } from "@/components/Dtc/DtcLibraryDetailModal";
import { getOperationalSystemStyle } from "@/components/Operational/OperationalBadges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePermissions } from "@/hooks/usePermissions";
import {
  useKnowledgeTransitionsLibrary,
  useProjectsAvailableForDtc,
  type DtcLibraryItem,
} from "@/hooks/useProjectKnowledgeTransition";
import { formatPeriodBr } from "@/modules/dtc";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | "completed" | "draft";

function CardDispatchFooterStatus({ item }: { item: DtcLibraryItem }) {
  if (item.emailDispatchDone) {
    const count = item.dispatchAllRecipients.length;
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
        <MailCheck className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">
          {count > 0 ? `Disparado para ${count}` : "E-mail disparado"}
        </span>
      </span>
    );
  }

  if (item.emailDispatchSkipped) {
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <MailX className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">Sem envio (Legado)</span>
      </span>
    );
  }

  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
      <Mail className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">
        {item.status === "draft" ? "Aguardando envio" : "Pendente de envio"}
      </span>
    </span>
  );
}

export default function TransicaoPlaceholder() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isMobile = useIsMobile();
  const { hasPermission } = usePermissions();
  const canEdit = hasPermission("implantadores_transicao", "edit");

  // Preserva deep-links (?project=<id>) redirecionando para a tela dedicada do DTC
  useEffect(() => {
    const pid = searchParams.get("project");
    if (pid) {
      navigate(`/projects/${pid}/transition`, { replace: true });
    }
  }, [searchParams, navigate]);

  const {
    data: libraryItems = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useKnowledgeTransitionsLibrary();

  const existingProjectIds = useMemo(
    () => libraryItems.map((i) => i.projectId),
    [libraryItems],
  );
  const { data: availableProjects = [], isLoading: isLoadingAvailable } =
    useProjectsAvailableForDtc(existingProjectIds);

  const [newDtcOpen, setNewDtcOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [systemFilter, setSystemFilter] = useState<string>("all");
  const [selectedItem, setSelectedItem] = useState<DtcLibraryItem | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  const availableSystems = useMemo(() => {
    const set = new Set<string>();
    for (const item of libraryItems) {
      if (item.systemType) set.add(item.systemType);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [libraryItems]);

  const kpis = useMemo(() => {
    const total = libraryItems.length;
    const completed = libraryItems.filter((i) => i.status === "completed").length;
    const drafts = total - completed;
    const openPendings = libraryItems.reduce(
      (acc, i) => acc + i.openPendingCount,
      0,
    );
    const dispatched = libraryItems.filter((i) => i.emailDispatchDone).length;
    const skipped = libraryItems.filter(
      (i) => !i.emailDispatchDone && i.emailDispatchSkipped,
    ).length;
    return { total, completed, drafts, openPendings, dispatched, skipped };
  }, [libraryItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return libraryItems.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (systemFilter !== "all" && item.systemType !== systemFilter) return false;
      if (!q) return true;
      return (
        item.clientName.toLowerCase().includes(q) ||
        item.ticketNumber.toLowerCase().includes(q) ||
        item.implementerName.toLowerCase().includes(q) ||
        item.officialName.toLowerCase().includes(q) ||
        item.systemType.toLowerCase().includes(q)
      );
    });
  }, [libraryItems, searchQuery, statusFilter, systemFilter]);

  const pageSize = isMobile ? 6 : 12;
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const paginatedItems = useMemo(
    () =>
      filteredItems.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredItems, currentPage, pageSize],
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, systemFilter, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    statusFilter !== "all" ||
    systemFilter !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setSystemFilter("all");
  };

  const completedSubnote = useMemo(() => {
    if (kpis.completed === 0) return "Nenhum concluído";
    const parts: string[] = [];
    if (kpis.dispatched > 0) parts.push(`${kpis.dispatched} enviado(s)`);
    if (kpis.skipped > 0) parts.push(`${kpis.skipped} legado`);
    return parts.length > 0 ? parts.join(" · ") : "Prontos para consulta";
  }, [kpis.completed, kpis.dispatched, kpis.skipped]);

  const toggleStatusFilter = (target: StatusFilter) => {
    setStatusFilter((prev) => (prev === target ? "all" : target));
  };

  return (
    <div className="container mx-auto max-w-6xl space-y-6 px-3 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-5 md:py-6">
      {/* Cabeçalho Executivo */}
      <header className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => navigate("/implantadores")}
            className="mt-0.5 h-9 w-9 shrink-0 rounded-full"
            aria-label="Voltar para Implantadores"
            title="Voltar para Implantadores"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0 space-y-0.5">
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Biblioteca de Transições (DTC)
            </h1>
            <p className="text-xs text-muted-foreground sm:text-sm">
              Acervo central de passagem de bastão para Pós-Implantação e Help
              Desk (0800).
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="h-9 gap-1.5 px-3 text-xs font-medium"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", isFetching && "animate-spin")}
            />
            Atualizar
          </Button>

          {canEdit && (
            <Popover open={newDtcOpen} onOpenChange={setNewDtcOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  size="sm"
                  className="h-9 gap-1.5 px-3.5 text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Novo DTC
                </Button>
              </PopoverTrigger>
              <PopoverContent
                className="w-[min(24rem,calc(100vw-1.5rem))] p-0"
                align="end"
              >
                <Command
                  filter={(value, search) =>
                    value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0
                  }
                >
                  <CommandInput
                    placeholder="Buscar cartório ou nº do chamado..."
                    className="h-9 text-xs"
                  />
                  <CommandList className="max-h-72">
                    {isLoadingAvailable ? (
                      <div className="flex items-center justify-center gap-2 p-4 text-xs text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                        Carregando projetos...
                      </div>
                    ) : (
                      <>
                        <CommandEmpty className="py-4 text-center text-xs text-muted-foreground">
                          Nenhum projeto disponível encontrado.
                        </CommandEmpty>
                        <CommandGroup heading="Iniciar DTC para um projeto">
                          {availableProjects.map((proj) => (
                            <CommandItem
                              key={proj.id}
                              value={`${proj.client_name} ${proj.ticket_number || ""} ${proj.system_type}`}
                              onSelect={() => {
                                setNewDtcOpen(false);
                                navigate(`/projects/${proj.id}/transition`);
                              }}
                              className="flex cursor-pointer items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-medium">
                                  {proj.client_name}
                                </p>
                                <p className="truncate text-[10px] text-muted-foreground">
                                  {proj.system_type}
                                  {proj.implementation_responsible
                                    ? ` · ${proj.implementation_responsible}`
                                    : ""}
                                </p>
                              </div>
                              {proj.ticket_number && (
                                <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                                  #{proj.ticket_number}
                                </span>
                              )}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </>
                    )}
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          )}
        </div>
      </header>

      {/* Faixa de KPIs Clicáveis */}
      <section
        aria-label="Indicadores da biblioteca"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={cn(
            "flex items-center gap-3 rounded-xl border bg-card p-3.5 text-left transition-all hover:border-primary/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
            statusFilter === "all" && "border-primary/40 ring-1 ring-primary/20",
          )}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Total de DTCs
            </p>
            <p className="text-2xl font-extrabold leading-tight text-foreground">
              {kpis.total}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              Todos os documentos
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusFilter("completed")}
          className={cn(
            "flex items-center gap-3 rounded-xl border bg-card p-3.5 text-left transition-all hover:border-emerald-500/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40",
            statusFilter === "completed" &&
              "border-emerald-500/50 ring-1 ring-emerald-500/25",
          )}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Finalizados
            </p>
            <p className="text-2xl font-extrabold leading-tight text-emerald-600 dark:text-emerald-400">
              {kpis.completed}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {completedSubnote}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleStatusFilter("draft")}
          className={cn(
            "flex items-center gap-3 rounded-xl border bg-card p-3.5 text-left transition-all hover:border-slate-400/50 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/40",
            statusFilter === "draft" &&
              "border-slate-500/50 ring-1 ring-slate-500/25",
          )}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-500/10 text-slate-600 dark:text-slate-300">
            <Clock className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Em Rascunho
            </p>
            <p className="text-2xl font-extrabold leading-tight text-foreground">
              {kpis.drafts}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              Aguardando conclusão
            </p>
          </div>
        </button>

        <div className="flex items-center gap-3 rounded-xl border bg-card p-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <ListChecks className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Pendências Abertas
            </p>
            <p className="text-2xl font-extrabold leading-tight text-amber-600 dark:text-amber-400">
              {kpis.openPendings}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              Soma nos DTCs ativos
            </p>
          </div>
        </div>
      </section>

      {/* Barra de Filtros Integrada */}
      <section aria-label="Filtros da biblioteca" className="space-y-2">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por cartório, nº do chamado, implantador ou oficial..."
              className="h-9 pl-9 pr-8 text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
                aria-label="Limpar busca"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmentador de Status */}
            <div
              role="group"
              aria-label="Filtrar por status"
              className="inline-flex h-9 items-center rounded-lg border bg-muted/40 p-0.5"
            >
              {(
                [
                  { value: "all", label: "Todos" },
                  { value: "completed", label: "Finalizados" },
                  { value: "draft", label: "Rascunhos" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  className={cn(
                    "h-full rounded-md px-2.5 text-xs font-medium transition-colors",
                    statusFilter === opt.value
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Filtro de Sistema */}
            <Select value={systemFilter} onValueChange={setSystemFilter}>
              <SelectTrigger className="h-9 w-full text-xs sm:w-44">
                <SelectValue placeholder="Sistema" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">
                  Todos os sistemas
                </SelectItem>
                {availableSystems.map((sys) => (
                  <SelectItem key={sys} value={sys} className="text-xs">
                    {sys}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="h-9 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <FilterX className="h-3.5 w-3.5" />
                Limpar
              </Button>
            )}
          </div>
        </div>

        {!isLoading && !isError && libraryItems.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Exibindo{" "}
              <strong className="font-semibold text-foreground">
                {filteredItems.length}
              </strong>{" "}
              {filteredItems.length === 1 ? "documento" : "documentos"}
              {hasActiveFilters ? ` de ${libraryItems.length}` : ""}
            </span>
            <span className="hidden sm:inline">
              Clique em um cartão para ver resumo, disparo de e-mail e ações
            </span>
          </div>
        )}
      </section>

      {/* Grade de Cartões da Biblioteca */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      ) : isError ? (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm text-destructive">
              <AlertCircle className="h-4 w-4" />
              Erro ao carregar a Biblioteca de DTCs
            </CardTitle>
            <CardDescription className="text-xs">
              Não foi possível consultar os documentos de transição no momento.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
              className="gap-1.5 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </CardContent>
        </Card>
      ) : libraryItems.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center space-y-3 py-14 text-center">
            <div className="rounded-full border border-primary/20 bg-primary/10 p-3.5 text-primary">
              <FileText className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-foreground">
                Nenhum Documento de Transição criado ainda
              </h2>
              <p className="max-w-md text-xs text-muted-foreground">
                Clique em <strong>Novo DTC</strong> acima ou abra a aba{" "}
                <strong>Transição</strong> em qualquer projeto para iniciar o
                primeiro documento.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : filteredItems.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center space-y-3 py-12 text-center">
            <Search className="h-7 w-7 text-muted-foreground/60" />
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-foreground">
                Nenhum DTC encontrado com os filtros atuais
              </h2>
              <p className="text-xs text-muted-foreground">
                Ajuste a busca ou limpe os filtros para ver todos os{" "}
                {libraryItems.length} documento(s) cadastrados.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={clearFilters}
              className="gap-1.5 text-xs"
            >
              <FilterX className="h-3.5 w-3.5" />
              Limpar filtros
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {paginatedItems.map((item) => {
              const systemStyle = getOperationalSystemStyle(item.systemType);
              const postPeriod = formatPeriodBr(
                item.postStartDate,
                item.postEndDate,
              );
              const totalGains = item.gainsCount + item.positivePointsCount;
              const isCompleted = item.status === "completed";

              return (
                <article
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedItem(item)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedItem(item);
                    }
                  }}
                  aria-label={`Abrir detalhes do DTC de ${item.clientName}`}
                  className="group flex min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-xl border bg-card shadow-sm transition-all hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <div className="space-y-3.5 p-4">
                    {/* Zona 1: Sistema, Chamado e Status */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[11px] font-semibold",
                            systemStyle.softClass,
                          )}
                        >
                          <span
                            className={cn(
                              "mr-1.5 h-1.5 w-1.5 rounded-full",
                              systemStyle.dotClass,
                            )}
                          />
                          {item.systemType}
                          {item.submodule ? ` · ${item.submodule}` : ""}
                        </Badge>
                        {item.ticketNumber && (
                          <span className="rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-muted-foreground">
                            #{item.ticketNumber}
                          </span>
                        )}
                      </div>

                      <Badge
                        className={cn(
                          "shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                          isCompleted
                            ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
                            : "border-slate-400/30 bg-slate-500/10 text-slate-700 hover:bg-slate-500/10 dark:text-slate-300",
                        )}
                      >
                        {isCompleted ? "Finalizado" : "Rascunho"}
                      </Badge>
                    </div>

                    {/* Zona 2: Título + Metadados + Métricas Compactas */}
                    <div className="space-y-3">
                      <h2 className="line-clamp-2 min-h-[2.5rem] break-words text-[15px] font-bold leading-snug text-foreground transition-colors group-hover:text-primary">
                        {item.clientName}
                      </h2>

                      <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-xs text-muted-foreground sm:grid-cols-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <User className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
                          <span className="truncate">
                            {item.implementerName || "Implantador não definido"}
                          </span>
                        </div>
                        <div className="flex min-w-0 items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
                          <span className="truncate">
                            {postPeriod
                              ? `Pós: ${postPeriod}`
                              : "Pós-Implantação a definir"}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 pt-0.5 text-xs text-muted-foreground">
                        {item.satisfactionScore && (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                            {item.satisfactionScore}/5
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <TrendingUp className="h-3.5 w-3.5 text-emerald-600/80 dark:text-emerald-400/80" />
                          {totalGains} {totalGains === 1 ? "ganho" : "ganhos"}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1",
                            item.openPendingCount > 0 &&
                              "font-semibold text-amber-600 dark:text-amber-400",
                          )}
                        >
                          <ListChecks className="h-3.5 w-3.5" />
                          {item.openPendingCount}{" "}
                          {item.openPendingCount === 1
                            ? "pendência"
                            : "pendências"}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Lightbulb className="h-3.5 w-3.5 text-muted-foreground/70" />
                          {item.suggestionsCount}{" "}
                          {item.suggestionsCount === 1
                            ? "sugestão"
                            : "sugestões"}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Paperclip className="h-3.5 w-3.5 text-muted-foreground/70" />
                          {item.attachmentsCount}{" "}
                          {item.attachmentsCount === 1 ? "anexo" : "anexos"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Zona 3: Rodapé Uniforme com Status de Disparo + Ação */}
                  <div className="flex items-center justify-between gap-2 border-t bg-muted/20 px-4 py-2.5">
                    <CardDispatchFooterStatus item={item} />
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">
                      Ver detalhes
                      <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Paginação */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-2 pt-2">
              <span className="text-xs text-muted-foreground">
                Página {currentPage} de {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                  className="h-8 gap-1 px-2.5 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Anterior
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={currentPage >= totalPages}
                  className="h-8 gap-1 px-2.5 text-xs"
                >
                  Próxima
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal de Detalhes + Registro de Disparo + Ações */}
      <DtcLibraryDetailModal
        item={selectedItem}
        open={Boolean(selectedItem)}
        onOpenChange={(open) => {
          if (!open) setSelectedItem(null);
        }}
        canEdit={canEdit}
      />
    </div>
  );
}
