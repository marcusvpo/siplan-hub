import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Shield,
  UserCircle,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "@/hooks/use-theme";
import { usePermissions } from "@/hooks/usePermissions";
import { useCopilot } from "@/hooks/useCopilot";
import { useMyOperationalProfile } from "@/hooks/useOperationalMapping";
import { Sidebar as ShadcnSidebar, useSidebar } from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { SystemColorDot } from "@/components/Operational/OperationalBadges";
import { cn } from "@/lib/utils";
import {
  countDomainItems,
  findActiveDomainId,
  flattenVisibleItems,
  resolveVisibleNavigation,
  type SidebarDomain,
} from "@/constants/sidebarNavigation";
import { UserProfileDrawer } from "./UserProfileDrawer";
import { SidebarMonogram, SidebarWordmark } from "./Sidebar/SidebarBrandMark";
import { SidebarNavList } from "./Sidebar/SidebarNavList";
import { SidebarFlyout } from "./Sidebar/SidebarFlyout";
import { SidebarCommandPalette } from "./Sidebar/SidebarCommandPalette";
import { SidebarMobileDrawer } from "./Sidebar/SidebarMobileDrawer";

const PIN_STORAGE_PREFIX = "siplan-sidebar-pins:";

function loadPinnedPaths(userId?: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(`${PIN_STORAGE_PREFIX}${userId ?? "anon"}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export function AppSidebar() {
  const { state, toggleSidebar, setOpenMobile, isMobile } = useSidebar();
  const collapsed = state === "collapsed";
  const location = useLocation();
  const navigate = useNavigate();
  const { user, fullName, team, role, signOut } = useAuth();
  const { data: myOpProfile } = useMyOperationalProfile();
  const { theme } = useTheme();
  const { hasAccess: hasCopilotAccess } = useCopilot();
  const { hasPermission, canManageUsers } = usePermissions();

  const canAccessAdmin =
    role === "admin" || hasPermission("admin_panel", "view") || canManageUsers;

  const visibleDomains = useMemo(
    () =>
      resolveVisibleNavigation({
        hasPermission,
        hasCopilotAccess,
        canAccessAdmin,
      }),
    [hasPermission, hasCopilotAccess, canAccessAdmin],
  );

  const visibleItems = useMemo(
    () => flattenVisibleItems(visibleDomains),
    [visibleDomains],
  );

  const mainDomains = useMemo(
    () => visibleDomains.filter((domain) => !domain.isAdminDomain),
    [visibleDomains],
  );

  const adminDomain = useMemo(
    () => visibleDomains.find((domain) => domain.isAdminDomain) ?? null,
    [visibleDomains],
  );

  const [activeDomainId, setActiveDomainId] = useState<string>(() =>
    findActiveDomainId(location.pathname, visibleDomains),
  );
  const [closedGroups, setClosedGroups] = useState<Set<string>>(() => new Set());
  const [pinnedPaths, setPinnedPaths] = useState<string[]>(() =>
    loadPinnedPaths(user?.id),
  );
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [footerHovered, setFooterHovered] = useState(false);

  // Flyout state (collapsed desktop mode)
  const [flyout, setFlyout] = useState<{
    domain: SidebarDomain;
    rect: DOMRect;
  } | null>(null);
  const flyoutTimerRef = useRef<number | null>(null);

  // Sliding active indicator refs
  const railNavRef = useRef<HTMLDivElement>(null);
  const [indicatorStyle, setIndicatorStyle] = useState<{
    top: number;
    opacity: number;
    color: string;
  }>({ top: 0, opacity: 0, color: "var(--nav-active-bar)" });

  // Sync pinned paths when user changes
  useEffect(() => {
    setPinnedPaths(loadPinnedPaths(user?.id));
  }, [user?.id]);

  // Sync active domain when route changes
  useEffect(() => {
    const matchedDomain = findActiveDomainId(location.pathname, visibleDomains);
    setActiveDomainId(matchedDomain);
    if (isMobile) {
      setOpenMobile(false);
    }
    setFlyout(null);
  }, [location.pathname, visibleDomains, isMobile, setOpenMobile]);

  // Global Ctrl+K / Cmd+K and custom header trigger
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCmdOpen((prev) => !prev);
      }
      if (event.key === "Escape") {
        setFlyout(null);
      }
    };
    const onOpenCmd = () => setCmdOpen(true);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("siplan:open-command-palette", onOpenCmd);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("siplan:open-command-palette", onOpenCmd);
    };
  }, []);

  // Cleanup flyout timer
  useEffect(() => {
    return () => {
      if (flyoutTimerRef.current) window.clearTimeout(flyoutTimerRef.current);
    };
  }, []);

  const activeDomain = useMemo(() => {
    return (
      visibleDomains.find((domain) => domain.id === activeDomainId) ??
      visibleDomains[0]
    );
  }, [visibleDomains, activeDomainId]);

  // Update sliding rail indicator position
  useLayoutEffect(() => {
    const container = railNavRef.current;
    if (!container) return;
    const activeButton = container.querySelector<HTMLButtonElement>(
      `[data-rail-domain="${activeDomain?.id ?? ""}"]`,
    );
    if (!activeButton || activeDomain?.isAdminDomain) {
      setIndicatorStyle((prev) => ({ ...prev, opacity: 0 }));
      return;
    }
    const y = activeButton.offsetTop + (activeButton.offsetHeight - 20) / 2;
    setIndicatorStyle({
      top: y,
      opacity: 1,
      color: `var(--nav-accent-${activeDomain.accent})`,
    });
  }, [activeDomain, mainDomains.length, collapsed]);

  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);

  const toggleGroup = useCallback((groupId: string) => {
    setClosedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }, []);

  const togglePin = useCallback(
    (path: string) => {
      setPinnedPaths((prev) => {
        const exists = prev.includes(path);
        const next = exists ? prev.filter((p) => p !== path) : [path, ...prev];
        try {
          window.localStorage.setItem(
            `${PIN_STORAGE_PREFIX}${user?.id ?? "anon"}`,
            JSON.stringify(next),
          );
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    },
    [user?.id],
  );

  const pinnedSet = useMemo(() => new Set(pinnedPaths), [pinnedPaths]);
  const pinnedItems = useMemo(() => {
    const byPath = new Map(visibleItems.map((item) => [item.path, item]));
    return pinnedPaths
      .map((path) => byPath.get(path))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [pinnedPaths, visibleItems]);

  const openFlyout = useCallback((domain: SidebarDomain, el: HTMLElement) => {
    if (flyoutTimerRef.current) window.clearTimeout(flyoutTimerRef.current);
    setFlyout({ domain, rect: el.getBoundingClientRect() });
  }, []);

  const scheduleCloseFlyout = useCallback(() => {
    if (flyoutTimerRef.current) window.clearTimeout(flyoutTimerRef.current);
    flyoutTimerRef.current = window.setTimeout(() => setFlyout(null), 200);
  }, []);

  const cancelCloseFlyout = useCallback(() => {
    if (flyoutTimerRef.current) window.clearTimeout(flyoutTimerRef.current);
  }, []);

  // Identity data for unified footer
  const sidebarName =
    fullName?.trim() ||
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split("@")[0] ||
    "Perfil";
  const sidebarInitials = sidebarName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const primaryRoleLabel =
    myOpProfile?.roles?.[0]?.name ||
    (team === "implementation" ? "Implantação BKO" : team || "Colaborador");
  const orionList = myOpProfile?.orionSystems ?? [];
  const legacyCount = myOpProfile?.legacySystems?.length ?? 0;

  if (!activeDomain) {
    return null;
  }

  const DomainHeaderIcon = activeDomain.icon;
  const domainAccentVars = {
    "--dom-accent": `var(--nav-accent-${activeDomain.accent})`,
    "--dom-tint": `var(--nav-tint-${activeDomain.accent})`,
  } as React.CSSProperties;

  return (
    <>
      <ShadcnSidebar
        collapsible="icon"
        className="border-r border-[var(--nav-panel-border)] bg-transparent shadow-none"
      >
        {isMobile ? (
          <SidebarMobileDrawer
            visibleDomains={visibleDomains}
            activeDomain={activeDomain}
            onSelectDomain={setActiveDomainId}
            pathname={location.pathname}
            closedGroups={closedGroups}
            onToggleGroup={toggleGroup}
            onCloseMobile={() => setOpenMobile(false)}
            onOpenCommandPalette={() => setCmdOpen(true)}
            onOpenProfile={() => setIsProfileOpen(true)}
            onSignOut={() => signOut()}
            sidebarName={sidebarName}
            sidebarInitials={sidebarInitials}
            primaryRoleLabel={primaryRoleLabel}
            orionList={orionList}
            legacyCount={legacyCount}
          />
        ) : (
          <div
            data-testid="sidebar-dual-rail"
            className="flex h-full w-full overflow-hidden bg-[var(--nav-panel-bg)]"
          >
            {/* PRIMARY RAIL (52px fixed) */}
            <nav
              aria-label="Macro-domínios"
              className="relative z-10 flex h-full w-[52px] shrink-0 flex-col items-center border-r border-[var(--nav-rail-border)] bg-[var(--nav-rail-bg)]"
            >
              {/* Top Monogram Slot */}
              <div className="flex h-[52px] w-full shrink-0 items-center justify-center border-b border-[var(--nav-rail-border)]">
                <Link to="/" title="Siplan HUB — Início" aria-label="Ir para Início">
                  <SidebarMonogram />
                </Link>
              </div>

              {/* Domain Icons with Sliding Active Indicator */}
              <div
                ref={railNavRef}
                className="scrollbar-none relative flex w-full flex-1 flex-col items-center gap-1 overflow-y-auto py-2.5"
              >
                <span
                  aria-hidden="true"
                  style={{
                    transform: `translateY(${indicatorStyle.top}px)`,
                    opacity: indicatorStyle.opacity,
                    backgroundColor: indicatorStyle.color,
                  }}
                  className="pointer-events-none absolute left-0 top-0 h-5 w-[3px] rounded-r transition-[transform,opacity,background-color] duration-200 ease-out"
                />

                {mainDomains.map((domain) => {
                  const Icon = domain.icon;
                  const isSelected = domain.id === activeDomain.id;
                  const btn = (
                    <button
                      key={domain.id}
                      type="button"
                      data-rail-domain={domain.id}
                      aria-label={domain.title}
                      aria-current={isSelected ? "true" : undefined}
                      onClick={(event) => {
                        setActiveDomainId(domain.id);
                        if (collapsed) {
                          openFlyout(domain, event.currentTarget);
                        } else {
                          setFlyout(null);
                        }
                      }}
                      onMouseEnter={(event) => {
                        if (collapsed) openFlyout(domain, event.currentTarget);
                      }}
                      onMouseLeave={() => {
                        if (collapsed) scheduleCloseFlyout();
                      }}
                      style={
                        isSelected
                          ? {
                              color: `var(--nav-accent-${domain.accent})`,
                              backgroundColor: "var(--nav-rail-active-bg)",
                              boxShadow: "var(--nav-rail-active-shadow)",
                            }
                          : undefined
                      }
                      className={cn(
                        "relative flex h-9 w-9 items-center justify-center rounded-[9px] text-[var(--nav-rail-icon)] transition-colors duration-150 hover:bg-[var(--nav-rail-hover-bg)] hover:text-[var(--nav-rail-hover-icon)]",
                        isSelected && "font-semibold",
                      )}
                    >
                      <Icon className="h-[18px] w-[18px]" />
                    </button>
                  );

                  if (collapsed) return btn;

                  return (
                    <Tooltip key={domain.id}>
                      <TooltipTrigger asChild>{btn}</TooltipTrigger>
                      <TooltipContent side="right" className="text-xs font-semibold">
                        {domain.title}
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>

              {/* Rail Utilities (Search, Admin, Expand when collapsed) */}
              <div className="flex w-full shrink-0 flex-col items-center gap-1 border-t border-[var(--nav-rail-border)] py-1.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setCmdOpen(true)}
                      aria-label="Busca rápida (Ctrl+K)"
                      className="flex h-9 w-9 items-center justify-center rounded-[9px] text-[var(--nav-rail-icon)] transition-colors hover:bg-[var(--nav-rail-hover-bg)] hover:text-[var(--nav-rail-hover-icon)]"
                    >
                      <Search className="h-[15px] w-[15px]" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="text-xs font-semibold">
                    Busca rápida (Ctrl+K)
                  </TooltipContent>
                </Tooltip>

                {adminDomain && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        data-rail-domain="admin"
                        aria-label="Administração"
                        aria-current={activeDomain.id === "admin" ? "true" : undefined}
                        onClick={(event) => {
                          setActiveDomainId("admin");
                          if (collapsed) {
                            openFlyout(adminDomain, event.currentTarget);
                          } else {
                            setFlyout(null);
                          }
                        }}
                        onMouseEnter={(event) => {
                          if (collapsed) openFlyout(adminDomain, event.currentTarget);
                        }}
                        onMouseLeave={() => {
                          if (collapsed) scheduleCloseFlyout();
                        }}
                        style={
                          activeDomain.id === "admin"
                            ? {
                                color: "var(--nav-accent-slate)",
                                backgroundColor: "var(--nav-rail-active-bg)",
                                boxShadow: "var(--nav-rail-active-shadow)",
                              }
                            : undefined
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-[9px] text-[var(--nav-rail-icon)] transition-colors hover:bg-[var(--nav-rail-hover-bg)] hover:text-[var(--nav-rail-hover-icon)]"
                      >
                        <Shield className="h-[15px] w-[15px]" />
                      </button>
                    </TooltipTrigger>
                    {!collapsed && (
                      <TooltipContent side="right" className="text-xs font-semibold">
                        Administração
                      </TooltipContent>
                    )}
                  </Tooltip>
                )}

                {collapsed && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={toggleSidebar}
                        aria-label="Expandir painel lateral"
                        className="flex h-9 w-9 items-center justify-center rounded-[9px] text-[var(--nav-rail-icon)] transition-colors hover:bg-[var(--nav-rail-hover-bg)] hover:text-[var(--nav-rail-hover-icon)]"
                      >
                        <PanelLeftOpen className="h-[15px] w-[15px]" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="right" className="text-xs font-semibold">
                      Expandir painel (Ctrl+B)
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>

              {/* UNIFIED FOOTER LEFT HALF — THE SINGLE USER AVATAR */}
              <div
                onMouseEnter={() => setFooterHovered(true)}
                onMouseLeave={() => setFooterHovered(false)}
                className={cn(
                  "flex h-[54px] w-full shrink-0 items-center justify-center border-t border-[var(--nav-rail-border)] transition-colors",
                  footerHovered && "bg-[var(--nav-rail-hover-bg)]",
                )}
              >
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      data-testid="sidebar-user-avatar"
                      onClick={() => setIsProfileOpen(true)}
                      aria-label={`Abrir perfil de ${sidebarName}`}
                      className="relative flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#d3123f] to-[#f43f5e] text-[11px] font-bold text-white shadow-xs transition-transform hover:scale-105"
                    >
                      {sidebarInitials || <UserCircle className="h-4 w-4" />}
                      {orionList.length > 0 ? (
                        <span className="absolute -bottom-0.5 -right-0.5 flex">
                          <SystemColorDot system={orionList[0]} className="h-2.5 w-2.5" />
                        </span>
                      ) : (
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--nav-rail-bg)] bg-emerald-500"
                        />
                      )}
                    </button>
                  </TooltipTrigger>
                  {collapsed && (
                    <TooltipContent side="right" className="text-xs font-semibold">
                      {sidebarName} — {primaryRoleLabel}
                    </TooltipContent>
                  )}
                </Tooltip>
              </div>
            </nav>

            {/* SECONDARY CONTEXTUAL PANEL (220px, collapses cleanly to 0) */}
            {!collapsed && (
              <section
                aria-label={`Menus de ${activeDomain.title}`}
                style={domainAccentVars}
                className="flex h-full w-[220px] min-w-0 flex-col overflow-hidden bg-[var(--nav-panel-bg)]"
              >
                {/* Brand Header */}
                <div className="flex h-[52px] shrink-0 items-center justify-between gap-1.5 border-b border-[var(--nav-panel-border)] pl-3 pr-2.5">
                  <SidebarWordmark isDark={isDark} />
                  <button
                    type="button"
                    onClick={toggleSidebar}
                    title="Recolher painel (Ctrl+B)"
                    aria-label="Recolher painel lateral"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--nav-cat-text)] transition-colors hover:bg-[var(--nav-panel-hover)] hover:text-[var(--nav-menu-text)]"
                  >
                    <PanelLeftClose className="h-[15px] w-[15px]" />
                  </button>
                </div>

                {/* Tier 1: Domain Banner */}
                <div className="flex shrink-0 items-center justify-between gap-1.5 pb-1.5 pl-3 pr-2.5 pt-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] bg-[var(--dom-tint)] text-[var(--dom-accent)]">
                      <DomainHeaderIcon className="h-[13px] w-[13px]" />
                    </span>
                    <span className="truncate text-[13.5px] font-extrabold tracking-tight text-[var(--nav-menu-text)]">
                      {activeDomain.title}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-full bg-[var(--dom-tint)] px-1.5 py-[1px] text-[10px] font-bold text-[var(--dom-accent)]">
                    {countDomainItems(activeDomain)}
                  </span>
                </div>

                {/* Compact Search Trigger */}
                <button
                  type="button"
                  onClick={() => setCmdOpen(true)}
                  aria-label="Buscar tela ou comando"
                  className="mx-2.5 mb-2 mt-0.5 flex h-[31px] shrink-0 items-center justify-between gap-1.5 rounded-lg border border-[var(--nav-panel-border)] bg-background/65 px-2 text-[11.5px] text-[var(--nav-cat-text)] transition-colors hover:border-primary/45 hover:text-[var(--nav-menu-text)]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Search className="h-3 w-3" />
                    <span>Buscar tela...</span>
                  </span>
                  <kbd className="rounded border border-border bg-muted px-1 py-[1px] font-mono text-[9.5px] font-semibold text-[var(--nav-cat-text)]">
                    Ctrl+K
                  </kbd>
                </button>

                {/* Scrollable 4-Tier Nav Tree */}
                <div
                  key={activeDomain.id}
                  className="nav-panel-enter flex-1 overflow-y-auto overflow-x-hidden px-2 pb-3 pt-0.5"
                >
                  <SidebarNavList
                    domain={activeDomain}
                    pathname={location.pathname}
                    closedGroups={closedGroups}
                    onToggleGroup={toggleGroup}
                    pinnedItems={pinnedItems}
                    pinnedPaths={pinnedSet}
                    onTogglePin={togglePin}
                  />
                </div>

                {/* UNIFIED FOOTER RIGHT HALF — NO DUPLICATE AVATAR */}
                <div
                  onMouseEnter={() => setFooterHovered(true)}
                  onMouseLeave={() => setFooterHovered(false)}
                  className={cn(
                    "flex h-[54px] shrink-0 items-center justify-between gap-1.5 border-t border-[var(--nav-panel-border)] pl-2.5 pr-2 transition-colors",
                    footerHovered && "bg-[var(--nav-panel-hover)]",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setIsProfileOpen(true)}
                    title="Abrir meu perfil, papéis e sistemas"
                    className="flex h-10 min-w-0 flex-1 flex-col justify-center px-0.5 text-left"
                  >
                    <span className="truncate text-xs font-bold leading-tight text-[var(--nav-menu-text)]">
                      {sidebarName}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5">
                      <span className="truncate text-[10.5px] text-[var(--nav-cat-text)]">
                        {primaryRoleLabel}
                      </span>
                      {(orionList.length > 0 || legacyCount > 0) && (
                        <span className="inline-flex shrink-0 items-center gap-1">
                          {orionList.slice(0, 3).map((sys) => (
                            <SystemColorDot
                              key={sys.id}
                              system={sys}
                              className="h-2 w-2 ring-0"
                            />
                          ))}
                          {legacyCount > 0 && (
                            <span className="text-[9px] font-bold text-[var(--nav-cat-text)]">
                              +{legacyCount}L
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => signOut()}
                    title="Sair"
                    aria-label="Sair"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-destructive transition-colors hover:bg-destructive/10"
                  >
                    <LogOut className="h-[15px] w-[15px]" />
                  </button>
                </div>
              </section>
            )}
          </div>
        )}
      </ShadcnSidebar>

      {/* Collapsed Flyout Popover (Portal with vertical clamp) */}
      {!isMobile && collapsed && flyout && (
        <SidebarFlyout
          domain={flyout.domain}
          anchorRect={flyout.rect}
          pathname={location.pathname}
          closedGroups={closedGroups}
          onToggleGroup={toggleGroup}
          onMouseEnter={cancelCloseFlyout}
          onMouseLeave={scheduleCloseFlyout}
          onNavigate={() => setFlyout(null)}
        />
      )}

      {/* Command Palette (Ctrl+K) */}
      <SidebarCommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        items={visibleItems}
        onSelect={(path) => navigate(path)}
      />

      {/* Existing UserProfileDrawer preserved intact */}
      <UserProfileDrawer
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
      />
    </>
  );
}
