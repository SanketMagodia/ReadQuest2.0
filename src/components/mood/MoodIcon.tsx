import {
  CloudRain,
  Coffee,
  LampDesk,
  Snowflake,
  Sunset,
  TrainFront,
  TreePalm,
  TreePine,
  type LucideIcon,
} from "lucide-react";
import { MOOD_MAP, type MoodId } from "@/lib/moods";

const ICONS: Record<MoodId, LucideIcon> = {
  "rainy-nook": CloudRain,
  "beach-drift": TreePalm,
  "snow-window": Snowflake,
  "midnight-lamp": LampDesk,
  "forest-cabin": TreePine,
  "cafe-corner": Coffee,
  "train-window": TrainFront,
  "rooftop-dusk": Sunset,
};

/** A mood's line icon. Decorative: the mood's name always sits beside it. */
export function MoodIcon({
  mood,
  size = 16,
  tinted = true,
  className,
}: {
  mood: MoodId;
  size?: number;
  /** Leans toward the mood's own color; off, it matches the text around it. */
  tinted?: boolean;
  className?: string;
}) {
  const Icon = ICONS[mood];
  return (
    <Icon
      size={size}
      strokeWidth={1.9}
      aria-hidden
      className={className}
      // Mixed with the surrounding text color so it holds up on light and dark.
      style={
        tinted
          ? { color: `color-mix(in srgb, ${MOOD_MAP[mood].swatch[0]} 60%, currentColor)` }
          : undefined
      }
    />
  );
}
