// Swiping from paint to paint, in the order of the list the paint was opened from.
import * as C from "./catalog.js";
import { mine } from "./store.js";

const idOf = (a) => decodeURIComponent(a.getAttribute("href").slice("#/paint/".length));
// Each visit to a paint keeps its list in the browser's history, so Back and reloading still know it.
let next = null;
// Call when a link to a paint is tapped: the other paints shown with it become the list.
export function opened(a) {
  const box = a.closest("#list,#results,section,#sheet,#main");
  next = box ? [...new Set([...box.querySelectorAll("a[href^='#/paint/']")].map(idOf))] : null;
}
// Call when the address changes, before drawing.
export function arrive() {
  if (next) history.replaceState({ ...history.state, paints: next }, "");
  next = null;
}
export function around(id) {
  let ids = history.state?.paints;
  if (!ids?.includes(id) || ids.length < 2) {
    const p = C.paint(id), all = C.all();
    ids = (mine(id).own ? C.owned().sort(C.byName) : all.filter((q) => q.b === p.b && q.r === p.r).sort(C.byColor)).map((q) => q.id);
  }
  ids = ids.filter((x) => x === id || !C.paint(x).gone);
  const i = ids.indexOf(id);
  return { i, n: ids.length, prev: ids[i - 1], next: ids[i + 1] };
}

const still = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
// el follows the finger. can(dir) says whether there is a paint that way, turn(dir) shows it.
export function swiping(el, { on, can, turn }) {
  let g = null, busy = false;
  const put = (x) => { el.style.transform = x ? `translateX(${x}px)` : ""; };
  const slide = (from, to, ms, easing) => el.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration: still() ? 0 : ms, easing, fill: "forwards" });
  async function go(dir, from = 0) {
    if (busy || !can(dir)) return;
    busy = true;
    const w = innerWidth;
    try {
      const out = slide(from, -dir * w, Math.max(90, 190 * (1 - Math.abs(from) / w)), "ease-in");
      await out.finished.catch(() => {});
      put(0); turn(dir);
      const back = slide(dir * w, 0, 230, "cubic-bezier(.2,.8,.25,1)");
      out.cancel(); busy = false;
      await back.finished.catch(() => {});
      back.cancel();
    } finally { busy = false; }
  }
  el.addEventListener("touchstart", (e) => {
    g = null;
    const t = e.touches[0];
    // The phone's own back gesture starts at the very edge; rows that scroll sideways and boxes you type in keep their own drags.
    if (busy || !on() || e.touches.length > 1 || (visualViewport?.scale || 1) > 1.05 || t.clientX < 20 || t.clientX > innerWidth - 20 || e.target.closest("textarea,input,select")) return;
    for (let n = e.target; n && n !== el; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return;
    g = { x: t.clientX, y: t.clientY, at: e.timeStamp, dx: 0, v: 0, side: false };
  }, { passive: true });
  el.addEventListener("touchmove", (e) => {
    if (!g) return;
    if (e.touches.length > 1) { put(0); g = null; return; }
    const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (!g.side) {
      if (Math.hypot(dx, dy) < 8) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.2) { g = null; return; }
      g.side = true;
    }
    if (e.cancelable) e.preventDefault();
    const dt = e.timeStamp - g.at;
    if (dt > 0) g.v = 0.6 * ((dx - g.dx) / dt) + 0.4 * g.v;
    g.at = e.timeStamp; g.dx = dx;
    put(can(dx < 0 ? 1 : -1) ? dx : dx * 0.2); // past either end it only gives a little
  }, { passive: false });
  const end = (e) => {
    const s = g; g = null;
    if (!s?.side) return;
    const dir = s.dx < 0 ? 1 : -1, v = e.timeStamp - s.at > 90 ? 0 : s.v, flick = Math.abs(v) > 0.35 && Math.sign(v) === -dir && Math.abs(s.dx) > 24;
    if (e.type === "touchend" && can(dir) && (flick || Math.abs(s.dx) > Math.min(120, innerWidth * 0.28))) return void go(dir, s.dx);
    const from = can(dir) ? s.dx : s.dx * 0.2;
    put(0); const a = slide(from, 0, 200, "ease-out"); a.finished.then(() => a.cancel(), () => {});
  };
  el.addEventListener("touchend", end); el.addEventListener("touchcancel", end);
  return go;
}
