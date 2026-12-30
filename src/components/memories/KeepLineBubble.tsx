"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Check, Plus } from "lucide-react";
import { useDm } from "@/components/dm/DmProvider";
import { MemoryComposer } from "@/components/memories/MemoryComposer";
import {
  announceKept,
  getOpenBook,
  isGistPage,
  onOpenKeepLine,
  type OpenBook,
} from "@/lib/keep-line";
import { cn } from "@/lib/utils";

/**
 * The "+" by the chat bubble: keep a line from wherever you are, instead of
 * going to your profile for it. On a gist or a book page it starts with that
 * book attached.
 */
export function KeepLineBubble() {
  const { data: session } = useSession();
  const pathname = usePathname();
  const { open: chatOpen } = useDm();
  const [open, setOpen] = useState(false);
  const [book, setBook] = useState<OpenBook | null>(null);
  const [kept, setKept] = useState(false);

  useEffect(() => {
    if (!kept) return;
    const t = window.setTimeout(() => setKept(false), 4000);
    return () => window.clearTimeout(t);
  }, [kept]);

  const start = () => {
    setBook(getOpenBook());
    setKept(false);
    setOpen(true);
  };
  useEffect(() => onOpenKeepLine(start), []);

  if (!session?.user?.username) return null;

  // Beside the chat button on a phone's gist, above it everywhere else: up
  // there it would sit on the last lines of the text.
  const spot = isGistPage(pathname)
    ? "bottom-[calc(3.85rem+env(safe-area-inset-bottom,0px))] right-16 h-10 w-10"
    : "bottom-[9.6rem] right-[1.375rem] h-11 w-11";

  return (
    <>
      {open || chatOpen ? null : (
        <button
          type="button"
          onClick={start}
          aria-label="Keep a line"
          title="Keep a line"
          className={cn(
            "fixed z-50 flex items-center justify-center rounded-full border border-border bg-card text-foreground shadow-[var(--shadow-pop)] transition hover:scale-[1.05] hover:bg-hover active:scale-[0.97]",
            "layout-wide:bottom-[5.75rem] layout-wide:right-[1.875rem] layout-wide:h-11 layout-wide:w-11",
            spot
          )}
        >
          <Plus size={21} aria-hidden />
        </button>
      )}

      {kept && !open && !chatOpen ? (
        <p
          role="status"
          className={cn(
            "fixed right-4 z-50 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-[13px] font-semibold shadow-[var(--shadow-pop)]",
            isGistPage(pathname) ? "bottom-[8rem]" : "bottom-[13rem]",
            "layout-wide:bottom-[9.25rem] layout-wide:right-6"
          )}
        >
          <Check size={15} aria-hidden className="text-emerald-600 dark:text-emerald-300" />
          Kept in your memories
          <Link
            href="/memories"
            className="ml-1 text-muted underline underline-offset-2 hover:text-foreground"
          >
            View
          </Link>
        </p>
      ) : null}

      {open ? (
        <div
          role="dialog"
          aria-label="Keep a line"
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          className={cn(
            // Near the top on phones, where the keyboard can't cover it.
            "fixed inset-x-4 top-[calc(var(--topbar-h)+0.75rem)] z-50 mx-auto max-w-[24rem]",
            "layout-wide:inset-x-auto layout-wide:bottom-[5.75rem] layout-wide:right-6 layout-wide:top-auto layout-wide:w-[24rem]",
            // Hidden, not closed, so opening a chat never loses a draft.
            chatOpen && "hidden"
          )}
        >
          <MemoryComposer
            open
            floating
            initialBook={book}
            onClose={() => setOpen(false)}
            onSaved={(memory) => {
              announceKept(memory);
              setKept(true);
            }}
          />
        </div>
      ) : null}
    </>
  );
}
