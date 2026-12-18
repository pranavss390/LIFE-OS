// Sepra OS service worker: shows reminder alerts, including ones pushed by the server while every tab is closed.
// It does no caching, so the site always loads fresh from the network.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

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
