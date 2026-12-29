import Image from "next/image";
import { UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";

export type Face = { name: string; username: string; image?: string | null };

function One({ face, size, className }: { face: Face; size: number; className?: string }) {
  if (face.image) {
    return (
      <Image
        src={face.image}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={cn("shrink-0 rounded-full object-cover", className)}
      />
    );
  }
  const initials = (face.name || face.username)
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: "var(--gradient-brand)",
      }}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-bold text-white",
        className
      )}
    >
      {initials}
    </span>
  );
}

/** One face, or two overlapping ones for a group. */
export function ChatAvatar({
  people,
  isGroup = false,
  size = 44,
  className,
}: {
  people: Face[];
  isGroup?: boolean;
  size?: number;
  className?: string;
}) {
  if (!people.length) {
    return (
      <span
        aria-hidden
        style={{ width: size, height: size }}
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full bg-pill text-muted",
          className
        )}
      >
        <UsersRound size={size * 0.45} />
      </span>
    );
  }
  if (!isGroup || people.length === 1) {
    return <One face={people[0]} size={size} className={className} />;
  }
  const small = Math.round(size * 0.68);
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className={cn("relative block shrink-0", className)}
    >
      <One face={people[1]} size={small} className="absolute right-0 top-0" />
      <One
        face={people[0]}
        size={small}
        className="absolute bottom-0 left-0 ring-2 ring-[var(--card)]"
      />
    </span>
  );
}
