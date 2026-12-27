// The seven brands' paint lists, plus any paints you add by hand.
import { S, mine } from "./store.js";
import { deltaE, family, lab, hsl, FAMILIES } from "./color.js";

export const BRAND_KEYS = ["citadel", "armypainter", "vallejo", "proacryl", "twothincoats", "ak", "p3"];
export const TYPES = { base: "Base", layer: "Layer", standard: "Acrylic", wash: "Wash", contrast: "Contrast", dry: "Dry", metallic: "Metallic", ink: "Ink", air: "Airbrush", technical: "Technical", primer: "Primer", spray: "Spray" };
export const brands = [];
const byId = new Map();
let list = [];

export async function loadCatalog() {
  const got = await Promise.all(BRAND_KEYS.map((k) => fetch(`catalog/${k}.json`).then((r) => { if (!r.ok) throw new Error(k); return r.json(); }).catch((e) => { console.warn("paint list missing", e); return null; })));
  for (const b of got) {
    if (!b) continue;
    b.items.forEach((p) => { p.b = b.brand; p.bk = b.key; p.pot = b.pot; byId.set(p.id, p); });
    if (b.items.length) brands.push(b);
    list.push(...b.items);
  }
  return got.every(Boolean);
}
export const custom = () => Object.values(S().custom);
export const all = () => [...list, ...custom()];
export const paint = (id) => byId.get(id) || S().custom[id] || { id, n: "Unknown paint", b: "", r: "", t: "standard", h: "#808080", pot: "dropper", gone: true };
export const owned = () => all().filter((p) => mine(p.id).own);
// Older ranges stay in the catalog for pots people still have, but are only suggested to someone who owns them.
export const current = (p) => !/\(older\)$/.test(p.r) || !!mine(p.id).own;
export const fam = (p) => (p.f ||= family(p.h));
export const FAM_ORDER = Object.fromEntries(FAMILIES.map((f, i) => [f[0], i]));
export const byColor = (a, b) => FAM_ORDER[fam(a)] - FAM_ORDER[fam(b)] || lab(b.h)[0] - lab(a.h)[0];
export const byName = (a, b) => a.n.localeCompare(b.n);

const norm = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase();
export function search(q, from = all()) {
  const w = norm(q).split(/\s+/).filter(Boolean);
  if (!w.length) return from;
  const hit = [];
  for (const p of from) {
    p.sx ||= norm(`${p.n} ${p.b} ${p.r} ${TYPES[p.t] || ""} ${p.c || ""}`);
    if (w.every((x) => p.sx.includes(x))) { const n = norm(p.n), i = n.indexOf(w[0]); hit.push([i === 0 ? 0 : i > 0 ? 1 : 2, p]); }
  }
  return hit.sort((a, b) => a[0] - b[0] || byName(a[1], b[1])).map((x) => x[1]);
}

// Metallics only match metallics, see-through paints only match see-through paints.
export const kind = (p) => (p.t === "metallic" ? "metal" : ["wash", "contrast", "ink"].includes(p.t) ? "clear" : p.t === "technical" ? "tech" : p.t === "primer" || p.t === "spray" ? "prime" : "solid");
export function nearest(hex, from, { kindOf = "solid", n = 6, not } = {}) {
  return from.filter((p) => p.id !== not && kind(p) === kindOf).map((p) => ({ p, d: deltaE(hex, p.h) })).sort((a, b) => a.d - b.d).slice(0, n);
}
export const closeness = (d) => (d < 2 ? "Nearly identical" : d < 5 ? "Very close" : d < 10 ? "Close" : d < 18 ? "Similar" : "Not close");
export function equivalents(p) {
  const out = [];
  for (const b of brands) { if (b.key === p.bk) continue; const m = nearest(p.h, b.items.filter(current), { kindOf: kind(p), n: 1 })[0]; if (m) out.push(m); }
  return out.sort((a, b) => a.d - b.d);
}
export function substitute(p) { const m = nearest(p.h, owned(), { kindOf: kind(p), n: 1, not: p.id })[0]; return m && m.d < 10 ? m : null; }

// A shadow and highlights for a color: same hue, a step darker or lighter.
export function ladder(p, from) {
  const [L, a, b] = lab(p.h), H = Math.atan2(b, a), C = Math.hypot(a, b);
  const pick = (lo, hi) => from.filter((q) => q.id !== p.id && current(q) && kind(q) === kind(p)).map((q) => {
    const [l, a2, b2] = lab(q.h), dl = l - L; if (dl < lo || dl > hi) return null;
    const c2 = Math.hypot(a2, b2), dh = Math.abs(Math.atan2(Math.sin(Math.atan2(b2, a2) - H), Math.cos(Math.atan2(b2, a2) - H)));
    return { p: q, s: (C < 8 ? c2 * 1.2 : dh * 40) + Math.abs(c2 - C) * 0.35 + Math.abs(dl - (lo + hi) / 2) * 0.4 };
  }).filter(Boolean).sort((x, y) => x.s - y.s)[0];
  return { shadow: pick(-26, -8), highlight: pick(7, 18), edge: pick(19, 36) };
}

// Colors that work together, from the paints you own. The same seed gives the same scheme.
export function scheme(seed) {
  const pool = owned().filter((p) => ["solid", "metal"].includes(kind(p)));
  if (pool.length < 4) return null;
  let s = [...String(seed)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 2 ** 32; };
  const bright = pool.filter((p) => { const [, sat, l] = hsl(p.h); return kind(p) === "solid" && sat > 0.3 && l > 0.15 && l < 0.75; });
  if (!bright.length) return null;
  const main = bright[Math.floor(rnd() * bright.length)], hue = hsl(main.h)[0];
  const [label, turn] = [["Opposite colors", 180], ["Neighbouring colors", 35], ["Near-opposite colors", 150], ["Evenly spaced colors", 120]][Math.floor(rnd() * 4)];
  const gap = (p, t) => Math.abs(((hsl(p.h)[0] - t + 540) % 360) - 180);
  const spot = bright.filter((p) => p !== main).sort((a, b) => gap(a, hue + turn) - gap(b, hue + turn))[0];
  const rest = pool.filter((p) => p !== main && p !== spot);
  const pickOf = (f) => { const c = rest.filter(f); return c[Math.floor(rnd() * c.length)]; };
  const metal = pickOf((p) => kind(p) === "metal"), neutral = pickOf((p) => kind(p) === "solid" && ["bone", "brown", "grey", "white", "black"].includes(fam(p)));
  return { label, parts: [["Armour", main], ["Cloth", spot], ["Metal", metal], ["Leather", neutral]].filter((x) => x[1]) };
}
