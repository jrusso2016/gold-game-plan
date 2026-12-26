/* Golf Game Plan — keeps the site opening with no signal.
 * Always tries the network first, so a new version shows up on the next visit with a connection.
 * Only touches this site's own pages. Never touches /api/ or any other website.
 */
const CACHE = "golf-game-plan-v7-1";
const CORE = [
  "/", "/styles.css", "/favicon.ico", "/assets/favicon-96.png", "/assets/icon-180.png", "/assets/icon-192.png",
  "/js/osm.js", "/js/courses.js", "/js/strategy.js", "/js/storage.js", "/js/scorecard.js", "/js/scoreui.js",
  "/js/cloud.js", "/js/app.js", "/js/finder.js", "/js/scan.js", "/js/crew.js",
  "/assets/logos/blackwater.png", "/assets/logos/circlestone.png", "/assets/logos/francis-lake.png",
  "/assets/logos/gator-lakes.png", "/assets/logos/jefferson-cc.png", "/assets/logos/kinderlou.png",
  "/assets/logos/quitman.png", "/assets/logos/rocky-bayou.png", "/assets/logos/shalimar-pointe.png",
  "/assets/logos/stone-creek.png"
];
const SLOW = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("golf-game-plan-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  event.respondWith(respond(event, req));
});

async function respond(event, req) {
  const cache = await caches.open(CACHE);
  const network = fetch(req).then((res) => {
    if (res.ok && !res.redirected && res.type === "basic") event.waitUntil(cache.put(req, res.clone()));
    return res;
  });
  const saved = await cache.match(req, { ignoreSearch: req.mode === "navigate" });
  if (!saved) return network;
  // One bar of signal can hang for a minute, so fall back to the saved copy after a few seconds.
  const slow = new Promise((resolve) => setTimeout(() => resolve(saved), SLOW));
  event.waitUntil(network.catch(() => {}));
  return Promise.race([network.catch(() => saved), slow]);
}
