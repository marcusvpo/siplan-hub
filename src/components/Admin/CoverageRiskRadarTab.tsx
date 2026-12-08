import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Palmtree, ShieldAlert, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { getOperationalSystemStyle } from "@/components/Operational/OperationalBadges";
import type { OperationalCollaborator } from "@/hooks/useOperationalMapping";
import type { Vacation } from "@/hooks/useVacations";
import type { OperationalSystemRow } from "@/integrations/supabase/types";
import {
  COVERAGE_RADAR_ROLE_COLUMNS,
  computeCoverageRiskMatrix,
  type CoverageCellData,
} from "@/utils/operational-stage-helpers";

interface CoverageRiskRadarTabProps {
  systems: OperationalSystemRow[];
  collaborators: OperationalCollaborator[];
  vacations: Vacation[];
}

function getCellTone(cell: CoverageCellData): string {
  if (!cell.applicable) {
    return "border-border/40 bg-muted/25 text-muted-foreground";
  }
  if (cell.risk === "critical") {
    return "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300";
  }
  if (cell.risk === "warning") {
    return "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300";
  }
  return "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
}

function CoverageCellBadge({ cell, roleLabel, systemName }: { cell: CoverageCellData; roleLabel: string; systemName: string }) {
  if (!cell.applicable) {
    return (
      <div className="inline-flex items-center justify-center rounded-md border border-border/40 bg-muted/25 px-2 py-1 text-[10px] font-medium text-muted-foreground">
        N/A (Legado)
      </div>
    );
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex w-full min-h-[2.25rem] flex-col items-center justify-center rounded-lg border px-2 py-1 text-center transition-all hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
            getCellTone(cell)
          )}
          title={`${systemName} · ${roleLabel}: ${cell.availableCount}/${cell.totalActive} disponíveis`}
        >
          <span className="text-xs font-extrabold leading-tight">
            {cell.availableCount}
            {cell.vacationConflicts.length > 0 ? `/${cell.totalActive}` : ""}
          </span>
          <span className="text-[9.5px] font-semibold leading-tight opacity-90">
            {cell.risk === "critical"
              ? "Crítico"
              : cell.vacationConflicts.length > 0
                ? `🌴 ${cell.vacationConflicts.length} férias`
                : cell.risk === "warning"
                  ? "Bus Factor 1"
                  : "Saudável"}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3 text-xs space-y-2" align="center">
        <div className="space-y-0.5 border-b pb-1.5">
          <p className="font-bold text-foreground">{systemName}</p>
          <p className="text-[11px] text-muted-foreground">
            {roleLabel} · {cell.availableCount} disponível(is) de {cell.totalActive} ativo(s)
          </p>
        </div>
        {cell.members.length === 0 ? (
          <p className="text-[11px] text-red-600 dark:text-red-400">
            Nenhum colaborador ativo mapeado para este papel neste sistema.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {cell.members.map((m) => (
              <li key={m.id} className="flex flex-col gap-0.5 rounded-md bg-muted/40 px-2 py-1">
                <span className="font-semibold text-foreground">{m.name}</span>
                {m.vacationLabel && (
                  <span className="text-[10px] font-medium text-amber-700 dark:text-amber-300">
                    🌴 {m.vacationLabel}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function CoverageRiskRadarTab({
  systems,
  collaborators,
  vacations,
}: CoverageRiskRadarTabProps) {
  const rows = useMemo(
    () => computeCoverageRiskMatrix(systems, collaborators, vacations),
    [systems, collaborators, vacations]
  );

  const summary = useMemo(() => {
    const criticalSystems = rows.filter((r) => r.hasCritical).length;
    const warningSystems = rows.filter((r) => !r.hasCritical && r.hasWarning).length;
    const vacationConflicts = rows.reduce((acc, r) => acc + r.vacationConflictCount, 0);
    const orionHealthy = rows.filter((r) => r.system.category === "orion" && !r.hasCritical).length;
    const orionTotal = rows.filter((r) => r.system.category === "orion").length;
    const legacyCovered = rows.filter((r) => r.system.category === "legacy" && !r.hasCritical).length;
    const legacyTotal = rows.filter((r) => r.system.category === "legacy").length;
    return { criticalSystems, warningSystems, vacationConflicts, orionHealthy, orionTotal, legacyCovered, legacyTotal };
  }, [rows]);

  return (
    <div className="space-y-4">
      {/* KPIs do Radar */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Card className={cn(summary.criticalSystems > 0 && "border-red-500/40 bg-red-500/[0.04]")}>
          <CardHeader className="p-3.5 pb-1">
            <CardDescription className="text-[11px] font-semibold flex items-center gap-1.5 text-red-600 dark:text-red-400">
              <ShieldAlert className="h-3.5 w-3.5" />
              Sistemas com Lacuna Crítica
            </CardDescription>
            <CardTitle className="text-2xl font-black">{summary.criticalSystems}</CardTitle>
          </CardHeader>
          <CardContent className="px-3.5 pb-3 text-[11px] text-muted-foreground">
            0 colaboradores disponíveis em papel-chave
          </CardContent>
        </Card>

        <Card className={cn(summary.warningSystems > 0 && "border-amber-500/40 bg-amber-500/[0.04]")}>
          <CardHeader className="p-3.5 pb-1">
            <CardDescription className="text-[11px] font-semibold flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              Atenção (Bus Factor 1)
            </CardDescription>
            <CardTitle className="text-2xl font-black">{summary.warningSystems}</CardTitle>
          </CardHeader>
          <CardContent className="px-3.5 pb-3 text-[11px] text-muted-foreground">
            Dependência de apenas 1 pessoa ativa
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-3.5 pb-1">
            <CardDescription className="text-[11px] font-semibold flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
              <Palmtree className="h-3.5 w-3.5" />
              Férias nos Próximos 30d
            </CardDescription>
            <CardTitle className="text-2xl font-black">{summary.vacationConflicts}</CardTitle>
          </CardHeader>
          <CardContent className="px-3.5 pb-3 text-[11px] text-muted-foreground">
            Alocações impactadas por descanso agendado
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="p-3.5 pb-1">
            <CardDescription className="text-[11px] font-semibold flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Cobertura Orion / Legados
            </CardDescription>
            <CardTitle className="text-2xl font-black">
              {summary.orionHealthy}/{summary.orionTotal}{" "}
              <span className="text-sm font-semibold text-muted-foreground">
                · {summary.legacyCovered}/{summary.legacyTotal}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-3.5 pb-3 text-[11px] text-muted-foreground">
            Orion sem lacunas · Legados com SD/Líder
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-primary" />
            Mapa de Calor de Cobertura & Bus Factor (Sistemas × Papéis × Férias)
          </CardTitle>
          <CardDescription>
            Clique em qualquer célula para inspecionar os colaboradores ativos e férias programadas nos próximos 30 dias. Sistemas Legados não exigem Implantador ou Pós-Implantação.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Mobile (< md): Cards empilhados sem rolagem lateral */}
          <div className="space-y-3 md:hidden">
            {rows.map((row) => {
              const style = getOperationalSystemStyle(row.system.name);
              return (
                <div
                  key={row.system.id}
                  className={cn(
                    "rounded-xl border p-3 space-y-2.5",
                    row.hasCritical ? "border-red-500/40 bg-red-500/[0.03]" : "bg-card"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", style.dotClass)} />
                      <span className="font-bold text-sm truncate">{row.system.name}</span>
                      <Badge variant="outline" className="text-[10px]">
                        {row.system.category === "orion" ? "Orion" : "Legado"}
                      </Badge>
                    </div>
                    {row.hasCritical ? (
                      <Badge variant="destructive" className="text-[10px]">Crítico</Badge>
                    ) : row.hasWarning ? (
                      <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[10px]">
                        Atenção
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px]">
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        OK
                      </Badge>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {COVERAGE_RADAR_ROLE_COLUMNS.map((col) => (
                      <div key={col.slug} className="space-y-1">
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {col.label}
                        </span>
                        <CoverageCellBadge
                          cell={row.cells[col.slug]}
                          roleLabel={col.label}
                          systemName={row.system.name}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop (>= md): Matriz completa */}
          <div className="hidden md:block overflow-x-auto rounded-lg border">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b bg-muted/40 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <th className="px-3.5 py-2.5 min-w-[180px]">Sistema</th>
                  {COVERAGE_RADAR_ROLE_COLUMNS.map((col) => (
                    <th key={col.slug} className="px-2.5 py-2.5 text-center min-w-[125px]">
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {rows.map((row) => {
                  const style = getOperationalSystemStyle(row.system.name);
                  return (
                    <tr
                      key={row.system.id}
                      className={cn(
                        "transition-colors hover:bg-muted/20",
                        row.hasCritical && "bg-red-500/[0.02]"
                      )}
                    >
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", style.dotClass)} />
                          <div className="min-w-0">
                            <p className="font-bold text-foreground truncate">{row.system.name}</p>
                            <p className="text-[10px] text-muted-foreground">
                              {row.system.category === "orion" ? "Linha Orion" : "Sistema Legado"}
                            </p>
                          </div>
                        </div>
                      </td>
                      {COVERAGE_RADAR_ROLE_COLUMNS.map((col) => (
                        <td key={col.slug} className="px-2 py-2 text-center align-middle">
                          <CoverageCellBadge
                            cell={row.cells[col.slug]}
                            roleLabel={col.label}
                            systemName={row.system.name}
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
