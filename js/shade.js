// Turns a photo of a primed model into something that can be painted. The photo's light and dark are read once as the model's
// shape: how lit each spot is, what stands proud, what is recessed, where the sharp edges run. Paint then replaces only the color.
import { film, glaze, linearOf, toLinear } from "./pigment.js";

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a || 1e-6)); return t * t * (3 - 2 * t); };
const LIN = Float32Array.from({ length: 256 }, (_, i) => toLinear(i));
const GAM = Uint8Array.from({ length: 4097 }, (_, i) => { const v = i / 4096; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); });

function box(src, w, h, r, tmp, out) {
  const n = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = src[o] * r; for (let x = 0; x < r; x++) s += src[o + Math.min(w - 1, x)];
    for (let x = 0; x < w; x++) { s += src[o + (x + r < w ? x + r : w - 1)]; tmp[o + x] = s * n; s -= src[o + (x > r ? x - r : 0)]; }
  }
  const sum = new Float64Array(w);
  for (let x = 0; x < w; x++) sum[x] = tmp[x] * r;
  for (let y = 0; y < r; y++) { const o = Math.min(h - 1, y) * w; for (let x = 0; x < w; x++) sum[x] += tmp[o + x]; }
  for (let y = 0; y < h; y++) {
    const a = (y + r < h ? y + r : h - 1) * w, z = (y > r ? y - r : 0) * w, o = y * w;
    for (let x = 0; x < w; x++) { sum[x] += tmp[a + x]; out[o + x] = sum[x] * n; sum[x] -= tmp[z + x]; }
  }
}
/** A soft blur of roughly Gaussian shape, about `r` pixels wide. */
export function blur(src, w, h, r) {
  const a = new Float32Array(src.length), t = new Float32Array(src.length); r = Math.max(1, Math.round(r));
  box(src, w, h, r, t, a); box(a, w, h, r, t, a); return a;
}
/** Evens out grain while keeping edges crisp. */
function clean(p, w, h, r, eps) {
  const n = p.length, m = new Float32Array(n), v = new Float32Array(n), t = new Float32Array(n), sq = new Float32Array(n);
  for (let i = 0; i < n; i++) sq[i] = p[i] * p[i];
  box(p, w, h, r, t, m); box(sq, w, h, r, t, v);
  for (let i = 0; i < n; i++) { const s = Math.max(0, v[i] - m[i] * m[i]), a = s / (s + eps); v[i] = a; m[i] *= 1 - a; }
  const a = new Float32Array(n), b = new Float32Array(n); box(v, w, h, r, t, a); box(m, w, h, r, t, b);
  for (let i = 0; i < n; i++) a[i] = a[i] * p[i] + b[i];
  return a;
}
export function logLight(px) {
  const n = px.length / 4, l = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) l[i] = Math.log(0.2126 * LIN[px[j]] + 0.7152 * LIN[px[j + 1]] + 0.0722 * LIN[px[j + 2]] + 0.004);
  return l;
}
const quantile = (v, use, q) => {
  const s = [], step = Math.max(1, v.length >> 16); for (let i = 0; i < v.length; i += step) if (!use || use[i]) s.push(v[i]);
  if (!s.length) return q.map(() => 0);
  s.sort((a, b) => a - b); return q.map((k) => s[Math.min(s.length - 1, Math.floor(k * s.length))]);
};

export const PRIMERS = { auto: 0, white: 0.8, grey: 0.34, black: 0.035 };
/**
 * Reads the shape out of a photo. `subject` marks the model (1) against the backdrop (0), if known.
 * Lit: 1 where the model faces the light. rise: above 0 on raised detail, below in recesses. edge: thin sharp edges. tx, ty: which way the surface tips.
 */
export function readShape(px, w, h, subject = null) {
  const n = w * h, L = Math.max(w, h), raw = logLight(px), c = clean(raw, w, h, Math.max(2, Math.round(L / 500)), 0.006);
  // Blurs stop at the model's outline, or a white backdrop would make every outline look like a recess.
  let near = (r) => blur(c, w, h, r);
  if (subject) {
    const inside = new Float32Array(n), v = new Float32Array(n); for (let i = 0; i < n; i++) { inside[i] = subject[i] ? 1 : 0; v[i] = subject[i] ? c[i] : 0; }
    near = (r) => { const a = blur(v, w, h, r), b = blur(inside, w, h, r); for (let i = 0; i < n; i++) a[i] = b[i] > 0.02 ? a[i] / b[i] : c[i]; return a; };
  }
  const b1 = near(L / 900), b2 = near(L / 300), b3 = near(L / 90), b4 = near(L / 28);
  // Exposure is judged from where there's detail, so a sheet of white paper behind the model doesn't count.
  const busy = new Float32Array(n); for (let i = 0; i < n; i++) busy[i] = !subject || subject[i] ? Math.abs(b1[i] - b3[i]) : 0;
  const around = blur(busy, w, h, L / 60), [least] = quantile(around, subject, [0.35]), use = new Uint8Array(n); for (let i = 0; i < n; i++) use[i] = (!subject || subject[i]) && around[i] >= least && busy[i] < 0.6 ? 1 : 0;
  const [lo, mid, hi] = quantile(c, use, [0.08, 0.5, 0.9]);
  // Measured against an average that respects outlines, so a surface doesn't seem to glow where it meets a deep shadow.
  const firm = clean(c, w, h, Math.round(L / 90), 0.05), broad = clean(c, w, h, Math.round(L / 28), 0.12);
  const rise = new Float32Array(n), edge = new Float32Array(n), tx = new Float32Array(n), ty = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = b1[i] - b3[i], z = b2[i] - b4[i], up = (v, k) => (v > 0 ? Math.min(v, Math.max(0, k)) : v);
    rise[i] = 0.45 * up(c[i] - b2[i], 0.12) + 0.8 * up(a, 1.6 * (b1[i] - firm[i]) + 0.05) + 0.6 * up(z, 1.4 * (b2[i] - broad[i]) + 0.08);
    edge[i] = Math.max(0, b1[i] - b2[i]) + 0.35 * Math.max(0, b1[i] - b3[i]) - 0.6 * Math.max(0, b3[i] - b1[i]);
  }
  const s = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = 0.35 * b2[i] * (L / 300) + 0.65 * b3[i] * (L / 90);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; tx[i] = s[i - 1] - s[i + 1]; ty[i] = s[i - w] - s[i + w]; }
  const spread = (v) => { const [a, b] = quantile(v, subject, [0.1, 0.9]); return Math.max(1e-3, b - a); };
  const rs = spread(rise); for (let i = 0; i < n; i++) rise[i] /= rs;
  const ts = spread(ty) + spread(tx); for (let i = 0; i < n; i++) { tx[i] *= 2.4 / ts; ty[i] *= 2.4 / ts; }
  return { w, h, px, light: c, rise, edge, tx, ty, lo, mid, hi, subject };
}

/** How the light falls once the photo's exposure and primer are evened out. */
export function setLight(sh, { primer = "auto", depth = 1, light = 1 } = {}) {
  const n = sh.w * sh.h, range = Math.max(0.35, sh.hi - sh.lo), g = clamp(1.95 / range, 0.62, 2.1) * depth, lit = new Float32Array(n);
  const top = sh.hi - 0.04 - Math.log(light);
  for (let i = 0; i < n; i++) { const v = (sh.light[i] - top) * g; lit[i] = v > 0 ? 1 + 0.75 * (1 - Math.exp(-v * 1.2)) : Math.exp(v); }
  const ref = Math.exp(sh.hi), albedo = PRIMERS[primer] || (ref > 0.4 ? Math.max(ref, 0.76) : ref > 0.12 ? Math.max(ref, 0.45) : ref);
  Object.assign(sh, { stamp: (sh.stamp || 0) + 1, lit, lift: albedo / Math.max(0.01, ref), albedo });
  return sh;
}

export const START = { base: 1, layer: 0.5, edge: 0.35, wash: 0.5, contrast: 0.5, glaze: 0.4, dry: 0.45, stipple: 0.3, blend: 0.5, chips: 0.35, streaks: 0.45, spatter: 0.35 };
const films = new Map(), filmOf = (h) => { if (!films.has(h)) films.set(h, film(h)); return films.get(h); };
const noise = (x, y) => { let v = Math.imul(x, 374761393) + Math.imul(y, 668265263); v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };

/** Where the numbers of `map` cut off so that the given share of the area lies above. */
function cut(map, mask, w, b, share) {
  const s = [], step = Math.max(1, Math.round(Math.sqrt((b.x1 - b.x0) * (b.y1 - b.y0) / 40000)));
  for (let y = b.y0; y < b.y1; y += step) for (let x = b.x0; x < b.x1; x += step) { const i = y * w + x; if (mask[i] > 127) s.push(map[i]); }
  if (!s.length) return [0, 1];
  s.sort((p, q) => p - q);
  const at = (q) => s[clamp(Math.floor(q * s.length), 0, s.length - 1)];
  return [at(1 - share), at(0.95) - at(0.05) || 1e-3];
}
// ---------- effects: how much paint lands on each spot ----------
/** Soft random blotches, 0 to 1. A point and a size, so grain can be stretched one way. */
export function grain(x, y, seed = 0) {
  const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v), o = seed * 1013;
  const t = noise(a + o, b), l = noise(a + o, b + 1); return (t + (noise(a + 1 + o, b) - t) * p) * (1 - q) + (l + (noise(a + 1 + o, b + 1) - l) * p) * q;
}
/** A drop of paint with a crisp round edge, kept at the strongest of what is there. */
export function drop(v, w, h, x, y, r, a = 1) {
  for (let j = Math.max(0, Math.ceil(y - r - 1)); j <= Math.min(h - 1, y + r + 1); j++) for (let i = Math.max(0, Math.ceil(x - r - 1)); i <= Math.min(w - 1, x + r + 1); i++) {
    const t = a * clamp(r + 0.5 - Math.hypot(i - x, j - y)); if (t > v[j * w + i]) v[j * w + i] = t;
  }
}
/** Where the paint of an effect lands inside a box: 0 is bare, 1 is covered. Always the same for the same spot of the photo, so nothing flickers. */
const EFFECTS = {
  // A nearly dry brush: only the raised detail catches it, in broken, powdery strokes.
  dry(sh, on, b, u, { amt }) {
    const { w, rise, edge } = sh, [, es] = cut(edge, on, w, b, 0.5), [at, sp] = cut(rise, on, w, b, 0.12 + 0.62 * amt);
    return (x, y, i) => { const g = 0.6 * grain(x / u / 9 + y / u / 40, y / u / 1.6) + 0.4 * noise(x, y) - 0.5; return 0.94 * smooth(at - sp * 0.16, at + sp * 0.2, rise[i] + sp * (0.3 * g + 0.09 * Math.max(0, edge[i]) / es)); };
  },
  // Dots from the tip of an old brush, closer together where the light falls.
  stipple(sh, on, b, u, { amt }, v, bw, bh) {
    const { w, lit } = sh;
    [[3.8, 1], [2.4, 2]].forEach(([size, k]) => { const g = size * u; for (let y = Math.floor(b.y0 / g); y * g < b.y1; y++) for (let x = Math.floor(b.x0 / g); x * g < b.x1; x++) {
      const px = (x + noise(x + k * 97, y)) * g, py = (y + noise(x, y + k * 89)) * g, i = clamp(py | 0, b.y0, b.y1 - 1) * w + clamp(px | 0, b.x0, b.x1 - 1);
      if (noise(x + k * 31, y + k * 57) < (0.06 + 0.9 * amt) * Math.min(1.1, lit[i]) ** 1.4) drop(v, bw, bh, px - b.x0, py - b.y0, g * (0.26 + 0.3 * noise(x + 7, y + k * 11)), 0.8);
    } });
  },
  // A smooth fade from one side, or from the light into the shade.
  blend(sh, on, b, u, { amt, dir = "top" }) {
    const { w, h, lit } = sh, lo = 1.3 * amt - 0.72, f = (t) => 1 - smooth(lo, lo + 0.72, t);
    if (dir === "light" || dir === "shade") {
      const s = blur(lit, w, h, 5 * u), n = 24, at = Array.from({ length: n + 1 }, (_, k) => cut(s, on, w, b, 1 - k / n)[0]);
      return (x, y, i) => { let k = 0; while (k < n - 1 && s[i] > at[k + 1]) k++; const t = clamp((k + clamp((s[i] - at[k]) / (at[k + 1] - at[k] || 1))) / n); return f(dir === "light" ? 1 - t : t); };
    }
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0; return (x, y) => f(dir === "top" ? (y - b.y0) / bh : dir === "bottom" ? (b.y1 - y) / bh : dir === "left" ? (x - b.x0) / bw : (b.x1 - x) / bw);
  },
  // Paint dabbed on with a torn sponge: scuffs along the edges, a few in the open.
  chips(sh, on, b, u, { amt }) {
    const { w, edge } = sh, [at, sp] = cut(edge, on, w, b, 0.12), need = 0.97 - 0.32 * amt;
    return (x, y, i) => { const g = 0.5 * grain(x / u / 8, y / u / 7, 3) + 0.32 * grain(x / u / 3.2, y / u / 3, 5) + 0.18 * grain(x / u / 1.5, y / u / 1.5, 7); return smooth(need - 0.015, need + 0.02, g + 0.3 * smooth(at - sp * 0.5, at + sp * 0.2, edge[i])); };
  },
  // Rust and grime running down from recesses and edges.
  streaks(sh, on, b, u, { amt }, v, bw, bh) {
    const { w, rise } = sh, [at, sp] = cut(rise, on, w, b, 0.8), t = new Float32Array(bw * bh);
    for (let x = 0; x < bw; x++) {
      const X = (x + b.x0) / u, lane = smooth(0.7 - 0.5 * amt, 0.85 - 0.35 * amt, 0.6 * grain(X / 4, 0.5, 11) + 0.4 * grain(X / 1.4, 0.5, 13)), fall = Math.exp(-1 / (u * (14 + 70 * amt * grain(X / 7, 9.5, 17)))); let run = 0;
      for (let y = 0; y < bh; y++) { const i = (y + b.y0) * w + x + b.x0; if (!on[i]) { run = 0; continue; } const from = smooth(at, at - sp * 0.3, rise[i]) * (0.4 + 0.6 * grain(X / 6, (y + b.y0) / u / 6, 19)); run = Math.max(from, run * fall); t[y * bw + x] = run * lane; }
    }
    const s = blur(t, bw, bh, Math.max(1, 0.7 * u)); for (let i = 0; i < s.length; i++) v[i] = Math.min(0.9, 1.6 * s[i]);
  },
  // Flicked off a stiff brush: a few fat drops, many fine ones.
  spatter(sh, on, b, u, { amt }, v, bw, bh) {
    const g = 13 * u; for (let y = Math.floor(b.y0 / g); y * g < b.y1; y++) for (let x = Math.floor(b.x0 / g); x * g < b.x1; x++) for (let k = 0; k < 3; k++) {
      if (noise(x + k * 41, y + 23) > (0.08 + 0.75 * amt) * (0.35 + 1.1 * grain(x / 5, y / 5, 23))) continue;
      const px = (x + noise(x, y + k * 71)) * g - b.x0, py = (y + noise(x + k * 37, y)) * g - b.y0, r = u * (0.7 + 4.6 * noise(x + k, y + 5) ** 5);
      drop(v, bw, bh, px, py, r); if (r > 1.6 * u) for (let q = 1; q < 4; q++) drop(v, bw, bh, px + r * (3 * noise(x + q, y + k) - 1.5), py + r * (3 * noise(x + k, y + q) - 1.5), r * (0.2 + 0.5 * noise(x + q, y + q))); // a fat drop breaks up
    }
  },
};
const made = new WeakMap(); // worked out once for each area, until its settings change
function once(owner, slot, key, make) { let m = made.get(owner); if (!m) made.set(owner, m = new Map()); const o = m.get(slot); if (o?.key === key) return o.val; const val = make(); m.set(slot, { key, val }); return val; }
/** The spread of an effect over a coat's area. Paint put on by hand has no area of its own, so it is judged against the whole model. */
function spreadOf(sh, c, on, b) {
  return once(on, `${c.cov} ${c.id || ""}`, `${c.amt} ${c.dir || ""} ${sh.stamp}`, () => {
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0, v = new Float32Array(bw * bh), f = EFFECTS[c.cov](sh, on, b, sh.unit || Math.max(sh.w, sh.h) / 1400, c, v, bw, bh);
    if (f) for (let y = b.y0, k = 0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++, k++) { const i = y * sh.w + x; if (on[i]) v[k] = f(x, y, i); }
    return { v, b, bw };
  });
}
/** A mask with its stair-stepped edge smoothed to a clean line. */
export function soften(mask, w, h) {
  const v = Float32Array.from(mask), a = blur(v, w, h, 1), out = new Uint8Array(mask.length);
  for (let i = 0; i < out.length; i++) out[i] = clamp((a[i] - 70) * 1.7, 0, 255);
  return out;
}
/** The smallest box that holds everything in a mask, or null when it's empty. */
export function bounds(mask, w, h) {
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (mask[i]) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; y1 = y + 1; }
  return x1 ? { x0, y0, x1, y1 } : null;
}

/**
 * Paints the coats in order and writes the picture into `out` (RGBA). Each coat: { mask, box, h, metal, clear, cov, amt, dir, hand }.
 * `cov` is where the paint goes; `clear` paints (contrast, wash, ink) stay see-through wherever they're put. `hand` marks paint
 * brushed on by hand. With `win`, only that box of the picture is redrawn.
 */
export function paintAll(sh, coats, out, win = null) {
  const { w, h, px, lit, rise, edge, tx, ty, lift } = sh, n = w * h;
  const full = sh.full ||= { x0: 0, y0: 0, x1: w, y1: h }, model = sh.model ||= sh.subject ? Uint8Array.from(sh.subject, (v) => (v ? 255 : 0)) : new Uint8Array(n).fill(255);
  if (win) for (let y = win.y0; y < win.y1; y++) out.set(px.subarray((y * w + win.x0) * 4, (y * w + win.x1) * 4), (y * w + win.x0) * 4); else out.set(px);
  const both = (a, b) => { const o = { x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) }; return o.x1 > o.x0 && o.y1 > o.y0 ? o : null; };
  coats = coats.map((c) => ({ ...c, own: c.hand ? full : c.box, box: c.box && win ? both(c.box, win) : c.box })).filter((c) => c.box); if (!coats.length) return out;
  const all = coats.reduce((a, c) => ({ x0: Math.min(a.x0, c.box.x0), y0: Math.min(a.y0, c.box.y0), x1: Math.max(a.x1, c.box.x1), y1: Math.max(a.y1, c.box.y1) }), { x0: w, y0: h, x1: 0, y1: 0 });
  const bw = all.x1 - all.x0, size = bw * (all.y1 - all.y0), A = new Float32Array(size * 3), M = new Float32Array(size), C = new Float32Array(size);
  for (let y = all.y0, k = 0; y < all.y1; y++) for (let x = all.x0; x < all.x1; x++, k++) {
    const i = (y * w + x) * 4, u = lift / Math.max(0.05, lit[i >> 2]);
    for (let c = 0; c < 3; c++) A[k * 3 + c] = Math.min(0.92, LIN[px[i + c]] * u);
  }
  for (const c of coats) {
    const { mask, box: b, cov, amt } = c, P = linearOf(c.h), on = c.hand ? model : mask, wet = c.clear || cov === "wash" || cov === "contrast" || cov === "glaze", f = wet ? filmOf(c.h) : null;
    // A real paint is never perfectly black or white, which is what keeps detail visible in both.
    for (let j = 0; j < 3; j++) P[j] = 0.008 + P[j] * 0.93;
    const [at, sp] = cov === "layer" ? once(on, "layer" + c.id, amt, () => cut(rise, on, w, c.own, 0.15 + 0.7 * amt)) : cov === "edge" ? once(on, "edge" + c.id, amt, () => cut(edge, on, w, c.own, 0.03 + 0.22 * amt)) : [0, 1];
    const fx = EFFECTS[cov] && spreadOf(sh, c, on, c.own);
    for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) {
      const i = y * w + x, m = mask[i]; if (!m) continue;
      const k = (y - all.y0) * bw + x - all.x0, r = rise[i];
      let v = m / 255;
      if (fx) v *= fx.v[(y - fx.b.y0) * fx.bw + x - fx.b.x0]; else if (cov === "layer") v *= smooth(at - sp * 0.13, at + sp * 0.1, r); else if (cov === "edge") v *= smooth(at - sp * 0.05, at + sp * 0.14, edge[i]);
      if (v <= 0.002) continue;
      if (wet) {
        // Thin paint runs off what stands proud and gathers in the recesses.
        const low = r < 0 ? Math.min(1.6, -r) : 0, high = r > 0 ? Math.min(1, r) : 0;
        const d = cov === "contrast" ? (0.35 + 1.3 * amt) * (0.6 - 0.42 * high + 2.1 * low * Math.sqrt(low)) * (1.35 - 0.5 * Math.min(1.3, lit[i])) : cov === "wash" ? (0.4 + 1.2 * amt) * (0.13 * (1 - high) + 1.7 * low) : cov === "glaze" ? 0.05 + 0.7 * amt : fx ? 1 : 0.35 + 0.75 * amt;
        glaze(A, k * 3, f, d * v);
        if (c.metal) M[k] += (1 - M[k]) * Math.min(1, d * 0.6) * v; else M[k] *= 1 - 0.16 * Math.min(1, d * 0.5) * v;
        C[k] += (1 - C[k]) * v;
      } else {
        if (cov === "base") v *= 0.35 + 0.65 * amt;
        for (let j = 0; j < 3; j++) A[k * 3 + j] += (P[j] - A[k * 3 + j]) * v;
        M[k] += ((c.metal ? 1 : 0) - M[k]) * v; C[k] += (1 - C[k]) * v;
      }
    }
  }
  const Q = [0, 0, 0];
  for (let y = all.y0, k = 0; y < all.y1; y++) for (let x = all.x0; x < all.x1; x++, k++) {
    const t = C[k]; if (t <= 0.002) continue;
    const i = y * w + x, r = clamp(rise[i], -1.5, 1.5), m = M[k], s = lit[i] * Math.exp(0.16 * r);
    const sheen = 0.022 * s * s;
    for (let j = 0; j < 3; j++) Q[j] = A[k * 3 + j] * s + sheen;
    if (m > 0.004) {
      // Metal has no color of its own under the light, it mirrors the room: a bright window above, a dark horizon, light bouncing off the desk.
      const nx = tx[i], ny = ty[i], q = 1 / Math.sqrt(1 + nx * nx + ny * ny), up = -2 * q * q * ny, side = 2 * q * q * nx;
      const flake = noise(x, y) - 0.5, fine = noise(x >> 1, y >> 1) - 0.5;
      const e = up + 0.25 * side + 0.16 * flake + 0.3 * (Math.min(1.4, s) - 0.55);
      const room = 0.16 + 1.25 * smooth(0.02, 0.62, e) + 0.42 * smooth(-0.25, -0.8, e) - 0.1 * smooth(0.16, 0.0, Math.abs(e + 0.12));
      const body = Math.pow(Math.min(1.5, s), 1.25), glint = smooth(0.62, 1.25, s * 0.75 + 0.42 * Math.max(0, e) + 0.12 * Math.max(0, r));
      const lum = body * (0.34 + 0.95 * room) * (1 + 0.15 * fine * Math.min(1, s)), spark = flake > 0.488 ? 0.5 * smooth(0.45, 1, s) : 0;
      // Light bounces around in metal's shadows and picks up more of its color each time, so gold darkens to brown, not green.
      const most = Math.max(A[k * 3], A[k * 3 + 1], A[k * 3 + 2]) + 1e-4, deep = 0.7 * (1 - Math.min(1, lum));
      for (let j = 0; j < 3; j++) {
        const a = Math.min(1, (A[k * 3 + j] * 1.3 + 0.01) * Math.pow(A[k * 3 + j] / most + 1e-4, deep)), hot = a + (1 - a) * 0.45, v = a * lum + hot * (0.75 * glint * glint + spark);
        Q[j] += (v - Q[j]) * m;
      }
    }
    for (let j = 0; j < 3; j++) {
      let v = Q[j]; if (v > 0.62) v = 0.62 + 0.38 * (1 - Math.exp(-(v - 0.62) / 0.42));
      const o = LIN[px[i * 4 + j]]; out[i * 4 + j] = GAM[clamp((o + (v - o) * t) * 4096, 0, 4096) | 0];
    }
  }
  return out;
}
