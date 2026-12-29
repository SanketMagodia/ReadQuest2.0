"use client";

import { useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import { LogOut } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Sign out, in the sidebar. It sits right by "My space", so it asks once
 * before it acts: a slip of the pointer shouldn't end the session.
 */
export function SignOutButton({
  username,
  docked = false,
}: {
  username: string;
  docked?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!asking) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setAsking(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAsking(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [asking]);

  return (
    // Open, the question spans the whole row, so the row is what it hangs from.
    <div ref={rootRef} className={docked ? "relative" : "shrink-0"}>
      <button
        type="button"
        onClick={() => setAsking((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={asking}
        aria-label="Sign out"
        title={docked ? undefined : "Sign out"}
        className={cn(
          "flex items-center text-muted outline-none transition hover:text-rose-600 focus-visible:ring-2 focus-visible:ring-[var(--ring)] dark:hover:text-rose-300",
          docked
            ? "rq-dock-scale h-11 w-full rounded-[18px] px-4"
            : "h-9 w-9 justify-center rounded-full hover:bg-hover",
          asking && "text-rose-600 dark:text-rose-300"
        )}
      >
        <LogOut size={docked ? 20 : 17} strokeWidth={1.9} aria-hidden />
      </button>

      {asking ? (
        <div
          role="menu"
          aria-label="Sign out?"
          className={cn(
            "absolute z-50 rounded-2xl border border-border bg-card p-3 shadow-[var(--shadow-pop)]",
            docked ? "bottom-0 left-[calc(100%+18px)] w-52" : "bottom-[calc(100%+6px)] left-2 right-2"
          )}
        >
          <p className="truncate text-[13px] font-semibold">Sign out?</p>
          <p className="truncate text-[11.5px] text-muted">@{username}</p>
          <div className="mt-2.5 flex gap-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => void signOut({ callbackUrl: "/" })}
              className="flex-1 whitespace-nowrap rounded-full bg-rose-600 px-2 py-1.5 text-[12px] font-semibold text-white transition hover:bg-rose-700"
            >
              Sign out
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => setAsking(false)}
              className="flex-1 whitespace-nowrap rounded-full border border-border px-2 py-1.5 text-[12px] font-semibold transition hover:bg-hover"
            >
              Stay
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
