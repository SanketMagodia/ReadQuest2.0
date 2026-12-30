"use client";

import {
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import Image from "next/image";
import {
  BookOpen,
  Compass,
  LogIn,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  UserRound,
  Users,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { isGistPage } from "@/lib/keep-line";
import { cn } from "@/lib/utils";
import { MY_SPACE } from "@/lib/brand";
import { MOOD_MAP, isMoodId } from "@/lib/moods";
import { isNavDocked, setNavDocked, subscribeNavDock } from "@/lib/nav-dock";
import { TheGistClubLogo } from "@/components/brand/TheGistClubLogo";
import { RightRail } from "./RightRail";
import { NotificationsBell } from "./NotificationsBell";
import { KeepLineBubble } from "@/components/memories/KeepLineBubble";
import { MessagesBubble } from "@/components/dm/MessagesBubble";
import { JoinReadquestSidebarCard } from "@/components/auth/UnlockFeatures";
import { SidebarFooter } from "@/components/layout/SidebarFooter";
import { useDockSwell } from "@/components/layout/use-dock-swell";
import { SidebarAccount } from "@/components/layout/SidebarAccount";
import { SignOutButton } from "@/components/layout/SignOutButton";
import { MoodSky, moodLightVars } from "@/components/mood/MoodSky";
import { useMood } from "@/components/mood/MoodProvider";
import { MoodMenu } from "@/components/mood/MoodMenu";

import type { LucideIcon } from "lucide-react";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

/**
 * Home is the personalized gist stream; the searchable library lives at /explore.
 * The reader's own space and sign-in are at the foot of the sidebar.
 */
const navMain: NavItem[] = [
  { href: "/", label: "Gists", icon: BookOpen },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/friends", label: "Friends", icon: Users },
];

function navActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

const TAB_CLASS =
  "rq-glass-item flex min-w-0 flex-1 basis-0 flex-col items-center justify-center rounded-full py-[3px] text-[10px] font-semibold leading-3";

/** Feeds the pointer position to the hover sheen in `.rq-glass-item`. */
function trackSheen(e: PointerEvent<HTMLElement>) {
  if (e.pointerType === "touch") return;
  const box = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--sheen-x", `${e.clientX - box.left}px`);
  e.currentTarget.style.setProperty("--sheen-y", `${e.clientY - box.top}px`);
}

/**
 * The drop of glass behind the current nav item. One element slides between
 * items, so it relies on every item in the list being the same size.
 */
function GlassLens({ index, axis }: { index: number; axis: "x" | "y" }) {
  return (
    <span
      aria-hidden
      className={`rq-lens rq-lens--${axis}`}
      data-hidden={index < 0 || undefined}
      style={{ "--i": Math.max(index, 0) } as CSSProperties}
    >
      {/* Re-keyed so the stretch replays on every move. */}
      <span key={index} className="rq-lens-body" />
    </span>
  );
}

/**
 * One stop on the sidebar. Collapsed, it takes part in the swell and its name
 * pops out beside it; open, it is just a wrapper.
 */
function SideItem({
  label,
  docked,
  children,
}: {
  label: string;
  docked: boolean;
  children: ReactNode;
}) {
  return (
    <div data-dock-item className="rq-side-item relative">
      {children}
      {/* The control inside carries its own accessible name. */}
      {docked ? (
        <span aria-hidden className="rq-dock-label">
          {label}
        </span>
      ) : null}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const guest = status === "unauthenticated";
  const username = session?.user?.username;
  const avatar = session?.user?.image ?? "";
  const loggedIn = Boolean(session?.user?.id);
  const { activeMood, ownMood } = useMood();
  const docked = useSyncExternalStore(subscribeNavDock, isNavDocked, () => false);
  const { railRef, swell, settle } = useDockSwell<HTMLDivElement>();
  // Set once the reader has used the toggle: focus then follows the button to
  // its new spot, which a plain page load must not do.
  const [toggled, setToggled] = useState(false);
  const toggleDock = () => {
    settle();
    setToggled(true);
    setNavDocked(!docked);
  };
  // Behind the gists and the information pages; Explore paints its own scene.
  const skyMood = ["/", "/about", "/guidelines", "/privacy"].includes(pathname)
    ? activeMood
    : "";
  // Fetched whole ahead of time, so Friends opens without a loading screen.
  // Gists is left out: each fetch of it builds a fresh set.
  const ready = (href: string) => (loggedIn && href === "/friends" ? true : undefined);
  const activeIndex = navMain.findIndex((n) => navActive(pathname, n.href));
  // The reader's own pages only: someone else's profile isn't their space.
  const inMySpace =
    Boolean(username) &&
    (pathname === "/memories" ||
      pathname.toLowerCase() === `/profile/${username}`.toLowerCase());
  // The profile tab sits after the main items in the bottom bar.
  const tabIndex = inMySpace ? navMain.length : activeIndex;

  return (
    <div
      data-mood-sky={skyMood || undefined}
      style={skyMood ? moodLightVars(skyMood) : undefined}
      // `isolate` gives the sky a floor to sit on: without it, its negative
      // z-index would drop it behind the body background.
      // Column widths live in globals.css: equal sides while the sidebar is
      // open, and the page takes over the room when it is collapsed.
      className="rq-shell isolate mx-auto flex min-h-full w-full max-w-7xl px-3 layout-wide:grid layout-wide:max-w-none layout-wide:gap-x-3 layout-wide:px-0"
    >
      {skyMood ? <MoodSky key={skyMood} mood={skyMood} /> : null}

      {/* Wide layout sidebar (landscape tablets / desktops) */}
      <aside className="sticky top-0 z-20 col-start-1 row-start-1 hidden h-[100dvh] min-w-0 self-start layout-wide:block">
        <div
          ref={railRef}
          data-docked={docked || undefined}
          onPointerMove={docked ? swell : undefined}
          onPointerLeave={docked ? settle : undefined}
          className="rq-sidebar relative flex h-full min-h-0 flex-col border-r border-border/50 bg-background/75 py-4 backdrop-blur"
        >
          {docked ? (
            // Same total height as the open header, so nothing below it moves.
            <div className="rq-side-swap -mt-1 mb-3 h-10 shrink-0 px-2">
              <SideItem label="Expand sidebar" docked>
                <button
                  type="button"
                  autoFocus={toggled}
                  onClick={toggleDock}
                  aria-label="Expand sidebar"
                  className="rq-glass-item rq-dock-scale flex h-10 w-full items-center rounded-full px-4"
                >
                  <PanelLeftOpen size={20} aria-hidden strokeWidth={1.9} className="rq-glass-icon" />
                </button>
              </SideItem>
            </div>
          ) : (
            <div className="mb-4 flex h-8 shrink-0 items-center justify-between gap-1 pl-4 pr-2">
              <TheGistClubLogo height={36} priority />
              <div className="rq-side-swap flex items-center gap-1">
                <button
                  type="button"
                  autoFocus={toggled}
                  onClick={toggleDock}
                  aria-label="Collapse sidebar"
                  title="Collapse sidebar"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-muted outline-none transition hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  <PanelLeftClose size={17} aria-hidden />
                </button>
              </div>
            </div>
          )}

          <nav
            // The vertical padding keeps the lens shadow clear of the scroll
            // clip. Collapsed, nothing may clip: icons swell past the edge.
            className={cn(
              "flex min-h-0 flex-1 flex-col gap-1 px-2 py-1",
              docked ? "overflow-visible" : "overflow-y-auto overflow-x-hidden overscroll-contain"
            )}
            aria-label="Primary"
          >
            <div className="relative flex flex-col gap-1">
              <GlassLens index={activeIndex} axis="y" />
              {navMain.map((item, i) => {
                const Icon = item.icon;
                const active = i === activeIndex;
                return (
                  <SideItem key={item.href} label={item.label} docked={docked}>
                    <Link
                      href={item.href}
                      prefetch={ready(item.href)}
                      aria-current={active ? "page" : undefined}
                      onPointerMove={trackSheen}
                      className="rq-glass-item rq-dock-scale flex h-[var(--side-row)] items-center gap-4 rounded-full px-4 text-[16px] font-semibold"
                    >
                      <Icon
                        size={20}
                        aria-hidden
                        strokeWidth={active ? 2.4 : 1.9}
                        className="rq-glass-icon shrink-0"
                      />
                      <span className="rq-side-label">{item.label}</span>
                    </Link>
                  </SideItem>
                );
              })}
            </div>

            {username || guest ? (
              <div className="mt-2 flex flex-col gap-1 border-t border-border/70 pt-4">
                {username ? (
                  <SideItem label="Notifications" docked={docked}>
                    <NotificationsBell variant="sidebar" />
                  </SideItem>
                ) : null}
                <SideItem
                  label={
                    isMoodId(ownMood)
                      ? `Reading mood: ${MOOD_MAP[ownMood].label}`
                      : "Reading mood"
                  }
                  docked={docked}
                >
                  <MoodMenu docked={docked} />
                </SideItem>
                {session?.user?.role === "admin" ? (
                  <SideItem label="Admin" docked={docked}>
                    <Link
                      href="/admin"
                      aria-current={navActive(pathname, "/admin") ? "page" : undefined}
                      onPointerMove={trackSheen}
                      className="rq-glass-item rq-dock-scale flex h-[var(--side-row)] items-center gap-4 rounded-full px-4 text-[16px] font-semibold"
                    >
                      <Shield
                        size={20}
                        aria-hidden
                        strokeWidth={1.9}
                        className="rq-glass-icon shrink-0"
                      />
                      <span className="rq-side-label">Admin</span>
                    </Link>
                  </SideItem>
                ) : null}
              </div>
            ) : null}
          </nav>

          <div className="mt-auto shrink-0 space-y-2">
            {!username && !docked ? <JoinReadquestSidebarCard /> : null}
            {username ? (
              <SideItem label={MY_SPACE} docked={docked}>
                <SidebarAccount docked={docked} active={inMySpace} />
              </SideItem>
            ) : (
              <SidebarAccount docked={docked} />
            )}
            {docked ? (
              // As tall as the footer it stands in for, so the avatar above
              // doesn't shift when the sidebar opens or closes.
              <div className="rq-side-foot">
                {username ? (
                  <div className="rq-side-swap px-2">
                    <SideItem label="Sign out" docked>
                      <SignOutButton username={username} docked />
                    </SideItem>
                  </div>
                ) : null}
                {guest ? (
                  <div className="rq-side-swap px-2">
                    <SideItem label="Sign in" docked>
                      <Link
                        href="/login"
                        aria-label="Sign in"
                        className="rq-glass-item rq-dock-scale flex h-[var(--side-row)] items-center rounded-full px-4"
                      >
                        <LogIn
                          size={20}
                          aria-hidden
                          strokeWidth={1.9}
                          className="rq-glass-icon shrink-0"
                        />
                      </Link>
                    </SideItem>
                  </div>
                ) : null}
              </div>
            ) : (
              // Held at full width so its lines don't re-wrap while it opens.
              <div className="rq-side-swap overflow-hidden">
                <div className="w-[var(--side-w)]">
                  <SidebarFooter />
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main column. `min-w-0` is critical: without it, any unbreakable long
          string (URLs, code) in children would force this flex item wider
          than its share and overflow the whole shell on narrow phones. */}
      <main className="rq-main min-h-[100dvh] min-w-0 flex-1 pb-[var(--bottomnav-h)] layout-wide:col-start-2 layout-wide:row-start-1 layout-wide:w-full layout-wide:justify-self-center layout-wide:pb-8">
        {/* Compact layout top bar (phones + portrait tablets).
            Pared back to a wordmark on the left and the bell on the right
            edge; account actions moved to the profile cover's menu. Its
            height is pinned to `--topbar-h` because the Explore search dock
            sticks directly beneath it. */}
        <div className="rq-frost sticky top-0 z-30 -mx-3 flex h-[var(--topbar-h)] items-center justify-between gap-2 border-b border-border/70 px-3 layout-wide:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <TheGistClubLogo height={30} />
          </div>
          <div className="flex items-center gap-1.5">
            {/* Signed in, it lives in My space. */}
            {guest ? <MoodMenu variant="bar" /> : null}
            <NotificationsBell variant="topbar" />
          </div>
        </div>
        {children}
      </main>

      {/* Right rail (lg+) — content adapts per route. */}
      <RightRail />

      {/* Compact layout bottom nav: a floating glass capsule. It has to fit
          inside `--bottomnav-h`, which the page and the gist reel reserve. */}
      <nav
        aria-label="Bottom"
        className={cn(
          "rq-glass-bar fixed inset-x-7 bottom-[calc(0.5rem+env(safe-area-inset-bottom,0px))] z-40 mx-auto max-w-[22rem] rounded-full p-[3px] layout-wide:hidden",
          // The next gist waits behind it there, so the glass is clearer.
          isGistPage(pathname) && "rq-glass-bar--clear"
        )}
      >
        <div className="relative flex">
          <GlassLens index={tabIndex} axis="x" />
          {navMain.map((item, i) => {
            const Icon = item.icon;
            const active = i === tabIndex;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={ready(item.href)}
                aria-current={active ? "page" : undefined}
                onPointerMove={trackSheen}
                className={TAB_CLASS}
              >
                <span className="rq-glass-icon flex h-6 w-6 items-center justify-center">
                  <Icon size={20} aria-hidden strokeWidth={active ? 2.4 : 1.9} />
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
          <Link
            href={username ? `/profile/${username}` : "/login"}
            prefetch={username ? true : undefined}
            aria-current={inMySpace ? "page" : undefined}
            onPointerMove={trackSheen}
            className={TAB_CLASS}
          >
            <span className="rq-glass-icon flex h-6 w-6 items-center justify-center">
              {avatar ? (
                <Image
                  src={avatar}
                  alt=""
                  width={22}
                  height={22}
                  className={cn(
                    "h-[22px] w-[22px] rounded-full object-cover",
                    inMySpace && "ring-2 ring-[var(--brand-1)]"
                  )}
                />
              ) : (
                <UserRound
                  size={20}
                  aria-hidden
                  strokeWidth={inMySpace ? 2.4 : 1.9}
                />
              )}
            </span>
            <span className="whitespace-nowrap">{username ? MY_SPACE : "Sign in"}</span>
          </Link>
        </div>
      </nav>

      {username ? (
        <>
          <KeepLineBubble />
          <MessagesBubble />
        </>
      ) : null}
    </div>
  );
}
