// Palette from a picture: a painted model, a film still, box art. Tap the colors you want, each matched to a paint you own.
import * as St from "./store.js";
import * as C from "./catalog.js";
import { mainColors, lab, deltaE, ink, hex, rgb } from "./color.js";
import { openPhoto } from "./photo.js";
import { FIGURES } from "./forge-gl.js";
import { partners } from "./forge.js";
import { choosePaint } from "./pickpaint.js";
import { $, app, esc, icon, head, empty, finish, rows, toast } from "./ui.js";

// cs: the colors picked, in order. c color, x and y where on the picture (0 to 1), p paint, d how far off, auto found by the app, set a paint chosen by hand
export const mo = { url: "", blob: null, pic: null, cs: [], own: true, n: 6, name: "", data: null, at: -1 };
const MOST = 20;
const from = () => (mo.own && C.owned().length > 5 ? C.owned() : C.all().filter(C.current));
/** The closest acrylic or metallic to each color, never the same paint twice if there's another nearly as good. `used` are paints already taken. */
export function matchAll(cs, paints, used = new Set()) {
  return cs.map((c) => { const l = [...C.nearest(c, paints, { n: 5 }), ...C.nearest(c, paints, { n: 2, kindOf: "metal" }).map((x) => ({ ...x, d: x.d + 6 }))].sort((a, b) => a.d - b.d); const m = l.find((x) => !used.has(x.p.id) && x.d < l[0].d + 8) || l[0]; if (m) used.add(m.p.id); return { c, p: m?.p, d: m ? deltaE(c, m.p.h) : 99 }; });
}
/** Finds paints for these entries, leaving alone any whose paint was chosen by hand. */
function fit(list) { const todo = list.filter((x) => !x.set), used = new Set(mo.cs.filter((x) => x.p && !todo.includes(x)).map((x) => x.p.id)); matchAll(todo.map((x) => x.c), from(), used).forEach((m, i) => Object.assign(todo[i], m)); }
/** The color at a spot (0 to 1 each way): the middle value of a 5 by 5 patch, so a speck of noise doesn't count. */
export function colorAt({ data, width: w, height: h }, x, y) {
  const cx = Math.min(w - 1, Math.floor(x * w)), cy = Math.min(h - 1, Math.floor(y * h)), v = [[], [], []];
  for (let j = Math.max(0, cy - 2); j <= Math.min(h - 1, cy + 2); j++) for (let i = Math.max(0, cx - 2); i <= Math.min(w - 1, cx + 2); i++) for (let k = 0; k < 3; k++) v[k].push(data[(j * w + i) * 4 + k]);
  return hex(...v.map((l) => l.sort((a, b) => a - b)[l.length >> 1]));
}
/** Where a color sits in the picture: the spot nearest the middle that has exactly it. */
export function spotOf({ data, width: w, height: h }, c) {
  const [r, g, b] = rgb(c); let best = [0.5, 0.5], bd = 9;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (data[i] !== r || data[i + 1] !== g || data[i + 2] !== b) continue; const px = (x + 0.5) / w, py = (y + 0.5) / h, d = Math.hypot(px - 0.5, py - 0.5); if (d < bd) { bd = d; best = [px, py]; } }
  return best;
}
/** The app's own pick of main colors. Colors picked by hand stay, and aren't found a second time. */
function findMains() {
  const mine = mo.cs.filter((x) => !x.auto), add = mainColors(mo.data, mo.n).filter((c) => mine.every((x) => deltaE(x.c, c) > 7)).slice(0, MOST - mine.length).map((c) => { const [x, y] = spotOf(mo.data, c); return { c, x, y, auto: true }; });
  mo.cs = [...mine, ...add]; mo.at = -1; fit(add); return add.length;
}
export function screen() {
  const h = head("Palette from a picture", { back: "#/tools", right: mo.url ? `<button class="btn" data-act="mo-pick">${icon("camera")}Another</button>` : "" });
  if (!mo.url) return h + empty("Steal some colors", "A painted model you like, box art, a film still, a sunset. Tap the colors you want and the app finds the paints that match. The picture stays on this device.", `<button class="btn pri" data-act="mo-pick">${icon("camera")}Choose a picture</button>`);
  const n = mo.cs.length, auto = mo.cs.some((x) => x.auto), pic = mo.pic;
  const left = `<div class="moodp" id="moP" style="width:min(100%,calc(56vh*${(pic.width / pic.height).toFixed(4)}))">${mo.cs.map((x, i) => `<button class="mpin" data-pin="${i}" aria-pressed="${mo.at === i}" style="left:${x.x * 100}%;top:${x.y * 100}%;background:${x.c};color:${ink(x.c)}" aria-label="Color ${i + 1}, ${x.c}. Arrow keys move it, Delete removes it.">${i + 1}</button>`).join("")}<canvas class="loupe" id="moL" width="132" height="132" hidden></canvas></div>${n ? `<div class="moodb" aria-hidden="true">${mo.cs.map((x) => `<i style="background:${x.c}"></i>`).join("")}</div><div class="moodb two" aria-hidden="true">${mo.cs.map((x) => `<i style="background:${x.p ? finish(x.p) : "none"}"></i>`).join("")}</div>` : ""}<p class="tip">${n ? "Tap to add a color, or drag a number to move it. Below the picture: its colors on top, your paints under them." : "Tap a color, or press and slide to aim with the magnifier."}</p>`;
  const list = n ? `<ul class="rows">${mo.cs.map((x, i) => `<li class="row ${mo.at === i ? "mon" : ""}"><button class="rmain" data-act="mo-swap" data-v="${i}" aria-label="Color ${i + 1}: ${x.p ? `swap ${esc(x.p.n)}` : "choose a paint"}"><b class="mno">${i + 1}</b><span class="mduo"><i style="background:${x.c}"></i><i style="background:${x.p ? finish(x.p) : "none"}"></i></span><span class="rt"><strong>${esc(x.p?.n || "No match")}</strong><small>${x.p ? `${esc(x.p.b)}. ${C.closeness(x.d)}` : "Choose a paint"}</small></span>${icon("shuffle")}</button><button class="ib" data-act="mo-x" data-v="${i}" aria-label="Remove color ${i + 1}">${icon("x")}</button></li>`).join("")}</ul>` : `<h2 class="sh">Pick your colors</h2><p class="lead">Tap the picture anywhere you see a color you want. Each one is numbered and matched to a paint.</p>`;
  return h + `<div class="split"><div class="stick">${left}</div><div><div class="seg" role="group" aria-label="Which paints"><button data-act="mo-own" data-v="1" aria-pressed="${mo.own}">My paints</button><button data-act="mo-own" data-v="" aria-pressed="${!mo.own}">Every brand</button></div>
${list}<div class="btns">${auto ? `<button class="btn sm" data-act="mo-n" data-v="-1" ${mo.n > 3 ? "" : "disabled"}>Fewer colors</button><button class="btn sm" data-act="mo-n" data-v="1" ${mo.n < 10 ? "" : "disabled"}>More colors</button>` : `<button class="btn sm" data-act="mo-auto">Find the main colors for me</button>`}${n > 1 ? `<button class="btn sm" data-act="mo-clear">Clear all</button>` : ""}</div>${n ? `<label class="f" style="margin-top:18px"><span>Name</span><input class="in" id="moName" maxlength="80" value="${esc(mo.name)}" placeholder="Desert sunset"></label><div class="btns"><button class="btn pri" data-act="mo-save">${icon("palettes")}Make a palette</button><button class="btn" data-act="mo-test">${icon("forge")}Put it on a test model</button></div>` : ""}</div></div>`;
}
/** Runs after each draw: puts the picture in place and listens for taps, drags and keys on it. */
export function mount() {
  const box = $("#moP"); if (!box) return; box.prepend(mo.pic);
  const full = mo.pic.getContext("2d", { willReadFrequently: true }), loupe = $("#moL"), lx = loupe.getContext("2d"); lx.imageSmoothingEnabled = false;
  const clamp = (v) => Math.min(0.9999, Math.max(0, v)), where = (e) => { const b = box.getBoundingClientRect(); return [clamp((e.clientX - b.left) / b.width), clamp((e.clientY - b.top) / b.height)]; };
  const read = (x, y) => { const X = Math.max(0, Math.floor(x * mo.pic.width) - 2), Y = Math.max(0, Math.floor(y * mo.pic.height) - 2), w = Math.min(5, mo.pic.width - X), h = Math.min(5, mo.pic.height - Y); return colorAt(full.getImageData(X, Y, w, h), 0.5, 0.5); };
  let hold = null; // what the finger is doing: { id, i: the pin being moved or -1, x, y, moved, sx, sy }
  const look = () => {
    const { x, y } = hold, b = box.getBoundingClientRect(), c = read(x, y), S = 132, n = 22, px = x * b.width, py = y * b.height;
    lx.fillStyle = "#000"; lx.fillRect(0, 0, S, S); lx.drawImage(mo.pic, Math.floor(x * mo.pic.width) - n / 2, Math.floor(y * mo.pic.height) - n / 2, n, n, 0, 0, S, S);
    lx.strokeStyle = "#000"; lx.lineWidth = 4; lx.strokeRect(S / 2 - 15, S / 2 - 15, 30, 30); lx.strokeStyle = "#fff"; lx.lineWidth = 2; lx.strokeRect(S / 2 - 15, S / 2 - 15, 30, 30);
    const over = b.top + py > 190, side = px > b.width / 2 ? -1 : 1; // above the finger, or beside it near the top of the screen
    loupe.hidden = false; loupe.style.borderColor = c; loupe.style.left = (over ? Math.min(b.width - 62, Math.max(62, px)) : px + side * 108) + "px"; loupe.style.top = (over ? py - 104 : py) + "px";
    const pin = hold.i >= 0 && box.querySelector(`[data-pin="${hold.i}"]`); if (pin) { pin.style.left = x * 100 + "%"; pin.style.top = y * 100 + "%"; pin.style.background = c; }
  };
  const move = (i, x, y) => { const e = mo.cs[i]; Object.assign(e, { x, y, c: read(x, y), auto: false, set: false }); mo.at = i; fit([e]); };
  const add = (x, y) => { if (mo.cs.length >= MOST) return toast(`That's ${MOST} colors, the most a palette from a picture can hold.`); const e = { x, y, c: read(x, y) }; mo.cs.push(e); mo.at = mo.cs.length - 1; fit([e]); app.render(); };
  box.onpointerdown = (e) => {
    if (hold || e.button) return; e.preventDefault(); const pin = e.target.closest("[data-pin]"), [x, y] = where(e);
    hold = { id: e.pointerId, i: pin ? +pin.dataset.pin : -1, x, y, sx: e.clientX, sy: e.clientY, moved: false }; box.setPointerCapture(e.pointerId); if (!pin) look();
  };
  box.onpointermove = (e) => { if (e.pointerId !== hold?.id) return; if (!hold.moved && Math.hypot(e.clientX - hold.sx, e.clientY - hold.sy) < 5) return; hold.moved = true; [hold.x, hold.y] = where(e); look(); };
  box.onpointerup = (e) => { if (e.pointerId !== hold?.id) return; const { i, x, y, moved } = hold; hold = null; loupe.hidden = true; if (i < 0) return add(x, y); if (moved) move(i, x, y); else mo.at = i; app.render(); };
  box.onpointercancel = (e) => { if (e.pointerId !== hold?.id) return; hold = null; app.render(); };
  box.onkeydown = (e) => {
    const i = +(e.target.dataset.pin ?? -1), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], k = e.shiftKey ? 0.05 : 0.01;
    if (i < 0) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); add(0.5, 0.5); $(`[data-pin="${mo.at}"]`)?.focus(); } return; }
    if (d) { e.preventDefault(); e.stopPropagation(); move(i, clamp(mo.cs[i].x + d[0] * k), clamp(mo.cs[i].y + d[1] * k)); app.render(); $(`[data-pin="${i}"]`)?.focus(); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); act["mo-x"]({ v: i }); ($("[data-pin]") || $("#moP canvas")).focus(); }
  };
}
async function take(f) {
  let c; try { c = await openPhoto(f, 1600); } catch (e) { return toast(e.message || "That picture couldn't be opened."); }
  const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.86)), k = 140 / Math.max(c.width, c.height), s = document.createElement("canvas"); s.width = Math.max(8, Math.round(c.width * k)); s.height = Math.max(8, Math.round(c.height * k));
  const x = s.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0, s.width, s.height); if (mo.url) URL.revokeObjectURL(mo.url);
  c.tabIndex = 0; c.setAttribute("role", "button"); c.setAttribute("aria-label", "The picture you chose. Press Enter to add a color from the middle, then move it with the arrow keys.");
  Object.assign(mo, { url: URL.createObjectURL(blob), blob, pic: c, cs: [], at: -1, data: x.getImageData(0, 0, s.width, s.height), name: "", n: 6 }); app.render();
}
const ROLE = ["Main color", "Second color", "Third color", "Accent", "Detail", "Detail"];
/** Which color goes where on a figure: the most common on the biggest parts, the strongest one on the smallest. */
export function dress(fig, ps) {
  const strong = [...ps].sort((a, b) => { const [, x, y] = lab(a.h), [, u, v] = lab(b.h); return Math.hypot(u, v) - Math.hypot(x, y); })[0], pale = [...ps].sort((a, b) => lab(b.h)[0] - lab(a.h)[0])[0], dark = [...ps].sort((a, b) => lab(a.h)[0] - lab(b.h)[0])[0];
  const put = { armour: ps[0], helmet: ps[0], turret: ps[0], skin: ps[0], cloth: ps[1], shoulder: ps[1], shield: ps[1], cloak: ps[1], wings: ps[1], skirt: ps[1], trim: ps[2], arms: ps[2], pipes: ps[2], leather: ps[3], fist: ps[2], suit: dark, weapon: dark, tracks: dark, claws: dark, spines: dark, wheels: dark, crest: pale, teeth: pale, belly: pale, horns: pale, visor: strong };
  const out = {}; for (const [k] of FIGURES[fig].parts) { const p = put[k] || (k === "base" ? null : ps[0]); if (p) out[k] = { b: p.id, ...Object.fromEntries(Object.entries(partners(p)).filter(([, v]) => v)) }; } return out;
}
export const act = {
  "mo-pick": async () => { const [f] = await app.pick("#file"); if (f) await take(f); },
  "mo-own": ({ v }) => { mo.own = !!v; fit(mo.cs); app.render(); }, "mo-n": ({ v }) => { mo.n = Math.min(10, Math.max(3, mo.n + +v)); findMains(); app.render(); },
  "mo-auto": () => { if (!findMains()) toast(mo.cs.length ? "You already have its main colors." : "That picture is all one color. Tap it to pick that one."); app.render(); },
  "mo-x": ({ v }) => { mo.cs.splice(v, 1); mo.at = -1; app.render(); }, "mo-clear": () => { mo.cs = []; mo.at = -1; mo.n = 6; app.render(); },
  "mo-swap": ({ v }) => { const x = mo.cs[v], near = [...C.nearest(x.c, from(), { n: 10 }), ...C.nearest(x.c, from(), { n: 3, kindOf: "metal" })].map((y) => y.p); choosePaint("Swap this paint", (p) => { if (p) { x.p = p; x.d = deltaE(x.c, p.h); x.set = true; app.render(); } }, { first: near, firstSay: "Closest to the picture" }); },
  "mo-save": async () => {
    const p = St.newPalette({ name: mo.name || "From a picture", status: "planned", sections: mo.cs.filter((x) => x.p).map((x, i) => ({ id: St.uid(), name: (x.auto && ROLE[i]) || `Color ${i + 1}`, steps: [{ id: St.uid(), p: x.p.id, role: St.roleFor(x.p.t) }] })) });
    try { p.photos = [await St.addBlob(mo.blob)]; } catch (e) { console.warn(e); } St.save(true); app.go(`#/palette/${p.id}`); toast("Palette made. Rename the parts to suit your model.");
  },
  "mo-test": () => { const ps = [...new Set(mo.cs.map((x) => x.p).filter(Boolean))]; if (ps.length < 3) return toast("It needs at least three different paints."); const t = St.make("tests", { fig: "trooper", name: mo.name, primer: "grey", varnish: "", parts: dress("trooper", ps) }, "t"); app.go(`#/test/${t.id}`); },
};
export const input = { moName: (t) => { mo.name = t.value; } };
export { $, ink, rows };
