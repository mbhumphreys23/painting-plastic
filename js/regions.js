// Finds the parts of a model in a photo. The dark lines on it (recesses, panel lines, the shadow where parts meet) are the borders,
// and so is a sharp jump in tone, where one part stands in front of another.
// They split it into small pieces, then pieces with the faintest line between them are joined, over and over, until one is left.
// The order they joined in is what makes "Bigger" and "Smaller" work.
// Where the device can run them, two small networks (partfinder.js) trace the borders and say which part a tap means; the pieces give that answer its sharp outline.
import { blur, logLight } from "./shade.js";
import { look, PANE } from "./partfinder.js";

const CUT = 0.75; // a line this dark between two pieces keeps them apart
const LINE = 0.6; // from here a mark counts as part of a line
const MOVES = (w) => [1, -1, w, -w];

/** How strong a line runs through each pixel: a step from light to dark, or a thin dark crease. */
function lines(l, w, h) {
  const L = Math.max(w, h), a = blur(l, w, h, L / 900), b = blur(l, w, h, L / 350), c = blur(l, w, h, L / 130), g = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, fine = Math.hypot(a[i + 1] - a[i - 1], a[i + w] - a[i - w]), wide = Math.hypot(b[i + 1] - b[i - 1], b[i + w] - b[i - w]);
    g[i] = fine * 0.7 + wide * 1.3 + 0.9 * Math.max(0, b[i] - a[i]) + 0.7 * Math.max(0, c[i] - b[i]);
  }
  return g;
}

/**
 * The dark lines on a model, 0 to 1: places darker than what lies on both sides, from a hair-thin panel line to a wide recess.
 * A plain change from light to dark, like shading around a curve, isn't a line.
 */
export function darkLines(l, w, h, on) {
  const n = w * h, L = Math.max(w, h), out = new Float32Array(n);
  if (on) { // give the backdrop the tone of the model next to it, so a thin part in front of a bright backdrop isn't taken for a line
    const m = Float32Array.from(on), v = l.map((t, i) => (on[i] ? t : 0)); l = l.slice();
    for (const r of [L / 150, L / 30]) { const a = blur(v, w, h, r), b = blur(m, w, h, r); for (let i = 0; i < n; i++) if (!m[i] && b[i] > 0.02) { l[i] = v[i] = a[i] / b[i]; m[i] = 1; } }
  }
  // Each line is measured against what surrounds it, so a hair-thin line on a smooth plate counts as much as a deep shadow between limbs.
  [L / 700, L / 400, L / 220, L / 120, L / 65].forEach((s, k) => {
    const R = Math.max(1 + (k > 0), Math.round(s)), q = Math.max(1, Math.round(R * 0.7)), b = blur(l, w, h, R * 0.4), way = [R, R * w, q * w + q, q * w - q], v = new Float32Array(n), least = [0.03, 0.05, 0.12, 0.3, 0.8][k];
    for (let y = R; y < h - R; y++) for (let x = R; x < w - R; x++) {
      const i = y * w + x, c = b[i]; if (on && !on[i]) continue;
      let m = 0; for (const d of way) { const p = b[i + d], j = b[i - d], u = (p < j ? p : j) - c; if (u > m) m = u; }
      v[i] = m;
    }
    const near = blur(v, w, h, R * 5);
    for (let i = 0; i < n; i++) if (v[i] > 0) { const u = Math.min(1, 1.35 * v[i] / (v[i] + least + near[i])); if (u > out[i]) out[i] = u; }
  });
  return out;
}
/**
 * Sharp jumps in tone, 0 to 1: where one part stands in front of another and there is no dark line between them. Shading around
 * a curve changes just as much, but over a longer way, so it doesn't count.
 */
export function sharpEdges(l, w, h, on) {
  const n = w * h, L = Math.max(w, h), out = new Float32Array(n), v = new Float32Array(n), a = blur(l, w, h, L / 1200), R = Math.max(1, Math.round(L / 700)), Q = Math.max(3, Math.round(L / 180)), k = Math.SQRT1_2;
  for (let y = Q; y < h - Q; y++) for (let x = Q; x < w - Q; x++) {
    const i = y * w + x; if (on && !on[i]) continue;
    let m = 0; for (const [d, f] of [[1, 1], [w, 1], [w + 1, k], [w - 1, k]]) {
      const r = Math.max(1, Math.round(R * f)), q = Math.round(Q * f), s = Math.abs(a[i + d * r] - a[i - d * r]), wide = Math.max(Math.abs(a[i + d * q] - a[i - d * q]), s), u = s * Math.min(1, Math.max(0, (s / wide - 0.35) / 0.3)); if (u > m) m = u;
    }
    v[i] = m;
  }
  const near = blur(v, w, h, L / 90);
  for (let i = 0; i < n; i++) if (v[i] > 0) out[i] = Math.min(1, 1.3 * v[i] / (v[i] + 0.08 + 2 * near[i]));
  return out;
}
/** Marks too short to outline anything, such as holes, rivets and pits, are taken out of the lines. Returns a number per pixel: which mark it was part of, or 0. */
function shortMarks(line, w, h) {
  const n = w * h, mark = new Int32Array(n), seen = new Uint8Array(n), q = new Int32Array(n), most = Math.max(w, h) * 0.035, reach = Math.max(1, Math.round(Math.max(w, h) * 0.003)); let id = 0; // marks nearly touching in a row, like a line of slots, are one dashed line
  for (let s = 0; s < n; s++) {
    if (seen[s] || line[s] < LINE) continue;
    let head = 0, tail = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; seen[s] = 1; q[tail++] = s;
    while (head < tail) {
      const i = q[head++], x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) { const a = x + dx, b = y + dy, j = b * w + a; if (a >= 0 && b >= 0 && a < w && b < h && !seen[j] && line[j] >= LINE) { seen[j] = 1; q[tail++] = j; } }
    }
    if (Math.max(x1 - x0, y1 - y0) > most) continue;
    id++; for (let k = 0; k < tail; k++) mark[q[k]] = id;
  }
  // Fade the soft rim of each mark along with it.
  const near = blur(Float32Array.from(mark, (v) => (v ? 1 : 0)), w, h, Math.max(2, most / 12)), keep = blur(Float32Array.from(line, (v, i) => (v >= LINE && !mark[i] ? 1 : 0)), w, h, 2);
  for (let i = 0; i < n; i++) if (mark[i] || near[i] > 0.05 && keep[i] < 0.02) line[i] *= 0.15;
  return mark;
}
/** The dark insides of holes: marks much darker than the surface around them. */
function findHoles(l, mark, w, h) {
  const box = new Map(), out = new Uint8Array(w * h);
  for (let i = 0; i < mark.length; i++) if (mark[i]) { const x = i % w, y = (i / w) | 0, b = box.get(mark[i]); if (b) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } else box.set(mark[i], [x, y, x, y]); }
  for (const [x0, y0, x1, y1] of box.values()) {
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1; if (Math.min(bw, bh) < 5 || Math.max(bw, bh) > Math.min(bw, bh) * 2.2) continue;
    const rim = [], a = Math.max(0, x0 - 2), b = Math.min(w - 1, x1 + 2), c = Math.max(0, y0 - 2), d = Math.min(h - 1, y1 + 2);
    for (let x = a; x <= b; x++) rim.push(l[c * w + x], l[d * w + x]); for (let y = c; y <= d; y++) rim.push(l[y * w + a], l[y * w + b]);
    const flat = rim.sort((p, q) => p - q)[rim.length >> 1]; let low = flat; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) low = Math.min(low, l[y * w + x]);
    if (flat - low < 0.7) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (l[y * w + x] < flat - (flat - low) * 0.35) out[y * w + x] = 1;
  }
  return out;
}
/** How far each pixel is from a line, in pixels, up to `most`. */
function away(line, w, h, most) {
  const d = new Float32Array(w * h).fill(most);
  for (let i = 0; i < d.length; i++) if (line[i] > 0.35) d[i] = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let v = d[i]; if (x) v = Math.min(v, d[i - 1] + 1); if (y) { v = Math.min(v, d[i - w] + 1); if (x) v = Math.min(v, d[i - w - 1] + 1.41); if (x < w - 1) v = Math.min(v, d[i - w + 1] + 1.41); } d[i] = v; }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let v = d[i]; if (x < w - 1) v = Math.min(v, d[i + 1] + 1); if (y < h - 1) { v = Math.min(v, d[i + w] + 1); if (x < w - 1) v = Math.min(v, d[i + w + 1] + 1.41); if (x) v = Math.min(v, d[i + w - 1] + 1.41); } d[i] = v; }
  return d;
}

/** The plain backdrop: whatever can be reached from the photo's border without crossing a line or changing tone much. Null if there isn't one. */
function backdrop(px, g, w, h) {
  const n = w * h, out = new Uint8Array(n), q = new Int32Array(n); let head = 0, tail = 0;
  const near = (i, j) => Math.abs(px[i * 4] - px[j * 4]) + Math.abs(px[i * 4 + 1] - px[j * 4 + 1]) + Math.abs(px[i * 4 + 2] - px[j * 4 + 2]);
  // Lines count as wider than they are here, so the flood can't squeeze through a faint gap in the model's outline.
  const calm = 0.09, wall = blur(Float32Array.from(g, (v) => (v < calm ? 0 : 1)), w, h, Math.max(w, h) / 260), add = (i) => { if (!out[i] && wall[i] < 0.02) { out[i] = 1; q[tail++] = i; } };
  for (let x = 0; x < w; x++) { add(x); add((h - 1) * w + x); } for (let y = 0; y < h; y++) { add(y * w); add(y * w + w - 1); }
  while (head < tail) { const i = q[head++], x = i % w; for (const d of MOVES(w)) { const j = i + d; if (j < 0 || j >= n || (d === 1 && x === w - 1) || (d === -1 && !x)) continue; if (!out[j] && near(i, j) < 14) add(j); } }
  const reached = tail, mid = [0, 1, 2].map((c) => { const v = []; for (let k = 0; k < reached; k += 1 + (reached >> 12)) v.push(px[q[k] * 4 + c]); return v.sort((x, y) => x - y)[v.length >> 1] ?? 0; });
  // Backdrop the border can't reach: gaps in the backdrop's tone, such as between the legs, and any large stretch flatter than a lit surface could be.
  const off = (i) => Math.abs(px[i * 4] - mid[0]) + Math.abs(px[i * 4 + 1] - mid[1]) + Math.abs(px[i * 4 + 2] - mid[2]), tried = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    if (out[s] || tried[s] || wall[s] > 0.02) continue;
    const at = tail; let sum = 0, tone = 0; tried[s] = 1; q[tail++] = s;
    for (let k = at; k < tail; k++) { const i = q[k], x = i % w; sum += g[i]; tone += off(i); for (const d of MOVES(w)) { const j = i + d; if (j < 0 || j >= n || (d === 1 && x === w - 1) || (d === -1 && !x) || tried[j] || out[j] || wall[j] > 0.02 || near(i, j) >= 14) continue; tried[j] = 1; q[tail++] = j; } }
    const size = tail - at;
    if (sum / size < (size > n * 0.05 ? 0.045 : 0.03) && (size > n * 0.05 || (size > n * 0.0006 && reached > n * 0.05 && tone / size < 60))) for (let k = at; k < tail; k++) out[q[k]] = 1; else tail = at;
  }
  if (tail < n * 0.1 || tail > n * 0.97) return null;
  // Pockets of backdrop in the model's shadow, such as under an arm: colors that are common in the backdrop and rare on the model.
  const bin = (i) => (px[i * 4] >> 4) << 8 | (px[i * 4 + 1] >> 4) << 4 | px[i * 4 + 2] >> 4, inB = new Float32Array(4096), inM = new Float32Array(4096), blank = tail;
  for (let i = 0; i < n; i++) (out[i] ? inB : inM)[bin(i)]++;
  const own = [0, 1, 2].map((c) => { const v = []; for (let i = 0; i < n; i += 13) if (!out[i]) v.push(px[i * 4 + c]); return v.sort((x, y) => x - y)[v.length >> 1] ?? 0; });
  const sum3 = (v) => v[0] + v[1] + v[2], gulf = sum3(mid) > sum3(own) ? Math.abs(mid[0] - own[0]) + Math.abs(mid[1] - own[1]) + Math.abs(mid[2] - own[2]) : 0; // a bright table gets darker in the shade, but stays nearer to its own color than to the model's
  const like = (i) => { const b = bin(i); return inB[b] / blank > 4 * inM[b] / (n - blank) || off(i) < Math.max(40, gulf * 0.36); };
  let same = 0; tried.fill(0); for (let i = 0; i < n; i++) if (!out[i] && like(i)) same++;
  if (blank > n * 0.15 && same < (n - blank) * 0.3) for (let s = 0; s < n; s++) { // skipped when the model is about the same color as the backdrop
    if (out[s] || tried[s] || !like(s)) continue;
    const at = tail; tried[s] = 1; q[tail++] = s;
    for (let k = at; k < tail; k++) { const i = q[k], x = i % w; for (const d of MOVES(w)) { const j = i + d; if (j < 0 || j >= n || (d === 1 && x === w - 1) || (d === -1 && !x) || tried[j] || out[j] || !like(j)) continue; tried[j] = 1; q[tail++] = j; } }
    if (tail - at > n * 0.0004) for (let k = at; k < tail; k++) out[q[k]] = 1; else tail = at;
  }
  // The flood stops a little short of the outline, so carry its color the last few pixels.
  const ref = new Int32Array(n); for (let k = 0; k < tail; k++) ref[q[k]] = q[k];
  let from = 0; for (let step = Math.round(Math.max(w, h) / 70); step > 0; step--) {
    const end = tail; for (; from < end; from++) { const i = q[from], x = i % w; for (const d of MOVES(w)) { const j = i + d; if (j < 0 || j >= n || (d === 1 && x === w - 1) || (d === -1 && !x) || out[j] || near(ref[i], j) > 34) continue; out[j] = 1; ref[j] = ref[i]; q[tail++] = j; } }
  }
  // A bright backdrop with soft shading in it isn't one: it has run into a model of the same color.
  let shaded = 0, calmed = 0; for (let i = 0; i < n; i++) if (out[i] && wall[i] < 0.02) { calmed++; if (g[i] > 0.02) shaded++; }
  if (gulf && shaded > calmed * 0.1) return null;
  return out;
}

/**
 * The model without the dark rim it keeps in front of a dark backdrop, where glow holds the backdrop's flood back. Tapping is better off
 * with that rim, but paint on it would show as a halo.
 */
export function snug(px, subject, w, h) {
  const out = Uint8Array.from(subject), q = [], n = w * h, tone = (i) => px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2], sides = MOVES(w), ref = new Int32Array(n);
  for (let i = w; i < n - w; i++) if (!out[i] && tone(i) < 110 && sides.some((d) => out[i + d])) { ref[i] = i; q.push(i); }
  let from = 0; for (let step = Math.round(Math.max(w, h) / 45); step > 0; step--) for (const end = q.length; from < end; from++) { const i = q[from]; for (const d of sides) { const j = i + d; if (j < 0 || j >= n || !out[j] || tone(j) > 78 || Math.abs(tone(ref[i]) - tone(j)) > 34) continue; out[j] = 0; ref[j] = ref[i]; q.push(j); } }
  return out;
}
/** Splits the photo into a tree of parts. `view` is what the networks saw in it, if they could run. */
export function findParts(px, w, h, view = null) {
  const n = w * h, l = logLight(px), step = lines(l, w, h), back = backdrop(px, step, w, h), g = darkLines(l, w, h, back && back.map((v) => 1 - v));
  const jump = sharpEdges(l, w, h, back && back.map((v) => 1 - v)); for (let i = 0; i < n; i++) g[i] = Math.max(g[i], jump[i]);
  const holes = findHoles(l, shortMarks(g, w, h), w, h);
  if (view) for (let i = 0; i < n; i++) g[i] = back?.[i] ? 0 : view.edge[i] / 255; // the traced borders replace the ones worked out from light and dark
  else if (!back) for (let i = 0; i < n; i++) g[i] = Math.max(g[i], Math.min(1, Math.max(0, (step[i] - 0.1) / 0.25))); // no plain backdrop to trace, so a sharp jump in tone has to stand in for the model's outline
  // Flood from the open middle of each part outward. Floods meet along dark lines, and straight across any small gap in one.
  const far = Math.max(w, h) / 25, d = away(g, w, h, far), hill = new Float32Array(n);
  for (let i = 0; i < n; i++) hill[i] = back?.[i] ? 0 : 0.2 * (1 - d[i] / far) + 0.6 * g[i] + 0.05 * Math.min(1, step[i]);
  const count = new Int32Array(1025), lev = new Uint16Array(n), order = new Int32Array(n);
  for (let i = 0; i < n; i++) { lev[i] = Math.min(1023, hill[i] * 1023) | 0; count[lev[i] + 1]++; }
  for (let i = 0; i < 1024; i++) count[i + 1] += count[i];
  for (let i = 0; i < n; i++) order[count[lev[i]]++] = i;
  const lab = new Int32Array(n).fill(-1); let k = 0; const mv = MOVES(w);
  for (let o = 0; o < n; o++) {
    const i = order[o], x = i % w; let best = -1, bl = 9999;
    for (const d of mv) { const j = i + d; if (j < 0 || j >= n || (d === 1 && x === w - 1) || (d === -1 && !x)) continue; if (lab[j] >= 0 && lev[j] < bl) { bl = lev[j]; best = lab[j]; } }
    lab[i] = best < 0 ? k++ : best;
  }
  // Neighbouring pieces, with how strong the line between them is.
  const size = new Float64Array(2 * k), rim = new Float64Array(2 * k), clear = new Float64Array(2 * k), bg = new Float64Array(2 * k), links = Array.from({ length: k }, () => new Map());
  // s: how strong the line is, n: how long, c: how much of it is a clear border.
  const touch = (a, b, v) => { const c = Math.min(1, Math.max(0, (v - 0.25) / 0.35)); for (const [p, q] of [[a, b], [b, a]]) { const e = links[p].get(q); if (e) { e.s += v; e.n++; e.c += c; } else links[p].set(q, { s: v, n: 1, c }); } };
  for (let i = 0; i < n; i++) {
    const a = lab[i], x = i % w, line = (j) => (back && back[i] !== back[j] ? 1 : Math.max(g[i], g[j])); size[a]++; if (back?.[i]) bg[a]++;
    if (x < w - 1 && lab[i + 1] !== a) touch(a, lab[i + 1], line(i + 1));
    if (i + w < n && lab[i + w] !== a) touch(a, lab[i + w], line(i + w));
  }
  for (let a = 0; a < k; a++) for (const e of links[a].values()) { rim[a] += e.n; clear[a] += e.c; }
  const tiny = n * 0.00012, unit = n * 0.004, heap = [], alive = new Uint8Array(2 * k).fill(1, 0, k), kids = [], cost = new Float32Array(2 * k), seam = new Float32Array(2 * k), up = new Int32Array(2 * k).fill(-1);
  const price = (a, b, e) => {
    const s = Math.min(size[a], size[b]), line = e.s / e.n;
    if (back && (bg[a] / size[a] > 0.5) !== (bg[b] / size[b] > 0.5)) return s < tiny ? 0.5 + line : 50 + line; // the model joins the backdrop last
    return s < tiny ? line * 0.001 * s / tiny : line * Math.pow(Math.min(4, s / unit), 0.1) * Math.pow(Math.max(0.02, Math.min(1, e.n / Math.min(rim[a], rim[b]))), -0.2); // pieces that barely touch, like a hand in front of a helmet, stay apart
  };
  const push = (v) => { let i = heap.length; heap.push(v); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= v[0]) break; heap[i] = heap[p]; i = p; } heap[i] = v; };
  const pop = () => { const r = heap[0], v = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= v[0]) break; heap[i] = heap[c]; i = c; } heap[i] = v; } return r; };
  for (let a = 0; a < k; a++) for (const [b, e] of links[a]) if (a < b) push([price(a, b, e), a, b]);
  let next = k, high = 0;
  while (heap.length) {
    const [c, a, b] = pop(); if (!alive[a] || !alive[b]) continue;
    const m = next++; high = Math.max(high, c); alive[a] = alive[b] = 0; alive[m] = 1; up[a] = up[b] = m; cost[m] = high; kids[m] = [a, b]; { const e = links[a].get(b); seam[m] = e.s / e.n; }
    size[m] = size[a] + size[b]; bg[m] = bg[a] + bg[b]; rim[m] = rim[a] + rim[b] - 2 * links[a].get(b).n; clear[m] = clear[a] + clear[b] - 2 * links[a].get(b).c;
    const A = links[a], B = links[b], [big, small] = A.size > B.size ? [A, B] : [B, A];
    big.delete(a); big.delete(b);
    for (const [o, e] of small) { if (o === a || o === b) continue; const f = big.get(o); if (f) { f.s += e.s; f.n += e.n; f.c += e.c; } else big.set(o, e); }
    links[m] = big; links[a] = links[b] = null;
    for (const [o, e] of big) { const lo = links[o]; lo.delete(a); lo.delete(b); lo.set(m, e); push([price(m, o, e), m, o]); }
  }
  // Number the pieces so that every part of the tree is one unbroken run of numbers.
  const from = new Int32Array(next), to = new Int32Array(next), stack = []; let c = 0;
  for (let r = next - 1; r >= 0; r--) if (up[r] < 0) stack.push(r);
  while (stack.length) { const v = stack.pop(); if (v < 0) { to[~v] = c; continue; } from[v] = c; if (kids[v]) { stack.push(~v, kids[v][1], kids[v][0]); } else to[v] = ++c; }
  for (let i = 0; i < n; i++) lab[i] = from[lab[i]];
  const leaf = new Int32Array(c); for (let v = 0; v < k; v++) leaf[from[v]] = v;
  const subject = back && back.map((v) => 1 - v);
  return { w, h, l, view, lab, g, holes, kids, leaf, up, size, rim, clear, seam, bg, cost, from, to, subject, whole: subject ? subject.reduce((a, b) => a + b, 0) : n * 0.35 };
}

/** The small piece under a point, for filling by dragging: as far as it goes without crossing a clear line. */
export function pieceAt(t, x, y) {
  const most = t.w * t.h * 0.006; let v = t.leaf[t.lab[y * t.w + x]];
  while (t.up[v] >= 0 && t.size[t.up[v]] < most && (t.size[v] < most * 0.04 || t.cost[t.up[v]] < 0.35)) v = t.up[v];
  return v;
}
const GLANCES = [0.032, 0.05, 0.078, 0.12, 0.19, 0.29, 0.45, 0.68]; // how much of the photo to look at around a tap, from a small part to most of the model
/** How good each look's answer seems: a crisp outline, not running out of the square it was given, and close to what the look one size up or down found. */
function rate(t, seen) {
  const S = PANE; for (const r of seen) r.cut = snap(t, r);
  const same = (a, b) => { if (!b || !a.cut.length || !b.cut.length) return 0; const has = new Set(a.cut); let both = 0; for (const v of b.cut) if (has.has(v)) both += t.size[v]; return both / (a.cut.size + b.cut.size - both); };
  seen.forEach((r, k) => {
    const p = r.p; let on = 0, hi = 0, lo = 0, rim = 0; for (let i = 0; i < p.length; i++) { if (p[i] > 0.4) lo++; if (p[i] > 0.5) on++; if (p[i] > 0.6) hi++; }
    for (let i = 0; i < S; i++) rim += (p[i] > 0.5) + (p[(S - 1) * S + i] > 0.5) + (p[i * S] > 0.5) + (p[i * S + S - 1] > 0.5);
    r.score = on < 250 ? 0 : ((hi + 1) / (lo + 1)) * Math.max(0, 1 - rim / (2 * S)) * (0.05 + Math.max(same(r, seen[k - 1]), same(r, seen[k + 1]))) ** 0.25;
  }); return [...seen].sort((a, b) => b.score - a.score);
}
/** The pieces an answer covers more than half of, so its outline follows the borders in the photo to the pixel. */
function snap(t, r) {
  const { w, h, lab } = t, half = r.size / 2, S = PANE, k = S / r.size, p = r.p, sum = new Map(), spot = (a, c) => { const u = Math.min(S - 1, Math.max(0, (a - c + half) * k - 0.5)), i = u | 0; return [i, Math.min(S - 1, i + 1), u - i]; };
  const x0 = Math.max(0, Math.ceil(r.x - half)), x1 = Math.min(w - 1, Math.floor(r.x + half)), y0 = Math.max(0, Math.ceil(r.y - half)), y1 = Math.min(h - 1, Math.floor(r.y + half)), cols = []; for (let a = x0; a <= x1; a++) cols.push(spot(a, r.x));
  for (let b = y0; b <= y1; b++) { const [v0, v1, f] = spot(b, r.y); for (let a = x0; a <= x1; a++) { const [u0, u1, g] = cols[a - x0], q = (p[v0 * S + u0] * (1 - g) + p[v0 * S + u1] * g) * (1 - f) + (p[v1 * S + u0] * (1 - g) + p[v1 * S + u1] * g) * f; if (q > 0.02) { const l = lab[b * w + a]; sum.set(l, (sum.get(l) || 0) + q); } } }
  const list = []; for (const [l, q] of sum) { const v = t.leaf[l]; if (q > t.size[v] * 0.5) list.push(v); }
  const kept = list.length ? joined(t, list, t.leaf[lab[r.y * w + r.x]]) : list; kept.size = kept.reduce((n, v) => n + t.size[v], 0); kept.whole = true; return kept; // no stray bits elsewhere
}
/** The squares to look at around a tap, from small to large. */
export const glances = (t, x, y) => GLANCES.map((k) => ({ x, y, size: Math.max(24, k * Math.max(t.w, t.h)) }));
/** The part under a point, as sizes from small to large, and which one to start with. `find` is the networks, if the device can run them. `looks` is what they saw, if that's been worked out already. */
export function partAt(t, x, y, zoom = 1, find = null, looks = null) {
  const plain = byLines(t, x, y, zoom); if (!find || !t.view || (t.subject && !t.subject[y * t.w + x])) return plain;
  const seen = rate(t, looks || glances(t, x, y).map((g) => look(find, t.view, x, y, g.size))), first = seen[0].score ? seen[0].cut : []; if (!first.length) return plain;
  const levels = [first], sizeOf = (v) => (Array.isArray(v) ? v.reduce((n, u) => n + t.size[u], 0) : t.size[v]);
  for (const r of seen.slice(1)) if (r.score > seen[0].score * 0.6) { const s = r.cut; if (s.length && levels.every((o) => s.size < o.size * 0.8 || s.size > o.size * 1.25)) levels.push(s); }
  levels.sort((a, b) => a.size - b.size); for (const v of plain.levels) if (sizeOf(v) > sizeOf(levels.at(-1)) * 1.25) levels.push(v);
  return { levels, at: levels.indexOf(first) };
}
/** The same, going by the borders alone. */
function byLines(t, x, y, zoom) {
  const least = Math.max(0.001, 0.004 / zoom ** 3), lean = Math.min(0.1, Math.max(0, zoom - 1) * 0.1); // zoomed in, a tap leans toward smaller parts
  const all = [], own = t.whole, min = t.w * t.h * 0.00025, onBack = t.subject && !t.subject[y * t.w + x];
  for (let v = t.leaf[t.lab[y * t.w + x]]; v >= 0; v = t.up[v]) {
    if (!onBack && t.subject && t.size[v] > own * 1.02) break; if (t.size[v] < min && t.up[v] >= 0) continue;
    // The outline decides: how much of it is a clear border. The fourth power makes a gap in it cost far more than anything else can win back.
    const size = t.size[v], closed = t.rim[v] ? t.clear[v] / t.rim[v] : 0; all.push({ v, size, closed, score: closed ** 4 * size ** -lean });
  }
  const top = (v, k) => Math.max(0, ...v.map((p) => p[k])); // a small part counts too if its outline is closed
  let fair = all.filter((p) => p.size > own * (p.closed >= 0.94 ? 0.001 : least) && p.size < own * 0.16);
  const large = all.filter((p) => p.size >= own * 0.16 && p.size < own * 0.6); if (t.subject && top(fair, "closed") < 0.65 && top(large, "closed") > top(fair, "closed") * 1.3) fair = large; // nothing small has an outline, so the part itself is large
  const first = fair.find((p) => p.score >= top(fair, "score") * 0.9) || all.findLast((p) => p.size < own * 0.16) || all[0];
  // The sizes on offer: the best finished ones, never two that look alike, and no wide gaps.
  const keep = []; all.forEach((p, i) => {
    const last = keep.at(-1), next = all[i + 1]; if (p === first) { while (keep.length && keep.at(-1).size > p.size * 0.8) keep.pop(); keep.push(p); return; }
    if (last && p.size < last.size * 1.25) { if (last !== first && p.score > last.score) keep[keep.length - 1] = p; return; }
    if (!last || !next || p.score >= Math.max(all[i - 1]?.score || 0, next.score) || next.size > last.size * 2.4) keep.push(p);
  });
  // Up to the starting size, pieces cut off by a dark line of their own (a bolt, a hole, a hose lying against the plate) stay out. "Bigger" brings them in.
  const levels = []; let at = 0;
  keep.forEach((p, i) => {
    if (p.size <= first.size) { levels.push(without(t, t.leaf[t.lab[y * t.w + x]], p.v)); at = levels.length - 1; }
    if (p.size > first.size || (p === first && !levels[at].whole)) levels.push(p.v);
    const q = keep[i + 1]; if (q && q.size > p.size * 2.4 && p.size >= first.size) levels.push(...between(t, p.v, q.v));
  });
  return { levels, at };
}
/** The part `top` around the piece `leaf`, as a list of pieces, minus smaller ones that a dark line cuts off. `whole` says if nothing was. */
function without(t, leaf, top) {
  const list = [leaf]; let gone = 0;
  const walk = (v) => { // the larger half of a piece, and the smaller one if nothing dark runs between them
    if (!t.kids[v] || t.size[v] < t.whole * 0.0004) return list.push(v);
    let [a, b] = t.kids[v]; if (t.size[a] < t.size[b]) [a, b] = [b, a];
    if (t.seam[v] > CUT) { gone += t.size[b]; walk(a); } else { walk(a); walk(b); }
  };
  for (let v = leaf; v !== top; v = t.up[v]) {
    const [a, b] = t.kids[t.up[v]], s = a === v ? b : a;
    if (t.seam[t.up[v]] > CUT && t.size[s] < t.size[v]) gone += t.size[s]; else walk(s);
  }
  let kept = joined(t, list, leaf); if (kept.reduce((n, v) => n + t.size[v], 0) < t.size[top] * 0.5) { kept = [top]; gone = 0; list.length = 1; } // that would leave a scrap, so keep it all
  kept.whole = !gone && kept.length === list.length; return kept;
}
/** The pieces in a list that can be reached from one of them without leaving the list. */
function joined(t, list, leaf) {
  const { w, h, lab, from, to } = t, base = Math.min(...list.map((v) => from[v])), which = new Int32Array(Math.max(...list.map((v) => to[v])) - base).fill(-1), next = list.map(() => new Map());
  list.forEach((v, i) => which.fill(i, from[v] - base, to[v] - base));
  const at = (i) => { const l = lab[i] - base; return l >= 0 && l < which.length ? which[l] : -1; };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const i = y * w + x, a = at(i); if (a < 0) continue; for (const j of [i + 1, i + w]) { const b = at(j); if (b >= 0 && b !== a) { next[a].set(b, (next[a].get(b) || 0) + 1); next[b].set(a, (next[b].get(a) || 0) + 1); } } }
  const got = new Set([Math.max(0, list.indexOf(leaf))]); for (const i of got) for (const [j, k] of next[i]) if (k > 3) got.add(j);
  return [...got].map((i) => list[i]);
}
/** Steps between a part and a much larger one: neighbouring pieces are added one by one, weakest line first, so "Bigger" never leaps. */
function between(t, v, big) {
  const { w, h, lab, g, from, to, size, kids, bg } = t, most = Math.max(size[v] * 0.45, t.whole * 0.004), list = [v], todo = [big];
  while (todo.length) {
    const u = todo.pop(); if (u === v) continue;
    const holds = from[u] <= from[v] && to[u] >= to[v];
    if (kids[u] && (holds || size[u] > most)) todo.push(...kids[u]); else if (!t.subject || bg[u] / size[u] < 0.5) list.push(u);
  }
  const base = from[big], which = new Int32Array(to[big] - base).fill(-1), links = list.map(() => new Map()), rim = new Float64Array(list.length);
  list.forEach((u, i) => which.fill(i, from[u] - base, to[u] - base));
  const at = (i) => { const l = lab[i] - base; return l >= 0 && l < which.length ? which[l] : -1; };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const i = y * w + x, a = at(i);
    for (const j of [i + 1, i + w]) {
      const b = at(j); if (a === b) continue; if (a >= 0) rim[a]++; if (b >= 0) rim[b]++; if (a < 0 || b < 0) continue;
      const s = Math.max(g[i], g[j]); for (const [p, q] of [[a, b], [b, a]]) { const e = links[p].get(q); if (e) { e.s += s; e.n++; } else links[p].set(q, { s, n: 1 }); }
    }
  }
  const inside = new Set([0]), edge = new Map([...links[0]].map(([k, e]) => [k, { ...e }])), out = [];
  let now = size[v], next = now * 1.5;
  while (edge.size) {
    let best = -1, low = Infinity;
    for (const [k, e] of edge) { const c = (e.s / e.n) * Math.pow(Math.max(0.02, e.n / rim[k]), -0.6); if (c < low) { low = c; best = k; } }
    edge.delete(best); inside.add(best); now += size[list[best]];
    if (now * 1.25 > size[big]) break;
    for (const [k, e] of links[best]) if (!inside.has(k)) { const f = edge.get(k); if (f) { f.s += e.s; f.n += e.n; } else edge.set(k, { ...e }); }
    if (now >= next) { out.push([...inside].map((k) => list[k])); next = now * 1.5; }
  }
  return out;
}
const onModel = (t, v) => !!t.subject && t.bg[v] / t.size[v] < 0.5;
/** Closes slits and specks the size of a pixel or two, and cuts out real holes and the black gaps along the rim. */
function tidy(t, m) {
  const { w, h, l } = t, n = m.length, a = blur(Float32Array.from(m, (v) => (v ? 1 : 0)), w, h, Math.max(1, Math.max(w, h) / 600));
  let size = 0; for (let i = 0; i < n; i++) { m[i] = a[i] > 0.5 && !t.holes[i] && (!t.subject || t.subject[i] || m[i]) ? 255 : 0; if (m[i]) size++; }
  const tone = []; for (let i = 0, k = 0, step = 1 + (size >> 12); i < n; i++) if (m[i] && !(k++ % step)) tone.push(l[i]);
  const dark = tone.sort((p, q) => p - q)[tone.length >> 1] - 1.3, q = [], near = [1, -1, w, -w], cut = new Uint8Array(n);
  for (let i = w; i < n - w; i++) if (m[i] && l[i] < dark && t.g[i] > LINE && near.some((d) => !m[i + d])) { cut[i] = 1; q.push(i); }
  for (const i of q) for (const d of near) { const j = i + d; if (j >= 0 && j < n && m[j] && !cut[j] && l[j] < dark && t.g[j] > LINE) { cut[j] = 1; q.push(j); } }
  if (q.length < size * 0.35) for (const i of q) m[i] = 0;
}
/** The pixels of one part, or of several, as a mask of 0 and 255. */
export function maskOf(t, v, out = new Uint8Array(t.w * t.h)) {
  if (v.size) { const on = new Uint8Array(t.leaf.length); for (const u of v) on.fill(1, t.from[u], t.to[u]); for (let i = 0; i < out.length; i++) if (on[t.lab[i]] && (!t.subject || t.subject[i])) out[i] = 255; tidy(t, out); return out; }
  if (Array.isArray(v)) { v.forEach((u) => maskOf(t, u, out)); if (v.whole !== undefined) tidy(t, out); return out; }
  // A part of the model never spills onto the backdrop, however its pieces were cut.
  const a = t.from[v], b = t.to[v], keep = onModel(t, v) ? t.subject : null;
  for (let i = 0; i < out.length; i++) { const l = t.lab[i]; if (l >= a && l < b && (!keep || keep[i])) out[i] = 255; }
  return out;
}
