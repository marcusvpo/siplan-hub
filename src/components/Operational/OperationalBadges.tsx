import { Crown, Headset, Layers, ShieldCheck, Sparkles, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import type { OperationalRoleRow, OperationalSystemRow } from "@/integrations/supabase/types";

export interface SystemVisualStyle {
  softClass: string;
  solidClass: string;
  dotClass: string;
  ringClass: string;
  familyLabel?: string;
}

/**
 * Paleta canônica oficial do Siplan HUB (alinhada 100% com CalendarGrid / CalendarLegend):
 * - Orion TN  = Vermelho / Bordô Siplan (#d3123f -> #be123c, borda #881337)
 * - Orion PRO = Azul (blue-600 -> blue-700)
 * - Orion REG = Verde Esmeralda (emerald-600 -> emerald-700)
 * - Legados   = Grafite/Slate diferenciado por família (Siplan / CM / Global)
 */
export function getOperationalSystemStyle(
  system: Pick<OperationalSystemRow, "name" | "category" | "family" | "color_key"> | string,
): SystemVisualStyle {
  const key =
    typeof system === "string"
      ? system.toLowerCase().trim()
      : (system.color_key || system.name || "").toLowerCase().trim();
  const name = typeof system === "string" ? system.toLowerCase() : system.name.toLowerCase();
  const category = typeof system === "string" ? (name.includes("orion") ? "orion" : "legacy") : system.category;
  const family = typeof system === "string" ? undefined : system.family;

  if (key === "orion_tn" || (name.includes("orion") && (name.includes("tn") || name.includes("notas")))) {
    return {
      softClass:
        "bg-rose-50 text-[#9f1239] border-[#d3123f]/35 dark:bg-rose-950/55 dark:text-rose-200 dark:border-rose-700/70",
      solidClass:
        "bg-gradient-to-r from-[#d3123f] to-[#be123c] text-white border-[#881337]",
      dotClass: "bg-[#d3123f]",
      ringClass: "ring-[#d3123f]/35",
      familyLabel: "Orion",
    };
  }

  if (key === "orion_pro" || (name.includes("orion") && (name.includes("pro") || name.includes("protesto")))) {
    return {
      softClass:
        "bg-blue-50 text-blue-900 border-blue-300 dark:bg-blue-950/55 dark:text-blue-200 dark:border-blue-800",
      solidClass: "bg-gradient-to-r from-blue-600 to-blue-700 text-white border-blue-900",
      dotClass: "bg-blue-600",
      ringClass: "ring-blue-500/35",
      familyLabel: "Orion",
    };
  }

  if (key === "orion_reg" || (name.includes("orion") && (name.includes("reg") || name.includes("registro")))) {
    return {
      softClass:
        "bg-emerald-50 text-emerald-900 border-emerald-300 dark:bg-emerald-950/55 dark:text-emerald-200 dark:border-emerald-800",
      solidClass:
        "bg-gradient-to-r from-emerald-600 to-emerald-700 text-white border-emerald-900",
      dotClass: "bg-emerald-600",
      ringClass: "ring-emerald-500/35",
      familyLabel: "Orion",
    };
  }

  if (category === "orion") {
    return {
      softClass:
        "bg-indigo-50 text-indigo-900 border-indigo-300 dark:bg-indigo-950/55 dark:text-indigo-200 dark:border-indigo-800",
      solidClass: "bg-gradient-to-r from-indigo-600 to-indigo-700 text-white border-indigo-900",
      dotClass: "bg-indigo-600",
      ringClass: "ring-indigo-500/35",
      familyLabel: family || "Orion",
    };
  }

  // Sistemas Legados: estilo grafite/neutro diferenciado para nunca confundir com Orion
  const famLower = (family || "").toLowerCase();
  if (famLower.includes("control") || key === "legacy_cm") {
    return {
      softClass:
        "bg-zinc-100/90 text-zinc-800 border-zinc-300 dark:bg-zinc-800/75 dark:text-zinc-200 dark:border-zinc-700",
      solidClass: "bg-zinc-700 text-white border-zinc-900",
      dotClass: "bg-zinc-500",
      ringClass: "ring-zinc-400/30",
      familyLabel: "CM",
    };
  }

  if (famLower.includes("global") || key === "legacy_global") {
    return {
      softClass:
        "bg-stone-100/90 text-stone-800 border-stone-300 dark:bg-stone-800/75 dark:text-stone-200 dark:border-stone-700",
      solidClass: "bg-stone-700 text-white border-stone-900",
      dotClass: "bg-stone-500",
      ringClass: "ring-stone-400/30",
      familyLabel: "Global",
    };
  }

  return {
    softClass:
      "bg-slate-100/90 text-slate-800 border-slate-300 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-700",
    solidClass: "bg-slate-700 text-white border-slate-900",
    dotClass: "bg-slate-500",
    ringClass: "ring-slate-400/30",
    familyLabel: family || "Legado",
  };
}

const ROLE_BADGE_COLORS: Record<string, string> = {
  amber:
    "bg-amber-500/12 text-amber-800 border-amber-500/35 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700/70",
  violet:
    "bg-violet-500/12 text-violet-800 border-violet-500/35 dark:bg-violet-950/60 dark:text-violet-200 dark:border-violet-700/70",
  sky: "bg-sky-500/12 text-sky-800 border-sky-500/35 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-700/70",
  rose: "bg-rose-500/12 text-[#9f1239] border-[#d3123f]/35 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-700/70",
  emerald:
    "bg-emerald-500/12 text-emerald-800 border-emerald-500/35 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700/70",
  teal: "bg-teal-500/12 text-teal-800 border-teal-500/35 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-700/70",
  indigo:
    "bg-indigo-500/12 text-indigo-800 border-indigo-500/35 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-700/70",
  blue: "bg-blue-500/12 text-blue-800 border-blue-500/35 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-700/70",
  pink: "bg-pink-500/12 text-pink-800 border-pink-500/35 dark:bg-pink-950/60 dark:text-pink-200 dark:border-pink-700/70",
  cyan: "bg-cyan-500/12 text-cyan-800 border-cyan-500/35 dark:bg-cyan-950/60 dark:text-cyan-200 dark:border-cyan-700/70",
  purple:
    "bg-purple-500/12 text-purple-800 border-purple-500/35 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-700/70",
  orange:
    "bg-orange-500/12 text-orange-800 border-orange-500/35 dark:bg-orange-950/60 dark:text-orange-200 dark:border-orange-700/70",
  lime: "bg-lime-500/12 text-lime-800 border-lime-500/35 dark:bg-lime-950/60 dark:text-lime-200 dark:border-lime-700/70",
  slate:
    "bg-slate-500/12 text-slate-700 border-slate-500/30 dark:bg-slate-800/70 dark:text-slate-200 dark:border-slate-700",
};

export function OperationalSystemBadge({
  system,
  variant = "soft",
  size = "sm",
  showLegacyPrefix = true,
  className,
}: {
  system: Pick<OperationalSystemRow, "name" | "category" | "family" | "color_key">;
  variant?: "soft" | "solid";
  size?: "xs" | "sm";
  showLegacyPrefix?: boolean;
  className?: string;
}) {
  const style = getOperationalSystemStyle(system);
  const isLegacy = system.category === "legacy";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border font-semibold whitespace-nowrap transition-colors",
        size === "xs" ? "px-1.5 py-0.5 text-[10px] leading-tight" : "px-2 py-0.5 text-xs",
        variant === "solid" ? style.solidClass : style.softClass,
        className,
      )}
    >
      <span
        className={cn(
          "rounded-full shrink-0",
          size === "xs" ? "h-1.5 w-1.5" : "h-2 w-2",
          variant === "solid" ? "bg-white/90" : style.dotClass,
        )}
      />
      <span>{system.name}</span>
      {isLegacy && showLegacyPrefix && (
        <span className="rounded bg-black/5 dark:bg-white/10 px-1 py-px text-[9px] font-medium uppercase tracking-wider opacity-80">
          Legado
        </span>
      )}
    </span>
  );
}

export function OperationalRoleBadge({
  role,
  size = "sm",
  className,
}: {
  role: Pick<OperationalRoleRow, "name" | "slug" | "badge_color" | "is_leadership">;
  size?: "xs" | "sm";
  className?: string;
}) {
  const colorClass = ROLE_BADGE_COLORS[role.badge_color] || ROLE_BADGE_COLORS.slate;
  const isPos = role.slug === "pos_implantacao";
  const isSd = role.slug === "analista_sd";
  const isLeadership = role.is_leadership;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border font-medium whitespace-nowrap",
        size === "xs" ? "px-1.5 py-0.5 text-[10px] leading-tight" : "px-2 py-0.5 text-xs",
        colorClass,
        className,
      )}
    >
      {isLeadership ? (
        <Crown className={size === "xs" ? "h-2.5 w-2.5 shrink-0" : "h-3 w-3 shrink-0"} />
      ) : isPos ? (
        <Sparkles className={size === "xs" ? "h-2.5 w-2.5 shrink-0" : "h-3 w-3 shrink-0"} />
      ) : isSd ? (
        <Headset className={size === "xs" ? "h-2.5 w-2.5 shrink-0" : "h-3 w-3 shrink-0"} />
      ) : (
        <ShieldCheck className={size === "xs" ? "h-2.5 w-2.5 shrink-0 opacity-75" : "h-3 w-3 shrink-0 opacity-75"} />
      )}
      <span>{role.name}</span>
    </span>
  );
}

export function OperationalTeamBadge({
  label,
  isPrimary = false,
  size = "sm",
  className,
}: {
  label: string;
  isPrimary?: boolean;
  size?: "xs" | "sm";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border whitespace-nowrap",
        size === "xs" ? "px-1.5 py-0.5 text-[10px] leading-tight" : "px-2 py-0.5 text-xs",
        isPrimary
          ? "bg-primary/10 text-primary border-primary/25 font-semibold"
          : "bg-muted/70 text-muted-foreground border-border font-medium",
        className,
      )}
    >
      <Users className={size === "xs" ? "h-2.5 w-2.5 shrink-0" : "h-3 w-3 shrink-0"} />
      <span>{label}</span>
    </span>
  );
}

export function SystemColorDot({
  system,
  className,
}: {
  system: Pick<OperationalSystemRow, "name" | "category" | "family" | "color_key">;
  className?: string;
}) {
  const style = getOperationalSystemStyle(system);
  return (
    <span
      title={system.name}
      className={cn("inline-block h-2.5 w-2.5 rounded-full ring-2 ring-background shrink-0", style.dotClass, className)}
    />
  );
}

export function EmptyMappingBadge({ label = "Pendente" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-dashed border-amber-400/60 bg-amber-50/70 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/35 dark:text-amber-300 dark:border-amber-700/60">
      <Layers className="h-3 w-3 shrink-0" />
      {label}
    </span>
  );
}
