// Things to print: stickers for the tops of your pots, and a recipe card to prop up at the desk.
import * as St from "./store.js";
import * as C from "./catalog.js";
import { ink } from "./color.js";
import { racks, where } from "./racks.js";
import { app, esc, icon, head, empty, plural } from "./ui.js";

export const pr = { mm: 24, what: "all", by: "color", names: true };
const WHAT = [["all", "All my paints"], ["dark", "Hard to tell apart"], ["low", "Running low"]];
const SIZES = [[18, "Dropper cap", "18 mm"], [24, "Small pot", "24 mm"], [32, "Citadel pot", "32 mm"]];
/** Washes and near-blacks: the pots everyone mixes up. */
const tricky = (p) => C.kind(p) === "clear" || C.fam(p) === "black";
function chosen() { const l = C.owned().filter((p) => (pr.what === "all" ? true : pr.what === "low" ? St.mine(p.id).low : tricky(p))); return l.sort({ color: C.byColor, name: C.byName, brand: (a, b) => a.b.localeCompare(b.b) || C.byColor(a, b) }[pr.by]); }
const seg = (label, k, l) => `<div class="seg" role="group" aria-label="${label}">${l.map(([v, n, s]) => `<button data-act="pr-set" data-k="${k}" data-v="${v}" aria-pressed="${String(pr[k]) === String(v)}"><span>${n}${s ? `<br><small>${s}</small>` : ""}</span></button>`).join("")}</div>`;
export function lids() {
  const h = head("Lid labels", { back: "#/tools", lead: "Print these on sticker paper, cut them out, and stick them on the lids. Every pot tells you what it is from above." });
  if (!C.owned().length) return h + empty("No paints yet", "Add the paints you own and their labels show up here.", `<a class="btn pri" href="#/catalog">Open the catalog</a>`);
  const l = chosen(), slots = racks().length > 0;
  return h + `<div class="noprint">${seg("Size", "mm", SIZES)}${seg("Which paints", "what", WHAT)}${seg("Order", "by", [["color", "By color"], ["brand", "By brand"], ["name", "By name"]])}<div class="btns"><button class="btn pri" data-act="pr-go" ${l.length ? "" : "disabled"}>${icon("print")}Print ${plural(l.length, "label")}</button></div><p class="lead" style="margin:14px 0 20px">In the print window, set the scale to 100% and turn background graphics on.</p></div><div class="lids" style="--mm:${pr.mm}mm">${l.map((p) => { const w = slots && where(p.id); return `<span class="lid" style="background:${p.h};color:${ink(p.h)}"><b>${esc(p.n)}</b><small>${esc(p.b)}</small>${w ? `<small>${esc(w.split(", ").at(-1))}</small>` : ""}</span>`; }).join("")}</div>`;
}
export function card(id) {
  const r = St.recipe(id); if (!r) return head("Palette not found", { back: "#/palettes" });
  const back = `#/${St.S().guides[id] ? "guide" : "palette"}/${id}`;
  return head("Recipe card", { back, right: `<button class="btn pri" data-act="pr-go">${icon("print")}Print</button>` }) + `<p class="lead noprint">Prop it against the paint rack. Turn background graphics on in the print window to get the colors.</p><article class="rcard"><header>${r.photos?.[0] ? `<img data-ph="${esc(r.photos[0])}" alt="">` : ""}<div><h2>${esc(r.name || "Untitled")}</h2><p>${esc(r.kit || "")}</p></div></header><div class="rcols">${r.sections.filter((s) => s.steps.length).map((s) => `<section><h3>${esc(s.name || "Paints")}</h3><ol>${s.steps.map((st) => { const p = C.paint(st.p); return `<li><i style="background:${p.h}"></i><span><b>${esc(p.n)}</b> <small>${esc([st.role, p.b].filter(Boolean).join(", "))}${st.note ? `. ${esc(st.note)}` : ""}</small></span></li>`; }).join("")}</ol></section>`).join("")}</div>${r.notes ? `<p class="rnotes">${esc(r.notes)}</p>` : ""}</article>`;
}
export const act = { "pr-set": ({ k, v }) => { pr[k] = k === "mm" ? +v : v; app.render(); }, "pr-go": () => window.print() };
