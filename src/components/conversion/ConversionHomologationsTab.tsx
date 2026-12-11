import { useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EllevoTicketLink } from "@/components/EllevoTicketLink";
import {
  Send,
  Eye,
  Clock,
  AlertTriangle,
  CheckCircle2,
  UserCheck,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { ConversionQueueItem } from "@/hooks/useConversionQueue";
import {
  formatConversionPersonName,
  formatDateOnlyPtBr,
  getConversionQueueStatusMeta,
  isProjectClosedWithActiveConversion,
} from "@/utils/conversion-queue-status";
import { cn } from "@/lib/utils";

interface ConversionHomologationsTabProps {
  items: ConversionQueueItem[];
  canWrite: boolean;
  onOpenDetails: (item: ConversionQueueItem) => void;
  onResendRound: (item: ConversionQueueItem) => void;
}

export function ConversionHomologationsTab({
  items,
  canWrite,
  onOpenDetails,
  onResendRound,
}: ConversionHomologationsTabProps) {
  const sorted = useMemo(() => {
    const order: Record<string, number> = {
      homologation_issues: 0,
      awaiting_homologation: 1,
      homologation: 2,
      approved: 3,
      done: 4,
    };
    return [...items].sort((a, b) => {
      const diff = (order[a.queueStatus] ?? 9) - (order[b.queueStatus] ?? 9);
      if (diff !== 0) return diff;
      const tA = a.homologationSentAt?.getTime() || a.sentAt.getTime();
      const tB = b.homologationSentAt?.getTime() || b.sentAt.getTime();
      return tB - tA;
    });
  }, [items]);

  if (sorted.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <CheckCircle2 className="mb-2 h-10 w-10 text-muted-foreground/30" />
          <p className="text-sm text-muted-foreground">
            Nenhum projeto em homologação ou com histórico de homologação no momento.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-2.5 pb-4">
      {sorted.map((item) => {
        const meta = getConversionQueueStatusMeta(
          item.queueStatus,
          item.homologationStatus,
        );
        const canResend =
          canWrite &&
          (item.queueStatus === "homologation_issues" ||
            item.homologationStatus === "partially_approved");
        const closedWithActive = isProjectClosedWithActiveConversion(
          item.projectGlobalStatus,
          item.projectConversionStatus,
          item.queueStatus,
        );
        const sentRef = item.homologationSentAt || item.sentAt;

        return (
          <Card
            key={item.id}
            className={cn(
              "min-w-0 overflow-hidden border-l-4 transition-shadow hover:shadow-md",
              meta.borderClass,
            )}
          >
            <CardContent className="flex min-w-0 flex-col justify-between gap-3 p-3 sm:p-4 md:flex-row md:items-center">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className={cn("text-[11px]", meta.badgeClass)}>
                    {meta.label}
                  </Badge>
                  {item.currentRoundNumber ? (
                    <Badge variant="secondary" className="text-[11px]">
                      Rodada #{item.currentRoundNumber}
                    </Badge>
                  ) : null}
                  {item.lastHomologationScope && (
                    <Badge variant="outline" className="text-[11px]">
                      {item.lastHomologationScope}
                    </Badge>
                  )}
                  {closedWithActive && (
                    <Badge
                      variant="outline"
                      className="border-amber-300 bg-amber-50 text-[11px] text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                    >
                      Projeto Finalizado · Conversão Ativa
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="break-words text-sm font-bold text-foreground sm:text-base">
                    {item.clientName}
                  </h3>
                  {item.ticketNumber && (
                    <EllevoTicketLink
                      ticketNumber={item.ticketNumber}
                      showIcon={false}
                      className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs"
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {item.systemType && <span>{item.systemType}</span>}
                  {item.legacySystem && <span>Origem: {item.legacySystem}</span>}
                  <span className="inline-flex items-center gap-1">
                    <UserCheck className="h-3 w-3" />
                    Implantador:{" "}
                    <strong>
                      {formatConversionPersonName(item.homologationAnalystName) || "Fila Geral"}
                    </strong>
                  </span>
                  {item.assignedToName && (
                    <span>
                      Conversão:{" "}
                      <strong>{formatConversionPersonName(item.assignedToName)}</strong>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    Enviado{" "}
                    {formatDistanceToNow(sentRef, {
                      addSuffix: true,
                      locale: ptBR,
                    })}
                  </span>
                  {item.deploymentDate && (
                    <span>
                      Prev. Implantação:{" "}
                      <strong>{formatDateOnlyPtBr(item.deploymentDate)}</strong>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 md:shrink-0">
                {canResend && (
                  <Button
                    type="button"
                    size="sm"
                    className="h-10 gap-1.5 bg-indigo-600 text-xs text-white hover:bg-indigo-700 sm:h-9"
                    onClick={() => onResendRound(item)}
                  >
                    <Send className="h-3.5 w-3.5" />
                    Retomar / Reenviar Rodada #{(item.currentRoundNumber || 0) + 1}
                  </Button>
                )}
                {item.queueStatus === "homologation_issues" && !canWrite && (
                  <Badge
                    variant="outline"
                    className="gap-1 border-red-200 bg-red-50 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300"
                  >
                    <AlertTriangle className="h-3 w-3" />
                    Aguardando Conversão
                  </Badge>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10 gap-1.5 text-xs sm:h-9"
                  onClick={() => onOpenDetails(item)}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Detalhes
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
