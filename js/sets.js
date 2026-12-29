// Boxed sets: find the box you bought and add everything in it at once.
import { mine } from "./store.js";
import * as C from "./catalog.js";
import { esc, icon, head, searchBox, plural, rows, strip } from "./ui.js";

export const st = { q: "", b: "", all: null };
const slug = (x) => `${x.b} ${x.n}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export async function load() { if (st.all) return; const seen = new Set(); st.all = (await C.data("sets")).map((x) => { let k = slug(x); while (seen.has(k)) k += "-2"; seen.add(k); return { ...x, k }; }); }
const here = () => { const on = new Set(C.brands.map((b) => b.brand)); return st.all.filter((x) => on.has(x.b)); };
export function list() {
  const w = st.q.toLowerCase().split(/\s+/).filter(Boolean), xs = here().filter((x) => (!st.b || x.b === st.b) && w.every((y) => `${x.b} ${x.n}`.toLowerCase().includes(y)));
  return xs.length ? `<div class="setl">${xs.map((x) => { const n = x.ids.filter((i) => mine(i).own).length; return `<a class="setc" href="#/sets/${x.k}">${strip(x.ids.map(C.paint))}<strong>${esc(x.n)}</strong><small>${esc(x.b)}, ${plural(x.of, "paint")}${n ? `, you have ${n}` : ""}</small></a>`; }).join("")}</div>` : `<p class="lead">No sets match. Some boxes aren't listed because no shop says what's inside them.</p>`;
}
export function screen(k) {
  if (!st.all) return head("Boxed sets", { back: "#/catalog" }) + `<p class="lead">Opening the list…</p>`;
  if (k) return one(k);
  const bs = [...new Set(here().map((x) => x.b))].sort();
  return head("Boxed sets", { back: "#/catalog", lead: "Bought a box? Add everything in it in one go." }) + searchBox("Search sets", st.q) + `<div class="pills">${["", ...bs].map((b) => `<button data-act="set-brand" data-v="${esc(b)}" aria-pressed="${st.b === b}">${esc(b || "All")}</button>`).join("")}</div><div id="list">${list()}</div>`;
}
export const find = (k) => st.all?.find((x) => x.k === k);
function one(k) {
  const x = find(k); if (!x) return head("Set not found", { back: "#/sets" });
  const ps = x.ids.map(C.paint), need = ps.filter((p) => !mine(p.id).own), short = x.of - x.ids.length, unwished = need.filter((p) => !mine(p.id).wish);
  return head(x.n, { back: "#/sets" }) + `<p class="meta" style="margin:-8px 0 16px">${esc(x.b)}, ${plural(x.of, "paint")}${need.length < ps.length ? `. You have ${ps.length - need.length}` : ""}</p>${strip(ps)}<div class="btns">${need.length ? `<button class="btn pri" data-act="set-add" data-k="${esc(k)}">${icon("plus")}Add ${need.length === ps.length ? `all ${ps.length}` : `the ${need.length} I don't have`}</button>` : ""}${need.length < ps.length ? `<button class="btn" data-act="set-again" data-k="${esc(k)}">I bought the whole box${need.length ? "" : " again"}</button>` : ""}${unwished.length ? `<button class="btn" data-act="set-wish" data-k="${esc(k)}">${icon("heart")}Wishlist</button>` : ""}<a class="btn" href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">See it in a shop</a></div>${short > 0 ? `<p class="lead" style="margin-top:14px">${plural(short, "paint")} in this box ${short === 1 ? "isn't" : "aren't"} in the catalog, so check the box for ${short === 1 ? "one" : "any"} missing here.</p>` : x.q ? `<p class="lead" style="margin-top:14px">The shop doesn't say how many paints are in the box, so check it against this list.</p>` : ""}<div style="margin-top:20px">${rows(ps, { tick: true })}</div>`;
}
