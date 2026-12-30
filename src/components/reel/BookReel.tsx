"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { BirdLoader } from "@/components/ui/BirdLoader";
import { GistLobby } from "./GistGate";
import { trackReelAction } from "@/lib/analytics-events";
import { readCache, writeCache } from "@/lib/client-cache";
import { fetchRetry } from "@/lib/fetch-retry";
import type { ReelCard as ReelCardData } from "@/lib/reel";
import { OpenBookMark } from "@/components/memories/OpenBookMark";
import { ReelCard } from "./ReelCard";

type ReelAction = "served" | "skipped" | "read" | "saved";

type ReelSnapshot = {
  cards: ReelCardData[];
  activeIndex: number;
  randomMode: boolean;
  exhausted: boolean;
  reported: Map<string, ReelAction>;
};

/** Fetch one more batch when the reader is this close to the end. */
const PREFETCH_WITHIN = 2;

type Props = {
  /**
   * Open on this gist instead of on the personalized run — the reel a book
   * page hands over to. Everything below it is that book's neighbourhood.
   */
  seed?: ReelCardData;
  /** Book whose related titles fill the reel under `seed`. */
  relatedTo?: string;
  /** Stays put above the reel and returns to the book this gist was opened from. */
  backHref?: string;
  /** Opening gists rendered on the server, so the first one needs no fetch. */
  initialCards?: ReelCardData[];
  /** Whether the server saw a session — spares waiting on the client's check. */
  signedIn?: boolean;
};

export function BookReel({
  seed,
  relatedTo,
  backHref,
  initialCards,
  signedIn,
}: Props = {}) {
  const { status } = useSession();
  // Only the home reel is worth picking back up; a book's reel is cheap and
  // starts from that book every time.
  const snapshotKey = seed || relatedTo ? null : "reel:home";
  const [restored] = useState(() =>
    snapshotKey ? readCache<ReelSnapshot>(snapshotKey) : undefined
  );
  const [cards, setCards] = useState<ReelCardData[]>(
    () => restored?.cards ?? (seed ? [seed] : (initialCards ?? []))
  );
  const [activeIndex, setActiveIndex] = useState(restored?.activeIndex ?? 0);
  const prerendered = Boolean(restored || seed || initialCards?.length);
  const [loading, setLoading] = useState(!prerendered);
  // `null` while nobody knows yet. The server's answer wins because the
  // client session takes a round-trip to resolve.
  const knownSignedIn =
    signedIn ?? (status === "loading" ? null : status === "authenticated");
  const [loadingMore, setLoadingMore] = useState(false);
  const [exhausted, setExhausted] = useState(restored?.exhausted ?? false);
  const [randomMode, setRandomMode] = useState(restored?.randomMode ?? false);
  const [error, setError] = useState<string | null>(null);

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cardsRef = useRef<ReelCardData[]>([]);
  // A restored reel has been seen before; it doesn't need the swipe hint.
  const peekedRef = useRef(Boolean(restored));
  const [peek, setPeek] = useState(false);

  // Actions already sent for a book, so a re-render or a scroll wobble can't
  // downgrade a "read" back to a "skipped".
  const reported = useRef<Map<string, ReelAction>>(
    restored?.reported ?? new Map()
  );
  const loadingMoreRef = useRef(false);
  const randomModeRef = useRef(restored?.randomMode ?? false);

  useEffect(() => {
    if (!snapshotKey || !cards.length) return;
    writeCache<ReelSnapshot>(snapshotKey, {
      cards,
      activeIndex,
      randomMode,
      exhausted,
      reported: reported.current,
    });
  }, [snapshotKey, cards, activeIndex, randomMode, exhausted]);

  // Put the reader back on the gist they left, before the first paint and
  // before the observer below starts reporting what's in view.
  useLayoutEffect(() => {
    if (!restored?.activeIndex) return;
    const root = scrollerRef.current;
    const el = itemRefs.current[restored.activeIndex];
    if (!root || !el) return;
    root.scrollTop +=
      el.getBoundingClientRect().top - root.getBoundingClientRect().top;
  }, [restored]);

  // `loadBatch` needs the current cards to build its exclude list without
  // taking them as a dependency, which would restart in-flight fetches.
  useEffect(() => {
    cardsRef.current = cards;
  }, [cards]);

  const report = useCallback((bookId: string, action: ReelAction) => {
    const WEIGHT: Record<ReelAction, number> = {
      served: 0,
      skipped: 1,
      read: 2,
      saved: 3,
    };
    const prev = reported.current.get(bookId);
    if (prev && WEIGHT[prev] >= WEIGHT[action]) return;
    reported.current.set(bookId, action);
    if (action !== "served") trackReelAction(bookId, action);
    void fetch("/api/reel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookId, action }),
      keepalive: true,
    }).catch(() => {});
  }, []);

  const appendCards = useCallback((fresh: ReelCardData[]) => {
    setCards((prev) => {
      const seen = new Set(prev.map((c) => c.id));
      return [...prev, ...fresh.filter((c) => !seen.has(c.id))];
    });
  }, []);

  const fetchCards = useCallback(
    async (kind: "starter" | "ranked" | "random" | "related") => {
      const params = new URLSearchParams();
      const exclude = cardsRef.current.map((c) => c.id).slice(-60).join(",");
      if (exclude) params.set("exclude", exclude);
      if (kind === "starter") params.set("starter", "1");
      if (kind === "random") params.set("random", "1");
      if (kind === "related" && relatedTo) params.set("related", relatedTo);
      const qs = params.toString();
      const res = await fetchRetry(`/api/reel${qs ? `?${qs}` : ""}`);
      if (!res.ok) return null;
      const j = (await res.json()) as { cards: ReelCardData[] };
      return j.cards ?? [];
    },
    [relatedTo]
  );

  const loadBatch = useCallback(
    async (mode: "initial" | "more" | "starter" | "background") => {
      if (mode === "more") {
        if (loadingMoreRef.current || exhausted) return;
        loadingMoreRef.current = true;
        setLoadingMore(true);
      }
      try {
        let fresh = await fetchCards(
          mode === "starter"
            ? "starter"
            : randomModeRef.current
              ? "random"
              : relatedTo
                ? "related"
                : "ranked"
        );
        if (fresh === null) {
          if (mode === "initial" || mode === "starter") {
            setError("Couldn't load your gists.");
          }
          return;
        }
        if (!fresh.length && mode !== "starter" && !randomModeRef.current) {
          // Nothing close enough left to serve. Keep the reel full with a
          // random mix rather than ending the scroll on a dead screen.
          fresh = await fetchCards("random");
          if (fresh === null) {
            if (mode === "initial") setError("Couldn't load your gists.");
            return;
          }
          randomModeRef.current = true;
          setRandomMode(true);
        }
        if (!fresh.length) {
          // The starter rotation running dry just means this reader has been
          // through it; the ranked run behind it still has books to give.
          if (mode !== "starter") setExhausted(true);
          return;
        }
        appendCards(fresh);
        // A later run succeeding clears an earlier one's failure — there are
        // books on screen, so the error screen would be a lie.
        setError(null);
        if (mode === "starter") setLoading(false);
      } catch {
        if (mode === "initial" || mode === "starter") {
          setError("Couldn't load your gists.");
        }
      } finally {
        // A starter run that came back empty keeps the spinner up: the ranked
        // run behind it is the one that decides whether there's anything left.
        if (mode === "initial" || mode === "background") setLoading(false);
        else if (mode === "more") {
          loadingMoreRef.current = false;
          setLoadingMore(false);
        }
      }
    },
    [appendCards, exhausted, fetchCards, relatedTo]
  );

  /**
   * Open on the shared hourly rotation, which needs no ranker, then queue the
   * personalized run behind it. Reading starts immediately and the LLM
   * round-trip happens while the reader is on the first gist.
   */
  useEffect(() => {
    // A seeded reel already has its first gist on screen; the prefetch below
    // pulls the related run in behind it.
    if (seed || restored) return;
    if (knownSignedIn !== true) return;
    void (async () => {
      // The server already ran the starter (even if it came back empty), so go
      // straight to the personalized run.
      if (initialCards === undefined) await loadBatch("starter");
      await loadBatch("background");
    })();
    // Only ever run the first fetch once per session resolution.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [knownSignedIn, seed]);

  // Track which card is snapped into view. An observer beats a scroll handler
  // here because snap scrolling settles asynchronously.
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root || !cards.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.6) continue;
          const index = Number((entry.target as HTMLElement).dataset.index);
          if (Number.isInteger(index)) setActiveIndex(index);
        }
      },
      { root, threshold: [0.6] }
    );

    for (const el of itemRefs.current) {
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [cards.length]);

  // A card reaching the top counts as served; leaving it behind untouched is
  // the skip signal the ranker learns from.
  useEffect(() => {
    const current = cards[activeIndex];
    if (current) report(current.id, "served");
    const previous = cards[activeIndex - 1];
    if (previous) report(previous.id, "skipped");
  }, [activeIndex, cards, report]);

  useEffect(() => {
    if (!cards.length) return;
    if (activeIndex >= cards.length - PREFETCH_WITHIN) {
      void loadBatch("more");
    }
  }, [activeIndex, cards.length, loadBatch]);

  const scrollToIndex = useCallback((index: number) => {
    itemRefs.current[index]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  // After the first batch paints, nudge the stack once so it reads as a
  // swipeable reel. Transform only — never scrollTop — or snap would skip.
  useEffect(() => {
    if (peekedRef.current || !cards.length) return;
    peekedRef.current = true;
    setPeek(true);
  }, [cards.length]);

  // Up/down move between books; left/right turn pages and belong to the card.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        scrollToIndex(Math.min(activeIndex + 1, cards.length - 1));
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        scrollToIndex(Math.max(activeIndex - 1, 0));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIndex, cards.length, scrollToIndex]);

  const wishCard = useCallback(
    async (bookId: string, want: boolean) => {
      if (!want) {
        const res = await fetch(`/api/readlist?bookId=${bookId}`, { method: "DELETE" });
        return res.ok;
      }
      const res = await fetch("/api/readlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId, status: "want" }),
      });
      if (res.ok) report(bookId, "saved");
      return res.ok;
    },
    [report]
  );

  if (!prerendered && (knownSignedIn === null || (knownSignedIn && loading))) {
    return <BirdLoader className="rq-reel" label="Opening your gists…" />;
  }

  // A book's own reel is public, like the book page that opens it.
  if (!seed && knownSignedIn === false) {
    return <GistLobby />;
  }

  // Never trade gists already on screen for an error screen.
  if (!cards.length && (error || !loading)) {
    return (
      <div className="rq-reel flex items-center justify-center px-3">
        <div className="max-w-sm rounded-3xl border border-dashed border-border p-8 text-center">
          <p className="text-base font-semibold">
            {error ?? "You've seen everything we have."}
          </p>
          <p className="mt-2 text-sm text-muted">
            {error
              ? "Give it a moment and try again."
              : "Follow a few books and we'll find fresher matches for you."}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setExhausted(false);
                randomModeRef.current = false;
                setRandomMode(false);
                setLoading(true);
                void loadBatch("initial");
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white"
              style={{ background: "var(--gradient-brand)" }}
            >
              <RefreshCw size={13} aria-hidden /> Try again
            </button>
            <Link
              href="/explore"
              className="rounded-full border border-border px-4 py-2 text-xs font-semibold hover:bg-hover"
            >
              Explore
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const openCard = cards[activeIndex];

  return (
    <div className="rq-reel-frame">
      {openCard ? <OpenBookMark id={openCard.id} title={openCard.title} /> : null}
      {/* The paper itself and the pages stacked under it. Styled only where
          the mood light is on; elsewhere the reel has no sheet. */}
      <div aria-hidden className="rq-sheet">
        {[3, 2, 1].map((n) => (
          <span key={`read-${n}`} className="rq-sheet-page rq-sheet-page--read" style={{ "--n": n } as CSSProperties} />
        ))}
        {[3, 2, 1].map((n) => (
          <span key={`left-${n}`} className="rq-sheet-page rq-sheet-page--left" style={{ "--n": n } as CSSProperties} />
        ))}
        <span className="rq-sheet-paper" />
      </div>
      {backHref ? (
        <div className="shrink-0 border-border/70 px-2 py-1.5 layout-wide:border-b">
          <Link
            href={backHref}
            className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-muted transition hover:bg-hover hover:text-foreground"
          >
            <ArrowLeft size={14} aria-hidden />
            Back to book
          </Link>
        </div>
      ) : null}
      {randomMode ? (
        <div className="shrink-0 border-border/70 px-5 pt-3 text-center layout-wide:border-b layout-wide:px-4 layout-wide:py-2.5">
          <p className="text-xs font-semibold layout-wide:text-sm">
            {relatedTo
              ? "That's the close matches."
              : "You've seen everything we have."}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            A random mix, so there&apos;s always another gist.
          </p>
        </div>
      ) : null}
      <div
        ref={scrollerRef}
        className={peek ? "rq-reel rq-reel--peek" : "rq-reel"}
        aria-label="Gists"
      >
        {cards.map((card, i) => {
          const hasNext = i < cards.length - 1 || loadingMore;
          return (
          <div
            key={card.id}
            data-index={i}
            ref={(el) => {
              itemRefs.current[i] = el;
            }}
            className={hasNext ? "rq-reel-slide" : "rq-reel-slide rq-reel-slide--last"}
            onAnimationEnd={
              i === 0
                ? (e) => {
                    if (e.target === e.currentTarget) setPeek(false);
                  }
                : undefined
            }
          >
            <ReelCard
              card={card}
              active={i === activeIndex}
              peeking={i === activeIndex + 1}
              mounted={Math.abs(i - activeIndex) <= 1}
              onWish={(want) => wishCard(card.id, want)}
              onRead={() => report(card.id, "read")}
              onNext={() => {
                report(card.id, "skipped");
                scrollToIndex(i + 1);
              }}
              onPeek={() => scrollToIndex(i)}
            />
          </div>
          );
        })}

        {loadingMore ? (
          <div className="rq-reel-item">
            <BirdLoader className="h-full" label="Finding your next book…" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
