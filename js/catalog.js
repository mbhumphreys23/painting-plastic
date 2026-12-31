// Every brand's paint list, plus any paints you add by hand. Seven brands are always here; the rest load when you turn them on.
import { S, mine } from "./store.js";
import { apart as deltaE, family, lab, hsl, mixPaint, FAMILIES } from "./color.js";
import { unlike, differs } from "./match.js";

export const BRAND_KEYS = ["citadel", "armypainter", "vallejo", "proacryl", "twothincoats", "ak", "p3"];
export const TYPES = { base: "Base", layer: "Layer", standard: "Acrylic", wash: "Wash", contrast: "Contrast", dry: "Dry", metallic: "Metallic", ink: "Ink", air: "Airbrush", technical: "Technical", primer: "Primer", spray: "Spray" };
// Brands you can turn on: [file, name, how many paints, the start of its ids].
export const MORE = [["scale75", "Scale75", 342, "sc"], ["reaper", "Reaper", 437, "rp"], ["greenstuff", "Green Stuff World", 188, "gs"], ["turbodork", "Turbo Dork", 80, "td"], ["kimera", "Kimera Kolors", 13, "km"], ["warcolours", "Warcolours", 178, "wc"], ["foundry", "Foundry", 360, "fo"], ["coatdarms", "Coat d'Arms", 157, "cd"], ["tamiya", "Tamiya", 234, "tm"], ["ammo", "Ammo by Mig", 252, "am"]];
export const brands = [];
const byId = new Map();
let list = [];
export const guest = new Map(); // paints that came with a shared recipe and aren't yours

const files = new Map(); // each list is fetched once
async function take(keys) {
  const got = await Promise.all(keys.map((k) => fetch(`catalog/${k}.json`).then((r) => { if (!r.ok) throw new Error(k); return r.json(); }).catch((e) => { console.warn("paint list missing", e); return null; })));
  for (const b of got) {
    if (!b) continue;
    if (files.has(b.key)) continue;
    files.set(b.key, b);
    b.items.forEach((p) => { p.b = b.brand; p.bk = b.key; p.pot = b.pot; byId.set(p.id, p); });
  }
  return got.every(Boolean);
}
/** The brands you turned on, and any whose paints your collection already uses. */
export function wanted(s = S()) {
  const on = new Set(s.set.brands || []), used = new Set();
  const see = (id) => { const m = /^([a-z]{2})-/.exec(id || ""); if (m) used.add(m[1]); };
  Object.keys(s.paints).forEach(see);
  for (const r of [...Object.values(s.palettes), ...Object.values(s.guides)]) for (const x of r.sections) for (const st of x.steps) { see(st.p); see(st.sub); }
  for (const x of Object.values(s.schemes || {})) for (const c of x.coats || []) see(c.p);
  return MORE.filter(([k, , , pre]) => on.has(k) || used.has(pre)).map((m) => m[0]);
}
/** Puts the right brands in the catalog. Call again when the collection or the choice of brands changes. */
export async function loadCatalog(also = []) {
  const want = [...BRAND_KEYS, ...wanted()], need = [...want, ...also].filter((k) => !files.has(k)), ok = !need.length || await take(need);
  brands.length = 0; list = [];
  for (const k of want) { const b = files.get(k); if (b?.items.length) { brands.push(b); list.push(...b.items); } }
  dress();
  return ok;
}
export const missingBrands = () => wanted().some((k) => !files.has(k));
export const everyPaint = () => [...[...files.values()].flatMap((b) => b.items), ...custom()];
export const brandOfId = (id) => MORE.find((m) => id.startsWith(m[3] + "-"))?.[0];

// Lists only some screens need: barcodes, boxed sets, shop carts, starter recipes.
const lazy = new Map();
export function data(name) {
  if (!lazy.has(name)) lazy.set(name, fetch(`catalog/${name}.json`).then((r) => { if (!r.ok) throw new Error(name); return r.json(); }).catch((e) => { lazy.delete(name); throw e; }));
  return lazy.get(name);
}

// A color picked from your own painted swatch replaces the catalog's.
let dressed = new Set();
export function dress() {
  const now = new Set();
  for (const [id, m] of Object.entries(S().paints)) { const p = m.sh && byId.get(id); if (!p) continue; p.h0 ??= p.h; if (p.h !== m.sh) { p.h = m.sh; delete p.f; } now.add(id); }
  for (const id of dressed) if (!now.has(id)) { const p = byId.get(id); if (p?.h0) { p.h = p.h0; delete p.h0; delete p.f; } }
  dressed = now;
}
export const custom = () => Object.values(S().custom);
export const all = () => [...list, ...custom()];
export const paint = (id) => byId.get(id) || S().custom[id] || guest.get(id) || { id, n: "Unknown paint", b: "", r: "", t: "standard", h: "#808080", pot: "dropper", gone: true };
// The color a paint's own page is painted in: the maker's chart for Citadel, the paint itself for Army Painter.
export const pageColor = (p) => p.g || (p.bk === "armypainter" ? p.h : "");
export const owned = () => all().filter((p) => mine(p.id).own);
// Older ranges stay in the catalog for pots people still have, but are only suggested to someone who owns them.
export const current = (p) => !/\(older\)$/.test(p.r) || !!mine(p.id).own;
export const labOf = (p) => lab(p.h);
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
// Color decides, then how alike two paints dry and cover, when it's known what they should be `like`.
const rate = (id) => mine(id).rate || 0;
export const unalike = (p, q) => differs(p, q, rate);
export function nearest(hex, from, { kindOf = "solid", n = 6, not, like } = {}) {
  const r = from.filter((p) => p.id !== not && kind(p) === kindOf).map((p) => ({ p, d: deltaE(hex, p.h) }));
  if (like) for (const x of r) x.s = x.d + (x.d < 20 ? unlike(like, x.p, rate) : 9);
  return r.sort((a, b) => (a.s ?? a.d) - (b.s ?? b.d)).slice(0, n);
}
export const closeness = (d) => (d < 2 ? "Nearly identical" : d < 5 ? "Very close" : d < 10 ? "Close" : d < 18 ? "Similar" : "Not close");
export function equivalents(p) {
  const out = [];
  for (const b of brands) { if (b.key === p.bk) continue; const m = nearest(p.h, b.items.filter(current), { kindOf: kind(p), n: 1, like: p })[0]; if (m) out.push(m); }
  return out.sort((a, b) => a.d - b.d);
}
export function substitute(p) { const m = alternatives(p)[0]; return m && m.d < 10 ? m : null; }

// Paints you own that could stand in for one you don't. The same sort of paint wins a near tie: a wash for a wash.
export function alternatives(p, own = owned(), n = 4) {
  if (kind(p) === "tech") return []; // texture and effect paints aren't about color
  return own.filter((q) => q.id !== p.id && kind(q) === kind(p)).map((q) => ({ p: q, d: deltaE(p.h, q.h) })).filter((x) => x.d < 18)
    .map((x) => ({ ...x, s: x.d + (x.p.t === p.t ? 0 : 1) + unlike(p, x.p, rate) })).sort((a, b) => a.s - b.s).slice(0, n);
}
// What you'd reach for at every step of a recipe: the paint itself, your chosen or closest stand-in, or nothing.
// A stand-in is never a paint the recipe already uses, unless it's nearly identical: a highlight in the base color wouldn't show.
export function matchSteps(steps, own = owned()) {
  const out = new Map(), taken = new Set(), open = [];
  const chosen = new Map(steps.filter((s) => s.sub).map((s) => [s.p, s.sub]));
  for (const id of new Set(steps.map((s) => s.p))) {
    const p = paint(id), sub = chosen.get(id);
    if (p.gone || mine(id).own) { out.set(id, { p, state: "own", use: p, d: 0 }); taken.add(id); }
    else if (sub && sub !== "none" && mine(sub).own) { const q = paint(sub); out.set(id, { p, state: "sub", use: q, d: deltaE(p.h, q.h) }); taken.add(sub); }
    else { out.set(id, { p, state: "none" }); if (sub !== "none") alternatives(p, own, 8).filter((m) => m.d < 10).forEach((m) => open.push({ id, ...m, q: m.p })); }
  }
  open.sort((a, b) => a.d - b.d);
  for (const { id, q, d } of open) { const r = out.get(id); if (r.state !== "none" || (taken.has(q.id) && d >= 2)) continue; out.set(id, { p: r.p, state: "sub", use: q, d }); taken.add(q.id); }
  return out;
}
// Two of your paints mixed, when that lands clearly closer than any single one.
export function mixFor(p, own = owned()) {
  if (kind(p) !== "solid") return null;
  const near = nearest(p.h, own, { n: 60, not: p.id }); if (near.length < 2) return null;
  let best = null;
  for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) for (const [a, b] of [[1, 1], [2, 1], [1, 2], [3, 1], [1, 3]]) {
    const h = mixPaint([{ h: near[i].p.h, parts: a }, { h: near[j].p.h, parts: b }]), d = deltaE(p.h, h);
    if (!best || d < best.d) best = { d, h, parts: a >= b ? [[near[i].p, a], [near[j].p, b]] : [[near[j].p, b], [near[i].p, a]] };
  }
  return best.d < 8 && best.d < near[0].d - 1.5 ? best : null;
}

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
export function scheme(seed, from = owned()) {
  const pool = from.filter((p) => ["solid", "metal"].includes(kind(p)));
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
