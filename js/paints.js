// Home, your paints, the catalog and a single paint's page.
import { card as newsCard } from "./news.js";
import { S, STAGES, boxCount, lastProject, mine, usedIn, guidesWith, guides, models, palettes, palettePaints, paletteSteps, recipe, stageOf, today, bottles } from "./store.js";
import { COVERS, FINISHES, coverOf, finishOf } from "./match.js";
import { FAMILIES, ink, deltaE, lab } from "./color.js";
import * as C from "./catalog.js";
import * as Sy from "./sync.js";
import { guideCard, plan } from "./guides.js";
import { tally, said } from "./models.js";
import { around } from "./swipe.js";
import * as Rc from "./record.js";
import { armyCard, names, sum } from "./armies.js";
import { where } from "./racks.js";
import { esc, icon, pot, chip, dab, table, strip, finish, row, rows, head, searchBox, empty, plural, sub } from "./ui.js";

const link = (p) => `#/paint/${encodeURIComponent(p.id)}`;
const card = (p, note) => `<a class="pc" href="${link(p)}">${pot(p)}<strong>${esc(p.n)}</strong><small>${note ?? esc(p.b)}</small></a>`;
export const shot = (ph) => `<span class="shot">${ph ? `<img data-ph="${esc(ph)}" alt="">` : `<span class="nophoto">${icon("camera")}No photo yet</span>`}</span>`;
export const palCard = (p) => { const ps = palettePaints(p).map(C.paint); return `<a class="pal" href="#/palette/${p.id}">${shot(p.photos[0])}${ps.length ? strip(ps) : ""}<strong>${esc(p.name || "Untitled palette")}</strong><small>${esc(p.kit || plural(ps.length, "paint"))}</small></a>`; };

// ---------- home ----------
export let schemeTurn = 0;
export const nextScheme = () => { schemeTurn++; };
export const tonight = () => C.scheme(today() + schemeTurn);

// What you're working on: the project you were last on. With none under way, one with a photo first, the furthest along before the rest.
export function onBench() {
  const far = { painting: 4, primed: 3, built: 2, boxed: 1, planned: 1, done: 0 };
  const all = [...models().map((x) => ({ x, model: true, at: x.n.painting ? "painting" : stageOf(x), ids: [...new Set(x.links.map(recipe).filter(Boolean).flatMap(palettePaints))] })), ...palettes().map((x) => ({ x, at: x.status, ids: palettePaints(x) }))];
  const last = lastProject();
  return (last && all.find((a) => a.x === last)) || all.sort((a, b) => !!b.x.photos.length - !!a.x.photos.length || far[b.at] - far[a.at] || (b.x.updated || b.x.created) - (a.x.updated || a.x.created))[0];
}
const DOING = { planned: "Planned", painting: "On the bench, being painted", primed: "On the bench, primed", built: "On the bench, built", boxed: "Still in the box", done: "Finished" };
function job(own) {
  const b = onBench();
  if (!b) {
    const some = own.length > 3 ? [...own].sort(C.byColor).filter((_, i, a) => i % Math.ceil(a.length / 7) === 0) : ["#8F1D1F", "#C8A24A", "#2B4C8C", "#E2D3AE", "#3F6B3B"].map((h) => ({ h }));
    return `<div class="job bare">${strip(some)}<h2>Every paint, every model, every recipe</h2><p>Keep track of what you own, follow guides with the paints you have, and remember exactly how you painted it.</p><div class="btns">${own.length ? `<a class="btn pri" href="#/new-model">Add a model</a><button class="btn" data-act="new-palette">Make a palette</button>` : `<a class="btn pri" href="#/catalog">Add my paints</a><a class="btn" href="#/import">Import a list</a>${Sy.account() ? "" : `<a class="btn" href="#/settings">Sync from another device</a>`}`}</div></div>`;
  }
  const { x } = b, ps = b.ids.map(C.paint), at = `#/${b.model ? "model" : "palette"}/${x.id}`, on = S().run?.id === x.id, ph = x.photos[0], what = b.model && x.n[b.at] !== Object.values(x.n).reduce((n, v) => n + v, 0) ? said(x) : DOING[b.at];
  return `${ph ? `<a class="benchp" href="${at}" tabindex="-1" aria-hidden="true"><img data-ph="${esc(ph)}" alt=""></a>` : ""}<div class="job ${ph ? "" : "bare"}">${!ph && ps.length ? strip(ps.slice(0, 8)) : ""}<h2><a href="${at}">${esc(x.name || "Untitled")}</a></h2><p>${what}. ${ps.length ? `${plural(ps.length, "paint")} picked` : "No paints picked yet"}</p>${ph && ps.length ? strip(ps.slice(0, 8)) : ""}<div class="btns">${b.at === "done" ? `<button class="btn pri" data-act="new-palette">${icon("plus")}New palette</button>` : on ? `<button class="btn pri" data-act="t-stop">${icon("stop")}Stop painting</button>` : `<button class="btn pri" data-act="t-start" data-id="${x.id}">${icon("tools")}Start painting</button>`}${ph ? "" : `<button class="btn" data-act="${b.model ? "m" : "p"}-photo" data-id="${x.id}">${icon("camera")}Add a photo</button>`}</div></div>`;
}
const PILE = 240; // more squares than this and each one stands for several models
function shame(t) {
  const left = t.all - (t.n.done || 0), per = Math.ceil(t.all / PILE), order = STAGES.map((s, i) => [...s, i]).reverse();
  return `<section><div class="sh"><h2>${left ? `Pile of shame: ${left}` : "No pile of shame"}</h2><a href="#/models">All models</a></div><a class="shame" href="#/models" aria-label="${order.filter(([k]) => t.n[k]).map(([k, l]) => `${t.n[k]} ${l.toLowerCase()}`).join(", ")}">${order.map(([k, , i]) => `<i class="p${i}"></i>`.repeat(Math.ceil((t.n[k] || 0) / per))).join("")}</a><div class="lg">${order.filter(([k]) => t.n[k]).map(([k, l, i]) => `<span><i class="p${i}"></i>${t.n[k]} ${l.toLowerCase()}</span>`).join("")}${per > 1 ? `<span>Each square is ${per} models</span>` : ""}</div></section>`;
}
// What Home can show, in the order it starts in. Settings turns blocks on and off and moves them.
export const BLOCKS = [["pile", "Pile of shame"], ["goals", "Goals and painting days"], ["challenge", "This week's challenge"], ["armies", "Armies"], ["ready", "Ready to paint"], ["low", "Running low"], ["scheme", "Try this scheme"], ["bench", "Palettes in progress"], ["newest", "Newest paints"]];
export const homeOrder = () => (S().set.home || BLOCKS.map((b) => b[0])).filter((k) => BLOCKS.some((b) => b[0] === k));
const QUICK = [["#/tests", "forge", "Test model"], ["#/session", "clock", "Plan a sitting"], ["#/roll", "dice", "Roll for it"], ["#/armies", "army", "Armies"], ["#/record", "medal", "Record"], ["#/games", "swords", "Battles"], ["#/journal", "journal", "Journal"], ["#/racks", "rack", "Rack map"], ["#/cabinet", "cabinet", "Cabinet"]];
export function home() {
  const own = C.owned(), low = own.filter((p) => mine(p.id).low), wish = Object.values(S().paints).filter((p) => p.wish).length, t = tally(), b = onBench(), on = homeOrder(), now = new Date(), y = now.getMonth() === 0 && now.getDate() < 21 ? now.getFullYear() - 1 : now.getMonth() === 11 && now.getDate() > 14 ? now.getFullYear() : 0;
  const make = {
    pile() {
      const h = t.all ? shame(t) : own.length ? `<section><div class="sh"><h2>Pile of shame</h2></div><p class="lead">Add the models you've bought and watch the pile shrink as you finish them.</p><div class="btns"><a class="btn" href="#/new-model">Add a model</a></div></section>` : "";
      return h && boxCount() ? h.replace(/<\/section>$/, `<p class="lead" style="margin-top:14px"><a class="link" href="#/boxes">${plural(boxCount(), "unopened box", "unopened boxes")}</a> still on the shelf.</p></section>`) : h;
    },
    goals() {
      const f = Rc.facts(), gs = Rc.goals(); if (!f.days.size && !gs.length) return "";
      return `<section><div class="sh"><h2>${f.streak > 1 ? `${f.streak} weeks running` : gs.length ? "Goals" : "Painting days"}</h2><a href="#/record">Service record</a></div>${gs.length ? `<div class="goals">${gs.map((g) => Rc.goalRow(g, f)).join("")}</div>` : ""}${Rc.calendar(f, 26)}${gs.length ? "" : `<button class="link" data-act="gl-new">Set a goal</button>`}</section>`;
    },
    challenge: () => (own.length || t.all ? `<section>${Rc.challengeCard(Rc.facts())}</section>` : ""),
    armies() { const ns = names(); return ns.length ? `<section><div class="sh"><h2>Armies</h2><a href="#/armies">${ns.length > 3 ? `All ${ns.length}` : "See them"}</a></div><div class="armies">${ns.map((n) => [n, sum(n)]).sort((a, c) => (c[1].left > 0) - (a[1].left > 0) || c[1].all - a[1].all).slice(0, 3).map(([n]) => armyCard(n)).join("")}</div></section>` : ""; },
    ready() {
      const ready = guides().map((g) => [g, plan(g, own)]).filter(([, p]) => p.all.length).sort((a, c) => a[1].none.length - c[1].none.length || c[1].have.length / c[1].all.length - a[1].have.length / a[1].all.length).slice(0, 4);
      return `<section><div class="sh"><h2>${ready[0]?.[1].none.length === 0 ? "Ready to paint" : ready.length ? "Closest to ready" : "Paint guides"}</h2>${ready.length ? `<a href="#/guides">All guides</a>` : ""}</div>${ready.length ? table(["Guide", "Paints", "You have"], ready.map(([g, pl]) => [`<a href="#/guide/${g.id}"><strong>${esc(g.name || "Untitled guide")}</strong></a><small>${pl.none.length ? `${pl.none.length} missing` : pl.subs.length ? `${plural(pl.subs.length, "stand-in")}` : esc(g.kit || "All of them")}</small>`, `<div class="strip">${pl.all.slice(0, 6).map((r) => `<i class="${r.state === "none" ? "miss" : ""}" style="background:${finish(r.p)}"></i>`).join("")}</div>`, `${pl.have.length}/${pl.all.length}`])) : `<p class="lead">Save a guide you found online and see which of its paints you already have.</p><div class="btns"><a class="btn" href="#/new-guide">Add a guide</a></div>`}</section>`;
    },
    low: () => (low.length ? `<section><div class="sh"><h2>Running low</h2>${low.length > 5 ? `<a href="#/paints/low">All ${low.length}</a>` : ""}</div>${rows(low.slice(0, 5))}</section>` : ""),
    scheme() { const sch = tonight(); return sch ? `<section><div class="sh"><h2>Try this scheme</h2><button data-act="shuffle">Show another</button></div><p class="lead">${sch.label}, all from paints you own.</p>${table(["Color", "Paint", "Goes on"], sch.parts.map(([part, p], i) => [dab(p, i), `<a href="${link(p)}"><strong>${esc(p.n)}</strong></a><small>${esc(p.b)}</small>`, part]))}<div class="btns"><button class="btn" data-act="use-scheme">Start a palette with these</button></div></section>` : ""; },
    bench() { const l = palettes().filter((p) => p.status !== "done" && p !== b?.x); return l.length ? `<section class="wide"><div class="sh"><h2>Palettes in progress</h2><a href="#/palettes">All palettes</a></div><div class="scrollx bench">${l.map(palCard).join("")}</div></section>` : ""; },
    newest() { const l = [...own].sort((a, c) => (mine(c.id).added || 0) - (mine(a.id).added || 0)).slice(0, 12); return l.length ? `<section class="wide"><div class="sh"><h2>Newest paints</h2><a href="#/paints">All ${own.length}</a></div><div class="scrollx">${l.map((p) => card(p)).join("")}</div></section>` : ""; },
  };
  let h = `<header class="top"><h1 class="word">Painting Plastic</h1><div class="tr"><a class="ib" href="#/scan" aria-label="Scan a barcode">${icon("scan")}</a><a class="ib" href="#/settings" aria-label="Settings">${icon("gear")}</a></div></header>${job(own)}`;
  h += `<nav class="statl" aria-label="My inventory">${[["Paints", own.length, "paints"], ["Low", low.length, "paints/low", 1], ["Wishlist", wish, "paints/wish"], ["Models", t.all, "models"], ["Painted", t.n.done || 0, "models"]].map(([l, n, to, hot]) => `<a href="#/${to}" class="${hot && n ? "hot" : ""}"><b>${n}</b>${l}</a>`).join("")}</nav>`;
  h += `<button class="search fake" data-act="find">${icon("search")}<span>Search paints, models, anything</span></button><nav class="quick" aria-label="Shortcuts">${QUICK.map(([to, i, l]) => `<a href="${to}">${icon(i)}<span>${l}</span></a>`).join("")}</nav>`;
  h += newsCard();
  if (y && (own.length || t.all)) h += `<a class="yearb" href="#/year/${y}"><span><strong>Your ${y} in paint</strong><small>Hours, models, and the color you couldn't put down.</small></span>${icon("play")}</a>`;
  return h + `<div class="homeg">${on.map((k) => make[k]()).join("")}</div><p class="lead homeset"><a class="link" href="#/settings">Change what's on this page</a></p>`;
}

// ---------- my inventory: paints ----------
export const view = { q: "", by: "color", lay: "list", brand: "", type: "", fam: "" };
const BY = [["color", "Color"], ["name", "A to Z"], ["brand", "Brand"], ["type", "Type"], ["new", "Recently added"], ["unused", "Not in a palette"]];

function groupsOf(ps, by) {
  if (by === "new") return [["", [...ps].sort((a, b) => (mine(b.id).added || 0) - (mine(a.id).added || 0))]];
  if (by === "unused") { const u = new Set(palettes().flatMap(palettePaints)); return [["", ps.filter((p) => !u.has(p.id)).sort(C.byName)]]; }
  const key = { name: (p) => { const c = p.n.normalize("NFKD").replace(/^\W+/, "")[0]?.toUpperCase(); return /[A-Z]/.test(c) ? c : "#"; }, brand: (p) => p.b, type: (p) => C.TYPES[p.t], color: (p) => FAMILIES[C.FAM_ORDER[C.fam(p)]][1] }[by];
  const m = new Map();
  for (const p of [...ps].sort(by === "color" ? C.byColor : C.byName)) { const k = key(p); m.has(k) ? m.get(k).push(p) : m.set(k, [p]); }
  return by === "color" ? [...m] : [...m].sort((a, b) => a[0].localeCompare(b[0]));
}
export const LAYS = [["list", "List", "list"], ["rack", "Rack", "rack"], ["dense", "Dense", "dense"]];
export const layPick = (on, act) => `<div class="lays" role="group" aria-label="Layout">${LAYS.map(([k, l, i]) => `<button class="ib" data-act="${act}" data-v="${k}" aria-pressed="${on === k}" aria-label="${l}" title="${l}">${icon(i)}</button>`).join("")}</div>`;
// The most paints a screen can hold: just the color, a tick on the ones you own when it's the whole catalog.
const denseHTML = (ps, ticks) => `<div class="dense">${ps.map((p) => `<a href="${link(p)}" style="background:${finish(p)};color:${ink(p.h)}" title="${esc(p.n)}"><span>${esc(p.n)}</span>${ticks && mine(p.id).own ? icon("check") : ""}</a>`).join("")}</div>`;
const rackHTML = (ps) => `<div class="rack">${ps.map((p) => `<a href="${link(p)}">${pot(p)}<span class="nm">${esc(p.n)}</span></a>`).join("")}</div>`;

export function paintsList(which) {
  let ps = C.all().filter((p) => (which === "wish" ? mine(p.id).wish : which === "low" ? mine(p.id).low : mine(p.id).own));
  if (view.brand) ps = ps.filter((p) => p.b === view.brand);
  if (view.type) ps = ps.filter((p) => p.t === view.type);
  if (view.fam) ps = ps.filter((p) => C.fam(p) === view.fam);
  if (view.q) return ((r) => (r.length ? (view.lay === "dense" ? denseHTML(r) : view.lay === "rack" ? rackHTML(r) : rows(r)) : `<p class="lead">Nothing here matches “${esc(view.q)}”.</p>`))(C.search(view.q, ps));
  const gs = groupsOf(ps, view.by).filter((g) => g[1].length), rail = view.by === "name" && view.lay === "list" && ps.length > 24;
  if (!gs.length) return `<p class="lead">${view.by === "unused" ? "Every paint here is in a palette." : "Nothing here yet."}</p>`;
  const body = gs.map(([k, g], i) => `<div class="grp">${k ? `<h2 class="gh" id="g-${i}" data-k="${esc(k)}"><span>${esc(k)}</span><small>${plural(g.length, "paint")}</small></h2>` : ""}${view.lay === "rack" ? rackHTML(g) : view.lay === "dense" ? denseHTML(g) : rows(g)}</div>`).join("");
  if (!rail) return body;
  const have = new Set(gs.map((g) => g[0]));
  return `<div class="railed"><div>${body}</div><div class="rail" id="rail" aria-label="Jump to a letter">${[..."#ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((c) => `<button data-k="${c}" ${have.has(c) ? "" : "disabled"} aria-label="Jump to ${c === "#" ? "numbers" : c}">${c}</button>`).join("")}</div></div>`;
}
export function invHead(on) {
  const n = Object.values(S().paints).filter((p) => p.own).length, m = tally().all;
  return head("My inventory", { right: on === "paints" ? `<a class="ib" href="#/scan" aria-label="Scan bottles">${icon("scan")}</a><a class="btn" href="#/catalog">${icon("plus")}Add</a>` : "" }) + `<nav class="kind" aria-label="My inventory">${[["paints", "Paints", n], ["models", "Models", m], ["boxes", "Boxes", boxCount()]].map(([k, l, c]) => `<a href="#/${k}" data-replace ${on === k ? "aria-current=page" : ""}>${l} <small>${c}</small></a>`).join("")}</nav>`;
}
export function paints(which = "own") {
  const count = (k) => Object.values(S().paints).filter((p) => p[k]).length;
  const seg = [["own", "", "Owned"], ["low", "/low", "Low"], ["wish", "/wish", "Wishlist"]].map(([k, u, l]) => `<a href="#/paints${u}" data-replace ${which === k ? "aria-current=page" : ""}>${l} <small>${count(k)}</small></a>`).join("");
  let h = invHead("paints") + `<nav class="seg" aria-label="Which paints">${seg}</nav>`;
  if (!count(which)) {
    return h + { own: empty("No paints here yet", Sy.account() ? "Open a brand in the catalog and tick off the paints you have. It goes quickly." : "Already have a collection on another device? Connect this one in Settings and it fills in. Otherwise, open a brand in the catalog and tick off the paints you have.", `<div class="btns"><a class="btn pri" href="#/catalog">Open the catalog</a>${Sy.account() ? "" : `<a class="btn" href="#/settings">Sync from another device</a>`}<a class="btn" href="#/import">Import from another app</a></div>`), low: empty("Nothing is running low", "When a paint is nearly gone, open it and tap Running low. It waits here until you restock."), wish: empty("Your wishlist is empty", "Tap Wishlist on any paint you want to buy. Guides and palettes can add their missing paints here too.") }[which];
  }
  const here = C.all().filter((p) => mine(p.id)[which]), bs = [...new Set(here.map((p) => p.b))].sort(), fams = new Set(here.map(C.fam));
  h += searchBox("Search my inventory", view.q);
  h += `<div class="pills" role="group" aria-label="Color family">${view.type ? `<button data-act="v-type" aria-pressed="true">${C.TYPES[view.type]}${icon("x")}</button>` : ""}${FAMILIES.filter(([k]) => fams.has(k)).map(([k, l]) => `<button data-act="v-fam" data-v="${k}" aria-pressed="${view.fam === k}">${l}</button>`).join("")}</div>`;
  h += `<div class="bar"><label>Sort by<select data-ch="v-by">${BY.map(([k, l]) => `<option value="${k}" ${view.by === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>${bs.length > 1 ? `<select data-ch="v-brand" aria-label="Brand">${["", ...bs].map((b) => `<option value="${esc(b)}" ${view.brand === b ? "selected" : ""}>${esc(b || "All brands")}</option>`).join("")}</select>` : ""}<span class="sp"></span>${which !== "own" ? `<a class="btn" href="#/shop${which === "low" ? "/low" : ""}">${icon("cart")}Buy these</a>` : ""}<button class="ib" data-act="share-list" data-v="${which}" aria-label="Share or export this list">${icon("share")}</button>${layPick(view.lay, "v-lay")}</div>`;
  return h + `<div id="list">${paintsList(which)}</div>`;
}

// ---------- catalog ----------
export const cat = { q: "", range: "", sort: "color", own: "all", lay: "list" };
const FACE = { citadel: ["Mephiston Red"], armypainter: ["Dragon Red"], vallejo: ["Royal Purple"], proacryl: ["Bold Pyrrole Red"], twothincoats: ["Leviathan Blue"], ak: ["Emerald"], p3: ["Arcane Blue"], scale75: ["Blood Red", "Deep Red"], turbodork: ["Emperor's Children"] };
export function catalog() {
  const tiles = C.brands.map((b) => {
    const n = b.items.filter((p) => mine(p.id).own).length, face = b.items.find((p) => FACE[b.key]?.includes(p.n) && p.i && !p.e && p.t !== "spray") || b.items.find((p) => p.i && !p.e) || b.items.find((p) => p.i) || b.items.find((p) => FACE[b.key]?.includes(p.n)) || b.items[0];
    return `<a class="br" href="#/brand/${b.key}">${pot(face)}<span><strong>${esc(b.brand)}</strong><small>${n ? `You have ${n} of ${b.items.length}` : plural(b.items.length, "paint")}</small><span class="meter"><i style="display:block;width:${(100 * n / b.items.length).toFixed(1)}%"></i></span></span></a>`;
  }).join("");
  return head("Catalog") + `<div class="searchrow">${searchBox("Search every brand")}<a class="ib big2" href="#/scan" aria-label="Scan a barcode">${icon("scan")}</a></div>` + `<div id="results"></div><div id="rest"><div class="btns" style="margin:0 0 18px"><a class="btn" href="#/sets">${icon("box")}Add a boxed set</a><a class="btn" href="#/brands">More brands</a></div><div class="brs">${tiles}</div><div class="btns"><a class="btn" href="#/new">${icon("plus")}Add a paint that isn't listed</a></div></div>`;
}
export function moreBrands() {
  const on = new Set(S().set.brands || []), used = new Set(C.wanted({ ...S(), set: {} }));
  return head("More brands", { back: "#/catalog", lead: "Turn on the brands you use. They join the catalog, the barcode scanner's search and every color match. The rest stay out of your way." }) + `<ul class="rows">${C.MORE.map(([k, n, c]) => `<li class="row"><label class="rmain"><span class="rt"><strong>${esc(n)}</strong><small>${plural(c, "paint")}${used.has(k) ? ". You have some, so it stays on" : ""}</small></span><input type="checkbox" class="cb" data-ch="brand-on" value="${k}" ${on.has(k) || used.has(k) ? "checked" : ""} ${used.has(k) ? "disabled" : ""}></label></li>`).join("")}</ul><p class="lead" style="margin-top:16px">Colors for these come from community color charts. Green Stuff World and Turbo Dork come with bottle photos, and so does a third of Scale75. The others show a drawn pot.</p>`;
}
export function brandItems(key) {
  const b = C.brands.find((x) => x.key === key); if (!b) return [];
  let ps = b.items;
  if (cat.range) ps = ps.filter((p) => p.r === cat.range);
  if (cat.own !== "all") ps = ps.filter((p) => !!mine(p.id).own === (cat.own === "have"));
  return cat.q ? C.search(cat.q, ps) : [...ps].sort(cat.sort === "color" ? C.byColor : C.byName);
}
export function brandList(key) {
  const ps = brandItems(key);
  if (!ps.length) return `<p class="lead">No paints match.</p>`;
  const todo = ps.filter((p) => !mine(p.id).own).length;
  let h = `<div class="bar"><small>${plural(ps.length, "paint")}.${cat.lay === "list" ? " Tap + for the ones you own." : ""}</small><span class="sp"></span>${todo > 1 && (cat.range || cat.q) ? `<button class="link" data-act="own-all" data-v="${key}">I own all of these</button>` : ""}</div>`;
  if (cat.lay !== "list") { for (let i = 0; i < ps.length; i += 120) h += `<div class="grp">${cat.lay === "dense" ? denseHTML(ps.slice(i, i + 120), true) : rackHTML(ps.slice(i, i + 120))}</div>`; return h; }
  for (let i = 0; i < ps.length; i += 40) h += `<div class="grp">${rows(ps.slice(i, i + 40), { tick: true })}</div>`;
  return h;
}
export function brand(key) {
  const b = C.brands.find((x) => x.key === key); if (!b) return head("Brand not found", { back: "#/catalog" });
  const rs = [...b.items.reduce((m, p) => m.set(p.r, (m.get(p.r) || 0) + 1), new Map())].sort((a, c) => c[1] - a[1]);
  return head(b.brand, { back: "#/catalog" }) + searchBox(`Search ${b.brand}`, cat.q)
    + (rs.length > 1 ? `<div class="pills">${[["", b.items.length], ...rs].map(([r, n]) => `<button data-act="c-range" data-v="${esc(r)}" aria-pressed="${cat.range === r}">${esc(r || "All")} <small>${n}</small></button>`).join("")}</div>` : "")
    + `<div class="bar"><label>Sort<select data-ch="c-sort"><option value="color" ${cat.sort === "color" ? "selected" : ""}>Color</option><option value="name" ${cat.sort === "name" ? "selected" : ""}>A to Z</option></select></label><label>Show<select data-ch="c-own">${[["all", "All"], ["have", "Owned"], ["need", "Not owned"]].map(([k, l]) => `<option value="${k}" ${cat.own === k ? "selected" : ""}>${l}</option>`).join("")}</select></label><span class="sp"></span>${layPick(cat.lay, "c-lay")}</div><div id="list">${brandList(key)}</div>`;
}
export const results = (q) => { const r = C.search(q); return r.length ? `<p class="lead">${plural(r.length, "paint")} found${r.length > 80 ? ", showing the first 80" : ""}.</p>${rows(r.slice(0, 80), { tick: true })}` : `<p class="lead">No paint called “${esc(q)}”. <a class="link" href="#/new">Add it yourself</a></p>`; };

// ---------- one paint ----------
export function paintPage(id) {
  const p = C.paint(id), m = mine(id);
  if (p.gone) return head("Paint not found", { back: "#/paints" }) + empty("This paint isn't in the catalog", "It may have been one you added and later deleted.");
  const others = C.owned().filter((q) => q.id !== id), nearMine = C.nearest(p.h, others, { kindOf: C.kind(p), n: 3, like: p }).filter((x) => x.d < 14), eq = C.equivalents(p), used = usedIn(id);
  const brandSet = C.all().filter((q) => q.b === p.b), lad = C.kind(p) === "solid" ? C.ladder(p, brandSet) : null;
  const near = [...nearMine].length, ladder = [["Shade", lad?.shadow?.p, "Recesses"], ["This paint", p, "Base coat"], ["Highlight", lad?.highlight?.p, "Raised areas"], ["Edge", lad?.edge?.p, "Sharp edges"]].filter((x) => x[1]);
  const diff = (xs, from) => table(["Color", "Paint", "Difference"], xs.map((x, i) => [dab(x.p, i + from), `<a href="${link(x.p)}"><strong>${esc(x.p.n)}</strong></a><small>${[C.closeness(x.d), esc(x.p.b), C.unalike(p, x.p), from && mine(x.p.id).own ? "you own it" : ""].filter(Boolean).join(", ")}</small>`, x.d.toFixed(1)]));
  let left = `<div class="phero">${pot(p)}</div><div class="pname"><h1>${esc(p.n)}</h1></div><p class="meta">${sub(p)}${p.c ? `, ${esc(p.c)}` : ""}</p>${where(id) ? `<p class="meta">On ${esc(where(id))}</p>` : ""}
<div class="statl">${[["Cover", `${coverOf(p, m.rate)}/4`], ["Value", Math.round(lab(p.h)[0])], ["Bottles", bottles(id)], ["Similar", near], ["Guides", guidesWith(id).length]].map(([l, n]) => `<div><b>${n}</b>${l}</div>`).join("")}</div>
<div class="kw">Keywords: ${[["brand", p.b, p.b], ["type", p.t, C.TYPES[p.t]], ["fam", C.fam(p), FAMILIES[C.FAM_ORDER[C.fam(p)]][1]]].filter((x) => x[2]).map(([k, v, l]) => `<button data-act="kw" data-k="${k}" data-v="${esc(v)}" aria-label="My ${esc(l)} paints">${esc(l)}</button>`).join("")}</div>
<div class="acts"><button data-act="own" data-id="${esc(id)}" aria-pressed="${!!m.own}">${icon("check")}${m.own ? "Owned" : "I own it"}</button><button data-act="low" data-id="${esc(id)}" aria-pressed="${!!m.low}">${icon("drop")}Running low</button><button data-act="wish" data-id="${esc(id)}" aria-pressed="${!!m.wish}">${icon("heart")}Wishlist</button><button data-act="to-palette" data-id="${esc(id)}">${icon("palettes")}Add to palette</button></div>`;
  const about = `${bottle(p, m)}<section><label class="f"><span>Notes</span><textarea class="in" data-in="paint-note" data-id="${esc(id)}" placeholder="Thin 2:1, great over Wraithbone…">${esc(m.note || "")}</textarea></label><div class="btns"><button class="btn" data-act="paint-photo" data-id="${esc(id)}">${icon("camera")}${m.photo || p.photo ? "Change my photo" : "Use my photo"}</button>${m.photo ? `<button class="btn" data-act="paint-photo-x" data-id="${esc(id)}">Remove my photo</button>` : ""}${p.u ? `<a class="btn" href="${esc(p.u)}" target="_blank" rel="noopener">See it in a shop</a>` : ""}${S().custom[id] ? `<a class="btn" href="#/new/${id}">Edit</a><button class="btn bad" data-act="custom-x" data-id="${esc(id)}">Delete</button>` : ""}</div></section>`;
  let right = "";
  if (ladder.length > 1) right += `<section><h2 class="sh">Shade and highlight</h2>${table(["Color", "Paint", "Goes on"], ladder.map(([l, q, on], i) => [dab(q, i), q === p ? `<strong>${esc(q.n)}</strong><small>${l}</small>` : `<a href="${link(q)}"><strong>${esc(q.n)}</strong></a><small>${l}${mine(q.id).own ? ", you own it" : ""}</small>`, on]))}</section>`;
  if (nearMine.length) right += `<section><h2 class="sh">Closest in your inventory</h2>${diff(nearMine, 0)}</section>`;
  if (eq.length) right += `<section><h2 class="sh">Matches in other brands</h2>${diff(eq, 2)}<p class="lead" style="margin-top:10px">Compared by color first, then by how each range usually dries and covers. Your own coverage rating counts over ours.</p></section>`;
  right += about;
  if (used.length) right += `<section><h2 class="sh">Used on</h2><div class="scrollx bench">${used.map(palCard).join("")}</div></section>`;
  const inG = guidesWith(id);
  if (inG.length) right += `<section><h2 class="sh">In your guides</h2><div class="gcards">${inG.map(guideCard).join("")}</div></section>`;
  const at = around(id), arrow = (dir, to, say) => `<button class="ib" data-act="turn" data-dir="${dir}" aria-label="${to ? `${say} paint, ${esc(C.paint(to).n)}` : `No ${say.toLowerCase()} paint`}" ${to ? "" : "disabled"}>${icon(dir < 0 ? "back" : "next")}</button>`;
  const turns = at.n > 1 ? `${arrow(-1, at.prev, "Previous")}<span class="count">${at.i + 1} of ${at.n}</span>${arrow(1, at.next, "Next")}` : "";
  return head("", { back: "#/paints", right: turns }) + `<div class="split"><div class="stick">${left}</div><div>${right}</div></div>`;
}

// What you know about your own bottle: how many, how old, how it covers, and what it really looks like painted.
function bottle(p, m) {
  const id = esc(p.id), n = bottles(p.id), c = coverOf(p, m.rate), d = (x) => new Date(x + "T12:00").toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
  let h = `<section class="mybottle"><h2 class="sh">${n ? "My bottle" : "About this paint"}</h2><div class="rows">`;
  if (n) h += `<div class="row fact"><span class="rt"><strong>Bottles</strong></span><span class="cnt"><button class="ib" data-act="qty" data-id="${id}" data-by="-1" aria-label="One bottle fewer" ${n < 2 ? "disabled" : ""}>${icon("minus")}</button><b>${n}</b><button class="ib" data-act="qty" data-id="${id}" data-by="1" aria-label="One more bottle">${icon("plus")}</button></span></div>
<div class="row fact"><span class="rt"><strong>Opened</strong>${m.checked ? `<small>Checked, still good on ${d(m.checked)}</small>` : ""}</span>${m.opened ? "" : `<button class="link" data-act="opened" data-id="${id}">Today</button>`}<input class="in" type="date" data-ch="opened" data-id="${id}" value="${esc(m.opened || "")}" max="${today()}" aria-label="Date opened"></div>`;
  h += `<div class="fact col"><span class="rt"><strong>${COVERS[c]}</strong><small>${m.rate ? "Your coverage rating" : "Usual for this range. Tap to rate it yourself"}</small></span><div class="cover" role="group" aria-label="Coverage">${[1, 2, 3, 4].map((k) => `<button data-act="rate" data-id="${id}" data-v="${k}" aria-pressed="${m.rate === k}" class="${!m.rate && c === k ? "guess" : ""}" aria-label="${COVERS[k]}"><i style="--c:${p.h};--o:${[0, 0.22, 0.52, 0.8, 1][k]}"></i></button>`).join("")}</div></div><div class="row fact"><span class="rt"><strong>${FINISHES[finishOf(p)]}</strong><small>Usual finish when dry</small></span></div></div>`;
  h += `<div class="swrow">${m.sw ? `<button data-act="zoom" data-ph="${esc(m.sw)}" class="swpic" aria-label="My painted swatch, open larger"><img data-ph="${esc(m.sw)}" alt=""></button>` : ""}${p.s ? `<figure class="swpic"><img src="catalog/swatch/${id}.webp" alt="${esc(p.n)} painted by the maker"></figure>` : ""}<div><strong>${m.sw ? "My painted swatch" : p.s ? "Painted by the maker" : "What it really looks like"}</strong><small>${m.sh ? "The app uses the color you picked from it." : m.sw ? "Pick its color and the app matches with that instead." : "Paint a swatch, photograph it, and the app can match with its real color."}</small><div class="btns"><button class="btn sm" data-act="swatch" data-id="${id}">${icon("camera")}${m.sw ? "New swatch" : "Add my swatch"}</button>${m.sw ? `<button class="btn sm" data-act="swatch-pick" data-id="${id}">Pick its color</button><button class="btn sm" data-act="swatch-x" data-id="${id}">Remove</button>` : ""}</div></div></div></section>`;
  return h;
}

export function customForm(id) {
  const p = (id && S().custom[id]) || { n: "", b: "", r: "", t: "standard", h: "#7A4B2E" };
  const names = [...new Set(C.all().map((x) => x.b).filter(Boolean))].sort();
  return head(id ? "Edit paint" : "Add a paint", { back: "#/paints", lead: id ? "" : "For anything that isn't in the catalog: other brands, old pots, your own mixes." }) + `<form id="customForm" data-id="${esc(id || "")}">
<label class="f"><span>Name</span><input class="in" name="n" required maxlength="80" value="${esc(p.n)}"></label>
<label class="f"><span>Brand</span><input class="in" name="b" list="bl" maxlength="60" value="${esc(p.b)}"><datalist id="bl">${names.map((n) => `<option>${esc(n)}</option>`).join("")}</datalist></label>
<label class="f"><span>Range</span><input class="in" name="r" maxlength="60" value="${esc(p.r)}"></label>
<label class="f"><span>Type</span><select name="t">${Object.entries(C.TYPES).map(([k, l]) => `<option value="${k}" ${p.t === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
<label class="f"><span>Color</span><input class="in" type="color" name="h" value="${p.h}"></label><button class="btn pri">Save paint</button></form>`;
}
export { deltaE, paletteSteps, chip, row };
