// Test models: paint a 3D miniature with your own paints before opening a pot.
import * as St from "./store.js";
import * as C from "./catalog.js";
import { FIGURES, PASSES, Stand } from "./forge-gl.js";
import { rgb, hex, shade, ink } from "./color.js";
import { finishOf } from "./match.js";
import { choosePaint } from "./pickpaint.js";
import * as K from "./card.js";
import { packTest, unpackTest, testLink } from "./share.js";
import { $, app, dab, esc, icon, head, empty, plural, openSheet, closeSheet, toast, finish } from "./ui.js";

const PRIMERS = { grey: ["Grey", "#8B9094"], black: ["Black", "#26282B"], white: ["White", "#E4E4DF"], bone: ["Bone", "#CDBE9B"], brown: ["Brown", "#5A3F2E"], zenithal: ["Black, then white from above", "#8E9396"] };
export const GROUNDS = ["As painted", "Grass", "Snow", "Cracked earth", "Lava", "Paving", "Swamp"];
export const WEAR = [["chips", "Chipped paint"], ["mud", "Mud"], ["rust", "Rust"]];
const SOFT = new Set(["cloth", "cloak", "skin", "leather", "teeth", "suit", "belly", "wings", "arms", "horns", "claws", "spines"]); // never chips or rusts
const VARNISH = [["", "As it dries"], ["matte", "Matte"], ["satin", "Satin"], ["gloss", "Gloss"]];
const ROLES = [["b", "Base"], ["s", "Shade"], ["h", "Highlight"]];
// What a rolled scheme puts where.
const FAVOR = { armour: 0, helmet: 0, turret: 0, skirt: 0, cloth: 1, shoulder: 1, shield: 1, cloak: 1, skin: 4, trim: 2, metal: 2, pipes: 2, leather: 3, weapon: 3, suit: 3, tracks: 3, wheels: 0, fist: 2, crest: 5, teeth: 5, visor: 6, base: 3, belly: 5, wings: 1, arms: 4, horns: 3, claws: 3, spines: 1 };

export const fg = { part: "", yaw: 0.5, pitch: 0.12, zoom: 1, light: -0.7, undo: [], id: "" };
const test = (id = fg.id) => St.S().tests[id];
const partsOf = (t) => FIGURES[t.fig].parts;

// ---------- colors ----------
const over = (base, wash) => { const a = rgb(base), b = rgb(wash); return hex(...a.map((v, i) => (v * (0.25 + 0.75 * b[i] / 255) * 0.62) + b[i] * 0.1)); };
/** What one part looks like: its base, the shade in its recesses, its highlight, and how it shines. */
export function look(slot = {}, key = "", primer = "grey", varnish = "") {
  const pr = PRIMERS[primer]?.[1] || PRIMERS.grey[1], b = slot.b && C.paint(slot.b), glow = key === "visor" && !!b, soft = SOFT.has(key);
  if (!b && !slot.s && !slot.h) return { b: pr, ...(primer === "zenithal" ? { s: "#17181A", h: "#F4F4EF" } : { s: shade(pr, -0.5), h: shade(pr, 0.25) }), metal: false, glow: false, gloss: 0, soft };
  const base = b ? b.h : pr, s = slot.s && C.paint(slot.s), h = slot.h && C.paint(slot.h), metal = b?.t === "metallic", clear = b && C.kind(b) === "clear";
  const shine = { matte: 0, satin: 0.35, gloss: 0.95, metal: 0.4 }[varnish || (b ? finishOf(b) : "matte")];
  return { b: base, s: s ? (C.kind(s) === "clear" ? over(base, s.h) : s.h) : shade(base, clear ? -0.62 : -0.42), h: h ? h.h : clear ? shade(base, 0.42) : shade(base, metal ? 0.45 : 0.16), metal, glow, gloss: shine, soft };
}
const view = (t, more = {}) => ({ fig: t.fig, colors: partsOf(t).map(([k]) => look(t.parts[k], k, t.primer, t.varnish)), rim: t.rim ? C.paint(t.rim).h : "#0E0E10", yaw: fg.yaw, pitch: fg.pitch, zoom: fg.zoom, light: fg.light, ground: t.ground || 0, wear: WEAR.map(([k]) => (t.wear?.[k] ? 1 : 0)), ...more });
export const testPaints = (t) => [...new Set(partsOf(t).flatMap(([k]) => ROLES.map(([r]) => t.parts[k]?.[r])).filter(Boolean))];

// ---------- the stand ----------
let live = null, small = null, no3d = "", raf = 0, spin = 0, flash = 0, still = 0, scale = 0.6, slow = 0, last = 0;
const smooth = (v, w, h, n = PASSES) => { for (let i = 0; i < n; i++) small.draw(v, w, h, i); };
const boot = () => { try { live ||= new Stand(Object.assign(document.createElement("canvas"), { className: "fgc" })); if (live.lost) { live = null; return boot(); } } catch (e) { no3d = e.message; } return live; };
function paintNow(sharp, pass = 0) {
  const t = test(), host = $("#fgStage"); if (!t || !host || !live || live.c.parentNode !== host) return;
  const r = host.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2) * (sharp ? 1 : scale); if (!r.width) return;
  live.draw(view(t, { sel: partsOf(t).findIndex(([k]) => k === fg.part), flash }), Math.round(r.width * d), Math.round(r.height * d), pass);
  if (sharp && pass < PASSES - 1) still = setTimeout(() => { if (!raf) paintNow(true, pass + 1); }, 30); // standing still, so take the time to smooth the edges
}
function frame(now) {
  raf = 0; if (!$("#fgStage") || !live) return;
  if (last && now - last > 34) { if (++slow > 4 && scale > 0.28) { scale *= 0.8; slow = 0; } } last = now;
  if (spin) { fg.yaw += spin; spin *= 0.94; if (Math.abs(spin) < 0.002) spin = 0; }
  if (flash) flash = Math.max(0, flash - 0.06);
  paintNow(false);
  if (spin || flash) return ask();
  last = 0; clearTimeout(still); still = setTimeout(() => paintNow(true), 90);
}
const ask = () => { if (!raf) raf = requestAnimationFrame(frame); };
const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches;

/** Puts the stand into the page after a redraw. */
export async function mount(id) {
  if (fg.id !== id) Object.assign(fg, { id, yaw: 0.5, pitch: 0.12, zoom: 1, light: -0.7, undo: [] });
  const t = test(id), host = $("#fgStage"); if (!t || !host) return;
  if (!boot()) { host.innerHTML = `<p class="loading">${esc(no3d)} You can still choose its paints below.</p>`; return; }
  const fresh = !live.progs[t.fig]; host.append(live.c);
  if (fresh) { live.c.style.opacity = 0; try { await live.ready(t.fig); } catch (e) { host.innerHTML = `<p class="loading">${esc(e.message)}</p>`; return; } if (!$("#fgStage") || fg.id !== id) return; live.c.style.opacity = ""; if (!calm()) { fg.yaw = -0.5; spin = 0.062; } }
  $("#fgWait")?.remove(); hold(live.c); ask();
}
const fingers = new Map(); let from = null;
function hold(c) {
  if (c.dataset.on) return; c.dataset.on = 1;
  c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); spin = 0; from = fingers.size === 1 ? { x: e.clientX, y: e.clientY, t: Date.now(), far: 0 } : null; };
  c.onpointermove = (e) => {
    const p = fingers.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1];
    if (fingers.size === 2) { const o = [...fingers].find(([k]) => k !== e.pointerId)[1], a = Math.hypot(p[0] - o[0], p[1] - o[1]), b = Math.hypot(e.clientX - o[0], e.clientY - o[1]); fg.zoom = Math.min(2.4, Math.max(0.8, fg.zoom * b / (a || 1))); }
    else { if (from) from.far += Math.hypot(dx, dy); fg.yaw -= dx * 0.011; fg.pitch = Math.min(0.95, Math.max(-0.12, fg.pitch + dy * 0.007)); if (from) from.v = -dx * 0.011; }
    fingers.set(e.pointerId, [e.clientX, e.clientY]); ask();
  };
  c.onpointerup = (e) => {
    const f = from; fingers.delete(e.pointerId); from = null; if (!f) return;
    if (f.far < 8) { const r = c.getBoundingClientRect(), i = live.pick(view(test()), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); if (i >= 0) select(partsOf(test())[i][0], true); ask(); }
    else if (!calm() && Math.abs(f.v || 0) > 0.03) { spin = Math.max(-0.09, Math.min(0.09, f.v)); ask(); }
  };
  c.onpointercancel = (e) => { fingers.delete(e.pointerId); from = null; };
  c.onwheel = (e) => { if (!e.ctrlKey) return; e.preventDefault(); fg.zoom = Math.min(2.4, Math.max(0.8, fg.zoom * (e.deltaY < 0 ? 1.08 : 0.93))); ask(); };
}
addEventListener("resize", () => { if ($("#fgStage")) ask(); });

function select(k, tapped) {
  fg.part = k; flash = 1; ask(); const p = $("#fgPart"); if (p) p.innerHTML = panel(test());
  document.querySelectorAll("[data-act=fg-part]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === k));
  if (tapped) $(`[data-act=fg-part][data-v="${k}"]`)?.scrollIntoView({ inline: "center", block: "nearest", behavior: calm() ? "auto" : "smooth" });
}

// ---------- pictures of them ----------
const kept = new Map(); let line = Promise.resolve();
/** A small picture of a test model, made one at a time so the page stays quick. */
export function picture(t, { yaw = 0.5, pitch = 0.1, w = 300, h = 360, zoom = 1 } = {}) {
  const key = `${t.id}|${t.updated}|${yaw}|${pitch}|${w}`; if (kept.has(key)) return kept.get(key);
  const job = line.then(async () => { small ||= new Stand(document.createElement("canvas")); await small.ready(t.fig); smooth(view(t, { yaw, pitch, zoom, sel: -1, flash: 0, light: -0.7 }), w, h); return await new Promise((ok) => small.c.toBlob((b) => ok(b ? URL.createObjectURL(b) : ""), "image/png")); }).catch(() => "");
  line = job.catch(() => {}); for (const [k, j] of kept) if (k.startsWith(`${t.id}|`) && !k.startsWith(`${t.id}|${t.updated}|`)) { kept.delete(k); j.then((u) => setTimeout(() => u && URL.revokeObjectURL(u), 20000)); } // older looks of the same model
  kept.set(key, job); return job;
}
/** Every side of a test model, `n` pictures all the way round. */
export async function turn(t, n, w, h, step) {
  small ||= new Stand(document.createElement("canvas")); await small.ready(t.fig); const out = [];
  for (let i = 0; i < n; i++) { await line; smooth(view(t, { yaw: 0.5 + i / n * 2 * Math.PI, pitch: 0.1, zoom: 1, sel: -1, flash: 0, light: -0.7 }), w, h, 2); const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(small.c, 0, 0); out.push(c); step?.(i + 1); await new Promise((ok) => setTimeout(ok)); }
  return out;
}
export const holder = (t, cls = "") => `<img class="fgp ${cls}" data-fg="${t.id}" alt="">`;
export function fill(el = document) { el.querySelectorAll("img[data-fg]").forEach(async (i) => { const t = test(i.dataset.fg), y = +(i.dataset.yaw || 0.5); delete i.dataset.fg; const u = t && await picture(t, { yaw: y }); if (u) i.src = u; }); }

// ---------- screens ----------
const card = (t) => { const ps = testPaints(t).map(C.paint); return `<a class="pal fgcard" href="#/test/${t.id}"><span class="shot">${holder(t)}</span>${ps.length ? `<div class="strip" aria-hidden="true">${ps.slice(0, 8).map((p) => `<i style="background:${finish(p)}"></i>`).join("")}</div>` : ""}<strong>${esc(t.name || FIGURES[t.fig].name)}</strong><small>${ps.length ? plural(ps.length, "paint") : "Not painted yet"}</small></a>`; };
export function gallery() {
  const ts = St.listOf("tests");
  return head("Test models", { back: "#/tools", lead: "Turn a miniature round, tap a part and try your paints on it. Nothing gets opened and nothing gets stripped." }) + `<h2 class="sh">Start a new one</h2><div class="figs">${Object.entries(FIGURES).map(([k, f]) => `<button data-act="fg-new" data-v="${k}"><span class="shot"><img class="fgp" data-demo="${k}" alt=""></span><strong>${f.name}</strong></button>`).join("")}</div>${ts.length ? `<section><h2 class="sh">Yours</h2><div class="pals">${ts.map(card).join("")}</div></section>` : ""}`;
}
// The figures to start from wear sample colors, so the shelf isn't five grey lumps.
const DEMO = { dragon: ["#7A1F1C", "#D9C08A", "#3A2A2C"], trooper: ["#2F5D8C", "#E9E2CF", "#C8A24A"], knight: ["#9AA3A8", "#8F1D1F", "#C8A24A"], brute: ["#5D8A3A", "#7A3B22", "#9AA3A8"], machine: ["#8F1D1F", "#D9CFB4", "#B8763A"], tank: ["#6B7048", "#5A5F3C", "#4A4038"] };
export function demos() {
  document.querySelectorAll("img[data-demo]").forEach((i) => {
    const k = i.dataset.demo, [a, b, c] = DEMO[k]; delete i.dataset.demo;
    const cols = { armour: a, helmet: a, skin: a, turret: a, skirt: b, wheels: b, shoulder: b, cloth: b, shield: b, cloak: b, trim: c, metal: "#9AA3A8", pipes: c, leather: "#6B4326", suit: "#2B2D30", weapon: "#33363A", tracks: c, fist: "#4A4E53", belly: b, wings: c, arms: a, horns: "#D8CBA6", claws: "#2B2D30", spines: "#2B2D30", crest: "#E9E2CF", teeth: "#E9DDB8", visor: "#58D3C4", base: "#6B5A44" };
    if (k === "brute") cols.armour = "#7A3B22";
    const metal = ["metal", "pipes", ...(k === "knight" ? ["armour", "helmet", "trim"] : k === "tank" ? [] : ["trim"])];
    const key = "demo|" + k; if (!kept.has(key)) { const job = line.then(async () => { small ||= new Stand(document.createElement("canvas")); await small.ready(k); smooth({ fig: k, yaw: 0.5, pitch: 0.1, colors: FIGURES[k].parts.map(([p]) => ({ b: cols[p], s: shade(cols[p], -0.5), h: shade(cols[p], 0.25), metal: metal.includes(p), glow: p === "visor", gloss: 0.2, soft: SOFT.has(p) })) }, 260, 312); return await new Promise((ok) => small.c.toBlob((x) => ok(x ? URL.createObjectURL(x) : ""), "image/png")); }).catch(() => ""); line = job; kept.set(key, job); }
    kept.get(key).then((u) => { if (u) i.src = u; });
  });
}
const swatches = (l, on) => `<span class="tri">${[l.b, l.s, l.h].map((h) => `<i style="background:${h}"></i>`).join("")}</span>`;
function panel(t) {
  const [k, name] = partsOf(t).find(([x]) => x === fg.part) || partsOf(t)[0], s = t.parts[k] || {}, l = look(s, k, t.primer, t.varnish);
  return `<div class="sh"><h2>${name}</h2><button class="ib" data-act="fg-lock" data-v="${k}" aria-pressed="${!!s.lock}" aria-label="Keep ${name.toLowerCase()} when rolling a scheme" title="Keep this part when rolling">${icon("lock")}</button></div><div class="slots">${ROLES.map(([r, say]) => { const p = s[r] && C.paint(s[r]); return `<button data-act="fg-slot" data-k="${k}" data-r="${r}"><i class="dab d${r === "b" ? 0 : r === "s" ? 1 : 2} ${p ? "" : "guess"}" style="--c:${p ? finish(p) : l[r]}"></i><small>${say}</small><strong>${p ? esc(p.n) : r === "b" ? "Choose a paint" : s.b ? "Guessed" : "None"}</strong></button>`; }).join("")}</div><div class="btns">${s.b ? `<button class="btn sm" data-act="fg-auto" data-v="${k}">${icon("shuffle")}Find its shade and highlight</button><button class="btn sm" data-act="fg-same" data-v="${k}">${icon("copy")}Use on another part</button><button class="btn sm" data-act="fg-clear" data-v="${k}">Strip this part</button>` : `<button class="btn sm pri" data-act="fg-slot" data-k="${k}" data-r="b">${icon("plus")}Paint it</button>`}</div>`;
}
const tally = (t) => { const ps = testPaints(t).map(C.paint), no = ps.filter((p) => !St.mine(p.id).own && !p.gone); return ps.length ? `<p class="have"><span>${no.length ? `You have ${ps.length - no.length} of ${ps.length} paints` : `You have all ${ps.length} paints`}</span></p>` : ""; };
export function screen(id) {
  const t = test(id); if (!t) return head("Test model not found", { back: "#/tests" });
  if (!partsOf(t).some(([k]) => k === fg.part) || fg.id !== id) fg.part = partsOf(t)[0][0];
  const any = testPaints(t).length;
  return head("", { back: "#/tests", right: `<button class="ib" data-act="fg-undo" aria-label="Undo" ${fg.id === id && fg.undo.length ? "" : "disabled"}>${icon("undo")}</button><button class="ib" data-act="fg-share" aria-label="Share a picture">${icon("share")}</button>` })
    + `<div class="split forge"><div class="stick"><div class="fgstage" id="fgStage"><p class="loading" id="fgWait">Setting up the model…</p></div><label class="fglight">${icon("sun")}<input type="range" id="fgLight" min="-1.7" max="1.7" step="0.05" value="${fg.light}" aria-label="Move the light"></label><p class="tip fgtip">Drag to turn it. Tap a part to paint it.</p></div>
<div><div class="pills parts" role="group" aria-label="Parts">${partsOf(t).map(([k, n]) => `<button data-act="fg-part" data-v="${k}" aria-pressed="${fg.part === k}">${swatches(look(t.parts[k], k, t.primer, t.varnish))}${n}</button>`).join("")}</div><div id="fgPart" class="fgpart">${panel(t)}</div>
<section class="fgroll"><button class="btn pri" data-act="fg-roll">${icon("dice")}Roll a scheme from my paints</button><p class="lead">Parts with the lock on stay as they are.</p></section>
<section><h2 class="sh">The whole model</h2><label class="f"><span>Name</span><input class="in" id="fgName" value="${esc(t.name)}" placeholder="${FIGURES[t.fig].name}" maxlength="80"></label><div class="two"><label class="f"><span>Primer</span><select data-ch="fg-primer">${Object.entries(PRIMERS).map(([k, [n]]) => `<option value="${k}" ${t.primer === k ? "selected" : ""}>${n}</option>`).join("")}</select></label><label class="f"><span>Varnish</span><select data-ch="fg-varnish">${VARNISH.map(([k, n]) => `<option value="${k}" ${(t.varnish || "") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label></div><button class="btn" data-act="fg-rim"><i class="chip" style="background:${t.rim ? C.paint(t.rim).h : "#0E0E10"}"></i>Base rim: ${t.rim ? esc(C.paint(t.rim).n) : "black"}</button><h3>On the base</h3><div class="pills wrap" role="group" aria-label="On the base">${GROUNDS.map((g, i) => `<button data-act="fg-ground" data-v="${i}" aria-pressed="${(t.ground || 0) === i}">${g}</button>`).join("")}</div><h3>Wear and tear</h3><div class="pills wrap" role="group" aria-label="Wear and tear">${WEAR.map(([k, n]) => `<button data-act="fg-wear" data-v="${k}" aria-pressed="${!!t.wear?.[k]}">${n}</button>`).join("")}</div>${tally(t)}</section>
<section><h2 class="sh">Take it to the table</h2><div class="btns">${any ? `<button class="btn pri" data-act="fg-palette">${icon("palettes")}Make a palette from it</button><button class="btn" data-act="fg-army">${icon("army")}Use for an army</button>` : ""}<button class="btn" data-act="fg-squad">${icon("squad")}See a squad</button><button class="btn" data-act="fg-copy">${icon("copy")}Duplicate</button><button class="btn bad" data-act="fg-del">${icon("trash")}Delete</button></div></section></div></div>`;
}

// ---------- one somebody sent ----------
const sent = { code: "", got: null, bad: "" };
export async function open(code) {
  if (sent.code === code) return; Object.assign(sent, { code, got: null, bad: "" });
  try { const g = await unpackTest(code, FIGURES), brands = [...new Set([...testPaints(g.t), g.t.rim].filter(Boolean).map(C.brandOfId).filter(Boolean))]; if (brands.length) await C.loadCatalog(brands); Object.values(g.own).forEach((p) => C.guest.set(p.id, p)); if (sent.code === code) sent.got = g; } catch (e) { sent.bad = e.message; }
  if (location.hash.startsWith("#/t/")) app.render();
}
export function shared() {
  const h = head("Test model", { back: "#/tests" }), g = sent.got; if (sent.bad) return h + empty("That link didn't work", esc(sent.bad)); if (!g) return h + `<p class="loading">Opening the model…</p>`;
  const ps = testPaints(g.t).map(C.paint); picture({ ...g.t, id: "sent", updated: sent.code }, { w: 720, h: 860 }).then((u) => { const i = $("#fgSent"); if (i && u) i.src = u; });
  return head("", { back: "#/tests" }) + `<div class="split"><div class="stick"><div class="fgstage"><img id="fgSent" alt=""></div></div><div><h1>${esc(g.t.name || FIGURES[g.t.fig].name)}</h1><p class="meta">Someone painted this for you to see</p>${tally(g.t)}<div class="strip tall">${ps.slice(0, 12).map((p) => `<i style="background:${finish(p)}"></i>`).join("")}</div><p class="lead" style="margin-top:10px">${esc(ps.map((p) => p.n).join(", "))}.</p><div class="btns"><button class="btn pri" data-act="fg-keep">${icon("forge")}Keep a copy and change it</button></div></div></div>`;
}

// ---------- changes ----------
function change(f) {
  const t = test(); fg.undo.push(JSON.stringify([t.parts, t.primer, t.varnish, t.rim, t.ground, t.wear])); if (fg.undo.length > 40) fg.undo.shift();
  St.edit("tests", t.id, f);
}
const set = (k, r, id) => change((t) => { const s = { ...t.parts[k] }; if (id) s[r] = id; else delete s[r]; t.parts[k] = s; });
/** A wash or darker paint for the recesses, and a lighter one for the edges, from what you own first. */
export function partners(p, own = C.owned()) {
  const from = own.length > 5 ? own : C.all().filter(C.current), lad = C.ladder(p, from), wash = C.nearest(shade(p.h, -0.62), from.filter((q) => q.t === "wash"), { kindOf: "clear", n: 1 })[0];
  return { s: (wash && wash.d < 26 ? wash.p : lad.shadow?.p || wash?.p)?.id, h: (lad.highlight || lad.edge)?.p?.id };
}
export function roll(t, seed = Math.random()) {
  const own = C.owned(), from = own.length > 7 ? own : C.all().filter((p) => C.current(p) && ["citadel", "proacryl"].includes(p.bk)), sc = C.scheme(seed, from); if (!sc) return null;
  const get = (n) => sc.parts.find((x) => x[0] === n)?.[1], main = get("Armour"), spot = get("Cloth"), metal = get("Metal") || get("Leather"), dull = get("Leather") || main;
  const near = (h, f) => C.nearest(h, from.filter(f || (() => true)), { n: 1 })[0]?.p, skin = near(["#5D8A3A", "#C68A62", "#7C8FA6", "#8A5AA0", "#B0A48A"][Math.floor(Math.random() * 5)]), bone = near("#E2D3AE"), eye = near(["#5BE3D0", "#FFD23F", "#FF4B33", "#7CFF5A", "#66B8FF"][Math.floor(Math.random() * 5)]), mud = near("#6B5237");
  const by = [main, spot, metal, dull, skin, bone, eye], out = {};
  for (const [k] of partsOf(t)) { if (t.parts[k]?.lock) { out[k] = t.parts[k]; continue; } const p = k === "base" ? mud : by[FAVOR[k] ?? 0]; if (p) { const q = partners(p, from); out[k] = { b: p.id, ...(q.s ? { s: q.s } : {}), ...(q.h ? { h: q.h } : {}) }; } }
  return out;
}
export function toSections(t) {
  const same = new Map();
  for (const [k, n] of partsOf(t)) { const s = t.parts[k]; if (!s || !(s.b || s.s || s.h)) continue; const key = [s.b, s.s, s.h].join("|"); same.has(key) ? same.get(key).n.push(n) : same.set(key, { n: [n], s }); }
  return [...same.values()].map(({ n, s }) => ({ id: St.uid(), name: n.map((x, i) => (i ? x.toLowerCase() : x)).join(", ").slice(0, 40), steps: ROLES.filter(([r]) => s[r]).map(([r]) => { const p = C.paint(s[r]); return { id: St.uid(), p: p.id, role: r === "b" ? St.roleFor(p.t) : r === "h" ? "Highlight" : C.kind(p) === "clear" ? "Wash" : "Layer", ...(r === "s" ? { note: C.kind(p) === "clear" ? "Into the recesses" : "In the shadows and recesses" } : {}) }; }) }));
}
async function portrait(t, w = 1000, h = 1100, at = [fg.yaw, Math.max(0.05, fg.pitch)]) {
  const { c, x } = await K.sheet(w, h), g = x.createRadialGradient(w / 2, h * 0.45, 40, w / 2, h * 0.5, w * 0.7); g.addColorStop(0, K.col("panel") || "#3a4448"); g.addColorStop(1, K.col("ground")); x.fillStyle = g; x.fillRect(0, 0, w, h);
  const im = await K.image(await picture(t, { yaw: at[0], pitch: at[1], w, h })); if (im) x.drawImage(im, 0, 0, w, h);
  return { c, x };
}
export const act = {
  "fg-new": ({ v }) => { const t = St.make("tests", { fig: v, name: "", primer: "grey", varnish: "", parts: {} }, "t"); app.go(`#/test/${t.id}`); },
  "fg-part": ({ v }) => select(v),
  "fg-slot": ({ k, r }) => {
    const t = test(), s = t.parts[k] || {}, name = partsOf(t).find((x) => x[0] === k)[1], b = s.b && C.paint(s.b), first = [];
    if (r !== "b" && b) { const q = partners(b), eq = C.ladder(b, C.owned()); for (const i of [q[r], r === "h" ? eq.edge?.p.id : eq.shadow?.p.id]) if (i && !first.includes(i)) first.push(i); }
    choosePaint(`${ROLES.find((x) => x[0] === r)[1]} for ${name.toLowerCase()}`, (p) => {
      if (!p) return set(k, r, "");
      if (r !== "b" || s.s || s.h) return set(k, r, p.id);
      const q = partners(p); change((x) => { x.parts[k] = { ...x.parts[k], b: p.id, ...(q.s ? { s: q.s } : {}), ...(q.h ? { h: q.h } : {}) }; }); // a first coat brings its shade and highlight along
    }, { none: s[r] ? "Take this paint off" : "", first: first.map(C.paint), firstSay: `Goes with ${b?.n || "it"}` });
  },
  "fg-auto": ({ v }) => { const s = test().parts[v], q = partners(C.paint(s.b)); change((t) => { t.parts[v] = { ...s, s: q.s || s.s, h: q.h || s.h }; }); },
  "fg-clear": ({ v }) => change((t) => { delete t.parts[v]; }),
  "fg-lock": ({ v }) => St.edit("tests", fg.id, (t) => { const s = { ...t.parts[v] }; if (s.lock) delete s.lock; else s.lock = true; t.parts[v] = s; }),
  "fg-same": ({ v }) => openSheet(`<h2 id="sheetT">Paint these the same</h2><div class="btns">${partsOf(test()).filter(([k]) => k !== v).map(([k, n]) => `<button class="btn" data-act="fg-same-go" data-from="${v}" data-v="${k}" aria-pressed="false">${n}</button>`).join("")}</div><div class="addbar"><button class="btn pri" data-act="close-sheet">Done</button></div>`),
  "fg-same-go": ({ from, v }, e, b) => { b.setAttribute("aria-pressed", true); b.disabled = true; change((t) => { const { lock, ...s } = t.parts[from]; t.parts[v] = { ...s }; }); },
  "fg-roll": () => { const p = roll(test()); if (!p) return toast("That needs at least four acrylics or metallics."); if (!calm()) { const T = 2 * Math.PI, go = (((0.5 - fg.yaw) % T) + T) % T; spin = (go < 2 ? go + T : go) * 0.06; } change((t) => { t.parts = p; }); }, // the spin always ends facing you
  "fg-ground": ({ v }) => change((t) => { if (+v) t.ground = +v; else delete t.ground; }),
  "fg-wear": ({ v }) => change((t) => { const w = { ...t.wear }; if (w[v]) delete w[v]; else w[v] = true; t.wear = w; }),
  "fg-undo": () => { const u = fg.undo.pop(); if (!u) return; St.edit("tests", fg.id, (t) => { [t.parts, t.primer, t.varnish, t.rim, t.ground, t.wear] = JSON.parse(u).map((x) => x ?? undefined); }); },
  "fg-rim": () => choosePaint("Base rim", (p) => change((t) => { if (p) t.rim = p.id; else delete t.rim; }), { none: "Plain black" }),
  "fg-palette": async () => {
    const t = test(), p = St.newPalette({ name: t.name || `${FIGURES[t.fig].name} scheme`, status: "planned", sections: toSections(t) });
    try { p.photos = [await St.addBlob(await K.png((await portrait(t, 1000, 1100, [0.5, 0.08])).c))]; St.save(true); } catch (e) { console.warn(e); }
    app.go(`#/palette/${p.id}`); toast("Palette made from this model");
  },
  "fg-army": () => { const names = [...new Set([...St.models().map((m) => m.army.trim()), ...St.listOf("armies").map((a) => a.name)].filter(Boolean))].sort(); openSheet(`<h2 id="sheetT">Use for which army?</h2>${names.length ? `<div class="btns">${names.map((n) => `<button class="btn" data-act="fg-army-go" data-v="${esc(n)}">${esc(n)}</button>`).join("")}</div>` : `<p class="lead">Armies come from your models. Add a model, give it an army, and it shows up here.</p><div class="btns"><a class="btn pri" href="#/new-model">Add a model</a></div>`}`); },
  "fg-army-go": async ({ v }) => { closeSheet(); const A = await import("./armies.js"), a = A.ensure(v); St.edit("armies", a.id, (x) => { x.test = fg.id; }, true); app.go(`#/army/${encodeURIComponent(v)}`); toast(`${v} wears this scheme now`); },
  "fg-squad": () => { const t = test(), ys = [0.5, 0.15, 0.85, 0.3, 0.7]; openSheet(`<h2 id="sheetT">${esc(t.name || FIGURES[t.fig].name)}, a squad of them</h2><div class="squad">${ys.map((y, i) => `<img class="fgp s${i}" data-fg="${t.id}" data-yaw="${y}" alt="">`).join("")}</div><p class="lead">Step back from the screen. If they still read as one unit, the scheme works.</p>`); fill($("#sheet")); },
  "fg-copy": () => { const { id, created, updated, ...x } = structuredClone(test()), t = St.make("tests", { ...x, name: `${x.name || FIGURES[x.fig].name} copy` }, "t"); app.go(`#/test/${t.id}`); toast("This is a copy. The first one is safe."); },
  "fg-del": () => { const t = test(); app.undoable("Test model deleted", () => { delete St.S().tests[t.id]; St.save(true); }); app.go("#/tests"); },
  "fg-share": () => { const any = testPaints(test()).length; openSheet(`<h2 id="sheetT">Share this model</h2><ul class="rows opts"><li class="row"><button class="rmain" data-act="fg-pic">${icon("camera")}<span class="rt"><strong>Save a picture</strong><small>From the side you're looking at, with its paints listed.</small></span></button></li>${"MediaRecorder" in window ? `<li class="row"><button class="rmain" data-act="fm-turn">${icon("film")}<span class="rt"><strong>Make a video</strong><small>Turning all the way round, about six seconds.</small></span></button></li>` : ""}<li class="row"><button class="rmain" data-act="fg-link" ${any ? "" : "disabled"}>${icon("share")}<span class="rt"><strong>Send a link</strong><small>${any ? "Opens the painted model in this app, where they can turn it and keep a copy." : "Paint something on it first."}</small></span></button></li></ul>`); },
  "fg-link": async () => { const t = test(), url = testLink(await packTest(t, C.paint)); closeSheet(); try { if (navigator.share && matchMedia("(pointer:coarse)").matches) await navigator.share({ title: t.name || "Test model", url }); else { await navigator.clipboard.writeText(url); toast("Link copied"); } } catch (e) { if (e.name !== "AbortError") toast("The link couldn't be shared from this browser."); } },
  "fg-keep": () => { if (!sent.got) return; const { t, own } = sent.got; for (const p of Object.values(own)) if (!St.S().custom[p.id]) St.S().custom[p.id] = { ...p }; const x = St.make("tests", structuredClone(t), "t"); app.go(`#/test/${x.id}`); toast("It's yours now"); },
  "fg-pic": async () => {
    closeSheet();
    const t = test(), ps = testPaints(t).map(C.paint); toast("Making the picture…");
    const rowsN = Math.ceil(Math.min(ps.length, 12) / 2), { c, x } = await K.sheet(1080, 1250 + rowsN * 66 + 90), a = await portrait(t, 1080, 1090); x.drawImage(a.c, 0, 0);
    if (ps.length) K.strip(x, ps.slice(0, 10).map((p) => p.h), 50, 1040, 980, 84); x.fillStyle = K.col("ink"); x.font = K.big(78); x.fillText(K.fit(x, t.name || FIGURES[t.fig].name, 970), 56, 1208);
    ps.slice(0, 12).forEach((p, i) => { const X = 56 + (i % 2) * 490, Y = 1270 + Math.floor(i / 2) * 66; K.dab(x, p.h, X, Y - 30, 70, 42, i); x.fillStyle = K.col("ink"); x.font = K.txt(32, 650); x.fillText(K.fit(x, p.n, 380), X + 86, Y); });
    x.fillStyle = K.col("dim"); x.font = K.big(30); x.fillText("Painting Plastic", 56, c.height - 34); await app.hand(await K.png(c), K.file(t.name || "test-model"), t.name);
  },
};
export const input = { fgLight: (t) => { fg.light = +t.value; ask(); }, fgName: (t) => St.edit("tests", fg.id, (x) => { x.name = t.value; }, true) };
export const changed = { "fg-primer": (t) => change((x) => { x.primer = t.value; }), "fg-varnish": (t) => change((x) => { x.varnish = t.value; }) };
export { ink, dab, empty };
