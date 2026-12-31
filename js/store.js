// What you own, your models, guides, palettes and settings live on this device: localStorage for the lists, IndexedDB for photos.
// sync.js copies them to your other devices when that's turned on.
import { openPhoto } from "./photo.js";
import { merge3, same } from "./merge.js";

const KEY = "painting-plastic-paints-v1";
export const EMPTY = () => ({ v: 1, paints: {}, custom: {}, palettes: {}, guides: {}, models: {}, boxes: {}, schemes: {}, codes: {}, tests: {}, armies: {}, racks: {}, journal: {}, goals: {}, games: {}, kit: {}, run: null, set: { look: "scifi" }, seen: null });

let state = EMPTY(), last = null; // `last` is what this tab last read or wrote
/** True when the app opened with no readable collection: a new device, or one whose browser cleared or damaged it. */
export let blank = true;
try { const raw = last = localStorage.getItem(KEY); if (raw) { state = { ...EMPTY(), ...JSON.parse(raw) }; blank = false; } } catch (e) { console.warn("saved data could not be read", e); }
const subs = new Set();
let failed = null, saved = null;

export const S = () => state;
export const onChange = (f) => subs.add(f);
export const onSaveError = (f) => { failed = f; };
export const onSaved = (f) => { saved = f; };
/** Takes in what another tab of the app has saved since, so neither tab undoes the other. */
export function catchUp() {
  let raw; try { raw = localStorage.getItem(KEY); } catch { return false; }
  if (!raw || raw === last) return false;
  try { state = { ...EMPTY(), ...merge3(last ? JSON.parse(last) : EMPTY(), state, JSON.parse(raw)) }; } catch (e) { console.warn("saved data could not be read", e); return false; }
  last = raw;
  return true;
}
function write() {
  const raw = JSON.stringify(state);
  try { localStorage.setItem(KEY, raw); last = raw; return true; } catch (e) { failed?.(e); return false; }
}
export function save(quiet) {
  catchUp(); write(); saved?.();
  if (!quiet) subs.forEach((f) => f());
}
/** A separate copy of everything, without the lookups the catalog leaves on your own paints. */
export function plain() {
  const s = JSON.parse(JSON.stringify(state));
  for (const p of Object.values(s.custom)) { delete p.f; delete p.sx; delete p.h0; }
  return s;
}
/** Puts the synced copy in place, keeping anything done since `sent` was read. */
export function adopt(sent, merged) {
  catchUp();
  const was = plain(), next = structuredClone(merge3(sent, was, merged));
  if (same(was, next)) return { ok: true, changed: false };
  const old = state; state = next;
  if (write()) return { ok: true, changed: true };
  state = old; return { ok: false, changed: false };
}
export const today = () => new Date().toISOString().slice(0, 10);
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---- paints ----
export const POT = ["low", "added", "qty", "opened", "checked"]; // these belong to the bottle, so they go when it does
/** How many bottles of a paint you have. One isn't written down. */
export const bottles = (id) => (mine(id).own ? mine(id).qty || 1 : 0);
/** One bottle used up: the count drops, and the last one leaves for the wishlist. */
export function useUp(id) {
  const n = bottles(id);
  setPaint(id, n > 1 ? { qty: n - 1, opened: null, checked: null, low: null } : { own: false, wish: true });
}
/** Before bottles were counted, an import noted "3 pots" in words. */
export function countPots(s) {
  let n = 0;
  for (const p of Object.values(s.paints)) {
    const m = p.own && !p.qty && (p.note || "").match(/(?:^|\n)(\d+) pots(?:\n|$)/); if (!m) continue;
    if (+m[1] > 1) p.qty = +m[1];
    p.note = p.note.split("\n").filter((l) => !/^\d+ pots$/.test(l)).join("\n"); if (!p.note) delete p.note; n++;
  }
  return n;
}
export const mine = (id) => state.paints[id] || {};
export function setPaint(id, ch, quiet) {
  const p = { ...mine(id), ...ch };
  if (ch.own) { p.added ||= Date.now(); delete p.wish; }
  if (ch.own === false) for (const k of POT) delete p[k];
  if (p.qty < 2) delete p.qty;
  for (const k of Object.keys(p)) if (p[k] === false || p[k] === "" || p[k] == null) delete p[k];
  if (Object.keys(p).length) state.paints[id] = p; else delete state.paints[id];
  save(quiet);
}
/** Does `f` and gives back a way to undo just that, leaving anything that arrived from another device since. */
export function undoable(f) {
  const before = plain(); f(); const after = plain();
  return () => { state = structuredClone(merge3(after, before, plain())); save(); };
}

// ---- palettes ----
export const SECTION_IDEAS = ["Armour", "Trim", "Cloth", "Skin", "Leather", "Metal", "Weapons", "Hair and fur", "Eyes and lenses", "Glow", "Base"];
export const ROLES = ["Primer", "Base", "Wash", "Layer", "Highlight", "Edge highlight", "Contrast", "Drybrush", "Glaze", "Detail", "Weathering", "Varnish"];
export const roleFor = (t) => ({ primer: "Primer", spray: "Primer", base: "Base", wash: "Wash", contrast: "Contrast", dry: "Drybrush", layer: "Layer", ink: "Glaze", technical: "Detail", metallic: "Base" }[t] || "Base");

export function newPalette(init = {}) {
  const id = uid(), now = Date.now();
  state.palettes[id] = { id, name: "", kit: "", status: "painting", photos: [], notes: "", created: now, updated: now, sections: [{ id: uid(), name: "Armour", steps: [] }], ...init };
  save(true);
  return state.palettes[id];
}
// Palettes and guides are both recipes: parts, each with paints in order. Editing works the same on either.
export const recipe = (id) => state.palettes[id] || state.guides[id];
export function editPalette(id, f) { const p = recipe(id); if (!p) return; f(p); p.updated = Date.now(); save(); }
export const palettes = () => Object.values(state.palettes).sort((a, b) => b.updated - a.updated);
export const paletteSteps = (p) => p.sections.flatMap((s) => s.steps);
export const palettePaints = (p) => [...new Set(paletteSteps(p).map((s) => s.p))];
export const usedIn = (id) => palettes().filter((p) => paletteSteps(p).some((s) => s.p === id));
export function addStep(palId, secId, paint, note) {
  editPalette(palId, (p) => {
    const s = p.sections.find((x) => x.id === secId) || p.sections[p.sections.length - 1];
    s.steps.push({ id: uid(), p: paint.id, role: roleFor(paint.t), ...(note ? { note } : {}) });
  });
}

// ---- guides ----
export function newGuide(init = {}) {
  const id = "g" + uid(), now = Date.now();
  state.guides[id] = { id, name: "", url: "", kit: "", notes: "", photos: [], created: now, updated: now, sections: [], ...init };
  save(true);
  return state.guides[id];
}
export const guides = () => Object.values(state.guides).sort((a, b) => b.updated - a.updated);
export const guidesWith = (id) => guides().filter((g) => paletteSteps(g).some((s) => s.p === id));

// ---- models ----
// A set of models can be at different stages, so each one keeps a count per stage: { boxed: 5, primed: 3, done: 2 }.
export const STAGES = [["boxed", "Not built"], ["built", "Built"], ["primed", "Primed"], ["painting", "Painting"], ["done", "Finished"]];
export const total = (m) => STAGES.reduce((n, [k]) => n + (m.n[k] || 0), 0);
export const stageOf = (m) => STAGES.find(([k]) => m.n[k])?.[0] || "boxed"; // the one furthest behind
export function newModel(init = {}) {
  const id = "m" + uid(), now = Date.now();
  state.models[id] = { id, name: "", army: "", game: "", spot: "", notes: "", photos: [], links: [], n: { boxed: 1 }, created: now, updated: now, ...init };
  save(true);
  return state.models[id];
}
export function editModel(id, f) { const m = state.models[id]; if (!m) return; f(m); m.updated = Date.now(); save(); }
export const models = () => Object.values(state.models).sort((a, b) => b.updated - a.updated);
export const modelsWith = (recipeId) => models().filter((m) => m.links.includes(recipeId));
/** Moves `k` models from one stage to the next (or back). */
export function moveStage(m, from, by, k = 1) {
  const i = STAGES.findIndex((s) => s[0] === from), to = STAGES[i + by]?.[0]; if (!to) return;
  k = Math.min(k, m.n[from] || 0); if (!k) return;
  m.n[from] -= k; m.n[to] = (m.n[to] || 0) + k; if (!m.n[from]) delete m.n[from];
  if (to === "done") (m.fin ||= []).push({ id: uid(), d: today(), k });
  if (from === "done") for (let left = k; left && m.fin?.length;) { const x = m.fin.at(-1), y = Math.min(left, x.k); left -= y; if (!(x.k -= y)) m.fin.pop(); }
}
/** New ones start unbuilt; taking one away removes the least finished first, and never the last. */
export function resize(m, by) {
  if (by > 0) m.n.boxed = (m.n.boxed || 0) + by;
  else if (total(m) > 1) { const k = stageOf(m); if (!--m.n[k]) delete m.n[k]; }
}

// ---- unopened boxes ----
// Still in the shrink-wrap: { qty, size } is how many of the same box, and how many models are in each.
export function newBox(init = {}) {
  const id = "b" + uid(), now = Date.now();
  state.boxes[id] = { id, name: "", game: "", army: "", spot: "", notes: "", photos: [], qty: 1, size: 0, created: now, updated: now, ...init };
  save(true);
  return state.boxes[id];
}
export function editBox(id, f) { const b = state.boxes[id]; if (!b) return; f(b); b.updated = Date.now(); save(); }
export const boxes = () => Object.values(state.boxes).sort((a, b) => b.created - a.created);
export const boxCount = () => boxes().reduce((n, b) => n + b.qty, 0);
/** Opens one: its models join the inventory, not built, and the last box leaves the shelf. */
export function openBox(id, count) {
  const b = state.boxes[id]; if (!b) return null;
  const m = newModel({ name: b.name, army: b.army, game: b.game, spot: b.spot, notes: b.notes, photos: [...b.photos], n: { boxed: count } });
  if (b.qty > 1) { b.qty--; b.size = count; b.updated = Date.now(); } else delete state.boxes[id];
  save(true);
  return m;
}

// ---- time spent ----
// The running clock is a start time, not a counter, so it keeps going with the app closed.
export const timed = (id) => state.palettes[id] || state.models[id];
export const spent = (x) => (x.log || []).reduce((n, l) => n + l.m, 0); // minutes
export function startClock(id) { if (state.run) stopClock(); if (!timed(id)) return; state.run = { id, t: Date.now() }; save(); }
export function stopClock(minutes) {
  const r = state.run; state.run = null; if (!r) return 0;
  const m = minutes ?? Math.round((Date.now() - r.t) / 60000), x = timed(r.id);
  if (x && m > 0) { (x.log ||= []).push({ id: uid(), t: r.t, m }); x.updated = Date.now(); }
  save(); return m;
}
export function logTime(id, m, t = Date.now()) { const x = timed(id); if (!x || !(m > 0)) return; (x.log ||= []).push({ id: uid(), t, m: Math.round(m) }); save(); }

// ---- the project you were last on ----
// Which one was open is kept on this device only, so looking at a page never counts as a change to sync.
const LAST = "painting-plastic-last";
export function opened(id) { if (timed(id)) try { localStorage.setItem(LAST, JSON.stringify({ id, t: Date.now() })); } catch { /* out of space: the last change decides instead */ } }
/** The model or palette opened or changed last. Finished ones don't count, nor do models only logged in the inventory. */
export function lastProject() {
  if (state.run && timed(state.run.id)) return timed(state.run.id);
  let o = null; try { o = JSON.parse(localStorage.getItem(LAST)); } catch { /* none kept */ }
  const at = (x) => Math.max(x.updated || x.created || 0, o?.id === x.id ? o.t : 0, ...(x.log || []).map((l) => Math.min(l.t, Date.now())));
  const begun = (m) => stageOf(m) !== "boxed" || Object.values(m.n).filter(Boolean).length > 1 || m.updated > m.created || m.photos.length || m.links.length || m.log?.length;
  return [...models().filter((m) => stageOf(m) !== "done" && begun(m)), ...palettes().filter((p) => p.status !== "done")].sort((a, b) => at(b) - at(a))[0] || null;
}

// ---- 3D test models, armies, racks, journal, goals ----
// All kept the same way: a list keyed by id, each with when it was made and last changed, which is what syncing goes by.
export function make(list, init = {}, pre = "x") { const id = init.id || pre + uid(), now = Date.now(); state[list][id] = { created: now, updated: now, ...init, id }; save(true); return state[list][id]; }
export function edit(list, id, f, quiet) { const x = state[list][id]; if (!x) return; f(x); x.updated = Date.now(); save(quiet); }
export const listOf = (list) => Object.values(state[list] || {}).sort((a, b) => b.updated - a.updated);

// ---- schemes ----
export const schemes = () => Object.values(state.schemes).sort((a, b) => b.updated - a.updated);

// ---- photos ----
const db = new Promise((ok, no) => {
  const r = indexedDB.open("painting-plastic-photos", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("photos");
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
db.catch(() => {});
const tx = async (mode, f) => {
  const d = await db;
  return new Promise((ok, no) => { const t = d.transaction("photos", mode), q = f(t.objectStore("photos")); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); });
};
const urls = new Map();
export async function photoURL(id) {
  if (urls.has(id)) return urls.get(id);
  const b = await tx("readonly", (s) => s.get(id));
  if (!b) return null;
  const u = URL.createObjectURL(b);
  urls.set(id, u);
  return u;
}
export async function addPhoto(file, max = 1600) {
  const c = await openPhoto(file, max);
  return addBlob(await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.86)));
}
export async function addBlob(b) {
  const id = "ph-" + uid();
  await tx("readwrite", (s) => s.put(b, id));
  navigator.storage?.persist?.();
  return id;
}
// Photos nothing points at any more are cleared when the app next opens, so Undo always has them.
export const photoRefs = (s) => new Set([...[s.palettes, s.guides, s.models, s.boxes || {}, s.journal || {}].flatMap((o) => Object.values(o)).flatMap((p) => [...p.photos, p.spin?.ph, ...(p.sections || []).flatMap((x) => x.steps.map((y) => y.ph))]), ...Object.values(s.schemes || {}).flatMap((x) => [x.photo, x.shot, ...x.areas.map((a) => a.mask)]), ...Object.values(s.paints).flatMap((p) => [p.photo, p.sw]), ...Object.values(s.custom).map((p) => p.photo)].filter(Boolean));
export const photoKeys = () => tx("readonly", (s) => s.getAllKeys());
export const getPhoto = (id) => tx("readonly", (s) => s.get(id));
export const putPhoto = (id, blob) => tx("readwrite", (s) => s.put(blob, id));
export async function sweepPhotos() {
  const used = photoRefs(state);
  for (const k of await tx("readonly", (s) => s.getAllKeys())) if (!used.has(k)) await tx("readwrite", (s) => s.delete(k));
}

// ---- backup ----
const asData = (b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
export async function backupBlob() {
  const photos = {};
  for (const k of await tx("readonly", (s) => s.getAllKeys())) photos[k] = await asData(await tx("readonly", (s) => s.get(k)));
  return new Blob([JSON.stringify({ app: "painting-plastic", kind: "paints", saved: new Date().toISOString(), state, photos })], { type: "application/json" });
}
export function readBackup(text) {
  let j; try { j = JSON.parse(text); } catch { j = null; }
  if (j?.app !== "painting-plastic" || j.kind !== "paints" || !j.state?.paints || !j.state?.palettes) throw new Error("That file isn't a Painting Plastic paint backup.");
  return j;
}
export async function restore(text) {
  const j = readBackup(text);
  for (const [k, u] of Object.entries(j.photos || {})) {
    if (!/^data:image\//.test(u)) continue;
    const b = await (await fetch(u)).blob();
    await tx("readwrite", (s) => s.put(b, k)); urls.delete(k);
  }
  state = { ...EMPTY(), ...j.state };
  save();
  return j;
}
