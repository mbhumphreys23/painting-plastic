// Train your eye: name your own paints from a stroke of color, or judge which of two is darker.
import * as St from "./store.js";
import * as C from "./catalog.js";
import { lab, deltaE } from "./color.js";
import { app, esc, icon, head, empty, finish, plural } from "./ui.js";

const MODES = [["name", "Name it"], ["dark", "Which is darker?"]];
export const ey = { mode: "name", q: null, picked: "", run: 0, best: 0 };
const at = (l, r = Math.random()) => l[Math.floor(r * l.length)];
const pool = () => { const own = C.owned(); return (own.length > 11 ? own : C.all().filter((p) => C.current(p) && p.bk === "citadel")).filter((p) => ["solid", "metal"].includes(C.kind(p))); };
/** One question. It gets harder the longer the run: closer colors to choose between, closer darkness to judge. */
export function ask(mode, ps, run = 0, rnd = Math.random) {
  const a = at(ps, rnd()); if (!a) return null;
  if (mode === "dark") {
    const gap = Math.max(4, 26 - run * 2), L = lab(a.h)[0], l = ps.filter((p) => { const d = Math.abs(lab(p.h)[0] - L); return d >= gap * 0.6 && d <= gap * 1.6 && deltaE(p.h, a.h) > 14; }), b = at(l, rnd()) || ps.find((p) => Math.abs(lab(p.h)[0] - L) > 3); if (!b) return null;
    return { mode, a: rnd() < 0.5 ? [a, b] : [b, a], right: L < lab(b.h)[0] ? a.id : b.id };
  }
  const near = ps.filter((p) => p.n !== a.n && p.h !== a.h).map((p) => [p, deltaE(p.h, a.h)]).filter(([, d]) => d > 3).sort((x, y) => x[1] - y[1]).map(([p]) => p), from = near.slice(0, Math.max(6, Math.round(near.length * Math.max(0.06, 0.6 - run * 0.06)))), out = [a];
  while (out.length < 4 && from.length) { const p = from.splice(Math.floor(rnd() * from.length), 1)[0]; if (!out.some((x) => x.n === p.n)) out.push(p); }
  return out.length < 4 ? null : { mode, a: out.map((p) => [rnd(), p]).sort((x, y) => x[0] - y[0]).map((x) => x[1]), show: a, right: a.id };
}
const next = () => { ey.q = ask(ey.mode, pool(), ey.run); ey.picked = ""; };
const best = () => St.S().set.eye?.[ey.mode] || 0;
export function screen() {
  if (!ey.q || ey.q.mode !== ey.mode) next(); const q = ey.q, h = head("Train your eye", { back: "#/tools" });
  if (!q) return h + empty("Not enough paints yet", "Add at least a dozen acrylics or metallics and come back.", `<a class="btn pri" href="#/catalog">Open the catalog</a>`);
  const done = ey.picked, ok = done === q.right, r = C.paint(q.right), seg = `<div class="seg" role="group" aria-label="Game">${MODES.map(([k, n]) => `<button data-act="ey-mode" data-v="${k}" aria-pressed="${ey.mode === k}">${n}</button>`).join("")}</div>`, state = (p) => (!done ? "" : p.id === q.right ? "yes" : p.id === done ? "no" : "off");
  const body = q.mode === "dark" ? `<div class="eyeduo">${q.a.map((p, i) => `<button data-act="ey-pick" data-id="${esc(p.id)}" class="${state(p)}" ${done ? "disabled" : ""} aria-label="${done ? esc(p.n) : i ? "The right one" : "The left one"}"><i style="background:${p.h}"></i>${done ? `<strong>${esc(p.n)}</strong><small>Value ${Math.round(lab(p.h)[0])}</small>` : ""}</button>`).join("")}</div>${done ? `<div class="eyeduo gray" aria-hidden="true">${q.a.map((p) => { const v = Math.round((lab(p.h)[0] / 100) ** 1 * 255); return `<i style="background:rgb(${v},${v},${v})"></i>`; }).join("")}</div>` : ""}`
    : `<div class="eyeshow"><i class="dab d1" style="--c:${finish(q.show)}"></i></div><div class="eyeopts">${q.a.map((p) => `<button class="btn ${state(p)}" data-act="ey-pick" data-id="${esc(p.id)}" ${done ? "disabled" : ""}>${done ? `<i class="chip" style="background:${finish(p)}"></i>` : ""}<span>${esc(p.n)}</span></button>`).join("")}</div>`;
  return h + seg + `<div class="statl eyes"><div><b>${ey.run}</b>In a row</div><div><b>${best()}</b>Your best</div></div>` + body + `<div class="eyesay" role="status">${done ? `<h2>${ok ? at(["Got it", "Sharp", "Correct"], (ey.run % 3) / 3) : `It was ${esc(r.n)}`}</h2><p class="lead">${q.mode === "dark" ? (ok ? "Judging darkness without being fooled by color is most of what makes a paint job read." : "Bright, strong colors look lighter than they are. Squinting helps.") : ok ? "" : "Now you'll remember that one."}</p><button class="btn pri" data-act="ey-next">${ok ? "Next" : "Start a new run"}${icon("next")}</button>` : `<p class="lead">${q.mode === "dark" ? "Tap the darker one." : "Which of your paints is this?"}</p>`}</div>`;
}
export const act = {
  "ey-mode": ({ v }) => { Object.assign(ey, { mode: v, q: null, run: 0 }); app.render(); },
  "ey-pick": ({ id }) => { if (ey.picked) return; ey.picked = id; if (id === ey.q.right) { ey.run++; if (ey.run > best()) { St.S().set.eye = { ...St.S().set.eye, [ey.mode]: ey.run }; St.save(true); } navigator.vibrate?.(12); } app.render(); document.querySelector("[data-act=ey-next]")?.focus({ preventScroll: true }); },
  "ey-next": () => { if (ey.picked !== ey.q.right) ey.run = 0; next(); app.render(); },
};
export { plural };
