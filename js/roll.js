// Can't choose? Roll for what to paint next. The die is loaded: things you've started and armies with a deadline come up more.
import * as St from "./store.js";
import { saved } from "./armies.js";
import { local } from "./timer.js";
import { $, app, esc, icon, head, empty, listThumb } from "./ui.js";

export const ro = { min: 60, army: "", got: null, face: 20, last: "" };
const DO = { boxed: ["Build", "Clippers, glue, and a podcast.", 30], built: ["Prime", "Check for mold lines first.", 20], primed: ["Lay down the base coats on", "Big areas first, neat edges later.", 60], painting: ["Finish", "It's already on the desk. One more push.", 90] };
const TIMES = [[30, "Half an hour"], [60, "An hour"], [180, "All evening"]];
/** Everything that could be next, each with how likely it is. */
export function table(ms, min, now = Date.now()) {
  return ms.flatMap((m) => Object.keys(DO).filter((k) => m.n[k]).map((k) => {
    const wait = (now - (m.updated || m.created)) / 864e5, by = saved(m.army)?.by, soon = by && by >= local(now) ? Math.max(0, 1 - (new Date(by) - now) / (60 * 864e5)) : 0;
    const w = (k === "painting" ? 5 : k === "primed" ? 3 : 2) * (DO[k][2] <= min ? 2 : 0.4) * (1 + Math.min(1, wait / 90)) * (1 + 2 * soon); return { m, k, w, why: soon > 0.3 ? `${m.army} is due soon.` : wait > 60 ? `It's been waiting ${Math.round(wait / 30)} months.` : "" };
  }));
}
export const pick = (t, r = Math.random()) => { let x = r * t.reduce((n, o) => n + o.w, 0); return t.find((o) => (x -= o.w) <= 0) || t.at(-1); };
const many = (k, min) => (k === "painting" ? Math.max(1, Math.round(min / 60)) : k === "primed" ? Math.max(1, Math.round(min / 25)) : Math.max(1, Math.round(min / 12)));
const die = () => `<svg class="d20" id="d20" viewBox="0 0 120 130" aria-hidden="true"><path d="M60 4 112 34v62L60 126 8 96V34z" class="f0"/><path d="M60 4 28 42h64z" class="f1"/><path d="M28 42 60 96 92 42z" class="f2"/><path d="M8 34 28 42 60 4zM8 34v62l20-54z" class="f3"/><path d="M112 34 92 42 60 4zM112 34v62L92 42z" class="f4"/><path d="M8 96l52 0L28 42zM112 96H60l32-54z" class="f3"/><path d="M8 96l52 30V96zM112 96 60 126V96z" class="f4"/><text x="60" y="72" text-anchor="middle">${ro.face}</text></svg>`;
export function screen() {
  const all = St.models().filter((m) => m.n.done !== St.total(m)), armies = [...new Set(all.map((m) => m.army).filter(Boolean))].sort(), g = ro.got && St.S().models[ro.got.m.id] ? ro.got : null;
  const h = head("Roll for it", { back: "#/tools", lead: "Too much on the pile to choose from? Let the die decide." });
  if (!all.length) return h + empty("Nothing left to roll for", "Every model you've logged is finished. Add something new to the pile.", `<a class="btn pri" href="#/new-model">Add a model</a>`);
  const k = g && Math.min(g.m.n[g.k] || 1, many(g.k, ro.min)), rec = g && g.m.links.map(St.recipe).find((r) => r && St.paletteSteps(r).length);
  return h + `<div class="rollw"><button class="dbtn" data-act="ro-go" aria-label="Roll the die">${die()}</button>${g ? `<div class="rolled" role="status"><h2>${DO[g.k][0]} ${St.total(g.m) > 1 ? `${k === 1 ? "one" : k} of your ` : ""}${esc(g.m.name || "unnamed model")}</h2><p>${DO[g.k][1]} ${esc(g.why)}</p>${listThumb(g.m.photos[0], "models")}<div class="btns"><button class="btn pri" data-act="ro-start" data-id="${g.m.id}">${icon("play")}Start the timer</button>${rec && ["primed", "painting"].includes(g.k) ? `<a class="btn" href="#/bench/${rec.id}">${icon("steps")}Paint it step by step</a>` : ""}<button class="btn" data-act="ro-go">Roll again</button></div></div>` : `<p class="lead">Tap the die.</p>`}</div>
<section><h2 class="sh">How long have you got?</h2><div class="seg" role="group" aria-label="Time">${TIMES.map(([v, l]) => `<button data-act="ro-min" data-v="${v}" aria-pressed="${ro.min === v}">${l}</button>`).join("")}</div>${armies.length > 1 ? `<div class="pills wrap" role="group" aria-label="Army">${["", ...armies].map((a) => `<button data-act="ro-army" data-v="${esc(a)}" aria-pressed="${ro.army === a}">${esc(a || "Any army")}</button>`).join("")}</div>` : ""}</section>`;
}
let going = 0;
export const act = {
  "ro-min": ({ v }) => { ro.min = +v; app.render(); }, "ro-army": ({ v }) => { ro.army = v; app.render(); },
  "ro-go": () => {
    if (going) return; let t = table(St.models().filter((m) => m.n.done !== St.total(m) && (!ro.army || m.army === ro.army)), ro.min); if (!t.length) { ro.army = ""; return app.render(); }
    if (t.length > 1) t = t.filter((o) => `${o.m.id}${o.k}` !== ro.last) ; const got = pick(t), d = $("#d20"); ro.last = `${got.m.id}${got.k}`; const end = () => { going = 0; ro.got = got; ro.face = 1 + Math.floor(Math.random() * 20); app.render(); navigator.vibrate?.(30); };
    if (!d || matchMedia("(prefers-reduced-motion:reduce)").matches) return end(); d.classList.add("rolling"); const x = $("text", d); going = setInterval(() => { x.textContent = 1 + Math.floor(Math.random() * 20); }, 70); setTimeout(() => { clearInterval(going); end(); }, 950);
  },
  "ro-start": ({ id }) => { St.startClock(id); app.go(`#/model/${id}`); },
};
