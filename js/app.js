// Starts the app, picks the screen for the address, and handles every tap.
import * as St from "./store.js";
import { openPhoto } from "./photo.js";
import * as C from "./catalog.js";
import * as Pn from "./paints.js";
import * as Pl from "./palettes.js";
import * as Gd from "./guides.js";
import * as Md from "./models.js";
import { cleanLink, readModels, siteOf, titleFrom } from "./guidetext.js";
import * as T from "./tools.js";
import * as Im from "./importer.js";
import * as Sy from "./sync.js";
import * as Sc from "./schemes.js";
import * as Sw from "./swipe.js";
import { mixPaint, onPaint } from "./color.js";
import { $, icon, fillPhotos, toast, openSheet, closeSheet, esc, plural } from "./ui.js";

const S = St.S, main = $("#main");
const TABS = [["", "Home", "home"], ["paints", "Inventory", "shelf"], ["guides", "Guides", "guides"], ["palettes", "Palettes", "palettes"], ["catalog", "Catalog", "catalog"], ["tools", "Tools", "tools"]];
const OWNER = { "": "", settings: "", import: "", paints: "paints", paint: "paints", new: "paints", models: "paints", model: "paints", "new-model": "paints", guides: "guides", guide: "guides", "new-guide": "guides", palettes: "palettes", palette: "palettes", catalog: "catalog", brand: "catalog", tools: "tools", schemes: "tools", scheme: "tools" };
const route = () => location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);

function screen([a, b]) {
  switch (a) {
    case "": return Pn.home();
    case "paints": return Pn.paints(b === "low" || b === "wish" ? b : "own");
    case "paint": return Pn.paintPage(b);
    case "new": return Pn.customForm(b);
    case "catalog": return Pn.catalog();
    case "brand": return Pn.brand(b);
    case "palettes": return Pl.gallery();
    case "palette": return Pl.palette(b);
    case "schemes": return Sc.gallery();
    case "scheme": return Sc.screen(b);
    case "tools": return ({ match: T.match, mix: T.mixer, wheel: T.wheel, twins: T.twins, range: T.coverage, new: T.news }[b] || T.tools)();
    case "models": return Md.list();
    case "model": return Md.model(b);
    case "new-model": return Md.form();
    case "guides": return Gd.gallery();
    case "guide": return Gd.guide(b);
    case "new-guide": return Gd.form();
    case "import": return Im.screen();
    case "settings": return T.settings();
    default: return Pn.home();
  }
}

let shown = null, depth = 0;
const spots = new Map();
function render() {
  const r = route(), key = r.join("/"), moved = key !== shown, q = $("#q");
  const typing = !moved && q && document.activeElement === q ? q.value : null;
  const y = scrollY, bigX = moved ? 0 : $(".big")?.scrollLeft || 0;
  main.innerHTML = screen(r);
  $("#tabs").innerHTML = TABS.map(([k, l, i]) => `<a href="#/${k}" class="${k === "tools" ? "desk" : ""}" ${OWNER[r[0]] === k ? "aria-current=page" : ""}>${icon(i)}<span>${l}</span></a>`).join("");
  document.title = (r[0] && $("h1", main)?.textContent ? $("h1", main).textContent + " | " : "") + "Painting Plastic";
  fillPhotos(main); rail(); wear(r[0] === "paint" ? C.pageColor(C.paint(r[1])) : ""); ready(r);
  if (typing) { const n = $("#q"); if (n) { n.value = typing; n.focus(); onSearch(typing); } }
  scrollTo(0, moved ? spots.get(key) || 0 : y);
  if ($(".big")) $(".big").scrollLeft = bigX;
  if (moved && shown !== null) main.focus({ preventScroll: true });
  shown = key;
}
// Swiping sideways on a paint, its arrows or the arrow keys go to the next paint in the list it was opened from.
const beside = (dir) => { const [a, id] = route(); if (a !== "paint") return; const at = Sw.around(id); return dir < 0 ? at.prev : at.next; };
const turnTo = Sw.swiping(main, {
  on: () => route()[0] === "paint", can: (dir) => !!beside(dir),
  turn(dir) {
    const id = beside(dir), arrow = document.activeElement?.dataset.act === "turn"; if (!id) return;
    const path = "paint/" + encodeURIComponent(id);
    spots.delete("paint/" + id); history.replaceState(history.state, "", "#/" + path); render(); // Back still leads to the list
    if (arrow) ($(`[data-act=turn][data-dir="${dir}"]:not([disabled])`) || $("[data-act=turn]:not([disabled])"))?.focus({ preventScroll: true });
  },
});
function ready(r) {
  if (r[0] === "scheme") Sc.mount(r[1]);
  main.classList.toggle("turns", r[0] === "paint");
  if (r[0] === "paint") for (const d of [1, -1]) { const p = C.paint(beside(d) || ""); if (p.i) new Image().src = `catalog/img/${p.id}.webp`; }
}
addEventListener("keydown", (e) => {
  const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (dir && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !$("dialog[open]") && !e.target.closest?.("input,textarea,select") && beside(dir)) { e.preventDefault(); turnTo(dir); }
});
addEventListener("hashchange", () => {
  Sw.arrive(); closeSheet(); if ($("#light").open) $("#light").close();
  const r = route();
  if (shown?.startsWith("scheme/") && r.join("/") !== shown) Sc.leave();
  if (!["import", "paint"].includes(r[0])) Im.clear();
  if (r.join("/") !== editing) Pl.pv.edit = false;
  if (r[0] !== "model") Md.mv.edit = false;
  if (r[0] !== "new-guide") Gd.resetNew();
  if (r[0] === "brand" && r[1] !== lastBrand) { Object.assign(Pn.cat, { q: "", range: "" }); lastBrand = r[1]; }
  if (r[0] === "paints" && !shown?.startsWith("paint")) Object.assign(Pn.view, { q: "", brand: "" });
  render();
});
let lastBrand = "", editing = "";
const startEdit = (path) => { editing = path; Pl.pv.edit = true; go("#/" + path); };
history.scrollRestoration = "manual";
addEventListener("scroll", () => { if (shown === route().join("/")) spots.set(shown, scrollY); }, { passive: true });
const go = (h) => { spots.delete(h.replace(/^#\/?/, "")); depth++; location.hash = h; };
St.onChange(render);
St.onSaveError(() => toast("This device is out of space, so that change wasn't saved."));

function undoable(msg, f) { const undo = St.undoable(f); toast(msg, undo); }
function rail() {
  const r = $("#rail"); if (!r) return;
  let last = "";
  const at = (e) => { const b = document.elementFromPoint(r.getBoundingClientRect().left + 13, e.clientY)?.closest("#rail button"); if (!b || b.disabled || b.dataset.k === last) return; last = b.dataset.k; jump(last); };
  r.onpointerdown = (e) => { last = ""; r.setPointerCapture(e.pointerId); at(e); }; r.onpointermove = (e) => e.buttons && at(e);
  r.onclick = (e) => { const b = e.target.closest("button"); if (b && e.detail === 0) jump(b.dataset.k); };
}
const jump = (k) => $(`.gh[data-k="${CSS.escape(k)}"]`)?.scrollIntoView();

function onSearch(q) {
  const r = route();
  if (r[0] === "paints") { Pn.view.q = q; $("#list").innerHTML = Pn.paintsList(r[1] || "own"); rail(); }
  else if (r[0] === "brand") { Pn.cat.q = q; $("#list").innerHTML = Pn.brandList(r[1]); }
  else if (r[0] === "palettes") { Pl.pv.q = q; $("#list").innerHTML = Pl.galleryList(); }
  else if (r[0] === "guides") { Gd.gv.q = q; $("#list").innerHTML = Gd.galleryList(); }
  else if (r[0] === "models") { Md.mv.q = q; $("#list").innerHTML = Md.modelsList(); }
  else { const t = q.trim(); $("#results").innerHTML = t.length > 1 ? Pn.results(t) : ""; $("#rest").hidden = t.length > 1; }
  fillPhotos(main);
}

// ---------- files ----------
// On a computer the file window hides HEIC and RAW unless they're named. Phones already offer every photo, and an iPhone turns HEIC into JPG only when it isn't named.
if (matchMedia("(pointer:fine)").matches && !/iPhone|iPad/.test(navigator.userAgent)) for (const f of ["#file", "#files"]) $(f).accept = "image/*,.heic,.heif,.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2";
const pick = (id) => new Promise((ok) => { const f = $(id); f.value = ""; f.onchange = () => ok([...f.files]); f.click(); });
async function addPhotos(id, edit = St.editPalette) {
  const fs = await pick("#files"); if (!fs.length) return;
  toast(fs.length > 1 ? "Adding photos…" : "Adding photo…");
  let n = 0, err = null, bad = 0;
  for (const f of fs) try { const ph = await St.addPhoto(f); edit(id, (p) => p.photos.push(ph)); n++; } catch (e) { err = e; bad++; }
  toast(err && fs.length > 1 ? `${plural(bad, "photo")} of ${fs.length} couldn't be added. ${err.message || ""}` : err ? err.message || "That photo couldn't be saved." : n > 1 ? `${n} photos added` : "Photo added");
  const b = $(".big"); if (n && b) b.scrollLeft = b.scrollWidth;
}
async function hand(blob, name, title) {
  const f = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [f] }) && matchMedia("(pointer:coarse)").matches) { try { await navigator.share({ files: [f], title }); return; } catch (e) { if (e.name === "AbortError") return; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  toast("Saved to your downloads");
}
const curPal = () => St.recipe(route()[1]);
const curModel = () => route()[0] === "model" ? S().models[route()[1]] : null;
const curShot = () => { const b = $(".big"); return b ? Math.round(b.scrollLeft / b.clientWidth) : 0; };
const secOf = (p, id) => p.sections.find((s) => s.id === id);
const redo = (sel, html) => { const e = $(sel); if (e) { e.innerHTML = html; fillPhotos(e); } };

// ---------- taps ----------
const act = {
  back(d, e) { if (depth > 0) { e.preventDefault(); depth--; history.back(); } },
  turn: ({ dir }) => { turnTo(+dir); },
  "close-sheet": () => { closeSheet(); },
  own: ({ id }, e, b) => {
    const p = C.paint(id);
    if (b.classList.contains("tick")) { // in a long list, change just this row so nothing jumps
      const on = !St.mine(id).own; St.setPaint(id, { own: on }, true);
      b.setAttribute("aria-pressed", on); b.innerHTML = icon(on ? "check" : "plus"); return;
    }
    if (St.mine(id).own) undoable(`${p.n} removed from your inventory`, () => St.setPaint(id, { own: false })); else St.setPaint(id, { own: true }); },
  low: ({ id }) => { const on = !St.mine(id).low; St.setPaint(id, on ? { low: true, own: true } : { low: false }); if (on) toast("Added to Running low"); },
  wish: ({ id }) => { const on = !St.mine(id).wish; St.setPaint(id, { wish: on }); toast(on ? "Added to your wishlist" : "Removed from your wishlist"); },
  "to-palette": ({ id }) => Pl.choosePalette(C.paint(id)),
  "to-sec": ({ id, pal, sec }) => { closeSheet(); St.addStep(pal, sec, C.paint(id)); toast(`Added to ${S().palettes[pal].name || "your palette"}`); },
  "new-palette": ({ id }) => { closeSheet(); const p = St.newPalette(); if (id) St.addStep(p.id, p.sections[0].id, C.paint(id)); startEdit(`palette/${p.id}`); },
  "paint-photo": async ({ id }) => { const [f] = await pick("#file"); if (!f) return; try { St.setPaint(id, { photo: await St.addPhoto(f, 900) }); toast("Photo saved"); } catch (e) { toast(e.message); } },
  "paint-photo-x": ({ id }) => undoable("Photo removed", () => St.setPaint(id, { photo: null })),
  "custom-x": ({ id }) => { const n = C.paint(id).n; undoable(`${n} deleted`, () => { delete S().custom[id]; delete S().paints[id]; St.save(); }); go("#/paints"); },
  shuffle: () => { Pn.nextScheme(); render(); },
  "use-scheme": () => { const s = Pn.tonight(); const p = St.newPalette({ status: "planned", sections: s.parts.map(([name, x]) => ({ id: St.uid(), name, steps: [{ id: St.uid(), p: x.id, role: "Base" }] })) }); startEdit(`palette/${p.id}`); },
  "v-lay": () => { Pn.view.lay = Pn.view.lay === "list" ? "rack" : "list"; render(); },
  "share-list": async ({ v }) => {
    const ps = C.all().filter((p) => St.mine(p.id)[v]).sort((a, b) => a.b.localeCompare(b.b) || C.byName(a, b)); let last = "", t = v === "low" ? "Paints to restock" : "Paint wishlist";
    for (const p of ps) { if (p.b !== last) { t += `\n\n${p.b}`; last = p.b; } t += `\n${p.n}${p.r && p.r !== p.b ? ` (${p.r})` : ""}`; }
    try { if (navigator.share && matchMedia("(pointer:coarse)").matches) await navigator.share({ text: t }); else { await navigator.clipboard.writeText(t); toast("List copied"); } } catch (e) { if (e.name !== "AbortError") toast("The list couldn't be shared from this browser."); }
  },
  "c-range": ({ v }) => { Pn.cat.range = v; render(); },
  "own-all": ({ v }) => { const ps = Pn.brandItems(v).filter((p) => !St.mine(p.id).own); undoable(`${plural(ps.length, "paint")} added to your inventory`, () => { ps.forEach((p) => St.setPaint(p.id, { own: true }, true)); St.save(); }); },
  // palettes
  "p-status": ({ v }) => { Pl.pv.status = v; render(); },
  "p-edit": () => { Pl.pv.edit = !Pl.pv.edit; editing = route().join("/"); render(); scrollTo(0, 0); },
  "p-set-status": ({ v }) => St.editPalette(curPal().id, (p) => { p.status = v; }),
  "p-photo": ({ id }) => addPhotos(id),
  "p-photo-x": ({ id }) => { const i = curShot(); undoable("Photo removed", () => St.editPalette(id, (p) => p.photos.splice(i, 1))); },
  "p-cover": ({ id }) => { const i = curShot(); St.editPalette(id, (p) => p.photos.unshift(...p.photos.splice(i, 1))); $(".big").scrollLeft = 0; toast("Cover photo set"); },
  "p-copy": ({ id }) => { const { id: _, created, updated, ...rest } = structuredClone(S().palettes[id]); const p = St.newPalette({ ...rest, name: `${rest.name || "Untitled palette"} copy`, photos: [], status: "planned", sections: rest.sections.map((s) => ({ ...s, id: St.uid(), steps: s.steps.map(({ done, ...x }) => ({ ...x, id: St.uid() })) })) }); go(`#/palette/${p.id}`); toast("Copied. Add a photo of the new one."); },
  "p-del": ({ id }) => { const n = S().palettes[id].name || "Palette"; undoable(`${n} deleted`, () => { delete S().palettes[id]; Pl.pv.edit = false; St.save(true); }); go("#/palettes"); },
  "p-wish": ({ id }) => { const m = St.palettePaints(St.recipe(id)).filter((x) => !St.mine(x).own && !St.mine(x).wish && !C.paint(x).gone); m.forEach((x) => St.setPaint(x, { wish: true }, true)); St.save(); toast(`${plural(m.length, "paint")} added to your wishlist`); },
  "p-reset": ({ id }) => St.editPalette(id, (p) => St.paletteSteps(p).forEach((s) => delete s.done)),
  "p-share": async ({ id }) => { const p = S().palettes[id]; toast("Making the picture…"); try { await hand(await Pl.shareCard(p), `${(p.name || "palette").replace(/[^\w-]+/g, "-").toLowerCase()}.png`, p.name); } catch (e) { console.error(e); toast("The picture couldn't be made. Try again with a smaller photo."); } },
  "pick-photo": async ({ id }) => { const p = S().palettes[id], u = await St.photoURL(p.photos[curShot()] || p.photos[0]); if (u) T.photoPicker(u, { pal: id }); else toast("That photo is missing from this device."); },
  "add-paints": ({ id, sec }) => Pl.paintSheet(id, sec),
  "pk-own": ({ v }, e, b) => { Pl.pk.own = !!v; b.parentNode.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); redo("#pkl", Pl.pkList()); },
  "pk-add": ({ id }, e, b) => { const p = C.paint(id); St.addStep(Pl.pk.pal, Pl.pk.sec, p); const rt = $(".rt", b); if (!$(".flag", rt)) rt.insertAdjacentHTML("beforeend", `<b class="flag ok">Added</b>`); toast(`${p.n} added`); },
  "sec-add": ({ id }) => Pl.sectionSheet(St.recipe(id)),
  "sec-new": ({ id, v }) => addSection(id, v),
  "sec-x": ({ sec }) => undoable("Part removed", () => St.editPalette(curPal().id, (p) => { p.sections = p.sections.filter((s) => s.id !== sec); })),
  "sec-up": ({ sec }) => St.editPalette(curPal().id, (p) => { const i = p.sections.findIndex((s) => s.id === sec); if (i > 0) p.sections.splice(i - 1, 0, ...p.sections.splice(i, 1)); }),
  "step-done": ({ sec, id }) => St.editPalette(curPal().id, (p) => { const s = secOf(p, sec).steps.find((x) => x.id === id); if (s.done) delete s.done; else s.done = true; }),
  "step-up": ({ sec, id }) => St.editPalette(curPal().id, (p) => { const l = secOf(p, sec).steps, i = l.findIndex((x) => x.id === id); if (i > 0) l.splice(i - 1, 0, ...l.splice(i, 1)); }),
  "step-x": ({ sec, id }) => undoable("Paint removed", () => St.editPalette(curPal().id, (p) => { const s = secOf(p, sec); s.steps = s.steps.filter((x) => x.id !== id); })),
  zoom: async ({ ph }, e, b) => { const id = b.dataset.zoom || ph, u = await St.photoURL(id); if (!u) return; const l = $("#light"); l.innerHTML = `<button class="ib" aria-label="Close photo">${icon("x")}</button><img src="${u}" alt="">`; l.onclick = () => l.close(); l.showModal(); },
  // tools
  "match-photo": async () => { const [f] = await pick("#file"); if (!f) return; try { await T.photoPicker((await openPhoto(f, 900)).toDataURL("image/png")); } catch (e) { toast(e.message); } },
  "match-use": () => { T.mt.h = T.ph.h; closeSheet(); render(); },
  "m-kind": ({ v }) => { T.mt.kind = v; render(); },
  "ph-kind": ({ v }, e, b) => { T.ph.kind = v; b.parentNode.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); T.setPick(T.ph.h); },
  "ph-main": ({ v }) => { $("#phDot").hidden = true; T.setPick(v); if (!$("#phList")) toast(`${v} picked`); },
  "ph-add": ({ id }) => { const p = C.paint(id); St.addStep(T.ph.pal, T.ph.sec, p); toast(`${p.n} added to ${secOf(St.recipe(T.ph.pal), T.ph.sec)?.name || "the palette"}`); },
  "mx-add": () => T.mixSheet(),
  "mx-pick": ({ id }) => { const x = T.mx.parts.find((p) => p.id === id); if (x) x.n++; else T.mx.parts.push({ id, n: 1 }); closeSheet(); render(); },
  "mx-more": ({ v }) => { T.mx.parts[v].n++; render(); },
  "mx-less": ({ v }) => { if (--T.mx.parts[v].n < 1) T.mx.parts.splice(v, 1); render(); },
  "mx-save": () => { const ps = T.mx.parts.map((x) => ({ ...x, p: C.paint(x.id) })), id = "my-" + St.uid(); S().custom[id] = { id, n: ps.map((x) => x.p.n).join(" + ").slice(0, 80), b: "My mixes", r: "", t: "standard", h: mixOf(ps), pot: "pot" }; St.setPaint(id, { own: true, note: ps.map((x) => `${x.n} ${x.n > 1 ? "parts" : "part"} ${x.p.n} (${x.p.b})`).join("\n") }); go(`#/paint/${id}`); toast("Mix saved to your inventory"); },
  primer: ({ v }) => { S().set.primer = v; prime(); St.save(); },
  backup: async () => { try { await hand(await St.backupBlob(), `painting-plastic-backup-${St.today()}.json`, "Painting Plastic backup"); } catch { toast("The backup couldn't be made on this device."); } },
  restore: async () => {
    const [f] = await pick("#backupFile"); if (!f) return;
    const text = await f.text(); let j; try { j = St.readBackup(text); } catch (e) { return toast(e.message); }
    pending = text;
    openSheet(`<h2 id="sheetT">Restore this backup?</h2><p>It has ${plural(Object.values(j.state.paints).filter((p) => p.own).length, "paint")}, ${plural(Object.keys(j.state.models || {}).length, "model entry", "model entries")}, ${plural(Object.keys(j.state.guides || {}).length, "guide")} and ${plural(Object.keys(j.state.palettes).length, "palette")}, saved ${esc(new Date(j.saved).toLocaleDateString())}. It replaces everything in the app on this device${Sy.account() ? ", and on the devices it syncs with" : ""}.</p><div class="btns"><button class="btn pri" data-act="restore-go">Restore backup</button><button class="btn" data-act="close-sheet">Cancel</button></div>`);
  },
  // guides
  "g-only": ({ v }) => { Gd.gv.only = v; render(); },
  "g-tick": ({ i }, e, b) => { const off = Gd.gn.off; off.has(+i) ? off.delete(+i) : off.add(+i); const on = !off.has(+i); b.setAttribute("aria-pressed", on); b.innerHTML = icon(on ? "check" : "plus"); },
  "g-paste": ({ id }) => Gd.pasteSheet(id),
  "g-first": ({ id }) => addSection(id, "Armour"),
  "g-del": ({ id }) => { const n = S().guides[id].name || "Guide"; undoable(`${n} deleted`, () => { delete S().guides[id]; Pl.pv.edit = false; St.save(true); }); go("#/guides"); },
  "g-palette": ({ id }) => {
    const g = S().guides[id], fit = C.matchSteps(St.paletteSteps(g));
    const sections = g.sections.map((s) => ({ id: St.uid(), name: s.name, steps: s.steps.map((st) => { const r = fit.get(st.p), swap = r.state === "sub"; return { id: St.uid(), p: swap ? r.use.id : st.p, role: st.role, ...(swap ? { note: [`Guide uses ${r.p.n}`, st.note].filter(Boolean).join(". ").slice(0, 200) } : st.note ? { note: st.note } : {}) }; }) }));
    const p = St.newPalette({ name: g.name, kit: g.kit, status: "planned", guide: id, sections }); go(`#/palette/${p.id}`); toast("Palette made with your paints");
  },
  swap: ({ rec, id }) => { const r = St.recipe(rec), st = St.paletteSteps(r).find((x) => x.id === id); if (st) Gd.swapSheet(r, st); },
  // the same missing paint can appear in several steps, so a choice covers them all
  "swap-pick": ({ rec, step, id }) => { closeSheet(); St.editPalette(rec, (r) => { const p = St.paletteSteps(r).find((x) => x.id === step).p; St.paletteSteps(r).forEach((x) => { if (x.p === p) x.sub = id; }); }); toast(id === "none" ? "Marked as missing" : `Using ${C.paint(id).n}`); },
  "swap-own": ({ id }) => { closeSheet(); const n = C.paint(id).n; undoable(`${n} added to your inventory`, () => St.setPaint(id, { own: true })); },
  "swap-wish": ({ id }) => { closeSheet(); act.wish({ id }); },
  // models
  "m-stage": ({ v }) => { Md.mv.stage = v; render(); },
  "m-bulk": () => Md.bulkSheet(),
  "m-edit": () => { Md.mv.edit = !Md.mv.edit; render(); scrollTo(0, 0); },
  "m-photo": ({ id }) => addPhotos(id, St.editModel),
  "m-photo-x": ({ id }) => { const i = curShot(); undoable("Photo removed", () => St.editModel(id, (m) => m.photos.splice(i, 1))); },
  "m-del": ({ id }) => { const n = S().models[id].name || "Model"; undoable(`${n} deleted`, () => { delete S().models[id]; St.save(true); }); go("#/models"); },
  "m-more": () => St.editModel(curModel().id, (m) => St.resize(m, 1)),
  "m-less": () => St.editModel(curModel().id, (m) => St.resize(m, -1)),
  "m-move": ({ from, by, all }) => {
    const id = curModel().id; St.editModel(id, (m) => St.moveStage(m, from, +by, all ? m.n[from] : 1));
    const m = curModel(); if (+by > 0 && m.n.done === St.total(m)) toast(`${m.name} finished`);
    const same = (x) => $(`[data-act="m-move"][data-from="${from}"][data-by="${by}"]${x}:not([disabled])`); (same(all ? "[data-all]" : ":not([data-all])") || $(`[data-act="m-move"][data-by="${by}"]:not([disabled])`))?.focus({ preventScroll: true });
  },
  "m-links": () => Md.linkSheet(curModel()),
  "m-link": ({ id }, e, b) => { const on = !curModel().links.includes(id); b.setAttribute("aria-pressed", on); St.editModel(curModel().id, (m) => { m.links = on ? [...m.links, id] : m.links.filter((x) => x !== id); }); },
  "m-palette": ({ id }) => { const m = S().models[id], p = St.newPalette({ name: m.name, kit: m.army, photos: m.photos.slice(0, 1) }); m.links.push(p.id); St.save(true); startEdit(`palette/${p.id}`); },
  // schemes
  "sc-new": async () => { const [f] = await pick("#file"); if (!f) return; toast("Adding photo…"); try { go(`#/scheme/${await Sc.create(await St.addPhoto(f))}`); $("#toast").classList.remove("on"); } catch (e) { toast(e.message || "That photo couldn't be saved."); } },
  "sc-from": async ({ id }) => { const m = S().models[id]; go(`#/scheme/${await Sc.create(m.photos[curShot()] || m.photos[0], m.name)}`); },
  "sc-paints": ({ id }) => Sc.paintSheet(id), "sc-fx": ({ id }) => Sc.fxSheet(id), "sc-dir": ({ id, v }) => Sc.setDir(id, v),
  "sc-hand": ({ id }) => Sc.openHand(id), "sc-handoff": () => Sc.closeHand(), "sc-brush": ({ v }) => Sc.setBrush(v), "sc-where": ({ v }) => Sc.setWhere(v), "sc-unhand": () => Sc.undoHand(),
  "sc-own": ({ v }, e, b) => { Sc.pick.own = !!v; b.parentNode.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); redo("#scl", Sc.paintList()); },
  "sc-load": ({ id }) => Sc.load(id), "sc-putdown": () => Sc.putDown(), "sc-hold": ({ v }) => { closeSheet(); Sc.holdCov(v); }, "sc-again": () => Sc.again(),
  "sc-area": ({ id }) => Sc.select(id), "sc-start": () => Sc.startArea(), "sc-whole": () => { Sc.startArea("Whole model"); Sc.whole(); }, "sc-edit": () => Sc.editArea(), "sc-drop": () => Sc.dropArea(),
  "sc-tool": ({ v }) => Sc.tool(v), "sc-side": ({ v }) => Sc.side(v), "sc-step": ({ v }) => Sc.step(+v), "sc-back": () => Sc.undoEdit(), "sc-all": () => Sc.whole(), "sc-done": () => Sc.finishEdit(), "sc-zoom": ({ v }) => Sc.zoom(+v),
  "sc-cov": ({ id, v }) => { closeSheet(); Sc.coatCov(id, v); }, "sc-hide": ({ id }) => Sc.coatHide(id), "sc-x": ({ id }) => Sc.coatDrop(id), "sc-up": ({ id }) => Sc.coatDown(id),
  "sc-share": async () => { const s = Sc.current(); if (s) await hand(await Sc.picture(), `${(s.name || "color-scheme").replace(/[^\w-]+/g, "-").toLowerCase()}.jpg`, s.name); },
  "sc-palette": async () => { const p = await Sc.toPalette(); go(`#/palette/${p.id}`); toast("Palette made from this scheme"); },
  "sc-copy": async () => { await Sc.leave(); const id = Sc.copyOf(route()[1]); go(`#/scheme/${id}`); toast("This is a copy. The first version is safe."); },
  "sc-del": () => { Sc.drop(); go("#/schemes"); },
  "import-pick": async () => {
    const [f] = await pick("#csvFile"); if (!f) return;
    try { Im.load(await f.arrayBuffer(), f.name); } catch (e) { return toast(e.message); }
    render(); scrollTo(0, 0);
  },
  "import-go": () => { let n; const undo = St.undoable(() => { n = Im.apply(); }); go("#/paints"); toast(`${plural(n, "paint")} added`, undo); },
  "sync-now": () => Sy.sync(true),
  "sync-key": async () => { try { await navigator.clipboard.writeText(Sy.account().key); toast("Key copied. Paste it in Settings on your other device."); } catch { toast("The key couldn't be copied from this browser."); } },
  "sync-off": () => openSheet(`<h2 id="sheetT">Stop syncing this device?</h2><p>Everything stays on this device and on GitHub. Changes just stop carrying over.</p><div class="btns"><button class="btn pri" data-act="sync-stop">Stop syncing</button><button class="btn" data-act="close-sheet">Cancel</button></div>`),
  "sync-stop": () => { closeSheet(); Sy.disconnect(); render(); },
  "restore-go": async () => { closeSheet(); try { await St.restore(pending); prime(); toast("Backup restored"); } catch { toast("The backup couldn't be restored. Your current paints are unchanged."); } pending = null; },
};
let pending = null;
function scIn(k, t, done) {
  if (k === "amt") Sc.coatAmt(t.dataset.id, +t.value, done); else if (k === "size") Sc.brushSize(t.value); else if (k === "bsize") Sc.handSize(t.value); else if (k === "bstr") Sc.handStrength(t.value); else if (k === "light" || k === "depth") Sc.setPhoto(k, +t.value, done);
  else if (!done) Sc.rename(k, t.value);
}
// Puts found paints into a guide, under the part the text listed them in.
function fold(g, found) {
  for (const x of found) {
    const name = x.part || "Paints"; let s = g.sections.find((y) => y.name === name);
    if (!s) g.sections.push(s = { id: St.uid(), name, steps: [] });
    s.steps.push({ id: St.uid(), p: x.p.id, role: x.role });
  }
}
const mixOf = (ps) => mixPaint(ps.map((x) => ({ h: x.p.h, parts: x.n })));
function addSection(id, name) { closeSheet(); const sec = { id: St.uid(), name, steps: [] }; St.editPalette(id, (p) => p.sections.push(sec)); Pl.paintSheet(id, sec.id); }

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (b) { act[b.dataset.act]?.(b.dataset, e, b); return; }
  const a = e.target.closest("a[href^='#']");
  if (a && !e.ctrlKey && !e.metaKey) {
    if (a.getAttribute("href") === "#main") { e.preventDefault(); main.focus(); return; }
    if (a.hasAttribute("data-replace")) { e.preventDefault(); location.replace(a.href); } else { if (a.closest("#tabs")) spots.delete(a.getAttribute("href").replace(/^#\/?/, "")); if (a.getAttribute("href").startsWith("#/paint/")) Sw.opened(a); depth++; }
  }
  if (e.target === $("#sheet")) closeSheet();
});
document.addEventListener("input", (e) => {
  const t = e.target, d = t.dataset;
  if (t.id === "q") return onSearch(t.value);
  if (t.id === "gText") { Gd.read(t.value); return redo("#gFound", Gd.foundList()); }
  if (t.id === "gUrl") { Gd.gn.url = t.value; if (!Gd.gn.touched) $("#gName").value = Gd.gn.name = titleFrom(cleanLink(t.value)); return; }
  if (t.id === "gName") { Gd.gn.name = t.value; Gd.gn.touched = !!t.value; return; }
  if (t.id === "gKit") { Gd.gn.kit = t.value; return; }
  const mdl = curModel();
  if (mdl && d.in?.startsWith("m-")) { mdl[d.in.slice(2)] = t.value; mdl.updated = Date.now(); return St.save(true); }
  if (t.id === "pkq") { Pl.pk.q = t.value; return redo("#pkl", Pl.pkList()); }
  if (t.id === "mxq") return redo("#mxl", T.mixList(t.value));
  if (t.id === "mCol") { T.mt.h = t.value.toUpperCase(); const s = $("#mSw"); s.style.background = T.mt.h; s.textContent = T.mt.h; return redo("#mList", T.matchList()); }
  if (d.in === "paint-note") return St.setPaint(d.id, { note: t.value }, true);
  if (t.id === "scq") { Sc.pick.q = t.value; return redo("#scl", Sc.paintList()); }
  if (d.in?.startsWith("sc-")) return scIn(d.in.slice(3), t, false);
  const p = curPal(); if (!p || !d.in) return;
  if (d.in === "p-name") p.name = t.value; else if (d.in === "p-kit") p.kit = t.value; else if (d.in === "p-notes") p.notes = t.value; else if (d.in === "g-url") p.url = cleanLink(t.value);
  else if (d.in === "sec-name") secOf(p, d.sec).name = t.value;
  else if (d.in === "step-note") { const s = secOf(p, d.sec).steps.find((x) => x.id === d.id); if (t.value) s.note = t.value; else delete s.note; }
  p.updated = Date.now(); St.save(true);
});
document.addEventListener("change", (e) => {
  const t = e.target, k = t.dataset.ch;
  if (t.dataset.in?.startsWith("sc-")) return scIn(t.dataset.in.slice(3), t, true);
  if (k === "sc-primer") Sc.setPhoto("primer", t.value, true);
  if (k === "im-pick") Im.im.found[t.dataset.i].pick = t.value;
  if (k === "im-keep") Im.im.keep = t.checked;
  if (k === "im-pick" || k === "im-keep") { $("#imGo").textContent = Im.label(); $("#imGo").disabled = !Im.anyNew(); }
  if (k === "m-by") { Md.mv.by = t.value; render(); }
  if (k === "g-opt") { const f = Gd.gn.found[t.dataset.i]; f.p = f.opts.find((p) => p.id === t.value); redo("#gFound", Gd.foundList()); }
  if (k === "v-brand") { Pn.view.brand = t.value; render(); }
  if (k === "v-by") { Pn.view.by = t.value; render(); }
  if (k === "c-sort") { Pn.cat.sort = t.value; render(); }
  if (k === "c-own") { Pn.cat.own = t.value; render(); }
  if (k === "m-own") { T.mt.own = t.checked; redo("#mList", T.matchList()); }
  if (k === "ph-own") { T.ph.own = t.checked; T.setPick(T.ph.h); }
  if (k === "ph-sec") T.ph.sec = t.value;
  if (k === "step-role") { secOf(curPal(), t.dataset.sec).steps.find((x) => x.id === t.dataset.id).role = t.value; St.save(true); }
});
document.addEventListener("submit", (e) => {
  e.preventDefault(); const f = new FormData(e.target);
  if (e.target.id === "secForm") return addSection(e.target.dataset.id, f.get("v").trim());
  if (e.target.id === "guideForm") {
    const { url, name, kit } = Gd.gn, link = cleanLink(url), found = Gd.picked();
    if (url.trim() && !link) { $("#gUrl").focus(); return toast("That link doesn't look right. Copy it again from the address bar."); }
    if (!name.trim() && !link) { $("#gName").focus(); return toast("Add a link or a title first."); }
    const g = St.newGuide({ name: name.trim() || siteOf(link), url: link, kit: kit.trim() }); fold(g, found); St.save(true); location.replace(`#/guide/${g.id}`); toast("Guide saved"); return;
  }
  if (e.target.id === "pasteForm") { const found = Gd.picked(); if (!found.length) return toast("Paste some text with paint names in it first."); closeSheet(); St.editPalette(e.target.dataset.id, (g) => fold(g, found)); return toast(`${plural(found.length, "paint")} added`); }
  if (e.target.id === "modelForm") {
    const v = (k) => String(f.get(k) || "").trim(); if (!v("name")) return;
    const m = St.newModel({ name: v("name"), army: v("army"), game: v("game"), spot: v("spot"), n: { [v("stage")]: Math.min(500, Math.max(1, Math.round(+v("count")) || 1)) } }); location.replace(`#/model/${m.id}`); toast(`${m.name} added`); return;
  }
  if (e.target.id === "bulkForm") {
    const ls = readModels(f.get("list")); if (!ls.length) return toast("Write one model or unit per line.");
    const n = ls.reduce((a, x) => a + x.n, 0);
    closeSheet(); undoable(`${plural(n, "model")} added`, () => { [...ls].reverse().forEach((x) => St.newModel({ name: x.name, army: f.get("army").trim(), n: { [f.get("stage")]: x.n } })); St.save(); }); return;
  }
  if (e.target.id === "customForm") {
    const id = e.target.dataset.id || "my-" + St.uid(), n = f.get("n").trim(); if (!n) return;
    S().custom[id] = { id, n, b: f.get("b").trim() || "My paints", r: f.get("r").trim(), t: f.get("t"), h: f.get("h").toUpperCase(), pot: "dropper" };
    if (e.target.dataset.id) St.save(true); else St.setPaint(id, { own: true }, true);
    go(`#/paint/${id}`); toast(`${n} saved`);
  }
});
document.addEventListener("submit", async (e) => {
  if (e.target.id !== "syncForm") return;
  const b = $("button", e.target), say = $("#syncErr"); b.disabled = true; b.textContent = "Connecting…"; say.textContent = "";
  try { await Sy.connect(new FormData(e.target).get("key")); if (route()[0] === "settings") render(); toast(Sy.now().state === "ok" ? "Connected. Your collection is up to date here." : Sy.now().msg); }
  catch (err) { b.disabled = false; b.textContent = "Connect"; say.textContent = err.message; }
});

// Changes from another device wait to show until you've finished typing or filling in a form.
let waiting = false;
const typing = () => ["new", "new-model", "new-guide", "import"].includes(route()[0]) || (document.activeElement?.matches("input:not(#q),textarea,select") && main.contains(document.activeElement));
function arrived() { prime(); if (typing()) { waiting = true; return; } waiting = false; render(); }
document.addEventListener("focusout", () => setTimeout(() => { if (waiting && !typing()) arrived(); }, 400));
addEventListener("hashchange", () => { waiting = false; });
addEventListener("storage", () => { if (St.catchUp()) arrived(); });

function prime() { document.documentElement.dataset.primer = S().set.primer || "auto"; bar(); }
// Citadel and Army Painter paints color their whole page; every other screen goes back to the chosen look.
let worn = "";
function wear(g = "") {
  if (g === worn) return;
  const st = document.documentElement.style;
  if (g) for (const [k, v] of Object.entries(onPaint(g))) st.setProperty(k, v); else st.cssText = "";
  worn = g; bar();
}
const bar = () => $("meta[name=theme-color]").setAttribute("content", getComputedStyle(document.documentElement).getPropertyValue("--ground").trim());
matchMedia("(prefers-color-scheme:dark)").addEventListener("change", bar);

bar();
// Android can share a web page straight to the installed app; it arrives as ?title=&text=&url=.
const sent = new URLSearchParams(location.search);
if (["url", "text", "title"].some((k) => sent.get(k))) {
  const url = cleanLink(sent.get("url") || (sent.get("text") || "").match(/https?:\/\/\S+/)?.[0] || "");
  Gd.resetNew({ url, name: (sent.get("title") || titleFrom(url)).slice(0, 120), touched: !!sent.get("title") });
  history.replaceState(null, "", location.pathname + "#/new-guide");
}
C.loadCatalog().then((ok) => { render(); if (!ok) toast("Some paint lists didn't load. Reopen the app when you're online."); St.sweepPhotos().catch(() => {});
  let told = false;
  Sy.start({ onArrive: arrived, onStatus: (s) => { const el = $("#syncNow"); if (el) el.innerHTML = T.syncLine(); if (s.state === "bad" && !told) { told = true; if (!el) toast("Syncing has stopped. Open Settings to see why."); } if (s.state === "ok") told = false; } });
});
if ("serviceWorker" in navigator && !["localhost", "127.0.0.1"].includes(location.hostname)) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch((e) => console.warn("offline mode unavailable", e)));
