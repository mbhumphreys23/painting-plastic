// "How long have you got?" A sitting laid out from your own pile, with something small to do while a wash dries.
import * as St from "./store.js";
import * as C from "./catalog.js";
import { where } from "./racks.js";
import { app, esc, icon, pot, head, empty, plural } from "./ui.js";

export const se = { min: 60, skip: 0 };
const TIMES = [[20, "20 min"], [60, "An hour"], [120, "Two hours"], [240, "Evening"]];
// Rough minutes with the brush in hand for one model, then minutes before the next coat. Squads go quicker per model.
const BRUSH = { Primer: 10, Base: 20, Wash: 8, Contrast: 15, Layer: 18, Highlight: 18, "Edge highlight": 20, Drybrush: 8, Glaze: 12, Detail: 12, Weathering: 12, Varnish: 8 }, DRY = { Primer: 20, Wash: 20, Contrast: 25, Weathering: 10, Varnish: 30 };
const near5 = (n) => Math.max(5, Math.round(n / 5) * 5), some = (k, tot) => (tot === 1 ? "" : k === 1 ? "one of " : `${k} of `);
const live = (m) => m.n.done !== St.total(m);

/** Small jobs that fit in a gap: building, cleaning up mold lines and priming. */
function small(ms, room, used) {
  for (const m of ms) for (const [k, verb, each, say] of [["built", "Clean up and prime", 10, "Check for mold lines first."], ["boxed", "Build", 20, "Clippers, glue, and a podcast."]]) {
    if (!m.n[k] || used.has(m.id + k) || each > room) continue;
    used.add(m.id + k); const n = Math.min(m.n[k], Math.floor(Math.min(room, 60) / each)); return { kind: k, name: `${verb} ${some(n, St.total(m))}${m.name || "a model"}`, say, min: n * each, to: `#/model/${m.id}` };
  }
  return null;
}
/** Projects worth sitting down for, best first: a palette being followed, then models ready for paint. */
export function projects() {
  const seen = new Set(), out = [];
  const next = (r) => St.paletteSteps(r).filter((s) => !s.done);
  for (const m of St.models()) { if (!live(m) || !(m.n.painting || m.n.primed)) continue; const r = m.links.map(St.recipe).find((x) => x && St.paletteSteps(x).length && next(x).length); if (r) { if (seen.has(r.id)) continue; seen.add(r.id); } out.push({ m, r, n: m.n.painting || m.n.primed, name: m.name || "Unnamed model", at: Math.max(m.updated, r?.updated || 0), hot: m.n.painting ? 1 : 0 }); }
  for (const r of St.palettes()) if (r.status !== "done" && !seen.has(r.id) && next(r).length) out.push({ r, n: 1, name: r.name || "Untitled palette", at: r.updated, hot: 1 });
  return out.sort((a, b) => b.hot - a.hot || b.at - a.at);
}
/** The sitting itself: rows with a start time, in minutes. Never runs past `min`. */
export function lay(min, p, ms = St.models()) {
  const rows = [], used = new Set(), others = ms.filter((m) => live(m) && m !== p?.m), clean = min >= 60 ? 5 : 0; let t = 0;
  const put = (x) => { rows.push({ at: t, ...x }); t += x.min; }, left = () => min - clean - t;
  if (p?.r) {
    const st = p.r.sections.flatMap((s) => s.steps.filter((x) => !x.done).map((x) => ({ ...x, part: s.name }))), many = 1 + (Math.min(p.n, 5) - 1) * 0.6; let wet = "", dry = 0;
    for (const s of st) {
      if (wet && wet === s.part && dry > 0) { const f = small(others, Math.min(dry, left()), used); if (f) { put({ ...f, gap: true }); dry -= f.min; } if (dry > 0) { if (left() < dry + 5) break; put({ kind: "dry", name: "Let it dry", say: "Tea. Hands off the model.", min: near5(dry), gap: true }); } }
      const need = near5((BRUSH[s.role] || 15) * many); if (need > left()) break;
      put({ kind: "step", name: `${s.role || "Paint"}${s.part ? `, ${s.part.toLowerCase()}` : ""}`, p: s.p, min: need, to: `#/bench/${p.r.id}` }); wet = s.part; dry = DRY[s.role] || 0;
    }
  } else if (p) { const each = p.m.n.painting ? 45 : 25, n = Math.min(p.n, Math.max(1, Math.floor(left() / each))); put({ kind: "paint", name: `${p.m.n.painting ? "Keep painting" : "Lay down the base coats on"} ${some(n, St.total(p.m))}${p.name}`, say: p.m.n.painting ? "Pick one area and finish it." : "Big areas first, neat edges later.", min: Math.max(5, Math.min(left(), n * each)), to: `#/model/${p.m.id}` }); }
  if (rows.at(-1)?.kind === "dry") t -= rows.pop().min; // nothing left to paint after it, so no point waiting
  for (let f; left() >= 10 && (f = small(others, left(), used)); ) put(f);
  if (clean && rows.length) put({ kind: "clean", name: "Wash the brushes", say: "Soap, reshape the tip, lids on.", min: clean });
  return rows;
}
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
export function screen(now = Date.now()) {
  const h = head("How long have you got?", { back: "#/tools" }) + `<div class="seg" role="group" aria-label="Time">${TIMES.map(([v, l]) => `<button data-act="se-min" data-v="${v}" aria-pressed="${se.min === v}">${l}</button>`).join("")}</div>`;
  const ps = projects(), p = ps.length ? ps[se.skip % ps.length] : null, rows = lay(se.min, p);
  if (!rows.length) return h + empty(p ? "The next step needs longer" : "Nothing on the pile yet", p ? "Give it a bit more time, or pick something else." : "Add a model or start a palette, and this fills itself in.", p ? `<button class="btn pri" data-act="se-next">Something else</button>` : `<a class="btn pri" href="#/new-model">Add a model</a>`);
  const pots = [...new Set(rows.map((r) => r.p).filter(Boolean))].map(C.paint).filter((x) => !x.gone), end = rows.at(-1), id = p && (p.m?.id || p.r.id);
  return h + `<section class="ses"><h2 class="sesn">${esc(p ? p.name : "Get ahead on the pile")}</h2><p class="lead">Start now and you're done by ${clock(now + (end.at + end.min) * 6e4)}.</p>
<ol class="sesl">${rows.map((r) => { const x = r.p && C.paint(r.p), a = r.to ? "a" : "div"; return `<li class="${r.gap ? "aside" : ""} k-${r.kind}" style="--n:${r.min}"><span class="sest">${clock(now + r.at * 6e4)}</span><${a} ${r.to ? `href="${r.to}"` : ""}><strong>${esc(r.name)}</strong><small>${x && !x.gone ? `${esc(x.n)}. ` : r.say ? `${esc(r.say)} ` : ""}About ${r.min} min.</small></${a}>${x && !x.gone ? `<i class="sesc" style="background:${x.h}"></i>` : ""}</li>`; }).join("")}</ol>
<div class="btns">${p ? `<button class="btn pri" data-act="se-go" data-id="${id}">${icon("play")}Start</button>` : ""}${ps.length > 1 ? `<button class="btn" data-act="se-next">Something else</button>` : ""}</div></section>${pots.length ? `<section><h2 class="sh">Get these out</h2><ul class="rows">${pots.map((x) => `<li class="row"><a class="rmain" href="#/paint/${encodeURIComponent(x.id)}">${pot(x)}<span class="rt"><strong>${esc(x.n)}</strong><small>${esc(where(x.id) || x.b)}${St.mine(x.id).own ? "" : ". You don't own this one"}</small></span></a></li>`).join("")}</ul></section>` : ""}<p class="lead homeset">Times are guesses for ${p ? plural(Math.min(p.n, 5), "model") : "one model"}. Nobody's checking.</p>`;
}
export const act = {
  "se-min": ({ v }) => { se.min = +v; app.render(); }, "se-next": () => { se.skip++; app.render(); },
  "se-go": ({ id }) => { const p = projects().find((x) => (x.m?.id || x.r.id) === id); if (!p) return; St.startClock(id); app.go(p.r ? `#/bench/${p.r.id}` : `#/model/${p.m.id}`); },
};
