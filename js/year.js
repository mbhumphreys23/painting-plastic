// A year in paint: a full-screen look back, and one picture to share.
import * as St from "./store.js";
import * as C from "./catalog.js";
import { FAMILIES, ink } from "./color.js";
import { facts, earned, rank, renown } from "./record.js";
import { long, local } from "./timer.js";
import * as K from "./card.js";
import { games, tally } from "./games.js";
import { $, app, esc, icon, pot, finish, plural, toast } from "./ui.js";

export const yr = { i: 0, y: "" };
/** What happened in one year. */
export function review(y) {
  const f = facts(), inY = (d) => d.startsWith(y), logs = f.logs.filter((l) => inY(local(l.t))), fins = f.fins.filter((x) => inY(x.d)), mins = logs.reduce((n, l) => n + l.m, 0), months = Array(12).fill(0), use = new Map();
  for (const l of logs) months[+local(l.t).slice(5, 7) - 1] += l.m;
  const days = [...f.days].filter(([d, v]) => inY(d) && (v.m || v.k)), top = days.sort((a, b) => b[1].m - a[1].m)[0];
  for (const p of St.palettes().filter((x) => inY(local(x.updated)) || inY(local(x.created)))) for (const i of St.palettePaints(p)) use.set(i, (use.get(i) || 0) + 1);
  const used = [...use].sort((a, b) => b[1] - a[1]).map(([i, n]) => [C.paint(i), n]).filter(([p]) => !p.gone), got = C.owned().filter((p) => St.mine(p.id).added && inY(local(St.mine(p.id).added))).sort(C.byColor), pool = used.length > 4 ? used.map((x) => x[0]) : got, fam = new Map();
  for (const p of pool) { const k = C.fam(p); if (!["white", "black", "grey"].includes(k)) fam.set(k, (fam.get(k) || 0) + 1); }
  const by = new Map(); for (const x of fins) by.set(x.name, (by.get(x.name) || 0) + x.k); const spent = new Map(); for (const l of logs) spent.set(l.name || "Untitled", (spent.get(l.name || "Untitled") || 0) + l.m);
  const kf = [...fam].sort((a, b) => b[1] - a[1])[0]?.[0];
  return { y, mins, sessions: logs.length, days: days.length, top, months, done: fins.reduce((n, x) => n + x.k, 0), units: [...by].sort((a, b) => b[1] - a[1]), used, got, fam: FAMILIES.find((x) => x[0] === kf), fav: pool.filter((p) => C.fam(p) === kf), long: [...spent].sort((a, b) => b[1] - a[1])[0], ribbons: earned(f).filter((r) => r.tier), rank: rank(renown(f)), f };
}
const MON = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"], date = (d) => new Date(d + "T12:00").toLocaleDateString([], { month: "long", day: "numeric" });
function slides(r) {
  const s = [], c = r.fam?.[2] || "#7D1A1C", band = (r.used.length ? r.used.map((x) => x[0]) : r.got).slice(0, 9);
  s.push([c, `<p>Your year in paint</p><h1 class="huge">${r.y}</h1>${band.length ? `<div class="strip" aria-hidden="true">${band.map((p) => `<i style="background:${finish(p)}"></i>`).join("")}</div>` : ""}`]);
  if (r.mins) { const mx = Math.max(...r.months), b = r.months.indexOf(mx); s.push(["#1F3F73", `<p>You sat down to paint ${plural(r.sessions, "time")}, for</p><h1 class="huge">${Math.round(r.mins / 60) || "<1"}<small> ${Math.round(r.mins / 60) === 1 ? "hour" : "hours"}</small></h1><div class="ybars" aria-hidden="true">${r.months.map((m, i) => `<span><i style="height:${100 * m / mx}%" class="${i === b ? "on" : ""}"></i>${MON[i]}</span>`).join("")}</div><p>${new Date(+r.y, b, 1).toLocaleString("en", { month: "long" })} was the big one.${r.top?.[1].m ? ` On ${date(r.top[0])} you painted for ${long(r.top[1].m)}.` : ""}</p>`]); }
  if (r.done) s.push(["#2F5B34", `<p>Off the pile and onto the table</p><h1 class="huge">${r.done}<small> ${r.done === 1 ? "model" : "models"}</small></h1><div class="ysq" aria-hidden="true">${"<i></i>".repeat(Math.min(r.done, 160))}</div><p>${esc(r.units.slice(0, 4).map(([n, k]) => (k > 1 ? `${k} ${n}` : n)).join(", "))}${r.units.length > 4 ? " and more" : ""}.</p>`]);
  if (r.long && r.long[1] > 59) s.push(["#4A2C63", `<p>The one you kept going back to</p><h1>${esc(r.long[0])}</h1><p>${long(r.long[1])} of your year went into it.</p>`]);
  if (r.fam) s.push([c, `<p>Above everything else, your year was</p><h1 class="huge">${r.fam[1].replace(/s$/, "").replace("Bone and flesh", "Bone").toLowerCase()}</h1><div class="ywall" aria-hidden="true">${r.fav.slice(0, 24).map((p) => `<i style="background:${finish(p)}"></i>`).join("")}</div>`]);
  if (r.used[0]) { const [p, n] = r.used[0]; s.push([p.h, `<p>Your paint of the year</p><div class="ypot">${pot(p)}</div><h1>${esc(p.n)}</h1><p>${esc(p.b)}. ${n > 1 ? `It turned up in ${n} palettes.` : "It earned its place."}</p>`]); }
  if (r.got.length) s.push(["#1B5C60", `<p>New on the shelf</p><h1 class="huge">${r.got.length}<small> ${r.got.length === 1 ? "paint" : "paints"}</small></h1><div class="ywall" aria-hidden="true">${r.got.slice(0, 120).map((p) => `<i style="background:${finish(p)}"></i>`).join("")}</div><p>${r.got.length > 60 ? "You might need another rack." : ""}</p>`]);
  const gs = games().filter((g) => g.d.startsWith(r.y)), t = tally(gs); if (gs.length) { const foe = [...gs.reduce((m, g) => (g.foe ? m.set(g.foe, (m.get(g.foe) || 0) + 1) : m), new Map())].sort((a, b) => b[1] - a[1])[0]; s.push(["#7D1A1C", `<p>You took them to the table ${gs.length === 1 ? "once" : `${gs.length} times`} and won</p><h1 class="huge">${t.w}<small> ${t.w === 1 ? "game" : "games"}</small></h1><p>${foe?.[1] > 1 ? `You met ${esc(foe[0])} more than anyone.` : t.w ? "Painted models fight better. Everyone knows it." : "The dice were wrong. The paint was not."}</p>`]); }
  s.push(["#2A3134", `<p>You end ${r.y} as</p><h1>${r.rank.name}${St.S().set.name ? ` ${esc(St.S().set.name)}` : ""}</h1><p>${r.ribbons.length ? `${plural(r.ribbons.length, "ribbon")} on your chest. ` : ""}${r.f.all - r.f.done ? `${plural(r.f.all - r.f.done, "model")} still waiting for next year.` : "Nothing left on the pile."}</p><div class="btns"><button class="btn pri" data-act="yr-share">${icon("share")}Share the picture</button><button class="btn" data-act="yr-first">Watch it again</button></div>`]);
  return s;
}
export function screen(y) {
  y = /^\d{4}$/.test(y || "") ? y : String(new Date().getFullYear()); if (yr.y !== y) Object.assign(yr, { y, i: 0 });
  const s = slides(review(y)); yr.n = s.length; yr.i = Math.min(yr.i, s.length - 1); const [c, h] = s[yr.i], on = ink(c);
  return `<div class="story" style="--c:${c};--on:${on}"><div class="bsegs" aria-hidden="true">${s.map((_, i) => `<button tabindex="-1" data-act="yr-to" data-v="${i}" class="${i < yr.i ? "done" : i === yr.i ? "on" : ""}" style="--c:${on}"></button>`).join("")}</div><header class="btop"><span></span><a class="ib" href="#/record" data-act="back" aria-label="Close">${icon("x")}</a></header><div class="ybody" aria-live="polite">${h}</div><button class="yprev" data-act="yr-go" data-v="-1" aria-label="Back" ${yr.i ? "" : "disabled"}>${icon("back")}</button><button class="ynext" data-act="yr-go" data-v="1" aria-label="Next" ${yr.i < s.length - 1 ? "" : "disabled"}>${icon("next")}</button></div>`;
}
async function picture(y) {
  const r = review(y), { c, x } = await K.sheet(1080, 1690), a = r.fam?.[2] || "#7D1A1C", g = x.createLinearGradient(0, 0, 0, 900); g.addColorStop(0, a); g.addColorStop(1, K.col("ground")); x.fillStyle = g; x.fillRect(0, 0, 1080, 900);
  x.fillStyle = ink(a); x.font = K.txt(44, 600); x.fillText("My year in paint", 60, 120); x.font = K.big(330); x.fillText(y, 50, 400);
  const ps = (r.used.length ? r.used.map((z) => z[0]) : r.got).slice(0, 9); if (ps.length) K.strip(x, ps.map((p) => p.h), 50, 460, 980, 120);
  const cells = [[r.done, "models finished"], [Math.round(r.mins / 60), "hours painting"], [r.days, "painting days"], [r.got.length, "new paints"]].filter(([n]) => n);
  cells.forEach(([n, l], i) => { const X = 60 + (i % 2) * 490, Y = 760 + Math.floor(i / 2) * 210; x.fillStyle = K.col("ink"); x.font = K.big(150); x.fillText(n, X, Y); x.fillStyle = K.col("dim"); x.font = K.txt(38); x.fillText(l, X, Y + 52); });
  let Y = 760 + Math.ceil(cells.length / 2) * 210 + 30; const line = (l, v) => { if (!v) return; x.fillStyle = K.col("dim"); x.font = K.txt(36); x.fillText(l, 60, Y); x.fillStyle = K.col("ink"); x.font = K.big(60); x.fillText(K.fit(x, v, 960), 60, Y + 62); Y += 138; };
  line("Paint of the year", r.used[0]?.[0].n); line("Most time spent on", r.long?.[0]); line("Rank", r.rank.name); x.fillStyle = K.col("dim"); x.font = K.big(34); x.fillText("Painting Plastic", 60, 1646); return c;
}
const go = (i) => { yr.i = Math.max(0, Math.min(yr.n - 1, i)); app.render(); };
export const act = { "yr-go": ({ v }) => go(yr.i + +v), "yr-to": ({ v }) => go(+v), "yr-first": () => go(0), "yr-share": async () => { toast("Making the picture…"); await app.hand(await K.png(await picture(yr.y)), `my-${yr.y}-in-paint.png`, `My ${yr.y} in paint`); } };
export const key = (e) => { if (!$(".story")) return false; const d = { ArrowRight: 1, " ": 1, ArrowLeft: -1 }[e.key]; if (!d || (e.key === " " && e.target.closest?.("button,a"))) return false; e.preventDefault(); go(yr.i + d); return true; };
export function mount() { const el = $(".story"); let x = null; el.onpointerdown = (e) => { x = e.target.closest("button,a") ? null : e.clientX; }; el.onpointerup = (e) => { if (x === null) return; const d = e.clientX - x; x = null; go(yr.i + (Math.abs(d) > 50 ? (d < 0 ? 1 : -1) : e.clientX < innerWidth * 0.3 ? -1 : 1)); }; }
