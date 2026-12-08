import { Link } from "react-router-dom";
import { ChevronDown, Pin } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  isNavItemActive,
  isTreeGroup,
  type FlattenedSidebarItem,
  type SidebarDomain,
  type SidebarLeafItem,
  type SidebarTreeGroup,
} from "@/constants/sidebarNavigation";

interface SidebarNavListProps {
  domain: SidebarDomain;
  pathname: string;
  closedGroups: Set<string>;
  onToggleGroup: (groupId: string) => void;
  pinnedItems?: FlattenedSidebarItem[];
  pinnedPaths?: Set<string>;
  onTogglePin?: (path: string) => void;
  hidePin?: boolean;
  onNavigate?: () => void;
}

function getBadgeClasses(tone: "danger" | "ai" | "soon") {
  if (tone === "danger") {
    return "bg-[rgba(211,18,63,0.16)] text-[var(--nav-active-icon)]";
  }
  if (tone === "ai") {
    return "bg-[var(--nav-tint-violet)] text-[var(--nav-accent-violet)]";
  }
  return "bg-muted text-[var(--nav-cat-text)] text-[9px] font-semibold";
}

export function SidebarNavList({
  domain,
  pathname,
  closedGroups,
  onToggleGroup,
  pinnedItems = [],
  pinnedPaths,
  onTogglePin,
  hidePin = false,
  onNavigate,
}: SidebarNavListProps) {
  const renderLeaf = (item: SidebarLeafItem, isSub: boolean) => {
    const active = isNavItemActive(item, pathname);
    const pinned = pinnedPaths?.has(item.path) ?? false;
    const Icon = item.icon;
    const tooltip = item.fullTitle || item.title;

    return (
      <div
        key={item.path}
        className={cn(
          "group/navitem relative mb-0.5 flex items-center",
          isSub && "nav-tree-sub",
        )}
        data-active={active ? "true" : "false"}
      >
        <Link
          to={item.path}
          title={tooltip}
          aria-current={active ? "page" : undefined}
          onClick={onNavigate}
          className={cn(
            "relative flex w-full min-w-0 items-center rounded-lg border border-transparent text-left transition-colors duration-150",
            isSub
              ? "min-h-[29px] gap-1.5 px-1.5 py-1 text-[12px] font-normal text-[var(--nav-sub-text)] hover:bg-[var(--nav-panel-hover)] hover:text-[var(--nav-menu-text)]"
              : "min-h-[33px] gap-2 px-1.5 py-1 text-[12.5px] font-medium text-[var(--nav-menu-text)] hover:bg-[var(--nav-panel-hover)]",
            item.featured &&
              !active &&
              "border-[rgba(211,18,63,0.25)] bg-[rgba(211,18,63,0.08)] font-semibold hover:border-[rgba(211,18,63,0.42)] hover:bg-[rgba(211,18,63,0.14)]",
            active &&
              !item.featured &&
              "border-[var(--nav-active-border)] bg-[var(--nav-active-bg)] font-semibold text-[var(--nav-active-text)] shadow-[var(--nav-active-shadow)]",
            active &&
              item.featured &&
              "border-[#d3123f] bg-[#d3123f] font-semibold text-white",
          )}
        >
          {active && !item.featured && (
            <span
              aria-hidden="true"
              className="absolute bottom-1.5 left-[-1px] top-1.5 w-[3px] rounded-r bg-[var(--nav-active-bar)]"
            />
          )}

          {isSub ? (
            <Icon
              className={cn(
                "h-3.5 w-3.5 shrink-0 transition-colors",
                active
                  ? "text-[var(--nav-active-icon)]"
                  : "text-[var(--nav-sub-icon)] group-hover/navitem:text-[var(--nav-menu-text)]",
              )}
            />
          ) : (
            <span
              className={cn(
                "inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md transition-colors",
                active && item.featured
                  ? "bg-white/20 text-white"
                  : active
                    ? "bg-[rgba(211,18,63,0.18)] text-[var(--nav-active-icon)]"
                    : "bg-[var(--dom-tint)] text-[var(--dom-accent)]",
              )}
            >
              <Icon className="h-[13px] w-[13px]" />
            </span>
          )}

          <span className="min-w-0 flex-1 truncate">{item.title}</span>

          {item.badge && (
            <span
              className={cn(
                "shrink-0 rounded-full px-1.5 py-[1px] text-[9.5px] font-bold leading-tight",
                active && item.featured
                  ? "bg-white/20 text-white"
                  : getBadgeClasses(item.badge.tone),
              )}
            >
              {item.badge.text}
            </span>
          )}
        </Link>

        {!hidePin && onTogglePin && (
          <button
            type="button"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onTogglePin(item.path);
            }}
            title={pinned ? "Remover dos Fixados" : "Fixar em Início"}
            aria-label={pinned ? `Remover ${tooltip} dos Fixados` : `Fixar ${tooltip} em Início`}
            className={cn(
              "ml-0.5 h-5 w-5 shrink-0 items-center justify-center rounded transition-colors hover:bg-muted",
              pinned
                ? "inline-flex text-amber-500"
                : "hidden text-[var(--nav-cat-text)] group-hover/navitem:inline-flex",
            )}
          >
            <Pin className="h-3 w-3" />
          </button>
        )}
      </div>
    );
  };

  const renderGroup = (group: SidebarTreeGroup) => {
    const hasActive = group.children.some((child) => isNavItemActive(child, pathname));
    const isClosed = closedGroups.has(group.groupId) && !hasActive;
    const GroupIcon = group.icon;

    return (
      <div key={group.groupId} className="mb-0.5">
        <button
          type="button"
          onClick={() => onToggleGroup(group.groupId)}
          aria-expanded={!isClosed}
          className="mb-0.5 flex min-h-[33px] w-full items-center gap-2 rounded-lg border border-transparent px-1.5 py-1 text-left text-[12.5px] font-semibold text-[var(--nav-menu-text)] transition-colors hover:bg-[var(--nav-panel-hover)]"
        >
          <span className="inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md bg-[var(--dom-tint)] text-[var(--dom-accent)]">
            <GroupIcon className="h-[13px] w-[13px]" />
          </span>
          <span className="min-w-0 flex-1 truncate">{group.title}</span>
          <span className="shrink-0 rounded-full bg-muted px-1.5 py-[1px] text-[9.5px] font-bold text-[var(--nav-cat-text)]">
            {group.children.length}
          </span>
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 shrink-0 text-[var(--nav-cat-text)] transition-transform duration-200",
              isClosed && "-rotate-90",
            )}
          />
        </button>

        <div className="nav-accordion-body" data-open={isClosed ? "false" : "true"}>
          <div className="overflow-hidden">
            <div
              className={cn(
                "relative mb-1 ml-[13px] mt-0.5 border-l-[1.5px] pl-[9px]",
                hasActive
                  ? "border-l-[rgba(237,44,89,0.55)]"
                  : "border-l-[var(--nav-tree-line)]",
              )}
            >
              {group.children.map((child) => renderLeaf(child, true))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-2.5">
      {domain.id === "workspace" && pinnedItems.length > 0 && (
        <div className="pt-0.5">
          <div className="flex items-center justify-between px-1.5 pb-1.5">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--nav-cat-text)]">
              <span className="h-[5px] w-[5px] rounded-full bg-[var(--dom-accent)] opacity-85" />
              Fixados
            </span>
            <span className="rounded-full bg-muted px-1.5 py-[1px] text-[9.5px] font-bold text-[var(--nav-cat-text)]">
              {pinnedItems.length}
            </span>
          </div>
          {pinnedItems.map((item) => renderLeaf(item, false))}
        </div>
      )}

      {domain.sections.map((section, idx) => {
        const showDivider = idx > 0 || (domain.id === "workspace" && pinnedItems.length > 0);
        return (
          <div
            key={section.id}
            className={cn(showDivider && "border-t border-[var(--nav-panel-divider)] pt-2.5")}
          >
            <div className="flex items-center justify-between px-1.5 pb-1.5">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--nav-cat-text)]">
                <span className="h-[5px] w-[5px] rounded-full bg-[var(--dom-accent)] opacity-85" />
                {section.title}
              </span>
            </div>
            {section.items.map((entry) =>
              isTreeGroup(entry) ? renderGroup(entry) : renderLeaf(entry, false),
            )}
          </div>
        );
      })}
    </div>
  );
}
