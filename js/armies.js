// Armies: a page for each force, with its own badge, points painted, roster, and an honest date for when it'll be done.
import * as St from "./store.js";
import * as C from "./catalog.js";
import { STAGES } from "./store.js";
import { stageBar, said } from "./models.js";
import { badge, guess, random, color, SHAPES, PATTERNS, EMBLEMS } from "./badge.js";
import * as Em from "./emblem.js";
import { choosePaint } from "./pickpaint.js";
import { long, local } from "./timer.js";
import * as F from "./forge.js";
import * as K from "./card.js";
import { forArmy, games } from "./games.js";
import { $, app, esc, icon, head, empty, plural, listThumb, openSheet, closeSheet, toast, finish } from "./ui.js";

const key = (n) => String(n || "").trim().toLowerCase();
export const idOf = (n) => "a-" + (key(n).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "army");
export const saved = (n) => St.S().armies[idOf(n)];
/** The army's own record, made the first time something about it is changed. */
export const ensure = (n) => saved(n) || St.make("armies", { id: idOf(n), name: n.trim() });
export const unitsOf = (n) => St.models().filter((m) => key(m.army) === key(n));
export function names() { const m = new Map(); for (const x of [...St.models().map((y) => y.army), ...St.listOf("armies").map((a) => a.name)]) if (key(x) && !m.has(key(x))) m.set(key(x), x.trim()); return [...m.values()].sort((a, b) => a.localeCompare(b)); }

const paintsOf = (ms) => { const n = new Map(); for (const m of ms) for (const r of m.links.map(St.recipe).filter(Boolean)) for (const i of St.palettePaints(r)) n.set(i, (n.get(i) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).map((x) => C.paint(x[0])).filter((p) => !p.gone); };
export const badgeOf = (n) => saved(n)?.badge || guess(n, paintsOf(unitsOf(n)).filter((p) => C.kind(p) === "solid").slice(0, 2).map((p) => p.id));
/** Everything counted up for one army. Points count by how much of each unit is finished. */
export function sum(n) {
  const ms = unitsOf(n), c = {}; let pts = 0, won = 0, mins = 0;
  for (const m of ms) { const t = St.total(m); for (const [k] of STAGES) c[k] = (c[k] || 0) + (m.n[k] || 0); pts += +m.pts || 0; won += Math.round((+m.pts || 0) * (m.n.done || 0) / (t || 1)); mins += St.spent(m); }
  const all = Object.values(c).reduce((a, b) => a + b, 0); return { ms, n: c, all, done: c.done || 0, left: all - (c.done || 0), pts, won, mins };
}
const WEEK = 7 * 864e5;
/** How many models a week it takes to make the date, against how many you've really been finishing. */
export function plan(left, by, fins, now = Date.now()) {
  const pace = fins.filter((f) => now - new Date(f.d + "T12:00").getTime() < 8 * WEEK).reduce((k, f) => k + f.k, 0) / 8, weeks = by ? (new Date(by + "T23:59").getTime() - now) / WEEK : 0;
  return { pace, weeks, need: by && weeks > 0 ? left / weeks : 0, on: pace > 0 && left ? local(now + left / pace * WEEK) : "", late: by ? weeks <= 0 : false };
}
const allFins = () => St.models().flatMap((m) => m.fin || []);
const num = (x) => (x >= 10 ? Math.ceil(x) : Math.ceil(x * 10) / 10);
const day = (d) => new Date(d + "T12:00").toLocaleDateString([], { month: "long", day: "numeric", ...(d.slice(0, 4) === local(Date.now()).slice(0, 4) ? {} : { year: "numeric" }) });

const link = (n) => `#/army/${encodeURIComponent(n)}`;
export const armyCard = (n) => { const s = sum(n); return `<a class="armyc" href="${link(n)}">${badge(badgeOf(n))}<span class="rt"><strong>${esc(n)}</strong><small>${s.all ? `${s.done} of ${plural(s.all, "model")} finished${s.pts ? `, ${s.won.toLocaleString()} of ${s.pts.toLocaleString()} points` : ""}` : "No models yet"}</small>${stageBar(s.n, s.all)}</span></a>`; };
export function list() {
  const ns = names();
  return head("Armies", { back: "#/models", right: ns.length ? `<button class="btn" data-act="ar-new">${icon("plus")}Raise an army</button>` : "" }) + (ns.length ? `<div class="armies">${ns.map(armyCard).join("")}</div>` : empty("Raise your first army", "Name it, design its badge, and give it a date to be ready by. Any model you mark with the same army joins it.", `<button class="btn pri" data-act="ar-new">Raise an army</button>`));
}

export function army(n) {
  const a = saved(n), s = sum(n), b = badgeOf(n), t = a?.test && St.S().tests[a.test], ps = paintsOf(s.ms), pl = plan(s.left, a?.by, allFins());
  let h = head("", { back: "#/armies", right: `<button class="ib" data-act="ar-share" data-v="${esc(n)}" aria-label="Share a picture of this army">${icon("share")}</button><button class="btn" data-act="ar-edit" data-v="${esc(n)}">${icon("edit")}Edit</button>` });
  h += `<div class="ahero" style="--c:${color(b.a)};--c2:${color(b.b)}"><button class="abadge" data-act="ar-badge" data-v="${esc(n)}" aria-label="Change the badge">${badge(b)}</button><div><h1>${esc(n)}</h1>${a?.motto ? `<p class="motto">${esc(a.motto)}</p>` : ""}<p class="meta">${s.all ? (s.left ? `${plural(s.left, "model")} to go` : "Fully painted. Take them all to the table.") : "No models here yet"}</p></div>${t ? `<a class="afig" href="#/test/${t.id}" aria-label="The test model these are painted from">${F.holder(t)}</a>` : ""}</div>`;
  if (s.all) h += `<div class="statl">${[["Models", s.all], ["Finished", s.done], ...(s.pts ? [["Points", s.pts.toLocaleString()], ["Painted", s.won.toLocaleString()]] : []), ...(s.mins ? [["Hours", Math.round(s.mins / 60) || "<1"]] : [])].map(([l, v]) => `<div><b>${v}</b>${l}</div>`).join("")}</div><div class="bigbar">${stageBar(s.n, s.all)}</div>`;
  let left = "", right = "";
  if (s.left) {
    const said = a?.by ? (pl.late ? `<strong>${day(a.by)} has passed.</strong> ${plural(s.left, "model")} still to finish. Set a new date and carry on.` : `<strong>Ready by ${day(a.by)}</strong> means ${num(pl.need)} ${num(pl.need) === 1 ? "model" : "models"} a week. ${pl.pace ? (pl.pace >= pl.need ? `You've been finishing ${num(pl.pace)}, so you're on course.` : `You've been finishing ${num(pl.pace)}. At that rate it's ${day(pl.on)}.`) : "Finish one and the app starts tracking your pace."}`) : pl.pace ? `At the rate you've been finishing models lately, ${num(pl.pace)} a week, this army is done around <strong>${day(pl.on)}</strong>.` : "Pick a date, a game night or a tournament, and see what it takes each week.";
    left += `<section class="first"><div class="sh"><h2>${a?.by ? "The deadline" : "When will it be done?"}</h2></div><p class="plan ${a?.by && !pl.late && pl.pace >= pl.need && pl.pace ? "ok" : ""}">${said}</p><label class="f inline"><span>Ready by</span><input class="in" type="date" data-ch="ar-by" data-v="${esc(n)}" value="${esc(a?.by || "")}"></label></section>`;
  }
  left += forArmy(n);
  if (ps.length) left += `<section><h2 class="sh">Its colors</h2><div class="strip tall">${ps.slice(0, 10).map((p) => `<i style="background:${finish(p)}"></i>`).join("")}</div><p class="lead" style="margin-top:10px">${esc(ps.slice(0, 6).map((p) => p.n).join(", "))}${ps.length > 6 ? ` and ${ps.length - 6} more` : ""}.</p></section>`;
  if (!t) left += `<section><h2 class="sh">Its test model</h2><p class="lead">Paint a 3D model in this army's colors and it stands at the top of this page.</p><div class="btns"><a class="btn" href="#/tests">${icon("forge")}Paint a test model</a></div></section>`;
  right += `<section class="first"><div class="sh"><h2>Roster</h2>${s.ms.length ? `<button data-act="ar-pts" data-v="${esc(n)}">${s.pts ? "Change points" : "Add points"}</button>` : ""}</div>${s.ms.length ? `<ul class="rows roster">${[...s.ms].sort((x, y) => (+y.pts || 0) - (+x.pts || 0) || x.name.localeCompare(y.name)).map((m) => `<li class="row"><a class="rmain" href="#/model/${m.id}">${listThumb(m.photos[0], "models")}<span class="rt"><strong>${esc(m.name || "Unnamed model")}</strong><small>${esc(said(m))}</small>${stageBar(m.n, St.total(m))}</span>${+m.pts ? `<span class="cv"><b>${(+m.pts).toLocaleString()}</b>points</span>` : ""}</a></li>`).join("")}</ul>` : `<p class="lead">Add models and set their army to ${esc(n)}.</p>`}<div class="btns"><button class="btn ${s.ms.length ? "" : "pri"}" data-act="ar-add" data-v="${esc(n)}">${icon("plus")}Add a model to it</button></div></section>`;
  return h + `<div class="split armyp"><div>${right}</div><div>${left}</div></div>`;
}

// ---------- badge maker ----------
const bg = { name: "", b: null };
const swatch = (k, l) => `<button data-act="bd-col" data-k="${k}"><i style="background:${color(bg.b[k])}"></i><small>${l}</small><strong>${/^#/.test(bg.b[k]) ? "Any color" : esc(C.paint(bg.b[k]).n)}</strong></button>`;
const row = (k, all, title) => `<h3>${title}</h3><div class="bdrow" role="group" aria-label="${title}">${Object.entries(all).map(([v, [n]]) => `<button data-act="bd-set" data-k="${k}" data-v="${v}" aria-pressed="${bg.b[k] === v && !(k === "icon" && bg.b.text)}" aria-label="${n}" title="${n}">${badge({ ...bg.b, text: "", ...(k === "icon" ? { shape: "round", pat: "plain" } : {}), [k]: v })}</button>`).join("")}</div>`;
/** Emblems of your own: this badge's, then ones your other armies wear. */
const owns = () => { const l = [bg.b, ...St.listOf("armies").map((a) => a.badge)].filter((b) => b && Em.safe(b.img)), seen = new Set(); return l.filter((b) => !seen.has(b.src || b.img) && seen.add(b.src || b.img)); };
const HOWS = [["one", "One color"], ["full", "Its own colors"], ["fill", "Fill the badge"]];
const ownRow = () => { const l = owns(), on = bg.b.icon === "own" && !bg.b.text; return `<h3>Your own emblem</h3><div class="bdrow" role="group" aria-label="Your own emblem"><button class="bdadd" data-act="bd-pick">${icon("camera")}<span>${l.length ? "Another" : "Add a picture"}</span></button>${l.map((b, i) => `<button data-act="bd-own" data-v="${i}" aria-pressed="${on && b.img === bg.b.img}" aria-label="Your emblem ${i + 1}">${badge({ ...bg.b, shape: "round", pat: "plain", text: "", icon: "own", img: b.img, how: b.how })}</button>`).join("")}</div>${on ? `<div class="seg bdhow" role="group" aria-label="How it looks">${HOWS.map(([k, n]) => `<button data-act="bd-how" data-v="${k}" aria-pressed="${bg.b.how === k}">${n}</button>`).join("")}</div>` : l.length ? "" : `<p class="lead bdtip">A logo, a drawing or a photo. A plain background is cut away for you.</p>`}`; };
const reshape = async (src, how) => { const r = await Em.shape(src, how); Object.assign(bg.b, { icon: "own", text: "", src, img: r.img, how: r.how }); if ($("#bdBox")) redo(); };
const maker = () => `<div class="bdtop"><div class="bdbig">${badge(bg.b, `${bg.name} badge`)}</div><div class="bdcols">${swatch("a", "Field")}${swatch("b", "Pattern")}${swatch("c", "Emblem")}${swatch("rim", "Rim")}</div></div>${row("icon", EMBLEMS, "Emblem")}${ownRow()}${row("shape", SHAPES, "Shape")}${row("pat", PATTERNS, "Pattern")}<label class="f" style="margin-top:16px"><span>Or a number or initials</span><input class="in" id="bdText" maxlength="3" value="${esc(bg.b.text)}" placeholder="VII"></label>`;
function openMaker(n) { if (n) Object.assign(bg, { name: n, b: { ...badgeOf(n) } }); openSheet(`<h2 id="sheetT">Badge for ${esc(bg.name)}</h2><div id="bdBox">${maker()}</div><div class="addbar"><button class="btn" data-act="bd-roll">${icon("dice")}Surprise me</button><button class="btn pri" data-act="bd-save">Save the badge</button></div>`, "tall"); }
const redo = () => { const s = [...document.querySelectorAll(".bdrow")].map((e) => e.scrollLeft); $("#bdBox").innerHTML = maker(); document.querySelectorAll(".bdrow").forEach((e, i) => { e.scrollLeft = s[i]; }); };

async function picture(n) {
  const s = sum(n), a = saved(n), rowsN = s.ms.slice(0, 10), t = a?.test && St.S().tests[a.test], H = 640 + rowsN.length * 84 + 130, { c, x } = await K.sheet(1080, H), b = badgeOf(n);
  const g = x.createLinearGradient(0, 0, 0, 520); g.addColorStop(0, color(b.a)); g.addColorStop(1, K.col("ground")); x.globalAlpha = 0.55; x.fillStyle = g; x.fillRect(0, 0, 1080, 520); x.globalAlpha = 1;
  const im = await K.image(URL.createObjectURL(new Blob([badge(b).replace("<svg ", '<svg width="540" height="620" ')], { type: "image/svg+xml" }))); if (im) x.drawImage(im, 50, 56, 270, 310);
  const fig = t && await K.image(await F.picture(t, { w: 480, h: 576 })); if (fig) x.drawImage(fig, 680, 10, 400, 480);
  x.fillStyle = K.col("ink"); x.font = K.big(92); let y = K.lines(x, n, 350, 150, fig ? 370 : 680, 88, 2); x.fillStyle = K.col("dim"); x.font = K.txt(36); if (a?.motto) y = K.lines(x, a.motto, 350, y - 20, fig ? 360 : 680, 42, 2);
  x.fillStyle = K.col("ink"); x.font = K.big(54); x.fillText(s.left ? `${s.done} of ${s.all} finished${s.pts ? `, ${s.won.toLocaleString()} points painted` : ""}` : `All ${s.all} finished${s.pts ? `, ${s.pts.toLocaleString()} points` : ""}`, 56, 500);
  let X = 56; const W = 968; x.fillStyle = K.col("panel") || "#333"; x.fillRect(56, 528, W, 26); for (const [k, col] of [["done", K.col("act")], ["painting", K.col("act")], ["primed", K.col("dim")], ["built", K.col("line")]]) { const w = W * (s.n[k] || 0) / (s.all || 1); x.globalAlpha = k === "painting" ? 0.5 : 1; x.fillStyle = col; x.fillRect(X, 528, w, 26); X += w; } x.globalAlpha = 1;
  rowsN.forEach((m, i) => { const Y = 640 + i * 84; x.strokeStyle = K.col("line"); x.lineWidth = 2; x.beginPath(); x.moveTo(56, Y + 22); x.lineTo(1024, Y + 22); x.stroke(); x.fillStyle = K.col("ink"); x.font = K.txt(38, 650); x.fillText(K.fit(x, m.name, 560), 56, Y); x.textAlign = "right"; x.fillStyle = K.col("dim"); x.font = K.txt(32); x.fillText(`${said(m)}${+m.pts ? `, ${m.pts} pts` : ""}`, 1024, Y); x.textAlign = "left"; });
  x.fillStyle = K.col("dim"); x.font = K.big(32); x.fillText("Painting Plastic", 56, H - 42); return c;
}
export const act = {
  "ar-new": () => openSheet(`<h2 id="sheetT">Raise an army</h2><form id="armyForm"><label class="f"><span>What's it called?</span><input class="in" name="name" required maxlength="60" placeholder="3rd Company, the Rust Hounds…"></label><label class="f"><span>Motto</span><input class="in" name="motto" maxlength="90" placeholder="If you have one"></label><button class="btn pri">Raise it</button></form>`),
  "ar-edit": ({ v }) => { const a = saved(v); openSheet(`<h2 id="sheetT">Edit ${esc(v)}</h2><form id="armyForm" data-was="${esc(v)}"><label class="f"><span>Name</span><input class="in" name="name" required maxlength="60" value="${esc(v)}"></label><label class="f"><span>Motto</span><input class="in" name="motto" maxlength="90" value="${esc(a?.motto || "")}"></label><div class="btns"><button class="btn pri">Save</button><button type="button" class="btn" data-act="ar-badge" data-v="${esc(v)}">Change the badge</button>${a?.test ? `<button type="button" class="btn" data-act="ar-notest" data-v="${esc(v)}">Take off its test model</button>` : ""}${a && !unitsOf(v).length ? `<button type="button" class="btn bad" data-act="ar-del" data-v="${esc(v)}">${icon("trash")}Remove</button>` : ""}</div></form>`); },
  "ar-del": ({ v }) => { closeSheet(); app.undoable(`${v} removed`, () => { delete St.S().armies[idOf(v)]; St.save(true); }); app.go("#/armies"); },
  "ar-notest": ({ v }) => { closeSheet(); St.edit("armies", ensure(v).id, (a) => { delete a.test; }); },
  "ar-badge": ({ v }) => openMaker(v),
  "ar-add": ({ v }) => { const m = St.newModel({ name: "", army: v, game: unitsOf(v)[0]?.game || "" }); St.save(true); app.editModel(m.id); },
  "ar-pts": ({ v }) => openSheet(`<h2 id="sheetT">Points for each unit</h2><p class="lead">For the whole unit, at the size you own.</p><form id="ptsForm">${unitsOf(v).map((m) => `<label class="ptsr"><span class="rt"><strong>${esc(m.name)}</strong><small>${plural(St.total(m), "model")}</small></span><input class="in" type="number" name="${m.id}" min="0" max="9999" inputmode="numeric" value="${+m.pts || ""}"></label>`).join("")}<div class="addbar"><button class="btn pri">Save points</button></div></form>`, "tall"),
  "ar-share": async ({ v }) => { toast("Making the picture…"); await app.hand(await K.png(await picture(v)), K.file(v), v); },
  "bd-set": ({ k, v }) => { bg.b[k] = v; if (k === "icon") bg.b.text = ""; redo(); },
  "bd-col": ({ k }) => { const say = { a: "Field", b: "Pattern", c: "Emblem", rim: "Rim" }[k]; choosePaint(`${say} color`, (p) => { if (p) bg.b[k] = p.id; openMaker(); }, { none: "Keep what it has" }); },
  "bd-pick": async () => { const [f] = await app.pick("#file"); if (!f) return; try { await reshape(await Em.read(f)); } catch (e) { toast(e.message || "That picture couldn't be opened."); } },
  "bd-own": ({ v }) => { const { img, src, how } = owns()[v]; Object.assign(bg.b, { icon: "own", text: "", img, src, how }); redo(); },
  "bd-how": async ({ v }) => { try { await reshape(bg.b.src || bg.b.img, v); } catch (e) { toast(e.message); } },
  "bd-roll": () => { const { icon: was, img, src, how } = bg.b; bg.b = random(C.owned().filter((p) => ["solid", "metal"].includes(C.kind(p)))); if (img) Object.assign(bg.b, { img, src, how }); if (was === "own") bg.b.icon = "own"; redo(); }, // an emblem of your own stays on
  "bd-save": () => { closeSheet(); St.edit("armies", ensure(bg.name).id, (a) => { a.badge = bg.b; }); toast("Badge saved"); },
};
export const input = { bdText: (t) => { bg.b.text = t.value.trim().slice(0, 3); $(".bdbig").innerHTML = badge(bg.b); } };
export const changed = { "ar-by": (t) => St.edit("armies", ensure(t.dataset.v).id, (a) => { if (t.value) a.by = t.value; else delete a.by; }) };
export const submit = {
  armyForm: (f, form) => {
    const name = f.get("name").trim(), motto = f.get("motto").trim(), was = form.dataset.was; if (!name) return; closeSheet();
    if (was && was !== name) { const old = ensure(was), { id, ...rest } = structuredClone(old), look = badgeOf(was); unitsOf(was).forEach((m) => { m.army = name; m.updated = Date.now(); }); games(was).forEach((g) => { g.army = name; g.updated = Date.now(); }); delete St.S().armies[old.id]; if (saved(name)) St.edit("armies", idOf(name), (a) => { a.motto = motto || a.motto; }, true); else St.make("armies", { badge: look, ...rest, id: idOf(name), name, motto }); St.save(true); location.replace(link(name)); return; }
    St.edit("armies", ensure(name).id, (a) => { if (motto) a.motto = motto; else delete a.motto; }); if (!was) { app.go(link(name)); toast(`${name} raised`); }
  },
  ptsForm: (f) => { closeSheet(); app.undoable("Points saved", () => { for (const [id, v] of f) { const m = St.S().models[id]; if (!m) continue; if (+v > 0) m.pts = Math.round(+v); else delete m.pts; m.updated = Date.now(); } St.save(); }); },
};
export { long };
