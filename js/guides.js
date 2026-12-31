// Guides: tutorials you found elsewhere, the paints they call for, and what you'd use for each from your own inventory.
import { S, mine, guides, palettePaints, paletteSteps, modelsWith, roleFor } from "./store.js";
import * as C from "./catalog.js";
import { cleanLink, findPaints, siteOf } from "./guidetext.js";
import { esc, icon, pot, finish, head, searchBox, empty, plural, openSheet } from "./ui.js";
import { apart as deltaE } from "./color.js";
import { recipeParts, pv } from "./palettes.js";
import { shot } from "./paints.js";

export const gv = { q: "", only: "" };
const close = (d) => C.closeness(d).toLowerCase();

// Every different paint in a recipe with what you'd use for it.
export function plan(g, own = C.owned()) {
  const steps = paletteSteps(g), all = [...C.matchSteps(steps, own).values()].map((r) => ({ ...r, st: steps.find((s) => s.p === r.p.id) }));
  return { all, have: all.filter((r) => r.state === "own"), subs: all.filter((r) => r.state === "sub"), none: all.filter((r) => r.state === "none") };
}
// The guide's colors above, yours below. Where you own the paint there is no seam; a stand-in shows its difference; a gap is a gap.
export function seamBand(pl, live, id) {
  if (!pl.all.length) return "";
  return `<div class="band ${live ? "live" : ""}">${pl.all.map((r) => {
    const top = `<i style="background:${finish(r.p)}"></i>`, low = r.use ? `<i style="background:${finish(r.use)}"></i>` : `<i class="gap"></i>`;
    if (!live) return `<span class="bc ${r.state}">${top}${low}</span>`;
    const say = r.state === "own" ? `${r.p.n}: you have it` : r.use ? `${r.p.n}: use ${r.use.n}, ${close(r.d)}` : `${r.p.n}: no good match in your inventory`;
    return `<button class="bc ${r.state}" data-act="swap" data-rec="${id}" data-id="${r.st.id}" aria-label="${esc(say)}">${top}${low}</button>`;
  }).join("")}</div>`;
}
export function verdict(pl) {
  const n = pl.all.length;
  if (!n) return "No paints listed yet";
  if (pl.have.length === n) return n === 1 ? "You have the paint" : `You have all ${n} paints`;
  if (!pl.none.length) return "You can paint this now";
  return `${plural(pl.none.length, "paint")} short`;
}
const detail = (pl) => [pl.have.length && `${pl.have.length} in your inventory`, pl.subs.length && `${pl.subs.length} with a stand-in`, pl.none.length && `${pl.none.length} missing`].filter(Boolean).join(", ");

export function guideCard(g) {
  const pl = plan(g);
  return `<a class="gcard" href="#/guide/${g.id}">${seamBand(pl)}<span class="gtext"><strong>${esc(g.name || "Untitled guide")}</strong><small>${esc(siteOf(g.url) || g.kit || "My notes")}</small><span class="verdict ${pl.all.length && !pl.none.length ? "ok" : ""}">${pl.all.length && !pl.none.length ? icon("check") : ""}${verdict(pl)}</span></span></a>`;
}
export function gallery() {
  const all = guides();
  const h = head("Paint guides", { back: "#/tools", right: all.length ? `<a class="btn pri" href="#/new-guide">${icon("plus")}Add a guide</a>` : "" });
  if (!all.length) return h + `<div class="intro">${demoBand()}<h2>Paint any guide with the paints you have</h2><p>Save a guide you found online and list its paints. You'll see which ones you own, and the closest match from your inventory for each one you don't.</p><div class="btns"><a class="btn pri" href="#/new-guide">Add a guide</a></div></div>`;
  const ready = all.filter((g) => { const p = plan(g); return p.all.length && !p.none.length; }).length;
  return h + (all.length > 5 ? searchBox("Search guides and the paints in them", gv.q) : "") + `<div class="pills">${[["", "All", all.length], ["ready", "Ready to paint", ready], ["short", "Missing paints", all.length - ready]].map(([k, l, n]) => `<button data-act="g-only" data-v="${k}" aria-pressed="${gv.only === k}">${l} <small>${n}</small></button>`).join("")}</div><div id="list">${galleryList()}</div>`;
}
export function galleryList() {
  const q = gv.q.trim().toLowerCase();
  const gs = guides().filter((g) => { if (q && !`${g.name} ${g.kit} ${g.notes} ${siteOf(g.url)} ${palettePaints(g).map((i) => C.paint(i).n).join(" ")}`.toLowerCase().includes(q)) return false; if (!gv.only) return true; const p = plan(g), r = p.all.length && !p.none.length; return gv.only === "ready" ? r : !r; });
  return gs.length ? `<div class="gcards">${gs.map(guideCard).join("")}</div>` : `<p class="lead">No guides here.</p>`;
}
const demoBand = () => { const d = [["#960C09", "#960C09"], ["#C01411", "#B3261C"], ["#F4874E", "#EE7F45"], ["#B8860B", "#B8860B"], ["#2B4C8C", "#34558F"], ["#E2D3AE", "#E2D3AE"], ["#3F6B3B", ""]]; return `<div class="band tallband" aria-hidden="true">${d.map(([a, b]) => `<span class="bc"><i style="background:${a}"></i><i ${b ? `style="background:${b}"` : `class="gap"`}></i></span>`).join("")}</div>`; };

export function guide(id) {
  const g = S().guides[id]; if (!g) return head("Guide not found", { back: "#/guides" });
  const pl = plan(g), buy = pl.all.filter((r) => r.state !== "own" && !mine(r.p.id).wish), ms = modelsWith(id), low = pl.have.filter((r) => mine(r.p.id).low);
  let h = head("", { back: "#/guides", right: pv.edit ? `<button class="btn pri" data-act="p-edit">Done</button>` : `<button class="btn" data-act="p-edit">${icon("edit")}Edit</button>` });
  const photos = g.photos.length ? `<div class="big small">${g.photos.map((ph, i) => `<button data-act="zoom" data-ph="${esc(ph)}" aria-label="Photo ${i + 1} of ${g.photos.length}, open larger">${shot(ph)}</button>`).join("")}</div>` : "";
  let left = photos;
  if (pv.edit) left += `<div class="under"><label class="f"><span>Title</span><input class="in" data-in="p-name" value="${esc(g.name)}" maxlength="120"></label><label class="f"><span>Link</span><input class="in" type="url" inputmode="url" data-in="g-url" value="${esc(g.url)}" placeholder="https://"></label><label class="f"><span>Army, game or kit</span><input class="in" data-in="p-kit" value="${esc(g.kit)}" maxlength="80"></label><label class="f"><span>Notes</span><textarea class="in" data-in="p-notes" placeholder="Tips worth remembering from the guide">${esc(g.notes)}</textarea></label><div class="btns"><button class="btn" data-act="p-photo" data-id="${id}">${icon("camera")}Add photos</button>${g.photos.length ? `<button class="btn" data-act="p-photo-x" data-id="${id}">Remove this photo</button>` : ""}<button class="btn bad" data-act="g-del" data-id="${id}">${icon("trash")}Delete guide</button></div></div>`;
  else {
    left += `<div class="under"><h1>${esc(g.name || "Untitled guide")}</h1>${g.kit ? `<p class="meta">${esc(g.kit)}</p>` : ""}${g.url ? `<a class="site" href="${esc(cleanLink(g.url))}" target="_blank" rel="noopener noreferrer">${icon("out")}Read it on ${esc(siteOf(g.url))}</a>` : ""}`;
    if (pl.all.length) left += `<div class="result"><h2>${verdict(pl)}</h2><p>${detail(pl)}.${low.length ? ` Running low on ${esc(low.map((r) => r.p.n).join(", "))}.` : ""}</p></div>`;
    left += `<div class="btns">${pl.all.length ? `<button class="btn pri" data-act="g-palette" data-id="${id}">Make a palette from this</button>` : ""}${pl.all.length ? `<a class="btn" href="#/bench/${id}">${icon("steps")}Paint it step by step</a>` : ""}${buy.length ? `<button class="btn" data-act="p-wish" data-id="${id}">${icon("heart")}Add ${buy.length === 1 ? "the one" : `the ${buy.length}`} I don't have to my wishlist</button>` : ""}</div>${g.notes ? `<p class="notes">${esc(g.notes)}</p>` : ""}${ms.length ? `<p class="meta">Used for ${ms.map((m) => `<a class="link" href="#/model/${m.id}">${esc(m.name)}</a>`).join(", ")}</p>` : ""}</div>`;
  }
  const band = pl.all.length && !pv.edit ? `<div class="bandwrap"><div class="bandkey" aria-hidden="true"><span>Guide</span><span>Yours</span></div>${seamBand(pl, true, id)}</div>` : "";
  const parts = g.sections.length ? recipeParts(g) : empty("Which paints does it use?", "Paste the guide's text and the app picks the paints out, or choose them yourself.", `<div class="btns"><button class="btn pri" data-act="g-paste" data-id="${id}">Paste the text</button><button class="btn" data-act="g-first" data-id="${id}">Choose paints</button></div>`);
  return h + band + `<div class="split"><div class="stick">${left}</div><div>${parts}${g.sections.length ? `<div class="btns"><button class="btn" data-act="sec-add" data-id="${id}">${icon("plus")}Add another part</button><button class="btn" data-act="g-paste" data-id="${id}">Paste more text</button></div>` : ""}</div></div>`;
}

// ---------- adding one ----------
export const gn = { url: "", name: "", kit: "", text: "", found: [], off: new Set(), touched: false };
export const resetNew = (o = {}) => Object.assign(gn, { url: "", name: "", kit: "", text: "", found: [], off: new Set(), touched: false }, o);
export function read(text) { gn.text = text; gn.off = new Set(); gn.found = text.trim() ? findPaints(text, C.all(), { owns: (p) => !!mine(p.id).own, roleFor }) : []; }
export const picked = () => gn.found.filter((_, i) => !gn.off.has(i));
export function form() {
  return head("Add a guide", { back: "#/guides" }) + `<form id="guideForm" class="split"><div class="sheetish"><label class="f"><span>Link</span><input class="in" id="gUrl" inputmode="url" autocapitalize="off" autocomplete="off" value="${esc(gn.url)}" placeholder="Paste the web address"></label><label class="f"><span>Title</span><input class="in" id="gName" maxlength="120" value="${esc(gn.name)}" placeholder="How to paint Blood Angels"></label><label class="f"><span>Army, game or kit</span><input class="in" id="gKit" maxlength="80" value="${esc(gn.kit)}"></label></div><div class="sheetish">${pasteField()}<div class="addbar"><button class="btn pri" id="gSave">Save guide</button></div></div></form>`;
}
const pasteField = () => `<label class="f"><span>The guide's text, or its paint list</span><textarea class="in" id="gText" rows="6" placeholder="On the guide's page, select everything, copy it, and paste it here.">${esc(gn.text)}</textarea></label><div id="gFound" aria-live="polite">${foundList()}</div>`;
export function foundList() {
  if (!gn.text.trim()) return `<p class="lead">The app picks the paint names out of the text. You can also save now and choose the paints by hand.</p>`;
  if (!gn.found.length) return `<p class="lead">No paint names were recognised. Save the guide and choose its paints by hand.</p>`;
  let last = null;
  return `<h2 class="sh">Found ${plural(gn.found.length, "paint")}</h2><ul class="rows">${gn.found.map((f, i) => { const hd = f.part && f.part !== last ? `<li class="partname">${esc(f.part)}</li>` : ""; last = f.part; const on = !gn.off.has(i);
    return `${hd}<li class="row"><span class="rmain">${pot(f.p)}<span class="rt"><strong>${esc(f.p.n)}</strong>${f.opts.length > 1 ? `<select class="mini" data-ch="g-opt" data-i="${i}" aria-label="Which ${esc(f.p.n)}">${f.opts.map((p) => `<option value="${esc(p.id)}" ${p === f.p ? "selected" : ""}>${esc(p.b)}, ${esc(p.r)}</option>`).join("")}</select>` : `<small>${esc([f.p.b, f.p.r === f.p.b ? "" : f.p.r].filter(Boolean).join(", "))}</small>`}${mine(f.p.id).own ? `<b class="flag ok">In your inventory</b>` : ""}</span></span><button type="button" class="tick" data-act="g-tick" data-i="${i}" aria-pressed="${on}" aria-label="Include ${esc(f.p.n)}">${icon(on ? "check" : "plus")}</button></li>`; }).join("")}</ul>`;
}
export function pasteSheet(id) {
  resetNew();
  openSheet(`<h2 id="sheetT">Paste the guide's text</h2><form id="pasteForm" data-id="${id}">${pasteField()}<div class="addbar"><button class="btn pri">Add these paints</button></div></form>`, "tall");
}

// ---------- choosing a stand-in ----------
export function swapSheet(rec, st) {
  const own = C.owned(), r = C.matchSteps(paletteSteps(rec), own).get(st.p), p = r.p, used = new Set(paletteSteps(rec).map((x) => x.p)), alts = C.alternatives(p, own, 5), m = mine(p.id);
  if (r.use && r.state === "sub" && !alts.some((a) => a.p === r.use)) alts.unshift({ p: r.use, d: deltaE(p.h, r.use.h) });
  const mix = C.mixFor(p, own), a = (act, extra = "") => `data-act="${act}" data-rec="${rec.id}" data-step="${st.id}" ${extra}`;
  let h = `<div class="swaphead"><span class="pair2"><i style="background:${finish(p)}"></i>${r.use ? `<i style="background:${finish(r.use)}"></i>` : `<i class="gap"></i>`}</span><h2 id="sheetT">${esc(p.n)}</h2><p class="meta">${esc([p.b, p.r === p.b ? "" : p.r].filter(Boolean).join(", "))}</p></div>`;
  if (m.own) h += `<p class="lead">This is in your inventory${m.low ? ", running low" : ""}.</p>`;
  else if (alts.length) h += `<h3>Closest in your inventory</h3><ul class="rows">${alts.map((x) => `<li class="row"><button class="rmain" ${a("swap-pick", `data-id="${esc(x.p.id)}" aria-pressed="${r.use === x.p}"`)}><span class="seam"><i style="background:${finish(p)}"></i><i style="background:${finish(x.p)}"></i></span><span class="rt"><strong>${esc(x.p.n)}</strong><small>${esc([x.p.b, x.p.r === x.p.b ? "" : x.p.r].filter(Boolean).join(", "))}</small><b class="flag ${x.d < 5 ? "ok" : ""}">${C.closeness(x.d)}${difference(p, x.p, x.d)}</b>${used.has(x.p.id) ? `<small>Already used in this recipe</small>` : ""}</span><span class="tick">${icon("check")}</span></button></li>`).join("")}<li class="row"><button class="rmain" ${a("swap-pick", `data-id="none" aria-pressed="${r.state === "none"}"`)}><span class="seam"><i style="background:${finish(p)}"></i><i class="gap"></i></span><span class="rt"><strong>None of these</strong><small>Mark it as missing</small></span><span class="tick">${icon("check")}</span></button></li></ul>`;
  else h += `<p class="lead">${C.kind(p) === "tech" ? "This is a texture or effect paint, so a color match wouldn't replace it." : own.length ? "Nothing you own is close to this color." : "Add your paints to your inventory to see stand-ins."}</p>`;
  if (mix && !m.own) h += `<h3>Or mix it</h3><div class="mixcard"><span class="seam"><i style="background:${finish(p)}"></i><i style="background:${mix.h}"></i></span><p>${mix.parts.map(([q, n]) => `${plural(n, "part")} ${esc(q.n)}`).join(" and ")}. ${C.closeness(mix.d)}, by estimate.</p></div>`;
  h += `<div class="btns">${m.own ? "" : `<button class="btn" ${a("swap-own", `data-id="${esc(p.id)}"`)}>${icon("check")}I own this</button><button class="btn" ${a("swap-wish", `data-id="${esc(p.id)}"`)} aria-pressed="${!!m.wish}">${icon("heart")}${m.wish ? "On your wishlist" : "Add to wishlist"}</button>`}<a class="btn" href="#/paint/${encodeURIComponent(p.id)}">Open paint</a></div>`;
  openSheet(h);
}
// Says how a stand-in will look next to the real thing.
function difference(p, q, d) {
  if (d < 2) return "";
  const [L1, a1, b1] = C.labOf(p), [L2, a2, b2] = C.labOf(q), dl = L2 - L1, dc = Math.hypot(a2, b2) - Math.hypot(a1, b1);
  const w = [Math.abs(dl) > 3 && (dl > 0 ? "lighter" : "darker"), Math.abs(dc) > 6 && (dc > 0 ? "stronger" : "duller")].filter(Boolean);
  return w.length ? `, ${w.join(" and ")}` : "";
}

