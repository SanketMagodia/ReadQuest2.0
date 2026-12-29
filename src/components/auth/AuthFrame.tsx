"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { OpenBook } from "@/components/auth/OpenBook";
import { TheGistClubLogo } from "@/components/brand/TheGistClubLogo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useMood } from "@/components/mood/MoodProvider";
import { MoodSky, moodLightVars } from "@/components/mood/MoodSky";

const LINKS = [
  { href: "/about", label: "About" },
  { href: "/guidelines", label: "Guidelines" },
  { href: "/privacy", label: "Privacy" },
] as const;

/**
 * Sign in and sign up, set like the gists: paper lying on the mood's light.
 * Wide screens get an open book with a gist on the left page; phones get the
 * one sheet. It stays mounted between the two forms, so only the words change.
 */
export function AuthFrame({ children }: { children: ReactNode }) {
  const { activeMood } = useMood();

  return (
    <div
      style={activeMood ? moodLightVars(activeMood) : undefined}
      className="isolate flex min-h-dvh flex-col"
    >
      {activeMood ? <MoodSky key={activeMood} mood={activeMood} /> : null}

      <header className="flex h-16 shrink-0 items-center justify-between px-4 layout-wide:px-7">
        <TheGistClubLogo height={36} priority />
        <div className="flex items-center gap-1">
          <ThemeToggle className="border-transparent bg-transparent shadow-none" />
          <Link
            href="/"
            aria-label="Close and go to the home page"
            className="flex h-10 w-10 items-center justify-center rounded-full text-foreground/80 outline-none transition hover:bg-hover focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <X size={20} aria-hidden />
          </Link>
        </div>
      </header>

      <main className="rq-paper rq-paper--book">
        <div className="rq-paper-sheet">
          <OpenBook />
          <section className="mx-auto flex w-full max-w-[27rem] flex-col px-6 pb-6 pt-7 layout-wide:max-w-none layout-wide:px-12 layout-wide:py-8 layout-short:py-[1.375rem]">
            {children}
          </section>
        </div>
      </main>

      <nav
        aria-label="Site information"
        className="flex h-14 shrink-0 items-center justify-center gap-6 text-[13px] text-muted layout-compact:hidden layout-short:hidden"
      >
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="transition hover:text-foreground">
            {l.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
