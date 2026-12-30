"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronDown, ChevronsUpDown, Palette } from "lucide-react";
import { MoodIcon } from "@/components/mood/MoodIcon";
import { cn } from "@/lib/utils";
import { MOODS, MOOD_MAP, type MoodId } from "@/lib/moods";

/**
 * Opens the eight reading moods. A compact chip on your own profile, a
 * captioned row in the desktop sidebar and a small button in a top bar, all
 * with the same menu, so the picker never drifts.
 */
export function MoodSwitcher({
  value,
  onChange,
  variant = "chip",
  docked = false,
  guest = false,
}: {
  value: "" | MoodId;
  onChange: (mood: "" | MoodId) => void;
  variant?: "chip" | "row" | "bar";
  /**
   * The row in a collapsed sidebar. It shows the general mood icon, since one
   * mood's own icon says little without its name, and the menu opens beside it.
   */
  docked?: boolean;
  /** Signed out: there is always a mood, and nobody else sees it. */
  guest?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  /** Where the open sidebar's menu hangs. Fixed, as the list there scrolls. */
  const [at, setAt] = useState({ left: 0, top: 0 });
  /** A top bar's menu, moved right on phones when its button isn't last. */
  const [nudge, setNudge] = useState(0);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const row = variant === "row";
  const bar = variant === "bar";
  const current = value ? MOOD_MAP[value] : null;
  const swatch = current ? current.swatch : (["#94a3b8", "#475569"] as const);
  const wash = `linear-gradient(135deg, ${swatch[0]} 0%, ${swatch[1]} 100%)`;
  const hint = current ? `${current.label} — ${current.blurb}` : "Set your reading mood";

  return (
    <div ref={ref} className={cn("relative shrink-0", row && "w-full")}>
      {row ? (
        <button
          type="button"
          onClick={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            setAt({ left: box.left, top: box.bottom + 6 });
            setOpen((v) => !v);
          }}
          aria-expanded={open}
          aria-haspopup="menu"
          // Collapsed, the sidebar shows its own label on hover.
          title={docked ? undefined : hint}
          className={cn(
            "rq-glass-item rq-dock-scale flex min-h-[var(--side-row)] w-full items-center gap-4 rounded-full px-4 text-left",
            open && "bg-pill text-foreground"
          )}
        >
          <span className="rq-glass-icon shrink-0">
            {value && !docked ? (
              <MoodIcon mood={value} size={20} />
            ) : (
              <Palette size={20} strokeWidth={1.9} aria-hidden />
            )}
          </span>
          <span className="rq-side-label min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-semibold leading-tight lg:text-[16px]">
              Reading mood
            </span>
            <span className="block truncate text-[12px] leading-tight text-muted">
              {current ? current.label : "Choose one"}
            </span>
          </span>
          <ChevronsUpDown size={14} aria-hidden className="rq-side-label -ml-3 shrink-0 text-muted max-lg:hidden" />
        </button>
      ) : bar ? (
        <button
          type="button"
          onClick={(e) => {
            const gap = window.innerWidth - e.currentTarget.getBoundingClientRect().right;
            setNudge(window.innerWidth < 640 ? Math.max(0, gap - 12) : 0);
            setOpen((v) => !v);
          }}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label={current ? `Reading mood: ${current.label}` : "Reading mood"}
          title={hint}
          className={cn(
            "flex h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-foreground/80 outline-none transition hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
            open && "bg-hover text-foreground"
          )}
        >
          <Palette size={18} strokeWidth={1.9} aria-hidden />
          Mood
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-haspopup="menu"
          title={hint}
          // Phones get it as a line of text; the chip needs a wide header.
          className="relative inline-flex h-7 items-center gap-1.5 text-left transition active:translate-y-px layout-wide:overflow-hidden layout-wide:rounded-full layout-wide:border layout-wide:border-border layout-wide:px-3 layout-wide:hover:brightness-105"
        >
          <span
            aria-hidden
            className="absolute inset-0 layout-compact:hidden"
            style={{ background: wash, opacity: current ? 0.18 : 0.1 }}
          />
          {value ? (
            <MoodIcon mood={value} size={14} className="relative shrink-0" />
          ) : (
            <Palette size={14} aria-hidden className="relative shrink-0" />
          )}
          <span className="relative truncate text-[13px] layout-wide:max-w-32 layout-wide:text-[11px] layout-wide:font-bold layout-wide:uppercase layout-wide:tracking-wide">
            {current ? <span className="text-muted layout-wide:hidden">Mood: </span> : null}
            {current ? current.label : "Set a mood"}
          </span>
          <ChevronDown
            size={12}
            aria-hidden
            className={cn("relative shrink-0 text-muted transition", open && "rotate-180")}
          />
        </button>
      )}

      {open ? (
        <div
          role="menu"
          className={cn(
            "z-50 rounded-2xl border border-border bg-card p-3 shadow-[var(--shadow-pop)]",
            // Grow past the trigger when the page has room, so each name
            // can sit in full. The cap keeps it on screen on a narrow phone.
            "w-max max-w-[calc(100vw-1.5rem)]",
            docked
              ? "absolute left-[calc(100%+24px)] top-[-1rem]"
              : row
                ? "fixed max-h-[calc(100dvh-var(--menu-top)-0.75rem)] overflow-y-auto"
                : bar
                  ? "absolute right-0 top-full mt-2 max-h-[calc(100dvh-5rem)] overflow-y-auto"
                  : "absolute left-0 mt-2 layout-compact:-left-3"
          )}
          style={
            row && !docked
              ? ({ ...at, "--menu-top": `${at.top}px` } as CSSProperties)
              : bar
                ? { right: -nudge }
                : undefined
          }
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
              Reading mood
            </p>
            {value && !guest ? (
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                className="text-[11px] font-semibold text-muted underline-offset-2 hover:text-foreground hover:underline"
              >
                Clear
              </button>
            ) : null}
          </div>
          <p className="mb-2 text-[11px] text-muted">
            {guest
              ? "Changes the light and colours around your reading."
              : "Themes your whole space — visitors briefly feel it too."}
          </p>
          <div className="grid grid-cols-[repeat(2,minmax(0,max-content))] gap-2">
            {MOODS.map((m) => {
              const selected = value === m.id;
              const light = m.theme === "light";
              // A light mood is a pale wash of its own color; a dark mood is
              // the same color sunk toward black. Subtle either way.
              const mix = selected ? (light ? 30 : 46) : light ? 20 : 36;
              const base = light ? "#f6f3ec" : "#0c0e13";
              return (
                <button
                  key={m.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => {
                    onChange(m.id);
                    setOpen(false);
                  }}
                  title={`${m.blurb} · ${light ? "Light" : "Dark"} background`}
                  className={`group relative overflow-hidden rounded-xl border p-2 text-left transition ${
                    light ? "border-black/10 text-stone-900" : "border-white/10 text-stone-100"
                  } ${selected ? "ring-2 ring-[var(--ring)]" : ""}`}
                >
                  <span
                    aria-hidden
                    className="absolute inset-0 transition group-hover:brightness-110"
                    style={{
                      background: `linear-gradient(135deg, color-mix(in srgb, ${m.swatch[0]} ${mix}%, ${base}) 0%, color-mix(in srgb, ${m.swatch[1]} ${mix}%, ${base}) 100%)`,
                    }}
                  />
                  <span className="relative flex items-center gap-2">
                    <span
                      aria-hidden
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        background: `color-mix(in srgb, ${m.swatch[0]} 22%, transparent)`,
                      }}
                    >
                      <MoodIcon mood={m.id} size={17} />
                    </span>
                    <span className="min-w-[6.75rem]">
                      <span className="block whitespace-nowrap text-[12px] font-bold leading-tight">
                        {m.label}
                      </span>
                      <span className="sr-only">
                        {light ? "Light background" : "Dark background"}
                      </span>
                      <span
                        className={`mt-0.5 line-clamp-2 w-0 min-w-full text-[10px] leading-tight ${
                          light ? "text-stone-600" : "text-stone-400"
                        }`}
                      >
                        {m.blurb}
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
