// The recipe book, and recipes that arrive as a link. Each one is measured against the paints you own.
import { newPalette, newGuide, paletteSteps, uid, S } from "./store.js";
import * as C from "./catalog.js";
import { plan, seamBand, verdict } from "./guides.js";
import { data } from "./catalog.js";
import { linkFor, submitURL, unpack, tidyRecipe } from "./share.js";
import { esc, icon, head, searchBox, chip, pot, finish, openSheet } from "./ui.js";

export const bk = { q: "", starters: null, sent: null, off: false, code: "", got: null, bad: "" };
const ids = (r) => ({ ...r, id: r.key || "x", sections: r.sections.map((s, i) => ({ id: "s" + i, name: s.name, steps: s.steps.map((x, j) => ({ id: `${i}-${j}`, ...x })) })) });
export async function load(done) {
  if (!bk.starters) { try { bk.starters = (await data("recipes")).map((x, i) => ids({ ...tidyRecipe(x), key: "s" + i })); } catch { bk.starters = []; } done(); }
  if (!bk.sent) { try { bk.sent = (await data("community")).map((x) => ids({ ...tidyRecipe(x), by: x.by || "a fellow painter", key: x.id })); await need(bk.sent); bk.off = false; } catch { bk.off = true; } done(); }
}
const need = (rs) => { const b = [...new Set(rs.flatMap(paletteSteps).map((s) => C.brandOfId(s.p)).filter(Boolean))]; return b.length ? C.loadCatalog(b) : null; };
const href = (r) => `#/book/${r.key}`;
const inBook = (k) => [...(bk.starters || []), ...(bk.sent || [])].find((x) => x.key === k);
const card = (r) => { const pl = plan(r); return `<a class="gcard" href="${href(r)}">${seamBand(pl)}<span class="gtext"><strong>${esc(r.name || "Untitled recipe")}</strong><small>${esc(r.by ? `Shared by ${r.by}` : r.kit || "Starter recipe")}</small><span class="verdict ${pl.none.length ? "" : "ok"}">${pl.none.length ? "" : icon("check")}${verdict(pl)}</span></span></a>`; };
export function list() {
  const w = bk.q.toLowerCase().split(/\s+/).filter(Boolean), hit = (r) => w.every((x) => `${r.name} ${r.kit} ${r.by || ""} ${paletteSteps(r).map((s) => C.paint(s.p).n).join(" ")}`.toLowerCase().includes(x));
  const a = (bk.sent || []).filter(hit), b = (bk.starters || []).filter(hit);
  return `<h2 class="sh">From other painters</h2>${a.length ? `<div class="gcards">${a.map(card).join("")}</div>` : `<p class="lead">${bk.off ? "These need a connection. Open this page again when you're online." : !bk.sent ? "Looking for shared recipes…" : bk.sent.length ? "None match." : "Nobody has shared one yet. Open one of your palettes, tap Share, and put it in the book to be the first."}</p>`}<section><h2 class="sh">Starter recipes</h2><p class="lead">Common ways to paint these colors, written for the app to get you going.</p>${b.length ? `<div class="gcards">${b.map(card).join("")}</div>` : `<p class="lead">${bk.starters ? "None match." : "Opening the book…"}</p>`}</section>`;
}
export function screen(k) {
  if (k) { const r = inBook(k); return r ? recipe(r, "#/book") : head("Recipe", { back: "#/book" }) + `<p class="lead">${bk.starters && (bk.sent || bk.off) ? "That recipe isn't in the book any more." : "Opening the book…"}</p>`; }
  return head("Recipe book", { back: "#/tools" }) + searchBox("Search recipes and their paints", bk.q) + `<div id="list">${list()}</div>`;
}

// ---------- a recipe someone sent ----------
export async function open(code, done) {
  if (bk.code === code) return; Object.assign(bk, { code, got: null, bad: "" });
  try { const r = ids(await unpack(code)); await need([r]); Object.values(r.own).forEach((p) => C.guest.set(p.id, p)); if (bk.code === code) bk.got = r; } catch (e) { if (bk.code === code) bk.bad = e.message; }
  done();
}
export const shared = () => (bk.bad ? head("Shared recipe", { back: "#/book" }) + `<p class="lead">${esc(bk.bad)}</p>` : bk.got ? recipe(bk.got, "#/book") : head("Shared recipe", { back: "#/book" }) + `<p class="lead">Opening the recipe…</p>`);
function recipe(r, back) {
  const pl = plan(r), fit = new Map(pl.all.map((x) => [x.p.id, x]));
  const step = (s, i) => { const p = C.paint(s.p), f = fit.get(p.id); return `<li class="part"><span class="no">${i + 1}</span><div class="pcard"><a class="pmain" ${p.gone || r.own?.[p.id] ? "" : `href="#/paint/${encodeURIComponent(p.id)}"`}><span class="sw"><i style="background:${finish(p)}"></i>${f?.state === "own" ? "" : f?.use ? `<i style="background:${finish(f.use)}"></i>` : `<i class="gap"></i>`}</span><span class="rt"><span class="role">${esc(s.role)}</span><strong>${esc(p.n)}</strong><small>${esc([p.b, p.r === p.b ? "" : p.r].filter(Boolean).join(", "))}</small>${s.note ? `<em>${esc(s.note)}</em>` : ""}<b class="flag ${f?.use ? "ok" : ""}">${f?.state === "own" ? `${icon("check")}In your inventory` : f?.use ? `Use your ${esc(f.use.n)}` : "You don't have this"}</b></span>${pot(p)}</a></div></li>`; };
  return head("", { back }) + `<div class="split"><div class="stick"><h1>${esc(r.name || "Untitled recipe")}</h1><p class="meta">${esc([r.kit, r.by ? `Shared by ${r.by}` : bk.got === r ? "Shared recipe" : "Starter recipe"].filter(Boolean).join(", "))}</p><div class="result"><h2>${verdict(pl)}</h2></div><div class="btns"><button class="btn pri" data-act="bk-save" data-id="${r.id}">Save to my palettes</button><button class="btn" data-act="bk-guide" data-id="${r.id}">Save as a guide</button></div>${r.notes ? `<p class="notes">${esc(r.notes)}</p>` : ""}</div><div>${r.sections.map((s) => `<div class="sech"><h2>${esc(s.name || "Paints")}</h2></div><ol class="recipe">${s.steps.map(step).join("")}</ol>`).join("")}</div></div>`;
}
const current = (id) => inBook(id) || bk.got;
/** Copies it into your own palettes or guides. Paints only its author has come along as paints of yours. */
export function keep(id, guide) {
  const r = current(id); if (!r) return null;
  for (const p of Object.values(r.own || {})) if (!S().custom[p.id]) S().custom[p.id] = { ...p };
  const sections = r.sections.map((s) => ({ id: uid(), name: s.name, steps: s.steps.map(({ p, role, note }) => ({ id: uid(), p, role, ...(note ? { note } : {}) })) }));
  return guide ? newGuide({ name: r.name, kit: r.kit, notes: r.notes, url: r.url || "", sections }) : newPalette({ name: r.name, kit: r.kit, notes: r.notes, status: "planned", sections });
}

// ---------- sending one ----------
export function shareSheet(p) {
  const some = paletteSteps(p).length;
  openSheet(`<h2 id="sheetT">Share ${esc(p.name || "this palette")}</h2><ul class="rows opts">${[["p-link", "share", "Send a link", "Opens the recipe in this app and shows which of its paints they have. Photos stay with you."], ["p-share", "camera", "Save a picture", "Your photo with every paint listed under it."], ["p-submit", "book", "Put it in the recipe book", "Public, no account needed. Opens a form with the recipe filled in. Once checked, it's in the book within about a day."]].map(([a, i, t, d]) => `<li class="row"><button class="rmain" data-act="${a}" data-id="${p.id}" ${some || a === "p-share" ? "" : "disabled"}>${icon(i)}<span class="rt"><strong>${t}</strong><small>${d}</small></span></button></li>`).join("")}</ul>${some ? "" : `<p class="lead" style="margin-top:12px">Add some paints first.</p>`}`);
}
export { linkFor, submitURL, chip };
