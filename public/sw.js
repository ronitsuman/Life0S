const CACHE_NAME = "lifeos-app-shell-v6";
const BASE_PATH = new URL("./", self.registration.scope).pathname;
const APP_SHELL = [BASE_PATH, BASE_PATH + "manifest.webmanifest", BASE_PATH + "icon.svg"];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // Never cache account, workspace, session or push API responses.
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(BASE_PATH, copy));
        }
        return response;
      }).catch(() => caches.match(BASE_PATH))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetch(request).then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      }).catch(() => cached);
      return cached || network;
    })
  );
});

self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch {}
  const title = payload.title || "LifeOS · Hourly reset";
  const mediaUrl = typeof payload.mediaUrl === "string" && payload.mediaUrl.startsWith("https://")
    ? payload.mediaUrl
    : "";
  const options = {
    body: payload.body || "Pause for a moment and choose your next meaningful step.",
    icon: new URL("icon.svg", self.registration.scope).toString(),
    badge: new URL("icon.svg", self.registration.scope).toString(),
    ...(payload.contentType === "image" && mediaUrl ? { image: mediaUrl } : {}),
    tag: "lifeos-reminder-" + (payload.reminderId || "default"),
    renotify: true,
    data: {
      url: payload.url || "/",
      contentType: payload.contentType || "text",
      mediaUrl
    }
  };
  // Safari requires each received push event to produce a visible notification.
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.registration.scope).toString();
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(windowClients => {
      const existing = windowClients.find(client => client.url.startsWith(self.registration.scope));
      if (existing) {
        existing.navigate(target);
        return existing.focus();
      }
      return clients.openWindow(target);
    })
  );
});
