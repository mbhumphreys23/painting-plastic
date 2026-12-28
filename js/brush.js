// Brushes for painting straight onto the photo. A stroke is a row of dabs, and each brush leaves its own mark. What they build up
// is how much paint lies on each pixel, 0 to 255; shade.js then lights it like any other coat, so the model's detail stays.
import { drop, grain } from "./shade.js";

/** key, name, what it does, how its paint behaves, starting size in points, starting strength */
export const BRUSHES = [
  ["detail", "Detail", "A fine point with a crisp edge, for lines, eyes and trim.", "base", 5, 1],
  ["round", "Round", "An everyday brush with a slightly soft edge.", "base", 18, 1],
  ["air", "Airbrush", "A soft spray that builds up the longer you stay.", "base", 46, 0.7],
  ["dry", "Drybrush", "Catches only the raised detail, in broken strokes.", "dry", 40, 0.8],
  ["stipple", "Stipple", "Dabs of small dots, for texture and rough blends.", "base", 26, 0.8],
  ["sponge", "Sponge", "Torn-sponge scuffs, for chipped paint and rust.", "base", 24, 1],
  ["flick", "Spatter", "Flicks of drops, for mud and blood.", "base", 46, 1],
  ["wash", "Wash", "Thin paint that runs into the recesses.", "wash", 34, 0.8],
  ["glaze", "Glaze", "A thin tint. Go over it again to deepen it.", "glaze", 30, 0.5],
];
export const brushOf = (k) => BRUSHES.find((b) => b[0] === k) || BRUSHES[1];

const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const GAP = { detail: 0.25, round: 0.2, air: 0.2, dry: 0.15, stipple: 0.55, sponge: 0.7, flick: 0.9, wash: 0.2, glaze: 0.2 }; // room between dabs, as a share of the brush's radius

/**
 * One stroke. `m` is changed in place, `limit` (0 to 255 for each pixel, or null) is what the paint may land on, `r` the radius in pixels.
 * Going over the same spot twice in one stroke doesn't add more, except with the airbrush. `to` draws up to a point and returns the box it touched.
 */
export function stroke({ m, w, h, limit = null, brush = "round", r = 10, strength = 1, erase = false, rand = Math.random }) {
  const old = m.slice(), wet = new Float32Array(m.length), hairs = Array.from({ length: 24 }, () => rand()), seed = Math.floor(rand() * 999); r = Math.max(0.6, r);
  let at = null, left = 0, way = [1, 0], box = null;
  const reach = brush === "flick" ? r * 1.35 + 2 : r + 2;
  const mark = (x, y, size) => {
    const R = r * size, x0 = Math.max(0, Math.floor(x - reach)), y0 = Math.max(0, Math.floor(y - reach)), x1 = Math.min(w, Math.ceil(x + reach) + 1), y1 = Math.min(h, Math.ceil(y + reach) + 1); if (x1 <= x0 || y1 <= y0) return;
    if (brush === "stipple" || brush === "flick") {
      const fat = brush === "flick", n = fat ? 11 : 20;
      for (let k = 0; k < n; k++) { const a = rand() * 6.2832, d = Math.sqrt(rand()) * R * (fat ? 1.2 : 0.9); drop(wet, w, h, x + Math.cos(a) * d, y + Math.sin(a) * d, Math.max(0.7, fat ? R * (0.02 + 0.13 * rand() ** 5) : R * (0.035 + 0.05 * rand()))); }
    } else {
      const slip = brush === "sponge" ? rand() * 500 : 0, fine = Math.max(1, R / 7);
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
        const dx = i - x, dy = j - y, d = Math.hypot(dx, dy) / R; if (d > 1.15) continue; const o = j * w + i; let v;
        if (brush === "detail") v = clamp((1 - d) * R + 0.5);
        else if (brush === "air") { v = 0.13 * Math.exp(-4.2 * d * d) * (1 - smooth(0.85, 1.05, d)); wet[o] += (1 - wet[o]) * v; continue; }
        else if (brush === "dry") { const side = (dx * -way[1] + dy * way[0]) / R, along = (i * way[0] + j * way[1]) / R, p = (side + 1) * 11.5, a = Math.max(0, Math.min(22, p | 0)), hair = hairs[a] + (hairs[a + 1] - hairs[a]) * clamp(p - a); v = (1 - smooth(0.7, 1, d)) * smooth(0.42, 0.72, hair * 0.55 + 0.65 * grain(along * 2.4, side * 11 + seed, 31)); }
        else if (brush === "sponge") v = (1 - smooth(0.75, 1, d)) * smooth(0.55, 0.6, 0.6 * grain((i + slip) / fine / 2.2, (j + slip) / fine / 2, 37) + 0.4 * grain((i + slip) / fine, (j + slip) / fine, 41));
        else v = 1 - smooth(Math.max(0, Math.min(0.55, 1 - 2 / R)), 1.05, d);
        if (v > wet[o]) wet[o] = v;
      }
    }
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const o = j * w + i; if (!wet[o]) continue; const v = Math.min(1, wet[o]) * strength * (limit ? limit[o] / 255 : 1); m[o] = Math.round(erase ? old[o] * (1 - v) : old[o] + (255 - old[o]) * v); }
    box = box ? { x0: Math.min(box.x0, x0), y0: Math.min(box.y0, y0), x1: Math.max(box.x1, x1), y1: Math.max(box.y1, y1) } : { x0, y0, x1, y1 };
  };
  return {
    old,
    to(x, y, size = 1) {
      box = null; if (!at) { at = [x, y]; if (brush !== "dry") mark(x, y, size); return box; }
      const gap = Math.max(0.5, r * size * GAP[brush]), dx = x - at[0], dy = y - at[1], far = Math.hypot(dx, dy); if (!far) return null;
      if (far > 0.5) way = [dx / far, dy / far];
      let go = gap - left; for (; go <= far; go += gap) mark(at[0] + dx * go / far, at[1] + dy * go / far, size);
      left = far - (go - gap); at = [x, y]; return box;
    },
    /** The airbrush keeps spraying while it's held still. */
    hold() { box = null; if (at && brush === "air") mark(at[0], at[1], 1); return box; },
  };
}
