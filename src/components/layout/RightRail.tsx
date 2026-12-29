"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowDown,
  ArrowLeftRight,
  Bookmark,
  BookOpen,
  Coffee,
  Compass,
  Flame,
  Lightbulb,
  Quote,
  Shield,
  Sparkles,
  UserRound,
  Users,
} from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { JoinReadquestRailPitch } from "@/components/auth/UnlockFeatures";
import { AnnouncementRailStrip } from "@/components/announcements/AnnouncementStrips";
import { BRAND_SHORT } from "@/lib/brand";
import { openKeepLine } from "@/lib/keep-line";

// ──────────────────────────────────────────────────────────────────────────────
// Tile primitives
// ──────────────────────────────────────────────────────────────────────────────

type Eyebrow = {
  label: string;
  icon?: ComponentType<{ size?: number; className?: string }>;
  tone?: "brand" | "warm" | "cool" | "muted" | "rose";
};

const toneTextClass: Record<NonNullable<Eyebrow["tone"]>, string> = {
  brand: "text-sky-600 dark:text-sky-300",
  warm: "text-amber-600 dark:text-amber-300",
  cool: "text-emerald-600 dark:text-emerald-300",
  muted: "text-muted",
  rose: "text-rose-600 dark:text-rose-300",
};

function TileShell({
  children,
  variant = "card",
  className = "",
}: {
  children: ReactNode;
  variant?: "card" | "gradient-frame" | "dashed";
  className?: string;
}) {
  if (variant === "gradient-frame") {
    return (
      <section
        className={`rounded-3xl p-px shadow-[var(--shadow-soft)] ${className}`}
        style={{ background: "var(--gradient-brand)" }}
      >
        <div className="rounded-[22px] bg-card p-5">{children}</div>
      </section>
    );
  }
  if (variant === "dashed") {
    return (
      <section
        className={`rounded-3xl border border-dashed border-border bg-card/60 p-5 ${className}`}
      >
        {children}
      </section>
    );
  }
  return (
    <section
      className={`rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] ${className}`}
    >
      {children}
    </section>
  );
}

function Eyebrow({ label, icon: Icon, tone = "muted" }: Eyebrow) {
  return (
    <p
      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] ${toneTextClass[tone]}`}
    >
      {Icon ? <Icon size={11} aria-hidden /> : null}
      {label}
    </p>
  );
}

function TileCTA({
  href,
  children,
  variant = "brand",
}: {
  href: string;
  children: ReactNode;
  variant?: "brand" | "warm" | "cool" | "outline";
}) {
  if (variant === "outline") {
    return (
      <Link
        href={href}
        className="mt-4 block w-full rounded-full border border-border bg-card px-4 py-2 text-center text-sm font-semibold hover:bg-hover"
      >
        {children}
      </Link>
    );
  }
  const bg =
    variant === "warm"
      ? "var(--gradient-warm)"
      : variant === "cool"
        ? "var(--gradient-cool)"
        : "var(--gradient-brand)";
  return (
    <Link
      href={href}
      className="mt-4 block w-full rounded-full px-4 py-2 text-center text-sm font-semibold text-white shadow-[var(--shadow-pop)] transition hover:brightness-110"
      style={{ background: bg }}
    >
      {children}
    </Link>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Individual tiles
// ──────────────────────────────────────────────────────────────────────────────

const dailyPrompts = [
  "What's a line you keep returning to?",
  "A book that wrecked you in the best way?",
  "Quote a sentence that earned a full stop.",
  "Which book aged into a new meaning for you?",
  "A character whose silence said the most.",
  "What did you underline this week?",
  "Pair two unlikely books that secretly share a soul.",
  "A first line that hooked you instantly.",
];

function todaysPrompt() {
  // Deterministic per day so it doesn't flicker on re-render.
  const day = Math.floor(Date.now() / (1000 * 60 * 60 * 24));
  return dailyPrompts[day % dailyPrompts.length];
}

function BrandTile({ authenticated }: { authenticated: boolean }) {
  if (!authenticated) {
    return <JoinReadquestRailPitch />;
  }
  return (
    <TileShell variant="gradient-frame">
      <Eyebrow label={BRAND_SHORT} tone="brand" icon={Sparkles} />
      <p className="mt-2 text-base font-semibold leading-snug">
        For readers who live in the margins.
      </p>
      <p className="mt-2 text-[13px] leading-relaxed text-muted">
        Follow books. Save a readlist. Keep the lines that moved you.
      </p>
      <TileCTA href="/explore">Find your next book</TileCTA>
    </TileShell>
  );
}

function TodaysPromptTile({ signedIn }: { signedIn: boolean }) {
  return (
    <TileShell>
      <Eyebrow label="Today's prompt" tone="warm" icon={Coffee} />
      <p className="mt-2 text-[15px] font-semibold leading-snug">
        {todaysPrompt()}
      </p>
      <p className="mt-1 text-[12px] text-muted">
        Answer it in your memories — nobody else sees them.
      </p>
      {signedIn ? (
        <button
          type="button"
          onClick={openKeepLine}
          className="mt-4 block w-full rounded-full px-4 py-2 text-center text-sm font-semibold text-white shadow-[var(--shadow-pop)] transition hover:brightness-110"
          style={{ background: "var(--gradient-warm)" }}
        >
          Keep a line
        </button>
      ) : null}
    </TileShell>
  );
}

function GeneralTipTile() {
  return (
    <TileShell>
      <Eyebrow label="Tip" icon={Lightbulb} tone="warm" />
      <p className="mt-2 text-[13px] leading-relaxed text-foreground/85">
        Follow books and save them to a shelf — Gists reads those signals
        and gets sharper every day.
      </p>
    </TileShell>
  );
}

function MemoriesTile({ signedIn }: { signedIn: boolean }) {
  return (
    <TileShell>
      <Eyebrow label="Memories" tone="rose" icon={Quote} />
      <p className="mt-2 text-[13px] leading-relaxed text-foreground/85">
        Highlight any passage while you read the gist and keep it. Your
        memories are private — only you ever see them.
      </p>
      {signedIn ? (
        <TileCTA href="/memories" variant="outline">
          Open your memories
        </TileCTA>
      ) : null}
    </TileShell>
  );
}

const gistTips = [
  { icon: ArrowLeftRight, title: "Turn the page", how: "Press the left or right arrow key." },
  { icon: ArrowDown, title: "Next gist", how: "Scroll down, or press the down arrow." },
  { icon: Quote, title: "Save a line", how: "Select it and click “Keep this line”. Only you can see it." },
  { icon: Bookmark, title: "Get better picks", how: "Follow books or add them to your shelf." },
];

/** Every one of these works without signing in. */
const guestTips = [
  {
    icon: BookOpen,
    title: "Read a full gist",
    how: "Start with one on Italian cooking.",
    href: "/book/6a1692201a7ebe6ca701df2b/summary",
  },
  {
    icon: Compass,
    title: "Find a book",
    how: "Search, or see the bestsellers.",
    href: "/explore",
  },
  {
    icon: Lightbulb,
    title: "See how it works",
    how: "And how gists are made.",
    href: "/about",
  },
];

type Tip = {
  icon: ComponentType<{ size?: number }>;
  title: string;
  how: string;
  /** Makes the whole tip a link. */
  href?: string;
};

function TipsTile({ title, tips }: { title: string; tips: Tip[] }) {
  return (
    <TileShell>
      <h2 className="text-[15px] font-bold leading-snug">{title}</h2>
      <ul className="mt-4 space-y-4">
        {tips.map(({ icon: Icon, title: name, how, href }) => {
          const body = (
            <>
              <span
                aria-hidden
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pill text-foreground/80"
              >
                <Icon size={15} />
              </span>
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold leading-snug underline-offset-4 group-hover:underline">
                  {name}
                </span>
                <span className="mt-0.5 block text-[13px] leading-snug text-muted">{how}</span>
              </span>
            </>
          );
          return (
            <li key={name}>
              {href ? (
                <Link
                  href={href}
                  className="group flex gap-3 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  {body}
                </Link>
              ) : (
                <div className="flex gap-3">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </TileShell>
  );
}

function ReelHowToTile() {
  return <TipsTile title="How Gists works" tips={gistTips} />;
}

function SummaryNextTile() {
  return (
    <TileShell>
      <Eyebrow label="Keep going" tone="warm" icon={BookOpen} />
      <p className="mt-2 text-[13px] leading-relaxed text-foreground/85">
        The next gist is a book close to this one. Scroll down and that shelf
        keeps going.
      </p>
      <ul className="mt-3 space-y-1.5 text-[12px] leading-relaxed text-muted">
        <li>· Share sends the page, the title, and an invite.</li>
        <li>· The title opens that book&apos;s page.</li>
      </ul>
    </TileShell>
  );
}

function ExploreDiscoverTile() {
  const chips = ["Fiction", "Memoir", "Sci-fi", "Poetry", "Essays"];
  return (
    <TileShell>
      <Eyebrow label="Discover" tone="cool" icon={Compass} />
      <p className="mt-2 text-[15px] font-semibold leading-snug">
        Pick a mood. Find a book room.
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {chips.map((c) => (
          <Link
            key={c}
            href={`/explore?q=${encodeURIComponent(c)}`}
            className="rounded-full bg-pill px-2.5 py-1 text-[11px] font-semibold text-foreground/80 hover:bg-hover"
          >
            #{c}
          </Link>
        ))}
      </div>
    </TileShell>
  );
}

function ExploreCommunitiesTile() {
  return (
    <TileShell variant="dashed">
      <Eyebrow label="Book rooms" tone="brand" icon={Flame} />
      <p className="mt-2 text-[13px] leading-relaxed text-foreground/85">
        The busiest rooms surface on top. Shelving a book, following it, or
        finishing its gist all count toward the ranking.
      </p>
    </TileShell>
  );
}

/**
 * No CTA here on purpose: only the page itself knows whether this book has a
 * gist yet, and it puts the button next to the cover when it does.
 */
function BookRoomTile() {
  return (
    <TileShell variant="gradient-frame">
      <Eyebrow label="Book room" tone="brand" icon={BookOpen} />
      <p className="mt-2 text-base font-semibold leading-snug">
        The whole book, in one sitting.
      </p>
      <p className="mt-2 text-[13px] leading-relaxed text-muted">
        An AI-written retelling in the book&apos;s own voice — long enough to
        matter, short enough to finish. Keep scrolling and the books next to it
        follow.
      </p>
    </TileShell>
  );
}

function ProfileTipTile({ ownProfile }: { ownProfile: boolean }) {
  return (
    <TileShell>
      <Eyebrow label="Profile" tone="cool" icon={UserRound} />
      <p className="mt-2 text-[13px] leading-relaxed text-foreground/85">
        {ownProfile
          ? "Add a bio and a photo — your shelves say more with a voice behind them."
          : "Hit follow to keep an eye on what they're reading."}
      </p>
    </TileShell>
  );
}

function AdminTile() {
  return (
    <TileShell variant="dashed">
      <Eyebrow label="Admin" tone="rose" icon={Shield} />
      <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-foreground/85">
        <li>
          <Link href="/admin" className="font-semibold underline-offset-4 hover:underline">
            Dashboard
          </Link>{" "}
          — readers, books, and broadcasts at a glance.
        </li>
        <li>Broadcasts land on every reader&apos;s home.</li>
      </ul>
    </TileShell>
  );
}

function FriendsHowToTile() {
  return (
    <TileShell>
      <Eyebrow label="Friends" tone="brand" icon={Users} />
      <p className="mt-2 text-[13px] leading-relaxed text-foreground/85">
        Find a reader, send a request, then message them or bring a few friends
        into a group.
      </p>
      <ul className="mt-3 space-y-1.5 text-[12px] leading-relaxed text-muted">
        <li>· Requests show up here and in your notifications.</li>
        <li>· Shelves are shared; memories never are.</li>
        <li>· Anyone in a group can add their own friends.</li>
      </ul>
    </TileShell>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Route → tile composition
// ──────────────────────────────────────────────────────────────────────────────

function tilesFor(
  pathname: string,
  authenticated: boolean
): ReactNode[] {
  // 1) Routes that should not render a right rail at all.
  if (["/login", "/register", "/about", "/guidelines", "/privacy"].includes(pathname))
    return [];

  // A book's gist reel: the same reading tips as home, plus what the scroll does.
  if (/^\/book\/[^/]+\/summary\/?$/.test(pathname)) {
    return [
      <ReelHowToTile key="gist" />,
      <SummaryNextTile key="next" />,
    ];
  }

  // 2) Per-route compositions. Home keeps announcements + one short tip.
  if (pathname === "/" || pathname.startsWith("/?")) {
    return [<ReelHowToTile key="gist" />];
  }

  if (pathname.startsWith("/explore")) {
    return [
      <ExploreDiscoverTile key="discover" />,
      <ExploreCommunitiesTile key="comm" />,
      <InstallPrompt key="install" variant="card" />,
    ];
  }

  if (/^\/book\/[^/]+\/?$/.test(pathname)) {
    return [
      <BookRoomTile key="book" />,
      <MemoriesTile key="memories" signedIn={authenticated} />,
    ];
  }

  if (pathname.startsWith("/profile/")) {
    return [
      <ProfileTipTile key="profile" ownProfile />,
      <TodaysPromptTile key="prompt" signedIn={authenticated} />,
    ];
  }

  if (pathname === "/memories") {
    return [<TodaysPromptTile key="prompt" signedIn={authenticated} />];
  }

  if (pathname.startsWith("/friends")) {
    return [
      <FriendsHowToTile key="friends" />,
      <GeneralTipTile key="tip" />,
    ];
  }

  if (pathname.startsWith("/admin")) {
    return [<AdminTile key="admin" />, <GeneralTipTile key="tip" />];
  }

  // 3) Fallback for everything else (404, settings, etc.).
  return [
    <BrandTile key="brand" authenticated={authenticated} />,
    <GeneralTipTile key="tip" />,
  ];
}

// ──────────────────────────────────────────────────────────────────────────────
// Exported component
// ──────────────────────────────────────────────────────────────────────────────

export function RightRail() {
  const pathname = usePathname() ?? "/";
  const { status } = useSession();
  const authenticated = status === "authenticated";

  // Home's tips depend on who is reading, so wait rather than show the wrong set.
  if (pathname === "/" && status === "loading") return null;

  // Signed out, home is a welcome page with no gist to give tips about.
  const tiles =
    pathname === "/" && status === "unauthenticated"
      ? [<TipsTile key="guest" title="Have a look around" tips={guestTips} />]
      : tilesFor(pathname, authenticated);
  if (!tiles.length) return null;

  return (
    <aside
      className="sticky top-0 z-10 col-start-3 row-start-1 hidden max-h-[100dvh] min-h-0 min-w-0 flex-col gap-3 self-start overflow-y-auto overscroll-contain py-4 pr-3 layout-wide:flex"
      aria-label="Sidebar"
    >
      <AnnouncementRailStrip />
      {tiles}
    </aside>
  );
}
