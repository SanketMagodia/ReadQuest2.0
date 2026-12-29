/** Central brand + SEO strings for The Gist Club (TGC). */

export const BRAND_NAME = "The Gist Club";
export const BRAND_SHORT = "TGC";
/** What a reader's own profile is called in the navigation. */
export const MY_SPACE = "My space";
export const BRAND_TAGLINE = "Good books, a few minutes at a time";

export const BRAND_TITLE = `${BRAND_NAME} — ${BRAND_TAGLINE}`;
export const BRAND_TITLE_TEMPLATE = `%s · ${BRAND_SHORT}`;

export const BRAND_DESCRIPTION =
  "Read the gist of a good book in a few minutes. Keep the lines you like, build your shelves, find your next book, and talk about it with friends.";

export const SEO_KEYWORDS = [
  "The Gist Club",
  "TGC",
  "book recommendations",
  "reading list",
  "bookshelf",
  "book discovery",
  "book gists",
  "book summaries",
] as const;

/** Title for an inner page. The root layout's template adds the TGC suffix. */
export function pageTitle(page: string): string {
  return page;
}
