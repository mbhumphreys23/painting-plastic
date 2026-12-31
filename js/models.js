// Your models: what you have, how many, and how far along each one is.
import { S, STAGES, models, total, stageOf, recipe, palettes, guides } from "./store.js";
import { shot, invHead, palCard } from "./paints.js";
import { esc, icon, head, searchBox, empty, plural, openSheet, listThumb } from "./ui.js";
import { guideCard } from "./guides.js";
import * as Tm from "./timer.js";
import { view as spinView } from "./spin.js";
import { spinButton } from "./palettes.js";
import { armyCard, names, badgeOf } from "./armies.js";
import { badge } from "./badge.js";

export const mv = { q: "", stage: "", by: "army", edit: false };
const label = Object.fromEntries(STAGES);
const BY = [["army", "Army"], ["stage", "Stage"], ["name", "A to Z"], ["new", "Recently added"]];

// One bar for a whole set: each stage takes its share, from bare plastic to finished.
export const stageBar = (n, tot) => `<span class="stages" aria-hidden="true">${STAGES.map(([k]) => (n[k] ? `<i class="st-${k}" style="flex:${n[k]}"></i>` : "")).join("")}${tot ? "" : `<i class="st-boxed" style="flex:1"></i>`}</span>`;
export const tally = () => { const n = {}; for (const m of models()) for (const [k] of STAGES) n[k] = (n[k] || 0) + (m.n[k] || 0); return { n, all: Object.values(n).reduce((a, b) => a + b, 0) }; };
export const said = (m) => { const t = total(m); if (t === 1) return label[stageOf(m)]; if (m.n.done === t) return `All ${t} finished`; if (!m.n.done) return Object.keys(m.n).filter((k) => m.n[k]).length === 1 ? `${t}, ${label[stageOf(m)].toLowerCase()}` : `${t} models`; return `${m.n.done} of ${t} finished`; };

export function modelRow(m, { plain = false } = {}) {
  return `<li class="row"><a class="rmain" href="#/model/${m.id}">${listThumb(m.photos[0], "models")}<span class="rt"><strong>${esc(m.name || "Unnamed model")}</strong><small>${esc([plain ? "" : m.army, said(m)].filter(Boolean).join(", "))}</small>${stageBar(m.n, total(m))}</span>${icon("next")}</a></li>`;
}
export function modelsList() {
  const q = mv.q.trim().toLowerCase();
  const ms = models().filter((m) => (!mv.stage || m.n[mv.stage]) && (!q || `${m.name} ${m.army} ${m.game} ${m.spot} ${m.notes}`.toLowerCase().includes(q)));
  if (!ms.length) return `<p class="lead">No models match.</p>`;
  const az = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
  if (mv.by === "new") return `<ul class="rows">${ms.sort((a, b) => b.created - a.created).map((m) => modelRow(m)).join("")}</ul>`;
  if (mv.by === "name") return `<ul class="rows">${ms.sort(az).map((m) => modelRow(m)).join("")}</ul>`;
  const g = new Map(); for (const m of ms.sort(az)) { const k = mv.by === "stage" ? stageOf(m) : m.army || ""; g.has(k) ? g.get(k).push(m) : g.set(k, [m]); }
  const keys = mv.by === "stage" ? STAGES.map((s) => s[0]).filter((k) => g.has(k)) : [...g.keys()].sort((a, b) => !a - !b || a.localeCompare(b));
  return keys.map((k) => `<div class="grp"><h2 class="gh">${mv.by === "army" && k ? `<a class="ga" href="#/army/${encodeURIComponent(k)}">${badge(badgeOf(k))}<span>${esc(k)}</span>${icon("next")}</a>` : `<span>${esc(mv.by === "stage" ? label[k] : "No army set")}</span>`}<small>${g.get(k).reduce((n, m) => n + total(m), 0)}</small></h2><ul class="rows">${g.get(k).map((m) => modelRow(m, { plain: mv.by === "army" })).join("")}</ul></div>`).join("");
}
export function list() {
  const { n, all } = tally();
  let h = invHead("models");
  if (!all) return h + empty("Add your first models", "Log a single character or a whole box. Each one moves from not built to finished as you work, so you always know what's left.", `<div class="btns"><a class="btn pri" href="#/new-model">Add a model</a><button class="btn" data-act="m-bulk">Add several at once</button></div>`);
  h += `<div class="split-top"><div class="tallyline"><p class="big-line">${n.done ? `${n.done} of ${plural(all, "model")} finished` : `${plural(all, "model")}, none finished yet`}</p>${stageBar(n, all)}</div><div class="btns"><a class="btn pri" href="#/new-model">${icon("plus")}Add a model</a><button class="btn" data-act="m-bulk">Add several</button><a class="btn" href="#/armies">${icon("army")}Armies</a></div></div>`;
  if (models().length > 5) h += searchBox("Search my models", mv.q);
  h += `<div class="pills">${[["", "All"], ...STAGES].filter(([k]) => !k || n[k]).map(([k, l]) => `<button data-act="m-stage" data-v="${k}" aria-pressed="${mv.stage === k}">${k ? `<i class="key st-${k}"></i>` : ""}${l} <small>${k ? n[k] : all}</small></button>`).join("")}</div>`;
  h += `<div class="bar"><label>Sort by<select data-ch="m-by">${BY.map(([k, l]) => `<option value="${k}" ${mv.by === k ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>`;
  return h + `<div id="list">${modelsList()}</div>`;
}

const lists = (key) => [...new Set(models().map((m) => m[key]).filter(Boolean))].sort().map((x) => `<option>${esc(x)}</option>`).join("");
const fields = (m, live) => {
  const f = (k, l, ph, req) => `<label class="f"><span>${l}</span><input class="in" ${live ? `data-in="m-${k}"` : ""} name="${k}" ${req ? "required" : ""} list="dl-${k}" maxlength="80" value="${esc(m[k] || "")}" placeholder="${ph}"></label>`;
  return f("name", "Name", "Intercessors, Ork Warboss…", true).replace('list="dl-name"', "") + `<div class="two">${f("army", "Army or faction", "Blood Angels")}${f("game", "Game", "Warhammer 40,000")}</div><div class="two">${f("spot", "Where it's kept", "Shelf 2, blue case")}<label class="f"><span>Points</span><input class="in" type="number" ${live ? `data-in="m-pts"` : ""} name="pts" min="0" max="9999" inputmode="numeric" value="${+m.pts || ""}" placeholder="For the whole unit"></label></div><datalist id="dl-army">${lists("army")}</datalist><datalist id="dl-game">${lists("game")}</datalist><datalist id="dl-spot">${lists("spot")}</datalist>`;
};
export function form() {
  const last = models()[0];
  return head("Add a model", { back: "#/models" }) + `<form id="modelForm" class="sheetish">${fields({ army: last?.army, game: last?.game })}<div class="two"><label class="f"><span>How many</span><input class="in" type="number" name="count" min="1" max="500" value="1" inputmode="numeric" required></label><label class="f"><span>Stage</span><select name="stage">${STAGES.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label></div><button class="btn pri">Add to my inventory</button></form>`;
}
export function bulkSheet() {
  openSheet(`<h2 id="sheetT">Add several at once</h2><p class="lead">One set per line. Put the number first if there's more than one.</p><form id="bulkForm"><label class="f"><span>Models</span><textarea class="in" name="list" rows="7" required placeholder="10 Intercessors&#10;3 Outriders&#10;Captain in Gravis Armour"></textarea></label><div class="two"><label class="f"><span>Army or faction</span><input class="in" name="army" list="dl-b" maxlength="80"><datalist id="dl-b">${lists("army")}</datalist></label><label class="f"><span>Stage</span><select name="stage">${STAGES.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label></div><button class="btn pri">Add to my inventory</button></form>`);
}

export function model(id) {
  const m = S().models[id]; if (!m) return head("Model not found", { back: "#/models" });
  const t = total(m), linked = m.links.map(recipe).filter(Boolean), pals = linked.filter((r) => S().palettes[r.id]), gs = linked.filter((r) => S().guides[r.id]);
  let h = head("", { back: "#/models", right: mv.edit ? `<button class="btn pri" data-act="m-edit">Done</button>` : `<button class="btn" data-act="m-edit">${icon("edit")}Edit</button>` });
  let left = `<div class="big">${m.photos.length ? m.photos.map((ph, i) => `<button data-act="zoom" data-ph="${esc(ph)}" aria-label="Photo ${i + 1} of ${m.photos.length}, open larger">${shot(ph)}</button>`).join("") : `<button class="nophoto" data-act="m-photo" data-id="${id}">${icon("camera")}Add a photo</button>`}</div>`;
  left += mv.edit ? `<div class="under">${fields(m, true)}<label class="f"><span>Notes</span><textarea class="in" data-in="m-notes" placeholder="Kit parts used, magnets, what's missing…">${esc(m.notes)}</textarea></label><div class="btns"><button class="btn" data-act="m-photo" data-id="${id}">${icon("camera")}Add photos</button>${m.photos.length ? `<button class="btn" data-act="m-photo-x" data-id="${id}">Remove this photo</button>` : ""}<button class="btn bad" data-act="m-del" data-id="${id}">${icon("trash")}Delete</button></div></div>`
    : `<div class="under"><h1>${esc(m.name || "Unnamed model")}</h1><p class="meta">${m.army ? `<a class="link" href="#/army/${encodeURIComponent(m.army)}">${esc(m.army)}</a>` : ""}${esc([m.army && m.game ? "" : null, m.game, +m.pts ? `${m.pts} points` : ""].filter((x) => x != null && x !== "").map((x, i) => (i || m.army ? `, ${x}` : x)).join(""))}</p>${m.spot ? `<p class="meta">Kept in: ${esc(m.spot)}</p>` : ""}${m.notes ? `<p class="notes">${esc(m.notes)}</p>` : ""}<div class="btns">${m.photos.length ? `<button class="btn" data-act="m-photo" data-id="${id}">${icon("camera")}Add photos</button><button class="btn" data-act="sc-from" data-id="${id}">${icon("palettes")}Test a color scheme</button>` : ""}${m.photos.length > 1 ? `<a class="btn" href="#/compare/${id}">${icon("compare")}Before and after</a><button class="btn" data-act="fm-story" data-id="${id}">${icon("film")}Make a film</button>` : ""}${m.photos.length ? `<a class="btn" href="#/values/${id}">${icon("value")}Check contrast</a>` : ""}${spinButton(m)}</div>${Tm.box(m)}${m.spin ? spinView(m.spin) : ""}</div>`;
  const discs = (k, n) => `<span class="discs" aria-hidden="true">${n > 30 ? "" : Array.from({ length: n }, () => `<i class="st-${k}"></i>`).join("")}</span>`;
  let right = `<section class="first"><div class="sh"><h2>${said(m)}</h2><span class="cnt"><button class="ib" data-act="m-less" aria-label="One model fewer" ${t < 2 ? "disabled" : ""}>${icon("minus")}</button><b>${t}</b><button class="ib" data-act="m-more" aria-label="One more model">${icon("plus")}</button></span></div>${stageBar(m.n, t)}
<ul class="rows steps">${STAGES.map(([k, l], i) => { const n = m.n[k] || 0; return `<li class="row stagerow ${n ? "" : "none"}"><span class="rt"><strong>${l}</strong>${discs(k, n)}</span><b class="count">${n}</b><button class="ib" data-act="m-move" data-from="${k}" data-by="-1" aria-label="Move one back from ${l.toLowerCase()}" ${n && i ? "" : "disabled"}>${icon("back")}</button>${i < STAGES.length - 1 ? `<button class="btn sm" data-act="m-move" data-from="${k}" data-by="1" ${n ? "" : "disabled"} aria-label="Move one to ${STAGES[i + 1][1].toLowerCase()}">Move on</button>${t > 1 ? `<button class="btn sm" data-act="m-move" data-from="${k}" data-by="1" data-all="1" ${n > 1 ? "" : "disabled"} aria-label="Move all ${n} to ${STAGES[i + 1][1].toLowerCase()}">All</button>` : ""}` : ""}</li>`; }).join("")}</ul></section>`;
  right += `<section><div class="sh"><h2>Paints and guides</h2>${palettes().length + guides().length ? `<button data-act="m-links">${linked.length ? "Change" : "Link one"}</button>` : ""}</div>`;
  const first = linked.find((r) => r.sections.some((s) => s.steps.length)); if (first) right += `<a class="btn pri stepgo" href="#/bench/${first.id}">${icon("steps")}Paint it step by step</a>`;
  right += linked.length ? `${gs.length ? `<div class="gcards">${gs.map(guideCard).join("")}</div>` : ""}${pals.length ? `<div class="pals">${pals.map(palCard).join("")}</div>` : ""}` : `<p class="lead">Link the palette or guide you're painting these from and it opens from here.</p><div class="btns"><button class="btn" data-act="m-palette" data-id="${id}">Make a palette for these</button><a class="btn" href="#/new-guide">Add a guide</a></div>`;
  return h + `<div class="split"><div class="stick">${left}</div><div>${right}</section></div></div>`;
}
export function linkSheet(m) {
  const li = (r, sub) => `<li class="row"><button class="rmain" data-act="m-link" data-id="${r.id}" aria-pressed="${m.links.includes(r.id)}">${listThumb(r.photos[0], S().guides[r.id] ? "guides" : "palettes")}<span class="rt"><strong>${esc(r.name || "Untitled")}</strong><small>${sub}</small></span><span class="tick">${icon("check")}</span></button></li>`;
  openSheet(`<h2 id="sheetT">Painting ${esc(m.name)} from</h2><ul class="rows">${guides().map((g) => li(g, "Guide")).join("")}${palettes().map((p) => li(p, "Palette")).join("")}</ul><div class="addbar"><button class="btn pri" data-act="close-sheet">Done</button></div>`, "tall");
}
