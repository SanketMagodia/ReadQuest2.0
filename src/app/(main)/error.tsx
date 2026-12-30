"use client";

import { useEffect, useState } from "react";
import { BirdLoader } from "@/components/ui/BirdLoader";

const LAST_TRY = "tgc:recovered-at";
/** A second failure this soon means trying again by itself won't help. */
const GAP_MS = 15_000;

/** Whether the page may fix itself, at most once per `GAP_MS`. */
function claimTry() {
  try {
    const last = Number(sessionStorage.getItem(LAST_TRY)) || 0;
    if (Date.now() - last < GAP_MS) return false;
    sessionStorage.setItem(LAST_TRY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

/** The browser couldn't get a page's code, usually because a new version went live. */
function isMissingCode(error: Error) {
  return /ChunkLoadError|Loading (CSS )?chunk|dynamically imported module/i.test(
    `${error.name} ${error.message}`
  );
}

/**
 * A page that failed to open. It tries once more on its own, with the sidebar
 * still in place, and only asks the reader to step in if that fails too.
 */
export default function MainError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  const [stuck, setStuck] = useState(false);
  // The router keeps a failed file marked as failed, so only a reload helps.
  const missingCode = isMissingCode(error);
  const retry = () => (missingCode ? window.location.reload() : unstable_retry());

  useEffect(() => {
    console.error(error);
    const trying = navigator.onLine && claimTry();
    if (trying) retry();
    const timer = window.setTimeout(() => setStuck(true), trying ? 6000 : 0);
    return () => window.clearTimeout(timer);
    // Once per failure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  if (!stuck) return <BirdLoader label="Loading…" />;

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-sm flex-col items-center justify-center px-6 text-center">
      <h1 className="font-display text-2xl font-bold">This page didn&apos;t open</h1>
      <p className="mt-2 text-sm text-muted">Check your connection, then try again.</p>
      <button
        type="button"
        onClick={retry}
        className="mt-5 rounded-full px-5 py-2.5 text-sm font-semibold text-white"
        style={{ background: "var(--gradient-brand)" }}
      >
        Try again
      </button>
    </div>
  );
}
