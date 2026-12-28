// Schemes: try paints on a photo of an unpainted model. Areas are parts of the photo, coats are paints laid on them in order.
import { S, uid, save, undoable, getPhoto, putPhoto, addPhoto, newPalette, schemes } from "./store.js";
import * as C from "./catalog.js";
import { $, esc, icon, chip, finish, strip, head, empty, plural, row, openSheet, closeSheet, toast, fillPhotos } from "./ui.js";
import { shot } from "./paints.js";
import { findParts, maskOf, partAt, pieceAt } from "./regions.js";
import { bounds, paintAll, readShape, setLight, soften, START } from "./shade.js";

const WORK = 1400; // the photo's longest side while painting. Areas are saved at this size.
export const COVS = [
  ["base", "Base", "Covers the whole area", "Opacity"],
  ["layer", "Layer", "Only the raised parts", "How far down it reaches"],
  ["edge", "Edge", "Sharp edges and fine lines", "How much of the edges"],
  ["wash", "Wash", "Settles in the recesses", "Strength"],
  ["contrast", "Contrast", "Tints everything, darker in the recesses", "Thickness"],
];
const COV = Object.fromEntries(COVS.map((c) => [c[0], c]));
export const covFor = (p) => ({ wash: "wash", contrast: "contrast", ink: "contrast", layer: "layer", dry: "layer", technical: "edge" })[p.t] || "base";
const ROLE = { base: "Base", layer: "Layer", edge: "Edge highlight", wash: "Wash", contrast: "Contrast" };
const TOOLS = [["tap", "Tap", "drop", "Tap a part and the app finds its edges."], ["fill", "Fill", "paints", "Drag across a part. Each piece you touch fills to its own edges."], ["brush", "Brush", "edit", "Paint the area by hand."], ["line", "Outline", "lasso", "Draw around a part. It closes itself when you let go."]];

// ---------- the list of schemes ----------
export function gallery() {
  const all = schemes();
  const h = head("Color schemes", { back: "#/tools", right: `<button class="ib" data-act="sc-new" aria-label="New scheme">${icon("plus")}</button>` });
  if (!all.length) return h + empty("See the paint before you open the pot", "Add a photo of a built or primed model. Pick a paint, tap a part, and see it with the shadows and detail of your own model.", `<button class="btn pri" data-act="sc-new">${icon("camera")}Add a photo</button><p style="margin:18px 0 0">Works best with one model, a plain background, soft light and grey or white primer.</p>`);
  return h + `<div class="pals">${all.map((s) => { const ps = [...new Set(s.coats.map((c) => c.p))].map(C.paint); return `<a class="pal" href="#/scheme/${s.id}">${shot(s.shot || s.photo)}${strip(ps)}<strong>${esc(s.name || "Untitled scheme")}</strong><small>${ps.length ? plural(ps.length, "paint") : "Nothing painted yet"}</small></a>`; }).join("")}</div>`;
}
export async function create(photo, name = "") {
  const id = "s" + uid(), now = Date.now();
  S().schemes[id] = { id, name, photo, created: now, updated: now, set: { primer: "auto", depth: 1, light: 1 }, areas: [], coats: [] };
  save(true); return id;
}

// ---------- the bench: one scheme being worked on ----------
let ed = null; // what's open: the photo, its shape, the areas' masks and where you're looking
const sch = () => S().schemes[ed?.id];
const areaOf = (id) => sch()?.areas.find((a) => a.id === id);
const touch = (quiet = true) => { const s = sch(); if (s) { s.updated = Date.now(); ed.dirty = true; save(quiet); } };
const held = { p: "", cov: "base" }; // the paint on your brush

export const screen = (id) => { const s = S().schemes[id]; if (!s) return head("Scheme not found", { back: "#/schemes" });
  return head("", { back: "#/schemes", right: `<button class="btn sm" id="scBefore">Before</button><button class="ib" data-act="sc-share" aria-label="Share as a picture">${icon("share")}</button>` }) + `<h1 class="skip">${esc(s.name || "Color scheme")}</h1><div class="bench2"><div class="stagebox"><div class="stage" id="stage"><p class="loading" id="stageSay" role="status">Reading the photo…</p></div></div><div id="panel"></div></div>`; };

function readPhoto(px, w, h) {
  const here = () => { const parts = findParts(px, w, h); return { parts, shape: readShape(px, w, h, parts.subject) }; };
  return new Promise((ok) => {
    let k; try { k = new Worker(new URL("shape-worker.js", import.meta.url), { type: "module" }); } catch { return ok(here()); }
    const end = (v) => { k.terminate(); ok(v); };
    k.onerror = () => end(here()); k.onmessage = ({ data }) => end(data.error ? here() : data);
    k.postMessage({ px, w, h });
  });
}
const pixels = async (blob, w, h) => {
  const im = await createImageBitmap(blob), k = Math.min(1, WORK / Math.max(im.width, im.height)), c = document.createElement("canvas");
  c.width = w || Math.round(im.width * k); c.height = h || Math.round(im.height * k);
  const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, c.width, c.height); im.close();
  return x.getImageData(0, 0, c.width, c.height);
};

/** Puts the bench on screen, opening the scheme first if it isn't open yet. */
export async function mount(id) {
  if (!S().schemes[id]) return;
  if (ed?.id !== id) {
    const me = ed = { id, masks: new Map(), view: { k: 1, x: 0, y: 0 }, area: "", edit: null, ready: false };
    const blob = await getPhoto(S().schemes[id].photo).catch(() => null);
    let im = null; if (blob) im = await pixels(blob).catch(() => null);
    if (ed !== me) return;
    if (!im) { ed = null; const s = $("#stageSay"); if (s) s.textContent = "This photo isn't on this device yet. If you sync, give it a moment and open the scheme again."; return; }
    const { width: w, height: h } = im, got = await readPhoto(im.data, w, h); if (ed !== me) return;
    Object.assign(me, { w, h, px: im.data, parts: got.parts, shape: got.shape, out: new ImageData(w, h) });
    me.canvas = Object.assign(document.createElement("canvas"), { width: w, height: h }); me.over = Object.assign(document.createElement("canvas"), { width: w, height: h, className: "over" });
    me.wrap = document.createElement("div"); me.wrap.className = "sheetpic"; me.wrap.append(me.canvas, me.over);
    relight(); me.ready = true;
  }
  if (!ed.ready) return;
  const st = $("#stage"); if (!st) return;
  st.style.setProperty("--ar", ed.w / ed.h); st.replaceChildren(ed.wrap);
  st.insertAdjacentHTML("beforeend", `<div class="zoom"><button class="ib" data-act="sc-zoom" data-v="1.6" aria-label="Zoom in">${icon("plus")}</button><button class="ib" data-act="sc-zoom" data-v="0.625" aria-label="Zoom out">${icon("minus")}</button></div>`);
  hands(st); look(); before();
  if (ed.area && !areaOf(ed.area)) { ed.area = ""; ed.edit = null; }
  await masks(); panel(); repaint(); outline();
}
async function masks() {
  const me = ed; for (const a of sch().areas) {
    if (me.masks.get(a.id)?.src === a.mask || !a.mask) continue;
    const b = await getPhoto(a.mask).catch(() => null); if (!b) continue;
    // Synced files all arrive labelled as JPG, whatever is inside.
    const im = await pixels(new Blob([b], { type: "image/png" }), me.w, me.h).catch(() => null); if (!im) continue;
    const m = new Uint8Array(me.w * me.h); for (let i = 0; i < m.length; i++) m[i] = im.data[i * 4] > 127 ? 255 : 0;
    setMask(a.id, m, a.mask);
  }
}
function setMask(id, m, src = "") { const soft = soften(m, ed.w, ed.h); let n = 0; for (let i = 0; i < m.length; i++) if (m[i]) n++; ed.masks.set(id, { m, soft, box: bounds(soft, ed.w, ed.h), n, src }); }
async function keepMask(a) {
  const k = ed.masks.get(a.id), c = document.createElement("canvas"); c.width = ed.w; c.height = ed.h;
  const x = c.getContext("2d"), im = x.createImageData(ed.w, ed.h); for (let i = 0; i < k.m.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = k.m[i]; im.data[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0);
  const id = "ph-" + uid(), b = await new Promise((ok) => c.toBlob(ok, "image/png"));
  try { await putPhoto(id, b); } catch { return toast("This device is out of space, so that area wasn't saved."); }
  const now = areaOf(a.id); if (now) { k.src = id; now.mask = id; touch(); }
}
/** Called when you go to another screen: finishes what was open and saves a small picture for the list. */
export async function leave() {
  if (!ed?.ready) { ed = null; return; }
  if (ed.edit) await finishEdit();
  const me = ed, s = sch(); ed = null;
  if (!me.dirty || !s) return;
  const c = document.createElement("canvas"), k = 520 / Math.max(me.w, me.h); c.width = Math.round(me.w * k); c.height = Math.round(me.h * k);
  c.getContext("2d").drawImage(me.canvas, 0, 0, c.width, c.height);
  const id = "ph-" + uid(), b = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
  try { await putPhoto(id, b); if (S().schemes[s.id]) { S().schemes[s.id].shot = id; save(location.hash !== "#/schemes"); } } catch { /* the photo itself still shows in the list */ }
}
addEventListener("resize", () => { if (ed?.ready) look(); });
addEventListener("pagehide", () => { if (ed?.edit) finishEdit(); });

// ---------- drawing ----------
const relight = () => setLight(ed.shape, sch()?.set);
let queued = 0;
function repaint() {
  if (queued) return;
  queued = requestAnimationFrame(() => {
    queued = 0; if (!ed?.ready || !sch()) return;
    const coats = ed.bare ? [] : sch().coats.filter((c) => !c.off && ed.masks.has(c.area)).map((c) => { const p = C.paint(c.p), k = ed.masks.get(c.area); return { mask: k.soft, box: k.box, h: p.h, metal: p.t === "metallic", clear: C.kind(p) === "clear", cov: c.cov, amt: c.amt }; });
    paintAll(ed.shape, coats, ed.out.data); ed.canvas.getContext("2d").putImageData(ed.out, 0, 0);
  });
}
/** Dims everything outside the area being worked on and traces its edge. */
function outline() {
  const { w, h, over } = ed, x = over.getContext("2d"), m = ed.edit?.m || (ed.flash && ed.masks.get(ed.area)?.m); x.clearRect(0, 0, w, h);
  if (m) {
    const im = x.createImageData(w, h), d = new Uint32Array(im.data.buffer), box = ed.fw || w, r = Math.max(1, Math.round(w / box / ed.view.k * 1.3)), dim = ed.edit ? 0x8c000000 : 0;
    for (let y = 0, i = 0; y < h; y++) for (let q = 0; q < w; q++, i++) {
      const on = m[i] > 0, near = (q >= r && m[i - r] > 0 !== on) || (q < w - r && m[i + r] > 0 !== on) || (y >= r && m[i - r * w] > 0 !== on) || (y < h - r && m[i + r * w] > 0 !== on);
      d[i] = near ? (on ? 0xff000000 : 0xffffffff) : on ? 0 : dim;
    }
    x.putImageData(im, 0, 0);
  }
  if (ed.path?.length > 1) { const k = w / (ed.fw || w) / ed.view.k; x.beginPath(); ed.path.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.lineWidth = 4 * k; x.strokeStyle = "#000"; x.stroke(); x.lineWidth = 2 * k; x.strokeStyle = "#fff"; x.stroke(); }
}
let flashing = 0;
function flash() { clearTimeout(flashing); ed.flash = true; outline(); flashing = setTimeout(() => { if (ed) { ed.flash = false; if (!ed.edit) outline(); } }, 1100); }
function before() {
  const b = $("#scBefore"); if (!b) return;
  const set = (v) => { if (ed && !!ed.bare !== v) { ed.bare = v; b.setAttribute("aria-pressed", v); repaint(); } };
  b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); set(true); }; b.onpointerup = b.onpointercancel = () => set(false); b.oncontextmenu = (e) => e.preventDefault();
  b.onkeydown = (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); set(true); } }; b.onkeyup = b.onblur = () => set(false);
}

// ---------- looking around and touching the photo ----------
function look() {
  const v = ed.view, st = $("#stage"); if (!st?.clientWidth) return; const W = st.clientWidth, H = st.clientHeight;
  // At rest the whole photo fits. Zoomed in, it can use all the room there is.
  const fit = Math.min(W / ed.w, H / ed.h), w = ed.fw = ed.w * fit, h = ed.fh = ed.h * fit, hold = (at, room, size) => (size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, at)));
  ed.wrap.style.width = `${w}px`; ed.wrap.style.height = `${h}px`;
  v.k = Math.min(10, Math.max(1, v.k)); v.x = hold(v.x, W, w * v.k); v.y = hold(v.y, H, h * v.k);
  ed.wrap.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.k})`;
}
function zoomAt(f, cx, cy) { const v = ed.view, k = Math.min(10, Math.max(1, v.k * f)), r = k / v.k; v.x = cx - (cx - v.x) * r; v.y = cy - (cy - v.y) * r; v.k = k; look(); if (ed.edit) outline(); }
function hands(st) {
  const down = new Map(); let mode = "", start = null, last = null, pinch = null;
  const spot = (e) => { const b = st.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, v = ed.view; return { x, y, px: Math.floor((x - v.x) / v.k / ed.fw * ed.w), py: Math.floor((y - v.y) / v.k / ed.fh * ed.h) }; };
  const two = () => { const [a, b] = [...down.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  st.onpointerdown = (e) => {
    if (e.target.closest(".zoom") || !ed?.ready) return;
    e.preventDefault(); st.setPointerCapture(e.pointerId); const p = spot(e); down.set(e.pointerId, p);
    if (down.size === 2) { if (mode === "draw") cancelStroke(); mode = "pinch"; pinch = two(); return; }
    if (down.size > 2) return;
    start = last = p;
    if (ed.edit && ed.edit.tool !== "tap" && !e.button) { mode = "draw"; beginStroke(p); } else mode = e.button ? "pan" : "tap";
  };
  st.onpointermove = (e) => {
    if (!down.has(e.pointerId) || !ed?.ready) return; const p = spot(e); down.set(e.pointerId, p);
    if (mode === "pinch") { if (down.size < 2) return; const n = two(); ed.view.x += n.x - pinch.x; ed.view.y += n.y - pinch.y; zoomAt(n.d / pinch.d, n.x, n.y); pinch = n; return; }
    if (mode === "draw") { for (const c of e.getCoalescedEvents?.() || [e]) stroke(spot(c)); return; }
    if (mode === "tap" && Math.hypot(p.x - start.x, p.y - start.y) > 9) mode = "pan";
    if (mode === "pan") { ed.view.x += p.x - last.x; ed.view.y += p.y - last.y; look(); }
    last = p;
  };
  st.onpointerup = st.onpointercancel = (e) => {
    if (!down.delete(e.pointerId) || !ed?.ready) return;
    const was = mode; if (down.size) return; mode = "";
    if (was === "draw") e.type === "pointerup" ? endStroke() : cancelStroke(); else if (was === "tap" && e.type === "pointerup") tapped(start); else if (was === "pinch") outline();
  };
  st.oncontextmenu = (e) => e.preventDefault();
  st.onwheel = (e) => { if (!ed?.ready) return; e.preventDefault(); const p = spot(e); zoomAt(Math.exp(-e.deltaY * 0.0016), p.x, p.y); };
}
const inside = (p) => p.px >= 0 && p.py >= 0 && p.px < ed.w && p.py < ed.h;
function tapped(p) {
  if (!inside(p)) return;
  if (ed.edit) return pickPart(p);
  const i = p.py * ed.w + p.px;
  // The smallest area under your finger wins. One that covers most of the model is only reached from the list, so parts can still be added on top.
  const hit = sch().areas.filter((a) => { const k = ed.masks.get(a.id); return k?.m[i] && k.n < ed.parts.whole * 0.6; }).sort((a, b) => ed.masks.get(a.id).n - ed.masks.get(b.id).n)[0];
  if (!hit) {
    if (ed.parts.subject && !ed.parts.subject[i]) { ed.area = ""; panel(); return toast("That looks like the background. If it's part of the model, start a new area and use Brush or Outline."); }
    startArea(); return pickPart(p);
  }
  ed.area = hit.id; if (held.p) lay(hit.id); panel(); flash();
}

// ---------- areas ----------
const freeName = () => { const have = new Set(sch().areas.map((a) => a.name)); let n = 1; while (have.has(`Area ${n}`)) n++; return `Area ${n}`; };
const hush = () => document.querySelector("#toast")?.classList.remove("on"); // an old message would sit over the area tools
export function startArea(name) {
  const a = { id: uid(), name: name || freeName(), mask: "" }; sch().areas.push(a);
  hush(); ed.area = a.id; ed.edit = { id: a.id, fresh: true, m: new Uint8Array(ed.w * ed.h), past: [], tool: "tap", minus: false, size: ed.brush || 28, tap: null };
  if (held.p) lay(a.id, true);
  ed.flash = false; panel(); outline();
}
export function editArea() {
  const k = ed.masks.get(ed.area);
  hush(); ed.edit = { id: ed.area, m: k ? k.m.slice() : new Uint8Array(ed.w * ed.h), past: [], tool: "tap", minus: false, size: ed.brush || 28, tap: null }; panel(); outline();
}
export async function finishEdit() {
  const e = ed?.edit; if (!e) return; const a = areaOf(e.id); ed.edit = null; if (!a) return;
  if (!e.m.some(Boolean)) {
    if (e.fresh || !ed.masks.get(a.id)?.n) { const s = sch(); s.areas = s.areas.filter((x) => x.id !== a.id); s.coats = s.coats.filter((c) => c.area !== a.id); ed.masks.delete(a.id); ed.area = ""; touch(); }
    else toast("An area can't be empty, so it was left as it was. Delete it from its page instead.");
    setTimeout(() => ed && (panel(), repaint(), outline())); return;
  }
  setMask(a.id, e.m, "");
  if (held.p) ed.area = ""; // ready to tap the next part with the same paint
  const kept = keepMask(a); if ($("#panel")) { panel(); repaint(); outline(); } await kept;
}
function changed() { const e = ed.edit; setMask(e.id, e.m, ""); outline(); repaint(); panel(); }
const remember = () => { const e = ed.edit; e.past.push(e.m.slice()); if (e.past.length > 15) e.past.shift(); };
function mark(over) { const e = ed.edit, v = e.minus ? 0 : 255; for (let i = 0; i < over.length; i++) if (over[i]) e.m[i] = v; }
function pickPart(p) {
  if (ed.parts.subject && !ed.parts.subject[p.py * ed.w + p.px]) return toast("That looks like the background. If it's part of the model, use Brush or Outline.");
  const e = ed.edit, { levels, at } = partAt(ed.parts, p.px, p.py, ed.view.k); if (!levels.length) return;
  remember(); e.tap = { from: e.m.slice(), levels, at }; showLevel();
}
function showLevel() { const e = ed.edit, t = e.tap; e.m = t.from.slice(); mark(maskOf(ed.parts, t.levels[t.at])); changed(); }
export function step(by) { const t = ed.edit?.tap; if (!t || t.at + by < 0 || t.at + by >= t.levels.length) return; t.at += by; showLevel(); }
export function undoEdit() { const e = ed.edit; if (!e?.past.length) return; e.m = e.past.pop(); e.tap = null; changed(); }
export function whole() { const e = ed.edit; remember(); e.tap = null; const s = ed.parts.subject; for (let i = 0; i < e.m.length; i++) if (!s || s[i]) e.m[i] = e.minus ? 0 : 255; changed(); }
export function tool(v) { ed.edit.tool = v; panel(); }
export function side(v) { ed.edit.minus = !!v; panel(); }

// Where the stroke began: a drag that starts on the model doesn't pick up the backdrop.
const q0 = (e) => Math.min(ed.h - 1, Math.max(0, e.first.py)) * ed.w + Math.min(ed.w - 1, Math.max(0, e.first.px));
function beginStroke(p) { const e = ed.edit; remember(); e.tap = null; e.at = e.first = p; e.per = ed.w / ed.fw / ed.view.k; if (e.tool === "line") ed.path = [[p.px, p.py]]; stroke(p); }
function stroke(p) {
  const e = ed.edit; if (!e) return; const { w, h } = ed, q = e.at, far = Math.hypot(p.px - q.px, p.py - q.py), v = e.minus ? 0 : 255;
  if (e.tool === "line") { ed.path.push([p.px, p.py]); }
  else {
    const r = e.tool === "brush" ? Math.max(1, e.size / 2 * e.per) : 1, n = Math.max(1, Math.ceil(far / Math.max(1, r / 3)));
    for (let k = 0; k <= n; k++) {
      const x = q.px + (p.px - q.px) * k / n, y = q.py + (p.py - q.py) * k / n;
      if (e.tool === "fill") { const a = Math.round(x), b = Math.round(y); if (a >= 0 && b >= 0 && a < w && b < h) { const on = ed.parts.subject; if (on && !on[b * w + a] && on[q0(e)]) continue; const piece = pieceAt(ed.parts, a, b); (e.seen ||= new Set()).has(piece) || (e.seen.add(piece), mark(maskOf(ed.parts, piece))); } continue; }
      for (let b = Math.max(0, Math.ceil(y - r)); b <= Math.min(h - 1, y + r); b++) for (let a = Math.max(0, Math.ceil(x - r)); a <= Math.min(w - 1, x + r); a++) if ((a - x) ** 2 + (b - y) ** 2 <= r * r) e.m[b * w + a] = v;
    }
  }
  e.at = p; if (!ed.drawing) ed.drawing = requestAnimationFrame(() => { if (ed) { ed.drawing = 0; outline(); } });
}
function endStroke() {
  const e = ed.edit; if (!e) return; e.seen = null;
  if (e.tool === "line") {
    const path = ed.path; ed.path = null;
    if (path.length > 3) { const c = document.createElement("canvas"); c.width = ed.w; c.height = ed.h; const x = c.getContext("2d"); x.beginPath(); path.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.fill(); const d = x.getImageData(0, 0, ed.w, ed.h).data, m = new Uint8Array(e.m.length); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 127 ? 1 : 0; mark(m); }
  }
  changed();
}
function cancelStroke() { const e = ed.edit; ed.path = null; if (e) { e.seen = null; e.m = e.past.pop() || e.m; outline(); } }

// ---------- coats ----------
function lay(area, quiet) {
  const s = sch(), top = s.coats.filter((c) => c.area === area).at(-1); if (!held.p || (top?.p === held.p && top.cov === held.cov)) return;
  const put = () => { s.coats.push({ id: uid(), area, p: held.p, cov: held.cov, amt: START[held.cov] }); s.updated = Date.now(); };
  ed.dirty = true;
  if (quiet) { put(); save(true); } else { const undo = undoable(() => { put(); save(true); }); toast(`${C.paint(held.p).n} on ${areaOf(area).name}`, undo); }
  repaint();
}
export function load(id) { const p = C.paint(id); held.p = id; held.cov = covFor(p); closeSheet(); if (ed.area && !ed.edit) { lay(ed.area); flash(); } else if (ed.edit) lay(ed.edit.id, true); panel(); }
export function putDown() { held.p = ""; panel(); }
export function holdCov(v) { held.cov = v; panel(); }
export function select(id) { ed.area = id; panel(); if (id) flash(); }
export function again() { lay(ed.area); panel(); }
const coat = (id) => sch().coats.find((c) => c.id === id);
export function coatCov(id, v) { const c = coat(id); c.cov = v; c.amt = START[v]; touch(); panel(); repaint(); }
export function coatAmt(id, v, done) { const c = coat(id); c.amt = v; repaint(); if (done) touch(); }
export function coatHide(id) { const c = coat(id); if (c.off) delete c.off; else c.off = true; touch(); panel(); repaint(); }
export function coatDrop(id) { const n = C.paint(coat(id).p).n; toast(`${n} removed`, undoable(() => { const s = sch(); s.coats = s.coats.filter((c) => c.id !== id); touch(); })); panel(); repaint(); }
/** Swaps a coat with the one before it on the same area. */
export function coatDown(id) { const l = sch().coats, i = l.findIndex((c) => c.id === id); let j = i - 1; while (j >= 0 && l[j].area !== l[i].area) j--; if (j < 0) return; [l[i], l[j]] = [l[j], l[i]]; touch(); panel(); repaint(); }
export function dropArea() { const a = areaOf(ed.area); toast(`${a.name} deleted`, undoable(() => { const s = sch(); s.areas = s.areas.filter((x) => x.id !== a.id); s.coats = s.coats.filter((c) => c.area !== a.id); touch(); })); ed.area = ""; panel(); repaint(); outline(); }
export function setPhoto(k, v, done) { sch().set[k] = v; relight(); repaint(); if (done) touch(); }
export function rename(what, v) { if (what === "area") areaOf(ed.area).name = v; else sch().name = v; touch(); }
export function zoom(f) { const st = $("#stage"); zoomAt(f, st.clientWidth / 2, st.clientHeight / 2); }

// ---------- the panel beside the photo ----------
const covPick = (on, act, id = "") => `<div class="seg covs" role="group" aria-label="Where the paint goes">${COVS.map(([k, l]) => `<button data-act="${act}" data-v="${k}" data-id="${id}" aria-pressed="${on === k}">${l}</button>`).join("")}</div><p class="covsay">${COV[on][2]}.</p>`;
function brushCard() {
  if (!held.p) return `<button class="holding" data-act="sc-paints"><span class="chip none"></span><span class="rt"><strong>Pick a paint</strong><small>Then tap the parts of the model to put it on</small></span>${icon("next")}</button>`;
  const p = C.paint(held.p);
  return `<div class="holdbox"><div class="holding"><button class="hold1" data-act="sc-paints">${chip(p)}<span class="rt"><small>On your brush</small><strong>${esc(p.n)}</strong><small>${esc(p.b)}</small></span></button><button class="ib" data-act="sc-putdown" aria-label="Put ${esc(p.n)} down">${icon("x")}</button></div>${covPick(held.cov, "sc-hold")}</div>`;
}
function panel() {
  const el = $("#panel"); if (!el || !ed?.ready || !sch()) return;
  el.innerHTML = ed.edit ? editPanel() : ed.area ? areaPanel() : mainPanel(); fillPhotos(el);
}
function mainPanel() {
  const s = sch();
  return `${brushCard()}<p class="lead tip">${held.p ? "Tap a part of the model to paint it. Tap an area you already made to add this on top." : s.areas.length ? "Tap an area to see its paints, or a bare part to make a new area." : "You can also tap a part first and choose its paint after."}</p>
${s.areas.length ? `<ul class="rows">${s.areas.map((a) => { const cs = s.coats.filter((c) => c.area === a.id); return `<li class="row"><button class="rmain" data-act="sc-area" data-id="${a.id}"><span class="rt"><strong>${esc(a.name || "Unnamed area")}</strong><small>${cs.length ? esc(cs.map((c) => C.paint(c.p).n).join(", ")) : "No paint yet"}</small></span><span class="seam">${cs.length ? cs.map((c) => `<i style="background:${finish(C.paint(c.p))}"></i>`).join("") : `<i class="gap"></i>`}</span>${icon("next")}</button></li>`; }).join("")}</ul>` : ""}
<div class="btns"><button class="btn" data-act="sc-start">${icon("plus")}New area</button><button class="btn" data-act="sc-whole">Whole model</button></div>
<details class="more2"><summary>Photo and primer</summary><label class="f"><span>Primer in this photo</span><select data-ch="sc-primer">${[["auto", "Work it out from the photo"], ["white", "White or light"], ["grey", "Grey"], ["black", "Black or dark"]].map(([k, l]) => `<option value="${k}" ${s.set.primer === k ? "selected" : ""}>${l}</option>`).join("")}</select></label><p class="covsay">Contrast and washes are see-through, so the primer changes how bright they look.</p>
<label class="f"><span>Light</span><input type="range" min="0.5" max="1.8" step="0.02" value="${s.set.light}" data-in="sc-light"></label><label class="f"><span>Depth of the shadows</span><input type="range" min="0.5" max="1.6" step="0.02" value="${s.set.depth}" data-in="sc-depth"></label></details>
<label class="f" style="margin-top:20px"><span>Scheme name</span><input class="in" data-in="sc-name" value="${esc(s.name)}" placeholder="Red and gold test" maxlength="80"></label>
<div class="btns">${s.coats.length ? `<button class="btn" data-act="sc-palette">${icon("palettes")}Save as a palette</button>` : ""}<button class="btn" data-act="sc-copy">${icon("copy")}Try another version</button><button class="btn bad" data-act="sc-del">${icon("trash")}Delete</button></div>`;
}
function areaPanel() {
  const a = areaOf(ed.area), cs = sch().coats.filter((c) => c.area === a.id), top = cs.at(-1), p = held.p && C.paint(held.p), can = p && !(top?.p === held.p && top.cov === held.cov);
  return `<div class="sech" style="margin-top:0"><button class="ib" data-act="sc-area" data-id="" aria-label="All areas">${icon("back")}</button><input class="in" list="scnames" data-in="sc-area" value="${esc(a.name)}" aria-label="Area name" maxlength="40"></div><datalist id="scnames">${["Armour", "Trim", "Cloth", "Skin", "Leather", "Metal", "Weapon", "Hair", "Eyes", "Base"].map((x) => `<option>${x}</option>`).join("")}</datalist>
<div class="btns" style="margin:0 0 18px"><button class="btn sm" data-act="sc-edit">${icon("edit")}Change the area</button><button class="btn sm bad" data-act="sc-drop">${icon("trash")}Delete area</button></div>
${cs.length ? `<p class="covsay">Painted in this order, first coat at the top.</p>` : `<p class="lead">No paint on this area yet.</p>`}
<ol class="coats">${cs.map((c, i) => { const q = C.paint(c.p); return `<li class="coat ${c.off ? "isoff" : ""}"><div class="holding">${chip(q)}<span class="rt"><strong>${esc(q.n)}</strong><small>${esc(q.b)}</small></span><button class="ib" data-act="sc-up" data-id="${c.id}" aria-label="Move ${esc(q.n)} earlier" ${i ? "" : "disabled"}>${icon("up")}</button><button class="ib" data-act="sc-hide" data-id="${c.id}" aria-pressed="${!c.off}" aria-label="Show ${esc(q.n)}">${icon(c.off ? "hidden" : "eye")}</button><button class="ib" data-act="sc-x" data-id="${c.id}" aria-label="Remove ${esc(q.n)}">${icon("trash")}</button></div>${covPick(c.cov, "sc-cov", c.id)}<label class="amt"><span>${COV[c.cov][3]}</span><input type="range" min="0" max="1" step="0.01" value="${c.amt}" data-in="sc-amt" data-id="${c.id}"></label></li>`; }).join("")}</ol>
<div class="btns">${can ? `<button class="btn pri" data-act="sc-again">${chip(p)}Add ${esc(p.n)}</button>` : ""}<button class="btn ${can ? "" : "pri"}" data-act="sc-paints">${icon("plus")}${can ? "Another paint" : "Add a paint"}</button></div>`;
}
function editPanel() {
  const e = ed.edit, t = e.tap, any = e.m.some(Boolean);
  return `<div class="tools4" role="group" aria-label="How to select">${TOOLS.map(([k, l, i]) => `<button data-act="sc-tool" data-v="${k}" aria-pressed="${e.tool === k}">${icon(i)}${l}</button>`).join("")}</div>
<div class="seg" role="group" aria-label="Add or remove"><button data-act="sc-side" data-v="" aria-pressed="${!e.minus}">${icon("plus")}Add</button><button data-act="sc-side" data-v="1" aria-pressed="${e.minus}">${icon("minus")}Remove</button></div>
${e.tool === "tap" ? `<div class="fit"><button class="btn" data-act="sc-step" data-v="-1" ${t && t.at > 0 ? "" : "disabled"}>Smaller</button><span>${t ? "Last tap" : "Tap the model"}</span><button class="btn" data-act="sc-step" data-v="1" ${t && t.at < t.levels.length - 1 ? "" : "disabled"}>Bigger</button></div>` : e.tool === "brush" ? `<label class="amt"><span>Brush size</span><input type="range" min="4" max="90" value="${e.size}" data-in="sc-size"></label>` : ""}
<div class="btns"><button class="btn" data-act="sc-back" ${e.past.length ? "" : "disabled"}>${icon("undo")}Undo</button><button class="btn" data-act="sc-all">Whole model</button><button class="btn pri grow" data-act="sc-done">Done</button></div>
<p class="lead tip">${e.tool === "tap" && any ? "Tap more parts to add them to this area." : TOOLS.find((x) => x[0] === e.tool)[3]} Pinch or scroll to zoom in.</p>`;
}
export function brushSize(v) { ed.brush = ed.edit.size = +v; }

// ---------- choosing a paint ----------
export const pick = { q: "", own: true };
export function paintSheet() {
  Object.assign(pick, { q: "", own: C.owned().length > 0 });
  openSheet(`<h2 id="sheetT">Pick a paint</h2><div class="seg" role="group" aria-label="Which paints"><button data-act="sc-own" data-v="1" aria-pressed="${pick.own}">My inventory</button><button data-act="sc-own" data-v="" aria-pressed="${!pick.own}">Every brand</button></div><label class="search">${icon("search")}<input id="scq" type="search" placeholder="Name, brand or type" aria-label="Search paints" autocomplete="off"></label><div id="scl">${paintList()}</div>`, "tall");
}
export function paintList() {
  const from = pick.own ? C.owned() : C.all().filter(C.current), ps = pick.q ? C.search(pick.q, from) : [...from].sort(C.byColor);
  if (!ps.length) return pick.own && !pick.q ? empty("You haven't added any paints yet", "Switch to Every brand to pick from the full catalog.") : `<p class="lead">No paints match.</p>`;
  return `<ul class="rows">${ps.slice(0, 120).map((p) => row(p, { act: "sc-load" })).join("")}</ul>${ps.length > 120 ? `<p class="lead" style="margin-top:12px">Showing 120 of ${ps.length}. Search to narrow it down.</p>` : ""}`;
}

// ---------- taking it further ----------
export const picture = () => new Promise((ok) => ed.canvas.toBlob(ok, "image/jpeg", 0.92));
export const current = () => sch();
/** A palette with a part for each area and a step for each coat, so the scheme can be followed at the desk. */
export async function toPalette() {
  const s = sch(), photo = await addPhoto(await picture());
  const sections = s.areas.map((a) => ({ id: uid(), name: a.name, steps: s.coats.filter((c) => c.area === a.id && !c.off).map((c) => ({ id: uid(), p: c.p, role: ROLE[c.cov] })) })).filter((x) => x.steps.length);
  return newPalette({ name: s.name || "Color scheme", status: "planned", photos: [photo], sections });
}
export function copyOf(from) {
  const s = structuredClone(S().schemes[from]), id = "s" + uid(), now = Date.now(), base = (s.name || "Untitled scheme").replace(/, version \d+$/, "");
  S().schemes[id] = { ...s, id, name: `${base}, version ${schemes().filter((x) => x.photo === s.photo).length + 1}`, created: now, updated: now }; save(true); return id;
}
export function drop() { const s = sch(), n = s.name || "Scheme"; ed.dirty = false; const undo = undoable(() => { delete S().schemes[s.id]; save(true); }); toast(`${n} deleted`, undo); }
