"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  BookCheck,
  Bookmark,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUp,
  Loader2,
  Share2,
  Star,
} from "lucide-react";
import {
  packBlocksIntoPages,
  parseMarkdown,
  prepareBlocksForPagination,
  renderBlock,
  samePagination,
  type MdBlock,
} from "@/components/reader/markdown";
import { trackMemorySaved } from "@/lib/analytics-events";
import { readCache, writeCache } from "@/lib/client-cache";
import type { ReelCard as ReelCardData } from "@/lib/reel";
import { cn } from "@/lib/utils";
import {
  canOpenShareSheet,
  invokeGistShare,
  prepareGistShare,
  type GistShareResult,
  type PreparedGistShare,
} from "@/lib/share-gist";
import { PAGE_GAP, usePageSwipe } from "./usePageSwipe";

/** Same query as the `layout-compact` variant — the phone-shaped shell. */
const COMPACT_QUERY = "(max-aspect-ratio: 1/1)";

function subscribeCompact(onChange: () => void) {
  const mq = window.matchMedia(COMPACT_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** Swiping between pages only exists on the phone layout. */
function useCompactLayout() {
  return useSyncExternalStore(
    subscribeCompact,
    () => window.matchMedia(COMPACT_QUERY).matches,
    () => false
  );
}

/** Where the "Keep this line" bubble sits, relative to the reader box. */
type BubbleAt = { x: number; y: number; below: boolean };
const BUBBLE_HALF_WIDTH = 80;
const BUBBLE_ROOM = 52;

const GHOST_BUTTON =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-25";

/** Bigger, for the two actions on the card. The margin keeps the header's height. */
const CARD_BUTTON =
  "-my-[3px] flex h-11 w-10 layout-wide:w-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition hover:bg-hover active:scale-90";

/** Where this book sits for the reader; null until we've asked. */
type Shelf = "none" | "want" | "read";

/** First author only — the full string is often a semicolon-joined list. */
function primaryAuthor(authors: string) {
  return authors.split(/[,;]/)[0]?.trim() ?? "";
}

function firstCategory(categories: string) {
  return categories.split(/[,;]/)[0]?.trim() ?? "";
}

function Rating({ value, className }: { value: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 text-[11.5px] font-semibold text-muted",
        className
      )}
    >
      <Star size={11} aria-hidden className="text-amber-500" />
      {value.toFixed(1)}
    </span>
  );
}

export function ReelCard({
  card,
  active,
  peeking: inPeekStrip = false,
  mounted,
  onWish,
  onRead,
  onNext,
  onPeek,
}: {
  card: ReelCardData;
  /** Whether this card is the one snapped into view. */
  active: boolean;
  /** Next book sitting in the desktop peek strip — header stays sharp. */
  peeking?: boolean;
  /**
   * Whether to build the reader for this card. Measuring every card in the
   * reel at once would force a reflow per book, so the parent only turns this
   * on for the cards next to the one in view.
   */
  mounted: boolean;
  /** Puts the book on the wishlist, or takes it off. */
  onWish: (want: boolean) => Promise<boolean>;
  /** Fired once the reader reaches the last page. */
  onRead: () => void;
  onNext: () => void;
  /** Tap the peek strip to snap this book into view. */
  onPeek?: () => void;
}) {
  // Where this gist was left, so coming back to the reel finds it there.
  const pageKey = `reel-page:${card.id}`;
  const shelfKey = `reel-shelf:${card.id}`;
  const [shelf, setShelf] = useState<Shelf | null>(() => readCache<Shelf>(shelfKey) ?? null);
  const [wishNote, setWishNote] = useState("");
  const wishBusy = useRef(false);
  const [page, setPage] = useState(() => readCache<number>(pageKey) ?? 0);
  useEffect(() => {
    writeCache(pageKey, page);
  }, [pageKey, page]);
  useEffect(() => {
    if (shelf) writeCache(shelfKey, shelf);
  }, [shelfKey, shelf]);
  const [slices, setSlices] = useState<MdBlock[][] | null>(null);
  /** The text column as last measured; the pages are cut to fit it. */
  const [column, setColumn] = useState({ width: 0, height: 0 });
  const columnWidth = column.width;
  const [selection, setSelection] = useState("");
  const [selectionAt, setSelectionAt] = useState<BubbleAt | null>(null);
  /** Where the "kept" confirmation shows — the spot the line was kept from. */
  const [kept, setKept] = useState<BubbleAt | null>(null);
  const { status } = useSession();
  const compact = useCompactLayout();
  // Phones give the whole height to the open gist, so nothing peeks there.
  const peeking = inPeekStrip && !compact;
  const [shareState, setShareState] = useState<
    "idle" | "busy" | "shared" | "saved" | "unsupported" | "failed"
  >("idle");
  const [sheetless, setSheetless] = useState(false);
  const preparedShare = useRef<PreparedGistShare | null>(null);
  const preparingShare = useRef<Promise<PreparedGistShare> | null>(null);

  const sectionRef = useRef<HTMLElement | null>(null);
  const firstPageRef = useRef<HTMLDivElement | null>(null);
  const readerRef = useRef<HTMLDivElement | null>(null);
  const columnRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);
  const readReported = useRef(false);

  const author = primaryAuthor(card.authors);
  const category = firstCategory(card.categories);
  const cover = card.thumbnail ? card.thumbnail.replace(/^http:/, "https:") : "";

  // The personalized hook opens the read as an epigraph, so the reason this
  // book is in front of them is the first thing on page one.
  const blocks = useMemo<MdBlock[]>(() => {
    const source =
      card.summary.trim() ||
      card.description.trim() ||
      "We don't have a write-up for this one yet. Open the book room to see what's there.";
    const lead: MdBlock[] = card.hook
      ? [{ type: "blockquote", text: card.hook }]
      : [];
    return prepareBlocksForPagination([...lead, ...parseMarkdown(source)]);
  }, [card.summary, card.description, card.hook]);

  // One page of text, even on a wide desktop — the right rail is the
  // second column of the screen now, not a second page of the gist.
  const columns = 1;

  // Measured off a real column rather than computed, so whatever the grid and
  // the `max-w` cap settle on is exactly what the measurer is handed.
  // Height counts as much as width: a phone's browser bars sliding in shorten
  // the page, and slices cut for the taller one would lose their last lines.
  useEffect(() => {
    const el = columnRef.current;
    if (!el) return;
    let timer = 0;
    let first = true;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const apply = () =>
        setColumn((prev) =>
          prev.width === width && prev.height === height ? prev : { width, height }
        );
      window.clearTimeout(timer);
      if (first) {
        first = false;
        apply();
        return;
      }
      // Wait out animations (the sidebar closing, bars sliding) and cut once.
      timer = window.setTimeout(apply, 120);
    });
    ro.observe(el);
    return () => {
      window.clearTimeout(timer);
      ro.disconnect();
    };
  }, []);

  const remeasure = useCallback(() => {
    const el = measureRef.current;
    if (!el || !blocks.length) return;
    const out = packBlocksIntoPages(el, blocks);
    if (!out) return;
    setSlices((prev) => (samePagination(prev, out) ? prev : out));
  }, [blocks]);

  // Two frames so webfonts and the new column width settle before we trust
  // any heights.
  useLayoutEffect(() => {
    if (!mounted || !blocks.length || columnWidth <= 0) return;
    let raf1 = 0;
    let raf2 = 0;
    let live = true;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(remeasure);
    });
    // On a slow connection the reading font lands later and sets wider.
    void document.fonts?.ready.then(() => {
      if (live) remeasure();
    });
    return () => {
      live = false;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [mounted, blocks, columnWidth, column.height, remeasure]);

  // A page is one column on a phone and two on a wide window, so the same
  // packed slices serve both without re-measuring.
  const totalPages = slices ? Math.max(1, Math.ceil(slices.length / columns)) : 1;
  // Derived rather than clamped in an effect, so a reflow that shortens the
  // book can never strand the reader on a page that no longer exists.
  const current = Math.min(page, totalPages - 1);
  const onLastPage = current >= totalPages - 1;
  const visible = slices
    ? slices.slice(current * columns, current * columns + columns)
    : null;

  useEffect(() => {
    if (!active || readReported.current || !slices) return;
    if (onLastPage) {
      readReported.current = true;
      onRead();
    }
  }, [active, slices, onLastPage, onRead]);

  /** A highlight belongs to the page it was made on. */
  const clearSelection = useCallback(() => {
    window.getSelection()?.removeAllRanges();
    setSelection("");
    setSelectionAt(null);
  }, []);

  const goToPage = useCallback(
    (next: number) => {
      const to = Math.max(0, Math.min(next, totalPages - 1));
      if (to === current) return;
      clearSelection();
      setPage(to);
    },
    [clearSelection, current, totalPages]
  );

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goToPage(current + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToPage(current - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, current, goToPage]);

  // The stack of pages under the sheet shifts from right to left as you read.
  useEffect(() => {
    if (!active) return;
    const sheet = sectionRef.current
      ?.closest(".rq-reel-frame")
      ?.querySelector<HTMLElement>(".rq-sheet");
    sheet?.style.setProperty("--read", (totalPages > 1 ? current / (totalPages - 1) : 1).toFixed(3));
  }, [active, current, totalPages]);

  const slideTo = usePageSwipe({
    enabled: compact && active,
    hostRef: sectionRef,
    pageRef: columnRef,
    current,
    totalPages,
    onTurn: goToPage,
  });

  /**
   * Follow the selection wherever it's made — mouse drag, long-press, or the
   * phone's selection handles, which never fire a touchend on the reader.
   * Phones open their own copy/share menu above a selection, so the bubble
   * goes below there and above with a mouse, flipping when there's no room.
   */
  useEffect(() => {
    if (!active) return;
    let timer = 0;
    const read = () => {
      const host = readerRef.current;
      const sel = window.getSelection();
      const text = sel?.toString().trim() ?? "";
      if (!host || !sel || !sel.rangeCount || text.length <= 3 || !host.contains(sel.anchorNode)) {
        setSelection("");
        setSelectionAt(null);
        return;
      }
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      const box = host.getBoundingClientRect();
      const roomAbove = rect.top - box.top > BUBBLE_ROOM;
      const roomBelow = box.bottom - rect.bottom > BUBBLE_ROOM;
      const touch = window.matchMedia("(pointer: coarse)").matches;
      const below = touch ? roomBelow || !roomAbove : !roomAbove && roomBelow;
      const center = rect.left + rect.width / 2 - box.left;
      setSelection(text.slice(0, 2000));
      setSelectionAt({
        x: Math.min(box.width - BUBBLE_HALF_WIDTH, Math.max(BUBBLE_HALF_WIDTH, center)),
        y: below ? rect.bottom - box.top + 10 : rect.top - box.top - 10,
        below,
      });
      setKept(null);
    };
    // Settle first: a drag fires this on every character, and a tap on the
    // bubble can briefly clear the selection before its click lands.
    const onChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, 200);
    };
    document.addEventListener("selectionchange", onChange);
    window.addEventListener("resize", onChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
      window.removeEventListener("resize", onChange);
    };
  }, [active]);

  useEffect(() => {
    if (!kept) return;
    const t = window.setTimeout(() => setKept(null), 2200);
    return () => window.clearTimeout(t);
  }, [kept]);

  const keepSelection = useCallback(async () => {
    if (!selection) return;
    const at = selectionAt;
    const res = await fetch("/api/memories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookId: card.id, quote: selection }),
    });
    if (res.ok) {
      trackMemorySaved(card.id, "gist");
      setSelection("");
      setSelectionAt(null);
      window.getSelection()?.removeAllRanges();
      setKept(at);
    }
  }, [card.id, selection, selectionAt]);

  const bubble = kept ?? (selection ? selectionAt : null);

  const buildShare = useCallback(() => {
    if (preparedShare.current) return Promise.resolve(preparedShare.current);
    if (preparingShare.current) return preparingShare.current;
    const section = sectionRef.current;
    if (!section) return Promise.reject(new Error("gist is not on screen"));
    const job = prepareGistShare({
      section,
      firstPageHtml: firstPageRef.current?.innerHTML ?? "",
      title: card.title,
      author,
      bookUrl: `${window.location.origin}/book/${card.slug}`,
      bookId: card.id,
      totalPages,
    })
      .then((prepared) => {
        preparedShare.current = prepared;
        preparingShare.current = null;
        return prepared;
      })
      .catch((err: unknown) => {
        preparingShare.current = null;
        throw err;
      });
    preparingShare.current = job;
    return job;
  }, [author, card.id, card.slug, card.title, totalPages]);

  // Paint the share image while this gist is the one on screen, so the tap
  // can open the phone sheet immediately instead of after a long wait.
  useEffect(() => {
    if (!active || !slices) return;
    void buildShare().catch(() => {});
  }, [active, slices, buildShare]);

  useEffect(() => setSheetless(!canOpenShareSheet()), []);

  function finishShare(result: Promise<GistShareResult>) {
    void result.then((outcome) => {
      if (outcome === "cancelled") {
        setShareState("idle");
        return;
      }
      setShareState(outcome);
      window.setTimeout(() => setShareState("idle"), outcome === "unsupported" ? 4500 : 2000);
    });
  }

  function share() {
    if (shareState === "busy") return;
    const ready = preparedShare.current;
    if (ready) {
      finishShare(invokeGistShare(ready));
      return;
    }
    setShareState("busy");
    void buildShare().then(
      (prepared) => finishShare(invokeGistShare(prepared)),
      () => {
        setShareState("failed");
        window.setTimeout(() => setShareState("idle"), 2000);
      }
    );
  }

  const askShelf = useCallback(async (): Promise<Shelf | null> => {
    try {
      const res = await fetch(`/api/readlist?bookId=${card.id}`, { cache: "no-store" });
      if (!res.ok) return null;
      const j = (await res.json()) as { onList?: boolean; status?: "want" | "read" };
      return j.onList ? (j.status ?? "want") : "none";
    } catch {
      return null;
    }
  }, [card.id]);

  // A gist can come round for a book that's already on a shelf.
  const signedIn = status === "authenticated";
  useEffect(() => {
    if (!active || !signedIn || shelf) return;
    let live = true;
    void askShelf().then((found) => {
      // A tap made in the meantime knows better.
      if (live && found && !wishBusy.current) setShelf((now) => now ?? found);
    });
    return () => {
      live = false;
    };
  }, [active, signedIn, shelf, askShelf]);

  useEffect(() => {
    if (!wishNote) return;
    const t = window.setTimeout(() => setWishNote(""), 2000);
    return () => window.clearTimeout(t);
  }, [wishNote]);

  async function toggleWish() {
    if (!signedIn) {
      setWishNote("Sign in to keep a wishlist");
      return;
    }
    if (wishBusy.current) return;
    wishBusy.current = true;
    try {
      const now = shelf ?? (await askShelf());
      if (!now) {
        setWishNote("Couldn't reach your wishlist. Try again.");
        return;
      }
      // Never touch a finished book: the wishlist would replace its read date.
      if (now === "read") {
        setShelf("read");
        setWishNote("Already on your read shelf");
        return;
      }
      const want = now === "none";
      setShelf(want ? "want" : "none");
      setWishNote(want ? "Added to wishlist" : "Removed from wishlist");
      if (!(await onWish(want).catch(() => false))) {
        setShelf(now);
        setWishNote("Couldn't update your wishlist. Try again.");
      }
    } finally {
      wishBusy.current = false;
    }
  }

  const meta = [author, category].filter(Boolean).join(" · ");

  const shareNote =
    shareState === "busy"
      ? "Preparing…"
      : shareState === "shared"
        ? "Shared · caption copied, paste it if the app dropped it"
        : shareState === "saved"
          ? "Image saved · caption copied"
          : shareState === "unsupported"
            ? "This browser has no share sheet (needs HTTPS) — image saved, link copied"
            : shareState === "failed"
              ? "Couldn't build that image"
              : "";
  const shareTip = sheetless ? "Save this gist as an image" : "Share this gist";
  const wishTip =
    shelf === "want"
      ? "Remove from wishlist"
      : shelf === "read"
        ? "On your read shelf"
        : "Add to wishlist";
  const note = wishNote || (shareState === "busy" ? "" : shareNote);

  return (
    <>
    <section
      ref={sectionRef}
      className={cn(
        "rq-reel-item relative touch-pan-y overflow-hidden",
        inPeekStrip && "rq-reel-item--next",
        peeking && "rq-reel-item--peeking"
      )}
      aria-label={card.title}
    >
      {cover ? (
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cover} alt="" className="rq-reel-wash h-full w-full object-cover" />
        </div>
      ) : null}
      <div aria-hidden className="rq-reel-scrim" />

      <div
        className={
          peeking
            ? "relative flex h-full flex-col px-4 pb-1 pt-3 sm:px-8 lg:px-12"
            : "relative flex h-full flex-col px-4 pb-1 pt-[1.125rem] sm:px-8 sm:pt-5 lg:px-12"
        }
      >
        <header
          className={
            peeking
              ? "flex shrink-0 items-center gap-2.5 pb-2"
              : "flex shrink-0 items-center gap-2.5 pb-3.5 layout-compact:gap-3"
          }
        >
          <div
            className={
              peeking
                ? "h-9 w-[25px] shrink-0 overflow-hidden rounded-[3px] ring-1 ring-border/60"
                : "h-[38px] w-[26px] shrink-0 overflow-hidden rounded-[3px] ring-1 ring-border/60 layout-compact:h-12 layout-compact:w-[33px] layout-compact:rounded-[4px]"
            }
          >
            {cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={cover}
                alt=""
                className="h-full w-full object-cover"
                loading={mounted ? "eager" : "lazy"}
              />
            ) : (
              <div
                className="h-full w-full"
                style={{ background: "var(--gradient-brand)" }}
              />
            )}
          </div>

          <div className="min-w-0 flex-1">
            {peeking ? (
              <p className="text-[11.5px] leading-tight text-muted">Next gist</p>
            ) : null}
            <h2 className="flex min-w-0 items-center gap-1.5 text-[14px] font-semibold leading-tight tracking-tight">
              <Link
                href={`/book/${card.slug}`}
                className={cn(
                  "min-w-0 underline-offset-4 hover:underline",
                  // Phones: a second line rather than half a title.
                  peeking ? "truncate" : "line-clamp-2 text-pretty layout-wide:line-clamp-1"
                )}
              >
                {card.title}
              </Link>
              {!peeking && card.averageRating ? (
                <Rating value={card.averageRating} className="layout-compact:hidden" />
              ) : null}
            </h2>
            {peeking ? null : (
              <p className="truncate text-[11.5px] leading-tight text-muted layout-compact:mt-1">
                {card.averageRating ? (
                  <>
                    <Rating value={card.averageRating} className="align-bottom layout-wide:hidden" />
                    <span className="layout-wide:hidden"> · </span>
                  </>
                ) : null}
                {meta}
                {/* No room for it on a phone, where it was cut to "2…". */}
                {card.publishedYear ? (
                  <span className="layout-compact:hidden">
                    {meta ? " · " : ""}
                    {card.publishedYear}
                  </span>
                ) : null}
              </p>
            )}
          </div>

          {!peeking ? (
            <div data-no-shot className="relative -mr-2.5 flex shrink-0 layout-wide:-mr-2 layout-wide:self-start">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void toggleWish();
                }}
                aria-label={wishTip}
                className={`rq-tip-host ${CARD_BUTTON} ${
                  shelf === "want" || shelf === "read"
                    ? "text-[var(--brand-1)]"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {shelf === "read" ? (
                  <BookCheck size={21} aria-hidden />
                ) : (
                  <Bookmark
                    size={21}
                    aria-hidden
                    fill={shelf === "want" ? "currentColor" : "none"}
                  />
                )}
                {note ? null : (
                  <span aria-hidden className="rq-tip">
                    {wishTip}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void share();
                }}
                aria-label={shareTip}
                aria-busy={shareState === "busy"}
                className={`rq-tip-host ${CARD_BUTTON} text-muted hover:text-foreground`}
              >
                {shareState === "busy" ? (
                  <Loader2 size={21} aria-hidden className="animate-spin" />
                ) : shareState === "shared" || shareState === "saved" ? (
                  <Check size={21} aria-hidden className="text-emerald-600 dark:text-emerald-300" />
                ) : (
                  <Share2 size={21} aria-hidden />
                )}
                {note ? null : (
                  <span aria-hidden className="rq-tip">
                    {shareState === "busy" ? "Preparing…" : shareTip}
                  </span>
                )}
              </button>
              {/* Always there, so screen readers announce what lands in it. */}
              <p
                role="status"
                className={
                  note
                    ? "pointer-events-none absolute right-1 top-[calc(100%+6px)] z-30 w-max max-w-[15rem] rounded-lg bg-foreground/90 px-3 py-2 text-[12px] font-semibold leading-snug text-background shadow-lg"
                    : "sr-only"
                }
              >
                {note}
              </p>
            </div>
          ) : null}
        </header>

        {peeking ? (
          <button
            type="button"
            onClick={onPeek}
            aria-label="Swipe to this gist"
            className="absolute inset-x-0 top-0 z-20 h-[var(--rq-reel-peek)] cursor-pointer"
          >
            <ChevronsUp
              size={16}
              aria-hidden
              className="rq-reel-hint pointer-events-none absolute right-4 top-5 text-muted sm:right-8 lg:right-12"
            />
          </button>
        ) : null}

        {/* The columns and their invisible twin share this box, so the twin
            always measures against the exact height a real column gets. */}
        <div
          ref={readerRef}
          className="relative min-h-0 flex-1"
        >
          <div
            ref={measureRef}
            data-no-shot
            aria-hidden
            style={columnWidth > 0 ? { width: columnWidth } : undefined}
            className="rq-reel-prose pointer-events-none invisible absolute inset-y-0 left-0 overflow-hidden"
          >
            {blocks.map((b, i) => renderBlock(b, `m-${i}`))}
          </div>

          <div
            ref={columnRef}
            className="absolute inset-0 mx-auto grid w-full"
            style={{
              gridTemplateColumns: "minmax(0, 1fr)",
              gridTemplateRows: "minmax(0, 1fr)",
              maxWidth: "var(--gist-measure, 72ch)",
            }}
          >
            {(visible ?? [blocks.slice(0, 6)]).map((slice, i) => (
              <div
                key={`${current}-${i}`}
                data-gist-body={i === 0 ? "" : undefined}
                // On a phone the page slides in instead; see `usePageSwipe`.
                className={cn("rq-reel-prose overflow-hidden", !compact && "rq-page-turn")}
              >
                {slice.map((b, j) => renderBlock(b, `p-${current}-${i}-${j}`))}
              </div>
            ))}
            {/* The pages either side, waiting just off the edge for a swipe. */}
            {compact && active
              ? [-1, 1].map((side) => {
                  const blocksThere = slices?.[current + side];
                  return blocksThere ? (
                    <div
                      key={side}
                      data-no-shot
                      aria-hidden
                      className="pointer-events-none absolute inset-0 select-none"
                      style={{ left: `calc(${side} * (100% + ${PAGE_GAP}px))`, width: "100%" }}
                    >
                      <span
                        className={`rq-page-edge ${side > 0 ? "rq-page-edge--next" : "rq-page-edge--prev"}`}
                      />
                      <div className="rq-reel-prose h-full overflow-hidden">
                        {blocksThere.map((b, j) => renderBlock(b, `n-${current + side}-${j}`))}
                      </div>
                    </div>
                  ) : null;
                })
              : null}
          </div>

          {/* Edge tabs live entirely in the side gutters (the card's px-*),
              so neither the tab nor its tap target ever covers the text. */}
          <button
            type="button"
            onClick={() => slideTo(current - 1)}
            disabled={current === 0}
            data-no-shot
            aria-label="Previous page"
            className="group absolute -left-4 top-1/2 z-10 flex h-28 w-4 -translate-y-1/2 items-center justify-start transition disabled:pointer-events-none disabled:opacity-0 sm:-left-8 sm:w-8 lg:-left-12 lg:w-12 layout-wide:hidden"
          >
            <span className="rq-edge-tab rq-edge-tab--left">
              <ChevronLeft size={14} strokeWidth={2.5} aria-hidden />
            </span>
          </button>
          <button
            type="button"
            onClick={() => slideTo(current + 1)}
            disabled={onLastPage}
            data-no-shot
            aria-label="Next page"
            className="group absolute -right-4 top-1/2 z-10 flex h-28 w-4 -translate-y-1/2 items-center justify-end transition disabled:pointer-events-none disabled:opacity-0 sm:-right-8 sm:w-8 lg:-right-12 lg:w-12 layout-wide:hidden"
          >
            <span
              className={
                current === 0
                  ? "rq-edge-tab rq-edge-tab--right rq-edge-tab--nudge"
                  : "rq-edge-tab rq-edge-tab--right"
              }
            >
              <ChevronRight size={14} strokeWidth={2.5} aria-hidden />
            </span>
          </button>

          {bubble ? (
            <div
              data-no-shot
              className="pointer-events-none absolute z-30"
              style={{
                left: bubble.x,
                top: bubble.y,
                transform: `translate(-50%, ${bubble.below ? "0" : "-100%"})`,
              }}
            >
              {kept ? (
                <p className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-500/20 bg-card/95 px-4 py-2 text-[13px] font-semibold text-emerald-700 shadow-[var(--shadow-soft)] backdrop-blur-sm dark:text-emerald-300">
                  <Check size={15} aria-hidden /> Kept in your memories
                </p>
              ) : (
                <button
                  type="button"
                  // Keep the highlight alive.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    void keepSelection();
                  }}
                  className="pointer-events-auto inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border border-border/70 bg-card/95 px-4 py-2 text-[13px] font-semibold text-foreground shadow-[var(--shadow-soft)] backdrop-blur-sm transition hover:bg-hover"
                >
                  <BookmarkPlus size={15} aria-hidden />
                  Keep this line
                </button>
              )}
            </div>
          ) : null}
        </div>

        {/* Not tappable on a phone: thumbs rest here, and a stray tap would
            throw the reader into the next book. */}
        <footer
          className="shrink-0 pt-2 layout-wide:cursor-pointer"
          onClick={compact ? undefined : onNext}
        >
          <div className="flex items-center justify-center gap-1.5 layout-wide:hidden">
            <span data-page-label="compact" className="text-[11px] font-semibold tabular-nums text-muted">
              {current + 1}/{totalPages}
            </span>
          </div>

          <div className="hidden items-center justify-center gap-0.5 layout-wide:flex">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goToPage(current - 1);
              }}
              disabled={current === 0}
              data-no-shot
              aria-label="Previous page"
              className={GHOST_BUTTON}
            >
              <ChevronLeft size={17} aria-hidden />
            </button>
            <span
              data-page-label="wide"
              className="min-w-[3.25rem] text-center text-[11px] font-semibold tabular-nums text-muted"
            >
              {current + 1} / {totalPages}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goToPage(current + 1);
              }}
              disabled={onLastPage}
              data-no-shot
              aria-label="Next page"
              className={GHOST_BUTTON}
            >
              <ChevronRight size={17} aria-hidden />
            </button>
          </div>

          <div className="mt-1.5 h-[2px] w-full overflow-hidden rounded-full bg-border/60 layout-wide:mt-2">
            <div
              data-gist-progress
              className="h-full rounded-full transition-[width] duration-300"
              style={{
                width: `${((current + 1) / totalPages) * 100}%`,
                background: "var(--gradient-brand)",
              }}
            />
          </div>
        </footer>
      </div>
    </section>
    <div ref={firstPageRef} hidden aria-hidden>
      {(slices?.[0] ?? []).map((b, j) => renderBlock(b, `shot-${j}`))}
    </div>
    </>
  );
}
