const CACHE_NAME = "radio-monitoring-unified-v5-panel-sync";
const APP_FILES = ["./", "./index.html", "./peleng.html", "./manifest.json", "./icons/icon-192.png", "./icons/icon-512.png",
  "./vendor/leaflet.css", "./vendor/leaflet.js", "./vendor/leaflet-rotate.js", "./vendor/xlsx.full.min.js",
  "./vendor/leaflet-heat.js", "./vendor/mgrs.js",
  "./vendor/images/layers.png", "./vendor/images/layers-2x.png", "./vendor/images/marker-icon.png",
  "./vendor/images/marker-icon-2x.png", "./vendor/images/marker-shadow.png"];
const TILE_CACHE = "radio-azimuth-tiles-v45";
const TILE_HOSTS = ["openstreetmap", "arcgisonline"];
const TILE_LIMIT = 2000;

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  if (keys.length <= max) return;
  for (const key of keys.slice(0, keys.length - max)) await cache.delete(key);
}

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache =>
    Promise.all(APP_FILES.map(f => cache.add(new Request(f, { cache: "reload" })).catch(() => {})))
  ));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE_NAME && k !== TILE_CACHE).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Харита плиткалари: кеш-биринчи (офлайн учун) + LRU чеклов
  if (TILE_HOSTS.some(h => url.hostname.includes(h))) {
    event.respondWith(caches.open(TILE_CACHE).then(async cache => {
      const hit = await cache.match(request);
      if (hit) return hit;
      const resp = await fetch(request).catch(() => null);
      if (resp && resp.ok) {
        cache.put(request, resp.clone());
        trimCache(TILE_CACHE, TILE_LIMIT);
      }
      return resp || new Response("", { status: 504, statusText: "Offline" });
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  event.respondWith(fetch(request).then(response => {
    if (response && response.ok) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    }
    return response;
  }).catch(() => caches.match(request).then(cached => cached || caches.match("./index.html"))));
});
