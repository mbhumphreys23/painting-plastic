// The import screen: choose a CSV from another paint app, check the matches, add them to your inventory.
import { S, mine, setPaint, save, uid } from "./store.js";
import * as C from "./catalog.js";
import { decode, matchRows, readRows, typeFor } from "./csv.js";
import { esc, head, plural, rows, sub } from "./ui.js";

export const im = { file: "", found: null, keep: true };
export const clear = () => Object.assign(im, { file: "", found: null, keep: true });
export function load(buf, file) {
  const rs = readRows(decode(buf)), listed = rs.filter((r) => r.own || r.wish);
  if (!listed.length) throw new Error("No paints you own or want were found in that file.");
  const found = matchRows(listed, C.all());
  found.forEach((m) => { m.pick = m.p?.id || ""; });
  Object.assign(im, { file, found, keep: true, skipped: rs.length - listed.length });
}

const of = (state) => im.found.filter((m) => m.state === state);
const said = (r) => [r.brand, r.range].filter(Boolean).map(esc).join(", ");
// Everything ticked to go in: [row, paint id], or [row, null] for one to add by hand.
const going = () => [...im.found.filter((m) => m.pick).map((m) => [m.row, m.pick]), ...(im.keep ? of("none").map((m) => [m.row, null]) : [])];
const isNew = ([r, id]) => !id || (r.own ? !mine(id).own || (r.low && !mine(id).low) || (r.count > 1 && r.count > (mine(id).qty || 1)) : !mine(id).own && !mine(id).wish);
export const label = () => { const g = going(), n = new Set(g.filter(isNew).map(([r, id]) => id || r)).size; return n ? `Add ${plural(n, "paint")}` : "Nothing new to add"; };
export const anyNew = () => going().some(isNew);

export function screen() {
  const pick = `<button class="btn ${im.found ? "" : "pri"}" data-act="import-pick">${im.found ? "Choose another file" : "Choose a file"}</button>`;
  if (!im.found) return head("Import paints", { back: "#/settings", lead: "Bring in your collection from another paint app, such as paintRack. Export it there as a CSV file, then choose that file here." }) + `<div class="btns">${pick}</div><section><h2 class="sh">What happens</h2><p class="lead">You see what was matched before anything is saved. Importing only adds paints, so what's already in your inventory stays.</p></section>`;
  const sure = of("sure"), check = of("check"), none = of("none"), have = sure.filter((m) => !isNew([m.row, m.pick])).length;
  let h = head("Import paints", { back: "#/settings", lead: `${esc(im.file)}: ${plural(im.found.length, "paint")}, ${sure.length} matched${have ? ` (${have} already saved)` : ""}.${im.skipped ? ` ${plural(im.skipped, "line")} marked as not owned left out.` : ""}` })
    + `<div class="btns"><button class="btn pri" id="imGo" data-act="import-go" ${anyNew() ? "" : "disabled"}>${label()}</button>${pick}</div>`;
  if (check.length) h += `<section><h2 class="sh">Check these ${check.length}</h2><p class="lead">The file didn't say exactly which paint this is. The closest one is chosen for you.</p>${check.map((m) => { const i = im.found.indexOf(m); return `<label class="f"><span>${esc(m.row.name)}${said(m.row) ? ` <small>(${said(m.row)})</small>` : ""}</span><select data-ch="im-pick" data-i="${i}">${m.opts.map((p) => `<option value="${esc(p.id)}" ${m.pick === p.id ? "selected" : ""}>${esc(p.n)} (${sub(p)})</option>`).join("")}<option value="" ${m.pick ? "" : "selected"}>Leave this one out</option></select></label>`; }).join("")}</section>`;
  if (none.length) h += `<section><h2 class="sh">Not in the catalog</h2><div class="bar"><label><input type="checkbox" data-ch="im-keep" ${im.keep ? "checked" : ""} style="width:22px;height:22px;accent-color:var(--act)"> Add these as my own paints</label></div><p class="lead">Any without a color in the file show as grey until you open them and tap Edit.</p><ul class="rows">${none.map(({ row: r }) => `<li class="row"><span class="rmain"><span class="rt"><strong>${esc(r.name)}</strong><small>${said(r)}</small></span></span></li>`).join("")}</ul></section>`;
  if (sure.length) h += `<section><h2 class="sh">Matched</h2>${rows([...new Set(sure.map((m) => m.p))].sort(C.byName))}</section>`;
  return h;
}

export function apply() {
  const added = new Set();
  for (const [r, known] of going()) {
    let id = known;
    if (isNew([r, id])) added.add(id || r);
    if (!id) { id = "my-" + uid(); S().custom[id] = { id, n: r.name.slice(0, 80), b: r.brand.slice(0, 60) || "My paints", r: r.range.slice(0, 60), t: typeFor(r), h: r.hex || "#808080", pot: "dropper" }; }
    const m = mine(id), note = m.note || r.note;
    setPaint(id, { ...(r.own ? { own: true } : m.own ? {} : { wish: true }), ...(r.low ? { low: true } : {}), ...(r.own && r.count > 1 ? { qty: Math.max(r.count, m.qty || 1) } : {}), ...(r.own && r.opened && !m.opened ? { opened: r.opened } : {}), note }, true);
  }
  save();
  return added.size;
}
