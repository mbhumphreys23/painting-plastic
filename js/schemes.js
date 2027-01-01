// Schemes: try paints on a photo of an unpainted model. Areas are parts of the photo, coats are paints laid on them in order.
import { S, uid, save, undoable, getPhoto, putPhoto, addPhoto, newPalette, schemes } from "./store.js";
import * as C from "./catalog.js";
import { $, esc, icon, chip, finish, strip, head, empty, plural, row, openSheet, closeSheet, toast, fillPhotos } from "./ui.js";
import { shot } from "./paints.js";
import { findParts, glances, maskOf, partAt, pieceAt, snug } from "./regions.js";
import { finder, team, trace } from "./partfinder.js";
import { cut, opened } from "./segment.js";
import { bounds, paintAll, readShape, setLight, soften, START } from "./shade.js";
import { BRUSHES, brushOf, stroke as newStroke } from "./brush.js";

const WORK = 1400; // the photo's longest side while painting. Areas are saved at this size.
/** Ways to put a paint on: key, name, what it does, what the slider changes, and which group it's in. */
export const COVS = [
  ["base", "Base", "Covers the whole area", "Opacity", "Cover"],
  ["layer", "Layer", "Only the raised parts", "How far down it reaches", "Cover"],
  ["edge", "Edge", "Sharp edges and fine lines", "How much of the edges", "Cover"],
  ["wash", "Wash", "Settles in the recesses", "Strength", "See-through"],
  ["contrast", "Contrast", "Tints everything, darker in the recesses", "Thickness", "See-through"],
  ["glaze", "Glaze", "A thin, even tint over what's there", "Strength", "See-through"],
  ["blend", "Blend", "Fades smoothly into the coat below", "How far it reaches", "Texture"],
  ["dry", "Drybrush", "Broken strokes on the raised detail", "How much paint", "Texture"],
  ["stipple", "Stipple", "Small dots, closer together in the light", "How many dots", "Texture"],
  ["chips", "Chipping", "Sponged scuffs, mostly along the edges", "How worn", "Weathering"],
  ["streaks", "Streaks", "Rust and grime running down", "How dirty", "Weathering"],
  ["spatter", "Spatter", "Flecks of mud or blood", "How much", "Weathering"],
];
const DIRS = [["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"], ["light", "Light"], ["shade", "Shade"]];
const COV = Object.fromEntries(COVS.map((c) => [c[0], c]));
export const covFor = (p) => ({ wash: "wash", contrast: "contrast", ink: "contrast", layer: "layer", dry: "dry", technical: "edge" })[p.t] || "base";
const ROLE = { base: "Base", layer: "Layer", edge: "Edge highlight", wash: "Wash", contrast: "Contrast", glaze: "Glaze", blend: "Layer", dry: "Drybrush", stipple: "Layer", chips: "Weathering", streaks: "Weathering", spatter: "Weathering" };
const TOOLS = [["tap", "Object", "object", "Tap a part, or hold to see what you'll get and slide to another. Drag around a part to pick what's inside."], ["fill", "Fill", "paints", "Drag across a part. Each piece you touch fills to its own edges."], ["brush", "Brush", "edit", "Paint the area by hand."], ["line", "Outline", "lasso", "Draw around a part. It closes itself when you let go."]];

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
const held = { p: "", cov: "base", dir: "top" }; // the paint on your brush
const tray = { brush: "round", size: {}, strength: {}, where: "model", erase: false }; // the brush in your hand when painting on the photo

export const screen = (id) => { const s = S().schemes[id]; if (!s) return head("Scheme not found", { back: "#/schemes" });
  return head("", { back: "#/schemes", right: `<button class="btn sm" id="scBefore">Before</button><button class="ib" data-act="sc-share" aria-label="Share as a picture">${icon("share")}</button>` }) + `<h1 class="skip">${esc(s.name || "Color scheme")}</h1><div class="bench2"><div class="stagebox"><div class="stage" id="stage"><p class="loading" id="stageSay" role="status">Reading the photo…</p></div></div><div id="panel"></div></div>`; };

function readPhoto(px, w, h) {
  const here = async () => { const f = await finder(), parts = findParts(px, w, h, f && trace(f, px, w, h)); return { parts, shape: readShape(px, w, h, parts.subject) }; };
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
    ed?.team?.stop(); ed?.eye?.stop(); const me = ed = { id, masks: new Map(), view: { k: 1, x: 0, y: 0 }, area: "", edit: null, ready: false };
    const blob = await getPhoto(S().schemes[id].photo).catch(() => null);
    let im = null; if (blob) im = await pixels(blob).catch(() => null);
    if (ed !== me) return;
    if (!im) { ed = null; const s = $("#stageSay"); if (s) s.textContent = "This photo isn't on this device yet. If you sync, give it a moment and open the scheme again."; return; }
    const { width: w, height: h } = im, [got, find] = await Promise.all([readPhoto(im.data, w, h), finder()]); if (ed !== me) return;
    Object.assign(me, { w, h, find, px: im.data, parts: got.parts, shape: got.shape, out: new ImageData(w, h) });
    me.canvas = Object.assign(document.createElement("canvas"), { width: w, height: h }); me.over = Object.assign(document.createElement("canvas"), { width: w, height: h, className: "over" });
    me.wrap = document.createElement("div"); me.wrap.className = "sheetpic"; me.wrap.append(me.canvas, me.over);
    me.glow = Object.assign(document.createElement("canvas"), { width: w, height: h, className: "over glow" }); me.wrap.insertBefore(me.glow, me.over);
    me.team = find && me.parts.view ? team(me.parts.view) : null; me.eye = opened(im.data, w, h, me.parts.view?.edge); me.eye.up.then((ok) => { me.sees = ok; if (ok) { me.team?.stop(); me.team = null; } if (ed === me) panel(); }); relight(); me.ready = true;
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
    if (me.masks.get(a.id)?.src === a.mask || !a.mask || me.unsaved?.has(a.id)) continue;
    const b = await getPhoto(a.mask).catch(() => null); if (!b) continue;
    // Synced files all arrive labelled as JPG, whatever is inside.
    const im = await pixels(new Blob([b], { type: "image/png" }), me.w, me.h).catch(() => null); if (!im) continue;
    const m = new Uint8Array(me.w * me.h); for (let i = 0; i < m.length; i++) m[i] = a.free ? im.data[i * 4] : im.data[i * 4] > 127 ? 255 : 0;
    setMask(a.id, m, a.mask);
  }
}
function setMask(id, m, src = "") {
  if (areaOf(id)?.free) { ed.masks.set(id, { m, soft: m, box: bounds(m, ed.w, ed.h), n: 0, src }); return; } // painted by hand: thick and thin are kept as they are
  const soft = soften(m, ed.w, ed.h); let n = 0; for (let i = 0; i < m.length; i++) if (m[i]) n++; ed.masks.set(id, { m, soft, box: bounds(soft, ed.w, ed.h), n, src });
}
async function keepMask(a) {
  const k = ed.masks.get(a.id), me = ed, c = document.createElement("canvas"); c.width = ed.w; c.height = ed.h;
  const x = c.getContext("2d"), im = x.createImageData(ed.w, ed.h); for (let i = 0; i < k.m.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = k.m[i]; im.data[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0);
  const id = "ph-" + uid(), b = await new Promise((ok) => c.toBlob(ok, "image/png"));
  try { await putPhoto(id, b); } catch { return toast("This device is out of space, so that area wasn't saved."); }
  const now = S().schemes[me.id]?.areas.find((x) => x.id === a.id); if (!now) return; k.src = id; now.mask = id; if (ed === me) touch(); else save(true);
}
/** Called when you go to another screen: finishes what was open and saves a small picture for the list. */
export async function leave() {
  if (!ed?.ready) { ed = null; return; }
  if (ed.edit) await finishEdit();
  await keepHand();
  const me = ed, s = sch(); ed = null; me.team?.stop(); me.eye?.stop();
  if (!me.dirty || !s) return;
  const c = document.createElement("canvas"), k = 520 / Math.max(me.w, me.h); c.width = Math.round(me.w * k); c.height = Math.round(me.h * k);
  c.getContext("2d").drawImage(me.canvas, 0, 0, c.width, c.height);
  const id = "ph-" + uid(), b = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
  try { await putPhoto(id, b); if (S().schemes[s.id]) { S().schemes[s.id].shot = id; save(location.hash !== "#/schemes"); } } catch { /* the photo itself still shows in the list */ }
}
addEventListener("resize", () => { if (ed?.ready) look(); });
addEventListener("pagehide", () => { if (ed?.edit) finishEdit(); if (ed?.ready) keepHand(); });

// ---------- drawing ----------
const relight = () => setLight(ed.shape, sch()?.set);
let queued = 0;
const coatList = () => (ed.bare ? [] : sch().coats.filter((c) => !c.off && ed.masks.has(c.area)).map((c) => { const p = C.paint(c.p), k = ed.masks.get(c.area); return { id: c.id, mask: k.soft, box: k.box, hand: areaOf(c.area)?.free, h: p.h, metal: p.t === "metallic", clear: C.kind(p) === "clear", cov: c.cov, amt: c.amt, dir: c.dir }; }));
/** Redraws the picture on the next frame. With a box, only that part of it, which keeps up with a brush. */
function repaint(win = null) {
  if (!win) ed.redo = "all"; else if (ed.redo !== "all") { const o = ed.redo; ed.redo = o ? { x0: Math.min(o.x0, win.x0), y0: Math.min(o.y0, win.y0), x1: Math.max(o.x1, win.x1), y1: Math.max(o.y1, win.y1) } : win; }
  if (queued) return;
  queued = requestAnimationFrame(() => {
    queued = 0; if (!ed?.ready || !sch()) return;
    const b = ed.redo === "all" ? null : ed.redo, x = ed.canvas.getContext("2d"); ed.redo = null;
    paintAll(ed.shape, coatList(), ed.out.data, b); if (b) x.putImageData(ed.out, 0, 0, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); else x.putImageData(ed.out, 0, 0);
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
  const down = new Map(); let mode = "", start = null, last = null, pinch = null, still = 0;
  const calm = () => { clearTimeout(still); still = 0; };
  const spot = (e) => { const b = st.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, v = ed.view; return { x, y, px: Math.floor((x - v.x) / v.k / ed.fw * ed.w), py: Math.floor((y - v.y) / v.k / ed.fh * ed.h), press: e.pointerType === "pen" && e.pressure ? 0.35 + 0.9 * e.pressure : 1 }; };
  const two = () => { const [a, b] = [...down.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  st.onpointerdown = (e) => {
    if (e.target.closest(".zoom") || !ed?.ready) return;
    e.preventDefault(); st.setPointerCapture(e.pointerId); const p = spot(e); down.set(e.pointerId, p);
    if (down.size === 2) { calm(); unpeek(); if (mode === "draw") cancelStroke(); else if (mode === "paint") cancelPaint(); else if (mode === "round") { ed.path = null; outline(); } mode = "pinch"; pinch = two(); return; }
    if (down.size > 2) return;
    start = last = p;
    if (ed.hand && !e.button) { mode = beginPaint(p) ? "paint" : "pan"; return; }
    if (ed.edit && ed.edit.tool !== "tap" && !e.button) { mode = "draw"; beginStroke(p); return; }
    mode = e.button ? "pan" : "tap"; if (mode === "tap") { peek(p); still = setTimeout(() => { if (mode === "tap") { mode = "peek"; navigator.vibrate?.(8); } }, 280); } // held still: now it can slide from part to part
  };
  st.onpointermove = (e) => {
    if (ed?.hand && e.pointerType === "mouse") { const b = st.getBoundingClientRect(); ring(e.clientX - b.left, e.clientY - b.top); }
    if (!down.size && e.pointerType === "mouse" && ed?.ready && !ed.hand && (!ed.edit || ed.edit.tool === "tap")) return e.target.closest(".zoom") ? unpeek() : peek(spot(e));
    if (!down.has(e.pointerId) || !ed?.ready) return; const p = spot(e); down.set(e.pointerId, p);
    if (mode === "pinch") { if (down.size < 2) return; const n = two(); ed.view.x += n.x - pinch.x; ed.view.y += n.y - pinch.y; zoomAt(n.d / pinch.d, n.x, n.y); pinch = n; return; }
    if (mode === "draw") { for (const c of e.getCoalescedEvents?.() || [e]) stroke(spot(c)); return; }
    if (mode === "paint") { for (const c of e.getCoalescedEvents?.() || [e]) movePaint(spot(c)); return; }
    if (mode === "tap" && Math.hypot(p.x - start.x, p.y - start.y) > 9) { calm(); unpeek(); mode = ed.edit ? "round" : "pan"; if (ed.edit) ed.path = [[start.px, start.py]]; }
    if (mode === "peek") peek(p);
    if (mode === "round") { const c = ed.path, [a, b] = c[0]; if (drag === "box") ed.path = [[a, b], [p.px, b], [p.px, p.py], [a, p.py], [a, b]]; else c.push([p.px, p.py]); if (!ed.drawing) ed.drawing = requestAnimationFrame(() => { if (ed) { ed.drawing = 0; outline(); } }); }
    if (mode === "pan") { ed.view.x += p.x - last.x; ed.view.y += p.y - last.y; look(); }
    last = p;
  };
  st.onpointerup = st.onpointercancel = (e) => {
    if (!down.delete(e.pointerId) || !ed?.ready) return;
    const was = mode; calm(); if (down.size) return; mode = "";
    if (was === "round") { const path = ed.path; ed.path = null; outline(); if (e.type === "pointerup") pickRound(path); return; }
    if (was === "peek") { if (e.type === "pointerup") tapped(last); else unpeek(); return; }
    if (was === "paint") { e.type === "pointerup" ? endPaint() : cancelPaint(); return; }
    if (was === "draw") e.type === "pointerup" ? endStroke() : cancelStroke(); else if (was === "tap" && e.type === "pointerup") tapped(start); else if (was === "pinch") outline();
    if (was === "tap" && e.type !== "pointerup") unpeek();
  };
  st.onpointerleave = () => { if (ed?.hand) ring(); else if (ed && !down.size) unpeek(); };
  st.oncontextmenu = (e) => e.preventDefault();
  st.onwheel = (e) => { if (!ed?.ready) return; e.preventDefault(); const p = spot(e); zoomAt(Math.exp(-e.deltaY * 0.0016), p.x, p.y); };
}
const inside = (p) => p.px >= 0 && p.py >= 0 && p.px < ed.w && p.py < ed.h;
/** The area under a spot. The smallest wins. One that covers most of the model is only reached from the list, so parts can still be added on top. */
const areaAt = (p) => sch().areas.filter((a) => { const k = ed.masks.get(a.id); return !a.free && k?.m[p.py * ed.w + p.px] && k.n < ed.parts.whole * 0.6; }).sort((a, b) => ed.masks.get(a.id).n - ed.masks.get(b.id).n)[0];
function tapped(p) {
  if (!inside(p)) return;
  if (ed.edit) return pickPart(p);
  const hit = areaAt(p); if (hit) unpeek();
  if (!hit) {
    if (offModel(p)) { unpeek(); ed.area = ""; panel(); return toast("That looks like the background. If it's part of the model, start a new area and use Brush or Outline."); }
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
  const e = ed?.edit; if (!e) return; if (e.busy) { await e.wait; if (ed?.edit !== e) return; } // a tap is still being worked out
  const a = areaOf(e.id); ed.edit = null; if (!a) return;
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
const offModel = (p) => ed.parts.subject && !ed.parts.subject[p.py * ed.w + p.px];
/** Runs a pick after the ones before it, in order, with a ring on the photo while it's worked out. */
function inTurn(p, find) {
  const e = ed.edit, me = ed; e.busy = (e.busy || 0) + 1;
  e.wait = (e.wait || Promise.resolve()).then(async () => {
    if (ed !== me || me.edit !== e) return;
    const dot = document.createElement("i"); dot.className = "seek"; dot.style.left = `${(p.px + 0.5) / me.w * 100}%`; dot.style.top = `${(p.py + 0.5) / me.h * 100}%`; dot.style.setProperty("--k", 1 / me.view.k); me.wrap.append(dot);
    const got = await find(me).finally(() => dot.remove()); if (ed !== me || me.edit !== e || !got?.levels.length) return;
    remember(); e.tap = { from: e.m.slice(), ...got }; showLevel();
  }).catch((x) => console.error(x)).finally(() => { e.busy--; });
}
function pickPart(p) {
  if (offModel(p)) { unpeek(); return toast("That looks like the background. If it's part of the model, use Brush or Outline."); }
  const lit = ed.lit && Math.hypot(ed.lit.p.px - p.px, ed.lit.p.py - p.py) * ed.fw / ed.w * ed.view.k < 14 ? ed.lit : null; unpeek(); // what was lit up is what you get
  inTurn(p, async (me) => lit || (await seenAt(me, p)) || byLooks(me, p));
}
/** The app's first way to find a part: slower and less sure, but there from the start, with nothing to download. */
async function byLooks(me, p) {
  let looks = null; if (me.team) looks = await me.team.look(glances(me.parts, p.px, p.py)).catch(() => { me.team?.stop(); me.team = null; return null; });
  return partAt(me.parts, p.px, p.py, me.view.k, me.find, looks);
}
/** The part at a spot as the selection network sees it, as sizes from small to large. Null while it isn't ready. */
async function seenAt(me, p) {
  if (!me.sees) return null; const shown = me.showAll && shownAt(me, p), seen = await me.eye.ask([[p.px, p.py]]).catch(() => null);
  return seen || shown ? sizes(me, seen || [], shown || seen[0], p) : null;
}
/** The smallest of the parts that are lit up at a spot. */
const shownAt = (me, p) => me.every?.filter((c) => p.px >= c.x0 && p.py >= c.y0 && p.px < c.x0 + c.w && p.py < c.y0 + c.h && c.m[(p.py - c.y0) * c.w + p.px - c.x0]).sort((a, b) => a.n - b.n)[0];
function sizes(me, seen, first, p) {
  if (!first?.n) return null; const levels = [first], apart = (n) => levels.every((o) => n < o.n * 0.8 || n > o.n * 1.25); for (const c of seen) if (c !== first && c.n && apart(c.n)) levels.push(c);
  const of = (v) => (Array.isArray(v) ? v.reduce((n, u) => n + me.parts.size[u], 0) : me.parts.size[v]); if (p) for (const v of partAt(me.parts, p.px, p.py, me.view.k).levels) if (of(v) > Math.max(...levels.map((l) => l.n)) * 1.25) levels.push({ n: of(v), v });
  levels.sort((a, b) => a.n - b.n); return { levels, at: levels.indexOf(first) };
}
/** One size as a mask of the whole photo. */
function full(me, l) { const c = piece(l); if (!c) return maskOf(me.parts, l.v ?? l); const out = new Uint8Array(me.w * me.h); for (let y = 0; y < c.h; y++) out.set(c.m.subarray(y * c.w, (y + 1) * c.w), (y + c.y0) * me.w + c.x0); return out; }
/** The bit of the photo a size covers. Null for sizes made of the photo's own pieces. */
const piece = (l) => (l.m ? l : l.p ? (l.mask ||= cut(l)) : null);
function showLevel() { const e = ed.edit, t = e.tap; e.m = t.from.slice(); mark(full(ed, t.levels[t.at])); changed(); }
export function step(by) { const t = ed.edit?.tap; if (!t || t.at + by < 0 || t.at + by >= t.levels.length) return; t.at += by; showLevel(); }

// ---------- lighting parts up before they're picked ----------
let drag = "box"; // what a drag with the object tool draws: a box or a loop
export function setDrag(v) { drag = v; panel(); }
/** Lights up the part under a finger that's held down, or under the mouse. Only the latest spot counts. */
function peek(p) {
  const me = ed; if (!inside(p) || offModel(p) || !me.sees) { me.want = null; me.peeks = false; me.lit = null; return shine(me); }
  const old = !me.edit && areaAt(p); if (old) { me.want = null; me.peeks = true; me.lit = { p, at: 0, levels: [{ x0: 0, y0: 0, w: me.w, h: me.h, m: me.masks.get(old.id).m }] }; return shine(me); } // an area you made lights up as it is
  me.peeks = true; me.want = p; if (me.asking) return; me.asking = true;
  (async () => { while (me.want && ed === me) { const q = me.want; me.want = null; const r = await seenAt(me, q).catch(() => null); if (ed !== me || !me.peeks) break; me.lit = r && { ...r, p: q }; shine(me); } me.asking = false; if (me.want && me.peeks && ed === me) peek(me.want); })();
}
function unpeek() { if (!ed) return; ed.peeks = false; ed.want = null; ed.lit = null; shine(ed); }
function shine(me) {
  const x = me.glow.getContext("2d"), c = me.peeks && me.lit?.levels[me.lit.at]; x.clearRect(0, 0, me.w, me.h); if (me.every && me.showAll) for (const q of me.every) tint(x, q, q.hue, 0.34); if (!c) return;
  tint(x, piece(c) || { x0: 0, y0: 0, w: me.w, h: me.h, m: full(me, c) }, 212, 0.5);
}
/** Colors one part, with a bright line around it that stays the same width when you zoom. */
function tint(x, c, hue, a) {
  const t = new OffscreenCanvas(c.w, c.h), y = t.getContext("2d"), im = y.createImageData(c.w, c.h), d = new Uint32Array(im.data.buffer), [r, g, b] = rgbOf(hue), fill = (Math.round(a * 255) << 24 | b << 16 | g << 8 | r) >>> 0, k = Math.max(1, Math.round(ed.w / (ed.fw || ed.w) / ed.view.k * 1.5)), { w, h, m } = c;
  for (let v = 0, i = 0; v < h; v++) for (let u = 0; u < w; u++, i++) if (m[i]) d[i] = u < k || v < k || u >= w - k || v >= h - k || !m[i - k] || !m[i + k] || !m[i - k * w] || !m[i + k * w] ? 0xffffffff : fill; y.putImageData(im, 0, 0); x.drawImage(t, c.x0, c.y0);
}
const rgbOf = (hue) => [0, 8, 4].map((n) => { const k = (n + hue / 30) % 12; return Math.round(255 * (0.55 - 0.45 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); });
/** A box or a loop around something picks the thing inside it. */
function pickRound(path) {
  const xs = path.map((q) => q[0]), ys = path.map((q) => q[1]), x0 = Math.max(0, Math.min(...xs)), x1 = Math.min(ed.w - 1, Math.max(...xs)), y0 = Math.max(0, Math.min(...ys)), y1 = Math.min(ed.h - 1, Math.max(...ys)); if (x1 - x0 < 4 || y1 - y0 < 4) return;
  const loop = inLoop(path);
  inTurn({ px: (x0 + x1) / 2, py: (y0 + y1) / 2 }, async (me) => {
    const seen = (await me.eye?.up) && (await me.eye.ask([[x0, y0], [x1, y1]], { box: true }).catch(() => null));
    if (seen) { // a loop says more than its four corners do
      const within = (l) => { const c = piece(l); let on = 0; for (let y = 0, i = 0; y < c.h; y++) for (let x = 0; x < c.w; x++, i++) if (c.m[i] && loop[(y + c.y0) * me.w + x + c.x0]) on++; return on / Math.max(1, c.n); }, best = seen.filter((c) => c.n).map((c) => [c, c.score + (drag === "loop" ? 3 * Math.log(within(c) + 0.01) : 0)]).sort((a, b) => b[1] - a[1])[0]; if (best) return sizes(me, seen, best[0]);
    }
    const s = bare(), m = loop.map((v, i) => (v && (!s || s[i]) ? 1 : 0)); return { levels: [{ x0: 0, y0: 0, w: me.w, h: me.h, n: 1, m }], at: 0 }; // no network here: everything on the model inside the line
  });
}
/** What a closed line goes around, as a mask of the photo. */
function inLoop(path) { const c = document.createElement("canvas"); c.width = ed.w; c.height = ed.h; const x = c.getContext("2d"); x.beginPath(); path.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.fill(); const d = x.getImageData(0, 0, ed.w, ed.h).data, m = new Uint8Array(ed.w * ed.h); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 127 ? 1 : 0; return m; }
/** Finds every part it can and lights them all up, each in its own color. */
export async function showAll() {
  const me = ed; me.showAll = !me.showAll; panel(); shine(me); if (!me.showAll || me.every || me.hunting || !(await me.eye?.up) || ed !== me) return;
  me.hunting = true; panel(); await me.eye.sharp; if (ed !== me) return; // the closer views are what tells a real part from a guess
  const { w, h } = me, s = bare(), got = me.every = [], gap = Math.max(8, Math.sqrt(me.parts.whole / 150)), spots = []; let drawn = 0;
  for (let y = gap / 2, r = 0; y < h; y += gap, r++) for (let x = gap / 2 + (r % 2) * gap / 2; x < w; x += gap) { const q = { px: x | 0, py: y | 0 }; if (!s || s[q.py * w + q.px]) spots.push(q); }
  const share = (a, b) => { const x0 = Math.max(a.x0, b.x0), x1 = Math.min(a.x0 + a.w, b.x0 + b.w), y0 = Math.max(a.y0, b.y0), y1 = Math.min(a.y0 + a.h, b.y0 + b.h); let n = 0; for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) if (a.m[(y - a.y0) * a.w + x - a.x0] && b.m[(y - b.y0) * b.w + x - b.x0]) n += 4; return n / (a.n + b.n - n); };
  const onModel = (s, c) => { let n = 0; for (let y = 0, i = 0; y < c.h; y++) for (let x = 0; x < c.w; x++, i++) if (c.m[i] && s[(y + c.y0) * w + x + c.x0]) n++; return n / c.n; };
  const one = async () => {
    for (let q; (q = spots.pop()) && ed === me;) {
      if (shownAt(me, q)?.n < gap * gap * 10) continue; // there's a small part here already
      const a = (await me.eye.ask([[q.px, q.py]], { soon: false }).catch(() => []))[0]; if (ed !== me) return; if (!a?.n || a.score < SURE || a.n > me.parts.whole * 0.5) continue; const c = { ...cut(a), score: a.score }; if (!c.n || (s && onModel(s, c) < 0.6)) continue;
      const twins = got.filter((o) => share(o, c) > 0.5); if (twins.some((o) => o.score >= c.score)) continue; for (const o of twins) got.splice(got.indexOf(o), 1); c.hue = twins[0]?.hue ?? (me.hues = (me.hues || 20) + 137.5) % 360; got.push(c); got.sort((x, y) => y.n - x.n);
      if (me.showAll && performance.now() - drawn > 250) { drawn = performance.now(); shine(me); }
    }
  }; spots.reverse(); await Promise.all([one(), one(), one(), one()]); me.hunting = false; if (ed === me) { shine(me); panel(); }
}
const SURE = -1.2; // parts that score lower are left out when all of them are shown
export function undoEdit() { const e = ed.edit; if (!e?.past.length) return; e.m = e.past.pop(); e.tap = null; changed(); }
/** The model itself, without any of the dark backdrop around it. */
const bare = () => (ed.snug ||= ed.parts.subject && snug(ed.px, ed.parts.subject, ed.w, ed.h));
export function whole() { const e = ed.edit; remember(); e.tap = null; const s = bare(); for (let i = 0; i < e.m.length; i++) if (!s || s[i]) e.m[i] = e.minus ? 0 : 255; changed(); }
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
    if (path.length > 3) mark(inLoop(path));
  }
  changed();
}
function cancelStroke() { const e = ed.edit; ed.path = null; if (e) { e.seen = null; e.m = e.past.pop() || e.m; outline(); } }

// ---------- painting straight onto the photo ----------
const sizeOf = () => tray.size[tray.brush] ?? brushOf(tray.brush)[4], strengthOf = () => tray.strength[tray.brush] ?? brushOf(tray.brush)[5];
const grow = (a, b) => (a && b ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : a || b);
export function openHand(on = "") {
  hush(); if (on) { const c = sch().coats.filter((x) => x.area === on).at(-1); if (c) held.p = c.p; tray.erase = false; }
  ed.hand = { past: [], on }; ed.area = ""; ed.flash = false; panel(); outline(); if (!held.p) paintSheet();
}
export function closeHand() { if (!ed.hand) return; ed.hand = null; ring(); keepHand(); panel(); }
/** What a stroke may land on: the whole model, the part it starts on, or anything. False if it can't start here. */
function limitAt(p) {
  if (tray.where === "all") return null;
  if (tray.where === "model") return ed.parts.subject ? (ed.onModel ||= soften(bare().map((v) => (v ? 255 : 0)), ed.w, ed.h)) : null;
  if (!inside(p)) return false; const i = p.py * ed.w + p.px, a = sch().areas.filter((x) => !x.free && ed.masks.get(x.id)?.m[i]).sort((x, y) => ed.masks.get(x.id).n - ed.masks.get(y.id).n)[0];
  if (a) return ed.masks.get(a.id).soft;
  if (ed.parts.subject && !ed.parts.subject[i]) return false;
  const shown = shownAt(ed, p); if (shown) return soften(full(ed, shown), ed.w, ed.h);
  const { levels, at } = partAt(ed.parts, p.px, p.py, ed.view.k, ed.find); return levels.length ? soften(maskOf(ed.parts, levels[at]), ed.w, ed.h) : false;
}
/** The layer this paint and brush go on: the one being worked on if it matches, or a new one on top. */
function layerFor(cov) {
  const s = sch(), fits = (c) => c && c.p === held.p && c.cov === cov && !c.off && areaOf(c.area)?.free && ed.masks.has(c.area);
  // Coats of the same paint at the top of the pile can be added to in any order, since they can't cover each other's color.
  let i = s.coats.length; while (i && s.coats[i - 1].p === held.p) i--; const c = [s.coats.filter((x) => x.area === ed.hand.on).at(-1), ...s.coats.slice(i).reverse()].find(fits); if (c) return { id: c.area, made: false };
  let n = 1; while (s.areas.some((a) => a.name === `Brushwork ${n}`)) n++;
  const id = uid(); s.areas.push({ id, name: `Brushwork ${n}`, mask: "", free: true }); s.coats.push({ id: uid(), area: id, p: held.p, cov, amt: START[cov] }); setMask(id, new Uint8Array(ed.w * ed.h)); return { id, made: true };
}
const unlayer = (id) => { const s = sch(); s.areas = s.areas.filter((a) => a.id !== id); s.coats = s.coats.filter((c) => c.area !== id); ed.masks.delete(id); ed.unsaved?.delete(id); };
function beginPaint(p) {
  if (!tray.erase && !held.p) { toast("Pick a paint first."); return false; }
  const limit = limitAt(p); if (limit === false) { toast("Start on the part you want to paint."); return false; }
  const [brush, , , cov] = brushOf(tray.brush), on = tray.erase ? sch().areas.filter((a) => a.free && ed.masks.has(a.id)).map((a) => a.id) : [], top = tray.erase ? null : layerFor(cov); if (top) on.push(top.id);
  if (!on.length) { toast("The eraser only removes paint you put on by hand."); return false; }
  const r = (tray.erase ? tray.size.erase ?? 24 : sizeOf()) / 2 * ed.w / ed.fw / ed.view.k;
  ed.paint = { made: top?.made ? top.id : "", on: on.map((id) => [id, newStroke({ m: ed.masks.get(id).m, w: ed.w, h: ed.h, limit, brush: tray.erase ? "round" : brush, r, strength: tray.erase ? 1 : strengthOf(), erase: tray.erase })]) };
  if (brush === "air" && !tray.erase) ed.paint.timer = setInterval(() => laid((s) => s.hold()), 40);
  movePaint(p); return true;
}
function laid(f) { if (!ed?.paint) return; for (const [id, s] of ed.paint.on) { const b = f(s); if (!b) continue; const k = ed.masks.get(id); if (!tray.erase) k.box = grow(k.box, b); repaint(b); } }
const movePaint = (p) => laid((s) => s.to(p.px + 0.5, p.py + 0.5, p.press));
function endPaint() {
  const t = ed.paint; if (!t) return; clearInterval(t.timer); ed.paint = null;
  ed.hand.past.push({ made: t.made, was: t.on.map(([id, s]) => [id, s.old]) }); if (ed.hand.past.length > 12) ed.hand.past.shift();
  if (!tray.erase) ed.hand.on = t.on[0][0];
  for (const [id] of t.on) (ed.unsaved ||= new Set()).add(id); touch(); clearTimeout(ed.later); ed.later = setTimeout(keepHand, 1500); panel();
}
function putBack({ made, was }) {
  for (const [id, m] of was) if (id === made) unlayer(id); else if (areaOf(id)) { setMask(id, m, ""); (ed.unsaved ||= new Set()).add(id); }
  touch(); clearTimeout(ed.later); ed.later = setTimeout(keepHand, 1500); repaint();
}
function cancelPaint() { const t = ed.paint; if (!t) return; clearInterval(t.timer); ed.paint = null; putBack({ made: t.made, was: t.on.map(([id, s]) => [id, s.old]) }); }
export function undoHand() { const t = ed.hand?.past.pop(); if (t) { putBack(t); panel(); } }
/** Saves the hand-painted layers that changed. */
async function keepHand() {
  if (!ed?.unsaved?.size) return; clearTimeout(ed.later); const ids = [...ed.unsaved]; ed.unsaved.clear();
  await Promise.all(ids.map((id) => areaOf(id) && ed.masks.has(id) && keepMask(areaOf(id))));
}
export function setBrush(k) { if (k === "erase") tray.erase = !tray.erase; else { tray.brush = k; tray.erase = false; } panel(); }
export function setWhere(v) { tray.where = v; panel(); }
export function handSize(v) { if (tray.erase) tray.size.erase = +v; else tray.size[tray.brush] = +v; const st = $("#stage"); ring(st.clientWidth / 2, st.clientHeight / 2, 900); }
export function handStrength(v) { tray.strength[tray.brush] = +v; }
let ringing = 0;
/** A circle the size of the brush, under the mouse or in the middle while the size changes. */
function ring(x, y, ms) {
  const st = $("#stage"); let el = st?.querySelector(".ring"); clearTimeout(ringing); if (x === undefined) return el?.remove();
  if (!el) { el = document.createElement("i"); el.className = "ring"; st.append(el); }
  const d = tray.erase ? tray.size.erase ?? 24 : sizeOf(); el.style.cssText = `left:${x}px;top:${y}px;width:${d}px;height:${d}px`; if (ms) ringing = setTimeout(() => el.remove(), ms);
}

// ---------- coats ----------
const sameTop = (area) => { const c = sch().coats.filter((x) => x.area === area).at(-1); return c?.p === held.p && c.cov === held.cov && (c.cov !== "blend" || (c.dir || "top") === held.dir); };
function lay(area, quiet) {
  const s = sch(); if (!held.p || sameTop(area)) return;
  const put = () => { s.coats.push({ id: uid(), area, p: held.p, cov: held.cov, amt: START[held.cov], ...(held.cov === "blend" ? { dir: held.dir } : {}) }); s.updated = Date.now(); };
  ed.dirty = true;
  if (quiet) { put(); save(true); } else { const undo = undoable(() => { put(); save(true); }); toast(`${C.paint(held.p).n} on ${areaOf(area).name}`, undo); }
  repaint();
}
export function load(id) {
  const p = C.paint(id), c = pick.coat && coat(pick.coat); closeSheet(); pick.coat = "";
  if (c) { // swapping the paint of a coat that's already on
    toast(`${p.n} instead of ${C.paint(c.p).n}`, undoable(() => { c.p = id; touch(); }));
    panel(); repaint(); return;
  }
  held.p = id; held.cov = covFor(p);
  if (ed.hand) tray.erase = false;
  else if (ed.edit) { // while choosing the area, a new paint takes the place of the one on it
    const own = sch().coats.filter((x) => x.area === ed.edit.id).at(-1);
    if (own) { own.p = id; if (ed.edit.fresh) { own.cov = held.cov; own.amt = START[held.cov]; } touch(); repaint(); } else lay(ed.edit.id, true);
  } else if (ed.area) { lay(ed.area); if (!areaOf(ed.area).free) flash(); }
  panel();
}
export function putDown() { held.p = ""; panel(); }
export function holdCov(v) { held.cov = v; panel(); }
export function setDir(id, v) { if (id) { coat(id).dir = v; touch(); repaint(); } else held.dir = v; panel(); }
export function select(id) { ed.area = id; panel(); if (id && !areaOf(id)?.free) flash(); }
export function again() { lay(ed.area); panel(); }
const coat = (id) => sch().coats.find((c) => c.id === id);
export function coatCov(id, v) { const c = coat(id); c.cov = v; c.amt = START[v]; if (v !== "blend") delete c.dir; touch(); panel(); repaint(); }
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
const fxButton = (cov, id = "") => `<button class="fx" data-act="sc-fx" data-id="${id}"><span class="rt"><small>Effect</small><strong>${COV[cov][1]}</strong><small>${COV[cov][2]}</small></span>${icon("next")}</button>`;
const dirPick = (on, id = "") => `<p class="covsay">Fade from</p><div class="seg covs" role="group" aria-label="Fade from">${DIRS.map(([k, l]) => `<button data-act="sc-dir" data-id="${id}" data-v="${k}" aria-pressed="${on === k}">${l}</button>`).join("")}</div>`;
// A made-up piece of armor with a rim, rivets and a panel line, for showing what each effect does.
let sample = null;
function samplePic(h, metal, clear, cov) {
  const w = 220, t = 150;
  if (!sample) {
    const px = new Uint8ClampedArray(w * t * 4);
    for (let y = 0; y < t; y++) for (let x = 0; x < w; x++) {
      let v = 150 - y * 0.55 + 26 * Math.cos((x - 80) / 62); const rim = y > 112; if (rim) v = 172 - (y - 112) * 1.7; if (y > 107 && y <= 112) v *= 0.42; if (Math.abs(x - 148 - (y - 60) * 0.12) < 1.6 && !rim) v *= 0.45; else if (Math.abs(x - 151.5 - (y - 60) * 0.12) < 1.4 && !rim) v *= 1.22;
      for (const a of [26, 82, 138, 194]) { const d = Math.hypot(x - a, y - 130); if (d < 7) v = 205 - (x - a + y - 130) * 7; else if (d < 9.5) v *= 0.6; }
      const i = (y * w + x) * 4; px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255;
    }
    sample = { sh: setLight(readShape(px, w, t), { primer: "grey" }), mask: new Uint8Array(w * t).fill(255), cv: Object.assign(document.createElement("canvas"), { width: w, height: t }) }; sample.sh.unit = 0.75;
  }
  const { sh, mask, cv } = sample, out = new ImageData(w, t); paintAll(sh, [{ id: "s", mask, box: { x0: 0, y0: 0, x1: w, y1: t }, h, metal, clear, cov, amt: START[cov] }], out.data);
  cv.getContext("2d").putImageData(out, 0, 0); return cv.toDataURL("image/jpeg", 0.85);
}
/** The sheet of effects, each shown in the paint it's for. */
export function fxSheet(id = "") {
  const c = id && coat(id), p = C.paint(c ? c.p : held.p), on = c ? c.cov : held.cov, hand = c && areaOf(c.area)?.free, groups = [...new Set(COVS.map((x) => x[4]))];
  openSheet(`<h2 id="sheetT">How ${esc(p.n)} goes on</h2>${groups.map((g) => `<h3 class="fxh">${g}</h3><div class="fxs">${COVS.filter((x) => x[4] === g && !(hand && x[0] === "blend")).map(([k, l, say]) => `<button data-act="${c ? "sc-cov" : "sc-hold"}" data-v="${k}" data-id="${id}" aria-pressed="${on === k}"><img alt="" src="${samplePic(p.h, p.t === "metallic", C.kind(p) === "clear", k)}"><strong>${l}</strong><small>${say}</small></button>`).join("")}</div>`).join("")}`, "tall");
}
const modes = (hand) => `<div class="seg" role="group" aria-label="How to paint"><button data-act="sc-handoff" aria-pressed="${!hand}">Paint parts</button><button data-act="sc-hand" aria-pressed="${!!hand}">Paint by hand</button></div>`;
const marks = {}; // a sample stroke of each brush, drawn by the brush itself
function markOf(k) {
  if (marks[k]) return marks[k]; const w = 120, h = 60, m = new Uint8Array(w * h), big = { detail: 2.5, round: 9, dry: 17, flick: 24, air: 22 }[k] || 14; let q = 7; const rand = () => ((q = (q * 16807) % 2147483647) / 2147483647);
  const s = newStroke({ m, w, h, brush: k, r: big, rand }); for (let i = 0; i <= 30; i++) s.to(18 + i * 2.8, 30 + 9 * Math.sin(i / 4.8));
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d"), im = x.createImageData(w, h); m.forEach((v, i) => { im.data[i * 4 + 3] = k === "glaze" || k === "wash" ? v * 0.5 : v; }); x.putImageData(im, 0, 0); return (marks[k] = c.toDataURL());
}
function handPanel() {
  const b = brushOf(tray.brush), er = tray.erase;
  return `${modes(true)}${brushCard(true)}
<div class="brushes" role="group" aria-label="Brush">${BRUSHES.map(([k, l]) => `<button data-act="sc-brush" data-v="${k}" aria-pressed="${!er && k === tray.brush}"><i style="--m:url(${markOf(k)})"></i>${l}</button>`).join("")}<button data-act="sc-brush" data-v="erase" aria-pressed="${er}"><span class="era">${icon("x")}</span>Eraser</button></div>
<p class="covsay">${er ? "Takes off paint you put on by hand. Painted parts are left alone." : b[2]}</p>
<label class="amt"><span>Size</span><input type="range" min="2" max="110" step="1" value="${er ? tray.size.erase ?? 24 : sizeOf()}" data-in="sc-bsize"></label>${er ? "" : `<label class="amt"><span>Strength</span><input type="range" min="0.05" max="1" step="0.01" value="${strengthOf()}" data-in="sc-bstr"></label>`}
<p class="covsay" style="margin:10px 0 6px">Where the paint can land</p><div class="seg covs" style="margin-top:0" role="group" aria-label="Where the paint can land">${[["model", "The model"], ["part", "One part"], ["all", "Anywhere"]].map(([k, l]) => `<button data-act="sc-where" data-v="${k}" aria-pressed="${tray.where === k}">${l}</button>`).join("")}</div>
<div class="btns"><button class="btn pri" data-act="sc-handoff">Done</button></div>
<p class="lead tip">${tray.where === "part" ? "Paint stays inside the part you start on." : "Drag with one finger to paint."} Pinch with two fingers to zoom in for finer work.</p>`;
}
function brushCard(hand) {
  if (!held.p) return `<button class="holding" data-act="sc-paints"><span class="chip none"></span><span class="rt"><strong>Pick a paint</strong><small>${hand ? "Then paint on the photo" : "Then tap the parts of the model to put it on"}</small></span>${icon("next")}</button>`;
  const p = C.paint(held.p);
  return `<div class="holdbox"><div class="holding"><button class="hold1" data-act="sc-paints">${chip(p)}<span class="rt"><small>On your brush</small><strong>${esc(p.n)}</strong><small>${esc(p.b)}</small></span></button><button class="ib" data-act="sc-putdown" aria-label="Put ${esc(p.n)} down">${icon("x")}</button></div>${hand ? "" : fxButton(held.cov) + (held.cov === "blend" ? dirPick(held.dir) : "")}</div>`;
}
function panel() {
  const el = $("#panel"); if (!el || !ed?.ready || !sch()) return;
  $("#stage .unhand")?.remove(); if (ed.hand?.past.length) $("#stage")?.insertAdjacentHTML("beforeend", `<div class="zoom unhand"><button class="ib" data-act="sc-unhand" aria-label="Undo the last stroke">${icon("undo")}</button></div>`);
  el.innerHTML = ed.hand ? handPanel() : ed.edit ? editPanel() : ed.area ? areaPanel() : mainPanel(); fillPhotos(el);
}
function mainPanel() {
  const s = sch();
  return `${modes(false)}${brushCard()}<p class="lead tip">${held.p ? "Tap a part of the model to paint it. Tap an area you already made to add this on top." : s.areas.length ? "Tap an area to see its paints, or a bare part to make a new area." : "You can also tap a part first and choose its paint after."}${ed.sees ? " Hold to light a part up before you pick it." : ""}</p>${everyButton()}
${s.areas.length ? `<ul class="rows">${s.areas.map((a) => { const cs = s.coats.filter((c) => c.area === a.id); return `<li class="row"><button class="rmain" data-act="sc-area" data-id="${a.id}"><span class="rt"><strong>${esc(a.name || "Unnamed area")}</strong><small>${cs.length ? esc(cs.map((c) => C.paint(c.p).n + (a.free && c.cov !== "base" ? `, ${COV[c.cov][1].toLowerCase()}` : "")).join(", ")) : "No paint yet"}</small></span><span class="seam">${cs.length ? cs.map((c) => `<i style="background:${finish(C.paint(c.p))}"></i>`).join("") : `<i class="gap"></i>`}</span>${icon("next")}</button></li>`; }).join("")}</ul>` : ""}
<div class="btns"><button class="btn" data-act="sc-start">${icon("plus")}New area</button><button class="btn" data-act="sc-whole">Whole model</button></div>
<details class="more2"><summary>Photo and primer</summary><label class="f"><span>Primer in this photo</span><select data-ch="sc-primer">${[["auto", "Work it out from the photo"], ["white", "White or light"], ["grey", "Grey"], ["black", "Black or dark"]].map(([k, l]) => `<option value="${k}" ${s.set.primer === k ? "selected" : ""}>${l}</option>`).join("")}</select></label><p class="covsay">Contrast and washes are see-through, so the primer changes how bright they look.</p>
<label class="f"><span>Light</span><input type="range" min="0.5" max="1.8" step="0.02" value="${s.set.light}" data-in="sc-light"></label><label class="f"><span>Depth of the shadows</span><input type="range" min="0.5" max="1.6" step="0.02" value="${s.set.depth}" data-in="sc-depth"></label></details>
<label class="f" style="margin-top:20px"><span>Scheme name</span><input class="in" data-in="sc-name" value="${esc(s.name)}" placeholder="Red and gold test" maxlength="80"></label>
<div class="btns">${s.coats.length ? `<button class="btn" data-act="sc-palette">${icon("palettes")}Save as a palette</button>` : ""}<button class="btn" data-act="sc-copy">${icon("copy")}Try another version</button><button class="btn bad" data-act="sc-del">${icon("trash")}Delete</button></div>`;
}
function areaPanel() {
  const a = areaOf(ed.area), cs = sch().coats.filter((c) => c.area === a.id), top = cs.at(-1), p = held.p && C.paint(held.p), can = p && !(top?.p === held.p && top.cov === held.cov);
  return `<div class="sech" style="margin-top:0"><button class="ib" data-act="sc-area" data-id="" aria-label="All areas">${icon("back")}</button><input class="in" list="scnames" data-in="sc-area" value="${esc(a.name)}" aria-label="Area name" maxlength="40"></div><datalist id="scnames">${["Armour", "Trim", "Cloth", "Skin", "Leather", "Metal", "Weapon", "Hair", "Eyes", "Base"].map((x) => `<option>${x}</option>`).join("")}</datalist>
<div class="btns" style="margin:0 0 18px">${a.free ? `<button class="btn sm" data-act="sc-hand" data-id="${a.id}">${icon("edit")}Keep painting</button>` : `<button class="btn sm" data-act="sc-edit">${icon("edit")}Change the area</button>`}<button class="btn sm bad" data-act="sc-drop">${icon("trash")}Delete area</button></div>
${cs.length ? `<p class="covsay">Painted in this order, first coat at the top.</p>` : `<p class="lead">No paint on this area yet.</p>`}
<ol class="coats">${cs.map((c, i) => { const q = C.paint(c.p); return `<li class="coat ${c.off ? "isoff" : ""}"><div class="holding"><button class="hold1" data-act="sc-paints" data-id="${c.id}" aria-label="Change ${esc(q.n)} to another paint">${chip(q)}<span class="rt"><strong>${esc(q.n)}</strong><small>${esc(q.b)}</small><small class="swap">Change paint</small></span></button><button class="ib" data-act="sc-up" data-id="${c.id}" aria-label="Move ${esc(q.n)} earlier" ${i ? "" : "disabled"}>${icon("up")}</button><button class="ib" data-act="sc-hide" data-id="${c.id}" aria-pressed="${!c.off}" aria-label="Show ${esc(q.n)}">${icon(c.off ? "hidden" : "eye")}</button><button class="ib" data-act="sc-x" data-id="${c.id}" aria-label="Remove ${esc(q.n)}">${icon("trash")}</button></div>${fxButton(c.cov, c.id)}${c.cov === "blend" ? dirPick(c.dir || "top", c.id) : ""}<label class="amt"><span>${COV[c.cov][3]}</span><input type="range" min="0" max="1" step="0.01" value="${c.amt}" data-in="sc-amt" data-id="${c.id}"></label></li>`; }).join("")}</ol>
<div class="btns">${can ? `<button class="btn pri" data-act="sc-again">${chip(p)}Add ${esc(p.n)}</button>` : ""}<button class="btn ${can ? "" : "pri"}" data-act="sc-paints">${icon("plus")}${can ? "Another paint" : "Add a paint"}</button></div>`;
}
/** The switch that lights up every part, and what the selection network is up to. */
const everyButton = () => (ed.eye && ed.sees !== false ? `<div class="btns"><button class="btn" data-act="sc-every" aria-pressed="${!!ed.showAll}" ${ed.sees ? "" : "disabled"}>${icon("parts")}${ed.sees ? (ed.showAll ? (ed.hunting ? "Finding the parts…" : "Hide the parts") : "Show all parts") : "Getting sharper selection ready…"}</button></div>` : "");
function editPanel() {
  const e = ed.edit, t = e.tap, any = e.m.some(Boolean), c = sch().coats.filter((x) => x.area === e.id).at(-1), p = c && C.paint(c.p);
  return `<div class="holdbox using">${p ? `<div class="holding"><button class="hold1" data-act="sc-paints">${chip(p)}<span class="rt"><small>Paint on this area</small><strong>${esc(p.n)}</strong></span><span class="swap">Change</span></button></div>` : `<button class="hold1" data-act="sc-paints"><span class="chip none"></span><span class="rt"><strong>Pick a paint</strong><small>For this area</small></span>${icon("next")}</button>`}</div><div class="tools4" role="group" aria-label="How to select">${TOOLS.map(([k, l, i]) => `<button data-act="sc-tool" data-v="${k}" aria-pressed="${e.tool === k}">${icon(i)}${l}</button>`).join("")}</div>
<div class="seg" role="group" aria-label="Add or remove"><button data-act="sc-side" data-v="" aria-pressed="${!e.minus}">${icon("plus")}Add</button><button data-act="sc-side" data-v="1" aria-pressed="${e.minus}">${icon("minus")}Remove</button></div>
${e.tool === "tap" ? `<div class="seg" role="group" aria-label="What a drag draws"><button data-act="sc-drag" data-v="box" aria-pressed="${drag === "box"}">${icon("frame")}Drag a box</button><button data-act="sc-drag" data-v="loop" aria-pressed="${drag === "loop"}">${icon("lasso")}Draw a loop</button></div><div class="fit"><button class="btn" data-act="sc-step" data-v="-1" ${t && t.at > 0 ? "" : "disabled"}>Smaller</button><span>${t ? "Last tap" : "Tap the model"}</span><button class="btn" data-act="sc-step" data-v="1" ${t && t.at < t.levels.length - 1 ? "" : "disabled"}>Bigger</button></div>` : e.tool === "brush" ? `<label class="amt"><span>Brush size</span><input type="range" min="4" max="90" value="${e.size}" data-in="sc-size"></label>` : ""}
<div class="btns"><button class="btn" data-act="sc-back" ${e.past.length ? "" : "disabled"}>${icon("undo")}Undo</button><button class="btn" data-act="sc-all">Whole model</button><button class="btn pri grow" data-act="sc-done">Done</button></div>
<p class="lead tip">${TOOLS.find((x) => x[0] === e.tool)[3]} ${e.tool === "tap" && any ? "Each pick adds to this area. " : ""}Two fingers zoom and move the photo.</p>${everyButton()}`;
}
export function brushSize(v) { ed.brush = ed.edit.size = +v; }

// ---------- choosing a paint ----------
export const pick = { q: "", own: true, coat: "" };
/** Pick the paint for your brush, or, given a coat, the paint to use for it instead. */
export function paintSheet(id = "") {
  Object.assign(pick, { q: "", coat: id, own: C.owned().length > 0 });
  openSheet(`<h2 id="sheetT">${id ? `Use instead of ${esc(C.paint(coat(id).p).n)}` : "Pick a paint"}</h2><div class="seg" role="group" aria-label="Which paints"><button data-act="sc-own" data-v="1" aria-pressed="${pick.own}">My inventory</button><button data-act="sc-own" data-v="" aria-pressed="${!pick.own}">Every brand</button></div><label class="search">${icon("search")}<input id="scq" type="search" placeholder="Name, brand or type" aria-label="Search paints" autocomplete="off"></label><div id="scl">${paintList()}</div>`, "tall");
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
