// Small building blocks shared by every screen.
import { shade, ink, seen } from "./color.js";
import { TYPES, paint, pageColor } from "./catalog.js";
import { coverOf } from "./match.js";
import { bottles, mine, photoURL } from "./store.js";

export const $ = (s, el = document) => el.querySelector(s);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

const P = {
  stats: "M5 20v-7M12 20V5M19 20v-11M3.5 20h17", scan: "M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M13.5 9v6M16.5 9v6", box: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8", play: "M8 5.5v13l10.5-6.5z", stop: "M7 7h10v10H7z", spin: "M4 12c0-2 3.5-3.5 8-3.5s8 1.5 8 3.5-3.5 3.5-8 3.5M14.5 13 12 15.5l2.5 2.5", book: "M6 4h12v16H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 4v16M11 8h4", dense: "M4 4h4v4H4zM10 4h4v4h-4zM16 4h4v4h-4zM4 10h4v4H4zM10 10h4v4h-4zM16 10h4v4h-4zM4 16h4v4H4zM10 16h4v4h-4zM16 16h4v4h-4z", cart: "M3 5h2.5l2 10h10l2-7.5H6.5M9 19h.01M16.5 19h.01",
  guides: "M12 6.5C10 5 7 4.5 3.5 5v13.5C7 18 10 18.5 12 20c2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5V20",
  object: "M4 8.5V4h4.5M15.5 4H20v4.5M4 15.5V20h4.5M10 10l10 3.8-4.4 1.8L13.8 20z", frame: "M4 5h16v14H4z", parts: "M9 3.5 15 6v5l-6 2.5L3 11V6zM17 12l4 2v4.5l-4 2-4-2V14z",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z", hidden: "M4 4l16 16M9 6.1A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.6M6 7.7A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 3.6-.7", undo: "M8.5 5 4 9.5 8.5 14M4 9.5h10a5.5 5.5 0 0 1 0 11h-3", lasso: "M12 4c5 0 8.5 2.4 8.5 5.5S17 15 12 15s-8.5-2.4-8.5-5.5S7 4 12 4zM7 14c-1.5 1-1.5 3 .5 3.5s2.5 2 1 3.5",
  models: "M12 3.5c-4 0-6.5 2.7-6.5 6.5v4l2 1.5V19h9v-3.5l2-1.5v-4c0-3.8-2.5-6.5-6.5-6.5zM8 11h8M12 11v4", minus: "M5 12h14", out: "M10 5H5v14h14v-5M14 4.5h5.5V10M19 5l-8.5 8.5",
  shelf: "M4 4v16M20 4v16M4 11h16M4 19h16M8 11V7h3.5v4M12.5 19v-4H16v4",
  home: "M4 11.5 12 4l8 7.5V20h-5.5v-5h-5v5H4z",
  paints: "M9 3h6v4l2 3v11H7V10l2-3zM7 13h10",
  palettes: "M12 3a9 9 0 1 0 0 18c1.6 0 2-1 1.6-2.2-.5-1.5.3-2.8 1.9-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10zM7.5 12h.01M10 7.5h.01M15 7.8h.01",
  catalog: "M4 5h16M4 12h16M4 19h16M8 3v4M15 10v4M10 17v4",
  tools: "M14.5 5.5 18.5 9.5M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z",
  back: "M14.5 5 7.5 12l7 7", gear: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20.5 20.5", plus: "M12 5v14M5 12h14", x: "M6 6l12 12M18 6 6 18", check: "M5 12.5 10 17.5 19.5 7",
  camera: "M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z", share: "M12 15V4M8 7.5 12 3.5l4 4M5 12v8h14v-8",
  up: "M6 14.5 12 8.5l6 6", down: "M6 9.5 12 15.5l6-6", trash: "M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13", edit: "M5 19l1-4L16 5l3 3L9 18z", drop: "M12 3.5c3.5 4.5 5.5 7.3 5.5 10a5.5 5.5 0 0 1-11 0c0-2.7 2-5.5 5.5-10z",
  heart: "M12 20S4 15 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15 12 20 12 20z", next: "M9.5 5l7 7-7 7", shuffle: "M4 7h3.5l9 10H20M4 17h3.5l2.5-2.8M13.5 9.8 16.5 7H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5", list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01", rack: "M4 9h16M4 19h16M6 9V4h3v5M11 9V4h3v5M16 9V4h2.5v5M6 19v-5h3v5M11 19v-5h3v5M16 19v-5h2.5v5", copy: "M8 8h11v12H8zM5 16V4h11",
};
Object.assign(P, {
  swords: "M4 4l12 12M20 4 8 16M13.500 18.500l5-5M10.500 18.500l-5-5M16.500 16.500 20 20M7.500 16.500 4 20", brush: "M19.500 3.500c-4 2-8.500 6.500-10 9.500l1.700 1.700c3-1.500 7.500-6 9.500-10zM9 13.500c-2 0-3 1.200-3.200 3-.2 1.500-.8 2.500-2.300 3 3 1 7.500.3 7.700-3.600", sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400",
  sight: "M2.500 12C5 7.500 8.300 5.500 12 5.500s7 2 9.500 6.500c-2.500 4.500-5.800 6.500-9.500 6.500S5 16.500 2.500 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  film: "M4 5h16v14H4zM8 5v14M16 5v14M4 9.700h4M4 14.300h4M16 9.700h4M16 14.300h4",
  print: "M7 8V3.500h10V8M7 17H4V8h16v9h-3M7 14h10v6.500H7z", picture: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 8.500h.01",
  forge: "M12 3l7.5 4.2v9.6L12 21l-7.5-4.2V7.2zM12 12l7.5-4.8M12 12v9M12 12 4.5 7.2", dice: "M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9zM12 8l4.6 8H7.4zM12 3v5M4.2 7.5 12 8l7.8-.5M4.2 16.5l3.2-.5 4.6 5 4.6-5 3.2.5",
  army: "M5 21V4M5 4.5c4-2 7 2 14 0v9c-7 2-10-2-14 0", medal: "M8 3l2.5 6M16 3l-2.5 6M12 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 12.5v5", journal: "M6 3.5h12v17H6zM9 3.5v17M11.5 8h4M11.5 11.5h4", cabinet: "M4 3.5h16v17H4zM4 12h16M12 3.5v17M9.5 7v2M9.5 15v2M14.5 7v2M14.5 15v2", value: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 3.5v17M12 7h7M12 11h8.4M12 15h7.8",
  compare: "M12 3v18M4 6h5v12H4zM15 6h5v12h-5M9 12H6.5M15 12h2.5", steps: "M4 19h5v-5h5V9h5V4", mic: "M12 3.5a2.5 2.5 0 0 0-2.5 2.5v5a2.5 2.5 0 0 0 5 0V6A2.5 2.5 0 0 0 12 3.5zM6.5 11a5.5 5.5 0 0 0 11 0M12 16.5V20", speak: "M4 9.5v5h3.5L12 18.500V5.5L7.5 9.500zM15 9c1.500 1.500 1.500 4.500 0 6M17.500 6.500c3 3 3 8 0 11", clock: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.500l3 2", lock: "M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3", flag: "M6 21V4h11l-2.500 4L17 12H6", target: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z", year: "M4 6h16v14H4zM4 10h16M8 3.500v4M16 3.500v4", squad: "M8 6a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM16 6a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM3.500 19c0-3 2-5 4.500-5s4.500 2 4.500 5M13 14.700c.8-.5 1.900-.7 3-.7 2.500 0 4.500 2 4.500 5",
});
export const icon = (k) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[k]}"/></svg>`;

/** What app.js lends the screens: go, render, undoable, pick (files), hand (a finished file), startEdit. */
export const app = {};

// How a paint looks on its chip: metallics get a sheen, washes and contrast pool from thin to thick.
export function finish(p) {
  const h = p.t === "metallic" ? p.h : seen(p.h);
  if (p.t === "metallic") return `linear-gradient(115deg,${shade(h, -0.32)} 0%,${h} 28%,${shade(h, 0.62)} 46%,${h} 60%,${shade(h, -0.25)} 100%)`;
  if (["wash", "contrast", "ink"].includes(p.t)) return `linear-gradient(160deg,${shade(h, 0.6)} 0%,${h} 55%,${shade(h, -0.3)} 100%)`;
  return h;
}
// One dry-brushed stroke of a paint. `n` picks which of the three strokes, so neighbors differ.
export const dab = (p, n = 0, bg = finish(p)) => `<i class="dab d${n % 3}" style="--c:${bg}"></i>`;
export const chip = (p, cls = "") => `<i class="chip ${cls}" style="background:${finish(p)}"></i>`;
export const strip = (ps) => `<div class="strip" aria-hidden="true">${ps.map((p) => `<i style="background:${finish(p)}"></i>`).join("")}</div>`;

let n = 0;
function drawn(p) {
  const c = p.h, d = shade(c, -0.3), li = shade(c, 0.35), id = "pg" + n++, t = ink(c);
  const grad = `<defs><linearGradient id="${id}"><stop offset="0" stop-color="${d}"/><stop offset=".3" stop-color="${c}"/><stop offset=".42" stop-color="${li}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${d}"/></linearGradient></defs>`;
  const label = `<path d="M31 62h38" stroke="${t}" stroke-opacity=".75" stroke-width="4"/><path d="M36 70h28" stroke="${t}" stroke-opacity=".4" stroke-width="3"/>`;
  let body;
  if (p.t === "spray") body = `<rect x="42" y="8" width="16" height="10" rx="3" fill="#E9EBEB"/><path d="M32 26q0-8 8-8h20q8 0 8 8z" fill="#AEB4B6"/><rect x="28" y="26" width="44" height="66" rx="4" fill="url(#${id})"/>${label}`;
  else if (p.pot === "pot") body = `<path d="M30 26q0-8 8-10h24q8 2 8 10v10H30z" fill="#DDE3E5"/><path d="M34 16h32" stroke="#B5BEC1" stroke-width="3" stroke-linecap="round"/><path d="M26 38h48l5 40q1 12-12 12H33q-13 0-12-12z" fill="url(#${id})"/><rect x="24" y="34" width="52" height="7" rx="3" fill="#C3CBCE"/>${label}`;
  else if (p.pot === "bottle") body = `<rect x="36" y="8" width="28" height="24" rx="4" fill="#2A3032"/><path d="M40 13v14M46 13v14M52 13v14M58 13v14" stroke="#4A5356" stroke-width="2"/><path d="M27 46q0-13 12-14h22q12 1 12 14v38q0 8-8 8H35q-8 0-8-8z" fill="url(#${id})"/>${label}`;
  else body = `<path d="M46 6h8l5 22H41z" fill="#F2F4F4"/><rect x="38" y="27" width="24" height="8" rx="2" fill="#D3D9DA"/><path d="M29 48q0-11 11-13h20q11 2 11 13v37q0 7-7 7H36q-7 0-7-7z" fill="url(#${id})"/>${label}`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${grad}${body}</svg>`;
}
// What a bottle stands in front of: its paint, with a sheen for metallics.
export const backdrop = (p) => (p.t === "metallic" ? finish(p) : pageColor(p) || p.h);
// Your own photo first, then the shop's, then a drawn pot. The photo is whole: its white backdrop turns into light behind the bottle and melts into the paint.
export function pot(p, cls = "") {
  const own = mine(p.id).photo || p.photo;
  if (own) return `<span class="pot glow edge own ${cls}" style="--c:${backdrop(p)}"><img data-ph="${esc(own)}" alt=""></span>`;
  if (p.i) return `<span class="pot glow ${p.e ? `edge e${p.e}` : p.l ? "soft" : ""} ${cls}" style="--c:${backdrop(p)};--w:${p.w || 30}">${p.e ? "" : "<i></i>"}<img src="catalog/img/${p.id}.webp" alt="" loading="lazy" decoding="async"${p.l ? ` style="filter:brightness(${Math.min(p.l, 108)}%)"` : ""}></span>`;
  return `<span class="pot glow ${cls}" style="--c:${backdrop(p)};--w:24"><i></i>${drawn(p)}</span>`;
}
export function fillPhotos(el = document) {
  el.querySelectorAll("img[data-ph]").forEach(async (im) => {
    const id = im.dataset.ph; delete im.dataset.ph;
    try { const u = await photoURL(id); if (u) im.src = u; else im.closest(".pot,.shot")?.classList.add("lost"); } catch { im.closest(".pot,.shot")?.classList.add("lost"); }
  });
}

const SAID = { wash: /shade|wash/i, air: /air/i, contrast: /contrast|speed|quick|xpress/i, layer: /layer|tone pro/i, standard: /./ };
const typeOf = (p) => ((SAID[p.t] || new RegExp(TYPES[p.t] || "$", "i")).test(p.r || "") ? "" : TYPES[p.t]);
export const sub = (p) => [p.b, p.r === p.b ? "" : p.r, typeOf(p)].filter(Boolean).map(esc).join(", ");
export const flag = (p) => { const m = mine(p.id); const n = bottles(p.id); return m.low ? `<b class="flag low">Running low${n > 1 ? `, ${n} bottles` : ""}</b>` : n > 1 ? `<b class="flag">${n} bottles</b>` : m.own ? "" : m.wish ? `<b class="flag">On wishlist</b>` : ""; };

/** The bottle standing in front of its own color. */
export const pic = (p) => pot(p, "wide");
export const cover = (p) => { const m = mine(p.id); return `<span class="cv"><b>${coverOf(p, m.rate)}/4</b>cover</span>`; };
export function row(p, { tick = false, extra = "", act = "", end = "" } = {}, i = 0) {
  const m = mine(p.id);
  const inner = `${pic(p)}<span class="rt"><strong>${esc(p.n)}</strong><small>${sub(p)}</small>${extra || flag(p)}</span>${end || (tick || extra || act ? "" : cover(p))}`;
  return `<li class="row">${act ? `<button class="rmain unit" data-act="${act}" data-id="${esc(p.id)}">${inner}</button>` : `<a class="rmain unit" href="#/paint/${encodeURIComponent(p.id)}">${inner}</a>`}${tick ? `<button class="tick" data-act="own" data-id="${esc(p.id)}" aria-pressed="${!!m.own}" aria-label="I own ${esc(p.n)}">${icon(m.own ? "check" : "plus")}</button>` : ""}</li>`;
}
export const rows = (ps, o) => `<ul class="rows">${ps.map((p, i) => row(p, typeof o === "function" ? o(p) : o, i)).join("")}</ul>`;

export function head(title, { back, right = "", lead = "" } = {}) {
  return `<header class="top">${back ? `<a class="ib" href="${back}" data-act="back" aria-label="Back">${icon("back")}</a>` : ""}${title ? `<h1>${esc(title)}</h1>` : `<span class="grow"></span>`}<div class="tr"><button class="ib hfind" data-act="find" aria-label="Search everything">${icon("search")}</button>${right}</div></header>${lead ? `<p class="lead">${lead}</p>` : ""}`;
}
/** A table: `cols` are its headings, each row a list of cells. A cell that is a bare number is set large. */
export const table = (cols, rs) => `<table><thead><tr>${cols.map((c) => `<th scope="col"${c === "Guide" ? ' class="w"' : ""}>${c}</th>`).join("")}</tr></thead><tbody>${rs.map((r) => `<tr>${r.map((c, i) => `<td${/^[\d./]+$/.test(c) ? ' class="num"' : cols[i] === "Guide" ? ' class="w"' : ""}>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
export const listThumb = (ph, ic) => `<span class="pot photo own ${ph ? "" : "blank"}">${ph ? `<img data-ph="${esc(ph)}" alt="">` : icon(ic)}</span>`;
export const searchBox = (ph, q = "") => `<label class="search">${icon("search")}<input id="q" type="search" placeholder="${esc(ph)}" aria-label="${esc(ph)}" value="${esc(q)}" autocomplete="off" enterkeyhint="search"></label>`;
export const empty = (t, body, btn = "") => `<div class="empty"><h2>${t}</h2><p>${body}</p>${btn}</div>`;

let tt;
export function toast(msg, undo) {
  const t = $("#toast");
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? `<button>Undo</button>` : ""}`;
  t.classList.add("on");
  if (undo) t.querySelector("button").onclick = () => { t.classList.remove("on"); undo(); };
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), undo ? 7000 : 3500);
}

export function openSheet(html, cls = "") {
  const d = $("#sheet");
  d.className = cls; d.innerHTML = `<button class="ib sx" data-act="close-sheet" aria-label="Close">${icon("x")}</button>${html}`;
  if (!d.open) d.showModal();
  d.scrollTop = 0; fillPhotos(d);
  return d;
}
export const closeSheet = () => { const d = $("#sheet"); if (d.open) d.close(); };
export { paint };
