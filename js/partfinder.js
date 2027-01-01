// Finds the parts of a model by eye: two small networks that run on the device. One traces where parts meet in a whole photo, the other
// says which part a tap means. They were trained on made-up models (see pipeline/partfinder) and never saw a real photo.
export const PANE = 128; // the tap network looks at a square of this many pixels
let ready = null;

/** Starts the networks from the bytes of partfinder.bin. */
export async function wake(bytes) {
  const buf = bytes instanceof ArrayBuffer ? bytes : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), hl = new Uint32Array(buf, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  let at = 4 + hl; const { instance } = await WebAssembly.instantiate(new Uint8Array(buf, at, head.wasm)), x = instance.exports; at += head.wasm;
  const nets = head.nets.map((net) => { // the weights are stored in one byte each, with a scale per row
    const parts = [];
    for (const [rows, cols, bias] of net.rows) {
      const s = new Float32Array(buf, at, rows); at += rows * 4; const b = bias ? new Float32Array(buf, at, rows) : null; if (bias) at += rows * 4;
      const q = new Int8Array(buf, at, rows * cols), k = new Float32Array(rows * cols); at += (rows * cols + 3) & ~3; for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) k[i] = q[i] * s[r]; parts.push(k); if (b) parts.push(b);
    }
    const w = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { w.set(p, i); i += p.length; } return { ...net, w };
  });
  return { x, nets };
}
/** The networks, fetched once. Null on a device that can't run them. */
export const finder = () => (ready ||= fetch(new URL("partfinder.bin", import.meta.url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(wake).catch(() => { ready = null; return null; }));

function run({ x, nets }, k, fill, w, h) {
  const net = nets[k]; x.reset(); const wp = x.room(net.w.length), cp = x.room(net.c.length), ip = x.room(net.in * w * h), op = x.room(net.out * w * h);
  new Float32Array(x.memory.buffer, wp, net.w.length).set(net.w); new Int32Array(x.memory.buffer, cp, net.c.length).set(net.c); fill(new Float32Array(x.memory.buffer, ip, net.in * w * h));
  const q = x.run(wp, ip, op, w, h, net.in, net.out, cp, k); return [new Float32Array(x.memory.buffer, op, net.out * w * h), q];
}
/** Plain brightness, and brightness evened out against what's around it, so a dark primer reads like a white one. */
function prep(g, w, h, out) {
  const n = w * h, r = 16, K = 2 * r + 1, m = new Float32Array(n), v = new Float32Array(n), a = new Float32Array(n), b = new Float32Array(n), back = (i, s) => (i < 0 ? -i : i >= s ? 2 * s - 2 - i : i);
  for (let y = 0; y < h; y++) { let s = 0, t = 0; const o = y * w; for (let i = -r; i <= r; i++) { const q = g[o + back(i, w)]; s += q; t += q * q; } for (let x = 0; x < w; x++) { a[o + x] = s; b[o + x] = t; const p = g[o + back(x + r + 1, w)], q = g[o + back(x - r, w)]; s += p - q; t += p * p - q * q; } }
  const s = new Float64Array(w), t = new Float64Array(w); for (let i = -r; i <= r; i++) { const o = back(i, h) * w; for (let x = 0; x < w; x++) { s[x] += a[o + x]; t[x] += b[o + x]; } }
  for (let y = 0; y < h; y++) { const p = back(y + r + 1, h) * w, q = back(y - r, h) * w, o = y * w; for (let x = 0; x < w; x++) { m[o + x] = s[x] / (K * K); v[o + x] = t[x] / (K * K); s[x] += a[p + x] - a[q + x]; t[x] += b[p + x] - b[q + x]; } }
  for (let i = 0; i < n; i++) { out[i] = g[i] * 2 - 1; out[n + i] = (g[i] - m[i]) / (Math.sqrt(Math.max(0, v[i] - m[i] * m[i])) + 0.03) * 0.7; }
}
/** A photo's brightness and, for each pixel, how sure the network is that two parts meet there (0 to 255). */
export function trace(e, px, w, h) {
  const n = w * h, tone = new Uint8Array(n), edge = new Uint8Array(n), W = (w + 15) & ~15, H = (h + 15) & ~15, g = new Float32Array(W * H);
  for (let i = 0; i < n; i++) tone[i] = Math.round(px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y * W + x] = tone[Math.min(h - 1, y) * w + Math.min(w - 1, x)] / 255;
  const [o] = run(e, 0, (f) => prep(g, W, H, f), W, H); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) edge[y * w + x] = Math.round(255 / (1 + Math.exp(-o[y * W + x])));
  return { w, h, tone, edge };
}
/** Looks at a square of `size` pixels around a tap. Returns how likely each spot in it belongs to the tapped part, and how good the network thinks its answer is. */
export function look(e, t, cx, cy, size) {
  const S = PANE, n = S * S, g = new Float32Array(n), d = new Float32Array(n), { w, h, tone, edge } = t, at = (c, i, most) => { const f = Math.min(most - 1, Math.max(0, c + ((i + 0.5) / (2 * S) - 0.5) * size)), a = Math.floor(f); return [a, Math.min(most - 1, a + 1), f - a]; };
  const xs = Array.from({ length: 2 * S }, (_, i) => at(cx, i, w));
  for (let j = 0; j < 2 * S; j++) { const [y0, y1, fy] = at(cy, j, h), a = y0 * w, b = y1 * w; for (let i = 0; i < 2 * S; i++) { const [x0, x1, fx] = xs[i], o = (j >> 1) * S + (i >> 1), k0 = (1 - fx) * (1 - fy), k1 = fx * (1 - fy), k2 = (1 - fx) * fy, k3 = fx * fy; g[o] += (tone[a + x0] * k0 + tone[a + x1] * k1 + tone[b + x0] * k2 + tone[b + x1] * k3) / 1020; d[o] += (edge[a + x0] * k0 + edge[a + x1] * k1 + edge[b + x0] * k2 + edge[b + x1] * k3) / 1020; } }
  const [o, q] = run(e, 1, (f) => { prep(g, S, S, f); for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) { const r = Math.hypot(x - S / 2 + 0.5, y - S / 2 + 0.5); f[2 * n + i] = d[i] * 2 - 1; f[3 * n + i] = Math.exp(-(r * r) / 16); f[4 * n + i] = r / 64 - 0.7; } }, S, S);
  return { x: cx, y: cy, size, p: Float32Array.from(o, (v) => 1 / (1 + Math.exp(-v))), sure: 1 / (1 + Math.exp(-q)) };
}
/** A few background workers that share the looks at a tap, so it's quick and the screen never freezes. Null where there are no workers. */
export function team(view) {
  const hands = []; let broken = false, fail = null; const gone = (e) => { broken = true; fail?.(e); }; // one may fail long before the first tap
  try {
    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    for (let i = 0; i < n; i++) { const k = new Worker(new URL("look-worker.js", import.meta.url), { type: "module" }); k.onerror = gone; k.postMessage({ view: { w: view.w, h: view.h, tone: view.tone, edge: view.edge } }); hands.push(k); }
  } catch { hands.forEach((k) => k.terminate()); return null; }
  return {
    /** Takes what `glances` in regions.js asks for. Rejects if a worker fails or takes far too long, so the caller can do the work itself. */
    look: (asks) => new Promise((ok, no) => {
      if (broken) return no(new Error("workers")); const out = []; let next = asks.length, left = next; const late = setTimeout(() => gone(new Error("too slow")), 12000); fail = (e) => { clearTimeout(late); no(e); };
      for (const k of hands) { const go = () => { if (!next) return; const i = --next; k.onmessage = ({ data }) => { if (data.error) return gone(new Error(data.error)); out[i] = data.r; if (!--left) { clearTimeout(late); ok(out); } else go(); }; k.postMessage(asks[i]); }; go(); }
    }),
    stop: () => hands.forEach((k) => k.terminate()),
  };
}
