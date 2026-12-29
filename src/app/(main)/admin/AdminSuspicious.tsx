"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";

type Account = {
  id: string;
  username: string;
  name: string;
  email: string;
  createdAt: string;
  reasons: string[];
  active: boolean;
};

/** The most the server takes in one request. */
const BATCH = 20;

const plural = (n: number) => `${n} ${n === 1 ? "account" : "accounts"}`;

function fmtJoined(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function AdminSuspicious({ onCount }: { onCount: (n: number) => void }) {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const allRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/admin/users/suspicious", { cache: "no-store" });
        if (!res.ok) throw new Error();
        const data = (await res.json()) as { accounts: Account[] };
        setAccounts(data.accounts);
        onCount(data.accounts.length);
      } catch {
        setError("Couldn't load this list. Please refresh the page.");
      }
    })();
  }, [onCount]);

  const total = accounts?.length ?? 0;
  const all = total > 0 && picked.size === total;
  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = picked.size > 0 && !all;
  }, [picked, all]);

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  async function removePicked() {
    if (!accounts) return;
    const ids = [...picked];
    const gone = new Set<string>();
    setError(null);
    setProgress(0);
    try {
      for (let i = 0; i < ids.length; i += BATCH) {
        const res = await fetch("/api/admin/users/suspicious", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: ids.slice(i, i + BATCH) }),
        });
        if (!res.ok) throw new Error();
        const data = (await res.json()) as { deleted: string[] };
        data.deleted.forEach((id) => gone.add(id));
        setProgress(gone.size);
      }
    } catch {
      // Whatever was deleted before the failure still leaves the list below.
    }
    const left = accounts.filter((a) => !gone.has(a.id));
    setAccounts(left);
    onCount(left.length);
    setPicked(new Set(ids.filter((id) => !gone.has(id))));
    if (gone.size < ids.length) {
      setError(`${plural(ids.length - gone.size)} couldn't be deleted. Please try again.`);
    }
    setProgress(null);
    setConfirming(false);
  }

  if (!accounts) {
    return error ? (
      <p role="alert" className="text-center text-sm text-rose-600 dark:text-rose-300">
        {error}
      </p>
    ) : (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted" aria-hidden />
      </div>
    );
  }

  const activePicked = accounts.filter((a) => a.active && picked.has(a.id)).length;

  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-sm leading-relaxed text-muted">
        These look like they were made by bots: the name is random letters, or the
        Gmail address is broken up with dots. Have a quick look before deleting.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">
          {error}
        </p>
      ) : null}

      {!total ? (
        <p className="rounded-2xl border border-border bg-card py-12 text-center text-sm text-muted">
          No suspicious accounts.
        </p>
      ) : (
        <div className="rounded-2xl border border-border bg-card">
          <div className="flex min-h-14 items-center justify-between gap-3 border-b border-border px-4 py-2">
            <label className="flex cursor-pointer items-center gap-3 py-2 text-sm font-semibold">
              <input
                ref={allRef}
                type="checkbox"
                checked={all}
                onChange={() =>
                  setPicked(all ? new Set() : new Set(accounts.map((a) => a.id)))
                }
                className="h-4 w-4 accent-[var(--brand-1)]"
              />
              {picked.size ? `${picked.size} of ${total} selected` : `Select all ${total}`}
            </label>
            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={!picked.size}
              className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-40"
            >
              <Trash2 size={14} aria-hidden />
              Delete
            </button>
          </div>
          <ul className="divide-y divide-border/70">
            {accounts.map((a) => (
              <li key={a.id}>
                <label className="flex cursor-pointer items-start gap-3 px-4 py-3 hover:bg-hover/50">
                  <input
                    type="checkbox"
                    checked={picked.has(a.id)}
                    onChange={() => toggle(a.id)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--brand-1)]"
                  />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block break-all font-semibold">{a.name}</span>
                    {a.email ? (
                      <span className="block break-all text-[13px] text-muted">{a.email}</span>
                    ) : null}
                    <span className="mt-1 block text-[12px] text-muted">
                      {[`Joined ${fmtJoined(a.createdAt)}`, ...a.reasons].join(" · ")}
                    </span>
                    {a.active ? (
                      <span className="mt-1 block text-[12px] font-semibold text-foreground">
                        Has saved books, notes or messages
                      </span>
                    ) : null}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}

      {confirming ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-suspicious"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 px-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-[var(--shadow-pop)]">
            <h2 id="delete-suspicious" className="text-lg font-bold">
              Delete {plural(picked.size)}?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              This removes them and everything they made. It can&apos;t be undone.
            </p>
            {activePicked ? (
              <p className="mt-2 text-sm font-semibold">
                {activePicked} of these {activePicked === 1 ? "has" : "have"} saved books,
                notes or messages.
              </p>
            ) : null}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirming(false)}
                disabled={progress !== null}
                className="rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-hover disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void removePicked()}
                disabled={progress !== null}
                className="rounded-full bg-rose-600 px-4 py-2 text-sm font-semibold tabular-nums text-white disabled:opacity-60"
              >
                {progress === null
                  ? `Delete ${picked.size}`
                  : `Deleting… ${progress} of ${picked.size}`}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
