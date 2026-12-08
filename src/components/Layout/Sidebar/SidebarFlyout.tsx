import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  countDomainItems,
  type SidebarDomain,
} from "@/constants/sidebarNavigation";
import { SidebarNavList } from "./SidebarNavList";

interface SidebarFlyoutProps {
  domain: SidebarDomain | null;
  anchorRect: DOMRect | null;
  pathname: string;
  closedGroups: Set<string>;
  onToggleGroup: (groupId: string) => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onNavigate: () => void;
}

export function SidebarFlyout({
  domain,
  anchorRect,
  pathname,
  closedGroups,
  onToggleGroup,
  onMouseEnter,
  onMouseLeave,
  onNavigate,
}: SidebarFlyoutProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(52);

  useLayoutEffect(() => {
    if (!domain || !anchorRect || !ref.current) return;
    const maxH = Math.max(240, window.innerHeight - 68);
    const popH = Math.min(ref.current.scrollHeight + 4, maxH);
    const clampedTop = Math.max(52, Math.min(anchorRect.top - 6, window.innerHeight - popH - 14));
    setTop(clampedTop);
  }, [domain, anchorRect, closedGroups]);

  if (!domain || !anchorRect || typeof document === "undefined") return null;

  const DomainIcon = domain.icon;
  const accentVars = {
    "--dom-accent": `var(--nav-accent-${domain.accent})`,
    "--dom-tint": `var(--nav-tint-${domain.accent})`,
  } as React.CSSProperties;

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={`Atalhos de ${domain.title}`}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        ...accentVars,
        top: `${top}px`,
        left: "58px",
        maxHeight: "calc(100dvh - 68px)",
      }}
      className="nav-panel-enter fixed z-50 w-[244px] overflow-y-auto rounded-[13px] border border-[var(--nav-panel-border)] bg-popover p-2.5 text-popover-foreground shadow-layered"
    >
      <div className="mb-2 flex items-center justify-between border-b border-border px-1.5 pb-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] bg-[var(--dom-tint)] text-[var(--dom-accent)]">
            <DomainIcon className="h-3.5 w-3.5" />
          </span>
          <span className="truncate text-[12.5px] font-extrabold tracking-tight text-[var(--nav-menu-text)]">
            {domain.title}
          </span>
        </div>
        <span className="rounded-full bg-[var(--dom-tint)] px-1.5 py-[1px] text-[10px] font-bold text-[var(--dom-accent)]">
          {countDomainItems(domain)}
        </span>
      </div>

      <SidebarNavList
        domain={domain}
        pathname={pathname}
        closedGroups={closedGroups}
        onToggleGroup={onToggleGroup}
        hidePin
        onNavigate={onNavigate}
      />
    </div>,
    document.body,
  );
}
