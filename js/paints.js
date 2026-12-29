// Home, your paints, the catalog and a single paint's page.
import { S, mine, usedIn, guidesWith, guides, models, palettes, palettePaints, paletteSteps, today, bottles } from "./store.js";
import { COVERS, FINISHES, coverOf, finishOf } from "./match.js";
import { FAMILIES, ink, deltaE } from "./color.js";
import * as C from "./catalog.js";
import { guideCard, plan } from "./guides.js";
import { stageBar, tally, modelRow } from "./models.js";
import { around } from "./swipe.js";
import { esc, icon, pot, chip, strip, finish, row, rows, head, searchBox, empty, plural, sub } from "./ui.js";

const link = (p) => `#/paint/${encodeURIComponent(p.id)}`;
const card = (p, note) => `<a class="pc" href="${link(p)}">${pot(p)}<strong>${esc(p.n)}</strong><small>${note ?? esc(p.b)}</small></a>`;
export const shot = (ph) => `<span class="shot">${ph ? `<img data-ph="${esc(ph)}" alt="">` : `<span class="nophoto">${icon("camera")}No photo yet</span>`}</span>`;
export const palCard = (p) => { const ps = palettePaints(p).map(C.paint); return `<a class="pal" href="#/palette/${p.id}">${shot(p.photos[0])}${ps.length ? strip(ps) : ""}<strong>${esc(p.name || "Untitled palette")}</strong><small>${esc(p.kit || plural(ps.length, "paint"))}</small></a>`; };

// ---------- home ----------
export let schemeTurn = 0;
export const nextScheme = () => { schemeTurn++; };
export const tonight = () => C.scheme(today() + schemeTurn);

export function home() {
  const own = C.owned(), pals = palettes(), star = pals.find((p) => p.photos.length && p.status === "done") || pals.find((p) => p.photos.length);
  const bench = pals.filter((p) => p.status !== "done" && p !== star), low = own.filter((p) => mine(p.id).low), sch = tonight();
  const recent = [...own].sort((a, b) => (mine(b.id).added || 0) - (mine(a.id).added || 0)).slice(0, 12);
  let h = `<header class="top"><h1 class="word">Painting Plastic</h1><div class="tr"><a class="ib" href="#/settings" aria-label="Settings">${icon("gear")}</a></div></header>`;
  if (star) {
    const ps = palettePaints(star).map(C.paint);
    h += `<a class="hero wide" href="#/palette/${star.id}">${shot(star.photos[0])}<div class="cap"><h2>${esc(star.name || "Untitled palette")}</h2><p>${esc([star.kit, plural(ps.length, "paint")].filter(Boolean).join(", "))}</p></div>${ps.length ? strip(ps) : ""}</a><div class="btns"><button class="btn pri" data-act="new-palette">${icon("plus")}New palette</button></div>`;
  } else {
    const demo = ["#8F1D1F", "#C8A24A", "#2B4C8C", "#E2D3AE", "#3F6B3B", "#5B3A26"];
    h += `<div class="intro"><div class="band tallband" aria-hidden="true">${(own.length > 5 ? recent.slice(0, 7).map(finish) : demo).map((c) => `<span class="bc"><i style="background:${c}"></i></span>`).join("")}</div><h2>Every paint, every model, every recipe</h2><p>Keep track of what you own, follow guides with the paints you have, and remember exactly how you painted it.</p><div class="btns">${own.length ? `<button class="btn pri" data-act="new-palette">Make a palette</button><a class="btn" href="#/new-guide">Add a guide</a>` : `<a class="btn pri" href="#/catalog">Add my paints</a><a class="btn" href="#/import">Import from another app</a>`}</div></div>`;
  }
  const t = tally(), ready = guides().map((g) => [g, plan(g, own)]).filter(([, p]) => p.all.length).sort((a, b) => a[1].none.length - b[1].none.length).slice(0, 3), going = models().filter((m) => m.n.painting || m.n.primed || m.n.built).slice(0, 4);
  h += `<section><div class="searchrow">${searchBox("Search every paint")}<a class="ib big2" href="#/scan" aria-label="Scan a barcode">${icon("scan")}</a></div><div id="results"></div></section><div id="rest">`;
  h += `<section class="inv"><div class="sh"><h2>My inventory</h2></div><div class="invs"><a href="#/paints"><b>${own.length}</b><span>${own.length === 1 ? "paint" : "paints"}${low.length ? `, ${low.length} running low` : ""}</span>${own.length ? strip([...own].sort(C.byColor).filter((_, i, a) => i % Math.ceil(a.length / 40) === 0)) : ""}</a><a href="#/models"><b>${t.all}</b><span>${t.all === 1 ? "model" : "models"}${t.n.done ? `, ${t.n.done} finished` : ""}</span>${t.all ? stageBar(t.n, t.all) : `<em>Add your models</em>`}</a></div></section>`;
  h += `<section><div class="sh"><h2>${ready.length ? "Guides to paint next" : "Paint guides"}</h2>${ready.length ? `<a href="#/guides">All guides</a>` : ""}</div>${ready.length ? `<div class="gcards">${ready.map(([g]) => guideCard(g)).join("")}</div>` : `<p class="lead">Save a guide you found online and see which of its paints you already have.</p><div class="btns"><a class="btn" href="#/new-guide">Add a guide</a></div>`}</section>`;
  if (going.length) h += `<section><div class="sh"><h2>Models in progress</h2><a href="#/models">All models</a></div><ul class="rows">${going.map((m) => modelRow(m)).join("")}</ul></section>`;
  if (bench.length) h += `<section><div class="sh"><h2>Palettes in progress</h2><a href="#/palettes">All palettes</a></div><div class="scrollx bench">${bench.map(palCard).join("")}</div></section>`;
  if (sch) h += `<section><div class="sh"><h2>Try this scheme</h2><button data-act="shuffle">Show another</button></div><p class="lead">${sch.label}, all from paints you own.</p><div class="lad">${sch.parts.map(([part, p]) => `<a href="${link(p)}" style="background:${finish(p)};color:${ink(p.h)}"><span>${part}</span><span>${esc(p.n)}</span></a>`).join("")}</div><div class="btns"><button class="btn" data-act="use-scheme">Start a palette with these</button></div></section>`;
  if (low.length) h += `<section><div class="sh"><h2>Running low</h2><a href="#/paints/low">See all</a></div><div class="scrollx">${low.slice(0, 12).map((p) => card(p)).join("")}</div></section>`;
  if (recent.length) h += `<section><div class="sh"><h2>Newest paints</h2><a href="#/paints">All ${own.length}</a></div><div class="scrollx">${recent.map((p) => card(p)).join("")}</div></section>`;
  return h + `</div>`;
}

// ---------- my inventory: paints ----------
export const view = { q: "", by: "name", lay: "list", brand: "", type: "" };
const BY = [["name", "A to Z"], ["brand", "Brand"], ["type", "Type"], ["color", "Color"], ["new", "Recently added"], ["unused", "Not in a palette"]];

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
const rackHTML = (ps) => `<div class="rack">${ps.map((p) => `<a href="${link(p)}">${pot(p)}<i class="lip" style="background:${finish(p)}"></i><span class="nm">${esc(p.n)}</span></a>`).join("")}</div>`;

export function paintsList(which) {
  let ps = C.all().filter((p) => (which === "wish" ? mine(p.id).wish : which === "low" ? mine(p.id).low : mine(p.id).own));
  if (view.brand) ps = ps.filter((p) => p.b === view.brand);
  if (view.q) return ((r) => (r.length ? (view.lay === "dense" ? denseHTML(r) : view.lay === "rack" ? rackHTML(r) : rows(r)) : `<p class="lead">Nothing here matches “${esc(view.q)}”.</p>`))(C.search(view.q, ps));
  const gs = groupsOf(ps, view.by).filter((g) => g[1].length), rail = view.by === "name" && view.lay === "list" && ps.length > 24;
  if (!gs.length) return `<p class="lead">${view.by === "unused" ? "Every paint here is in a palette." : "Nothing here yet."}</p>`;
  const body = gs.map(([k, g], i) => `<div class="grp">${k ? `<h2 class="gh" id="g-${i}" data-k="${esc(k)}"><span>${esc(k)}</span><small>${g.length}</small></h2>` : ""}${view.lay === "rack" ? rackHTML(g) : view.lay === "dense" ? denseHTML(g) : rows(g)}</div>`).join("");
  if (!rail) return body;
  const have = new Set(gs.map((g) => g[0]));
  return `<div class="railed"><div>${body}</div><div class="rail" id="rail" aria-label="Jump to a letter">${[..."#ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((c) => `<button data-k="${c}" ${have.has(c) ? "" : "disabled"} aria-label="Jump to ${c === "#" ? "numbers" : c}">${c}</button>`).join("")}</div></div>`;
}
export function invHead(on) {
  const n = Object.values(S().paints).filter((p) => p.own).length, m = tally().all;
  return head("My inventory", { right: on === "paints" ? `<a class="ib" href="#/scan" aria-label="Scan bottles">${icon("scan")}</a><a class="btn" href="#/catalog">${icon("plus")}Add</a>` : "" }) + `<nav class="seg" aria-label="My inventory">${[["paints", "Paints", n], ["models", "Models", m]].map(([k, l, c]) => `<a href="#/${k}" data-replace ${on === k ? "aria-current=page" : ""}>${icon(k)}${l} <small>${c}</small></a>`).join("")}</nav>`;
}
export function paints(which = "own") {
  const count = (k) => Object.values(S().paints).filter((p) => p[k]).length;
  const seg = [["own", "", "Owned"], ["low", "/low", "Low"], ["wish", "/wish", "Wishlist"]].map(([k, u, l]) => `<a href="#/paints${u}" data-replace ${which === k ? "aria-current=page" : ""}>${l} <small>${count(k)}</small></a>`).join("");
  let h = invHead("paints") + `<nav class="pills" aria-label="Which paints">${seg}</nav>`;
  if (!count(which)) {
    return h + { own: empty("No paints here yet", "Open a brand in the catalog and tick off the paints you have. It goes quickly.", `<div class="btns"><a class="btn pri" href="#/catalog">Open the catalog</a><a class="btn" href="#/import">Import from another app</a></div>`), low: empty("Nothing is running low", "When a paint is nearly gone, open it and tap Running low. It waits here until you restock."), wish: empty("Your wishlist is empty", "Tap Wishlist on any paint you want to buy. Guides and palettes can add their missing paints here too.") }[which];
  }
  const bs = [...new Set(C.all().filter((p) => mine(p.id)[which]).map((p) => p.b))].sort();
  h += searchBox("Search my inventory", view.q);
  h += `<div class="bar"><label>Sort by<select data-ch="v-by">${BY.map(([k, l]) => `<option value="${k}" ${view.by === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>${bs.length > 1 ? `<select data-ch="v-brand" aria-label="Brand">${["", ...bs].map((b) => `<option value="${esc(b)}" ${view.brand === b ? "selected" : ""}>${esc(b || "All brands")}</option>`).join("")}</select>` : ""}<span class="sp"></span>${which !== "own" ? `<a class="btn" href="#/shop${which === "low" ? "/low" : ""}">${icon("cart")}Buy these</a>` : ""}<button class="ib" data-act="share-list" data-v="${which}" aria-label="Share or export this list">${icon("share")}</button>${layPick(view.lay, "v-lay")}</div>`;
  return h + `<div id="list">${paintsList(which)}</div>`;
}

// ---------- catalog ----------
export const cat = { q: "", range: "", sort: "color", own: "all", lay: "list" };
const FACE = { citadel: ["Mephiston Red"], armypainter: ["Dragon Red"], vallejo: ["Royal Purple"], proacryl: ["Bold Pyrrole Red"], twothincoats: ["Leviathan Blue"], ak: ["Emerald"], p3: ["Arcane Blue"], scale75: ["Blood Red", "Deep Red"], turbodork: ["Emperor's Children"] };
export function catalog() {
  const tiles = C.brands.map((b) => {
    const n = b.items.filter((p) => mine(p.id).own).length, face = b.items.find((p) => FACE[b.key]?.includes(p.n) && p.i) || b.items.find((p) => p.i) || b.items.find((p) => FACE[b.key]?.includes(p.n)) || b.items[0];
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
  const dn = (x) => `<b class="flag ${mine(x.p.id).own ? "ok" : ""}">${[C.closeness(x.d), C.unalike(p, x.p), mine(x.p.id).own ? "you own it" : ""].filter(Boolean).join(", ")}</b>`;
  let left = `<div class="phero">${pot(p)}</div><div class="pname"><h1>${esc(p.n)}</h1>${C.pageColor(p) ? "" : chip(p)}</div><p class="meta">${sub(p)}${p.c ? `, ${esc(p.c)}` : ""}</p>
<div class="acts"><button data-act="own" data-id="${esc(id)}" aria-pressed="${!!m.own}">${icon("check")}${m.own ? "Owned" : "I own it"}</button><button data-act="low" data-id="${esc(id)}" aria-pressed="${!!m.low}">${icon("drop")}Running low</button><button data-act="wish" data-id="${esc(id)}" aria-pressed="${!!m.wish}">${icon("heart")}Wishlist</button><button data-act="to-palette" data-id="${esc(id)}">${icon("palettes")}Add to palette</button></div>
<div class="btns"><button class="btn" data-act="paint-photo" data-id="${esc(id)}">${icon("camera")}${m.photo || p.photo ? "Change my photo" : "Use my photo"}</button>${m.photo ? `<button class="btn" data-act="paint-photo-x" data-id="${esc(id)}">Remove my photo</button>` : ""}${p.u ? `<a class="btn" href="${esc(p.u)}" target="_blank" rel="noopener">See it in a shop</a>` : ""}${S().custom[id] ? `<a class="btn" href="#/new/${id}">Edit</a><button class="btn bad" data-act="custom-x" data-id="${esc(id)}">Delete</button>` : ""}</div>
${bottle(p, m)}<section><label class="f"><span>Notes</span><textarea class="in" data-in="paint-note" data-id="${esc(id)}" placeholder="Thin 2:1, great over Wraithbone…">${esc(m.note || "")}</textarea></label></section>`;
  let right = "";
  if (used.length) right += `<section><h2 class="sh">Used on</h2><div class="scrollx bench">${used.map(palCard).join("")}</div></section>`;
  const inG = guidesWith(id);
  if (inG.length) right += `<section><h2 class="sh">In your guides</h2><div class="gcards">${inG.map(guideCard).join("")}</div></section>`;
  if (nearMine.length) right += `<section><h2 class="sh">Closest in your inventory</h2>${rows(nearMine.map((x) => x.p), (q) => ({ extra: dn(nearMine.find((x) => x.p === q)) }))}</section>`;
  if (eq.length) right += `<section><h2 class="sh">Matches in other brands</h2>${rows(eq.map((x) => x.p), (q) => ({ extra: dn(eq.find((x) => x.p === q)) }))}<p class="lead" style="margin-top:10px">Compared by color first, then by how each range usually dries and covers. Your own coverage rating counts over ours.</p></section>`;
  if (lad && (lad.shadow || lad.highlight)) {
    const st = [["Shadow", lad.shadow?.p], ["This paint", p], ["Highlight", lad.highlight?.p], ["Edge", lad.edge?.p]].filter((x) => x[1]);
    right += `<section><h2 class="sh">Shade and highlight with ${esc(p.b)}</h2><div class="lad" style="grid-template-columns:repeat(${st.length},1fr)">${st.map(([l, q]) => `<a href="${link(q)}" style="background:${q.h};color:${ink(q.h)}"><span>${l}</span><span>${esc(q.n)}</span></a>`).join("")}</div></section>`;
  }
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
