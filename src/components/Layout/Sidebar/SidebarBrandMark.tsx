import { useState } from "react";
import { cn } from "@/lib/utils";

interface SidebarMonogramProps {
  className?: string;
  size?: "sm" | "md";
}

export function SidebarMonogram({ className, size = "md" }: SidebarMonogramProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-[#d3123f] to-[#9f1239] font-black tracking-tighter text-white shadow-[0_2px_6px_rgba(211,18,63,0.35)] transition-transform duration-200 hover:scale-105",
        size === "sm" ? "h-6 w-6 rounded-md text-xs" : "h-[30px] w-[30px] rounded-lg text-[15px]",
        className,
      )}
    >
      S
    </span>
  );
}

interface SidebarWordmarkProps {
  isDark: boolean;
  className?: string;
}

export function SidebarWordmark({ isDark, className }: SidebarWordmarkProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const logoSrc = isDark ? "/assets/Siplan_logo_branco.png" : "/assets/Siplan_logo.png";

  return (
    <div className={cn("flex min-w-0 items-center gap-1.5", className)}>
      {!imgFailed ? (
        <img
          src={logoSrc}
          alt="Siplan"
          key={logoSrc}
          onError={() => setImgFailed(true)}
          className="h-5 w-auto object-contain"
        />
      ) : (
        <span className="text-sm font-black tracking-tight text-foreground">SIPLAN</span>
      )}
      <span className="text-sm font-black tracking-tight text-primary">HUB</span>
    </div>
  );
}
