"use client";

import { useSession } from "next-auth/react";
import { useMood } from "@/components/mood/MoodProvider";
import { MoodSwitcher } from "@/components/mood/MoodSwitcher";
import { isMoodId, type MoodId } from "@/lib/moods";

/**
 * Reading-mood picker in the wide-layout sidebar, listed under Notifications.
 * Guests don't get it — they have no mood to save.
 */
export function SidebarMood({ docked = false }: { docked?: boolean }) {
  const { status } = useSession();
  const { ownMood, setOwnMood } = useMood();

  if (status !== "authenticated") return null;

  const value: "" | MoodId = isMoodId(ownMood) ? ownMood : "";

  async function save(next: "" | MoodId) {
    const prev = value;
    setOwnMood(next);
    const res = await fetch("/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mood: next }),
    });
    if (!res.ok) setOwnMood(prev);
  }

  return (
    <MoodSwitcher
      value={value}
      onChange={(m) => void save(m)}
      variant="row"
      docked={docked}
    />
  );
}
