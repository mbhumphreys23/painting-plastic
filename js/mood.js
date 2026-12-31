// Palette from a picture: a film still, a sunset, box art. Its main colors, each matched to a paint you own.
import * as St from "./store.js";
import * as C from "./catalog.js";
import { mainColors, lab, deltaE, ink } from "./color.js";
import { openPhoto } from "./photo.js";
import { FIGURES } from "./forge-gl.js";
import { partners } from "./forge.js";
import { choosePaint } from "./pickpaint.js";
import { $, app, esc, icon, head, empty, finish, rows, toast } from "./ui.js";

export const mo = { url: "", blob: null, cs: [], own: true, n: 6, name: "", data: null };
const from = () => (mo.own && C.owned().length > 5 ? C.owned() : C.all().filter(C.current));
/** The closest acrylic or metallic to each color, never the same paint twice if there's another nearly as good. */
export function matchAll(cs, paints) {
  const used = new Set();
  return cs.map((c) => { const l = [...C.nearest(c, paints, { n: 5 }), ...C.nearest(c, paints, { n: 2, kindOf: "metal" }).map((x) => ({ ...x, d: x.d + 6 }))].sort((a, b) => a.d - b.d); const m = l.find((x) => !used.has(x.p.id) && x.d < l[0].d + 8) || l[0]; if (m) used.add(m.p.id); return { c, p: m?.p, d: m ? deltaE(c, m.p.h) : 99 }; });
}
const redo = () => { mo.cs = matchAll(mainColors(mo.data, mo.n), from()); };
export function screen() {
  const h = head("Palette from a picture", { back: "#/tools", right: mo.url ? `<button class="btn" data-act="mo-pick">${icon("camera")}Another</button>` : "" });
  if (!mo.url) return h + empty("Steal some colors", "A film still, box art, a sunset, a beetle. The app finds its main colors and the paints you own that match. The picture stays on this device.", `<button class="btn pri" data-act="mo-pick">${icon("camera")}Choose a picture</button>`);
  return h + `<div class="split"><div class="stick"><img class="mood" src="${mo.url}" alt="The picture you chose"><div class="moodb" aria-hidden="true">${mo.cs.map((x) => `<i style="background:${x.c}"></i>`).join("")}</div><div class="moodb two" aria-hidden="true">${mo.cs.map((x) => `<i style="background:${x.p ? finish(x.p) : "none"}"></i>`).join("")}</div><p class="tip">The picture's colors on top, your paints below.</p></div><div><div class="seg" role="group" aria-label="Which paints"><button data-act="mo-own" data-v="1" aria-pressed="${mo.own}">My paints</button><button data-act="mo-own" data-v="" aria-pressed="${!mo.own}">Every brand</button></div>
<ul class="rows">${mo.cs.map((x, i) => (x.p ? `<li class="row"><button class="rmain" data-act="mo-swap" data-v="${i}" aria-label="Swap ${esc(x.p.n)}"><span class="mduo"><i style="background:${x.c}"></i><i style="background:${finish(x.p)}"></i></span><span class="rt"><strong>${esc(x.p.n)}</strong><small>${esc(x.p.b)}. ${C.closeness(x.d)}</small></span>${icon("shuffle")}</button></li>` : "")).join("")}</ul>
<div class="btns"><button class="btn sm" data-act="mo-n" data-v="-1" ${mo.n > 3 ? "" : "disabled"}>Fewer colors</button><button class="btn sm" data-act="mo-n" data-v="1" ${mo.n < 10 ? "" : "disabled"}>More colors</button></div><label class="f" style="margin-top:18px"><span>Name</span><input class="in" id="moName" maxlength="80" value="${esc(mo.name)}" placeholder="Desert sunset"></label><div class="btns"><button class="btn pri" data-act="mo-save">${icon("palettes")}Make a palette</button><button class="btn" data-act="mo-test">${icon("forge")}Put it on a test model</button></div></div></div>`;
}
async function take(f) {
  let c; try { c = await openPhoto(f, 1200); } catch (e) { return toast(e.message || "That picture couldn't be opened."); }
  const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.86)), k = 140 / Math.max(c.width, c.height), s = document.createElement("canvas"); s.width = Math.max(8, Math.round(c.width * k)); s.height = Math.max(8, Math.round(c.height * k));
  const x = s.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0, s.width, s.height); if (mo.url) URL.revokeObjectURL(mo.url);
  Object.assign(mo, { url: URL.createObjectURL(blob), blob, data: x.getImageData(0, 0, s.width, s.height), name: "", n: 6 }); redo();
  if (!mo.cs.length) { mo.data = null; mo.url = ""; toast("That picture is all one color. Try another."); } app.render();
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
  "mo-own": ({ v }) => { mo.own = !!v; redo(); app.render(); }, "mo-n": ({ v }) => { mo.n = Math.min(10, Math.max(3, mo.n + +v)); redo(); app.render(); },
  "mo-swap": ({ v }) => { const x = mo.cs[v], near = [...C.nearest(x.c, from(), { n: 10 }), ...C.nearest(x.c, from(), { n: 3, kindOf: "metal" })].map((y) => y.p); choosePaint("Swap this paint", (p) => { if (p) { x.p = p; x.d = deltaE(x.c, p.h); app.render(); } }, { first: near, firstSay: "Closest to the picture" }); },
  "mo-save": async () => {
    const p = St.newPalette({ name: mo.name || "From a picture", status: "planned", sections: mo.cs.filter((x) => x.p).map((x, i) => ({ id: St.uid(), name: ROLE[i] || `Color ${i + 1}`, steps: [{ id: St.uid(), p: x.p.id, role: St.roleFor(x.p.t) }] })) });
    try { p.photos = [await St.addBlob(mo.blob)]; } catch (e) { console.warn(e); } St.save(true); app.go(`#/palette/${p.id}`); toast("Palette made. Rename the parts to suit your model.");
  },
  "mo-test": () => { const ps = [...new Set(mo.cs.map((x) => x.p).filter(Boolean))]; if (ps.length < 3) return toast("It needs at least three different paints."); const t = St.make("tests", { fig: "trooper", name: mo.name, primer: "grey", varnish: "", parts: dress("trooper", ps) }, "t"); app.go(`#/test/${t.id}`); },
};
export const input = { moName: (t) => { mo.name = t.value; } };
export { $, ink, rows };
