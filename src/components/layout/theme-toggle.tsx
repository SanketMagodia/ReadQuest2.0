"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** `dock` is a plain row, matching the other icons in the collapsed sidebar. */
type Variant = "icon" | "pill" | "dock";

export function ThemeToggle({
  className,
  variant = "icon",
}: {
  className?: string;
  variant?: Variant;
}) {
  const { setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const isDark = mounted && resolvedTheme === "dark";
  const Icon = mounted ? (isDark ? Sun : Moon) : Moon;
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";

  const baseBtn =
    "inline-flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70";

  if (variant === "dock") {
    return (
      <button
        type="button"
        aria-label={label}
        onClick={() => mounted && setTheme(isDark ? "light" : "dark")}
        className={cn(
          "rq-glass-item rq-dock-scale flex h-[var(--side-row)] w-full items-center rounded-full px-4",
          className
        )}
      >
        <Icon size={20} aria-hidden strokeWidth={1.9} className="rq-glass-icon shrink-0" />
      </button>
    );
  }

  if (variant === "pill") {
    return (
      <button
        type="button"
        aria-label={label}
        onClick={() => mounted && setTheme(isDark ? "light" : "dark")}
        className={cn(
          baseBtn,
          "gap-2 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground/80 shadow-[var(--shadow-soft)] hover:bg-hover",
          className
        )}
      >
        <Icon size={16} aria-hidden />
        <span>{mounted ? (isDark ? "Light" : "Dark") : "Theme"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => mounted && setTheme(isDark ? "light" : "dark")}
      className={cn(
        baseBtn,
        "h-10 w-10 rounded-full border border-border bg-card text-foreground/80 shadow-[var(--shadow-soft)] hover:bg-hover",
        className
      )}
    >
      <Icon size={18} aria-hidden />
    </button>
  );
}
