"use client";

import { useEffect, useState } from "react";
import { BRAND_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** Openings of gists that are on the site. */
const GISTS = [
  {
    book: "Essentials of Classic Italian Cooking",
    author: "Marcella Hazan",
    heading: "The Onion That Leaves Before Dinner",
    text: [
      "Marcella Hazan's most famous sauce has tomatoes, butter, salt and one onion cut in half. No garlic, no herbs. At the end you take the onion out.",
      "It gave what it had and went. You taste it in every spoonful and can't see it anywhere. Good teachers work like this. So do good editors.",
    ],
  },
  {
    book: "All I Really Need to Know I Learned in Kindergarten",
    author: "Robert Fulghum",
    heading: "Where Do the Mermaids Stand?",
    text: [
      "Fulghum was running a noisy game in which each child had to be a giant, a wizard or a dwarf. A small girl tugged at him and asked where the mermaids should stand.",
      "There are no mermaids, he told her. But there were. She was one. She had no wish to change, and no plan to leave the game.",
    ],
  },
  {
    book: "Unweaving the Rainbow",
    author: "Richard Dawkins",
    heading: "You Won Before You Started",
    text: [
      "The people who could have been born, but never will be, outnumber the grains of sand in a desert. Against those odds, here you are, reading.",
      "Richard Dawkins starts there, and draws an odd conclusion about death. Only those who got to live have to die. That makes us the lucky ones.",
    ],
  },
];

const TURN_EVERY_MS = 5000;

/**
 * The left page of the sign-in book. A new page turns over every few seconds
 * and comes to rest on the last one. It waits while the pointer is on it, and
 * stays put for good once the reader picks a page or asks for less motion.
 */
export function OpenBook() {
  const [at, setAt] = useState(0);
  /** The page being covered; null until the first turn. */
  const [under, setUnder] = useState<number | null>(null);
  const [resting, setResting] = useState(false);
  const [picked, setPicked] = useState(false);

  const turnTo = (next: number) => {
    if (next === at) return;
    setUnder(at);
    setAt(next);
  };

  useEffect(() => {
    if (resting || picked) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setTimeout(() => {
      setUnder(at);
      setAt((at + 1) % GISTS.length);
    }, TURN_EVERY_MS);
    return () => window.clearTimeout(t);
  }, [at, resting, picked]);

  return (
    <aside
      aria-label="Pages from our gists"
      className="rq-book-left"
      onPointerEnter={() => setResting(true)}
      onPointerLeave={() => setResting(false)}
    >
      {under === null ? null : <Page gist={GISTS[under]} hidden />}
      <Page key={at} gist={GISTS[at]} turning={under !== null} />
      <div className="absolute bottom-9 right-10 z-10 flex">
        {GISTS.map((g, i) => (
          <button
            key={g.book}
            type="button"
            aria-label={`Show ${g.book}`}
            aria-current={i === at}
            onClick={() => {
              setPicked(true);
              turnTo(i);
            }}
            className="flex h-6 w-6 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full bg-foreground transition-opacity duration-300",
                i === at ? "opacity-70" : "opacity-20"
              )}
            />
          </button>
        ))}
      </div>
    </aside>
  );
}

function Page({
  gist,
  turning = false,
  hidden = false,
}: {
  gist: (typeof GISTS)[number];
  turning?: boolean;
  hidden?: boolean;
}) {
  return (
    <div
      aria-hidden={hidden || undefined}
      className={cn("rq-leaf flex flex-col px-12 pb-10 pt-12", turning && "rq-leaf--turning")}
    >
      <p className="text-[13px] font-semibold leading-snug">{gist.book}</p>
      <p className="mt-0.5 text-[12px] text-muted">{gist.author}</p>
      <div className="rq-reel-prose my-auto py-6">
        <h2>{gist.heading}</h2>
        {gist.text.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
      <p className="text-[12px] text-muted">From a gist on {BRAND_NAME}</p>
    </div>
  );
}
