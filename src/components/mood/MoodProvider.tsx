"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useTheme } from "next-themes";
import { useSession } from "next-auth/react";
import {
  DEFAULT_GUEST_MOOD,
  GUEST_MOOD_KEY,
  MOOD_CACHE_KEY,
  MOOD_MAP,
  MOOD_VAR_KEYS,
  MOOD_VARS_CACHE_KEY,
  isMoodId,
  moodVars,
  type MoodId,
} from "@/lib/moods";

type MoodValue = "" | MoodId;

type MoodContextValue = {
  /**
   * The reader's own mood, which themes the whole app for them: the one on
   * their account when signed in, the one on this device when signed out.
   */
  ownMood: MoodValue;
  /** The mood currently painted on screen (preview overrides own). */
  activeMood: MoodValue;
  /** Update own mood locally after saving it on the server. */
  setOwnMood: (mood: MoodValue) => void;
  /**
   * The reader chose a mood: shows it at once, then keeps it on their account,
   * or on this device when signed out.
   */
  chooseMood: (mood: MoodValue) => Promise<void>;
  /**
   * Temporarily theme the app to another reader's mood (e.g. while viewing
   * their profile). Pass null to drop the preview and fall back to own mood.
   */
  previewMood: (mood: MoodValue | null) => void;
};

const MoodContext = createContext<MoodContextValue | null>(null);

export function useMood(): MoodContextValue {
  const ctx = useContext(MoodContext);
  if (!ctx) throw new Error("useMood must be used within MoodProvider");
  return ctx;
}

function cacheMood(mood: MoodValue, vars: Record<string, string> | null) {
  try {
    if (!mood || !vars) {
      localStorage.removeItem(MOOD_CACHE_KEY);
      localStorage.removeItem(MOOD_VARS_CACHE_KEY);
      return;
    }
    localStorage.setItem(MOOD_CACHE_KEY, mood);
    localStorage.setItem(MOOD_VARS_CACHE_KEY, JSON.stringify(vars));
  } catch {
    // Private mode / storage disabled — the mood just repaints on load.
  }
}

function readMood(key: string): MoodValue {
  try {
    const m = localStorage.getItem(key);
    return isMoodId(m) ? m : "";
  } catch {
    return "";
  }
}

function keepGuestMood(mood: MoodValue) {
  try {
    if (mood) localStorage.setItem(GUEST_MOOD_KEY, mood);
    else localStorage.removeItem(GUEST_MOOD_KEY);
  } catch {
    // Storage disabled: the choice lasts until the page is reloaded.
  }
}

async function saveMood(mood: MoodValue) {
  try {
    const res = await fetch("/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mood }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function paintMood(mood: MoodValue) {
  const el = document.documentElement;
  if (!mood) {
    for (const key of MOOD_VAR_KEYS) el.style.removeProperty(key);
    el.removeAttribute("data-mood");
    cacheMood("", null);
    return;
  }
  const vars = moodVars(mood);
  for (const [key, value] of Object.entries(vars)) {
    el.style.setProperty(key, value);
  }
  el.setAttribute("data-mood", mood);
  cacheMood(mood, vars);
}

export function MoodProvider({ children }: { children: ReactNode }) {
  const { setTheme } = useTheme();
  const { status } = useSession();
  const [ownMood, setOwnMood] = useState<MoodValue>("");
  const [preview, setPreview] = useState<MoodValue | null>(null);
  /**
   * False until the mood is actually known. `status` sits on "loading" on
   * every hard refresh and again whenever NextAuth revalidates the session,
   * and treating that as "signed out" is what made the app flash the guest
   * palette and flip light/dark mid-navigation.
   */
  const [resolved, setResolved] = useState(false);
  const activeMood: MoodValue = preview ?? ownMood;

  useEffect(() => {
    // Whatever MoodPrePaint already put on screen, so React agrees with it.
    const cached = readMood(MOOD_CACHE_KEY);
    if (cached) setOwnMood(cached);
  }, []);

  useEffect(() => {
    if (status === "loading") return;
    if (status !== "authenticated") {
      setOwnMood(readMood(GUEST_MOOD_KEY) || DEFAULT_GUEST_MOOD);
      setResolved(true);
      return;
    }
    let alive = true;
    fetch("/api/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { user?: { mood?: string } } | null) => {
        if (!alive) return;
        // No answer: keep whatever is painted rather than snapping to default.
        if (data?.user) {
          const m = data.user.mood;
          const picked = readMood(GUEST_MOOD_KEY);
          if (isMoodId(m)) {
            setOwnMood(m);
          } else {
            // Nothing on the account yet: what they picked before signing in
            // comes along. Only once, so clearing it later sticks.
            setOwnMood(picked);
            if (picked) {
              void saveMood(picked).then((ok) => {
                if (ok) keepGuestMood("");
              });
            }
          }
        }
        setResolved(true);
      })
      .catch(() => {
        if (alive) setResolved(true);
      });
    return () => {
      alive = false;
    };
  }, [status]);

  // Nothing repaints until the mood is known: the pre-paint script has the
  // right palette up already, so an early repaint would only cause a flash.
  useEffect(() => {
    if (!resolved) return;
    paintMood(activeMood);
  }, [activeMood, resolved]);

  // Kept separate from painting: a mood also dictates light or dark. Without
  // one, the reader's device decides.
  useEffect(() => {
    if (!resolved) return;
    setTheme(activeMood ? MOOD_MAP[activeMood].theme : "system");
  }, [activeMood, setTheme, resolved]);

  const previewMood = useCallback((mood: MoodValue | null) => {
    setPreview(mood);
  }, []);

  const chooseMood = useCallback(
    async (mood: MoodValue) => {
      // On someone's profile their mood is showing; the reader's pick wins.
      setPreview(null);
      setOwnMood(mood);
      if (status !== "authenticated") {
        keepGuestMood(mood);
        return;
      }
      if (!(await saveMood(mood))) setOwnMood(ownMood);
    },
    [ownMood, status]
  );

  const value = useMemo<MoodContextValue>(
    () => ({ ownMood, activeMood, setOwnMood, chooseMood, previewMood }),
    [ownMood, activeMood, chooseMood, previewMood]
  );

  return <MoodContext.Provider value={value}>{children}</MoodContext.Provider>;
}
