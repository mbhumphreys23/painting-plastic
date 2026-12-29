// Getting lists out of the app: a cart at a shop, a spreadsheet, or plain text for a friend.
import { mine } from "./store.js";
import * as C from "./catalog.js";
import { esc, icon, head, empty, plural, rows } from "./ui.js";
import { COVERS } from "./match.js";

// ---------- wishlist to a shop's cart ----------
export const sh = { host: "", low: false, off: new Set(), carts: null };
const listed = () => C.all().filter((p) => mine(p.id).wish || (sh.low && mine(p.id).low));
/** What each shop has of `ids`: [{ i, host, name, have: [[id, variant]], out: [id] }], the most complete first. */
export function compare(ids, carts) {
  return carts.shops.map(([host, name], i) => {
    const have = [], out = [];
    for (const id of ids) { const v = carts.items[id]?.find((x) => x[0] === i); if (v) (v[2] ? have.push([id, v[1]]) : out.push(id)); }
    return { i, host, name, have, out };
  }).filter((s) => s.have.length + s.out.length).sort((a, b) => b.have.length - a.have.length || b.out.length - a.out.length);
}
export const cartURL = (s, off = new Set()) => `https://${s.host}/cart/${s.have.filter(([id]) => !off.has(id)).map(([, v]) => `${v}:1`).join(",")}?storefront=true`; // to the cart page, not straight to checkout
export function screen() {
  const ps = listed(), top = head("Buy my wishlist", { back: "#/paints/wish" }), low = C.owned().filter((p) => mine(p.id).low).length;
  const toggle = low ? `<div class="bar"><label><input type="checkbox" data-ch="sh-low" ${sh.low ? "checked" : ""} class="cb"> Restock the ${plural(low, "paint")} running low too</label></div>` : "";
  if (!ps.length) return top + toggle + empty("Nothing to buy yet", "Tap Wishlist on the paints you want, and this fills a shop's cart with them.");
  if (!sh.carts) return top + `<p class="lead">Looking up the shops…</p>`;
  const all = compare(ps.map((p) => p.id), sh.carts);
  if (!all.length) return top + toggle + empty("None of these shops carry them", "Use See it in a shop on each paint's page instead.");
  const s = all.find((x) => x.host === sh.host) || all[0], put = s.have.filter(([id]) => !sh.off.has(id)), inn = new Set([...s.have.map((x) => x[0]), ...s.out]), rest = ps.filter((p) => !inn.has(p.id));
  const right = `<div class="rows">${s.have.map(([id]) => { const p = C.paint(id); return `<label class="row pickrow"><input type="checkbox" class="cb" data-ch="sh-pick" data-id="${esc(id)}" ${sh.off.has(id) ? "" : "checked"}><span class="chip" style="background:${p.h}"></span><span class="rt"><strong>${esc(p.n)}</strong><small>${esc([p.b, p.r === p.b ? "" : p.r].filter(Boolean).join(", "))}</small></span></label>`; }).join("")}</div>`;
  return top + `<p class="lead">Pick a shop and its cart opens with your paints already in it. You pay there, and can change anything first.</p>${toggle}<div class="split"><div class="stick"><div class="shops">${all.map((x) => `<button data-act="sh-host" data-v="${esc(x.host)}" aria-pressed="${x === s}"><strong>${esc(x.name)}</strong><small>${x.have.length} of ${ps.length} in stock</small></button>`).join("")}</div></div><div>${s.have.length ? `<h2 class="sh">In stock at ${esc(s.name)}</h2>${right}<div class="btns"><a class="btn pri ${put.length ? "" : "off"}" id="shGo" href="${put.length ? cartURL(s, sh.off) : "#"}" target="_blank" rel="noopener noreferrer">${icon("out")}Open a cart with ${plural(put.length, "paint")}</a></div>` : ""}${s.out.length ? `<section><h2 class="sh">Sold out there</h2>${rows(s.out.map(C.paint))}</section>` : ""}${rest.length ? `<section><h2 class="sh">Not sold there</h2>${rows(rest)}</section>` : ""}<p class="lead" style="margin-top:16px">Stock is checked once a week, so the shop's cart has the final word.</p></div></div>`;
}

// ---------- lists for other people and other apps ----------
const cell = (v) => { let s = String(v ?? ""); if (/^[=+@-]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const COLS = [["Brand", (p) => p.b], ["Range", (p) => p.r], ["Paint Name", (p) => p.n], ["Code", (p) => p.c], ["Type", (p) => C.TYPES[p.t]], ["Hex", (p) => p.h], ["Quantity", (p, m) => (m.own ? m.qty || 1 : 0)], ["Running low", (p, m) => (m.low ? "yes" : "")], ["Wishlist", (p, m) => (m.wish ? "yes" : "")], ["Opened", (p, m) => m.opened], ["Coverage", (p, m) => COVERS[m.rate || 0]], ["Notes", (p, m) => m.note]];
export const csv = (ps, of = mine) => "\uFEFF" + [COLS.map((c) => c[0]), ...ps.map((p) => COLS.map((c) => c[1](p, of(p.id))))].map((r) => r.map(cell).join(",")).join("\r\n");
export function plainList(ps, title) {
  let last = null, t = title;
  for (const p of [...ps].sort((a, b) => a.b.localeCompare(b.b) || C.byName(a, b))) { if (p.b !== last) { t += `\n\n${p.b}`; last = p.b; } const q = mine(p.id).qty; t += `\n${p.n}${p.r && p.r !== p.b ? ` (${p.r})` : ""}${q > 1 ? ` x${q}` : ""}`; }
  return t;
}
