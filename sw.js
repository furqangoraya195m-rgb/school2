const CACHE = "school-sms-v7-login-connection-fix";

const CORE = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./sw-register.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./database/db.js",
  "./sync/sync-manager.js",
  "./js/ui.js",
  "./js/dashboard.js",
  "./js/teachers.js",
  "./js/students.js",
  "./js/academics.js",
  "./js/attendance.js",
  "./js/exams.js",
  "./js/reports.js"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE).then(async cache => {
      await Promise.all(
        CORE.map(async url => {
          try {
            const response = await fetch(url, { cache: "reload" });
            if (response.ok) {
              await cache.put(url, response);
            }
          } catch (error) {
            console.warn("Cache file failed:", url);
          }
        })
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key.startsWith("school-sms-") && key !== CACHE)
          .map(key => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  event.respondWith(
    caches.match(event.request).then(async cached => {
      if (cached) return cached;

      try {
        const response = await fetch(event.request);
        if (response.ok && new URL(event.request.url).origin === self.location.origin) {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(event.request, copy));
        }
        return response;
      } catch (error) {
        if (event.request.mode === "navigate") {
          return caches.match("./index.html");
        }
        return new Response("Offline: File not available", {
          status: 503,
          headers: { "Content-Type": "text/plain" }
        });
      }
    })
  );
});
