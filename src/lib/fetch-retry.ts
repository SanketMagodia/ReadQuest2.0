/** Pauses before the second and third tries. */
const WAITS = [400, 1200];
/** Answers worth asking again for. A 504 already waited long enough. */
const PASSING = new Set([500, 502, 503]);

/**
 * A read that rides out a brief hiccup, so a reader moving between pages
 * doesn't get an error for something that works a second later. Only for
 * reads: sending a change twice could apply it twice.
 */
export async function fetchRetry(url: string, init?: RequestInit): Promise<Response> {
  for (let i = 0; ; i++) {
    const last = i === WAITS.length;
    try {
      const res = await fetch(url, { cache: "no-store", ...init });
      if (last || !PASSING.has(res.status)) return res;
    } catch (e) {
      if (last || init?.signal?.aborted) throw e;
    }
    await new Promise((r) => setTimeout(r, WAITS[i]));
  }
}

/** The reply as JSON, or null when it couldn't be had. */
export async function getJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetchRetry(url, init);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}
