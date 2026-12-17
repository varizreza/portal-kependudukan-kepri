const CACHE_NAME = "portal-kepri-shell-v28";
const APP_FILES = [
  "./", "./index.html", "./styles.css", "./enhancements.css", "./portal-frame.css",
  "./app.js", "./portal-frame.js", "./manifest.webmanifest", "./icon.svg"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(APP_FILES); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return key !== CACHE_NAME;
      }).map(function (key) {
        return caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // Serve the cached PWA shell immediately, then refresh it in the background.
  // The Apps Script iframe is cross-origin and is optimized separately by its backend.
  if (request.mode === "navigate") {
    const networkUpdate = fetch(request).then(function (response) {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put("./index.html", copy);
        });
      }
      return response;
    });

    event.waitUntil(networkUpdate.then(function () {}).catch(function () {}));
    event.respondWith(
      caches.match("./index.html").then(function (cached) {
        if (cached) return cached;
        return networkUpdate.catch(function () {
          return caches.match("./index.html");
        }).then(function (response) {
          return response || new Response(
            "Portal belum tersedia. Periksa koneksi internet lalu muat ulang halaman.",
            { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }
          );
        });
      })
    );
    return;
  }

  // Same-origin assets remain cache-first and are cached after the first successful fetch.
  event.respondWith(caches.match(request).then(function (cached) {
    if (cached) return cached;
    return fetch(request).then(function (response) {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(request, copy);
        });
      }
      return response;
    });
  }));
});
