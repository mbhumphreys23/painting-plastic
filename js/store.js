// What you own, your palettes and settings live on this device: localStorage for the lists, IndexedDB for photos.
const KEY = "painting-plastic-paints-v1";
const EMPTY = () => ({ v: 1, paints: {}, custom: {}, palettes: {}, set: { primer: "auto" }, seen: null });

let state = EMPTY();
try { const raw = localStorage.getItem(KEY); if (raw) state = { ...EMPTY(), ...JSON.parse(raw) }; } catch (e) { console.warn("saved data could not be read", e); }
const subs = new Set();
let failed = null;

export const S = () => state;
export const onChange = (f) => subs.add(f);
export const onSaveError = (f) => { failed = f; };
export function save(quiet) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { failed?.(e); }
  if (!quiet) subs.forEach((f) => f());
}
export const today = () => new Date().toISOString().slice(0, 10);
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---- paints ----
export const mine = (id) => state.paints[id] || {};
export function setPaint(id, ch, quiet) {
  const p = { ...mine(id), ...ch };
  if (ch.own) { p.added ||= Date.now(); delete p.wish; }
  if (ch.own === false) { delete p.low; delete p.added; }
  for (const k of Object.keys(p)) if (p[k] === false || p[k] === "" || p[k] == null) delete p[k];
  if (Object.keys(p).length) state.paints[id] = p; else delete state.paints[id];
  save(quiet);
}
export const snapshot = () => JSON.stringify(state);
export const rollback = (s) => { state = JSON.parse(s); save(); };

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
export function editPalette(id, f) { const p = state.palettes[id]; if (!p) return; f(p); p.updated = Date.now(); save(); }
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
  let im;
  try { im = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Error("That file isn't a photo this browser can open. Try a JPG or PNG."); }
  const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement("canvas");
  c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
  const b = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.86)), id = "ph-" + uid();
  await tx("readwrite", (s) => s.put(b, id));
  navigator.storage?.persist?.();
  return id;
}
// Photos nothing points at any more are cleared when the app next opens, so Undo always has them.
export async function sweepPhotos() {
  const used = new Set([...Object.values(state.palettes).flatMap((p) => p.photos), ...Object.values(state.paints).map((p) => p.photo), ...Object.values(state.custom).map((p) => p.photo)]);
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
