// Starts the app, picks the screen for the address, and handles every tap.
import * as St from "./store.js";
import { openPhoto } from "./photo.js";
import * as C from "./catalog.js";
import * as Pn from "./paints.js";
import * as Pl from "./palettes.js";
import * as Gd from "./guides.js";
import * as Md from "./models.js";
import * as Bo from "./boxes.js";
import { cleanLink, readModels, siteOf, titleFrom } from "./guidetext.js";
import * as T from "./tools.js";
import * as Im from "./importer.js";
import * as Sy from "./sync.js";
import * as Sc from "./schemes.js";
import * as Sw from "./swipe.js";
import * as Sn from "./scan.js";
import * as Bx from "./sets.js";
import * as Sh from "./shop.js";
import * as Tm from "./timer.js";
import * as Sp from "./spin.js";
import * as Tt from "./stats.js";
import * as Bk from "./book.js";
import * as Sr from "./share.js";
import * as Fg from "./forge.js";
import * as Cp from "./pickpaint.js";
import * as Bn from "./bench.js";
import * as Ar from "./armies.js";
import * as Rc from "./record.js";
import * as Yr from "./year.js";
import * as Rk from "./racks.js";
import * as Ro from "./roll.js";
import * as Ga from "./gallery.js";
import * as Gm from "./games.js";
import * as Kt from "./kit.js";
import * as Mo from "./mood.js";
import * as Pr from "./print.js";
import * as Fm from "./film.js";
import * as Se from "./session.js";
import * as Nw from "./news.js";
import * as Ey from "./eye.js";
import * as Fi from "./find.js";
import { deltaE, ink, mixPaint, shade, tint } from "./color.js";
import { app, $, icon, fillPhotos, toast, openSheet, closeSheet, esc, plural } from "./ui.js";

const S = St.S, main = $("#main");
const TABS = [["", "Home", "home"], ["paints", "Inventory", "shelf"], ["tools", "Tools", "tools"], ["palettes", "Palettes", "palettes"], ["catalog", "Catalog", "catalog"]];
const OWNER = { "": "", settings: "", import: "", paints: "paints", paint: "paints", new: "paints", models: "paints", model: "paints", "new-model": "paints", boxes: "paints", box: "paints", "new-box": "paints", guides: "tools", guide: "tools", "new-guide": "tools", palettes: "palettes", palette: "palettes", catalog: "catalog", brand: "catalog", tools: "tools", schemes: "tools", scheme: "tools", scan: "paints", sets: "catalog", brands: "catalog", shop: "paints", book: "tools", r: "tools", tests: "tools", test: "tools", t: "tools", games: "tools", kit: "tools", eye: "tools", session: "tools", try: "tools", mood: "tools", lids: "tools", card: "palettes", bench: "palettes", armies: "paints", army: "paints", record: "tools", journal: "tools", year: "tools", racks: "tools", roll: "tools", cabinet: "tools", compare: "paints", values: "tools" };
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
    case "tests": return Fg.gallery();
    case "test": return Fg.screen(b);
    case "t": return Fg.shared();
    case "games": return Gm.screen();
    case "kit": return Kt.screen();
    case "try": Nw.seen(); return Nw.screen();
    case "session": return Se.screen();
    case "eye": return Ey.screen();
    case "mood": return Mo.screen();
    case "lids": return Pr.lids();
    case "card": return Pr.card(b);
    case "bench": return Bn.screen(b);
    case "armies": return Ar.list();
    case "army": return Ar.army(b || "");
    case "record": return Rc.screen();
    case "journal": return Rc.journal();
    case "year": return Yr.screen(b);
    case "racks": return Rk.screen(b);
    case "roll": return Ro.screen();
    case "cabinet": return Ga.cabinet();
    case "compare": return Ga.compare(b);
    case "values": return Ga.values(b);
    case "tools": return ({ values: Ga.values, match: T.match, mix: T.mixer, wheel: T.wheel, twins: T.twins, range: T.coverage, new: T.news, stats: Tt.stats, pots: Tt.pots }[b] || T.tools)();
    case "models": return Md.list();
    case "model": return Md.model(b);
    case "new-model": return Md.form();
    case "boxes": return Bo.list();
    case "box": return Bo.box(b);
    case "new-box": return Bo.form();
    case "guides": return Gd.gallery();
    case "guide": return Gd.guide(b);
    case "new-guide": return Gd.form();
    case "scan": return Sn.screen();
    case "sets": return Bx.screen(b);
    case "brands": return Pn.moreBrands();
    case "shop": return Sh.screen();
    case "book": return Bk.screen(b);
    case "r": return Bk.shared();
    case "import": return Im.screen();
    case "settings": return T.settings();
    default: return Pn.home();
  }
}

const SIZE = "painting-plastic-text"; // how big this device likes its text
let shown = null, depth = 0;
const spots = new Map();
function render() {
  const r = route(), key = r.join("/"), moved = key !== shown, q = $("#q");
  const typing = !moved && q && document.activeElement === q ? q.value : null;
  const y = scrollY, bigX = moved ? 0 : $(".big")?.scrollLeft || 0;
  if (moved && (r[0] === "model" || r[0] === "palette")) St.opened(r[1]);
  if (moved) Nw.visit(r.join("/"));
  C.dress();
  main.innerHTML = screen(r);
  document.body.classList.toggle("full", ["bench", "year"].includes(r[0]));
  $("#tabs").innerHTML = `<button data-act="find" class="tfind">${icon("search")}<span>Search</span><kbd>/</kbd></button>` + TABS.map(([k, l, i]) => `<a href="#/${k}" ${OWNER[r[0]] === k ? "aria-current=page" : ""}>${icon(i)}<span>${l}</span></a>`).join("");
  document.title = (r[0] && $("h1", main)?.textContent ? $("h1", main).textContent + " | " : "") + "Painting Plastic";
  fillPhotos(main); Sp.mount(main); Tm.bar(); rail(); wear(r[0] === "paint" ? C.pageColor(C.paint(r[1])) || C.paint(r[1]).h || "" : ""); ready(r);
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
  Fg.fill(main); Rc.scrollCal();
  if (r[0] === "test") Fg.mount(r[1]);
  if (r[0] === "mood") Mo.mount();
  if (r[0] === "tests") Fg.demos();
  if (r[0] === "t") Fg.open(r[1] || "");
  if (r[0] === "bench") Bn.mount();
  if (r[0] === "year") Yr.mount();
  if (r[0] === "values" || (r[0] === "tools" && r[1] === "values")) Ga.mountValues(r[1] === "values" ? "" : r[1]);
  if (r[0] === "scheme") Sc.mount(r[1]);
  if (r[0] === "scan") Sn.start(scanned);
  const again = (f) => f.then(() => { if (route()[0] === r[0]) render(); }).catch(() => toast("That list didn't load. Try again when you're online."));
  if (r[0] === "sets" && !Bx.st.all) again(Bx.load());
  if (r[0] === "shop" && !Sh.sh.carts) again(C.data("carts").then((c) => { Sh.sh.carts = c; }));
  if (r[0] === "book" && r.join("/") !== shown) Bk.load(() => { if (route()[0] === "book") { if (route()[1]) render(); else redo("#list", Bk.list()); } });
  if (r[0] === "r") Bk.open(r[1] || "", () => { if (route()[0] === "r") render(); });
  main.classList.toggle("turns", r[0] === "paint");
  if (r[0] === "paint") for (const d of [1, -1]) { const p = C.paint(beside(d) || ""); if (p.i) new Image().src = `catalog/img/${p.id}.webp`; }
}
addEventListener("keydown", (e) => {
  if (Fi.key(e) || ($("dialog[open]") ? false : Bn.key(e) || Yr.key(e))) return;
  const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (dir && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !$("dialog[open]") && !e.target.closest?.("input,textarea,select") && beside(dir)) { e.preventDefault(); turnTo(dir); }
});
addEventListener("hashchange", () => {
  Sw.arrive(); closeSheet(); if ($("#light").open) $("#light").close();
  const r = route();
  if (shown?.startsWith("scheme/") && r.join("/") !== shown) Sc.leave();
  if (!["import", "paint"].includes(r[0])) Im.clear();
  if (r.join("/") !== editing) Pl.pv.edit = false;
  if (r[0] !== "scan") Sn.stop();
  if (r[0] !== "bench") Bn.stop();
  if (r[0] !== "racks") Rk.rk.hold = null;
  if (r[0] === "shop") Object.assign(Sh.sh, { low: r[1] === "low", off: new Set() });
  if (r[0] !== "model") Md.mv.edit = false;
  if (r[0] !== "box") Bo.bv.edit = false;
  if (r[0] !== "new-box") Bo.reset();
  if (r[0] !== "new-guide") Gd.resetNew();
  if (r[0] === "brand" && r[1] !== lastBrand) { Object.assign(Pn.cat, { q: "", range: "" }); lastBrand = r[1]; }
  if (r[0] === "paints" && !shown?.startsWith("paint")) Object.assign(Pn.view, { q: "", brand: "", type: "", fam: "" });
  glide(render);
});
let lastBrand = "", editing = "";
const startEdit = (path) => { editing = path; Pl.pv.edit = true; go("#/" + path); };
history.scrollRestoration = "manual";
addEventListener("scroll", () => { if (shown === route().join("/")) spots.set(shown, scrollY); }, { passive: true });
// Moving between screens: a quick fade, and the picture you tapped grows into the one on the next page. Going back shrinks it again.
let tapped = null;
const HERO = ".phero .pot, .big .shot, .nophoto, .abadge, .fgstage", MEDIA = ".pot, .shot, .badge, .fic";
const inView = (e) => { const r = e?.getBoundingClientRect(); return r && r.width > 8 && r.bottom > 40 && r.top < innerHeight - 60 ? e : null; };
function glide(draw) {
  const to = route().join("/"), was = shown; if (!document.startViewTransition || document.hidden || was === null || to === was || matchMedia("(prefers-reduced-motion:reduce)").matches) { tapped = null; return draw(); }
  const a = inView(tapped) || inView($(HERO, main)); tapped = null; if (a) a.style.viewTransitionName = "hero";
  let b = null; const t = document.startViewTransition(() => {
    if (a) a.style.viewTransitionName = ""; if (shown !== to) draw(); if (!a) return;
    b = inView($(HERO, main)) || inView([...main.querySelectorAll("a[href]")].find((x) => { try { return decodeURIComponent(x.getAttribute("href")) === "#/" + was; } catch { return false; } })?.querySelector(MEDIA)); if (b) b.style.viewTransitionName = "hero";
  });
  t.ready.catch(() => {}); t.updateCallbackDone.catch(() => {}); t.finished.catch(() => {}).then(() => { if (b) b.style.viewTransitionName = ""; });
}
const go = (h) => { spots.delete(h.replace(/^#\/?/, "")); depth++; location.hash = h; };
St.onChange(render);
let cheering = 0;
St.onChange(() => { clearTimeout(cheering); cheering = setTimeout(() => { const r = Rc.cheer(); if (r) Rc.award(r); }, 700); });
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
  else if (r[0] === "sets") { Bx.st.q = q; $("#list").innerHTML = Bx.list(); }
  else if (r[0] === "book") { Bk.bk.q = q; $("#list").innerHTML = Bk.list(); }
  else if (r[0] === "guides") { Gd.gv.q = q; $("#list").innerHTML = Gd.galleryList(); }
  else if (r[0] === "boxes") { Bo.bv.q = q; $("#list").innerHTML = Bo.shelf(); }
  else if (r[0] === "models") { Md.mv.q = q; $("#list").innerHTML = Md.modelsList(); }
  else { const t = q.trim(); $("#results").innerHTML = t.length > 1 ? Pn.results(t) : ""; $("#rest").hidden = t.length > 1; }
  fillPhotos(main);
}

// ---------- files ----------
// On a computer the file window hides HEIC and RAW unless they're named. Phones already offer every photo, and an iPhone turns HEIC into JPG only when it isn't named.
if (matchMedia("(pointer:fine)").matches && !/iPhone|iPad/.test(navigator.userAgent)) for (const f of ["#file", "#files"]) $(f).accept = "image/*,.heic,.heif,.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2";
let picking = false; // the camera or photo list is open over the app
const pick = (id) => new Promise((ok) => { const f = $(id); f.value = ""; picking = true; f.onchange = () => { picking = false; ok([...f.files]); }; f.oncancel = () => { picking = false; }; f.click(); });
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
  qty: ({ id, by }) => { St.setPaint(id, { qty: Math.min(99, St.bottles(id) + +by) }); $(`[data-act=qty][data-by="${by}"]:not([disabled])`)?.focus({ preventScroll: true }); },
  opened: ({ id }) => St.setPaint(id, { opened: Tm.local(Date.now()), checked: null }),
  rate: ({ id, v }) => { St.setPaint(id, { rate: St.mine(id).rate === +v ? null : +v }); $(`[data-act=rate][data-v="${v}"]`)?.focus({ preventScroll: true }); },
  swatch: async ({ id }) => { const [f] = await pick("#file"); if (!f) return; try { const ph = await St.addPhoto(f, 900); St.setPaint(id, { sw: ph, sh: null }); await swatchPick(id); } catch (e) { toast(e.message); } },
  "swatch-pick": ({ id }) => swatchPick(id),
  "swatch-use": ({ id }) => { closeSheet(); St.setPaint(id, { sh: T.ph.h }); toast("The app matches with your color now"); },
  "swatch-x": ({ id }) => undoable("Swatch removed", () => St.setPaint(id, { sw: null, sh: null })),
  "pot-good": ({ id }) => undoable(`${C.paint(id).n} is good for another while`, () => St.setPaint(id, { checked: Tm.local(Date.now()) })),
  "pot-dry": ({ id }) => { const n = C.paint(id).n, more = St.bottles(id) > 1; undoable(more ? `One ${n} removed, you have ${St.bottles(id) - 1} left` : `${n} moved to your wishlist`, () => St.useUp(id)); },
  // scanning
  "scan-add": ({ id }) => { St.setPaint(id, { own: true }, true); Sn.refresh(); toast(`${C.paint(id).n} added`); },
  "scan-more": ({ id }) => { St.setPaint(id, { qty: St.bottles(id) + 1 }, true); Sn.refresh(); toast(`You have ${St.bottles(id)} of ${C.paint(id).n}`); },
  "scan-wish": ({ id }) => { St.setPaint(id, { wish: true }, true); Sn.refresh(); toast("Added to your wishlist"); },
  "scan-teach": ({ code }) => Sn.teach(code),
  "scan-is": async ({ code, id }) => { closeSheet(); S().codes[code] = id; if (Sn.sc.auto && !St.mine(id).own) St.setPaint(id, { own: true }, true); else St.save(true); await Sn.found(code); Sn.refresh(); },
  "scan-photo": async () => { const [f] = await pick("#file"); if (!f) return; toast("Reading the barcode…"); try { const c = await Sn.readPhoto(f); if (!c) return toast("No barcode was found in that photo. Get closer, with the bars sharp."); $("#toast").classList.remove("on"); await scanned(c); } catch (e) { toast(e.message); } },
  // boxed sets
  "set-brand": ({ v }) => { Bx.st.b = v; render(); },
  "set-add": ({ k }) => { const x = Bx.find(k), need = x.ids.filter((i) => !St.mine(i).own); undoable(`${plural(need.length, "paint")} added to your inventory`, () => { need.forEach((i) => St.setPaint(i, { own: true }, true)); St.save(); }); },
  "set-again": ({ k }) => { const x = Bx.find(k); undoable(`One of each added, ${plural(x.ids.length, "bottle")} in all`, () => { x.ids.forEach((i) => St.setPaint(i, St.mine(i).own ? { qty: St.bottles(i) + 1 } : { own: true }, true)); St.save(); }); },
  "set-wish": ({ k }) => { const x = Bx.find(k); undoable("Added to your wishlist", () => { x.ids.filter((i) => !St.mine(i).own).forEach((i) => St.setPaint(i, { wish: true }, true)); St.save(); }); },
  "sh-host": ({ v }) => { Sh.sh.host = v; Sh.sh.off = new Set(); render(); },
  // painting time
  "t-start": ({ id }) => { const r = S().run; if (r && r.id !== id) { const n = St.timed(r.id)?.name || "the last one"; St.startClock(id); toast(`Saved the time on ${n}, now timing this`); } else St.startClock(id); },
  "t-stop": () => { const m = Math.round((Date.now() - S().run.t) / 60000); if (m > 360) return Tm.forgot(m); const got = St.stopClock(); toast(got ? `${Tm.long(got)} added` : "Less than a minute, so nothing was added"); },
  "t-drop": () => { closeSheet(); St.stopClock(0); },
  "t-add": ({ id }) => Tm.addSheet(id), "t-log": ({ id }) => Tm.logSheet(id),
  "t-x": ({ id, log }) => { closeSheet(); undoable("Session removed", () => { const x = St.timed(id); x.log = x.log.filter((l) => l.id !== log); St.save(); }); },
  "see-unused": () => { Object.assign(Pn.view, { by: "unused", brand: "", q: "" }); go("#/paints"); },
  // turntable, step photos
  spin: ({ id }) => openSheet(`<h2 id="sheetT">Make a 360° view</h2><p>Stand the model on something that turns, like a lazy Susan or a jar lid. Keep the phone still.</p><ul class="lead tips"><li><strong>Video:</strong> film one slow, full turn. About ten seconds is best.</li><li><strong>Photos:</strong> take 12 to 36 all the way round, in order.</li></ul><p id="spinSay" role="status" class="lead"></p><div class="btns"><button class="btn pri" data-act="spin-pick" data-id="${id}" data-v="video">Choose a video</button><button class="btn" data-act="spin-pick" data-id="${id}" data-v="photos">Choose photos</button>${St.timed(id).spin ? `<button class="btn bad" data-act="spin-x" data-id="${id}">Remove the 360° view</button>` : ""}</div>`),
  "spin-pick": async ({ id, v }) => {
    const fs = await pick(v === "video" ? "#video" : "#files"); if (!fs.length) return;
    const say = (t) => { const e = $("#spinSay"); if (e) e.textContent = t; };
    try { say("Opening…"); const { blob, ...s } = await Sp.build(fs, (i, n) => say(`Frame ${i} of ${n}`)); const x = St.timed(id); if (!x) return; x.spin = { ph: await St.addBlob(blob), ...s }; x.updated = Date.now(); closeSheet(); St.save(); toast("Drag the picture to turn it"); $(".spin")?.scrollIntoView({ block: "center" }); }
    catch (e) { say(e.message || "That couldn't be turned into a 360° view."); }
  },
  "spin-x": ({ id }) => { closeSheet(); undoable("360° view removed", () => { delete St.timed(id).spin; St.save(); }); },
  "step-photo": async ({ rec, sec, id }) => { const [f] = await pick("#file"); if (!f) return; toast("Adding photo…"); try { const ph = await St.addPhoto(f, 1200); St.editPalette(rec, (p) => { const s = secOf(p, sec)?.steps.find((x) => x.id === id); if (s) s.ph = ph; }); toast("Step photo added"); } catch (e) { toast(e.message || "That photo couldn't be saved."); } },
  "step-photo-x": ({ rec, sec, id }) => undoable("Step photo removed", () => St.editPalette(rec, (p) => { delete secOf(p, sec).steps.find((x) => x.id === id).ph; })),
  // sharing
  "p-send": ({ id }) => Bk.shareSheet(S().palettes[id]),
  "p-link": async ({ id }) => {
    const p = S().palettes[id], url = Sr.linkFor(await Sr.pack(p, C.paint)); closeSheet();
    try { if (navigator.share && matchMedia("(pointer:coarse)").matches) await navigator.share({ title: p.name || "Paint recipe", url }); else { await navigator.clipboard.writeText(url); toast("Link copied"); } } catch (e) { if (e.name !== "AbortError") toast("The link couldn't be shared from this browser."); }
  },
  "p-submit": ({ id }) => { const p = S().palettes[id], no = Sr.problems(p, (x) => !x.startsWith("my-") && !C.paint(x).gone); if (no.length) return toast(no[0]); const u = Sr.submitURL(Sr.toText(p, C.paint)); if (u.length > 7500) return toast("This recipe is too long to send in. Shorten its notes first."); closeSheet(); open(u, "_blank", "noopener"); },
  "bk-save": ({ id }) => { const p = Bk.keep(id); if (p) { go(`#/palette/${p.id}`); toast("Saved to your palettes"); } },
  "bk-guide": ({ id }) => { const g = Bk.keep(id, true); if (g) { go(`#/guide/${g.id}`); toast("Saved to your guides"); } },
  "export-csv": async ({ v }) => { closeSheet(); const ps = C.all().filter((p) => (v === "all" ? St.mine(p.id).own || St.mine(p.id).wish : St.mine(p.id)[v])).sort((a, b) => a.b.localeCompare(b.b) || a.r.localeCompare(b.r) || C.byName(a, b)); if (!ps.length) return toast("There are no paints to export yet."); await hand(new Blob([Sh.csv(ps)], { type: "text/csv" }), `my-paints-${Tm.local(Date.now())}.csv`, "My paints"); },
  // color wheel
  "wh-base": ({ id }) => { T.wh.id = id; render(); $(`circle[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); },
  "wh-how": ({ v }) => { T.wh.how = v; render(); },
  "wh-use": () => { const ps = [C.paint(T.wh.id), ...T.harmonize().map((x) => x.p)].filter(Boolean), names = ["Armour", "Cloth", "Trim", "Details"]; const p = St.newPalette({ status: "planned", sections: ps.map((x, i) => ({ id: St.uid(), name: names[i] || "Details", steps: [{ id: St.uid(), p: x.id, role: "Base" }] })) }); startEdit(`palette/${p.id}`); },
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
  "v-fam": ({ v }) => { Pn.view.fam = Pn.view.fam === v ? "" : v; render(); }, "v-type": () => { Pn.view.type = ""; render(); },
  kw: ({ k, v }) => { Object.assign(Pn.view, { q: "", brand: "", type: "", fam: "", [k]: v }); go("#/paints"); },
  "v-lay": ({ v }) => { Pn.view.lay = v; render(); }, "c-lay": ({ v }) => { Pn.cat.lay = v; render(); },
  "share-list": ({ v }) => openSheet(`<h2 id="sheetT">Share this list</h2><ul class="rows opts"><li class="row"><button class="rmain" data-act="share-text" data-v="${v}">${icon("share")}<span class="rt"><strong>Send as text</strong><small>For a message to a friend or a shop.</small></span></button></li><li class="row"><button class="rmain" data-act="export-csv" data-v="${v}">${icon("list")}<span class="rt"><strong>Save as a spreadsheet</strong><small>With counts, dates and notes. Opens in Excel or Google Sheets.</small></span></button></li></ul>`),
  "share-text": async ({ v }) => {
    closeSheet();
    const ps = C.all().filter((p) => St.mine(p.id)[v]), t = Sh.plainList(ps, v === "low" ? "Paints to restock" : v === "own" ? "My paints" : "Paint wishlist");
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
  "p-share": async ({ id }) => { closeSheet(); const p = S().palettes[id]; toast("Making the picture…"); try { await hand(await Pl.shareCard(p), `${(p.name || "palette").replace(/[^\w-]+/g, "-").toLowerCase()}.png`, p.name); } catch (e) { console.error(e); toast("The picture couldn't be made. Try again with a smaller photo."); } },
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
  look: ({ v }) => { S().set.look = v; prime(); St.save(); },
  backup: async () => { try { await hand(await St.backupBlob(), `painting-plastic-backup-${St.today()}.json`, "Painting Plastic backup"); } catch { toast("The backup couldn't be made on this device."); } },
  restore: async () => {
    const [f] = await pick("#backupFile"); if (!f) return;
    const text = await f.text(); let j; try { j = St.readBackup(text); } catch (e) { return toast(e.message); }
    pending = text;
    openSheet(`<h2 id="sheetT">Restore this backup?</h2><p>It has ${plural(Object.values(j.state.paints).filter((p) => p.own).length, "paint")}, ${plural(Object.keys(j.state.models || {}).length, "model entry", "model entries")}, ${plural(Object.keys(j.state.guides || {}).length, "guide")}, ${plural(Object.keys(j.state.palettes).length, "palette")} and ${plural(Object.keys(j.state.tests || {}).length, "test model")}, saved ${esc(new Date(j.saved).toLocaleDateString())}. It replaces everything in the app on this device${Sy.account() ? ", and on the devices it syncs with" : ""}.</p><div class="btns"><button class="btn pri" data-act="restore-go">Restore backup</button><button class="btn" data-act="close-sheet">Cancel</button></div>`);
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
  // unopened boxes
  "b-edit": () => { Bo.bv.edit = !Bo.bv.edit; render(); scrollTo(0, 0); },
  "b-qty": ({ id, by }) => { St.editBox(id, (b) => { b.qty = Math.min(99, Math.max(1, b.qty + +by)); }); $(`[data-act=b-qty][data-by="${by}"]:not([disabled])`)?.focus({ preventScroll: true }); },
  "b-del": ({ id }) => { const n = S().boxes[id].name || "Box"; undoable(`${n} removed`, () => { delete S().boxes[id]; St.save(true); }); go("#/boxes"); },
  "b-pic": ({ id }) => Bo.pictureSheet(id),
  "b-pick": ({ u }) => Bo.choose({ u }),
  "b-none": () => Bo.choose(null),
  "b-all": () => Bo.showAll(),
  "b-again": () => Bo.unown(),
  "b-file": async () => { const [f] = await pick("#file"); if (f) await Bo.take(f); },
  "b-paste": () => Bo.paste(),
  "b-open": ({ id }) => Bo.openSheetFor(id),
  // schemes
  "sc-new": async () => { const [f] = await pick("#file"); if (!f) return; toast("Adding photo…"); try { go(`#/scheme/${await Sc.create(await St.addPhoto(f))}`); $("#toast").classList.remove("on"); } catch (e) { toast(e.message || "That photo couldn't be saved."); } },
  "sc-from": async ({ id }) => { const m = S().models[id]; go(`#/scheme/${await Sc.create(m.photos[curShot()] || m.photos[0], m.name)}`); },
  "sc-paints": ({ id }) => Sc.paintSheet(id), "sc-fx": ({ id }) => Sc.fxSheet(id), "sc-dir": ({ id, v }) => Sc.setDir(id, v),
  "sc-hand": ({ id }) => Sc.openHand(id), "sc-handoff": () => Sc.closeHand(), "sc-brush": ({ v }) => Sc.setBrush(v), "sc-where": ({ v }) => Sc.setWhere(v), "sc-unhand": () => Sc.undoHand(),
  "sc-own": ({ v }, e, b) => { Sc.pick.own = !!v; b.parentNode.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); redo("#scl", Sc.paintList()); },
  "sc-load": ({ id }) => Sc.load(id), "sc-putdown": () => Sc.putDown(), "sc-hold": ({ v }) => { closeSheet(); Sc.holdCov(v); }, "sc-again": () => Sc.again(),
  "sc-area": ({ id }) => Sc.select(id), "sc-start": () => Sc.startArea(), "sc-whole": () => { Sc.startArea("Whole model"); Sc.whole(); }, "sc-edit": () => Sc.editArea(), "sc-drop": () => Sc.dropArea(),
  "sc-tool": ({ v }) => Sc.tool(v), "sc-side": ({ v }) => Sc.side(v), "sc-drag": ({ v }) => Sc.setDrag(v), "sc-every": () => Sc.showAll(), "sc-step": ({ v }) => Sc.step(+v), "sc-back": () => Sc.undoEdit(), "sc-all": () => Sc.whole(), "sc-done": () => Sc.finishEdit(), "sc-zoom": ({ v }) => Sc.zoom(+v),
  "sc-cov": ({ id, v }) => { closeSheet(); Sc.coatCov(id, v); }, "sc-hide": ({ id }) => Sc.coatHide(id), "sc-x": ({ id }) => Sc.coatDrop(id), "sc-up": ({ id }) => Sc.coatDown(id),
  "sc-share": async () => { const s = Sc.current(); if (s) await hand(await Sc.picture(), `${(s.name || "color-scheme").replace(/[^\w-]+/g, "-").toLowerCase()}.jpg`, s.name); },
  "sc-palette": async () => { const p = await Sc.toPalette(); go(`#/palette/${p.id}`); toast("Palette made from this scheme"); },
  "sc-copy": async () => { await Sc.leave(); const id = Sc.copyOf(route()[1]); go(`#/scheme/${id}`); toast("This is a copy. The first version is safe."); },
  "sc-del": () => { Sc.drop(); go("#/schemes"); },
  "import-pick": async () => {
    const [f] = await pick("#csvFile"); if (!f) return;
    try { const buf = await f.arrayBuffer(); await C.loadCatalog(C.MORE.map((m) => m[0])); Im.load(buf, f.name); } catch (e) { return toast(e.message); }
    render(); scrollTo(0, 0);
  },
  "import-go": () => { let n; const undo = St.undoable(() => { n = Im.apply(); }); refit(); go("#/paints"); toast(`${plural(n, "paint")} added`, undo); },
  "sync-now": () => Sy.sync(true),
  "sync-key": async () => { try { await navigator.clipboard.writeText(Sy.account().key); toast("Key copied. Paste it in Settings on your other device."); } catch { toast("The key couldn't be copied from this browser."); } },
  "sync-off": () => openSheet(`<h2 id="sheetT">Stop syncing this device?</h2><p>Everything stays on this device and on GitHub. Changes just stop carrying over.</p><div class="btns"><button class="btn pri" data-act="sync-stop">Stop syncing</button><button class="btn" data-act="close-sheet">Cancel</button></div>`),
  "sync-stop": () => { closeSheet(); Sy.disconnect(); render(); },
  "restore-go": async () => { closeSheet(); try { await St.restore(pending); prime(); refit(); toast("Backup restored"); } catch { toast("The backup couldn't be restored. Your current paints are unchanged."); } pending = null; },
};
Object.assign(act, Cp.act, Fg.act, Bn.act, Ar.act, Rc.act, Yr.act, Rk.act, Ro.act, Ga.act, Gm.act, Kt.act, Mo.act, Pr.act, Ey.act, Nw.act, Se.act, Fm.act, {
  find: () => Fi.open(),
  "fi-do": ({ v }) => { closeSheet(); act[v]({}); },
  accent: () => Cp.choosePaint("Accent color", (p) => { if (p) S().set.accent = { id: p.id, h: p.h }; else delete S().set.accent; prime(); St.save(); }, { none: "Back to the setting's own color" }),
  "text-size": ({ v }) => { try { localStorage.setItem(SIZE, v); } catch { /* just for now, then */ } prime(); render(); },
  "home-on": ({ v }) => { const h = Pn.homeOrder(); S().set.home = h.includes(v) ? h.filter((x) => x !== v) : [...h, v]; St.save(); },
  "home-up": ({ v }) => { const h = [...Pn.homeOrder()], i = h.indexOf(v); if (i > 0) h.splice(i - 1, 0, ...h.splice(i, 1)); S().set.home = h; St.save(); $(`[data-act=home-up][data-v="${v}"]`)?.focus({ preventScroll: true }); },
});
const INPUT = { ...Cp.input, ...Fg.input, ...Ar.input, ...Ga.input, ...Mo.input, ...Fi.input }, CHANGE = { ...Fg.changed, ...Ar.changed }, SUBMIT = { ...Ar.submit, ...Rc.submit, ...Rk.submit, ...Gm.submit, ...Kt.submit };
Object.assign(app, { go, render, undoable, pick, hand, startEdit, editModel(id) { go(`#/model/${id}`); setTimeout(() => { Md.mv.edit = true; render(); $('[data-in="m-name"]')?.focus(); }, 0); } });
let pending = null;
async function swatchPick(id) { const u = await St.photoURL(St.mine(id).sw); if (u) T.photoPicker(u, { sw: id }); }
async function scanned(code) {
  const ids = await Sn.found(code), one = ids.length === 1 && ids[0];
  if (one && Sn.sc.auto && !St.mine(one).own) { St.setPaint(one, { own: true }, true); toast(`${C.paint(one).n} added`); }
  Sn.refresh();
}
// Loads any brand the collection now uses, then shows it.
async function refit() { if (C.missingBrands()) { await C.loadCatalog(); render(); } }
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

document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches?.("circle[data-act]")) act[e.target.dataset.act](e.target.dataset, e, e.target); });
const tellStat = (e) => { const b = e.target.closest?.("[data-say]"), out = $("#statSay"); if (b && out) out.textContent = b.dataset.say; };
for (const k of ["pointerover", "focusin", "click"]) document.addEventListener(k, tellStat);
document.addEventListener("visibilitychange", () => { if (route()[0] === "scan") document.hidden ? Sn.stop() : Sn.start(scanned); });
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (b) { act[b.dataset.act]?.(b.dataset, e, b); return; }
  const a = e.target.closest("a[href^='#']");
  if (a && !e.ctrlKey && !e.metaKey) {
    tapped = main.contains(a) ? a.querySelector(MEDIA) : null;
    if (a.getAttribute("href") === "#main") { e.preventDefault(); main.focus(); return; }
    if (a.hasAttribute("data-replace")) { e.preventDefault(); location.replace(a.href); } else { if (a.closest("#tabs")) spots.delete(a.getAttribute("href").replace(/^#\/?/, "")); if (a.getAttribute("href").startsWith("#/paint/")) Sw.opened(a); depth++; }
  }
  if (e.target === $("#sheet")) closeSheet();
});
document.addEventListener("input", (e) => {
  const t = e.target, d = t.dataset;
  if (t.id === "q") return onSearch(t.value);
  if (INPUT[t.id]) return INPUT[t.id](t);
  if (t.id === "myName") { S().set.name = t.value.trim(); return St.save(true); }
  if (t.id === "gText") { Gd.read(t.value); return redo("#gFound", Gd.foundList()); }
  if (t.id === "gUrl") { Gd.gn.url = t.value; if (!Gd.gn.touched) $("#gName").value = Gd.gn.name = titleFrom(cleanLink(t.value)); return; }
  if (t.id === "gName") { Gd.gn.name = t.value; Gd.gn.touched = !!t.value; return; }
  if (t.id === "gKit") { Gd.gn.kit = t.value; return; }
  const mdl = curModel();
  if (mdl && d.in?.startsWith("m-")) { mdl[d.in.slice(2)] = t.value; mdl.updated = Date.now(); return St.save(true); }
  const bx = route()[0] === "box" && S().boxes[route()[1]];
  if (bx && d.in?.startsWith("b-")) { const k = d.in.slice(2); bx[k] = k === "size" ? Math.min(500, Math.max(0, Math.round(+t.value) || 0)) : t.value; bx.updated = Date.now(); return St.save(true); }
  if (d.nb) return Bo.typed(d.nb, t.value);
  if (t.id === "pkq") { Pl.pk.q = t.value; return redo("#pkl", Pl.pkList()); }
  if (t.id === "tqq") { Sn.tq.q = t.value; return redo("#tql", Sn.teachList()); }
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
  if (CHANGE[k]) return CHANGE[k](t);
  if (k === "opened") St.setPaint(t.dataset.id, { opened: t.value || null, checked: null });
  if (k === "scan-auto") Sn.sc.auto = t.checked;
  if (k === "pot-age") { S().set.old = +t.value; St.save(); }
  if (k === "wh-all") { T.wh.all = !t.checked; render(); }
  if (k === "sh-low") { Sh.sh.low = t.checked; render(); }
  if (k === "sh-pick") { Sh.sh.off[t.checked ? "delete" : "add"](t.dataset.id); render(); }
  if (k === "brand-on") { const on = new Set(S().set.brands || []); on[t.checked ? "add" : "delete"](t.value); S().set.brands = [...on]; St.save(true); C.loadCatalog().then((ok) => { if (St.countPots(S())) St.save(true); render(); if (!ok) toast("That brand didn't load. Try again when you're online."); }); }
  if (k === "sc-primer") Sc.setPhoto("primer", t.value, true);
  if (k === "im-pick") Im.im.found[t.dataset.i].pick = t.value;
  if (k === "im-keep") Im.im.keep = t.checked;
  if (k === "im-pick" || k === "im-keep") { $("#imGo").textContent = Im.label(); $("#imGo").disabled = !Im.anyNew(); }
  if (k === "b-by") { Bo.bv.by = t.value; render(); }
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
  if (SUBMIT[e.target.id]) { SUBMIT[e.target.id](f, e.target, e); return; }
  if (e.target.id === "scanForm") { const c = Sn.ean(f.get("code")); if (!c) return toast("That number doesn't check out. It has 12 or 13 digits."); e.target.reset(); scanned(c); return; }
  if (e.target.id === "stopForm") { closeSheet(); const m = St.stopClock((+f.get("h") || 0) * 60 + (+f.get("m") || 0)); return toast(m ? `${Tm.long(m)} added` : "Nothing added"); }
  if (e.target.id === "timeForm") { const m = (+f.get("h") || 0) * 60 + (+f.get("m") || 0); if (!m) return toast("Set how long you painted."); closeSheet(); St.logTime(e.target.dataset.id, m, new Date(f.get("d") + "T12:00").getTime()); return toast(`${Tm.long(m)} added`); }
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
    const m = St.newModel({ name: v("name"), army: v("army"), game: v("game"), spot: v("spot"), ...(+v("pts") > 0 ? { pts: Math.round(+v("pts")) } : {}), n: { [v("stage")]: Math.min(500, Math.max(1, Math.round(+v("count")) || 1)) } }); location.replace(`#/model/${m.id}`); toast(`${m.name} added`); return;
  }
  if (e.target.id === "boxForm") { Bo.submit().then((b) => { if (b) location.replace("#/boxes"); }); return; }
  if (e.target.id === "openForm") {
    const id = e.target.dataset.id, k = Math.min(500, Math.max(1, Math.round(+f.get("count")) || 1)); let m;
    closeSheet(); const undo = St.undoable(() => { m = St.openBox(id, k); }); if (!m) return;
    go(`#/model/${m.id}`); return toast(`Opened. ${plural(k, "model")} added, not built yet`, () => { undo(); go(`#/box/${id}`); });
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
function arrived() { prime(); refit(); if (typing()) { waiting = true; return; } waiting = false; render(); }
document.addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/")); if (f && Bo.wanting()) { e.preventDefault(); Bo.take(f); } });
document.addEventListener("focusout", () => setTimeout(() => { if (waiting && !typing()) arrived(); }, 400));
addEventListener("hashchange", () => { waiting = false; });
addEventListener("storage", () => { if (St.catchUp()) arrived(); });

// Coming back to the app on a phone after a minute away is opening it again, so it shows Home.
// It stays put when you left in the middle of something: taking a photo, filling in a form, or painting mode.
const LEFT = "painting-plastic-left", AWAY = 60000;
const busy = () => picking || typing() || !!$("dialog[open]") || !!$("form:not(#scanForm)", main) || route()[0] === "bench";
function wasAway() { let t = 0; try { t = +sessionStorage.getItem(LEFT); sessionStorage.removeItem(LEFT); } catch { /* not kept */ } return t > 0 && Date.now() - t > AWAY; }
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { try { if (matchMedia("(pointer:coarse)").matches && !busy()) sessionStorage.setItem(LEFT, Date.now()); else sessionStorage.removeItem(LEFT); } catch { /* not kept */ } return; }
  picking = false; if (wasAway() && route()[0]) go("#/");
});

// The setting picked in Settings. A paint's own page takes on a little of that paint's color.
let worn = null;
function prime() { document.documentElement.dataset.look = S().set.look || "scifi"; wear(worn || "", true); }
function wear(g = "", again) {
  if (g === worn && !again) return;
  const st = document.documentElement.style, ac = S().set.accent?.h; st.cssText = "";
  try { const z = { small: "98%", big: "118%", huge: "132%" }[localStorage.getItem(SIZE)]; st.fontSize = z || ""; document.documentElement.classList.toggle("roomy", localStorage.getItem(SIZE) === "huge" || (localStorage.getItem(SIZE) === "big" && innerWidth < 520)); } catch { /* the usual size */ }
  // Your own accent, lightened if it would sink into the dark.
  if (ac) { let h = ac, i = 0; while (deltaE(h, getComputedStyle(document.documentElement).getPropertyValue("--ground").trim()) < 38 && i++ < 12) h = shade(h, 0.1); st.setProperty("--act", h); st.setProperty("--act-ink", ink(h)); st.setProperty("--warn", h); }
  const now = getComputedStyle(document.documentElement);
  if (g) for (const [k, v] of ["--ground", "--raise", "--bar"].map((k) => [k, tint(g, now.getPropertyValue(k).trim(), now.getPropertyValue("--dim").trim())])) st.setProperty(k, v);
  if (g) st.setProperty("--on", ink(g));
  worn = g; $("meta[name=theme-color]").setAttribute("content", now.getPropertyValue("--ground").trim());
}
{ // film grain, drawn once
  const c = document.createElement("canvas"), n = (c.width = c.height = 200), x = c.getContext("2d"), im = x.createImageData(n, n);
  for (let i = 0; i < im.data.length; i += 4) { const v = Math.random(); im.data[i] = im.data[i + 1] = im.data[i + 2] = v > 0.5 ? 255 : 0; im.data[i + 3] = Math.abs(v - 0.5) * 22; }
  x.putImageData(im, 0, 0); const s = document.createElement("style"); s.textContent = `:root{--grain:url(${c.toDataURL()})}`; document.head.append(s);
}

prime();
// Android can share a web page straight to the installed app; it arrives as ?title=&text=&url=.
const sent = new URLSearchParams(location.search);
if (["url", "text", "title"].some((k) => sent.get(k))) {
  const url = cleanLink(sent.get("url") || (sent.get("text") || "").match(/https?:\/\/\S+/)?.[0] || "");
  Gd.resetNew({ url, name: (sent.get("title") || titleFrom(url)).slice(0, 120), touched: !!sent.get("title") });
  history.replaceState(null, "", location.pathname + "#/new-guide");
}
// The app opens on Home. A phone that closed it in the background reopens the old screen, so that counts as coming back.
if (route()[0] && (document.wasDiscarded || performance.getEntriesByType("navigation")[0]?.type === "back_forward") && wasAway()) history.replaceState(null, "", "#/");
C.loadCatalog().then((ok) => { render(); Rc.cheer(); if (!ok) toast("Some paint lists didn't load. Reopen the app when you're online."); St.sweepPhotos().catch(() => {});
  let told = false;
  Sy.start({ onArrive: arrived, onStatus: (s) => { const el = $("#syncNow"); if (el) el.innerHTML = T.syncLine(); if (s.state === "bad" && !told) { told = true; if (!el) toast("Syncing has stopped. Open Settings to see why."); } if (s.state === "ok") told = false; } });
});
if ("serviceWorker" in navigator && !["localhost", "127.0.0.1"].includes(location.hostname)) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch((e) => console.warn("offline mode unavailable", e)));
