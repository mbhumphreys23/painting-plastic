// Painting Plastic: keeps the app and the paint lists on the phone so it works in the garage with no signal.
// Shop photos are kept once you've seen them, up to a limit. Extra brands, shop carts and the barcode reader are kept after their first use.
const VERSION = "33";
const POTS = "5"; // change this when photos already on the site are replaced, or phones keep the old ones
const CACHE = "painting-plastic-paints-" + VERSION, PHOTOS = "painting-plastic-pots-" + POTS, BRAIN = "painting-plastic-selection"; // the 10 MB selection network, which comes down once and outlives updates of the app
const MAX_PHOTOS = 1500;
const SHELL = ["./", "index.html", "manifest.webmanifest", "css/app.css", "css/more.css", "js/app.js", "js/ui.js", "js/color.js", "js/store.js", "js/photo.js", "js/heic-worker.js", "js/merge.js", "js/sync.js", "js/catalog.js", "js/paints.js", "js/palettes.js", "js/tools.js", "js/guides.js", "js/swipe.js", "js/guidetext.js", "js/models.js", "js/boxes.js", "js/boxfind.js", "js/schemes.js", "js/shade.js", "js/brush.js", "js/regions.js", "js/partfinder.js", "js/partfinder.bin", "js/segment.js", "js/segment-worker.js", "js/pigment.js", "js/shape-worker.js", "js/look-worker.js", "js/csv.js", "js/importer.js", "js/match.js", "js/scan.js", "js/sets.js", "js/shop.js", "js/timer.js", "js/spin.js", "js/stats.js", "js/book.js", "js/share.js", "js/forge.js", "js/games.js", "js/kit.js", "js/mood.js", "js/eye.js", "js/news.js", "js/session.js", "js/film.js", "js/emblem.js", "js/print.js", "js/forge-gl.js", "js/figures.js", "js/pickpaint.js", "js/card.js", "js/bench.js", "js/badge.js", "js/armies.js", "js/record.js", "js/year.js", "js/racks.js", "js/roll.js", "js/gallery.js", "js/find.js",
  "fonts/sofia-sans-semi-condensed-400-700.woff2", "fonts/sofia-sans-extra-condensed-600-900.woff2", "fonts/texturina-500-800.woff2", "fonts/barlow-condensed-700.woff2", "look/stroke0.webp", "look/stroke1.webp", "look/stroke2.webp", "look/contour.webp", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/apple-touch-icon.png",
  ...["citadel", "armypainter", "vallejo", "proacryl", "twothincoats", "ak", "p3", "barcodes", "sets", "recipes", "community"].map((b) => `catalog/${b}.json`)];

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys()
  .then((ks) => Promise.all(ks.filter((k) => k.startsWith("painting-plastic-") && k !== CACHE && k !== PHOTOS && k !== BRAIN).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));

async function photo(req) {
  const c = await caches.open(PHOTOS), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) { await c.put(req, res.clone()); const ks = await c.keys(); if (ks.length > MAX_PHOTOS) await Promise.all(ks.slice(0, ks.length - MAX_PHOTOS).map((k) => c.delete(k))); }
  return res;
}
/** A file whose name changes whenever its contents do: fetched once, then always the saved copy. */
async function once(req) {
  const c = await caches.open(BRAIN), hit = await c.match(req); if (hit) return hit;
  const res = await fetch(req); if (res.ok) { for (const k of await c.keys()) await c.delete(k); await c.put(req, res.clone()); } return res;
}
// Newest from the site when there's signal, the saved copy when there isn't.
async function fresh(req) {
  const c = await caches.open(CACHE), key = req.mode === "navigate" ? "index.html" : req;
  try { const res = await fetch(req, { cache: "no-cache" }); if (res.ok) await c.put(key, res.clone()); return res; }
  catch (e) { const hit = await c.match(key, { ignoreSearch: true }); if (hit) return hit; throw e; }
}
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
  if (/\/catalog\/(img|swatch)\//.test(u.pathname)) return e.respondWith(photo(e.request));
  if (u.pathname.includes("/vendor/efficientsam/segment-")) return e.respondWith(once(e.request));
  e.respondWith(fresh(e.request));
});
