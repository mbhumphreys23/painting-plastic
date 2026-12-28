// Finds the parts of a model in a photo. Creases and edges split it into small pieces, then pieces with the weakest line between
// them are joined, over and over, until one is left. The order they joined in is what makes "Bigger" and "Smaller" work.
import { blur, logLight } from "./shade.js";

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

/** The plain backdrop: whatever can be reached from the photo's border without crossing a line or changing tone much. Null if there isn't one. */
function backdrop(px, g, w, h) {
  const n = w * h, out = new Uint8Array(n), q = new Int32Array(n); let head = 0, tail = 0;
  const near = (i, j) => Math.abs(px[i * 4] - px[j * 4]) + Math.abs(px[i * 4 + 1] - px[j * 4 + 1]) + Math.abs(px[i * 4 + 2] - px[j * 4 + 2]);
  // Lines count as wider than they are here, so the flood can't squeeze through a faint gap in the model's outline.
  const calm = 0.09, wall = blur(Float32Array.from(g, (v) => (v < calm ? 0 : 1)), w, h, Math.max(w, h) / 450), add = (i) => { if (!out[i] && wall[i] < 0.02) { out[i] = 1; q[tail++] = i; } };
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
  // The flood stops a little short of the outline, so carry its color the last few pixels.
  const ref = new Int32Array(n); for (let k = 0; k < tail; k++) ref[q[k]] = q[k];
  let from = 0; for (let step = Math.round(Math.max(w, h) / 70); step > 0; step--) {
    const end = tail; for (; from < end; from++) { const i = q[from], x = i % w; for (const d of MOVES(w)) { const j = i + d; if (j < 0 || j >= n || (d === 1 && x === w - 1) || (d === -1 && !x) || out[j] || near(ref[i], j) > 34) continue; out[j] = 1; ref[j] = ref[i]; q[tail++] = j; } }
  }
  return out;
}

/** Splits the photo into a tree of parts. */
export function findParts(px, w, h) {
  const n = w * h, l = logLight(px), g = lines(l, w, h), back = backdrop(px, g, w, h);
  // Flood from the calmest spots outward. Where two floods meet is a line between pieces.
  const count = new Int32Array(1025), lev = new Uint16Array(n), order = new Int32Array(n), top = 1.1;
  for (let i = 0; i < n; i++) { lev[i] = Math.min(1023, Math.sqrt(g[i] / top) * 1023) | 0; count[lev[i] + 1]++; }
  for (let i = 0; i < 1024; i++) count[i + 1] += count[i];
  for (let i = 0; i < n; i++) order[count[lev[i]]++] = i;
  const lab = new Int32Array(n).fill(-1); let k = 0; const mv = MOVES(w);
  for (let o = 0; o < n; o++) {
    const i = order[o], x = i % w; let best = -1, bl = 9999;
    for (const d of mv) { const j = i + d; if (j < 0 || j >= n || (d === 1 && x === w - 1) || (d === -1 && !x)) continue; if (lab[j] >= 0 && lev[j] < bl) { bl = lev[j]; best = lab[j]; } }
    lab[i] = best < 0 ? k++ : best;
  }
  // Neighbouring pieces, with how strong the line between them is.
  const size = new Float64Array(2 * k), rim = new Float64Array(2 * k), bg = new Float64Array(2 * k), links = Array.from({ length: k }, () => new Map());
  const touch = (a, b, v) => { for (const [p, q] of [[a, b], [b, a]]) { const e = links[p].get(q); if (e) { e.s += v; e.n++; } else links[p].set(q, { s: v, n: 1 }); } };
  for (let i = 0; i < n; i++) {
    const a = lab[i], x = i % w; size[a]++; if (back?.[i]) bg[a]++;
    if (x < w - 1 && lab[i + 1] !== a) touch(a, lab[i + 1], Math.max(g[i], g[i + 1]));
    if (i + w < n && lab[i + w] !== a) touch(a, lab[i + w], Math.max(g[i], g[i + w]));
  }
  for (let a = 0; a < k; a++) for (const e of links[a].values()) rim[a] += e.n;
  const tiny = n * 0.00012, unit = n * 0.004, heap = [], alive = new Uint8Array(2 * k).fill(1, 0, k), kids = [], cost = new Float32Array(2 * k), up = new Int32Array(2 * k).fill(-1);
  const price = (a, b, e) => {
    const s = Math.min(size[a], size[b]), line = e.s / e.n;
    if (back && (bg[a] / size[a] > 0.5) !== (bg[b] / size[b] > 0.5)) return s < tiny ? 0.5 + line : 50 + line; // the model joins the backdrop last
    return s < tiny ? line * 0.001 * s / tiny : line * Math.pow(Math.min(4, s / unit), 0.3) * Math.pow(Math.max(0.02, Math.min(1, e.n / Math.min(rim[a], rim[b]))), -0.4); // pieces that barely touch, like a hand in front of a helmet, stay apart
  };
  const push = (v) => { let i = heap.length; heap.push(v); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= v[0]) break; heap[i] = heap[p]; i = p; } heap[i] = v; };
  const pop = () => { const r = heap[0], v = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= v[0]) break; heap[i] = heap[c]; i = c; } heap[i] = v; } return r; };
  for (let a = 0; a < k; a++) for (const [b, e] of links[a]) if (a < b) push([price(a, b, e), a, b]);
  let next = k, high = 0;
  while (heap.length) {
    const [c, a, b] = pop(); if (!alive[a] || !alive[b]) continue;
    const m = next++; high = Math.max(high, c); alive[a] = alive[b] = 0; alive[m] = 1; up[a] = up[b] = m; cost[m] = high; kids[m] = [a, b];
    size[m] = size[a] + size[b]; bg[m] = bg[a] + bg[b]; rim[m] = rim[a] + rim[b] - 2 * links[a].get(b).n;
    const A = links[a], B = links[b], [big, small] = A.size > B.size ? [A, B] : [B, A];
    big.delete(a); big.delete(b);
    for (const [o, e] of small) { if (o === a || o === b) continue; const f = big.get(o); if (f) { f.s += e.s; f.n += e.n; } else big.set(o, e); }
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
  return { w, h, lab, g, kids, leaf, up, size, bg, cost, from, to, subject, whole: subject ? subject.reduce((a, b) => a + b, 0) : n };
}

/** The small piece under a point, for filling by dragging: as far as it goes without crossing a clear line. */
export function pieceAt(t, x, y) {
  const most = t.w * t.h * 0.006; let v = t.leaf[t.lab[y * t.w + x]];
  while (t.up[v] >= 0 && t.size[t.up[v]] < most && (t.size[v] < most * 0.04 || t.cost[t.up[v]] < 0.11)) v = t.up[v];
  return v;
}
/** The part under a point, as sizes from small to large, and which one to start with. */
export function partAt(t, x, y) {
  const all = [], own = t.whole; let v = t.leaf[t.lab[y * t.w + x]], last = 0;
  const min = t.w * t.h * 0.00025, onBack = t.subject && !t.subject[y * t.w + x];
  for (; v >= 0; v = t.up[v]) {
    if (t.size[v] < min) continue;
    if (!onBack && t.subject && t.size[v] > own * 1.02) break;
    if (all.length && t.size[v] < last * 1.22) { all[all.length - 1].hold = t.up[v] >= 0 ? t.cost[t.up[v]] : 9; all[all.length - 1].v = v; continue; }
    all.push({ v, size: t.size[v], start: t.cost[v], hold: t.up[v] >= 0 ? t.cost[t.up[v]] : 9 }); last = t.size[v];
  }
  // Start with the part whose outline is strongest compared with the lines inside it.
  let at = 0, best = -1;
  all.forEach((p, i) => { const share = p.size / own; if (share > 0.14 && i) return; const s = (p.hold - p.start) * Math.min(1, share / 0.006) ** 0.5; if (s > best) { best = s; at = i; } });
  const start = all[at], levels = [];
  all.forEach((p, i) => { levels.push(p.v); const q = all[i + 1]; if (q && q.size > p.size * 2.4) levels.push(...between(t, p.v, q.v)); });
  return { levels, at: start ? levels.indexOf(start.v) : 0 };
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
/** The pixels of one part, or of several, as a mask of 0 and 255. */
export function maskOf(t, v, out = new Uint8Array(t.w * t.h)) {
  if (Array.isArray(v)) { v.forEach((u) => maskOf(t, u, out)); return out; }
  // A part of the model never spills onto the backdrop, however its pieces were cut.
  const a = t.from[v], b = t.to[v], keep = onModel(t, v) ? t.subject : null;
  for (let i = 0; i < out.length; i++) { const l = t.lab[i]; if (l >= a && l < b && (!keep || keep[i])) out[i] = 255; }
  return out;
}
