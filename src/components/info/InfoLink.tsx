import type { ReactNode } from "react";
import Link from "next/link";

export function InfoLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="font-semibold underline decoration-[var(--brand-1)] decoration-2 underline-offset-4 transition hover:text-[var(--brand-1)]"
    >
      {children}
    </Link>
  );
}
