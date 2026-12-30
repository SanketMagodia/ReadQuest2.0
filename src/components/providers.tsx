"use client";

import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";
import { DmProvider } from "@/components/dm/DmProvider";
import { MoodProvider } from "@/components/mood/MoodProvider";
import { THEME_KEY } from "@/lib/moods";
import { AnalyticsIdentity } from "@/components/analytics/AnalyticsIdentity";

export function Providers({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // Checking again on every return to the tab signs the page out whenever the
    // connection isn't back yet, and it stays that way until a reload.
    <SessionProvider refetchOnWindowFocus={false}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem storageKey={THEME_KEY}>
        <AnalyticsIdentity />
        <MoodProvider>
          <DmProvider>{children}</DmProvider>
        </MoodProvider>
      </ThemeProvider>
    </SessionProvider>
  );
}
