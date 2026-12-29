import Image from "next/image";
import Link from "next/link";
import { BRAND_TAGLINE } from "@/lib/brand";

/** Books most readers will know, from /public/showcase. Decorative only. */
const SHELF = [
  "gilead.jpg",
  "malice.jpg",
  "alchemist.jpg",
  "morisaki.jpg",
  "NeverLetmeGo.jpg",
  "psymoney.jpg",
  "anxiousppl.jpg",
  "the-power-of-discipline-cover.png",
];

/** Signed-out gist page: what this place is, and the way in. */
export function GistLobby() {
  return (
    <div className="rq-paper rq-paper--page">
      <div className="rq-paper-sheet flex flex-col items-center justify-center overflow-hidden pt-10 text-center">
        <div className="w-full max-w-[34rem] px-6">
          <h1 className="font-display text-[32px] font-bold leading-[1.12] layout-wide:text-[44px]">
            {BRAND_TAGLINE}
          </h1>
          <p className="mx-auto mt-4 max-w-[26rem] text-balance text-[16px] leading-relaxed text-muted layout-wide:text-[17px]">
            Read the gist of a book, keep the lines you like, and find the ones
            worth reading in full. It&apos;s free.
          </p>
          <div className="mx-auto mt-7 flex max-w-[20rem] flex-col gap-2.5">
            <Link
              href="/register"
              className="flex h-12 items-center justify-center rounded-full text-[15px] font-semibold text-white outline-none transition hover:brightness-105 focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--card)] active:translate-y-px"
              style={{ background: "var(--gradient-brand)" }}
            >
              Create an account
            </Link>
            <Link
              href="/login"
              className="flex h-12 items-center justify-center rounded-full border border-border text-[15px] font-semibold outline-none transition hover:bg-hover focus-visible:ring-2 focus-visible:ring-[var(--ring)] active:translate-y-px"
            >
              Sign in
            </Link>
          </div>
          <Link
            href="/explore"
            className="mt-5 inline-block py-1 text-[14px] text-muted underline decoration-border underline-offset-4 transition hover:text-foreground"
          >
            Browse the library first
          </Link>
        </div>

        <div aria-hidden className="mt-10 flex justify-center gap-3 layout-wide:mt-12">
          {SHELF.map((file) => (
            <Image
              key={file}
              src={`/showcase/${file}`}
              alt=""
              width={80}
              height={120}
              className="h-[7.5rem] w-20 shrink-0 rounded-md object-cover"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
