import { LogOut, Search, UserCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SidebarDomain } from "@/constants/sidebarNavigation";
import type { OperationalSystemRow } from "@/integrations/supabase/types";
import { SystemColorDot } from "@/components/Operational/OperationalBadges";
import { SidebarMonogram } from "./SidebarBrandMark";
import { SidebarNavList } from "./SidebarNavList";

interface SidebarMobileDrawerProps {
  visibleDomains: SidebarDomain[];
  activeDomain: SidebarDomain;
  onSelectDomain: (domainId: string) => void;
  pathname: string;
  closedGroups: Set<string>;
  onToggleGroup: (groupId: string) => void;
  onCloseMobile: () => void;
  onOpenCommandPalette: () => void;
  onOpenProfile: () => void;
  onSignOut: () => void;
  sidebarName: string;
  sidebarInitials: string;
  primaryRoleLabel: string;
  orionList: OperationalSystemRow[];
  legacyCount: number;
}

export function SidebarMobileDrawer({
  visibleDomains,
  activeDomain,
  onSelectDomain,
  pathname,
  closedGroups,
  onToggleGroup,
  onCloseMobile,
  onOpenCommandPalette,
  onOpenProfile,
  onSignOut,
  sidebarName,
  sidebarInitials,
  primaryRoleLabel,
  orionList,
  legacyCount,
}: SidebarMobileDrawerProps) {
  const accentVars = {
    "--dom-accent": `var(--nav-accent-${activeDomain.accent})`,
    "--dom-tint": `var(--nav-tint-${activeDomain.accent})`,
  } as React.CSSProperties;

  return (
    <div
      style={accentVars}
      className="flex h-full w-full flex-col bg-[var(--nav-panel-bg)] pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-foreground"
    >
      {/* Header com botão X visível (>=44px touch target) */}
      <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-[var(--nav-panel-border)] px-3">
        <div className="flex items-center gap-2">
          <SidebarMonogram size="sm" />
          <span className="text-sm font-black tracking-tight text-primary">SIPLAN HUB</span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Fechar menu"
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--nav-menu-text)] transition-colors hover:bg-[var(--nav-panel-hover)]"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Busca rápida mobile */}
      <div className="shrink-0 px-3 pt-2.5">
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onOpenCommandPalette();
          }}
          className="flex h-10 w-full items-center gap-2 rounded-lg border border-[var(--nav-panel-border)] bg-background/70 px-3 text-xs text-[var(--nav-cat-text)]"
        >
          <Search className="h-4 w-4 shrink-0" />
          <span>Buscar tela ou módulo...</span>
        </button>
      </div>

      {/* Chips horizontais de Macro-Domínios */}
      <div
        role="tablist"
        aria-label="Macro-domínios"
        className="scrollbar-none flex shrink-0 gap-1.5 overflow-x-auto border-b border-[var(--nav-panel-border)] px-3 py-2.5"
      >
        {visibleDomains.map((domain) => {
          const Icon = domain.icon;
          const isSelected = domain.id === activeDomain.id;
          return (
            <button
              key={domain.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectDomain(domain.id)}
              className={cn(
                "inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
                isSelected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-[var(--nav-sub-text)] hover:text-[var(--nav-menu-text)]",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{domain.shortTitle}</span>
            </button>
          );
        })}
      </div>

      {/* Lista de navegação do domínio ativo */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5">
        <SidebarNavList
          domain={activeDomain}
          pathname={pathname}
          closedGroups={closedGroups}
          onToggleGroup={onToggleGroup}
          hidePin
          onNavigate={onCloseMobile}
        />
      </div>

      {/* Rodapé único do colaborador */}
      <div className="flex h-[58px] shrink-0 items-center gap-2 border-t border-[var(--nav-panel-border)] px-3">
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onOpenProfile();
          }}
          className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1.5 text-left transition-colors hover:bg-[var(--nav-panel-hover)]"
        >
          <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#d3123f] to-[#f43f5e] text-xs font-bold text-white">
            {sidebarInitials || <UserCircle className="h-4 w-4" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-bold text-[var(--nav-menu-text)]">
              {sidebarName}
            </span>
            <span className="mt-0.5 flex items-center gap-1.5">
              <span className="truncate text-[10.5px] text-[var(--nav-cat-text)]">
                {primaryRoleLabel}
              </span>
              {(orionList.length > 0 || legacyCount > 0) && (
                <span className="inline-flex shrink-0 items-center gap-1">
                  {orionList.slice(0, 3).map((sys) => (
                    <SystemColorDot key={sys.id} system={sys} className="h-2 w-2 ring-0" />
                  ))}
                  {legacyCount > 0 && (
                    <span className="text-[9px] font-bold text-[var(--nav-cat-text)]">
                      +{legacyCount}L
                    </span>
                  )}
                </span>
              )}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={onSignOut}
          title="Sair"
          aria-label="Sair"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-destructive transition-colors hover:bg-destructive/10"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
