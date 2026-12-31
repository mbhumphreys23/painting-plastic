// The service record: rank, ribbons, goals, a painting calendar and the journal. All of it is worked out from what you've already logged.
import * as St from "./store.js";
import * as C from "./catalog.js";
import { FAMILIES } from "./color.js";
import { long, local } from "./timer.js";
import { $, app, esc, icon, head, empty, plural, openSheet, closeSheet, toast } from "./ui.js";

const DAY = 864e5, dayOf = (t) => local(t), at = (d) => new Date(d + "T12:00").getTime();
/** Monday of the week a day is in. */
export const weekOf = (d) => { const x = new Date(d + "T12:00"); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return local(x.getTime()); };

/** Everything the record counts, in one pass. */
export function facts(now = Date.now()) {
  const s = St.S(), ms = St.models(), ps = St.palettes(), things = [...ps, ...ms], logs = things.flatMap((x) => (x.log || []).map((l) => ({ ...l, id: x.id, name: x.name })));
  const fins = ms.flatMap((m) => (m.fin || []).map((f) => ({ ...f, id: m.id, name: m.name }))), days = new Map(), hit = (d, k, v) => { const x = days.get(d) || { m: 0, k: 0 }; x[k] += v; days.set(d, x); };
  for (const l of logs) hit(dayOf(l.t), "m", l.m); for (const f of fins) hit(f.d, "k", f.k); for (const j of Object.values(s.journal)) hit(j.d, "k", 0);
  // Weeks in a row with something in them. This week only counts once it has something, and never breaks the run.
  const weeks = new Set([...days].filter(([, v]) => v.m || v.k).map(([d]) => weekOf(d))), run = (from) => { let n = 0; for (let d = from; weeks.has(d); d = weekOf(local(at(d) - 7 * DAY))) n++; return n; };
  const this_ = weekOf(dayOf(now)), prev = weekOf(local(at(this_) - 7 * DAY)), streak = run(weeks.has(this_) ? this_ : prev); let best = 0; for (const w of weeks) if (!weeks.has(weekOf(local(at(w) + 7 * DAY)))) best = Math.max(best, run(w));
  const own = C.owned(), used = new Set(ps.flatMap(St.palettePaints)), all = ms.reduce((n, m) => n + St.total(m), 0), done = ms.reduce((n, m) => n + (m.n.done || 0), 0);
  const armies = new Map(); for (const m of ms) { const k = m.army.trim().toLowerCase(); if (!k) continue; const a = armies.get(k) || [0, 0]; a[0] += St.total(m); a[1] += m.n.done || 0; armies.set(k, a); }
  return { days, logs, fins, streak, best, all, done, mins: logs.reduce((n, l) => n + l.m, 0), own: own.length, brands: new Set(own.map((p) => p.b)).size, pals: ps.length, palDone: ps.filter((p) => p.status === "done").length, armies: [...armies.values()].filter(([t, d]) => t >= 5 && t === d).length, unit: Math.max(0, ...ms.map((m) => m.n.done || 0)), night: logs.filter((l) => new Date(l.t).getHours() < 4).length, longest: Math.max(0, ...logs.map((l) => l.m)), photos: [...ps, ...ms, ...Object.values(s.journal)].reduce((n, x) => n + x.photos.length, 0), fams: new Set(own.map(C.fam)).size, usedPct: own.length >= 20 ? Math.floor(100 * own.filter((p) => used.has(p.id)).length / own.length) : 0, games: Object.keys(s.games).length, wins: Object.values(s.games).filter((g) => g.out === "w").length, tests: Object.values(s.tests).filter((t) => Object.values(t.parts).some((x) => x.b)).length, notes: Object.keys(s.journal).length, pile: all >= 10 ? Math.floor(100 * done / all) : 0 };
}

// ---------- ribbons ----------
// [key, name, what it's for, how it's counted, the steps, the stripes from the edge to the middle]
const h = (m) => Math.floor(m / 60);
export const RIBBONS = [
  ["models", "Battle Ready", "models finished", (f) => f.done, [1, 10, 50, 100, 250, 500], ["#7D1A1C", "#E2D3AE", "#7D1A1C"]], ["hours", "Long Watch", "hours painted", (f) => h(f.mins), [1, 10, 50, 100, 250, 500], ["#1F3F73", "#1F3F73", "#C8A24A"]],
  ["streak", "Steady Hand", "weeks in a row", (f) => f.best, [2, 4, 8, 16, 26, 52], ["#2F5B34", "#D9D2BC", "#2F5B34", "#1E2226"]], ["armies", "Conqueror", "armies of five or more, all painted", (f) => f.armies, [1, 2, 3, 5], ["#C8A24A", "#7D1A1C", "#1E2226"]],
  ["unit", "Assembly Line", "finished in a single unit", (f) => f.unit, [5, 10, 20, 40], ["#6B7048", "#D9CFB4", "#6B7048"]], ["longest", "Marathon", "hours in one sitting", (f) => h(f.longest), [2, 3, 4, 6], ["#D8703A", "#1E2226", "#D8703A"]],
  ["night", "Night Watch", "sessions after midnight", (f) => f.night, [1, 5, 20, 50], ["#12141F", "#4A3F78", "#D9D2BC"]], ["pals", "Scribe", "palettes written down", (f) => f.pals, [1, 5, 15, 40], ["#4A2C63", "#D9D2BC", "#4A2C63", "#C8A24A"]],
  ["palDone", "Master Hand", "palettes finished", (f) => f.palDone, [1, 5, 20, 50], ["#E2D3AE", "#1B5C60", "#E2D3AE"]], ["own", "Quartermaster", "paints owned", (f) => f.own, [10, 50, 100, 250, 500], ["#33383C", "#A9B1B4", "#7D1A1C"]],
  ["brands", "Ambassador", "brands on the shelf", (f) => f.brands, [2, 4, 6, 8], ["#1B5C60", "#D8A93A", "#7D1A1C"]], ["fams", "Full Spectrum", "color families owned", (f) => f.fams, [6, 10, 13], ["#B3202A", "#EDBE2B", "#3B8A45", "#2459B0"]],
  ["usedPct", "No Pot Left Behind", "percent of your paints used in a palette", (f) => f.usedPct, [25, 50, 75, 100], ["#8A5A1E", "#E2D3AE", "#33383C"]], ["pile", "Pile Driver", "percent of your pile painted", (f) => f.pile, [25, 50, 75, 100], ["#1E2226", "#D8703A", "#1E2226", "#D8703A"]],
  ["photos", "War Artist", "photos taken", (f) => f.photos, [1, 10, 50, 150], ["#D9D2BC", "#1F3F73", "#7D1A1C"]], ["tests", "Visionary", "test models painted", (f) => f.tests, [1, 5, 15, 40], ["#178C8C", "#1E2226", "#58D3C4"]], ["games", "Campaigner", "games played", (f) => f.games, [1, 10, 25, 50, 100], ["#33383C", "#7D1A1C", "#D9D2BC"]], ["wins", "Victor", "games won", (f) => f.wins, [1, 5, 15, 40], ["#C8A24A", "#1E2226", "#C8A24A", "#7D1A1C"]], ["notes", "Chronicler", "journal entries written", (f) => f.notes, [1, 10, 50, 150], ["#6E4428", "#E2D3AE", "#6E4428", "#1E2226"]],
];
export const earned = (f = facts()) => RIBBONS.map(([key, name, what, val, steps, cs]) => { const v = val(f), tier = steps.filter((s) => v >= s).length; return { key, name, what, v, tier, steps, cs, next: steps[tier] }; });
/** "1 model finished", not "1 models finished". */
export const what = (n, w) => (n === 1 ? w.replace("armies", "army").replace("entries", "entry").replace(/\b(model|game|hour|week|session|palette|paint|brand|photo)s\b/, "$1") : w);
const ribbon = (r) => { const cs = [...r.cs, ...r.cs.slice(0, -1).reverse()]; let i = 0; const w = 100 / cs.length, g = cs.map((c) => `${c} ${(i++ * w).toFixed(2)}% ${(i * w).toFixed(2)}%`).join(","); return `<span class="ribbon ${r.tier ? "" : "un"}" style="background:repeating-linear-gradient(0deg,rgb(0 0 0/.16) 0 1px,transparent 1px 3px),linear-gradient(90deg,${g})">${r.tier > 1 ? `<i>${"★".repeat(Math.min(5, r.tier - 1))}</i>` : ""}</span>`; };

// ---------- rank ----------
export const RANKS = [[0, "Recruit"], [30, "Trooper"], [100, "Lance Corporal"], [220, "Corporal"], [450, "Sergeant"], [800, "Veteran Sergeant"], [1300, "Lieutenant"], [2000, "Captain"], [3200, "Major"], [5000, "Colonel"], [8000, "General"], [13000, "Marshal"]];
export const renown = (f) => f.done * 10 + h(f.mins) * 4 + f.palDone * 15 + earned(f).reduce((n, r) => n + r.tier * 10, 0);
export function rank(x) { const i = RANKS.filter(([n]) => x >= n).length - 1; return { name: RANKS[i][1], i, next: RANKS[i + 1], from: RANKS[i][0] }; }
const chevrons = (i) => { const n = i % 4, bars = i >= 8 ? 3 : i >= 4 ? 2 : 1; return `<svg class="pips" viewBox="0 0 60 60" aria-hidden="true">${Array.from({ length: Math.min(4, n + 1) }, (_, k) => `<path d="M8 ${26 + k * 9 - n * 3}l22-12 22 12" fill="none" stroke="currentColor" stroke-width="5"/>`).join("")}${bars > 1 ? `<path d="M30 ${bars > 2 ? 2 : 4}l3 6 6 .8-4.500 4.300 1 6.200L30 16.400l-5.500 2.900 1-6.200L21 8.800l6-.8z" fill="currentColor"/>` : ""}</svg>`; };

// ---------- goals ----------
const KIND = { models: ["Finish", "model", (f, a, b) => f.fins.filter((x) => x.d >= a && x.d <= b).reduce((n, x) => n + x.k, 0)], hours: ["Paint for", "hour", (f, a, b) => f.logs.filter((l) => dayOf(l.t) >= a && dayOf(l.t) <= b).reduce((n, l) => n + l.m, 0) / 60], days: ["Paint on", "day", (f, a, b) => [...f.days].filter(([d, v]) => d >= a && d <= b && (v.m || v.k)).length] };
const PER = { week: "this week", month: "this month", year: "this year" };
export function span(per, now = Date.now()) { const d = dayOf(now), y = +d.slice(0, 4), m = +d.slice(5, 7); if (per === "week") { const a = weekOf(d); return [a, local(at(a) + 6 * DAY)]; } if (per === "month") return [`${d.slice(0, 7)}-01`, local(new Date(y, m, 0, 12).getTime())]; return [`${y}-01-01`, `${y}-12-31`]; }
export const goals = () => Object.values(St.S().goals).sort((a, b) => a.created - b.created);
export function goalRow(g, f, edit) {
  const [verb, unit, val] = KIND[g.kind], [a, b] = span(g.per), v = val(f, a, b), left = Math.round((at(b) - at(dayOf(Date.now()))) / DAY), ok = v >= g.n, shown = Math.floor(v * 10) / 10;
  return `<div class="goal ${ok ? "ok" : ""}"><div class="sh"><strong>${verb} ${plural(g.n, unit)} ${PER[g.per]}</strong>${edit ? `<button class="ib" data-act="gl-x" data-id="${g.id}" aria-label="Remove this goal">${icon("x")}</button>` : `<span>${shown} of ${g.n}</span>`}</div><span class="gbar"><i style="width:${Math.min(100, 100 * v / g.n)}%"></i></span><small>${ok ? "Done. Anything more is a bonus." : `${edit ? `${shown} so far, ` : ""}${left ? `${plural(left, "day")} left` : "last day"}`}</small></div>`;
}

// ---------- this week's challenge ----------
/** One small dare a week, picked from what you own, checked against what you log. */
export function challenge(f = facts(), now = Date.now()) {
  const [a, b] = span("week", now), s = St.S(), wk = (t) => { const d = dayOf(t); return d >= a && d <= b; }, logs = f.logs.filter((l) => wk(l.t)), min = (l) => l.reduce((n, x) => n + x.m, 0), pals = St.palettes(), fresh = pals.filter((p) => wk(p.created));
  const ms = St.models(), units = [...new Set(ms.map((m) => m.army.trim()).filter(Boolean))], late = (n) => Math.max(0, ...ms.filter((m) => m.army.trim() === n).flatMap((m) => (m.log || []).map((l) => l.t)).filter((t) => dayOf(t) < a)), lonely = units.filter((n) => ms.some((m) => m.army.trim() === n && St.total(m) > (m.n.done || 0))).sort((x, y) => late(x) - late(y) || x.localeCompare(y))[0];
  const old = new Set(pals.filter((p) => !fresh.includes(p)).flatMap(St.palettePaints));
  const all = [
    ["Paint on three different days", "Fifteen minutes counts.", new Set(logs.map((l) => dayOf(l.t))).size, 3, "#/roll"],
    f.own > 20 && ["Use a paint you've never used", "Put one in a new palette. That pot has waited long enough.", fresh.flatMap(St.palettePaints).filter((p) => !old.has(p) && St.mine(p).own).length, 1, "#/palettes"],
    ms.length && ["Finish something already on the desk", "One model. Any model.", f.fins.filter((x) => x.d >= a && x.d <= b).reduce((n, x) => n + x.k, 0), 1, "#/models"],
    lonely && [`Give ${lonely} an hour`, "They've been waiting the longest.", Math.floor(min(logs.filter((l) => s.models[l.id]?.army.trim() === lonely))), 60, `#/army/${encodeURIComponent(lonely)}`],
    ["Sit down for ninety minutes straight", "Phone face down, playlist on.", Math.max(0, ...logs.map((l) => l.m)), 90, "#/roll"],
    ["Write down how you painted something", "You will forget the recipe. Everyone does.", fresh.filter((p) => St.palettePaints(p).length > 1).length, 1, "#/palettes"],
    ["Write in the journal", "What went right, or what went very wrong.", Object.values(s.journal).filter((j) => j.d >= a && j.d <= b).length, 1, "#/journal"],
    ["Dress up a test model", "Try a scheme you'd never dare on plastic.", Object.values(s.tests).filter((t) => wk(t.created) && Object.values(t.parts).some((x) => x.b)).length, 1, "#/tests"],
  ];
  let i = Math.round(at(a) / (7 * DAY)) % all.length; while (!all[i]) i = (i + 1) % all.length;
  const [name, say, v, n, to] = all[i]; return { name, say, v, n, to, ok: v >= n };
}
export const challengeCard = (f) => { const c = challenge(f); return `<a class="chal ${c.ok ? "ok" : ""}" href="${c.to}">${icon(c.ok ? "check" : "flag")}<span class="rt"><small>This week's challenge</small><strong>${esc(c.name)}</strong><small>${c.ok ? "Done. A new one comes on Monday." : esc(c.say)}</small>${c.n > 1 ? `<span class="gbar"><i style="width:${Math.min(100, 100 * c.v / c.n)}%"></i></span>` : ""}</span></a>`; };

// ---------- calendar ----------
export function calendar(f, weeks = 53, now = Date.now()) {
  const start = weekOf(local(now - (weeks - 1) * 7 * DAY)), today = dayOf(now), out = []; let mon = "", labels = "";
  for (let w = 0; w < weeks; w++) { const first = local(at(start) + w * 7 * DAY), m = first.slice(0, 7); if (m !== mon) { if (w < weeks - 2 && !(w === 0 && +first.slice(8) > 14)) labels += `<span style="grid-column:${w + 1}">${new Date(first + "T12:00").toLocaleString("en", { month: "short" })}</span>`; mon = m; }
    for (let i = 0; i < 7; i++) { const d = local(at(first) + i * DAY); if (d > today) { out.push("<i class=off></i>"); continue; } const x = f.days.get(d), s = x ? x.m + x.k * 25 : 0, l = !s ? 0 : s < 30 ? 1 : s < 75 ? 2 : s < 150 ? 3 : 4; out.push(`<i class="l${l}" data-say="${new Date(d + "T12:00").toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}: ${x && s ? [x.m && long(x.m), x.k && `${plural(x.k, "model")} finished`].filter(Boolean).join(", ") : "no painting"}"></i>`); } }
  return `<div class="calw"><div class="cal" style="--w:${weeks}"><div class="calm">${labels}</div><div class="cald" role="img" aria-label="Painting on ${plural([...f.days].filter(([d, v]) => (v.m || v.k) && d >= start).length, "day")} in the last year">${out.join("")}</div></div></div>`;
}
export const scrollCal = () => document.querySelectorAll(".calw").forEach((e) => { e.scrollLeft = e.scrollWidth; });

// ---------- the record ----------
export function screen() {
  const f = facts(), rs = earned(f), got = rs.filter((r) => r.tier), x = renown(f), k = rank(x), name = St.S().set.name;
  const next = rs.filter((r) => r.next && r.v > 0).sort((a, b) => b.v / b.next - a.v / a.next).slice(0, 3);
  let o = head("Service record", { back: "#/tools", right: `<a class="btn" href="#/journal">${icon("journal")}Journal</a>` });
  o += `<div class="rankc"><span class="rankp">${chevrons(k.i)}</span><div><h2>${k.name}${name ? ` ${esc(name)}` : ""}</h2><p>${k.next ? `${(k.next[0] - x).toLocaleString()} renown to ${k.next[1]}` : "There's no higher rank"}</p><span class="gbar"><i style="width:${k.next ? 100 * (x - k.from) / (k.next[0] - k.from) : 100}%"></i></span></div></div>`;
  o += `<div class="rack-r" aria-hidden="true">${got.length ? got.map(ribbon).join("") : ""}</div>`;
  o += `<div class="statl">${[["Weeks running", f.streak], ["Best run", f.best], ["Hours", h(f.mins)], ["Finished", f.done]].map(([l, n]) => `<div><b>${n}</b>${l}</div>`).join("")}</div>`;
  o += `<section><div class="sh"><h2>Goals</h2><button data-act="gl-new">Set a goal</button></div>${goals().length ? `<div class="goals">${goals().map((g) => goalRow(g, f, true)).join("")}</div>` : `<p class="lead">Pick something small enough to actually hit. Two models a month beats an army by Friday.</p>`}${challengeCard(f)}</section>`;
  o += `<section><h2 class="sh">Painting days</h2>${calendar(f)}<p id="statSay" class="lead" role="status">Tap a day to see what you did.</p></section>`;
  if (next.length) o += `<section><h2 class="sh">Within reach</h2><div class="ribs">${next.map((r) => rib(r)).join("")}</div></section>`;
  return o + `<section><h2 class="sh">Ribbons, ${got.length} of ${rs.length}</h2><div class="ribs">${rs.map((r) => rib(r)).join("")}</div><p class="lead" style="margin-top:16px">Renown is 10 for each finished model, 4 for each hour, 15 for each finished palette, and 10 for each ribbon or star.</p></section><div class="btns"><a class="btn" href="#/year/${new Date().getFullYear()}">${icon("year")}My year in paint</a><a class="btn" href="#/tools/stats">${icon("stats")}All my stats</a></div>`;
}
const rib = (r) => `<div class="rib ${r.tier ? "" : "un"}">${ribbon(r)}<div><strong>${r.name}</strong><small>${r.next ? `${r.v.toLocaleString()} of ${r.next} ${what(r.next, r.what)}` : `${r.v.toLocaleString()} ${r.what}. Every star earned`}</small></div></div>`;

// Which ribbons this device has already congratulated you for.
const SEEN = "painting-plastic-ribbons";
export function cheer() {
  let was; try { was = JSON.parse(localStorage.getItem(SEEN)); } catch { was = null; }
  const now = Object.fromEntries(earned().map((r) => [r.key, r.tier]));
  const up = was && earned().find((r) => r.tier > (was[r.key] || 0));
  if (!was || up || Object.keys(now).some((k) => now[k] !== was[k])) try { localStorage.setItem(SEEN, JSON.stringify(now)); } catch { /* no room */ }
  return up || null;
}
export function award(r) { const el = document.createElement("a"); el.className = "award"; el.href = "#/record"; el.innerHTML = `${ribbon(r)}<span><strong>${r.name}</strong><small>${r.tier > 1 ? "A new star" : "New ribbon"}: ${r.steps[r.tier - 1]} ${what(r.steps[r.tier - 1], r.what)}</small></span>`; el.onclick = () => el.remove(); document.body.append(el); setTimeout(() => el.classList.add("go"), 4200); setTimeout(() => el.remove(), 4700); navigator.vibrate?.([30, 40, 60]); }

// ---------- journal ----------
export const jr = { more: 40 };
export function events() {
  const s = St.S(), out = [], put = (d, kind, html, extra = {}) => out.push({ d, kind, html, ...extra }), a = (to, n) => `<a class="link" href="${to}">${esc(n || "Untitled")}</a>`;
  for (const x of [...St.palettes(), ...St.models()]) { const by = new Map(); for (const l of x.log || []) { const d = dayOf(l.t); by.set(d, (by.get(d) || 0) + l.m); } const to = `#/${s.palettes[x.id] ? "palette" : "model"}/${x.id}`; for (const [d, m] of by) put(d, "play", `Painted ${a(to, x.name)} for ${long(m)}`); }
  for (const m of St.models()) { for (const f of m.fin || []) put(f.d, "check", `Finished ${f.k > 1 ? `${f.k} of ` : ""}${a(`#/model/${m.id}`, m.name)}`, { big: true, ph: m.photos[0] }); put(dayOf(m.created), "models", `Added ${a(`#/model/${m.id}`, m.name)} to the pile`); }
  for (const p of St.palettes()) put(dayOf(p.created), "palettes", `Started the palette ${a(`#/palette/${p.id}`, p.name)}`);
  const got = new Map(); for (const [id, p] of Object.entries(s.paints)) if (p.own && p.added) { const d = dayOf(p.added); got.set(d, [...(got.get(d) || []), id]); } for (const [d, ids] of got) { const ps = ids.map(C.paint).filter((p) => !p.gone); if (ps.length) put(d, "paints", ps.length > 3 ? `Added ${ps.length} paints` : `Added ${ps.map((p) => a(`#/paint/${encodeURIComponent(p.id)}`, p.n)).join(", ")}`, { chips: ps.slice(0, 14) }); }
  for (const g of Object.values(s.games)) put(g.d, "swords", `${{ w: "Beat", d: "Drew against", l: "Lost to" }[g.out]} ${esc(g.foe || "someone")}${g.army ? ` as ${a(`#/army/${encodeURIComponent(g.army)}`, g.army)}` : ""}${g.us || g.them ? `, ${+g.us || 0} to ${+g.them || 0}` : ""}`, { big: g.out === "w" });
  for (const j of Object.values(s.journal)) put(j.d, "journal", "", { j });
  return out.sort((x, y) => y.d.localeCompare(x.d) || !!y.j - !!x.j || !!y.big - !!x.big);
}
export function journal() {
  const ev = events(), shown = ev.slice(0, jr.more), days = new Map(); for (const e of shown) days.set(e.d, [...(days.get(e.d) || []), e]);
  let o = head("Journal", { back: "#/record", right: `<button class="btn pri" data-act="jr-new">${icon("plus")}Write</button>`, lead: "Sessions, finished models and new paints write themselves in. Add your own notes and photos in between." });
  if (!ev.length) return o + empty("Nothing has happened yet", "Paint something, finish something, or just write down what you're planning.", `<button class="btn pri" data-act="jr-new">Write the first entry</button>`);
  o += `<ol class="jr">${[...days].map(([d, l]) => `<li><h2>${new Date(d + "T12:00").toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", ...(d.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: "numeric" }) })}</h2><ul>${l.map((e) => (e.j ? `<li class="note"><p>${esc(e.j.text)}</p>${e.j.photos.map((ph) => `<button data-act="zoom" data-ph="${esc(ph)}" aria-label="Open the photo larger"><img data-ph="${esc(ph)}" alt=""></button>`).join("")}<button class="link" data-act="jr-edit" data-id="${e.j.id}">Edit</button></li>` : `<li class="${e.big ? "big1" : ""}">${icon(e.kind)}<div><span>${e.html}</span>${e.chips ? `<span class="jchips" aria-hidden="true">${e.chips.map((p) => `<i style="background:${p.h}"></i>`).join("")}</span>` : ""}${e.ph ? `<img data-ph="${esc(e.ph)}" alt="">` : ""}</div></li>`)).join("")}</ul></li>`).join("")}</ol>`;
  return o + (ev.length > shown.length ? `<div class="btns"><button class="btn" data-act="jr-more">Show older days</button></div>` : "");
}
const jform = (j) => openSheet(`<h2 id="sheetT">${j ? "Edit this entry" : "Write in the journal"}</h2><form id="jrForm" data-id="${j?.id || ""}"><label class="f"><span>What happened?</span><textarea class="in" name="text" rows="5" placeholder="Tried wet blending on the cloak. Ruined it twice, third time worked…">${esc(j?.text || "")}</textarea></label><label class="f"><span>Day</span><input class="in" type="date" name="d" value="${j?.d || dayOf(Date.now())}" max="${dayOf(Date.now())}" required></label><div class="btns"><button class="btn pri">Save</button><button class="btn" name="photo" value="1">${icon("camera")}Save and add a photo</button>${j ? `<button type="button" class="btn bad" data-act="jr-x" data-id="${j.id}">${icon("trash")}Delete</button>` : ""}</div></form>`);

export const act = {
  "gl-new": () => openSheet(`<h2 id="sheetT">Set a goal</h2><form id="goalForm"><label class="f"><span>I want to</span><select name="kind"><option value="models">finish this many models</option><option value="hours">paint for this many hours</option><option value="days">paint on this many days</option></select></label><div class="two"><label class="f"><span>How many</span><input class="in" type="number" name="n" min="1" max="999" value="2" inputmode="numeric" required></label><label class="f"><span>Every</span><select name="per"><option value="week">Week</option><option value="month" selected>Month</option><option value="year">Year</option></select></label></div><button class="btn pri">Set it</button></form>`),
  "gl-x": ({ id }) => app.undoable("Goal removed", () => { delete St.S().goals[id]; St.save(); }),
  "jr-new": () => jform(), "jr-edit": ({ id }) => jform(St.S().journal[id]), "jr-more": () => { jr.more += 80; app.render(); },
  "jr-x": ({ id }) => { closeSheet(); app.undoable("Entry deleted", () => { delete St.S().journal[id]; St.save(); }); },
};
export const submit = {
  goalForm: (f) => { closeSheet(); St.make("goals", { kind: f.get("kind"), per: f.get("per"), n: Math.max(1, Math.round(+f.get("n")) || 1) }, "g"); St.save(); toast("Goal set"); },
  jrForm: async (f, form, e) => {
    const text = f.get("text").trim(), d = f.get("d"), pic = e.submitter?.name === "photo", id = form.dataset.id; if (!text && !pic) return toast("Write something first, or add a photo."); closeSheet();
    let j = St.S().journal[id]; if (j) St.edit("journal", id, (x) => { x.text = text; x.d = d; }, true); else j = St.make("journal", { text, d, photos: [] }, "j"); St.save();
    if (pic) { const [file] = await app.pick("#file"); if (!file) return; try { const ph = await St.addPhoto(file); St.edit("journal", j.id, (x) => x.photos.push(ph)); } catch (x) { toast(x.message || "That photo couldn't be saved."); } }
  },
};
export { FAMILIES, $ };
