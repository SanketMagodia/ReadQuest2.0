import type { ReactNode } from "react";
import Link from "next/link";
import { readingSerif } from "@/lib/reading-font";
import { cn } from "@/lib/utils";

const PAGES = [
  { href: "/about", label: "About" },
  { href: "/guidelines", label: "Guidelines" },
  { href: "/privacy", label: "Privacy" },
] as const;

/**
 * About, Guidelines and Privacy: one sheet of paper each, set like a gist and
 * readable top to bottom, with nothing folded away.
 */
export function InfoPage({
  current,
  title,
  lead,
  children,
}: {
  current: (typeof PAGES)[number]["href"];
  title: string;
  lead: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("rq-paper rq-paper--page", readingSerif.variable)}>
      <article className="rq-paper-sheet px-5 pb-16 pt-5 layout-wide:px-12 layout-wide:pb-20 layout-wide:pt-7">
        <div className="mx-auto max-w-[38rem]">
          <nav aria-label="Site information" className="-mx-1 flex gap-6 px-1 text-[14px]">
            {PAGES.map((p) => (
              <Link
                key={p.href}
                href={p.href}
                aria-current={p.href === current ? "page" : undefined}
                className={cn(
                  "border-b-2 py-2 transition",
                  p.href === current
                    ? "border-[var(--brand-1)] font-semibold"
                    : "border-transparent text-muted hover:text-foreground"
                )}
              >
                {p.label}
              </Link>
            ))}
          </nav>
          <h1 className="font-display mt-9 text-[30px] font-bold leading-[1.15] layout-wide:mt-12 layout-wide:text-[40px]">
            {title}
          </h1>
          <p className="mt-3 text-[16px] leading-relaxed text-muted layout-wide:text-[17px]">
            {lead}
          </p>
          <div className="mt-9 space-y-9 layout-wide:mt-11 layout-wide:space-y-11">{children}</div>
        </div>
      </article>
    </div>
  );
}

export function InfoSection({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20">
      <h2 className="font-display text-[20px] font-bold leading-snug layout-wide:text-[22px]">
        {title}
      </h2>
      <div className="rq-info-prose mt-2.5">{children}</div>
    </section>
  );
}

/** A name and what it means, one under the other, with a hairline between. */
export function InfoList({ items }: { items: { name: string; text: ReactNode }[] }) {
  return (
    <dl className="divide-y divide-border/70 border-y border-border/70">
      {items.map((i) => (
        <div
          key={i.name}
          className="py-3.5 layout-wide:grid layout-wide:grid-cols-[9.5rem_minmax(0,1fr)] layout-wide:gap-5"
        >
          <dt>{i.name}</dt>
          <dd className="mt-0.5 layout-wide:mt-0">{i.text}</dd>
        </div>
      ))}
    </dl>
  );
}
