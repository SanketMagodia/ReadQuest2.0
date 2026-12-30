"use client";

import Link from "next/link";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { UserRound } from "lucide-react";
import { MY_SPACE } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { SignOutButton } from "@/components/layout/SignOutButton";

/**
 * The reader's own corner at the foot of the sidebar: one click to their
 * shelves, lists and memories, with sign-out beside it. Collapsed, only the
 * avatar shows and AppShell puts sign-out further down the rail.
 */
export function SidebarAccount({
  docked = false,
  active = false,
}: {
  docked?: boolean;
  /** The reader is already somewhere in their space. */
  active?: boolean;
}) {
  const { data: session, status } = useSession();

  // Reserve the row while the session resolves so the sidebar doesn't jump.
  if (status === "loading") {
    return (
      <div className="px-2 pb-1">
        <div className="flex items-center gap-2.5 p-1.5">
          <span className="h-9 w-9 shrink-0 rounded-full skeleton-shimmer" />
          {docked ? null : <span className="h-6 flex-1 rounded-full skeleton-shimmer" />}
        </div>
      </div>
    );
  }

  // Signed out, the join card directly above already carries "Get started" and
  // "Sign in" — a second set of buttons here would just compete with it.
  const username = session?.user?.username;
  if (!username) return null;
  const image = session.user.image ?? "";

  return (
    <div className="relative flex items-center gap-0.5 px-2 pb-1">
      <Link
        href={`/profile/${username}`}
        prefetch
        aria-label={MY_SPACE}
        aria-current={active ? "page" : undefined}
        className={cn(
          "rq-dock-scale flex min-w-0 flex-1 items-center gap-2.5 rounded-full p-1.5 pr-2 outline-none transition focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
          active && !docked ? "bg-hover" : "hover:bg-hover"
        )}
      >
        <span
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-pill text-muted",
            active ? "ring-2 ring-[var(--brand-1)]" : "ring-1 ring-border/70"
          )}
        >
          {image ? (
            <Image
              src={image}
              alt=""
              width={36}
              height={36}
              className="h-full w-full object-cover"
            />
          ) : (
            <UserRound size={17} aria-hidden />
          )}
        </span>
        <span className="rq-side-label min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-semibold leading-tight">
            {MY_SPACE}
          </span>
          <span className="block truncate text-[11.5px] leading-tight text-muted">
            @{username}
          </span>
        </span>
      </Link>
      {docked ? null : <SignOutButton username={username} />}
    </div>
  );
}
