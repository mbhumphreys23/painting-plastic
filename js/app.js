// Starts the app, picks the screen for the address, and handles every tap.
import * as St from "./store.js";
import * as C from "./catalog.js";
import * as Pn from "./paints.js";
import * as Pl from "./palettes.js";
import * as T from "./tools.js";
import * as Im from "./importer.js";
import { mixPaint } from "./color.js";
import { $, icon, fillPhotos, toast, openSheet, closeSheet, esc, plural } from "./ui.js";

const S = St.S, main = $("#main");
const TABS = [["", "Home", "home"], ["paints", "My paints", "paints"], ["palettes", "Palettes", "palettes"], ["catalog", "Catalog", "catalog"], ["tools", "Tools", "tools"]];
const OWNER = { "": "", settings: "", import: "", paints: "paints", paint: "paints", new: "paints", palettes: "palettes", palette: "palettes", catalog: "catalog", brand: "catalog", tools: "tools" };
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
    case "tools": return ({ match: T.match, mix: T.mixer, wheel: T.wheel, twins: T.twins, range: T.coverage, new: T.news }[b] || T.tools)();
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
  $("#tabs").innerHTML = TABS.map(([k, l, i]) => `<a href="#/${k}" ${OWNER[r[0]] === k ? "aria-current=page" : ""}>${icon(i)}${l}</a>`).join("");
  document.title = (r[0] && $("h1", main)?.textContent ? $("h1", main).textContent + " | " : "") + "Painting Plastic";
  fillPhotos(main); rail();
  if (typing) { const n = $("#q"); if (n) { n.value = typing; n.focus(); onSearch(typing); } }
  scrollTo(0, moved ? spots.get(key) || 0 : y);
  if ($(".big")) $(".big").scrollLeft = bigX;
  if (moved && shown !== null) main.focus({ preventScroll: true });
  shown = key;
}
addEventListener("hashchange", () => {
  closeSheet(); if ($("#light").open) $("#light").close();
  const r = route();
  if (!["import", "paint"].includes(r[0])) Im.clear();
  if (r[0] !== "palette") Pl.pv.edit = false;
  if (r[0] === "brand" && r[1] !== lastBrand) { Object.assign(Pn.cat, { q: "", range: "" }); lastBrand = r[1]; }
  if (r[0] === "paints" && !shown?.startsWith("paint")) Object.assign(Pn.view, { q: "", brand: "" });
  render();
});
let lastBrand = "";
history.scrollRestoration = "manual";
addEventListener("scroll", () => { if (shown === route().join("/")) spots.set(shown, scrollY); }, { passive: true });
const go = (h) => { spots.delete(h.replace(/^#\/?/, "")); depth++; location.hash = h; };
St.onChange(render);
St.onSaveError(() => toast("This device is out of space, so that change wasn't saved."));

function undoable(msg, f) { const s = St.snapshot(); f(); toast(msg, () => St.rollback(s)); }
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
  else { const t = q.trim(); $("#results").innerHTML = t.length > 1 ? Pn.results(t) : ""; $("#rest").hidden = t.length > 1; }
  fillPhotos(main);
}

// ---------- files ----------
const pick = (id) => new Promise((ok) => { const f = $(id); f.value = ""; f.onchange = () => ok([...f.files]); f.click(); });
async function addPhotos(id) {
  const fs = await pick("#files"); if (!fs.length) return;
  toast(fs.length > 1 ? "Adding photos…" : "Adding photo…");
  let n = 0, err = null;
  for (const f of fs) try { const ph = await St.addPhoto(f); St.editPalette(id, (p) => p.photos.push(ph)); n++; } catch (e) { err = e; }
  toast(err ? err.message || "That photo couldn't be saved." : n > 1 ? `${n} photos added` : "Photo added");
  const b = $(".big"); if (n && b) b.scrollLeft = b.scrollWidth;
}
async function hand(blob, name, title) {
  const f = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [f] }) && matchMedia("(pointer:coarse)").matches) { try { await navigator.share({ files: [f], title }); return; } catch (e) { if (e.name === "AbortError") return; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  toast("Saved to your downloads");
}
const curPal = () => S().palettes[route()[1]];
const curShot = () => { const b = $(".big"); return b ? Math.round(b.scrollLeft / b.clientWidth) : 0; };
const secOf = (p, id) => p.sections.find((s) => s.id === id);
const redo = (sel, html) => { const e = $(sel); if (e) { e.innerHTML = html; fillPhotos(e); } };

// ---------- taps ----------
const act = {
  back(d, e) { if (depth > 0) { e.preventDefault(); depth--; history.back(); } },
  "close-sheet": () => { closeSheet(); },
  own: ({ id }, e, b) => {
    const p = C.paint(id);
    if (b.classList.contains("tick")) { // in a long list, change just this row so nothing jumps
      const on = !St.mine(id).own; St.setPaint(id, { own: on }, true);
      b.setAttribute("aria-pressed", on); b.innerHTML = icon(on ? "check" : "plus"); return;
    }
    if (St.mine(id).own) undoable(`${p.n} taken off your rack`, () => St.setPaint(id, { own: false })); else St.setPaint(id, { own: true }); },
  low: ({ id }) => { const on = !St.mine(id).low; St.setPaint(id, on ? { low: true, own: true } : { low: false }); if (on) toast("Added to Running low"); },
  wish: ({ id }) => { const on = !St.mine(id).wish; St.setPaint(id, { wish: on }); toast(on ? "Added to your wishlist" : "Removed from your wishlist"); },
  "to-palette": ({ id }) => Pl.choosePalette(C.paint(id)),
  "to-sec": ({ id, pal, sec }) => { closeSheet(); St.addStep(pal, sec, C.paint(id)); toast(`Added to ${S().palettes[pal].name || "your palette"}`); },
  "new-palette": ({ id }) => { closeSheet(); const p = St.newPalette(); if (id) St.addStep(p.id, p.sections[0].id, C.paint(id)); Pl.pv.edit = true; go(`#/palette/${p.id}`); },
  "paint-photo": async ({ id }) => { const [f] = await pick("#file"); if (!f) return; try { St.setPaint(id, { photo: await St.addPhoto(f, 900) }); toast("Photo saved"); } catch (e) { toast(e.message); } },
  "paint-photo-x": ({ id }) => undoable("Photo removed", () => St.setPaint(id, { photo: null })),
  "custom-x": ({ id }) => { const n = C.paint(id).n; undoable(`${n} deleted`, () => { delete S().custom[id]; delete S().paints[id]; St.save(); }); go("#/paints"); },
  shuffle: () => { Pn.nextScheme(); render(); },
  "use-scheme": () => { const s = Pn.tonight(); const p = St.newPalette({ status: "planned", sections: s.parts.map(([name, x]) => ({ id: St.uid(), name, steps: [{ id: St.uid(), p: x.id, role: "Base" }] })) }); Pl.pv.edit = true; go(`#/palette/${p.id}`); },
  "v-brand": ({ v }) => { Pn.view.brand = v; render(); },
  "v-lay": () => { Pn.view.lay = Pn.view.lay === "list" ? "rack" : "list"; render(); },
  "share-list": async ({ v }) => {
    const ps = C.all().filter((p) => St.mine(p.id)[v]).sort((a, b) => a.b.localeCompare(b.b) || C.byName(a, b)); let last = "", t = v === "low" ? "Paints to restock" : "Paint wishlist";
    for (const p of ps) { if (p.b !== last) { t += `\n\n${p.b}`; last = p.b; } t += `\n${p.n}${p.r && p.r !== p.b ? ` (${p.r})` : ""}`; }
    try { if (navigator.share && matchMedia("(pointer:coarse)").matches) await navigator.share({ text: t }); else { await navigator.clipboard.writeText(t); toast("List copied"); } } catch (e) { if (e.name !== "AbortError") toast("The list couldn't be shared from this browser."); }
  },
  "c-range": ({ v }) => { Pn.cat.range = v; render(); },
  "own-all": ({ v }) => { const ps = Pn.brandItems(v).filter((p) => !St.mine(p.id).own); undoable(`${plural(ps.length, "paint")} added to your rack`, () => { ps.forEach((p) => St.setPaint(p.id, { own: true }, true)); St.save(); }); },
  // palettes
  "p-status": ({ v }) => { Pl.pv.status = v; render(); },
  "p-edit": () => { Pl.pv.edit = !Pl.pv.edit; render(); scrollTo(0, 0); },
  "p-set-status": ({ v }) => St.editPalette(curPal().id, (p) => { p.status = v; }),
  "p-photo": ({ id }) => addPhotos(id),
  "p-photo-x": ({ id }) => { const i = curShot(); undoable("Photo removed", () => St.editPalette(id, (p) => p.photos.splice(i, 1))); },
  "p-cover": ({ id }) => { const i = curShot(); St.editPalette(id, (p) => p.photos.unshift(...p.photos.splice(i, 1))); $(".big").scrollLeft = 0; toast("Cover photo set"); },
  "p-copy": ({ id }) => { const { id: _, created, updated, ...rest } = structuredClone(S().palettes[id]); const p = St.newPalette({ ...rest, name: `${rest.name || "Untitled palette"} copy`, photos: [], status: "planned", sections: rest.sections.map((s) => ({ ...s, id: St.uid(), steps: s.steps.map(({ done, ...x }) => ({ ...x, id: St.uid() })) })) }); go(`#/palette/${p.id}`); toast("Copied. Add a photo of the new one."); },
  "p-del": ({ id }) => { const n = S().palettes[id].name || "Palette"; undoable(`${n} deleted`, () => { delete S().palettes[id]; Pl.pv.edit = false; St.save(true); }); go("#/palettes"); },
  "p-wish": ({ id }) => { const m = St.palettePaints(S().palettes[id]).filter((x) => !St.mine(x).own && !St.mine(x).wish && !C.paint(x).gone); m.forEach((x) => St.setPaint(x, { wish: true }, true)); St.save(); toast(`${plural(m.length, "paint")} added to your wishlist`); },
  "p-reset": ({ id }) => St.editPalette(id, (p) => St.paletteSteps(p).forEach((s) => delete s.done)),
  "p-share": async ({ id }) => { const p = S().palettes[id]; toast("Making the picture…"); try { await hand(await Pl.shareCard(p), `${(p.name || "palette").replace(/[^\w-]+/g, "-").toLowerCase()}.png`, p.name); } catch (e) { console.error(e); toast("The picture couldn't be made. Try again with a smaller photo."); } },
  "pick-photo": async ({ id }) => { const p = S().palettes[id], u = await St.photoURL(p.photos[curShot()] || p.photos[0]); if (u) T.photoPicker(u, { pal: id }); else toast("That photo is missing from this device."); },
  "add-paints": ({ id, sec }) => Pl.paintSheet(id, sec),
  "pk-own": ({ v }, e, b) => { Pl.pk.own = !!v; b.parentNode.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); redo("#pkl", Pl.pkList()); },
  "pk-add": ({ id }, e, b) => { const p = C.paint(id); St.addStep(Pl.pk.pal, Pl.pk.sec, p); const rt = $(".rt", b); if (!$(".flag", rt)) rt.insertAdjacentHTML("beforeend", `<b class="flag ok">Added</b>`); toast(`${p.n} added`); },
  "sec-add": ({ id }) => Pl.sectionSheet(S().palettes[id]),
  "sec-new": ({ id, v }) => addSection(id, v),
  "sec-x": ({ sec }) => undoable("Part removed", () => St.editPalette(curPal().id, (p) => { p.sections = p.sections.filter((s) => s.id !== sec); })),
  "sec-up": ({ sec }) => St.editPalette(curPal().id, (p) => { const i = p.sections.findIndex((s) => s.id === sec); if (i > 0) p.sections.splice(i - 1, 0, ...p.sections.splice(i, 1)); }),
  "step-done": ({ sec, id }) => St.editPalette(curPal().id, (p) => { const s = secOf(p, sec).steps.find((x) => x.id === id); if (s.done) delete s.done; else s.done = true; }),
  "step-up": ({ sec, id }) => St.editPalette(curPal().id, (p) => { const l = secOf(p, sec).steps, i = l.findIndex((x) => x.id === id); if (i > 0) l.splice(i - 1, 0, ...l.splice(i, 1)); }),
  "step-x": ({ sec, id }) => undoable("Paint removed", () => St.editPalette(curPal().id, (p) => { const s = secOf(p, sec); s.steps = s.steps.filter((x) => x.id !== id); })),
  zoom: async ({ ph }, e, b) => { const id = b.dataset.zoom || ph, u = await St.photoURL(id); if (!u) return; const l = $("#light"); l.innerHTML = `<button class="ib" aria-label="Close photo">${icon("x")}</button><img src="${u}" alt="">`; l.onclick = () => l.close(); l.showModal(); },
  // tools
  "match-photo": async () => { const [f] = await pick("#file"); if (!f) return; const u = URL.createObjectURL(f); try { await T.photoPicker(u); } catch { toast("That file isn't a photo this browser can open."); } },
  "match-use": () => { T.mt.h = T.ph.h; closeSheet(); render(); },
  "m-kind": ({ v }) => { T.mt.kind = v; render(); },
  "ph-kind": ({ v }, e, b) => { T.ph.kind = v; b.parentNode.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); T.setPick(T.ph.h); },
  "ph-main": ({ v }) => { $("#phDot").hidden = true; T.setPick(v); if (!$("#phList")) toast(`${v} picked`); },
  "ph-add": ({ id }) => { const p = C.paint(id); St.addStep(T.ph.pal, T.ph.sec, p); toast(`${p.n} added to ${secOf(S().palettes[T.ph.pal], T.ph.sec)?.name || "the palette"}`); },
  "mx-add": () => T.mixSheet(),
  "mx-pick": ({ id }) => { const x = T.mx.parts.find((p) => p.id === id); if (x) x.n++; else T.mx.parts.push({ id, n: 1 }); closeSheet(); render(); },
  "mx-more": ({ v }) => { T.mx.parts[v].n++; render(); },
  "mx-less": ({ v }) => { if (--T.mx.parts[v].n < 1) T.mx.parts.splice(v, 1); render(); },
  "mx-save": () => { const ps = T.mx.parts.map((x) => ({ ...x, p: C.paint(x.id) })), id = "my-" + St.uid(); S().custom[id] = { id, n: ps.map((x) => x.p.n).join(" + ").slice(0, 80), b: "My mixes", r: "", t: "standard", h: mixOf(ps), pot: "pot" }; St.setPaint(id, { own: true, note: ps.map((x) => `${x.n} ${x.n > 1 ? "parts" : "part"} ${x.p.n} (${x.p.b})`).join("\n") }); go(`#/paint/${id}`); toast("Mix saved to your paints"); },
  primer: ({ v }) => { S().set.primer = v; document.documentElement.dataset.primer = v; bar(); St.save(); },
  backup: async () => { try { await hand(await St.backupBlob(), `painting-plastic-backup-${St.today()}.json`, "Painting Plastic backup"); } catch { toast("The backup couldn't be made on this device."); } },
  restore: async () => {
    const [f] = await pick("#backupFile"); if (!f) return;
    const text = await f.text(); let j; try { j = St.readBackup(text); } catch (e) { return toast(e.message); }
    pending = text;
    openSheet(`<h2 id="sheetT">Restore this backup?</h2><p>It has ${plural(Object.values(j.state.paints).filter((p) => p.own).length, "paint")} and ${plural(Object.keys(j.state.palettes).length, "palette")}, saved ${esc(new Date(j.saved).toLocaleDateString())}. It replaces everything in the app on this device.</p><div class="btns"><button class="btn pri" data-act="restore-go">Restore backup</button><button class="btn" data-act="close-sheet">Cancel</button></div>`);
  },
  "import-pick": async () => {
    const [f] = await pick("#csvFile"); if (!f) return;
    try { Im.load(await f.arrayBuffer(), f.name); } catch (e) { return toast(e.message); }
    render(); scrollTo(0, 0);
  },
  "import-go": () => { const s = St.snapshot(), n = Im.apply(); go("#/paints"); toast(`${plural(n, "paint")} added`, () => St.rollback(s)); },
  "restore-go": async () => { closeSheet(); try { await St.restore(pending); document.documentElement.dataset.primer = S().set.primer || "auto"; bar(); toast("Backup restored"); } catch { toast("The backup couldn't be restored. Your current paints are unchanged."); } pending = null; },
};
let pending = null;
const mixOf = (ps) => mixPaint(ps.map((x) => ({ h: x.p.h, parts: x.n })));
function addSection(id, name) { closeSheet(); const sec = { id: St.uid(), name, steps: [] }; St.editPalette(id, (p) => p.sections.push(sec)); Pl.paintSheet(id, sec.id); }

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (b) { act[b.dataset.act]?.(b.dataset, e, b); return; }
  const a = e.target.closest("a[href^='#']");
  if (a && !e.ctrlKey && !e.metaKey) {
    if (a.getAttribute("href") === "#main") { e.preventDefault(); main.focus(); return; }
    if (a.hasAttribute("data-replace")) { e.preventDefault(); location.replace(a.href); } else { if (a.closest("#tabs")) spots.delete(a.getAttribute("href").replace(/^#\/?/, "")); depth++; }
  }
  if (e.target === $("#sheet")) closeSheet();
});
document.addEventListener("input", (e) => {
  const t = e.target, d = t.dataset;
  if (t.id === "q") return onSearch(t.value);
  if (t.id === "pkq") { Pl.pk.q = t.value; return redo("#pkl", Pl.pkList()); }
  if (t.id === "mxq") return redo("#mxl", T.mixList(t.value));
  if (t.id === "mCol") { T.mt.h = t.value.toUpperCase(); const s = $("#mSw"); s.style.background = T.mt.h; s.textContent = T.mt.h; return redo("#mList", T.matchList()); }
  if (d.in === "paint-note") return St.setPaint(d.id, { note: t.value }, true);
  const p = curPal(); if (!p || !d.in) return;
  if (d.in === "p-name") p.name = t.value; else if (d.in === "p-kit") p.kit = t.value; else if (d.in === "p-notes") p.notes = t.value;
  else if (d.in === "sec-name") secOf(p, d.sec).name = t.value;
  else if (d.in === "step-note") { const s = secOf(p, d.sec).steps.find((x) => x.id === d.id); if (t.value) s.note = t.value; else delete s.note; }
  p.updated = Date.now(); St.save(true);
});
document.addEventListener("change", (e) => {
  const t = e.target, k = t.dataset.ch;
  if (k === "im-pick") Im.im.found[t.dataset.i].pick = t.value;
  if (k === "im-keep") Im.im.keep = t.checked;
  if (k === "im-pick" || k === "im-keep") { $("#imGo").textContent = Im.label(); $("#imGo").disabled = !Im.anyNew(); }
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
  if (e.target.id === "customForm") {
    const id = e.target.dataset.id || "my-" + St.uid(), n = f.get("n").trim(); if (!n) return;
    S().custom[id] = { id, n, b: f.get("b").trim() || "My paints", r: f.get("r").trim(), t: f.get("t"), h: f.get("h").toUpperCase(), pot: "dropper" };
    if (e.target.dataset.id) St.save(true); else St.setPaint(id, { own: true }, true);
    go(`#/paint/${id}`); toast(`${n} saved`);
  }
});
const bar = () => $("meta[name=theme-color]").setAttribute("content", getComputedStyle(document.documentElement).getPropertyValue("--ground").trim());
matchMedia("(prefers-color-scheme:dark)").addEventListener("change", bar);

bar();
C.loadCatalog().then((ok) => { render(); if (!ok) toast("Some paint lists didn't load. Reopen the app when you're online."); St.sweepPhotos().catch(() => {}); });
if ("serviceWorker" in navigator && !["localhost", "127.0.0.1"].includes(location.hostname)) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch((e) => console.warn("offline mode unavailable", e)));
