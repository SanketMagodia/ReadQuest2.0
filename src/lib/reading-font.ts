import { Source_Serif_4 } from "next/font/google";

/**
 * The serif long reading is set in. Put `readingSerif.variable` on a wrapper
 * wherever `.rq-reel-prose` or `.rq-info-prose` is used; pages without it
 * don't pay for the font.
 */
export const readingSerif = Source_Serif_4({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-reading-serif",
  display: "swap",
});
