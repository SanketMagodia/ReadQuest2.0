/* The Gist Club service worker: an offline page, and site files kept on the
   device. IMPORTANT: it must only ever store files that are the same for
   everyone. Pages, and the page data Next fetches when moving between them
   (`?_rsc=`), depend on who is signed in and which version is live. */

// Changing this clears everything older versions stored.
const VERSION = "rq-v3";
const APP_SHELL_CACHE = `rq-shell-${VERSION}`;
const RUNTIME_CACHE = `rq-runtime-${VERSION}`;

/** Pictures from `public/`. */
const SITE_FILE = /^\/(brand|showcase|moods)\/.+\.(svg|png|jpg)$|^\/loading\.gif$/;

const APP_SHELL = ["/offline", "/brand/tgc-icon.svg", "/loading.gif"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(APP_SHELL_CACHE)
      .then((cache) =>
        cache.addAll(APP_SHELL).catch(() => {
          /* best-effort */
        })
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((n) => n !== APP_SHELL_CACHE && n !== RUNTIME_CACHE)
            .map((n) => caches.delete(n))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isHtmlRequest(request) {
  return (
    request.mode === "navigate" ||
    (request.method === "GET" &&
      request.headers.get("accept")?.includes("text/html"))
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // HTML: network only — do not cache redirects or authenticated pages.
  if (isHtmlRequest(request)) {
    event.respondWith(
      fetch(request).catch(async () => {
        const offline = await caches.match("/offline");
        if (offline) return offline;
        return new Response("Offline", {
          status: 503,
          headers: { "Content-Type": "text/plain" },
        });
      })
    );
    return;
  }

  // Build files carry a hash in their name, so a stored copy is never out of date.
  const built = url.pathname.startsWith("/_next/static/");
  if (!built && !SITE_FILE.test(url.pathname)) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached && built) return cached;
      const network = fetch(request).then((res) => {
        if (res.status === 200 && res.type === "basic") {
          const copy = res.clone();
          event.waitUntil(
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy))
          );
        }
        return res;
      });
      if (!cached) return network;
      event.waitUntil(network.catch(() => {}));
      return cached;
    })
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});
