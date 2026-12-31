// One way to choose a paint, used everywhere a screen needs one: a wall of color you can narrow by family, name or what you own.
import * as C from "./catalog.js";
import { FAMILIES, ink } from "./color.js";
import { mine } from "./store.js";
import { $, esc, finish, icon, openSheet, closeSheet, plural } from "./ui.js";

const st = { q: "", own: true, fam: "", kind: "", done: null, first: [] };
const KINDS = [["", "Any"], ["solid", "Acrylics"], ["metal", "Metallics"], ["clear", "Washes and contrast"]];

/** Opens the sheet. `done(paint)` runs once with the choice, or null for "None". `first` are paints to offer at the top. */
export function choosePaint(title, done, { none = "", kind = "", first = [], firstSay = "Suggested" } = {}) {
  Object.assign(st, { q: "", fam: "", kind, done, first, firstSay, own: C.owned().length > 5 });
  openSheet(`<h2 id="sheetT">${esc(title)}</h2><div class="seg" role="group" aria-label="Which paints"><button data-act="cp-own" data-v="1" aria-pressed="${st.own}">My paints</button><button data-act="cp-own" data-v="" aria-pressed="${!st.own}">Every brand</button></div>
<label class="search">${icon("search")}<input id="cpq" type="search" placeholder="Name, brand or type" aria-label="Search paints" autocomplete="off"></label><div id="cpf">${filters()}</div><div id="cpl">${wall()}</div>${none ? `<div class="btns"><button class="btn" data-act="cp-none">${esc(none)}</button></div>` : ""}`, "tall");
}
const filters = () => `<div class="pills" role="group" aria-label="Color family">${FAMILIES.map(([k, l, c]) => `<button class="fam" data-act="cp-fam" data-v="${k}" aria-pressed="${st.fam === k}"><i style="background:${c}"></i>${l}</button>`).join("")}</div><div class="pills" role="group" aria-label="Kind of paint">${KINDS.map(([k, l]) => `<button data-act="cp-kind" data-v="${k}" aria-pressed="${st.kind === k}">${l}</button>`).join("")}</div>`;
const tiles = (ps) => `<div class="dense wall">${ps.map((p) => `<button data-act="cp-pick" data-id="${esc(p.id)}" style="background:${finish(p)};color:${ink(p.h)}" title="${esc(`${p.n}, ${p.b}`)}"><span>${esc(p.n)}</span>${!st.own && mine(p.id).own ? icon("check") : ""}</button>`).join("")}</div>`;
function wall() {
  let ps = (st.own ? C.owned() : C.all().filter(C.current)).filter((p) => (!st.fam || C.fam(p) === st.fam) && (!st.kind || C.kind(p) === st.kind));
  ps = st.q ? C.search(st.q, ps) : ps.sort(C.byColor);
  const top = !st.q && !st.fam && st.first.length ? `<h3>${esc(st.firstSay)}</h3>${tiles(st.first)}<h3>${st.own ? "All my paints" : "Every paint"}</h3>` : "";
  return `${top}${ps.length ? tiles(ps.slice(0, 400)) : `<p class="lead">${st.own ? "None of your paints match. Try Every brand." : "No paints match."}</p>`}${ps.length > 400 ? `<p class="lead" style="margin-top:12px">Showing 400 of ${plural(ps.length, "paint")}. Pick a color or search to narrow it down.</p>` : ""}`;
}
const redraw = () => { $("#cpf").innerHTML = filters(); $("#cpl").innerHTML = wall(); };
const end = (p) => { const f = st.done; st.done = null; closeSheet(); f?.(p); };

export const act = {
  "cp-own": ({ v }, e, b) => { st.own = !!v; b.parentNode.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); redraw(); },
  "cp-fam": ({ v }) => { st.fam = st.fam === v ? "" : v; const x = $("#cpf .pills").scrollLeft; redraw(); $("#cpf .pills").scrollLeft = x; },
  "cp-kind": ({ v }) => { st.kind = v; redraw(); },
  "cp-pick": ({ id }) => end(C.paint(id)),
  "cp-none": () => end(null),
};
export const input = { cpq: (t) => { st.q = t.value; $("#cpl").innerHTML = wall(); } };
