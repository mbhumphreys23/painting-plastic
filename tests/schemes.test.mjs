import test from "node:test";
import assert from "node:assert/strict";
import { film, glaze, linearOf } from "../js/pigment.js";
import { findParts, maskOf, partAt } from "../js/regions.js";
import { trace, wake } from "../js/partfinder.js";
import * as Seg from "../js/segment.js";
import { readFileSync } from "node:fs";
import { blur, bounds, paintAll, readShape, setLight, soften } from "../js/shade.js";
import { BRUSHES, stroke } from "../js/brush.js";
import { photoRefs } from "../js/store.js";

const over = (paint, under, d) => { const A = Float32Array.from(linearOf(under)); glaze(A, 0, film(paint), d); return [...A]; };
const light = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

test("one coat of a see-through paint over white is the color on the bottle, and more is darker", () => {
  const one = over("#1F4FA8", "#EEEEEE", 1); linearOf("#1F4FA8").forEach((v, i) => assert.ok(Math.abs(v - one[i]) < 0.02));
  assert.ok(light(over("#1F4FA8", "#EEEEEE", 0.4)) > light(one)); assert.ok(light(over("#1F4FA8", "#EEEEEE", 2)) < light(one));
  over("#1F4FA8", "#C08040", 0).forEach((v, i) => assert.ok(Math.abs(v - linearOf("#C08040")[i]) < 1e-3), "no paint changes nothing");
});
test("blue contrast over yellow turns green, and barely shows over black", () => {
  const [r, g, b] = over("#1F4FA8", "#F5C400", 0.7); assert.ok(g > r && g > b);
  assert.ok(light(over("#1F4FA8", "#101010", 1)) < 0.02);
});
test("a blur keeps the overall level", () => { for (const r of [1, 4, 9]) blur(new Float32Array(900).fill(-1.05), 30, 30, r).forEach((v) => assert.ok(Math.abs(v + 1.05) < 1e-4)); });

// A made-up model: two lit domes with a dark crease between them, on a plain backdrop.
const W = 240, H = 160, px = new Uint8ClampedArray(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const cx = x < 120 ? 80 : 160, d = Math.hypot((x - cx) / 40, (y - 80) / 50), v = d < 1 ? 60 + 130 * Math.sqrt(1 - d * d) : 235, i = (y * W + x) * 4;
  px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255;
}
const parts = findParts(px, W, H), at = (x, y) => (y * W + x);
test("tapping a part picks it, not its neighbour or the backdrop", () => {
  const { levels, at: k } = partAt(parts, 80, 80), m = maskOf(parts, levels[k]);
  assert.ok(m[at(80, 80)] && m[at(65, 90)]); assert.ok(!m[at(160, 80)] && !m[at(10, 10)]);
  const sizes = levels.map((v) => maskOf(parts, v).filter(Boolean).length); assert.deepEqual(sizes, [...sizes].sort((a, b) => a - b), "Bigger always grows");
  assert.ok(maskOf(parts, [parts.leaf[parts.lab[at(80, 80)]], parts.leaf[parts.lab[at(160, 80)]]])[at(160, 80)], "a size can be several pieces");
});
// A made-up plate: a thin, faint line around it, gentle shading across it, six dark holes in it and more of the model outside.
test("a tap fills up to a faint dark line and leaves out holes", () => {
  const w = 400, h = 400, p = new Uint8ClampedArray(w * h * 4), hole = (x, y) => [150, 200, 250].some((a) => [165, 235].some((b) => Math.hypot(x - a, y - b) < 7));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const inside = x > 100 && x < 300 && y > 120 && y < 280, line = !inside && x > 97 && x < 303 && y > 117 && y < 283, model = x > 40 && x < 360 && y > 40 && y < 360, i = (y * w + x) * 4;
    p[i] = p[i + 1] = p[i + 2] = !model ? 12 : inside && hole(x, y) ? 35 : (line ? 95 : 130) + (x - 200) * 0.15; p[i + 3] = 255;
  }
  const t = findParts(p, w, h), g = (x, y) => y * w + x;
  for (const [x, y] of [[120, 140], [200, 200], [285, 260]]) {
    const { levels, at: k } = partAt(t, x, y), m = maskOf(t, levels[k]); let n = 0; for (const v of m) n += v > 0;
    assert.ok(n > 200 * 160 * 0.85 && n < 200 * 160 * 1.05, `fills the plate, got ${n}`); assert.ok(!m[g(70, 200)] && !m[g(200, 90)], "stops at the line"); assert.ok(!m[g(200, 165)] && !m[g(150, 235)], "leaves holes out");
  }
});
// A light bar in front of a darker one, with no dark line between them.
test("a sharp jump in tone is a border too, and a closed outline wins however small the part", () => {
  const w = 400, h = 400, p = new Uint8ClampedArray(w * h * 4), bar = (x, y) => x > 180 && x < 220 && y > 192 && y < 208;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; p[i] = p[i + 1] = p[i + 2] = bar(x, y) ? 190 : x > 60 && x < 340 && y > 60 && y < 340 ? 100 + (x - 200) * 0.1 : 12; p[i + 3] = 255; }
  const t = findParts(p, w, h);
  for (const zoom of [1, 3]) { // its outline is closed, so it is picked without zooming in too
    const { levels, at: k } = partAt(t, 200, 200, zoom), m = maskOf(t, levels[k]); let n = 0, off = 0; for (let i = 0; i < m.length; i++) if (m[i]) { n++; if (!bar(i % w, (i / w) | 0)) off++; }
    assert.ok(n > 39 * 15 * 0.6 && off < n * 0.25, `picks the bar alone at ${zoom}x, got ${n} with ${off} outside`);
  }
});
test("each coverage goes where it should and shading survives", () => {
  const sh = setLight(readShape(px, W, H, parts.subject)), { levels, at: k } = partAt(parts, 80, 80), mask = soften(maskOf(parts, levels[k]), W, H), box = bounds(mask, W, H);
  const go = (...cs) => paintAll(sh, cs.map((c) => ({ mask, box, amt: 0.5, ...c })), new Uint8ClampedArray(px.length)), lum = (o, x, y) => o[at(x, y) * 4] + o[at(x, y) * 4 + 1] + o[at(x, y) * 4 + 2];
  const count = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 12) n++; return n; };
  for (const h of ["#000000", "#8B1A1A", "#FFFFFF"]) { const o = go({ cov: "base", amt: 1, h }); assert.ok(lum(o, 80, 80) > lum(o, 50, 100) + 10, `${h} keeps its shading`); assert.deepEqual([...o.slice(0, 4)], [235, 235, 235, 255]); }
  const base = { cov: "base", amt: 1, h: "#1A2F6B" }, b = go(base), full = count(b, px), layer = count(go(base, { cov: "layer", h: "#E0E0A0" }), b), edge = count(go(base, { cov: "edge", h: "#E0E0A0" }), b);
  assert.ok(layer < full * 0.85 && layer > edge, `${full} ${layer} ${edge}`);
  const m = go({ cov: "base", amt: 1, h: "#8A8F94", metal: true }), flat = go({ cov: "base", amt: 1, h: "#8A8F94" });
  assert.ok(lum(m, 80, 70) - lum(m, 48, 100) > lum(flat, 80, 70) - lum(flat, 48, 100), "metal has more contrast than flat paint");
});
test("a scheme's photo and areas are never swept away", () => {
  const refs = photoRefs({ palettes: {}, guides: {}, models: {}, paints: {}, custom: {}, schemes: { s: { photo: "a", shot: "b", areas: [{ mask: "c" }, { mask: "" }] } } });
  assert.deepEqual([...refs], ["a", "b", "c"]);
});

test("every effect keeps the model's shading, stays in its area and comes out the same each time", () => {
  const sh = setLight(readShape(px, W, H, parts.subject)), { levels, at: k } = partAt(parts, 80, 80), mask = soften(maskOf(parts, levels[k]), W, H), box = bounds(mask, W, H); sh.unit = 0.6;
  const go = (...cs) => paintAll(sh, cs.map((c, i) => ({ id: i, mask: mask.slice(), box, amt: 0.6, ...c })), new Uint8ClampedArray(px.length)), base = { cov: "base", amt: 1, h: "#7A1F1C" }, b = go(base);
  for (const cov of ["glaze", "blend", "dry", "stipple", "chips", "streaks", "spatter"]) {
    const o = go(base, { cov, h: "#E8D8A0" }), lum = (x0, y0) => { let s = 0; for (let y = -4; y < 5; y++) for (let x = -4; x < 5; x++) s += o[at(x0 + x, y0 + y) * 4]; return s; };
    let n = 0; for (let i = 0; i < W * H; i++) { const d = Math.abs(o[i * 4 + 1] - b[i * 4 + 1]) > 4; if (d) n++; if (!mask[i]) assert.equal(o[i * 4], px[i * 4], `${cov} stays inside`); }
    assert.ok(n > 20, `${cov} shows, got ${n}`); assert.ok(lum(80, 80) > lum(50, 96), `${cov} keeps the shading`); assert.deepEqual(go(base, { cov, h: "#E8D8A0" }), o, `${cov} is steady`);
  }
  const top = go(base, { cov: "blend", h: "#E8D8A0", dir: "top" }), low = go(base, { cov: "blend", h: "#E8D8A0", dir: "bottom" }); assert.ok(top[at(80, 45) * 4 + 1] > low[at(80, 45) * 4 + 1] + 20, "a blend starts from the side you choose");
});
test("redrawing one box gives the same picture as redrawing it all", () => {
  const sh = setLight(readShape(px, W, H, parts.subject)), m = new Uint8Array(W * H).fill(200), cs = ["base", "layer", "dry", "wash"].map((cov, i) => ({ id: i, mask: m, box: { x0: 0, y0: 0, x1: W, y1: H }, hand: true, h: "#3355AA", cov, amt: 0.5 }));
  const all = paintAll(sh, cs, new Uint8ClampedArray(px.length)), part = all.slice(); for (let y = 40; y < 90; y++) part.fill(0, at(60, y) * 4, at(130, y) * 4);
  paintAll(sh, cs, part, { x0: 60, y0: 40, x1: 130, y1: 90 }); assert.deepEqual(part, all);
});
test("every brush leaves paint near its path, keeps to its limit, and can be erased", () => {
  let q = 5; const rand = () => ((q = (q * 16807) % 2147483647) / 2147483647), w = 160, h = 80, limit = new Uint8Array(w * h); for (let i = 0; i < limit.length; i++) limit[i] = i % w < 80 ? 255 : 0;
  for (const [brush] of BRUSHES) {
    const m = new Uint8Array(w * h), s = stroke({ m, w, h, limit, brush, r: 12, rand }); for (let x = 20; x <= 140; x += 4) s.to(x, 40);
    let n = 0; m.forEach((v, i) => { if (!v) return; n++; assert.ok(i % w < 80, `${brush} keeps to the limit`); assert.ok(Math.abs(((i / w) | 0) - 40) < 20, `${brush} stays near`); }); assert.ok(n > 60, `${brush} paints, got ${n}`);
    const e = stroke({ m, w, h, brush: "round", r: 40, erase: true }); e.to(0, 40); e.to(100, 40); assert.ok(m.reduce((a, v) => a + v, 0) < n * 4, `${brush} comes off`);
  }
});

// Three lit balls, two of them overlapping, with rows of holes drilled in the third.
test("the networks run, trace where parts meet, and a tap picks one ball to its edge", async () => {
  const find = await wake(readFileSync(new URL("../js/partfinder.bin", import.meta.url))), w = 420, h = 300, p = new Uint8ClampedArray(w * h * 4), balls = [[120, 100, 62], [205, 130, 58], [325, 190, 70]], who = new Int8Array(w * h).fill(-1), L = [-0.45, -0.6, 0.66];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 236, top = -1e9; const i = y * w + x;
    balls.forEach(([cx, cy, r], k) => { const a = (x - cx) / r, b = (y - cy) / r, d = a * a + b * b; if (d >= 1) return; const c = Math.sqrt(1 - d), z = c * r + (k === 1 ? 25 : 0); if (z < top) return; top = z; who[i] = k; v = 40 + 120 * Math.max(0, a * L[0] + b * L[1] + c * L[2]); });
    if (who[i] === 2 && Math.hypot((x - 325 + 210) % 24 - 12, (y - 190 + 240) % 24 - 12) < 4 && Math.hypot(x - 325, y - 190) < 45) v *= 0.35;
    p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = v; p[i * 4 + 3] = 255;
  }
  const view = trace(find, p, w, h), t = findParts(p, w, h, view); let on = 0, off = 0, m = 0, n = 0;
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x; if (who[i] !== who[i + 1]) { on += Math.max(view.edge[i], view.edge[i + 1]); m++; } else if (Math.hypot(x - 90, y - 90) < 20) { off += view.edge[i]; n++; } }
  assert.ok(on / m > 150 && off / n < 25, `borders ${on / m | 0}, open surface ${off / n | 0}`);
  for (const [x, y, k] of [[100, 90, 0], [215, 140, 1], [337, 202, 2]]) {
    const { levels, at: a } = partAt(t, x, y, 1, find), mask = maskOf(t, levels[a]); let both = 0, any = 0; for (let i = 0; i < mask.length; i++) { const r = who[i] === k; if (r && mask[i]) both++; if (r || mask[i]) any++; }
    assert.ok(both / any > (k === 2 ? 0.75 : 0.88), `ball ${k}: ${(both / any).toFixed(2)}`);
  }
  assert.ok(partAt(t, 100, 90).levels.length, "still works on a device that can't run them");
});

test("the selection network finds the thing under a tap or in a box, and two workers get the same answer as one", async () => {
  const file = readFileSync(new URL("../vendor/efficientsam/segment-1.bin", import.meta.url)), buf = file.buffer.slice(file.byteOffset, file.byteOffset + file.length), w = 480, h = 160, px = new Uint8ClampedArray(w * h * 4), truth = new Uint8Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const ball = Math.hypot(x - 110, y - 80) < 52, slab = x > 275 && x < 410 && y > 38 && y < 125, v = ball ? 200 - Math.hypot(x - 110, y - 80) * 1.6 : slab ? 120 + (y - 38) * 0.9 : 24; truth[i] = ball ? 1 : slab ? 2 : 0; px.set([v, v, v, 255], i * 4); }
  const net = await Seg.open(buf), list = Seg.views(px, w, h), whole = await Seg.read(net, list[0]); assert.ok(list.length > 1 && list[0].whole);
  const near = Seg.closest(list, [110, 80]); assert.ok(near > 0, "a closer view shows the ball"); const at = [Seg.hold(net, whole, list[0]), Seg.hold(net, await Seg.read(net, list[near]), list[near])];
  const over = (c, k) => { let a = 0, b = 0; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const on = x >= c.x0 && y >= c.y0 && x < c.x0 + c.w && y < c.y0 + c.h && c.m[(y - c.y0) * c.w + x - c.x0]; if (on && truth[i] === k) a++; if (on || truth[i] === k) b++; } return a / b; };
  const slab = [[340, 80]], ball = [[55, 24], [165, 136]], tap = Seg.ask(net, at[0], slab), box = Seg.ranked(at.flatMap((v) => Seg.ask(net, v, ball, true)), ball);
  assert.ok(Math.max(...tap.map((a) => over(Seg.cut(a), 2))) > 0.9, "a tap offers the slab"); assert.ok(over(Seg.cut(box[0]), 1) > 0.9, "a box picks the ball"); assert.ok(box.every((a, i) => !i || a.score <= box[i - 1].score));
  const [x, y] = [box.find((a) => a.whole), box.find((a) => !a.whole)]; assert.ok(Seg.alike(x, y) > 0.8, "both views agree on it");
  assert.ok([...tap, ...box].every((c) => !("mask" in c)), "the app keeps the cut-out mask of an answer under that name");
  const n = list[0].tw * list[0].th, half = n / 2, nets = [net, await Seg.open(buf)], wait = [], spans = [[0, half], [half, n]], swap = (me) => { let turn = 0; return async (rows) => { const r = turn++, desk = (wait[r] ||= {}); desk[me] = rows; while (!desk[1 - me]) await null; return [[spans[1 - me][0], desk[1 - me]]]; }; };
  const both = await Promise.all(nets.map((q, i) => Seg.read(q, list[0], ...spans[i], swap(i)))); for (const f of both) { let far = 0; for (let i = 0; i < f.length; i++) far = Math.max(far, Math.abs(f[i] - whole[i])); assert.ok(far < 1e-3, `off by ${far}`); }
});
