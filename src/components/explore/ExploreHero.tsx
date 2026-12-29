"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { RefreshCw, Search, X } from "lucide-react";
import { VibePromptBox } from "@/components/explore/VibeRecommender";
import { useMood } from "@/components/mood/MoodProvider";
import { MoodAtmosphere } from "@/components/mood/MoodAtmosphere";

/**
 * Explore header: one line of type that hands straight over to search.
 *
 * Deliberately bare, because the search bar below is the point of this area.
 * The only decoration is the reader's own mood scene, when they have set one.
 *
 * Search lives in `ExploreSearchDock` (a sibling under the Explore section) so
 * `position: sticky` can pin it for the whole page scroll, not only while the
 * short header is on screen.
 */
export function ExploreHero({ firstName }: { firstName: string }) {
  const { activeMood } = useMood();

  return (
    <header
      className={`rq-hero -mx-2 px-3 sm:-mx-4 sm:px-5 layout-wide:-mx-4 layout-wide:px-1 ${
        // A mood scene needs some sky above the heading.
        activeMood ? "pt-14 sm:pt-16" : "pt-6 sm:pt-10"
      }`}
    >
      {activeMood ? (
        <>
          <MoodAtmosphere mood={activeMood} />
          {/* Sits after the scene so it washes over it, but still behind the
              copy. Feathered on every edge so it never reads as a card. */}
          <div className="rq-hero-scrim" aria-hidden />
        </>
      ) : null}

      <h1 className="rq-hero-title text-[26px] leading-tight sm:text-[34px]">
        {firstName ? `What’s next, ${firstName}?` : "Find your next read"}
      </h1>
    </header>
  );
}

/**
 * Sticky search for Explore. Render as a direct child of the tall page
 * `<section>` so sticky stays pinned while browsing results. Compacts into a
 * frosted strip once it docks under the top bar.
 */
export function ExploreSearchDock({
  q,
  onQChange,
  onSubmit,
  searching,
  category,
  onClearFilters,
  canRecommend,
  aiMode,
  onToggleAi,
  aiPrompt,
  onAiPromptChange,
  onAiSubmit,
  aiLoading,
  aiError,
}: {
  q: string;
  onQChange: (value: string) => void;
  onSubmit: (e?: FormEvent) => void;
  searching: boolean;
  category: string;
  onClearFilters: () => void;
  /** Recommendations are for signed-in readers; the server enforces it too. */
  canRecommend: boolean;
  aiMode: boolean;
  onToggleAi: () => void;
  aiPrompt: string;
  onAiPromptChange: (value: string) => void;
  onAiSubmit: () => void;
  aiLoading: boolean;
  aiError: string | null;
}) {
  const dockRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const el = dockRef.current;
    if (!el) return;

    const check = () => {
      // Read the resolved sticky offset off the element itself. It's
      // `--topbar-h` on compact and 0 on wide, and hard-coding either here is
      // how the dock ended up sliding under the top bar.
      const dockTop = Number.parseFloat(getComputedStyle(el).top) || 0;
      setStuck(el.getBoundingClientRect().top <= dockTop + 0.5);
    };

    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, []);

  function closeAi() {
    onToggleAi();
    // The prompt box unmounts with focus inside it, so hand focus back.
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  return (
    <div
      ref={dockRef}
      // On phones the negative margin cancels both the page section's padding
      // and the shell's, so the docked strip bleeds to the screen edges like
      // the top bar above it — inset by even a few pixels and you see content
      // scrolling past in the gap.
      className={`rq-search-dock sticky top-[var(--topbar-h)] z-20 -mx-5 -mt-2 px-5 sm:-mx-4 sm:px-4 layout-wide:top-0 layout-wide:px-0 ${
        stuck ? "rq-search-dock--stuck rq-frost" : ""
      }`}
    >
      {aiMode ? (
        <VibePromptBox
          value={aiPrompt}
          onChange={onAiPromptChange}
          onSubmit={onAiSubmit}
          onClose={closeAi}
          loading={aiLoading}
          error={aiError}
        />
      ) : (
        <form
          role="search"
          onSubmit={onSubmit}
          className="rq-search group flex items-center gap-3 pl-4 pr-2 sm:pl-5"
        >
          <Search
            size={19}
            aria-hidden
            className="shrink-0 text-muted transition-colors group-focus-within:text-foreground"
          />
          <input
            ref={inputRef}
            value={q}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              onQChange(e.target.value)
            }
            placeholder="Search books"
            aria-label="Search books"
            enterKeyHint="search"
            // 16px minimum: anything smaller makes iOS zoom in on focus.
            className={`min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted transition-[padding] duration-200 ${
              stuck ? "py-2.5" : "py-3.5 sm:py-4"
            }`}
          />
          {searching && q.trim() ? (
            <span
              aria-hidden
              className="flex h-8 w-8 shrink-0 items-center justify-center"
            >
              <RefreshCw size={15} className="animate-spin text-muted" />
            </span>
          ) : q ? (
            <button
              type="button"
              onClick={() => {
                onQChange("");
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-foreground"
            >
              <X size={16} aria-hidden />
            </button>
          ) : null}
          {canRecommend ? (
            <button
              type="button"
              onClick={onToggleAi}
              className="focus-ring shrink-0 rounded-[10px] bg-pill px-3 py-2 text-[13px] font-semibold text-foreground/85 transition-colors hover:bg-hover hover:text-foreground"
            >
              Recommend me
            </button>
          ) : null}
        </form>
      )}

      {category ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted">Filtering:</span>
          <span className="inline-flex items-center gap-2 rounded-full bg-pill px-3 py-1 font-semibold">
            {category}
            <button
              type="button"
              onClick={onClearFilters}
              aria-label="Clear filter"
              className="rounded-full p-0.5 hover:bg-hover"
            >
              <X size={12} />
            </button>
          </span>
        </div>
      ) : null}
    </div>
  );
}
