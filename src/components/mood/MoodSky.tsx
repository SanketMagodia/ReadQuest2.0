import type { CSSProperties } from "react";
import type { MoodId } from "@/lib/moods";

/** How a mood's light moves. Each one has its own keyframes in globals.css. */
type Motion = "streak" | "rain" | "snow" | "bokeh" | "beam";

type Light = {
  /** Pools of colour, left to right. The first also lights the gist's edge. */
  pools: [string, string, string];
  motion: Motion;
  /** Colours the moving marks cycle through. */
  tones: string[];
  count: number;
  /** Ranges as [min, max]. `size` is px, vw or dvh depending on the motion. */
  size: [number, number];
  seconds: [number, number];
  opacity: [number, number];
};

const LIGHT: Record<MoodId, Light> = {
  "train-window": {
    pools: ["#38bdf8", "#a5b4fc", "#fb923c"],
    motion: "streak",
    tones: ["#ffffff", "#fdba74", "#7dd3fc"],
    count: 9,
    size: [22, 58],
    seconds: [7, 16],
    opacity: [0.45, 0.95],
  },
  "rainy-nook": {
    pools: ["#5b84b8", "#7f95b8", "#8b8fd6"],
    motion: "rain",
    tones: ["#ffffff", "#cbd5e1"],
    count: 26,
    size: [9, 22],
    seconds: [2.4, 5],
    opacity: [0.35, 0.8],
  },
  "beach-drift": {
    pools: ["#22d3ee", "#67e8f9", "#fcd34d"],
    motion: "beam",
    tones: ["#ffffff", "#fef3c7"],
    count: 6,
    size: [8, 20],
    seconds: [9, 17],
    opacity: [0.4, 0.75],
  },
  "snow-window": {
    pools: ["#38bdf8", "#818cf8", "#7dd3fc"],
    motion: "snow",
    tones: ["#ffffff", "#e0f2fe"],
    count: 24,
    size: [6, 20],
    seconds: [14, 30],
    opacity: [0.35, 0.85],
  },
  "midnight-lamp": {
    pools: ["#f59e0b", "#b45309", "#7c3aed"],
    motion: "bokeh",
    tones: ["#fde68a", "#fbbf24"],
    count: 12,
    size: [5, 26],
    seconds: [6, 13],
    opacity: [0.2, 0.55],
  },
  "forest-cabin": {
    pools: ["#10b981", "#047857", "#a3e635"],
    motion: "beam",
    tones: ["#bbf7d0", "#fef9c3"],
    count: 6,
    size: [5, 14],
    seconds: [11, 20],
    opacity: [0.2, 0.45],
  },
  "cafe-corner": {
    pools: ["#f59e0b", "#fbbf24", "#fda4af"],
    motion: "bokeh",
    tones: ["#ffffff", "#fef3c7"],
    count: 10,
    size: [40, 130],
    seconds: [8, 16],
    opacity: [0.3, 0.6],
  },
  "rooftop-dusk": {
    pools: ["#a855f7", "#db2777", "#f97316"],
    motion: "bokeh",
    tones: ["#fdba74", "#f0abfc", "#fde68a"],
    count: 16,
    size: [14, 58],
    seconds: [5, 12],
    opacity: [0.2, 0.5],
  },
};

/** Scattered but fixed, so the server and the browser draw the same thing. */
const scatter = (i: number, salt: number) => ((i * 61 + salt * 37 + i * i * 7) % 101) / 100;
const pick = ([min, max]: [number, number], at: number) =>
  Number((min + (max - min) * at).toFixed(2));

/** Set on the shell, because the gist sheet is lit by the same colours. */
export function moodLightVars(mood: MoodId) {
  const [a, b, c] = LIGHT[mood].pools;
  return { "--light-1": a, "--light-2": b, "--light-3": c } as CSSProperties;
}

/**
 * The reader's mood as light along the top of the screen, behind the sidebar
 * and around the gist. It is fixed to the viewport, so gists swipe past in
 * front of it. Deliberately abstract: no objects, only colour and movement.
 */
export function MoodSky({ mood }: { mood: MoodId }) {
  const light = LIGHT[mood];
  return (
    <div aria-hidden className="rq-light">
      <div className="rq-light-tail" />
      <div className="rq-light-field">
        <span className="rq-light-pool" />
        <span className="rq-light-pool" />
        <span className="rq-light-pool" />
        {Array.from({ length: light.count }, (_, i) => {
          const seconds = pick(light.seconds, scatter(i, 3));
          return (
            <span
              key={i}
              className={`rq-light-mark rq-light-mark--${light.motion}`}
              style={
                {
                  "--x": `${Math.round(((i + scatter(i, 1)) / light.count) * 100)}%`,
                  "--y": `${Math.round(scatter(i, 2) * 62)}%`,
                  "--size": pick(light.size, scatter(i, 4)),
                  "--thin": pick([1, 3.5], scatter(i, 5)),
                  "--o": pick(light.opacity, scatter(i, 6)),
                  "--t": `${seconds}s`,
                  // Negative, so the light is already mid-flow on arrival.
                  "--d": `${(-seconds * scatter(i, 7)).toFixed(2)}s`,
                  "--tone": light.tones[i % light.tones.length],
                } as CSSProperties
              }
            />
          );
        })}
      </div>
    </div>
  );
}
