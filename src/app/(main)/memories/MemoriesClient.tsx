"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownUp, ChevronDown, ChevronLeft, Loader2, Search, Shuffle, X } from "lucide-react";
import { MemoryCard } from "@/components/memories/MemoryCard";
import { MemoryComposeButton, MemoryComposer } from "@/components/memories/MemoryComposer";
import { MY_SPACE } from "@/lib/brand";
import { onKept } from "@/lib/keep-line";
import type { MemoryDTO } from "@/lib/memories";
import { cn } from "@/lib/utils";

type KeptBook = { id: string; title: string; count: number };

type Results = {
  /** The request these answer; anything else on screen is still loading. */
  key: string;
  memories: MemoryDTO[];
  nextCursor: string | null;
  total: number;
  failed?: boolean;
};

const CONTROL =
  "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card px-3.5 text-[13px] font-semibold transition hover:bg-hover disabled:opacity-60";

async function getJson<T>(params: URLSearchParams, signal?: AbortSignal): Promise<T | null> {
  try {
    const res = await fetch(`/api/memories?${params}`, { cache: "no-store", signal });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Everything a reader has kept, with ways to find a line again. */
export function MemoriesClient({ username }: { username: string }) {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [bookId, setBookId] = useState("");
  const [oldest, setOldest] = useState(false);
  const [books, setBooks] = useState<KeptBook[]>([]);
  const [results, setResults] = useState<Results | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [picked, setPicked] = useState<MemoryDTO | null>(null);
  const [picking, setPicking] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  // Bumped when a memory is added or removed, to fetch the lists afresh.
  const [listRev, setListRev] = useState(0);
  const [booksRev, setBooksRev] = useState(0);

  // The last memory from a book can be deleted while it is the filter.
  const book = books.some((b) => b.id === bookId) ? bookId : "";
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (book) params.set("bookId", book);
  if (oldest) params.set("sort", "oldest");
  const query = params.toString();
  const key = `${query}#${listRev}`;
  const loading = results?.key !== key;
  const filtered = Boolean(q || book);

  useEffect(() => {
    const t = window.setTimeout(() => setQ(text.trim()), 250);
    return () => window.clearTimeout(t);
  }, [text]);

  useEffect(() => {
    const stop = new AbortController();
    void getJson<Omit<Results, "key">>(new URLSearchParams(query), stop.signal).then((data) => {
      if (stop.signal.aborted) return;
      setResults(
        data
          ? { ...data, key }
          : { key, memories: [], nextCursor: null, total: 0, failed: true }
      );
    });
    return () => stop.abort();
  }, [query, key]);

  useEffect(() => {
    const stop = new AbortController();
    void getJson<{ books: KeptBook[] }>(new URLSearchParams({ view: "books" }), stop.signal).then(
      (data) => {
        if (data && !stop.signal.aborted) setBooks(data.books);
      }
    );
    return () => stop.abort();
  }, [booksRev]);

  const refresh = () => {
    setPicked(null);
    setListRev((n) => n + 1);
    setBooksRev((n) => n + 1);
  };
  // One kept with the floating "+" while this page is open.
  useEffect(() => onKept(refresh), []);

  async function loadMore() {
    if (!results?.nextCursor || loadingMore) return;
    setLoadingMore(true);
    const next = new URLSearchParams(query);
    next.set("cursor", results.nextCursor);
    const data = await getJson<Omit<Results, "key">>(next);
    setLoadingMore(false);
    if (!data) return;
    // The search may have changed while this was on its way.
    setResults((prev) =>
      prev?.key === key
        ? { ...prev, memories: [...prev.memories, ...data.memories], nextCursor: data.nextCursor }
        : prev
    );
  }

  async function pickOne() {
    if (picking) return;
    setPicking(true);
    // Another go when it lands on the one already showing.
    for (let i = 0; i < 3; i++) {
      const data = await getJson<{ memory: MemoryDTO | null }>(
        new URLSearchParams({ view: "random" })
      );
      if (!data?.memory) break;
      setPicked(data.memory);
      if (data.memory.id !== picked?.id) break;
    }
    setPicking(false);
  }

  function onDeleted(id: string) {
    setPicked((p) => (p?.id === id ? null : p));
    setResults((prev) =>
      prev
        ? {
            ...prev,
            memories: prev.memories.filter((m) => m.id !== id),
            total: Math.max(0, prev.total - 1),
          }
        : prev
    );
    setBooksRev((n) => n + 1);
  }

  function onUpdated(memory: MemoryDTO) {
    setPicked((p) => (p?.id === memory.id ? memory : p));
    setResults((prev) =>
      prev
        ? { ...prev, memories: prev.memories.map((m) => (m.id === memory.id ? memory : m)) }
        : prev
    );
  }

  const total = results?.total ?? 0;
  const nothingKept = !loading && !results?.failed && !filtered && total === 0;

  return (
    <section className="mx-auto w-full max-w-2xl px-1 pb-16 pt-4 sm:px-3 layout-wide:pt-6">
      <Link
        href={`/profile/${username}`}
        className="-ml-1 inline-flex items-center gap-0.5 rounded-full py-1 pr-2 text-[13px] font-semibold text-muted transition hover:text-foreground"
      >
        <ChevronLeft size={16} aria-hidden />
        {MY_SPACE}
      </Link>

      <header className="mt-1 flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold leading-tight sm:text-[32px]">Memories</h1>
          <p className="mt-0.5 text-sm text-muted">Lines and notes you kept. Only you see them.</p>
        </div>
        {composeOpen ? null : (
          <div className="shrink-0 pt-1">
            <MemoryComposeButton onClick={() => setComposeOpen(true)} />
          </div>
        )}
      </header>

      {composeOpen ? (
        <div className="mt-4">
          <MemoryComposer open onClose={() => setComposeOpen(false)} onSaved={refresh} />
        </div>
      ) : null}

      {nothingKept ? (
        <div className="mt-8 rounded-3xl border border-dashed border-border p-10 text-center">
          <p className="text-base font-semibold">Nothing kept yet</p>
          <p className="mt-1 text-sm text-muted">
            Highlight a passage in a gist, or tap Keep a line.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex rounded-full px-4 py-2 text-sm font-semibold text-white shadow-[var(--shadow-pop)]"
            style={{ background: "var(--gradient-brand)" }}
          >
            Open Gists
          </Link>
        </div>
      ) : (
        <>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              setQ(text.trim());
            }}
            className="rq-search group mt-5 flex items-center gap-3 pl-4 pr-2 sm:pl-5"
          >
            <Search
              size={19}
              aria-hidden
              className="shrink-0 text-muted transition-colors group-focus-within:text-foreground"
            />
            <input
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setPicked(null);
              }}
              maxLength={100}
              placeholder="Search a line, a note or a book"
              aria-label="Search your memories"
              enterKeyHint="search"
              // 16px minimum: anything smaller makes iOS zoom in on focus.
              className="min-w-0 flex-1 bg-transparent py-3.5 text-base outline-none placeholder:text-muted"
            />
            {text ? (
              <button
                type="button"
                onClick={() => {
                  setText("");
                  setQ("");
                }}
                aria-label="Clear search"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-hover hover:text-foreground"
              >
                <X size={17} aria-hidden />
              </button>
            ) : null}
          </form>

          <div className="mt-3 flex items-center gap-2">
            {books.length ? (
              <div className="relative min-w-0 max-w-[13rem] flex-1">
                <select
                  value={book}
                  onChange={(e) => {
                    setBookId(e.target.value);
                    setPicked(null);
                  }}
                  aria-label="Show one book"
                  className={cn(CONTROL, "w-full cursor-pointer appearance-none truncate pr-8")}
                >
                  <option value="">All books</option>
                  {books.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} ({b.count})
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  aria-hidden
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
                />
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setOldest((v) => !v);
                setPicked(null);
              }}
              aria-label={`Order: ${oldest ? "oldest" : "newest"} first. Tap to switch.`}
              className={CONTROL}
            >
              <ArrowDownUp size={14} aria-hidden className="text-muted" />
              {oldest ? "Oldest" : "Newest"}
            </button>
            <button
              type="button"
              onClick={() => void pickOne()}
              disabled={picking}
              className={CONTROL}
            >
              <Shuffle size={14} aria-hidden className="text-muted" />
              {picked ? "Another one" : "Surprise me"}
            </button>
          </div>

          <div className="mt-5 flex min-h-5 items-center justify-between gap-3 px-1 text-[12.5px] text-muted">
            <p role="status">
              {picked
                ? "One you kept"
                : loading
                  ? "Looking…"
                  : results?.failed
                    ? ""
                    : filtered
                      ? `${total} found`
                      : `${total} kept`}
            </p>
            {picked ? (
              <button
                type="button"
                onClick={() => setPicked(null)}
                className="font-semibold underline-offset-2 hover:text-foreground hover:underline"
              >
                Back to all
              </button>
            ) : null}
          </div>

          {picked ? (
            <div className="px-1 py-4">
              <MemoryCard
                key={picked.id}
                memory={picked}
                onDeleted={onDeleted}
                onUpdated={onUpdated}
              />
            </div>
          ) : !results ? (
            <div className="mt-3 flex flex-col gap-4 px-1">
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="h-24 rounded-xl border border-border skeleton-shimmer" />
              ))}
            </div>
          ) : results.failed && !loading ? (
            <div className="py-12 text-center">
              <p className="text-base font-semibold">Couldn&apos;t load your memories</p>
              <button type="button" onClick={refresh} className={cn(CONTROL, "mt-4")}>
                Try again
              </button>
            </div>
          ) : results.memories.length ? (
            <div
              className={cn(
                "flex flex-col gap-5 px-1 py-4 transition-opacity",
                loading && "opacity-50"
              )}
            >
              {results.memories.map((m) => (
                <MemoryCard key={m.id} memory={m} onDeleted={onDeleted} onUpdated={onUpdated} />
              ))}
            </div>
          ) : loading ? null : (
            <div className="py-12 text-center">
              <p className="text-base font-semibold">No match</p>
              <p className="mt-1 text-sm text-muted">Try fewer words, or another book.</p>
              <button
                type="button"
                onClick={() => {
                  setText("");
                  setQ("");
                  setBookId("");
                }}
                className={cn(CONTROL, "mt-4")}
              >
                Show everything
              </button>
            </div>
          )}

          {!picked && !loading && results?.nextCursor ? (
            <div className="mt-2 text-center">
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={loadingMore}
                className={CONTROL}
              >
                {loadingMore ? <Loader2 size={14} aria-hidden className="animate-spin" /> : null}
                Show more
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
