// Painting time: a clock for each palette and model, and the bar that shows while one is running.
import { S, spent, timed } from "./store.js";
import { $, esc, icon, openSheet, plural } from "./ui.js";

export const long = (m) => (m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h${Math.round(m % 60) ? ` ${Math.round(m % 60)} min` : ""}`);
const clock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)), p = (n) => String(n).padStart(2, "0"); return `${Math.floor(s / 3600) ? Math.floor(s / 3600) + ":" : ""}${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
export const since = () => clock(Date.now() - S().run.t);

export function box(x) {
  const on = S().run?.id === x.id, m = spent(x);
  return `<div class="tbox"><span class="rt"><small>Painting time</small><strong>${m || !on ? long(m) : "Just started"}</strong></span>${m ? `<button class="link" data-act="t-log" data-id="${x.id}">Sessions</button>` : `<button class="link" data-act="t-add" data-id="${x.id}">Add time</button>`}<button class="btn ${on ? "pri" : ""}" data-act="${on ? "t-stop" : "t-start"}" data-id="${x.id}">${icon(on ? "stop" : "play")}${on ? `<span data-clock>${since()}</span>` : "Start"}</button></div>`;
}
let tick = 0;
/** Shows the running clock on every screen, and keeps it moving. */
export function bar() {
  const el = $("#run"), r = S().run, x = r && timed(r.id);
  document.body.classList.toggle("running", !!x); el.hidden = !x; clearInterval(tick);
  if (!x) return;
  const pal = !!S().palettes[r.id];
  el.innerHTML = `<a href="#/${pal ? "palette" : "model"}/${r.id}"><i class="live"></i><span>${esc(x.name || "Untitled")}</span></a><b data-clock>${since()}</b><button class="ib" data-act="t-stop" aria-label="Stop the painting timer">${icon("stop")}</button>`;
  tick = setInterval(() => { if (S().run) document.querySelectorAll("[data-clock]").forEach((e) => { e.textContent = since(); }); }, 1000);
}
const field = (v = "") => `<div class="two"><label class="f"><span>Hours</span><input class="in" type="number" name="h" min="0" max="99" inputmode="numeric" value="${v === "" ? "" : Math.floor(v / 60)}"></label><label class="f"><span>Minutes</span><input class="in" type="number" name="m" min="0" max="59" inputmode="numeric" value="${v === "" ? "" : v % 60}"></label></div>`;
export const forgot = (m) => openSheet(`<h2 id="sheetT">Were you painting all that time?</h2><p class="lead">The timer ran for ${long(m)}. Set how long you really painted.</p><form id="stopForm">${field(120)}<div class="btns"><button class="btn pri">Save this time</button><button type="button" class="btn" data-act="t-drop">Don't save any</button></div></form>`);
export const addSheet = (id) => openSheet(`<h2 id="sheetT">Add painting time</h2><form id="timeForm" data-id="${id}">${field()}<label class="f"><span>Day</span><input class="in" type="date" name="d" value="${local(Date.now())}" max="${local(Date.now())}" required></label><button class="btn pri">Add time</button></form>`);
export const local = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export function logSheet(id) {
  const x = timed(id), l = [...(x.log || [])].sort((a, b) => b.t - a.t);
  openSheet(`<h2 id="sheetT">${esc(x.name || "Untitled")}</h2><p class="lead">${long(spent(x))} over ${plural(l.length, "session")}.</p><ul class="rows">${l.map((e) => `<li class="row" style="min-height:56px"><span class="rt"><strong>${long(e.m)}</strong><small>${new Date(e.t).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</small></span><button class="ib" data-act="t-x" data-id="${id}" data-log="${esc(e.id)}" aria-label="Remove this session">${icon("trash")}</button></li>`).join("")}</ul><div class="btns"><button class="btn" data-act="t-add" data-id="${id}">${icon("plus")}Add time by hand</button></div>`);
}
