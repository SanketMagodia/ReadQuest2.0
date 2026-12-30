"use client";

import { useSession } from "next-auth/react";
import { useMood } from "@/components/mood/MoodProvider";
import { MoodSwitcher } from "@/components/mood/MoodSwitcher";

/**
 * The reader's own mood picker, signed in or not: a row in the sidebar, or a
 * small button in a top bar.
 */
export function MoodMenu({
  variant = "row",
  docked = false,
}: {
  variant?: "row" | "bar";
  docked?: boolean;
}) {
  const { status } = useSession();
  const { ownMood, chooseMood } = useMood();

  return (
    <MoodSwitcher
      value={ownMood}
      onChange={(m) => void chooseMood(m)}
      variant={variant}
      docked={docked}
      guest={status !== "authenticated"}
    />
  );
}
