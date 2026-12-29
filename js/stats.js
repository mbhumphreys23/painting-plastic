// Your numbers, and a check on pots that may have dried out.
import { S, mine, bottles, models, palettes, palettePaints, spent, total, STAGES, today } from "./store.js";
import { FAMILIES } from "./color.js";
import * as C from "./catalog.js";
import { long } from "./timer.js";
import { esc, head, empty, plural, pot, chip, sub, icon, rows } from "./ui.js";

const YM = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
/** The last `n` months as [key, short name], oldest first. */
export function months(n = 12, now = new Date()) { return Array.from({ length: n }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - n + 1 + i, 1); return [YM(d), d.toLocaleString("en", { month: "short" }), d.toLocaleString("en", { month: "long", year: "numeric" })]; }); }
export const byMonth = (pairs, ms) => ms.map(([k]) => pairs.filter(([t]) => YM(typeof t === "string" ? t + "T12:00" : t) === k).reduce((n, [, v]) => n + v, 0));

// One bar a month. The tallest and the newest carry their number; the rest show it on hover, focus or tap.
function columns(title, ms, vs, say) {
  const mx = Math.max(...vs); if (!mx) return "";
  const top = vs.indexOf(mx);
  return `<figure class="cols"><figcaption>${title}</figcaption><div class="colp">${vs.map((v, i) => `<button type="button" class="mcol" aria-label="${ms[i][2]}: ${say(v)}" data-say="${esc(`${ms[i][2]}: ${say(v)}`)}"><b>${v && (i === top || i === vs.length - 1) ? say(v).replace(/ (paint|model)s?$/, "") : ""}</b><i style="height:${(100 * v) / mx}%"></i><span>${ms[i][1].slice(0, 1)}</span></button>`).join("")}</div></figure>`;
}
const bars = (rowsOf, say = (n) => n) => { const mx = Math.max(1, ...rowsOf.map((r) => r[1])); return `<div class="hbars">${rowsOf.map(([l, n, col, href]) => `<${href ? `a href="${href}"` : "div"} class="hb"><span>${esc(l)}</span><i><u style="width:${(100 * n) / mx}%;${col ? `background:${col}` : ""}"></u></i><b>${say(n)}</b></${href ? "a" : "div"}>`).join("")}</div>`; };
const tile = (n, l) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`;

export function stats() {
  const own = C.owned(), ms = models(), pals = palettes(), things = [...pals, ...ms], top = head("My stats", { back: "#/tools" });
  if (!own.length && !ms.length) return top + empty("Nothing to count yet", "Add some paints or models and this page fills itself in.", `<a class="btn pri" href="#/catalog">Open the catalog</a>`);
  const pots = own.reduce((n, p) => n + bottles(p.id), 0), mins = things.reduce((n, x) => n + spent(x), 0), made = ms.reduce((n, m) => n + total(m), 0), done = ms.reduce((n, m) => n + (m.n.done || 0), 0);
  const cal = months(), log = things.flatMap((x) => (x.log || []).map((l) => [l.t, l.m])), fin = ms.flatMap((m) => (m.fin || []).map((f) => [f.d, f.k])), got = own.map((p) => [mine(p.id).added, 1]).filter((x) => x[0]);
  const use = new Map(); for (const p of pals) for (const id of palettePaints(p)) use.set(id, (use.get(id) || 0) + 1);
  const most = [...use].sort((a, b) => b[1] - a[1]).slice(0, 8).filter((x) => x[1] > 1), idle = own.filter((p) => !use.has(p.id)).length;
  const brands = [...own.reduce((m, p) => m.set(p.b, (m.get(p.b) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]), shown = brands.slice(0, 8), more = brands.slice(8).reduce((n, x) => n + x[1], 0);
  const fams = FAMILIES.map(([k, l, c]) => [l, own.filter((p) => C.fam(p) === k).length, c]).filter((x) => x[1]);
  const ranges = C.brands.flatMap((b) => [...b.items.reduce((m, p) => { const r = m.get(p.r) || [0, 0]; r[1]++; if (mine(p.id).own) r[0]++; return m.set(p.r, r); }, new Map())].map(([r, [h, n]]) => [r === b.brand ? r : `${b.brand} ${r}`, h, n])).filter((x) => x[1] > 1 && !/older/.test(x[0])).sort((a, b) => b[1] / b[2] - a[1] / a[2]).slice(0, 6);
  const timedBy = things.map((x) => [x.name || "Untitled", spent(x), "", `#/${S().palettes[x.id] ? "palette" : "model"}/${x.id}`]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const year = String(new Date().getFullYear()), finY = fin.filter((x) => x[0].startsWith(year)).reduce((n, x) => n + x[1], 0);
  let h = top + `<div class="stats">${tile(own.length, own.length === 1 ? "paint" : "paints")}${pots > own.length ? tile(pots, "bottles") : ""}${made ? tile(made, made === 1 ? "model" : "models") + tile(`${Math.round((100 * done) / made)}%`, "of them finished") : ""}${finY ? tile(finY, `finished in ${year}`) : ""}${mins ? tile(long(mins), "spent painting") : ""}</div>`;
  h += `<p id="statSay" class="lead" role="status"></p><div class="statg">`;
  const sec = (t, b, n = "") => (b ? `<section class="first"><h2 class="sh">${t}</h2>${b}${n ? `<p class="lead" style="margin-top:12px">${n}</p>` : ""}</section>` : "");
  h += sec("Time painting", columns("Each month, last 12", cal, byMonth(log, cal), long));
  h += sec("Models finished", columns("Each month, last 12", cal, byMonth(fin, cal), (n) => plural(n, "model")));
  h += sec("Paints added", columns("Each month, last 12", cal, byMonth(got, cal), (n) => plural(n, "paint")));
  if (made) h += sec("Where your models are", bars(STAGES.map(([k, l]) => [l, ms.reduce((n, m) => n + (m.n[k] || 0), 0)])));
  h += sec("Most time spent on", timedBy.length ? bars(timedBy, long) : "");
  if (own.length) h += sec("Brands", bars([...shown, ...(more ? [["Other brands", more]] : [])])) + sec("Colors", bars(fams));
  h += sec("Closest to a full range", ranges.length ? `<div class="hbars">${ranges.map(([l, a, n]) => `<div class="hb"><span>${esc(l)}</span><i><u style="width:${(100 * a) / n}%"></u></i><b>${a} of ${n}</b></div>`).join("")}</div>` : "");
  h += sec("Your most used paints", most.length ? rows(most.map((x) => C.paint(x[0])), (p) => ({ extra: `<b class="flag">In ${plural(use.get(p.id), "palette")}</b>` })) : "", pals.length && idle ? `${plural(idle, "paint")} of yours ${idle === 1 ? "isn't" : "aren't"} in any palette. <button class="link" data-act="see-unused">See them</button>` : "");
  return h + `</div>`;
}

// ---------- old pots ----------
const DAY = 864e5, iso = (t) => new Date(t).toISOString().slice(0, 10);
export const AGES = [[12, "1 year"], [24, "2 years"], [36, "3 years"], [60, "5 years"]];
/** Owned paints not opened, bought or checked within `m` months, the longest ago first: [{ p, from, kind }]. */
export function oldPots(m = S().set.old || 24, now = Date.now()) {
  const cut = iso(now - m * 30.44 * DAY);
  return C.owned().map((p) => { const x = mine(p.id), from = [x.checked, x.opened || (x.added && iso(x.added))].filter(Boolean).sort().at(-1); return { p, from: from || "", kind: x.checked === from ? "checked" : x.opened ? "opened" : "added" }; }).filter((x) => x.from && x.from < cut).sort((a, b) => a.from.localeCompare(b.from));
}
export const day = (d) => new Date(d + "T12:00").toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
export function pots() {
  const m = S().set.old || 24, xs = oldPots(m), own = C.owned(), dated = own.filter((p) => mine(p.id).opened).length;
  const SAID = { checked: "Last checked", opened: "Opened", added: "Added here" };
  let h = head("Check old pots", { back: "#/tools", lead: "Give these a shake and a look. A pot that still flows goes back on the shelf, a dried one goes on your wishlist." }) + `<div class="bar"><label>Ask me after<select data-ch="pot-age">${AGES.map(([k, l]) => `<option value="${k}" ${k === m ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>`;
  if (!xs.length) return h + empty(own.length ? "Nothing to check right now" : "No paints here yet", own.length ? `No paint has gone longer than ${AGES.find((a) => a[0] === m)[1]} without a check. ${dated ? "" : "Set the date you opened a pot on its own page to make this more exact."}` : "Add your paints first.");
  return h + `<h2 class="sh">${plural(xs.length, "pot")} to check</h2><ul class="scards">${xs.slice(0, 80).map(({ p, from, kind }) => `<li class="scard"><a class="rmain" href="#/paint/${encodeURIComponent(p.id)}">${pot(p)}<span class="rt"><strong>${esc(p.n)}</strong><small>${sub(p)}</small><b class="flag">${SAID[kind]} ${day(from)}</b></span></a><div class="sbt"><button class="btn sm" data-act="pot-good" data-id="${esc(p.id)}">${icon("check")}Still good</button><button class="btn sm" data-act="pot-dry" data-id="${esc(p.id)}">Dried out</button></div></li>`).join("")}</ul>${xs.length > 80 ? `<p class="lead">The 80 longest unchecked are shown first.</p>` : ""}`;
}
export { today, chip };
