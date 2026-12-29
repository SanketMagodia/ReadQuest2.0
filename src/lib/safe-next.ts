/**
 * Where to go after signing in. Only ever somewhere on this site: a link with
 * someone else's address in `next` must not carry a reader off to it.
 */
export function safeNext(raw: string): string {
  if (!raw) return "/";
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin) return "/";
    // Coming straight back to a sign-in page would look like it failed.
    if (/^\/(login|register)\/?$/.test(url.pathname)) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}
