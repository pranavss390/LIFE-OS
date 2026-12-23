// Sepra OS service worker: shows reminder alerts, including ones pushed by the server while every tab is closed,
// and keeps a copy of the site itself so it opens with no connection.
//
// Pages always come fresh from the network first; the copy is used only when that fails, so an update is never
// held back. Only the site's own files are kept, never anything a person writes and nothing from another host.

const CACHE = "sepra-site-1";
const KEEP = 250; // files; a build has about 60, and old builds' files drop off the end
const scope = new URL(self.registration.scope);
const built = (u) => u.pathname.includes("/_next/static/"); // named by content, so a kept copy is never stale
const siteFile = (u) => u.origin === scope.origin && (built(u) || /\.(png|svg|ico|webmanifest|woff2?|jpe?g|webp)$/.test(u.pathname));

/** Save the page and every built file it names, so the first visit is enough to open offline. */
async function keepPage(res) {
  const cache = await caches.open(CACHE);
  const html = await res.clone().text();
  await cache.put(scope.href, res);
  const files = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)]+?\.(?:js|css|woff2)/g) || [])];
  await keepFiles(files.map((f) => new URL(f, scope).href));
}
async function keepFiles(urls) {
  const cache = await caches.open(CACHE);
  await Promise.all(
    urls.map(async (url) => {
      if (!siteFile(new URL(url)) || (await cache.match(url))) return;
      try {
        const r = await fetch(url);
        if (r.ok) await cache.put(url, r);
      } catch {
        /* next visit */
      }
    }),
  );
  const all = await cache.keys();
  const old = all.filter((r) => r.url !== scope.href);
  await Promise.all(old.slice(0, Math.max(0, old.length - KEEP)).map((r) => cache.delete(r)));
}

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    fetch(scope.href, { cache: "no-cache" })
      .then((r) => (r.ok ? keepPage(r) : undefined))
      .catch(() => {}),
  );
});
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);

// The page lists what it loaded, to catch files fetched before this worker was in charge.
self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "keep" && Array.isArray(e.data.urls)) e.waitUntil(keepFiles(e.data.urls.slice(0, KEEP)));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== scope.origin) return;

  if (req.mode === "navigate") {
    if (url.pathname !== scope.pathname) return;
    e.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok && !res.redirected) e.waitUntil(keepPage(res.clone()));
          return res;
        } catch (err) {
          const kept = await caches.match(scope.href);
          if (kept) return kept;
          throw err;
        }
      })(),
    );
    return;
  }
  if (!siteFile(url)) return;
  e.respondWith(
    (async () => {
      const kept = await caches.match(req, { ignoreVary: true });
      if (kept && built(url)) return kept;
      try {
        const res = await fetch(req);
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)));
        }
        return res;
      } catch (err) {
        if (kept) return kept;
        throw err;
      }
    })(),
  );
});

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { body: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    self.registration.showNotification(d.title || "Sepra OS", {
      body: d.body || "",
      tag: d.tag || undefined,
      icon: "icon-192.png",
      badge: "icon-192.png",
      data: { url: d.url || "./#command-reminders" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = wins.find((c) => c.url.startsWith(self.registration.scope));
      if (open) {
        await open.focus();
        try {
          await open.navigate(url);
        } catch {
          /* not controlled yet: focusing is enough */
        }
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
