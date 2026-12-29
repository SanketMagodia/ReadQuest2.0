import { cn } from "@/lib/utils";

/**
 * The loading screen: an ink bird flapping past the sun, and one quiet line.
 * Everything is drawn here, so it paints before any request comes back. The
 * motion lives in `globals.css` under "Loading bird".
 */
export function BirdLoader({ label, className }: { label: string; className?: string }) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={cn(
        "flex flex-col items-center justify-center px-6 text-center",
        // As tall as the gist page, so the bird holds still when one loading
        // screen hands over to the next.
        className ??
          "min-h-[calc(100dvh-var(--topbar-h)-var(--bottomnav-h)-2rem)] pt-12 layout-wide:min-h-[calc(100dvh-3rem)] layout-wide:pt-[4.75rem]"
      )}
    >
      <svg
        viewBox="0 0 240 140"
        aria-hidden
        className="w-[250px] max-w-full overflow-visible text-foreground"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.1}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Not quite round, as if filled in by hand. */}
        <path
          className="rq-bird-sun"
          stroke="none"
          d="M181 15 C198 14 211 27 211 44 C212 61 199 74 182 74 C165 75 152 62 152 45 C151 28 164 16 181 15 Z"
        />

        <g className="rq-bird-air">
          <path pathLength={1} d="M54 71 C44 67 35 74 25 70 C19 68 14 69 9 71" />
          <path pathLength={1} d="M80 107 C66 112 55 101 41 106 C31 110 32 119 39 118 C44 117 43 111 38 111" />
          <path pathLength={1} d="M78 45 C68 41 60 48 48 44" />
        </g>

        <g className="rq-bird">
          <path
            className="rq-bird-wing rq-bird-wing--far"
            d="M151 63 C153 42 148 21 131 5 C127 12 125 19 126 26 C122 32 122 40 126 46 C124 54 126 61 131 68"
          />
          <path
            className="rq-bird-body"
            d="M170 67 L161 63 C157 57 149 56 143 60 C134 66 121 71 107 76 C94 80 80 81 62 78 C67 81 71 83 75 85 C71 87 67 89 63 92 C80 93 97 92 113 90 C133 87 151 82 161 70 Z"
          />
          <circle cx="153.5" cy="64" r="1.5" fill="currentColor" stroke="none" />
          <path
            className="rq-bird-wing"
            d="M139 70 C136 48 122 27 93 14 C92 22 94 29 98 34 C97 40 99 46 104 50 C103 57 106 63 111 66 C111 72 113 77 118 81"
          />
        </g>
      </svg>
      <p className="mt-5 text-[14px] text-muted">{label}</p>
    </div>
  );
}
