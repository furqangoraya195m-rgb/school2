
const CACHE = "school-sms-v8-fresh-login";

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
            const response = await fetch(url, {
              cache: "reload"
            });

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
          .filter(key =>
            key.startsWith("school-sms-") &&
            key !== CACHE
          )
          .map(key => caches.delete(key))
      )
    )
  );

  self.clients.claim();
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  // Always fetch JavaScript files from the network first.
  if (
    url.origin === self.location.origin &&
    url.pathname.endsWith(".js")
  ) {
    event.respondWith(
      fetch(event.request, { cache: "no-store" })
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then(cache =>
              cache.put(event.request, copy)
            );
          }
          return response;
        })
        .catch(async () => {
          return await caches.match(event.request) ||
            new Response("JavaScript unavailable offline", {
              status: 503
            });
        })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(async cached => {
      if (cached) return cached;

      try {
        const response = await fetch(event.request);

        if (
          response.ok &&
          url.origin === self.location.origin
        ) {
          const copy = response.clone();
          caches.open(CACHE).then(cache =>
            cache.put(event.request, copy)
          );
        }

        return response;

      } catch (error) {
        if (event.request.mode === "navigate") {
          return await caches.match("./index.html");
        }

        return new Response("Offline: File not available", {
          status: 503
        });
      }
    })
  );
});
