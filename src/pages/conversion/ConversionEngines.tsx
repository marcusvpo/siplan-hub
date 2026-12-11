import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import {
  useConversionEngines,
  type EngineStatus,
  type EngineSpecialty,
  type EngineRecordType,
  type ConversionEngineItem,
  type CreateConversionEngineInput,
} from "@/hooks/useConversionEngines";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Cog,
  Search,
  Loader2,
  CheckCircle2,
  Code2,
  Wrench,
  ChevronLeft,
  ChevronRight,
  X,
  Plus,
  ArrowRight,
  ExternalLink,
  Pencil,
  Trash2,
  Database,
  User,
  AlertTriangle,
  Layers,
  FolderKanban,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ConversionPostDrawer } from "@/components/conversion/ConversionPostDrawer";
import { usePermissions } from "@/hooks/usePermissions";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/hooks/useAuth";

const ENGINE_STATUS_CONFIG: Record<
  EngineStatus,
  { label: string; color: string; icon: React.ElementType }
> = {
  in_development: {
    label: "Em desenvolvimento",
    color:
      "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200 dark:border-blue-800",
    icon: Code2,
  },
  maintenance: {
    label: "Em manutenção",
    color:
      "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 border-orange-200 dark:border-orange-800",
    icon: Wrench,
  },
  finished: {
    label: "Finalizado",
    color:
      "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-green-200 dark:border-green-800",
    icon: CheckCircle2,
  },
};

const ENGINE_SPECIALTY_LABELS: Record<EngineSpecialty, string> = {
  tn_rc: "TN/RC",
  protest: "Protesto",
  ri_td: "RI/TD",
  other: "Outros",
};

const NEXT_STATUS_CYCLE: Record<EngineStatus, EngineStatus> = {
  in_development: "finished",
  finished: "maintenance",
  maintenance: "finished",
};

const getEngineDisplayName = (engine: ConversionEngineItem) =>
  engine.recordType === "other_tool"
    ? engine.toolName || "Ferramenta sem nome"
    : `${engine.sourceSystem || "Sistema não informado"} → ${engine.targetSystem || "Sistema não informado"}`;

function normalizeKey(v?: string | null) {
  return (v || "").trim().toLowerCase();
}

export default function ConversionEngines() {
  const {
    engines,
    loading,
    creating,
    updating,
    deleting,
    kpis,
    getServedProjectsCount,
    createEngine,
    updateEngine,
    quickUpdateStatus,
    deleteEngine,
  } = useConversionEngines();
  const isMobile = useIsMobile();
  const { fullName, user } = useAuth();
  const [viewMode, setViewMode] = useState<"all" | "demands" | "catalog">("all");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [specialtyFilter, setSpecialtyFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedPageSize, setSelectedPageSize] = useState<number | null>(null);

  // Edit state
  const [editItem, setEditItem] = useState<ConversionEngineItem | null>(null);
  const [editRecordType, setEditRecordType] = useState<EngineRecordType>("conversion_engine");
  const [editSourceSystem, setEditSourceSystem] = useState("");
  const [editTargetSystem, setEditTargetSystem] = useState("");
  const [editToolName, setEditToolName] = useState("");
  const [editSpecialty, setEditSpecialty] = useState<EngineSpecialty | "">("");
  const [editStatus, setEditStatus] = useState<EngineStatus>("in_development");
  const [editDevopsUrl, setEditDevopsUrl] = useState("");
  const [editDevopsUrlError, setEditDevopsUrlError] = useState("");
  const [editDevResponsible, setEditDevResponsible] = useState("");
  const [editSourceDbType, setEditSourceDbType] = useState("");
  const [editNotes, setEditNotes] = useState("");

  // Create state
  const [createOpen, setCreateOpen] = useState(false);
  const [createRecordType, setCreateRecordType] = useState<EngineRecordType>("conversion_engine");
  const [sourceSystem, setSourceSystem] = useState("");
  const [targetSystem, setTargetSystem] = useState("");
  const [toolName, setToolName] = useState("");
  const [createSpecialty, setCreateSpecialty] = useState<EngineSpecialty | "">("");
  const [createStatus, setCreateStatus] = useState<EngineStatus>("in_development");
  const [devopsUrl, setDevopsUrl] = useState("");
  const [devopsUrlError, setDevopsUrlError] = useState("");
  const [devResponsible, setDevResponsible] = useState("");
  const [sourceDbType, setSourceDbType] = useState("");
  const [createNotes, setCreateNotes] = useState("");

  // Delete & Detail/Drawer state
  const [deletingItem, setDeletingItem] = useState<ConversionEngineItem | null>(null);
  const [detailEngine, setDetailEngine] = useState<ConversionEngineItem | null>(null);
  const [drawerEngine, setDrawerEngine] = useState<ConversionEngineItem | null>(null);

  const { hasPermission } = usePermissions();
  const canCreateEngines = hasPermission("conversion_engines", "create");
  const canEditEngines = hasPermission("conversion_engines", "edit");
  const canDeleteEngines = hasPermission("conversion_engines", "delete");

  // Sugestões de autocomplete a partir do catálogo
  const sourceSuggestions = useMemo(
    () =>
      Array.from(
        new Set(engines.map((e) => e.sourceSystem?.trim()).filter(Boolean) as string[]),
      ).sort(),
    [engines],
  );
  const targetSuggestions = useMemo(
    () =>
      Array.from(
        new Set(engines.map((e) => e.targetSystem?.trim()).filter(Boolean) as string[]),
      ).sort(),
    [engines],
  );

  // Alerta suave de duplicata no cadastro
  const similarExistingEngine = useMemo(() => {
    if (createRecordType !== "conversion_engine") return null;
    const src = normalizeKey(sourceSystem);
    const tgt = normalizeKey(targetSystem);
    if (!src || !tgt) return null;
    return (
      engines.find(
        (e) =>
          e.recordType === "conversion_engine" &&
          normalizeKey(e.sourceSystem) === src &&
          normalizeKey(e.targetSystem) === tgt,
      ) || null
    );
  }, [createRecordType, engines, sourceSystem, targetSystem]);

  const itemsPerPage = selectedPageSize ?? (isMobile ? 3 : 9);
  const filteredEngines = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return engines.filter((engine) => {
      if (viewMode === "demands" && !engine.queueId) return false;
      if (viewMode === "catalog" && Boolean(engine.queueId)) return false;

      const matchesSearch =
        !normalizedSearch ||
        engine.sourceSystem?.toLowerCase().includes(normalizedSearch) ||
        engine.targetSystem?.toLowerCase().includes(normalizedSearch) ||
        engine.toolName?.toLowerCase().includes(normalizedSearch) ||
        engine.devResponsible?.toLowerCase().includes(normalizedSearch) ||
        engine.sourceDbType?.toLowerCase().includes(normalizedSearch) ||
        (engine.specialty &&
          ENGINE_SPECIALTY_LABELS[engine.specialty]
            .toLowerCase()
            .includes(normalizedSearch)) ||
        engine.devopsUrl?.toLowerCase().includes(normalizedSearch) ||
        engine.clientName?.toLowerCase().includes(normalizedSearch) ||
        engine.ticketNumber?.toLowerCase().includes(normalizedSearch);
      const matchesStatus =
        statusFilter === "all" || engine.engineStatus === statusFilter;
      const matchesSpecialty =
        specialtyFilter === "all" ||
        (specialtyFilter === "unassigned"
          ? engine.specialty === null
          : engine.specialty === specialtyFilter);
      return matchesSearch && matchesStatus && matchesSpecialty;
    });
  }, [engines, search, specialtyFilter, statusFilter, viewMode]);

  const totalPages = Math.max(1, Math.ceil(filteredEngines.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedEngines = filteredEngines.slice(startIndex, startIndex + itemsPerPage);
  const firstVisibleItem = filteredEngines.length === 0 ? 0 : startIndex + 1;
  const lastVisibleItem = Math.min(startIndex + itemsPerPage, filteredEngines.length);
  const hasActiveFilters =
    search.trim().length > 0 ||
    statusFilter !== "all" ||
    specialtyFilter !== "all" ||
    viewMode !== "all";

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, specialtyFilter, itemsPerPage, viewMode]);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, totalPages));
  }, [totalPages]);

  const closeEditDialog = () => {
    setEditItem(null);
    setEditRecordType("conversion_engine");
    setEditSourceSystem("");
    setEditTargetSystem("");
    setEditToolName("");
    setEditSpecialty("");
    setEditStatus("in_development");
    setEditDevopsUrl("");
    setEditDevopsUrlError("");
    setEditDevResponsible("");
    setEditSourceDbType("");
    setEditNotes("");
  };

  const openEditDialog = (engine: ConversionEngineItem) => {
    setEditItem(engine);
    setEditRecordType(engine.recordType);
    setEditSourceSystem(engine.sourceSystem || "");
    setEditTargetSystem(engine.targetSystem || "");
    setEditToolName(engine.toolName || "");
    setEditSpecialty(engine.specialty || "");
    setEditStatus(engine.engineStatus);
    setEditDevopsUrl(engine.devopsUrl || "");
    setEditDevopsUrlError("");
    setEditDevResponsible(engine.devResponsible || "");
    setEditSourceDbType(engine.sourceDbType || "");
    setEditNotes(engine.engineNotes || "");
  };

  const handleSaveEngine = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !canEditEngines ||
      !editItem ||
      (editRecordType === "other_tool"
        ? !editToolName.trim()
        : !editSourceSystem.trim() || !editTargetSystem.trim()) ||
      !editSpecialty
    )
      return;
    if (editDevopsUrl.trim() && !/^https?:\/\//i.test(editDevopsUrl.trim())) {
      setEditDevopsUrlError(
        "Informe um link completo começando com http:// ou https://.",
      );
      return;
    }
    setEditDevopsUrlError("");

    const common = {
      specialty: editSpecialty,
      status: editStatus,
      devopsUrl: editDevopsUrl,
      notes: editNotes,
      ...(editDevResponsible.trim() ? { devResponsible: editDevResponsible } : {}),
      ...(editSourceDbType.trim() ? { sourceDbType: editSourceDbType } : {}),
    };
    const input: CreateConversionEngineInput =
      editRecordType === "other_tool"
        ? { ...common, recordType: "other_tool", toolName: editToolName }
        : {
            ...common,
            recordType: "conversion_engine",
            sourceSystem: editSourceSystem,
            targetSystem: editTargetSystem,
          };
    const updated = await updateEngine(editItem.id, input);
    if (updated) closeEditDialog();
  };

  const handleDeleteEngine = async () => {
    if (!canDeleteEngines || !deletingItem) return;
    const deleted = await deleteEngine(deletingItem.id);
    if (deleted) {
      if (drawerEngine?.id === deletingItem.id) setDrawerEngine(null);
      if (detailEngine?.id === deletingItem.id) setDetailEngine(null);
      setDeletingItem(null);
    }
  };

  const resetCreateForm = () => {
    setCreateRecordType("conversion_engine");
    setSourceSystem("");
    setTargetSystem("");
    setToolName("");
    setCreateSpecialty("");
    setCreateStatus("in_development");
    setDevopsUrl("");
    setDevopsUrlError("");
    setDevResponsible("");
    setSourceDbType("");
    setCreateNotes("");
  };

  const handleCreateEngine = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !canCreateEngines ||
      (createRecordType === "other_tool"
        ? !toolName.trim()
        : !sourceSystem.trim() || !targetSystem.trim()) ||
      !createSpecialty
    )
      return;
    if (devopsUrl.trim() && !/^https?:\/\//i.test(devopsUrl.trim())) {
      setDevopsUrlError(
        "Informe um link completo começando com http:// ou https://.",
      );
      return;
    }
    setDevopsUrlError("");

    const common = {
      specialty: createSpecialty,
      status: createStatus,
      devopsUrl,
      notes: createNotes,
      ...(devResponsible.trim() ? { devResponsible } : {}),
      ...(sourceDbType.trim() ? { sourceDbType } : {}),
    };
    const input: CreateConversionEngineInput =
      createRecordType === "other_tool"
        ? { ...common, recordType: "other_tool", toolName }
        : {
            ...common,
            recordType: "conversion_engine",
            sourceSystem,
            targetSystem,
          };
    const created = await createEngine(
      input,
      fullName || user?.email || "Usuário",
    );

    if (created) {
      setCreateOpen(false);
      resetCreateForm();
    }
  };

  const handleKpiClick = (targetStatus: string) => {
    setStatusFilter((current) => (current === targetStatus ? "all" : targetStatus));
  };

  const demandsCount = engines.filter((e) => Boolean(e.queueId)).length;
  const catalogCount = engines.length - demandsCount;

  return (
    <div
      className="min-w-0 space-y-2.5 overflow-x-hidden py-1 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:space-y-3 sm:py-2"
      data-testid="conversion-engines-page"
    >
      <datalist id="engine-source-suggestions">
        {sourceSuggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <datalist id="engine-target-suggestions">
        {targetSuggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {/* Header */}
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="flex min-w-0 items-center gap-1.5 text-lg font-bold sm:text-xl">
            <Cog className="h-5 w-5 shrink-0 text-primary" />
            Motores de Conversão
          </h1>
          <p className="mt-0.5 max-w-2xl text-[11px] leading-4 text-muted-foreground sm:text-xs">
            Demandas da fila e catálogo de motores e ferramentas auxiliares
          </p>
        </div>
        {canCreateEngines && (
          <Button
            size="sm"
            className="h-10 shrink-0 gap-1.5 px-3 sm:h-8"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="h-4 w-4" />
            Motor
          </Button>
        )}
      </div>

      {/* KPIs clicáveis para filtrar */}
      <div
        className="grid min-w-0 grid-cols-2 gap-1.5 sm:gap-2 lg:grid-cols-4"
        data-testid="conversion-engines-kpis"
      >
        <Card
          role="button"
          tabIndex={0}
          onClick={() => handleKpiClick("in_development")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleKpiClick("in_development");
            }
          }}
          className={cn(
            "cursor-pointer border-l-[3px] border-l-blue-500 transition-shadow hover:shadow-sm",
            statusFilter === "in_development" && "ring-2 ring-blue-500/40",
          )}
        >
          <CardContent className="p-2 sm:p-2.5">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <Code2 className="h-5 w-5 shrink-0 text-blue-500" />
              <div className="min-w-0">
                <p className="text-lg font-bold leading-5">{kpis.inDevelopment}</p>
                <p className="text-[10px] leading-3.5 text-muted-foreground sm:text-[11px]">
                  Em desenvolvimento
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card
          role="button"
          tabIndex={0}
          onClick={() => handleKpiClick("maintenance")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleKpiClick("maintenance");
            }
          }}
          className={cn(
            "cursor-pointer border-l-[3px] border-l-orange-500 transition-shadow hover:shadow-sm",
            statusFilter === "maintenance" && "ring-2 ring-orange-500/40",
          )}
        >
          <CardContent className="p-2 sm:p-2.5">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <Wrench className="h-5 w-5 shrink-0 text-orange-500" />
              <div className="min-w-0">
                <p className="text-lg font-bold leading-5">{kpis.maintenance}</p>
                <p className="text-[10px] leading-3.5 text-muted-foreground sm:text-[11px]">
                  Em manutenção
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card
          role="button"
          tabIndex={0}
          onClick={() => handleKpiClick("finished")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleKpiClick("finished");
            }
          }}
          className={cn(
            "cursor-pointer border-l-[3px] border-l-green-500 transition-shadow hover:shadow-sm",
            statusFilter === "finished" && "ring-2 ring-green-500/40",
          )}
        >
          <CardContent className="p-2 sm:p-2.5">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-green-500" />
              <div className="min-w-0">
                <p className="text-lg font-bold leading-5">{kpis.finished}</p>
                <p className="text-[10px] leading-3.5 text-muted-foreground sm:text-[11px]">
                  Finalizados
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card
          role="button"
          tabIndex={0}
          onClick={() => handleKpiClick("all")}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleKpiClick("all");
            }
          }}
          className={cn(
            "cursor-pointer border-l-[3px] border-l-purple-500 transition-shadow hover:shadow-sm",
            statusFilter === "all" && "ring-2 ring-purple-500/30",
          )}
        >
          <CardContent className="p-2 sm:p-2.5">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <Cog className="h-5 w-5 shrink-0 text-purple-500" />
              <div className="min-w-0">
                <p className="text-lg font-bold leading-5">{kpis.total}</p>
                <p className="text-[10px] leading-3.5 text-muted-foreground sm:text-[11px]">
                  Total
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Visões: Todos | Demandas da Fila | Catálogo */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          variant={viewMode === "all" ? "default" : "outline"}
          className="h-9 gap-1.5 text-xs sm:h-8"
          onClick={() => setViewMode("all")}
        >
          <Layers className="h-3.5 w-3.5" />
          Todos ({engines.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={viewMode === "demands" ? "default" : "outline"}
          className="h-9 gap-1.5 text-xs sm:h-8"
          onClick={() => setViewMode("demands")}
        >
          <FolderKanban className="h-3.5 w-3.5" />
          Demandas da Fila ({demandsCount})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={viewMode === "catalog" ? "default" : "outline"}
          className="h-9 gap-1.5 text-xs sm:h-8"
          onClick={() => setViewMode("catalog")}
        >
          <Cog className="h-3.5 w-3.5" />
          Catálogo ({catalogCount})
        </Button>
      </div>

      {/* Filters */}
      <div
        className="flex min-w-0 flex-col gap-1.5 rounded-lg border bg-muted/20 p-1.5 sm:flex-row sm:items-center"
        data-testid="conversion-engines-filters"
      >
        <div className="relative min-w-0 flex-1 sm:max-w-md">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Buscar motores"
            placeholder="Buscar por sistema, dev, banco, ferramenta ou repositório..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 pl-8 text-base sm:h-8 sm:text-xs"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger
            aria-label="Filtrar motores por status"
            className="h-10 w-full min-w-0 text-xs sm:h-8 sm:w-[210px]"
          >
            <SelectValue placeholder="Filtrar status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os Status</SelectItem>
            <SelectItem value="in_development">Em desenvolvimento</SelectItem>
            <SelectItem value="maintenance">Em manutenção</SelectItem>
            <SelectItem value="finished">Finalizado</SelectItem>
          </SelectContent>
        </Select>
        <Select value={specialtyFilter} onValueChange={setSpecialtyFilter}>
          <SelectTrigger
            aria-label="Filtrar motores por especialidade"
            className="h-10 w-full min-w-0 text-xs sm:h-8 sm:w-[180px]"
          >
            <SelectValue placeholder="Filtrar especialidade" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as especialidades</SelectItem>
            <SelectItem value="tn_rc">TN/RC</SelectItem>
            <SelectItem value="protest">Protesto</SelectItem>
            <SelectItem value="ri_td">RI/TD</SelectItem>
            <SelectItem value="other">Outros</SelectItem>
            <SelectItem value="unassigned">Sem especialidade</SelectItem>
          </SelectContent>
        </Select>
        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-10 w-full gap-1.5 text-xs sm:h-8 sm:w-auto"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
              setSpecialtyFilter("all");
              setViewMode("all");
            }}
          >
            <X className="h-4 w-4" />
            Limpar
          </Button>
        )}
      </div>

      {/* Engine List */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : filteredEngines.length === 0 ? (
        <Card data-testid="conversion-engines-empty-state">
          <CardContent className="flex flex-col items-center justify-center px-4 py-10 text-center sm:py-12">
            <Cog className="mb-3 h-12 w-12 text-muted-foreground/30" />
            <p className="text-muted-foreground">
              Nenhum motor ou ferramenta encontrado
            </p>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="link"
                className="mt-2"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                  setSpecialtyFilter("all");
                  setViewMode("all");
                }}
              >
                Limpar filtros
              </Button>
            )}
            {!hasActiveFilters && canCreateEngines && (
              <Button
                type="button"
                size="sm"
                className="mt-3 gap-1.5"
                onClick={() => setCreateOpen(true)}
              >
                <Plus className="h-4 w-4" />
                Cadastrar primeiro item
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="min-w-0 space-y-2">
          <div
            className="grid min-w-0 grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3"
            data-testid="conversion-engines-grid"
          >
            {paginatedEngines.map((engine) => {
              const config = ENGINE_STATUS_CONFIG[engine.engineStatus];
              const StatusIcon = config.icon;
              const servedCount =
                engine.recordType === "conversion_engine" && getServedProjectsCount
                  ? getServedProjectsCount(engine.sourceSystem, engine.targetSystem)
                  : 0;

              return (
                <Card
                  key={engine.id}
                  className="h-full min-w-0 cursor-pointer overflow-hidden transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-md"
                  onClick={() => setDetailEngine(engine)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setDetailEngine(engine);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`Abrir detalhes de ${getEngineDisplayName(engine)}`}
                  data-testid="conversion-engine-card"
                >
                  <CardContent className="h-full min-w-0 p-2.5 sm:p-3">
                    <div className="flex h-full min-w-0 flex-col gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="mb-1.5 flex min-w-0 flex-wrap items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              "h-auto min-h-5 max-w-full gap-1 whitespace-normal break-words px-1.5 text-left text-[10px]",
                              config.color,
                            )}
                          >
                            <StatusIcon className="h-3 w-3" />
                            {config.label}
                          </Badge>
                          <Badge
                            variant="secondary"
                            className="h-5 max-w-full px-1.5 text-[10px]"
                          >
                            {engine.specialty
                              ? ENGINE_SPECIALTY_LABELS[engine.specialty]
                              : "Sem especialidade"}
                          </Badge>
                          {engine.recordType === "other_tool" && (
                            <Badge
                              variant="outline"
                              className="h-5 max-w-full px-1.5 text-[10px]"
                            >
                              Outra ferramenta
                            </Badge>
                          )}
                          {servedCount > 0 && (
                            <Badge
                              variant="outline"
                              className="h-5 max-w-full px-1.5 text-[10px]"
                            >
                              {servedCount}{" "}
                              {servedCount === 1 ? "projeto" : "projetos"}
                            </Badge>
                          )}
                          {engine.ticketNumber && (
                            <span onClick={(e) => e.stopPropagation()}>
                              <Badge
                                variant="outline"
                                className="h-5 max-w-full shrink-0 px-1.5 text-[10px]"
                              >
                                <EllevoTicketLink
                                  ticketNumber={engine.ticketNumber}
                                  showIcon={false}
                                />
                              </Badge>
                            </span>
                          )}
                        </div>

                        {engine.recordType === "other_tool" ? (
                          <div
                            className="min-w-0 rounded-md border bg-muted/25 p-2"
                            data-testid="conversion-engine-tool"
                          >
                            <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
                              Nome da ferramenta
                            </span>
                            <h3
                              className="line-clamp-2 min-w-0 break-words text-sm font-bold leading-5"
                              data-testid="conversion-engine-name"
                            >
                              {engine.toolName}
                            </h3>
                          </div>
                        ) : (
                          <div
                            className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-md border bg-muted/25 p-2"
                            data-testid="conversion-engine-route"
                          >
                            <div className="min-w-0">
                              <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
                                Sistema de origem
                              </span>
                              <h3
                                className="line-clamp-2 min-w-0 break-words text-sm font-bold leading-5"
                                data-testid="conversion-engine-name"
                              >
                                {engine.sourceSystem}
                              </h3>
                            </div>
                            <span
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"
                              aria-hidden="true"
                            >
                              <ArrowRight className="h-3.5 w-3.5" />
                            </span>
                            <div className="min-w-0">
                              <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
                                Sistema de conversão
                              </span>
                              <p className="line-clamp-2 min-w-0 break-words text-sm font-bold leading-5">
                                {engine.targetSystem}
                              </p>
                            </div>
                          </div>
                        )}

                        <div
                          className="mt-1.5 grid min-w-0 grid-cols-1 gap-x-3 gap-y-0.5 text-[11px] leading-4 text-muted-foreground sm:grid-cols-2"
                          data-testid="conversion-engine-metadata"
                        >
                          {engine.clientName && (
                            <span className="min-w-0 break-words">
                              Projeto: <strong>{engine.clientName}</strong>
                            </span>
                          )}
                          {engine.devResponsible && (
                            <span className="inline-flex min-w-0 items-center gap-1 break-words">
                              <User className="h-3 w-3 shrink-0" />
                              Dev: <strong>{engine.devResponsible}</strong>
                            </span>
                          )}
                          {engine.sourceDbType && (
                            <span className="inline-flex min-w-0 items-center gap-1 break-words">
                              <Database className="h-3 w-3 shrink-0" />
                              BD: <strong>{engine.sourceDbType}</strong>
                            </span>
                          )}
                          {engine.assignedToName && (
                            <span className="min-w-0 break-words">
                              Responsável: <strong>{engine.assignedToName}</strong>
                            </span>
                          )}
                          {engine.engineRequestedAt && (
                            <span className="min-w-0 break-words">
                              Solicitado em:{" "}
                              <strong>
                                {format(engine.engineRequestedAt, "dd/MM/yyyy", {
                                  locale: ptBR,
                                })}
                              </strong>
                            </span>
                          )}
                          {engine.projectId && (
                            <Link
                              to={`/conversion/atividades?projectId=${engine.projectId}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex min-w-0 items-center gap-1 font-medium text-primary hover:underline"
                            >
                              <FolderKanban className="h-3 w-3 shrink-0" />
                              Ver na fila
                            </Link>
                          )}
                          {engine.devopsUrl && (
                            <a
                              href={engine.devopsUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-w-0 items-center gap-1 font-medium text-primary hover:underline sm:col-span-2"
                              onClick={(event) => event.stopPropagation()}
                            >
                              <ExternalLink className="h-3 w-3 shrink-0" />
                              <span className="truncate">
                                Abrir repositório no DevOps
                              </span>
                            </a>
                          )}
                        </div>

                        {engine.engineNotes && (
                          <p className="mt-1.5 line-clamp-2 min-w-0 whitespace-pre-wrap break-words rounded bg-muted/50 p-1.5 text-[11px] leading-4 text-muted-foreground">
                            {engine.engineNotes}
                          </p>
                        )}
                      </div>

                      {(canEditEngines || canDeleteEngines) && (
                        <div className="flex min-w-0 flex-wrap gap-1.5">
                          {canEditEngines && quickUpdateStatus && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={updating}
                              className="h-10 min-w-0 gap-1 px-2 text-xs sm:h-8"
                              onClick={(event) => {
                                event.stopPropagation();
                                void quickUpdateStatus(
                                  engine,
                                  NEXT_STATUS_CYCLE[engine.engineStatus],
                                );
                              }}
                              title="Alternar status rapidamente"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {engine.engineStatus === "finished"
                                ? "Manutenção"
                                : "Finalizar"}
                            </Button>
                          )}
                          {canEditEngines && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-10 min-w-0 flex-1 gap-1 text-xs sm:h-8"
                              onClick={(event) => {
                                event.stopPropagation();
                                openEditDialog(engine);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Editar
                            </Button>
                          )}
                          {canDeleteEngines && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-10 min-w-0 flex-1 gap-1 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive sm:h-8"
                              onClick={(event) => {
                                event.stopPropagation();
                                setDeletingItem(engine);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Excluir
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Pagination */}
          <div
            className="flex min-w-0 flex-col gap-2 border-t pt-2 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between"
            data-testid="conversion-engines-pagination"
          >
            <span>
              Mostrando{" "}
              <strong className="text-foreground">
                {firstVisibleItem}–{lastVisibleItem}
              </strong>{" "}
              de{" "}
              <strong className="text-foreground">{filteredEngines.length}</strong>
            </span>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span>Por página</span>
              <Select
                value={String(itemsPerPage)}
                onValueChange={(value) => setSelectedPageSize(Number(value))}
              >
                <SelectTrigger
                  aria-label="Motores por página"
                  className="h-10 w-[68px] text-xs sm:h-8"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[3, 6, 9, 12].map((option) => (
                    <SelectItem key={option} value={String(option)}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="min-w-[88px] text-center">
                Página {currentPage} de {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-10 w-10 sm:h-8 sm:w-8"
                aria-label="Página anterior de motores"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((page) => page - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-10 w-10 sm:h-8 sm:w-8"
                aria-label="Próxima página de motores"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((page) => page + 1)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Details Dialog (funciona para motores manuais e vinculados, inclusive leitura) */}
      <Dialog
        open={detailEngine !== null}
        onOpenChange={(open) => !open && setDetailEngine(null)}
      >
        <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-lg overflow-y-auto p-4 sm:p-6">
          {detailEngine && (
            <>
              <DialogHeader>
                <DialogTitle className="break-words pr-6 text-base">
                  {getEngineDisplayName(detailEngine)}
                </DialogTitle>
                <DialogDescription className="flex flex-wrap items-center gap-1.5 pt-1">
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[11px]",
                      ENGINE_STATUS_CONFIG[detailEngine.engineStatus].color,
                    )}
                  >
                    {ENGINE_STATUS_CONFIG[detailEngine.engineStatus].label}
                  </Badge>
                  {detailEngine.specialty && (
                    <Badge variant="secondary" className="text-[11px]">
                      {ENGINE_SPECIALTY_LABELS[detailEngine.specialty]}
                    </Badge>
                  )}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 gap-2 rounded-md border bg-muted/20 p-3 sm:grid-cols-2">
                  <div>
                    <span className="text-muted-foreground">Dev Responsável</span>
                    <p className="font-medium">
                      {detailEngine.devResponsible || "Não informado"}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Banco de Origem</span>
                    <p className="font-medium">
                      {detailEngine.sourceDbType || "Não informado"}
                    </p>
                  </div>
                  {detailEngine.clientName && (
                    <div>
                      <span className="text-muted-foreground">Projeto Vinculado</span>
                      <p className="font-medium">{detailEngine.clientName}</p>
                    </div>
                  )}
                  {detailEngine.engineRequestedByName && (
                    <div>
                      <span className="text-muted-foreground">Cadastrado / Solicitado por</span>
                      <p className="font-medium">
                        {detailEngine.engineRequestedByName}
                      </p>
                    </div>
                  )}
                </div>

                {detailEngine.devopsUrl && (
                  <a
                    href={detailEngine.devopsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir repositório no DevOps
                  </a>
                )}

                <div className="space-y-1">
                  <span className="font-semibold text-foreground">
                    Observações Técnicas Completas
                  </span>
                  <div className="whitespace-pre-wrap break-words rounded-md border bg-muted/30 p-3 text-xs leading-relaxed text-foreground">
                    {detailEngine.engineNotes || "Nenhuma observação registrada."}
                  </div>
                </div>
              </div>

              <DialogFooter className="flex-wrap gap-2 pt-2">
                {detailEngine.projectId && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const target = detailEngine;
                      setDetailEngine(null);
                      setDrawerEngine(target);
                    }}
                  >
                    Abrir Feed do Projeto
                  </Button>
                )}
                {canEditEngines && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const target = detailEngine;
                      setDetailEngine(null);
                      openEditDialog(target);
                    }}
                  >
                    <Pencil className="mr-1.5 h-3.5 w-3.5" />
                    Editar
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Create Dialog */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) resetCreateForm();
        }}
      >
        <DialogContent
          className="max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] min-w-0 max-w-2xl overflow-hidden p-0"
          data-testid="conversion-engine-create-dialog"
        >
          <form
            className="flex max-h-[calc(100dvh-1rem)] min-w-0 flex-col"
            onSubmit={handleCreateEngine}
          >
            <div className="min-w-0 overflow-y-auto p-4 sm:p-5">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 pr-7">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Cog className="h-4 w-4" />
                  </span>
                  {createRecordType === "other_tool"
                    ? "Cadastrar ferramenta"
                    : "Cadastrar motor"}
                </DialogTitle>
                <DialogDescription>
                  {createRecordType === "other_tool"
                    ? "Identifique a ferramenta e descreva nas observações para que ela é utilizada."
                    : "Informe o caminho da conversão, banco de origem, dev responsável e repositório."}
                </DialogDescription>
              </DialogHeader>

              <label
                htmlFor="engine-create-other-tool"
                className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-lg border bg-muted/25 p-3"
              >
                <Checkbox
                  id="engine-create-other-tool"
                  aria-label="Outro tipo de ferramenta"
                  checked={createRecordType === "other_tool"}
                  onCheckedChange={(checked) =>
                    setCreateRecordType(
                      checked === true ? "other_tool" : "conversion_engine",
                    )
                  }
                  className="mt-0.5"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">
                    Outro tipo de ferramenta
                  </span>
                  <span className="block text-xs leading-4 text-muted-foreground">
                    Marque para extratores de imagens, utilitários e outros sistemas que não realizam conversão.
                  </span>
                </span>
              </label>

              {createRecordType === "other_tool" ? (
                <div
                  className="mt-4 min-w-0 space-y-1.5"
                  data-testid="conversion-engine-create-tool"
                >
                  <label
                    htmlFor="engine-create-tool-name"
                    className="text-xs font-medium"
                  >
                    Nome da ferramenta <span className="text-destructive">*</span>
                  </label>
                  <Input
                    id="engine-create-tool-name"
                    value={toolName}
                    onChange={(event) => setToolName(event.target.value)}
                    placeholder="Ex.: Extrator de imagens"
                    autoComplete="off"
                    className="h-10 text-base sm:text-sm"
                    required
                  />
                </div>
              ) : (
                <div className="mt-4 space-y-2">
                  <div
                    className="grid min-w-0 grid-cols-1 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
                    data-testid="conversion-engine-create-route"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <label
                        htmlFor="engine-source-system"
                        className="text-xs font-medium"
                      >
                        Sistema de origem{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <Input
                        id="engine-source-system"
                        list="engine-source-suggestions"
                        value={sourceSystem}
                        onChange={(event) => setSourceSystem(event.target.value)}
                        placeholder="Ex.: Sistema legado"
                        autoComplete="off"
                        className="h-10 text-base sm:text-sm"
                        required
                      />
                    </div>

                    <span
                      className="mx-auto flex h-8 w-8 rotate-90 items-center justify-center rounded-full bg-primary/10 text-primary sm:mb-1 sm:rotate-0"
                      aria-hidden="true"
                    >
                      <ArrowRight className="h-4 w-4" />
                    </span>

                    <div className="min-w-0 space-y-1.5">
                      <label
                        htmlFor="engine-target-system"
                        className="text-xs font-medium"
                      >
                        Sistema de conversão{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <Input
                        id="engine-target-system"
                        list="engine-target-suggestions"
                        value={targetSystem}
                        onChange={(event) => setTargetSystem(event.target.value)}
                        placeholder="Ex.: Orion TN"
                        autoComplete="off"
                        className="h-10 text-base sm:text-sm"
                        required
                      />
                    </div>
                  </div>

                  {similarExistingEngine && (
                    <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        Já existe um motor cadastrado para{" "}
                        <strong>{getEngineDisplayName(similarExistingEngine)}</strong> (
                        {ENGINE_STATUS_CONFIG[similarExistingEngine.engineStatus].label}
                        ). Verifique se deseja editar o existente em vez de duplicar.
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5">
                  <label
                    htmlFor="engine-create-specialty"
                    className="text-xs font-medium"
                  >
                    Especialidade <span className="text-destructive">*</span>
                  </label>
                  <Select
                    value={createSpecialty}
                    onValueChange={(value) =>
                      setCreateSpecialty(value as EngineSpecialty)
                    }
                  >
                    <SelectTrigger
                      id="engine-create-specialty"
                      aria-label="Especialidade do motor"
                      className="h-10 w-full"
                    >
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="tn_rc">TN/RC</SelectItem>
                      <SelectItem value="protest">Protesto</SelectItem>
                      <SelectItem value="ri_td">RI/TD</SelectItem>
                      <SelectItem value="other">Outros</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="min-w-0 space-y-1.5">
                  <label
                    htmlFor="engine-create-status"
                    className="text-xs font-medium"
                  >
                    Status <span className="text-destructive">*</span>
                  </label>
                  <Select
                    value={createStatus}
                    onValueChange={(value) =>
                      setCreateStatus(value as EngineStatus)
                    }
                  >
                    <SelectTrigger
                      id="engine-create-status"
                      aria-label="Status do motor"
                      className="h-10 w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="in_development">
                        Em desenvolvimento
                      </SelectItem>
                      <SelectItem value="maintenance">Em manutenção</SelectItem>
                      <SelectItem value="finished">Finalizado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5">
                  <label
                    htmlFor="engine-create-dev"
                    className="text-xs font-medium"
                  >
                    Dev Responsável
                  </label>
                  <Input
                    id="engine-create-dev"
                    value={devResponsible}
                    onChange={(e) => setDevResponsible(e.target.value)}
                    placeholder="Ex.: Ademar Souza"
                    className="h-10 text-base sm:text-sm"
                  />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <label
                    htmlFor="engine-create-db"
                    className="text-xs font-medium"
                  >
                    Banco de Dados de Origem
                  </label>
                  <Input
                    id="engine-create-db"
                    value={sourceDbType}
                    onChange={(e) => setSourceDbType(e.target.value)}
                    placeholder="Ex.: Firebird, SQL Server, PostgreSQL"
                    className="h-10 text-base sm:text-sm"
                  />
                </div>
              </div>

              <div className="mt-4 min-w-0 space-y-1.5">
                <label htmlFor="engine-devops-url" className="text-xs font-medium">
                  Link DevOps
                </label>
                <div className="relative min-w-0">
                  <ExternalLink className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="engine-devops-url"
                    type="text"
                    inputMode="url"
                    value={devopsUrl}
                    onChange={(event) => {
                      setDevopsUrl(event.target.value);
                      if (devopsUrlError) setDevopsUrlError("");
                    }}
                    placeholder="https://dev.azure.com/..."
                    className="h-10 pl-9 text-base sm:text-sm"
                    aria-describedby={
                      devopsUrlError ? "engine-devops-url-error" : undefined
                    }
                    aria-invalid={Boolean(devopsUrlError)}
                  />
                </div>
                {devopsUrlError && (
                  <p
                    id="engine-devops-url-error"
                    role="alert"
                    className="text-xs text-destructive"
                  >
                    {devopsUrlError}
                  </p>
                )}
              </div>

              <div className="mt-4 min-w-0 space-y-1.5">
                <label htmlFor="engine-create-notes" className="text-xs font-medium">
                  Observações
                </label>
                <Textarea
                  id="engine-create-notes"
                  value={createNotes}
                  onChange={(event) => setCreateNotes(event.target.value)}
                  placeholder={
                    createRecordType === "other_tool"
                      ? "Explique para que serve a ferramenta, como é utilizada e suas particularidades..."
                      : "Detalhes técnicos, particularidades ou pendências..."
                  }
                  className="min-h-24 resize-y text-base sm:text-sm"
                />
              </div>
            </div>

            <DialogFooter className="shrink-0 flex-col gap-2 border-t bg-muted/20 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:flex-row sm:px-5">
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full sm:w-auto"
                onClick={() => {
                  setCreateOpen(false);
                  resetCreateForm();
                }}
                disabled={creating}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                className="h-10 w-full gap-1.5 sm:w-auto"
                disabled={
                  creating ||
                  (createRecordType === "other_tool"
                    ? !toolName.trim()
                    : !sourceSystem.trim() || !targetSystem.trim()) ||
                  !createSpecialty ||
                  !canCreateEngines
                }
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                {createRecordType === "other_tool"
                  ? "Cadastrar ferramenta"
                  : "Cadastrar motor"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog
        open={editItem !== null}
        onOpenChange={(open) => !open && closeEditDialog()}
      >
        <DialogContent
          className="max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] min-w-0 max-w-2xl overflow-hidden p-0"
          data-testid="conversion-engine-dialog"
        >
          <form
            className="flex max-h-[calc(100dvh-1rem)] min-w-0 flex-col"
            onSubmit={handleSaveEngine}
          >
            <div className="min-w-0 overflow-y-auto p-4 sm:p-5">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 pr-7">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Pencil className="h-4 w-4" />
                  </span>
                  {editRecordType === "other_tool"
                    ? "Editar ferramenta"
                    : "Editar motor"}
                </DialogTitle>
                <DialogDescription>
                  {editRecordType === "other_tool"
                    ? "Atualize o nome, a especialidade, o status e os detalhes da ferramenta."
                    : "Atualize os sistemas, a especialidade, o status e os dados técnicos."}
                </DialogDescription>
              </DialogHeader>

              <label
                htmlFor="engine-edit-other-tool"
                className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-lg border bg-muted/25 p-3"
              >
                <Checkbox
                  id="engine-edit-other-tool"
                  aria-label="Outro tipo de ferramenta"
                  checked={editRecordType === "other_tool"}
                  onCheckedChange={(checked) =>
                    setEditRecordType(
                      checked === true ? "other_tool" : "conversion_engine",
                    )
                  }
                  className="mt-0.5"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">
                    Outro tipo de ferramenta
                  </span>
                  <span className="block text-xs leading-4 text-muted-foreground">
                    Use para extratores de imagens, utilitários e outros sistemas que não realizam conversão.
                  </span>
                </span>
              </label>

              {editRecordType === "other_tool" ? (
                <div
                  className="mt-4 min-w-0 space-y-1.5"
                  data-testid="conversion-engine-edit-tool"
                >
                  <label
                    htmlFor="engine-edit-tool-name"
                    className="text-xs font-medium"
                  >
                    Nome da ferramenta <span className="text-destructive">*</span>
                  </label>
                  <Input
                    id="engine-edit-tool-name"
                    value={editToolName}
                    onChange={(event) => setEditToolName(event.target.value)}
                    placeholder="Ex.: Extrator de imagens"
                    autoComplete="off"
                    className="h-10 text-base sm:text-sm"
                    required
                  />
                </div>
              ) : (
                <div className="mt-4 grid min-w-0 grid-cols-1 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                  <div className="min-w-0 space-y-1.5">
                    <label
                      htmlFor="engine-edit-source-system"
                      className="text-xs font-medium"
                    >
                      Sistema de origem{" "}
                      <span className="text-destructive">*</span>
                    </label>
                    <Input
                      id="engine-edit-source-system"
                      list="engine-source-suggestions"
                      value={editSourceSystem}
                      onChange={(event) => setEditSourceSystem(event.target.value)}
                      className="h-10 text-base sm:text-sm"
                      required
                    />
                  </div>

                  <span
                    className="mx-auto flex h-8 w-8 rotate-90 items-center justify-center rounded-full bg-primary/10 text-primary sm:mb-1 sm:rotate-0"
                    aria-hidden="true"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </span>

                  <div className="min-w-0 space-y-1.5">
                    <label
                      htmlFor="engine-edit-target-system"
                      className="text-xs font-medium"
                    >
                      Sistema de conversão{" "}
                      <span className="text-destructive">*</span>
                    </label>
                    <Input
                      id="engine-edit-target-system"
                      list="engine-target-suggestions"
                      value={editTargetSystem}
                      onChange={(event) => setEditTargetSystem(event.target.value)}
                      className="h-10 text-base sm:text-sm"
                      required
                    />
                  </div>
                </div>
              )}

              <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5">
                  <label
                    htmlFor="engine-edit-specialty"
                    className="text-xs font-medium"
                  >
                    Especialidade <span className="text-destructive">*</span>
                  </label>
                  <Select
                    value={editSpecialty}
                    onValueChange={(value) =>
                      setEditSpecialty(value as EngineSpecialty)
                    }
                  >
                    <SelectTrigger
                      id="engine-edit-specialty"
                      aria-label="Editar especialidade do motor"
                      className="h-10 w-full"
                    >
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="tn_rc">TN/RC</SelectItem>
                      <SelectItem value="protest">Protesto</SelectItem>
                      <SelectItem value="ri_td">RI/TD</SelectItem>
                      <SelectItem value="other">Outros</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="min-w-0 space-y-1.5">
                  <label
                    htmlFor="engine-edit-status"
                    className="text-xs font-medium"
                  >
                    Status <span className="text-destructive">*</span>
                  </label>
                  <Select
                    value={editStatus}
                    onValueChange={(value) => setEditStatus(value as EngineStatus)}
                  >
                    <SelectTrigger
                      id="engine-edit-status"
                      aria-label="Editar status do motor"
                      className="h-10 w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="in_development">
                        Em desenvolvimento
                      </SelectItem>
                      <SelectItem value="maintenance">Em manutenção</SelectItem>
                      <SelectItem value="finished">Finalizado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5">
                  <label htmlFor="engine-edit-dev" className="text-xs font-medium">
                    Dev Responsável
                  </label>
                  <Input
                    id="engine-edit-dev"
                    value={editDevResponsible}
                    onChange={(e) => setEditDevResponsible(e.target.value)}
                    placeholder="Ex.: Ademar Souza"
                    className="h-10 text-base sm:text-sm"
                  />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <label htmlFor="engine-edit-db" className="text-xs font-medium">
                    Banco de Dados de Origem
                  </label>
                  <Input
                    id="engine-edit-db"
                    value={editSourceDbType}
                    onChange={(e) => setEditSourceDbType(e.target.value)}
                    placeholder="Ex.: Firebird, SQL Server, PostgreSQL"
                    className="h-10 text-base sm:text-sm"
                  />
                </div>
              </div>

              <div className="mt-4 min-w-0 space-y-1.5">
                <label
                  htmlFor="engine-edit-devops-url"
                  className="text-xs font-medium"
                >
                  Link DevOps
                </label>
                <div className="relative min-w-0">
                  <ExternalLink className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="engine-edit-devops-url"
                    type="text"
                    inputMode="url"
                    value={editDevopsUrl}
                    onChange={(event) => {
                      setEditDevopsUrl(event.target.value);
                      if (editDevopsUrlError) setEditDevopsUrlError("");
                    }}
                    placeholder="https://dev.azure.com/..."
                    className="h-10 pl-9 text-base sm:text-sm"
                    aria-describedby={
                      editDevopsUrlError ? "engine-edit-devops-url-error" : undefined
                    }
                    aria-invalid={Boolean(editDevopsUrlError)}
                  />
                </div>
                {editDevopsUrlError && (
                  <p
                    id="engine-edit-devops-url-error"
                    role="alert"
                    className="text-xs text-destructive"
                  >
                    {editDevopsUrlError}
                  </p>
                )}
              </div>

              <div className="mt-4 min-w-0 space-y-1.5">
                <label htmlFor="engine-edit-notes" className="text-xs font-medium">
                  Observações
                </label>
                <Textarea
                  id="engine-edit-notes"
                  value={editNotes}
                  onChange={(event) => setEditNotes(event.target.value)}
                  placeholder={
                    editRecordType === "other_tool"
                      ? "Explique para que serve a ferramenta, como é utilizada e suas particularidades..."
                      : "Registre detalhes sobre o desenvolvimento do motor..."
                  }
                  className="min-h-24 resize-y text-base sm:text-sm"
                />
              </div>
            </div>

            <DialogFooter className="shrink-0 flex-col gap-2 border-t bg-muted/20 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:flex-row sm:px-5">
              <Button
                type="button"
                className="h-10 w-full sm:w-auto"
                variant="outline"
                onClick={closeEditDialog}
                disabled={updating}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                className="h-10 w-full gap-1.5 sm:w-auto"
                disabled={
                  updating ||
                  (editRecordType === "other_tool"
                    ? !editToolName.trim()
                    : !editSourceSystem.trim() || !editTargetSystem.trim()) ||
                  !editSpecialty ||
                  !canEditEngines
                }
              >
                {updating && <Loader2 className="h-4 w-4 animate-spin" />}
                {updating ? "Salvando..." : "Salvar alterações"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={deletingItem !== null}
        onOpenChange={(open) => !open && !deleting && setDeletingItem(null)}
      >
        <AlertDialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-md overflow-y-auto p-4 sm:p-6">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deletingItem?.recordType === "other_tool"
                ? "Excluir ferramenta?"
                : "Excluir motor?"}
            </AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              <strong>
                {deletingItem
                  ? getEngineDisplayName(deletingItem)
                  : "Este cadastro"}
              </strong>{" "}
              será removido do cadastro. Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="gap-1.5 bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleting || !canDeleteEngines}
              onClick={(event) => {
                event.preventDefault();
                void handleDeleteEngine();
              }}
            >
              {deleting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              {deleting
                ? "Excluindo..."
                : deletingItem?.recordType === "other_tool"
                  ? "Excluir ferramenta"
                  : "Excluir motor"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Post History Drawer */}
      <ConversionPostDrawer
        isOpen={drawerEngine !== null}
        onClose={() => setDrawerEngine(null)}
        projectId={drawerEngine?.projectId || null}
        clientName={drawerEngine?.clientName || ""}
        ticketNumber={drawerEngine?.ticketNumber ?? undefined}
        queueStatus={drawerEngine?.queueStatus || "pending"}
        assignedToName={drawerEngine?.assignedToName}
      />
    </div>
  );
}
