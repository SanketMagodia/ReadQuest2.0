"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Quote } from "lucide-react";
import { onKept } from "@/lib/keep-line";
import type { MemoryDTO } from "@/lib/memories";

/** The way into Memories from your own profile, with the latest one on show. */
export function MemoriesButton() {
  const [latest, setLatest] = useState<MemoryDTO | null>(null);
  const [total, setTotal] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await fetch("/api/memories?limit=1", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const j = (await res.json()) as { memories?: MemoryDTO[]; total?: number };
      if (cancelled) return;
      setLatest(j.memories?.[0] ?? null);
      setTotal(j.total ?? 0);
    })();
    // One kept with the floating "+" while this page is open.
    const off = onKept((memory) => {
      setLatest(memory);
      setTotal((n) => (n ?? 0) + 1);
    });
    return () => {
      cancelled = true;
      off();
    };
  }, []);

  const line = latest?.quote ? `“${latest.quote}”` : latest?.note;

  return (
    <Link
      href="/memories"
      className="group flex items-center gap-3.5 rounded-2xl border border-border bg-card p-3.5 shadow-[var(--shadow-soft)] outline-none transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-[var(--ring)] sm:p-4"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--brand-1)_13%,transparent)] text-[var(--brand-1)]">
        <Quote size={19} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">
          Memories
          {total ? <span className="ml-1.5 font-medium text-muted">{total}</span> : null}
        </span>
        <span className="block truncate text-[12.5px] text-muted">
          {line ?? "Lines and notes you keep. Only you see them."}
        </span>
      </span>
      <ChevronRight
        size={18}
        aria-hidden
        className="shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-foreground"
      />
    </Link>
  );
}
