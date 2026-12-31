// Finds pictures of a miniature box by searching hobby shops while you type.
// Shopify shops answer searches from any web page with no key (Storefront API, tokenless), and their pictures can be kept on the device.
export const SHOPS = { "www.wargamesusa.com": "Wargames USA", "gamekastle.com": "Game Kastle", "shop.millenniumgames.com": "Millennium Games", "tistaminis.com": "Tista Minis", "totalcards.net": "Total Cards", "us.warlordgames.com": "Warlord Games", "warmachine.gg": "Warmachine" };
const ASK = "query($q:String!){search(query:$q,first:12,types:PRODUCT,prefix:LAST){nodes{...on Product{title vendor productType onlineStoreUrl images(first:3){nodes{url width height}}}}}}";

const SAME = { "40k": "40000", gw: "", aos: "sigmar", tyranid: "tyranids", mkii: "2", ii: "2", iii: "3" };
/** The words that say which box it is, spelled one way. */
export const words = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’.]/g, "").replace(/(\d),(\d{3})\b/g, "$1$2").split(/[^a-z0-9]+/).map((w) => SAME[w] ?? w).map((w) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w)).filter((w) => w && !["the", "a", "an", "of", "and", "for", "with", "box", "set", "game", "warhammer"].includes(w));

const GAMES = [["Warhammer 40,000", /40 ?k\b|40,?000|combat patrol/i], ["Age of Sigmar", /sigmar|\baos\b|spearhead/i], ["The Horus Heresy", /horus heresy/i], ["The Old World", /old world/i], ["Kill Team", /kill team/i], ["Necromunda", /necromunda/i], ["Blood Bowl", /blood bowl/i], ["Warcry", /warcry/i], ["Middle-earth", /middle.earth|lord of the rings|hobbit/i], ["Star Wars: Shatterpoint", /shatterpoint/i], ["Star Wars: Legion", /star wars.*legion|\bswl?\d+/i], ["Marvel: Crisis Protocol", /crisis protocol|\bmcp\b/i], ["Bolt Action", /bolt action/i], ["Black Powder", /black powder/i], ["Hail Caesar", /hail caesar/i], ["Warmachine", /warmachine/i], ["Infinity", /\binfinity\b/i], ["Malifaux", /malifaux/i], ["BattleTech", /battletech/i], ["Kings of War", /kings of war/i], ["Flames of War", /flames of war/i], ["Conquest", /\bconquest\b/i], ["Trench Crusade", /trench crusade/i], ["Dungeons & Dragons", /dungeons (&|and) dragons|\bd&d\b/i]];
export const GAME_NAMES = GAMES.map((g) => g[0]).sort();
// The narrower games are looked for first: a Kill Team box also says Warhammer 40,000.
const BROAD = ["Warhammer 40,000", "Age of Sigmar"];
export const gameOf = (s) => (GAMES.find(([n, r]) => !BROAD.includes(n) && r.test(s)) || GAMES.find(([, r]) => r.test(s)))?.[0] || "";

const NOT_BOX = /\b(paint|paints|warpaints?|speedpaint|primer|spray|brush(es)?|varnish|dice|sleeves?|codex|battletome|rulebook|booster|playmat|decals?|transfers?|t-?shirt|gift card|\d+ ?ml|well painted|pro painted|turbo dork|enamel pin|novel|hardcover|paperback|gaming tile|ticket|deposit|single card|foil)\b|\((pb|hb)\)/i;
// Shelf codes one shop puts on second-hand models, whose photos aren't of the box.
const USED = /\b[A-Z]{3}\d{1,3}$/;
const smaller = (u, w) => { const x = new URL(u); x.searchParams.set("width", w); return x.href; };

/** Best first. `full` marks the ones that have every word asked for. */
export function rank(found, name, game = "") {
  const want = [...new Set(words(name))], also = words(game), out = [], seen = new Set();
  if (!want.length) return [];
  for (const p of found) {
    const pics = p.pics || []; if (!pics.length || (NOT_BOX.test(`${p.title} ${p.type}`) && !NOT_BOX.test(name))) continue;
    const title = words(p.title), has = new Set([...title, ...words(p.type), ...words(p.vendor)]);
    const hit = want.filter((w) => has.has(w) || [...has].some((h) => w.length > 2 && h.startsWith(w))).length / want.length;
    if (hit < 0.5) continue;
    const extra = title.filter((w) => !want.includes(w) && !also.includes(w)).length, right = also.length ? also.filter((w) => has.has(w)).length / also.length : 0;
    out.push({ ...p, full: hit === 1, score: hit * 10 + right * 2 - Math.min(extra, 8) * 0.3 - (USED.test(p.title) ? 3 : 0) });
  }
  const order = (a, b) => b.score - a.score || a.shop.localeCompare(b.shop) || a.title.localeCompare(b.title); // the same however the shops' answers arrive
  out.sort(order);
  const list = [];
  for (const p of out) p.pics.forEach((u, i) => { const file = u.split("?")[0].split("/").pop(); if (seen.has(file)) return; seen.add(file); list.push({ u, title: p.title, shop: p.shop, link: p.link, full: p.full, type: p.type, n: i, score: p.score - (i ? 4 + i : 0) }); });
  return list.sort(order).slice(0, 18);
}

async function askShop(host, q, signal) {
  const c = new AbortController(), stop = () => c.abort(), slow = setTimeout(stop, 9000); signal.addEventListener("abort", stop);
  try { return await read(host, q, c.signal); } finally { clearTimeout(slow); signal.removeEventListener("abort", stop); }
}
async function read(host, q, signal) {
  const r = await fetch(`https://${host}/api/2026-10/graphql.json`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: ASK, variables: { q } }), credentials: "omit", referrerPolicy: "no-referrer", signal });
  if (!r.ok) throw new Error(r.status);
  return ((await r.json()).data?.search?.nodes || []).map((p) => ({ title: p.title, vendor: p.vendor, type: p.productType, link: p.onlineStoreUrl, shop: SHOPS[host], pics: p.images.nodes.map((i) => i.url) }));
}
/** Asks every shop at once. `say(list, waiting)` hears the list each time a shop answers. Fails only if none could be reached. */
export async function search(name, game, say, signal) {
  const all = [], hosts = Object.keys(SHOPS); let left = hosts.length, down = 0;
  await Promise.all(hosts.map(async (h) => {
    try { all.push(...(await askShop(h, name, signal))); } catch { down++; }
    left--; if (!signal.aborted) say(rank(all, name, game), left);
  }));
  if (down === hosts.length && !signal.aborted) throw new Error("No shop could be reached. Check your connection and try again.");
}
export const thumb = (u) => smaller(u, 360);
/** Fetches a picture so it can be kept on the device. */
export async function fetchPicture(u) {
  const url = /^https:\/\/cdn\.shopify\.com\//.test(u) ? smaller(u, 1200) : u;
  let r; try { r = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(20000) }); } catch { throw new Error("blocked"); }
  const b = await r.blob(); if (!r.ok || !b.type.startsWith("image/")) throw new Error("blocked");
  return b;
}
export const googleImages = (name, game) => `https://www.google.com/search?udm=2&q=${encodeURIComponent(`${name} ${game} box`.replace(/\s+/g, " ").trim())}`;
