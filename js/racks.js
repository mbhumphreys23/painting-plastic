// The rack map: which slot of your paint rack each pot sits in, so you can find it without reading twenty lids.
import * as St from "./store.js";
import * as C from "./catalog.js";
import { choosePaint } from "./pickpaint.js";
import { $, app, esc, icon, pot, finish, head, empty, plural, openSheet, closeSheet, toast, rows } from "./ui.js";

const MAX = 26;
const letter = (r) => String.fromCharCode(65 + r);
export const spot = (k) => { const [r, c] = k.split("-").map(Number); return `${letter(r)}${c + 1}`; };
export const racks = () => Object.values(St.S().racks).sort((a, b) => a.created - b.created);
/** Where a paint sits, in words: "Desk rack, B4". Empty when it isn't on the map. */
export function where(id) { for (const r of racks()) for (const [k, v] of Object.entries(r.slots)) if (v === id) return `${r.name}, ${spot(k)}`; return ""; }
const placed = () => new Set(racks().flatMap((r) => Object.values(r.slots)));
export const rk = { hold: null };

const wall = (r, lit, name) => `<div class="slotw" style="--n:${r.cols}"><span></span>${Array.from({ length: r.cols }, (_, c) => `<b>${c + 1}</b>`).join("")}${Array.from({ length: r.rows }, (_, y) => `<b>${letter(y)}</b>` + Array.from({ length: r.cols }, (_, c) => { const k = `${y}-${c}`, id = r.slots[k], p = id && C.paint(id), on = lit?.has(id); return `<button data-act="${lit ? "rk-see" : "rk-slot"}" data-rack="${r.id}" data-k="${k}" ${lit ? `data-id="${esc(id || "")}" ${on ? "" : "tabindex=-1"}` : ""} class="${p ? "" : "none"} ${lit ? (on ? "lit" : "dimmed") : ""} ${rk.hold?.k === k && rk.hold.rack === r.id ? "held" : ""}" ${p ? `style="background:${finish(p)}"` : ""} aria-label="${spot(k)}, ${p ? esc(p.n) : "empty"}">${on ? icon("check") : ""}</button>`; }).join("")).join("")}</div>`;

export function screen(id) {
  if (rk.hold && !St.S().racks[rk.hold.rack]?.slots[rk.hold.k]) rk.hold = null; // its rack or slot is gone
  if (!id) {
    const rs = racks(), left = C.owned().filter((p) => !placed().has(p.id)).length;
    return head("Rack map", { back: "#/tools", right: rs.length ? `<button class="btn" data-act="rk-new">${icon("plus")}Add a rack</button>` : "", lead: "Tell the app how your paint rack is laid out. Then any palette can light up exactly which pots to grab." }) + (rs.length ? `<div class="racks">${rs.map((r) => `<a class="rackc" href="#/racks/${r.id}"><strong>${esc(r.name)}</strong><small>${Object.keys(r.slots).length} of ${r.rows * r.cols} slots filled</small><span class="mini-wall" style="--n:${r.cols}" aria-hidden="true">${Array.from({ length: r.rows * r.cols }, (_, i) => { const p = r.slots[`${Math.floor(i / r.cols)}-${i % r.cols}`]; return `<i ${p ? `style="background:${finish(C.paint(p))}"` : ""}></i>`; }).join("")}</span></a>`).join("")}</div>${left ? `<p class="lead" style="margin-top:18px">${plural(left, "paint")} of yours ${left === 1 ? "isn't" : "aren't"} on a rack yet.</p>` : ""}` : empty("Where does everything live?", "Give your rack a name and count its rows and columns. The app can fill it by color, or you can place pots one at a time.", `<button class="btn pri" data-act="rk-new">Set up a rack</button>`));
  }
  if (id === "find") return finder(location.hash.split("/")[3] || "");
  const r = St.S().racks[id]; if (!r) return head("Rack not found", { back: "#/racks" });
  const n = Object.keys(r.slots).length;
  return head(r.name, { back: "#/racks", right: `<button class="btn" data-act="rk-edit" data-id="${id}">${icon("edit")}Edit</button>` }) + `<p class="lead" role="status">${rk.hold ? `Holding ${esc(C.paint(St.S().racks[rk.hold.rack]?.slots[rk.hold.k] || "").n)}. Tap where it goes.` : n ? "Tap a pot to look, move or swap it. Tap an empty slot to fill it." : "Tap a slot to put a paint in it, or let the app lay the whole rack out."}</p>${wall(r)}<div class="btns">${rk.hold ? `<button class="btn" data-act="rk-drop">Put it back</button>` : `<button class="btn ${n ? "" : "pri"}" data-act="rk-fill" data-id="${id}">${icon("shuffle")}Fill it for me</button>`}</div>`;
}
/** Lights up the pots a palette needs. */
function finder(pid) {
  const r = St.recipe(pid); if (!r) return head("Palette not found", { back: "#/racks" });
  const fit = [...C.matchSteps(St.paletteSteps(r)).values()], use = [...new Set(fit.filter((x) => x.use).map((x) => x.use))], lit = new Set(use.map((p) => p.id)), on = use.filter((p) => where(p.id)), off = use.filter((p) => !where(p.id)), rs = racks().filter((x) => Object.values(x.slots).some((i) => lit.has(i)));
  return head("Grab these", { back: `#/${St.S().guides[pid] ? "guide" : "palette"}/${pid}`, lead: `For ${esc(r.name || "this palette")}. ${on.length ? `${plural(on.length, "pot")} on your rack.` : ""}` }) + (rs.length ? rs.map((x) => `<section class="first"><h2 class="sh">${esc(x.name)}</h2>${wall(x, lit)}</section>`).join("") : empty("None of these are on your rack map", "Place them once and this page lights up every pot you need.", `<a class="btn pri" href="#/racks">Open the rack map</a>`)) + (on.length ? `<section>${rows(on, (p) => ({ end: `<b class="slotn">${esc(where(p.id).split(", ").at(-1))}</b>` }))}</section>` : "") + (off.length ? `<section><h2 class="sh">Not on the map</h2>${rows(off)}</section>` : "");
}
const form = (r) => openSheet(`<h2 id="sheetT">${r ? "Edit this rack" : "Set up a rack"}</h2><form id="rackForm" data-id="${r?.id || ""}"><label class="f"><span>Name</span><input class="in" name="name" required maxlength="40" value="${esc(r?.name || (racks().length ? "" : "Desk rack"))}" placeholder="Desk rack, drawer 2…"></label><div class="two"><label class="f"><span>Rows, front to back</span><input class="in" type="number" name="rows" min="1" max="${MAX}" value="${r?.rows || 6}" inputmode="numeric" required></label><label class="f"><span>Pots in each row</span><input class="in" type="number" name="cols" min="1" max="30" value="${r?.cols || 10}" inputmode="numeric" required></label></div><div class="btns"><button class="btn pri">Save</button>${r ? `<button type="button" class="btn bad" data-act="rk-del" data-id="${r.id}">${icon("trash")}Remove rack</button>` : ""}</div></form>`);
const FILL = [["color", "By color", "Reds with reds, light to dark. The prettiest."], ["brand", "By brand", "Each maker together, then by color."], ["name", "By name", "A to Z."], ["use", "Most used first", "What your palettes call for most, in front."]];

/** Lays paints into the free slots in the chosen order. */
export function fill(r, how, ps = C.owned().filter((p) => !placed().has(p.id))) {
  const used = new Map(); if (how === "use") for (const p of St.palettes()) for (const i of St.palettePaints(p)) used.set(i, (used.get(i) || 0) + 1);
  const by = { color: C.byColor, brand: (a, b) => a.b.localeCompare(b.b) || C.byColor(a, b), name: C.byName, use: (a, b) => (used.get(b.id) || 0) - (used.get(a.id) || 0) || C.byColor(a, b) }[how], q = [...ps].sort(by); let n = 0;
  for (let y = 0; y < r.rows; y++) for (let c = 0; c < r.cols && q.length; c++) { const k = `${y}-${c}`; if (!r.slots[k]) { r.slots[k] = q.shift().id; n++; } }
  return n;
}
export const act = {
  "rk-new": () => form(), "rk-edit": ({ id }) => form(St.S().racks[id]),
  "rk-del": ({ id }) => { const n = St.S().racks[id].name; closeSheet(); app.undoable(`${n} removed`, () => { delete St.S().racks[id]; St.save(true); }); app.go("#/racks"); },
  "rk-fill": ({ id }) => openSheet(`<h2 id="sheetT">Fill the empty slots</h2><p class="lead">Pots already placed stay where they are.</p><ul class="rows opts">${FILL.map(([k, l, d]) => `<li class="row"><button class="rmain" data-act="rk-fill-go" data-id="${id}" data-v="${k}"><span class="rt"><strong>${l}</strong><small>${d}</small></span>${icon("next")}</button></li>`).join("")}</ul>`),
  "rk-fill-go": ({ id, v }) => { closeSheet(); let n = 0; const undo = St.undoable(() => St.edit("racks", id, (r) => { n = fill(r, v); })); toast(n ? `${plural(n, "paint")} placed` : "Nothing left to place", n ? undo : null); },
  "rk-drop": () => { rk.hold = null; app.render(); },
  "rk-see": ({ id }) => { if (id) app.go(`#/paint/${encodeURIComponent(id)}`); },
  "rk-slot": ({ rack, k }) => {
    const r = St.S().racks[rack], id = r.slots[k];
    if (rk.hold) { const h = rk.hold; rk.hold = null; if (h.rack === rack && h.k === k) return app.render(); const a = St.S().racks[h.rack], x = a.slots[h.k]; return St.edit("racks", rack, () => { if (id) a.slots[h.k] = id; else delete a.slots[h.k]; r.slots[k] = x; a.updated = Date.now(); }); }
    if (!id) { const left = C.owned().filter((p) => !placed().has(p.id)).sort(C.byColor); return choosePaint(`Slot ${spot(k)}`, (p) => p && put(rack, k, p.id), { first: left.slice(0, 60), firstSay: "Not on a rack yet" }); }
    const p = C.paint(id);
    openSheet(`<div class="slothead">${pot(p, "wide")}<div><h2 id="sheetT">${esc(p.n)}</h2><p class="meta">${esc(p.b)}, slot ${spot(k)}</p></div></div><div class="btns"><button class="btn pri" data-act="rk-move" data-rack="${rack}" data-k="${k}">Move or swap</button><a class="btn" href="#/paint/${encodeURIComponent(id)}">Open its page</a><button class="btn" data-act="rk-out" data-rack="${rack}" data-k="${k}">Take off the rack</button></div>`);
  },
  "rk-move": ({ rack, k }) => { closeSheet(); rk.hold = { rack, k }; app.render(); },
  "rk-out": ({ rack, k }) => { closeSheet(); St.edit("racks", rack, (r) => { delete r.slots[k]; }); },
};
function put(rack, k, id) { St.edit("racks", rack, (r) => { for (const x of racks()) for (const [s, v] of Object.entries(x.slots)) if (v === id) delete x.slots[s]; r.slots[k] = id; }); }
export const submit = {
  rackForm: (f, form) => {
    const name = f.get("name").trim(), rowsN = Math.min(MAX, Math.max(1, +f.get("rows") || 1)), cols = Math.min(30, Math.max(1, +f.get("cols") || 1)), id = form.dataset.id; closeSheet();
    if (id) return St.edit("racks", id, (r) => { Object.assign(r, { name, rows: rowsN, cols }); for (const k of Object.keys(r.slots)) { const [y, c] = k.split("-").map(Number); if (y >= rowsN || c >= cols) delete r.slots[k]; } });
    const r = St.make("racks", { name, rows: rowsN, cols, slots: {} }, "r"); app.go(`#/racks/${r.id}`);
  },
};
export { $ };
