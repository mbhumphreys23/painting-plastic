// Finds the thing under a tap with EfficientSAM (Apache 2.0, see vendor/efficientsam), run here by a few hundred lines of our own instead of a large library.
// A photo is read once, which takes a second or more, and every tap, box or loop after that gets its answer in a moment.
const CRUMB = 0.1, SPECK = 0.03; // bits smaller than this share of an answer are tidied away
const SIDE = 768, CELL = 16, CLOSER = 0.6; // the longer side of what the network sees, the size of one spot, and how much of the photo a closer view shows

/** Starts the network from the bytes of vendor/efficientsam/segment-1.bin. */
export async function open(buf) {
  const hl = new Uint32Array(buf, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))); let p = 4 + hl, x = null;
  const parts = head.wasm.map((n) => { const b = new Uint8Array(buf, p, n); p += n; return b; }); p = (p + 15) & ~15;
  for (const b of parts.reverse()) { try { x = (await WebAssembly.instantiate(b)).instance.exports; break; } catch { /* an older browser: the plain version comes next */ } }
  if (!x) throw new Error("no wasm"); x.reset(0); const base = x.room(head.size); new Uint8Array(x.memory.buffer, base, head.size).set(new Uint8Array(buf, p, head.size));
  return { x, at: Object.fromEntries(Object.entries(head.at).map(([k, v]) => [k, base + v])), base: x.mark(), desk: 0, places: new Map(), views: [] };
}
const F = (net, p, n) => new Float32Array(net.x.memory.buffer, p, n);

/**
 * A photo made ready: shades of gray, evened out so that a dark primer reads like a light one, and cut into the views the network gets.
 * The first view is the whole photo. The others are up to four closer ones that overlap, for small parts. Each has its place in the photo and `k`, its pixels to one of the photo's.
 */
export function views(px, w, h) {
  const n = w * h, g = new Float32Array(n); for (let i = 0; i < n; i++) g[i] = (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 3;
  const fine = Math.round(SIDE / CLOSER), k = fine / Math.max(w, h), W = Math.round(w * k), H = Math.round(h * k), big = even(shrink(shrink(g, w, h, W), h, W, H), W, H); // turned over twice, so it's the right way up again
  const q = SIDE / Math.max(w, h), w0 = Math.round(w * q), h0 = Math.round(h * q), list = [{ ...cells(shrink(shrink(big, W, H, w0), H, w0, h0), w0, h0, 0, 0, w0, h0), k: q, x: 0, y: 0, whole: true }], spots = (s) => (s <= SIDE ? [0] : [0, s - SIDE]);
  for (const y of spots(H)) for (const x of spots(W)) { const a = Math.min(SIDE, W), b = Math.min(SIDE, H); list.push({ ...cells(big, W, H, x, y, a, b), k, x: x / k, y: y / k }); }
  return list.map((v) => ({ ...v, w, h }));
}
function cells(a, W, H, x0, y0, w, h) { // the piece at x0, y0, as rows of 16 x 16 pixels
  const tw = Math.ceil(w / CELL), th = Math.ceil(h / CELL), pic = new Float32Array(tw * th * CELL * CELL);
  for (let i = 0; i < th * CELL; i++) for (let j = 0; j < tw * CELL; j++) pic[((i >> 4) * tw + (j >> 4)) * 256 + (i & 15) * 16 + (j & 15)] = a[Math.min(H - 1, y0 + Math.min(h - 1, i)) * W + Math.min(W - 1, x0 + Math.min(w - 1, j))] / 255;
  return { pic, tw, th, vw: w, vh: h };
}
function shrink(a, w, h, to) { // across to `to` pixels, and turned over
  const out = new Float32Array(to * h), s = w / to, r = Math.max(1, s); for (let x = 0; x < to; x++) {
    const c = (x + 0.5) * s, lo = Math.max(0, Math.ceil(c - r - 0.5)), hi = Math.min(w - 1, Math.floor(c + r - 0.5)), f = []; let t = 0; for (let i = lo; i <= hi; i++) { const v = Math.max(0, 1 - Math.abs(i + 0.5 - c) / r); f.push(v); t += v; }
    for (let y = 0; y < h; y++) { let v = 0; for (let i = lo; i <= hi; i++) v += a[y * w + i] * f[i - lo]; out[x * h + y] = v / t; }
  } return out;
}
function soften(a, w, h, r) { // three box blurs in a row come close to a round one
  for (let pass = 0; pass < 6; pass++) { const b = new Float32Array(a.length), K = 2 * r + 1; for (let y = 0; y < h; y++) { const o = y * w, at = (i) => a[o + (i < 0 ? -i - 1 : i >= w ? 2 * w - 1 - i : i)]; let s = 0; for (let i = -r; i <= r; i++) s += at(i); for (let x = 0; x < w; x++) { b[x * h + y] = s / K; s += at(x + r + 1) - at(x - r); } } a = b; [w, h] = [h, w]; } return a;
}
function even(g, w, h) {
  const n = g.length, H = new Uint32Array(256); for (let i = 0; i < n; i++) H[Math.min(255, g[i] + 0.5 | 0)]++;
  const cut = (q, from = 0) => { let all = 0; for (let i = from; i < 256; i++) all += H[i]; let s = 0, i = from; for (; i < 255; i++) { s += H[i]; if (s >= q * all) break; } return i; };
  const from = cut(0.5) < 60 ? cut(0.02) + 7 : 0, a = cut(0.01, from), b = Math.max(a + 1, cut(0.99, from)), m = (cut(0.5, from) - a) / (b - a), gm = Math.min(1.6, Math.max(0.35, Math.log(0.45) / Math.log(Math.min(0.999, Math.max(1e-4, m))))); // the dark backdrop of a render doesn't count
  const r = Math.max(1, Math.round(Math.sqrt((Math.max(w, h) / 12) ** 2 * 4 + 1) / 2 - 0.5)), mean = soften(g, w, h, r), sq = soften(g.map((v) => v * v), w, h, r);
  return g.map((v, i) => { const s = Math.sqrt(Math.max(0, sq[i] - mean[i] * mean[i])) + 10, z = Math.min(255, Math.max(0, 128 + (v - mean[i]) / s * 55)), t = 255 * Math.min(1, Math.max(0, (v - a) / (b - a))) ** gm; return 0.6 * z + 0.4 * t; });
}
/** Where each spot lies in the photo, learned on a 14 x 14 grid and stretched to ours. */
function place(net, S, tw, th) {
  const A = -0.75, t = F(net, net.at.place, 14 * 14 * 192).slice(), cub = (d) => { d = Math.abs(d); return d <= 1 ? ((A + 2) * d - (A + 3)) * d * d + 1 : d < 2 ? (((d - 5) * d + 8) * d - 4) * A : 0; }, out = new Float32Array(tw * th * 192), mid = new Float32Array(tw * 14 * 192);
  const spots = (i) => { const f = (i + 0.5) * 14 / S - 0.5, b = Math.floor(f); return [-1, 0, 1, 2].map((o) => [Math.min(13, Math.max(0, b + o)), cub(f - b - o)]); };
  for (let x = 0; x < tw; x++) for (const [i, k] of spots(x)) for (let y = 0; y < 14; y++) for (let c = 0; c < 192; c++) mid[(y * tw + x) * 192 + c] += t[(y * 14 + i) * 192 + c] * k;
  for (let y = 0; y < th; y++) for (const [i, k] of spots(y)) for (let x = 0; x < tw * 192; x++) out[y * tw * 192 + x] += mid[i * tw * 192 + x] * k;
  return out;
}
const S = SIDE / CELL;
const breathe = () => new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); });
/** Keeps a piece of memory for good. Everything above `base` is scratch space. */
function keep(net, bytes) { net.x.reset(net.base); const p = net.x.room(bytes); net.base = net.x.mark(); return p; }
const MOST = S * S, SIT = 256; // the most spots a view can have, and how many go through the widest layer at once
/** Reads a view. Several workers can share the work: each takes the spots from `a` to `b`, and `swap` hands its rows to the others and brings theirs. Alone, it stops for breath between layers, so that taps are answered meanwhile. */
export async function read(net, { pic, tw, th }, a = 0, b = tw * th, swap = null) {
  const { x, at } = net, n = tw * th, m = b - a; net.desk ||= keep(net, MOST * 4 * (256 + 192 + 256 + 192 * 4) + SIT * 768 * 4); let p = net.desk; const take = (rows, c) => { const q = p; p += rows * c * 4; return q; };
  const big = take(SIT, 768), out = take(MOST, 256), t = take(MOST, 192), u = take(MOST, 256), q = take(MOST, 192), k = take(MOST, 192), v = take(MOST, 192), o = take(MOST, 192), lin = (w, from, to, rows, ci, co) => x.linear(w, from, to, rows, ci, co, ci, co); x.reset(net.base);
  const share = async (to, c) => { if (!swap) return; for (const [from, rows] of await swap(F(net, to + a * c * 4, m * c).slice())) F(net, to + from * c * 4, rows.length).set(rows); };
  F(net, u, m * 256).set(pic.subarray(a * 256, b * 256)); lin(at.patch, u, t, m, 256, 192); F(net, u, m * 192).set(place(net, S, tw, th).subarray(a * 192, b * 192)); x.add(t, u, m * 192);
  for (let i = 0; i < 12; i++) {
    const w = (s) => at[`e${i}${s}`]; x.norm(w("n1"), t, u, m, 192, 1e-6); lin(w("q"), u, q, m, 192, 192); lin(w("k"), u, k + a * 768, m, 192, 192); lin(w("v"), u, v + a * 768, m, 192, 192);
    if (swap) { const both = new Float32Array(m * 384); both.set(F(net, k + a * 768, m * 192)); both.set(F(net, v + a * 768, m * 192), m * 192); for (const [from, rows] of await swap(both)) { const l = rows.length / 2; F(net, k + from * 768, l).set(rows.subarray(0, l)); F(net, v + from * 768, l).set(rows.subarray(l)); } } else await breathe();
    x.attend(q, k, v, u, m, n, 3, 64); lin(w("o"), u, o, m, 192, 192); x.add(t, o, m * 192); x.norm(w("n2"), t, o, m, 192, 1e-6);
    for (let r = 0; r < m; r += SIT) { const l = Math.min(SIT, m - r), here = o + r * 768; lin(w("a"), here, big, l, 192, 768); x.gelu(big, l * 768); lin(w("b"), big, here, l, 768, 192); } x.add(t, o, m * 192);
  }
  lin(at.neck0, t, u + a * 1024, m, 192, 256); x.norm(at.neck1, u + a * 1024, u + a * 1024, m, 256, 1e-6); await share(u, 256);
  for (let i = a; i < b; i += 64) { const l = Math.min(64, b - i); x.around(u, q, tw, th, 256, i, l); lin(at.neck2, q, out + i * 1024, l, 2304, 256); } x.norm(at.neck3, out + a * 1024, out + a * 1024, m, 256, 1e-6); await share(out, 256);
  return F(net, out, n * 256).slice();
}
const wave = (net, u, v) => { const g = F(net, net.at.waves, 256), o = new Float32Array(256); for (let i = 0; i < 128; i++) { const a = 2 * Math.PI * ((2 * u - 1) * g[i] + (2 * v - 1) * g[128 + i]); o[i] = Math.sin(a); o[128 + i] = Math.cos(a); } return o; };
/** Takes what `read` made of a view, so that taps can be answered from it. `edge` is how sure the app's other network is that two parts meet at each pixel of the photo. Returns the view's number here. */
export function hold(net, f, { tw, th, vw, vh, k, x: left, y: up, w, h, whole }, edge = null) {
  const { x, at } = net, n = tw * th, shape = `${tw} ${th}`; let pe = net.places.get(shape);
  if (!pe) { pe = keep(net, n * 1024); const P = F(net, pe, n * 256); for (let y = 0, i = 0; y < th; y++) for (let c = 0; c < tw; c++, i++) P.set(wave(net, (c + 0.5) / S, (y + 0.5) / S), i * 256); net.places.set(shape, pe); }
  const keys = keep(net, n * 1024), first = keep(net, n * 1536), kp = x.room(n * 1024); F(net, keys, n * 256).set(f); x.sum2(kp, keys, pe, n * 256); const l = (s, from, i) => x.linear(at[s], from, first + i * n * 512, n, 256, 128, 256, 128); l("d0tk", kp, 0); l("d0tv", keys, 1); l("d0iq", kp, 2);
  // the borders, as fine as the answers will be: the strongest in each little square, and how much there is on the whole
  const W = tw * 4, H = th * 4, s = 4 / k, line = new Uint8Array(W * H), busy = new Uint8Array(W * H); if (edge) for (let y = 0, i = 0; y < H; y++) for (let c = 0; c < W; c++, i++) { const x0 = Math.min(w - 1, left + c * s | 0), x1 = Math.min(w, Math.max(x0 + 1, left + (c + 1) * s | 0)), y0 = Math.min(h - 1, up + y * s | 0), y1 = Math.min(h, Math.max(y0 + 1, up + (y + 1) * s | 0)); let top = 0, all = 0; for (let b = y0; b < y1; b++) for (let a = x0; a < x1; a++) { const e = edge[b * w + a]; if (e > top) top = e; all += e; } line[i] = top; busy[i] = all / ((y1 - y0) * (x1 - x0)); }
  return net.views.push({ n, tw, th, k, left, up, w, h, whole, keys, pe, first, line, busy, open: [left > 0, left + vw / k < w - 1, up > 0, up + vh / k < h - 1], uw: Math.ceil(vw / 4), uh: Math.ceil(vh / 4) }) - 1;
}
/** What a tap ([[x, y]]), several taps on one thing, or a box ([[x0, y0], [x1, y1]], box = true) means: three answers from small to large, each with how sure the network is. Each is a picture four times as fine as the spots, above 0 inside. */
export function ask(net, view, pts, box = false) {
  const { x, at } = net, V = net.views[view], { n, tw, th, k, keys, pe, first } = V, k0 = first, v0 = first + n * 512, q0 = first + n * 1024, N = 11, room = (rows, c) => x.room(rows * c * 4); x.reset(net.base);
  const T = new Float32Array(N * 256), lab = F(net, at.labels, 1024), heads = F(net, at.heads, 1280); T.set(heads);
  for (let i = 0; i < 6; i++) { const p = pts[i], e = p ? wave(net, ((p[0] - V.left + 0.5) * k + 0.5 * SIDE / 1024) / SIDE, ((p[1] - V.up + 0.5) * k + 0.5 * SIDE / 1024) / SIDE) : wave(net, -0.5 / 1024, -0.5 / 1024), l = p ? (box ? 2 + i : 1) : 0; for (let c = 0; c < 256; c++) T[(5 + i) * 256 + c] = e[c] + lab[l * 256 + c]; }
  const t = room(N, 256), q = room(N, 256), a = room(N, 256), b = room(N, 256), c = room(N, 256), o = room(N, 256), big = room(N, 2048), ks = room(n, 256), ka = room(n, 128), kb = room(n, 128), kc = room(n, 128), kd = room(n, 256), kp = room(n, 256); x.sum2(kp, keys, pe, n * 256); F(net, t, N * 256).set(T); F(net, q, N * 256).set(T);
  const lin = (s, from, to, rows, ci, co) => x.linear(at[s], from, to, rows, ci, co, ci, co); let K = keys, KP = kp;
  for (let i = 0; i < 2; i++) {
    const d = (s) => `d${i}${s}`; if (i) x.add(q, t, N * 256);
    lin(d("sq"), q, a, N, 256, 256); lin(d("sk"), q, b, N, 256, 256); lin(d("sv"), q, c, N, 256, 256); x.attend(a, b, c, o, N, N, 8, 32); lin(d("so"), o, a, N, 256, 256); x.add(q, a, N * 256); x.norm(at[d("n1")], q, q, N, 256, 1e-5);
    x.sum2(a, q, t, N * 256); lin(d("tq"), a, b, N, 256, 128); let kk = k0, vv = v0; if (i) { lin(d("tk"), KP, ka, n, 256, 128); lin(d("tv"), K, kb, n, 256, 128); kk = ka; vv = kb; } x.attend(b, kk, vv, o, N, n, 8, 16); lin(d("to"), o, a, N, 128, 256); x.add(q, a, N * 256); x.norm(at[d("n2")], q, q, N, 256, 1e-5);
    lin(d("a"), q, big, N, 256, 2048); x.gelu(big, N * 2048); lin(d("b"), big, a, N, 2048, 256); x.add(q, a, N * 256); x.norm(at[d("n3")], q, q, N, 256, 1e-5);
    x.sum2(a, q, t, N * 256); lin(d("ik"), a, b, N, 256, 128); lin(d("iv"), q, c, N, 256, 128); let qq = q0; if (i) { lin(d("iq"), KP, ka, n, 256, 128); qq = ka; } x.attend(qq, b, c, kc, n, N, 8, 16); lin(d("io"), kc, kd, n, 128, 256); x.sum2(ks, K, kd, n * 256); x.norm(at[d("n4")], ks, ks, n, 256, 1e-5); K = ks; KP = kd; x.sum2(kd, ks, pe, n * 256);
  }
  x.sum2(a, q, t, N * 256); lin("ftq", a, b, N, 256, 128); lin("ftk", KP, ka, n, 256, 128); lin("ftv", K, kb, n, 256, 128); x.attend(b, ka, kb, o, N, n, 8, 16); lin("fto", o, a, N, 128, 256); x.add(q, a, N * 256); x.norm(at.fn, q, q, N, 256, 1e-5);
  const u = room(n, 256), v = room(n, 256); lin("u0", K, u, n, 256, 256); x.spread(u, v, tw, th, 64); x.even(at.un, v, n * 4, 64, 1e-5); x.gelu(v, n * 256); const y = room(n * 4, 128), z = room(n * 4, 128); lin("u1", v, y, n * 4, 64, 128); x.spread(y, z, tw * 2, th * 2, 32); x.gelu(z, n * 512);
  const hy = room(4, 32); for (let i = 1; i < 4; i++) { lin(`h${i}0`, q + (1 + i) * 1024, a, 1, 256, 256); x.gelu(a, 256); lin(`h${i}1`, a, b, 1, 256, 256); x.gelu(b, 256); lin(`h${i}2`, b, hy + (i - 1) * 128, 1, 256, 32); }
  const out = room(n * 16, 3); x.draw(z, hy, out, n * 16, 32, 3); lin("q0", q, a, 1, 256, 256); x.gelu(a, 256); lin("q1", a, b, 1, 256, 256); x.gelu(b, 256); x.linear(at.q2, b, a, 1, 256, 4, 256, 4);
  const sure = [...F(net, a, 4)].slice(1); return [0, 1, 2].map((i) => facts(V, F(net, out + i * n * 64, n * 16).slice(), sure[i], i));
}
/** Fills specks inside an answer and drops crumbs beside it. */
function tidy(p, w, h) {
  const n = w * h, seen = new Uint8Array(n), line = new Int32Array(n); let all = 0; const bits = []; for (let i = 0; i < n; i++) if (p[i] > 0) all++;
  for (let s = 0; s < n; s++) { if (seen[s]) continue; const on = p[s] > 0; let a = 0, b = 1, out = false; line[0] = s; seen[s] = 1;
    while (a < b) { const i = line[a++], x = i % w; if (!x || x === w - 1 || i < w || i >= n - w) out = true; if (x && !seen[i - 1] && p[i - 1] > 0 === on) { seen[i - 1] = 1; line[b++] = i - 1; } if (x < w - 1 && !seen[i + 1] && p[i + 1] > 0 === on) { seen[i + 1] = 1; line[b++] = i + 1; } if (i >= w && !seen[i - w] && p[i - w] > 0 === on) { seen[i - w] = 1; line[b++] = i - w; } if (i < n - w && !seen[i + w] && p[i + w] > 0 === on) { seen[i + w] = 1; line[b++] = i + w; } }
    if (on ? b < all * CRUMB : !out && b < all * SPECK) bits.push(line.slice(0, b)); }
  for (const l of bits) for (const i of l) p[i] = p[i] > 0 ? -0.5 : 0.5;
}
/** An answer, with what helps to judge it: how crisp it is, how much of its outline lies on borders in the photo, how many run through it, and whether the view cuts it off. */
function facts({ tw, th, k, left, up, w, h, whole, line, busy, open, uw, uh }, p, sure, rank) {
  const W = tw * 4, H = th * 4; for (let y = 0; y < H; y++) for (let x = y < uh ? uw : 0; x < W; x++) p[y * W + x] = -9; // past the photo's edge
  tidy(p, W, H);
  let n = 0, hi = 0, lo = 0, rim = 0, on = 0, deep = 0, in_ = 0; const ends = [0, 0, 0, 0], box = [W, H, -1, -1];
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const v = p[i]; if (v > -1) lo++; if (v > 1) hi++; if (!(v > 0)) continue; n++; if (x < box[0]) box[0] = x; if (x > box[2]) box[2] = x; if (y < box[1]) box[1] = y; if (y > box[3]) box[3] = y; if (!x) ends[0]++; if (x === uw - 1) ends[1]++; if (!y) ends[2]++; if (y === uh - 1) ends[3]++;
    let edge = false, e = line[i]; if (x && !(p[i - 1] > 0)) { edge = true; e = Math.max(e, line[i - 1]); } if (x < W - 1 && !(p[i + 1] > 0)) { edge = true; e = Math.max(e, line[i + 1]); } if (y && !(p[i - W] > 0)) { edge = true; e = Math.max(e, line[i - W]); } if (y < H - 1 && !(p[i + W] > 0)) { edge = true; e = Math.max(e, line[i + W]); }
    if (edge) { rim++; on += e; } else { deep++; in_ += busy[i]; }
  }
  return { p, box, w: W, h: H, k, left, up, pw: w, ph: h, whole: !!whole, rank, sure, n: n * (4 / k) ** 2, crisp: hi / Math.max(1, lo), line: rim ? on / rim / 255 : 0, calm: deep ? in_ / deep / 255 : 0, lost: Math.max(...open.map((o, i) => (o ? ends[i] / (i < 2 ? uh : uw) : 0))) };
}
/** How much two answers from different views have in common, from 0 to 1, measured on the finer one's squares. Large ones are sampled. */
export function alike(a, b) {
  if (!a.n || !b.n) return 0; const [f, c] = a.k > b.k ? [a, b] : [b, a], r = f.k / c.k, tx = (u) => ((u + 0.5) * 4 / c.k + c.left - f.left) * f.k / 4, ty = (v) => ((v + 0.5) * 4 / c.k + c.up - f.up) * f.k / 4; // where the coarser one's squares lie on the finer one
  const W = Math.min(f.w, Math.ceil((f.pw - f.left) * f.k / 4)), H = Math.min(f.h, Math.ceil((f.ph - f.up) * f.k / 4)), x0 = Math.max(0, Math.floor(Math.min(f.box[0], tx(c.box[0]) - r))), x1 = Math.min(W, Math.ceil(Math.max(f.box[2] + 1, tx(c.box[2]) + r))), y0 = Math.max(0, Math.floor(Math.min(f.box[1], ty(c.box[1]) - r))), y1 = Math.min(H, Math.ceil(Math.max(f.box[3] + 1, ty(c.box[3]) + r))), d = Math.max(1, Math.round(Math.sqrt(Math.max(0, x1 - x0) * Math.max(0, y1 - y0) / 5000)));
  let both = 0, any = 0, here = 0; for (let y = y0 + (d >> 1); y < y1; y += d) { const v = ((y + 0.5) * 4 / f.k + f.up - c.up) * c.k / 4 - 0.5, v0 = Math.min(c.h - 2, Math.max(0, Math.floor(v))), g = Math.min(1, Math.max(0, v - v0)); for (let x = x0 + (d >> 1); x < x1; x += d) { const u = ((x + 0.5) * 4 / f.k + f.left - c.left) * c.k / 4 - 0.5, u0 = Math.min(c.w - 2, Math.max(0, Math.floor(u))), e = Math.min(1, Math.max(0, u - u0)), i = v0 * c.w + u0, q = (c.p[i] * (1 - e) + c.p[i + 1] * e) * (1 - g) + (c.p[i + c.w] * (1 - e) + c.p[i + c.w + 1] * e) * g > 0, o = f.p[y * f.w + x] > 0; if (q) here++; if (q && o) both++; if (q || o) any++; } }
  return both / Math.max(1, any + Math.max(0, c.n * (f.k / 4) ** 2 / (d * d) - here)); // what lies outside the finer view counts too
}
/** An answer as a mask at the photo's own size. Only the piece of the photo it covers is worked out. */
export function cut({ p, w: W, h: H, k, left, up, pw, ph, box: [u0, v0, u1, v1] }) {
  const s = k / 4, x0 = Math.max(0, Math.floor((u0 - 1) / s + left)), x1 = Math.min(pw, Math.ceil((u1 + 2) / s + left)), y0 = Math.max(0, Math.floor((v0 - 1) / s + up)), y1 = Math.min(ph, Math.ceil((v1 + 2) / s + up)), w = Math.max(0, x1 - x0), h = Math.max(0, y1 - y0), m = new Uint8Array(w * h), X = new Int32Array(w), G = new Float32Array(w); let n = 0;
  for (let x = 0; x < w; x++) { const f = Math.min(W - 1, Math.max(0, (x + x0 - left + 0.5) * s - 0.5)); X[x] = Math.min(W - 2, f | 0); G[x] = f - X[x]; }
  for (let y = 0; y < h; y++) { const f = Math.min(H - 1, Math.max(0, (y + y0 - up + 0.5) * s - 0.5)), b = Math.min(H - 2, f | 0), g = f - b, a = b * W, c = a + W; for (let x = 0; x < w; x++) { const q = X[x], e = G[x]; if ((p[a + q] * (1 - e) + p[a + q + 1] * e) * (1 - g) + (p[c + q] * (1 - e) + p[c + q + 1] * e) * g > 0) { m[y * w + x] = 1; n++; } } }
  return { x0, y0, w, h, n, m };
}
/** Which closer view sees most of what's around a spot, or around a box given by two corners. 0 if none does. */
export function closest(list, [x, y], [x1, y1] = [x, y]) {
  let best = 0, most = 0; list.forEach((v, i) => { if (v.whole) return; const a = v.x + v.vw / v.k, b = v.y + v.vh / v.k, r = Math.min(v.x > 0 ? x - v.x : 1e9, v.y > 0 ? y - v.y : 1e9, a < v.w - 1 ? a - x1 : 1e9, b < v.h - 1 ? b - y1 : 1e9); if (r > most) { most = r; best = i; } }); return best;
}
/** Answers from one or two views, best first. The numbers were fitted on photos traced by hand, and checked on other photos. With a box, what sticks out of it counts against an answer. */
export function ranked(all, box = null) {
  for (const a of all) {
    let same = 0; for (const b of all) if (b.whole !== a.whole) same = Math.max(same, alike(a, b));
    a.score = a.n ? 0.849 * Math.log(Math.max(0.02, a.sure)) + [-0.589, 2.357, 0][a.rank] + 1.911 * Math.log(0.1 + same) - 2.941 * a.lost + 0.563 * Math.log(Math.max(0.05, a.crisp)) + 3.511 * Math.log(0.05 + a.line) - 8.889 * a.calm : -1e9;
    if (a.n && box) { let on = 0, n = 0; const [[x0, y0], [x1, y1]] = box, s = 4 / a.k; for (let y = a.box[1]; y <= a.box[3]; y++) for (let x = a.box[0]; x <= a.box[2]; x++) if (a.p[y * a.w + x] > 0) { const u = (x + 0.5) * s + a.left, v = (y + 0.5) * s + a.up; n++; if (u >= x0 && u <= x1 && v >= y0 && v <= y1) on++; } a.score += 3 * Math.log(on / n + 0.01); }
  } return all.sort((a, b) => b.score - a.score);
}

let bytes = null;
/** The network's numbers, about 10 MB. They come down once and stay on the phone. */
const fetched = () => (bytes ||= fetch(new URL("../vendor/efficientsam/segment-1.bin", import.meta.url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch((e) => { bytes = null; throw e; }));
/** Opens a photo in a few background workers. `up` settles once the whole photo has been read: true if taps can be answered from here on. The closer views follow on their own, and taps get better as they come in. */
export function opened(px, w, h, edge) {
  const hands = [], line = []; let list = [], over = false, halt, late = 0, done; const sharp = new Promise((ok) => { done = ok; }); const halted = new Promise((_, no) => { halt = no; }); halted.catch(() => {});
  const wait = (ms) => { clearTimeout(late); late = ms && setTimeout(() => { console.warn("The selection network took too long"); stop(); }, ms); };
  const stop = () => { over = true; wait(0); halt(new Error("stopped")); done(); for (const k of hands) { k.w.terminate(); k.job?.no(new Error("stopped")); } for (const t of line) t.no(new Error("stopped")); line.length = 0; };
  const next = () => { // whoever holds the right view and has nothing to do takes the first job in line. One that is still reading comes last
    for (let i = 0; i < line.length; i++) { const t = line[i], k = hands.filter((q) => q.up && !q.job && (t.view ? q === list[t.view].by : true)).sort((a, b) => a.left - b.left)[0]; if (!k) continue; line.splice(i--, 1); k.job = t; k.w.postMessage({ view: t.view, pts: t.pts, box: t.box }); }
  };
  const look = (view, pts, box, soon) => new Promise((ok, no) => { if (over) return no(new Error("stopped")); const t = { view, pts, box, ok, no }; if (soon) line.unshift(t); else line.push(t); next(); });
  const up = (async () => {
    const buf = await fetched(), n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)); if (over) return false; wait(90000);
    const ports = Array.from({ length: n }, () => Array(n).fill(null)); for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const c = new MessageChannel(); ports[i][j] = c.port1; ports[j][i] = c.port2; }
    await Promise.race([halted, Promise.all(ports.map((mine, i) => new Promise((ok, no) => {
      const k = { w: new Worker(new URL("segment-worker.js", import.meta.url), { type: "module" }), up: false, job: null, left: 0 }; hands.push(k); k.w.onerror = (e) => { no(new Error(e.message || "worker")); if (k.up) stop(); };
      k.w.onmessage = ({ data }) => {
        if (data.list) { list = data.list; return; }
        if (data.up) { k.up = true; k.left = list.filter((v, j) => j && (j - 1) % n === i).length; ok(); } else if (data.closer) { list[data.closer].by = k; k.left--; if (list.every((v, i) => !i || v.by)) done(); } else { const t = k.job; k.job = null; if (!t) return data.error && no(new Error(data.error)); if (data.error) t.no(new Error(data.error)); else t.ok(data.seen); } next();
      };
      k.w.postMessage({ start: { me: i, all: n, edge, bytes: buf, ports: mine, photo: i ? null : { px, w, h } } }, mine.filter(Boolean));
    })))]); wait(0); return !over;
  })().catch((e) => { if (!over) console.warn("The selection network can't run here:", e); stop(); return false; });
  return { up, stop, /** Settles once every closer view is in too. */ sharp,
    /** Answers for a tap ([[x, y]]) or a box (two corners), best first. Those asked with `soon` go ahead of the others. */
    ask: async (pts, { box = false, soon = true } = {}) => { const c = closest(list, ...pts), jobs = [look(0, pts, box, soon)]; if (c && list[c].by) jobs.push(look(c, pts, box, soon)); return ranked((await Promise.all(jobs)).flat(), box ? pts : null); } };
}
