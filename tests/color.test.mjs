import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { contrast, deltaE, family, hsl, mainColors, mixPaint, onPaint, rgb } from "../js/color.js";

test("deltaE is zero for the same color, symmetric, and ranks closeness", () => {
  assert.equal(deltaE("#8F1D1F", "#8F1D1F"), 0);
  assert.ok(Math.abs(deltaE("#8F1D1F", "#2B4C8C") - deltaE("#2B4C8C", "#8F1D1F")) < 1e-9);
  assert.ok(deltaE("#8F1D1F", "#951F20") < 3);
  assert.ok(deltaE("#8F1D1F", "#2B4C8C") > 30);
  assert.ok(Math.abs(deltaE("#000000", "#FFFFFF") - 100) < 0.1);
});
test("families match what a painter would call them", () => {
  for (const [h, f] of [["#960C09", "red"], ["#141414", "black"], ["#F4F4F0", "white"], ["#0D407F", "blue"], ["#FDB825", "yellow"], ["#1E7331", "green"], ["#640909", "red"], ["#5B3A26", "brown"], ["#E2D3AE", "bone"], ["#84898C", "grey"], ["#F4874E", "orange"]]) assert.equal(family(h), f, h);
});
test("blue and yellow paint mix to green, and a paint mixed with itself is unchanged", () => {
  const [hue] = hsl(mixPaint([{ h: "#0855A3", parts: 1 }, { h: "#E9D035", parts: 2 }]));
  assert.ok(hue > 80 && hue < 170, `hue ${hue}`);
  const same = rgb(mixPaint([{ h: "#8F5D3F", parts: 1 }, { h: "#8F5D3F", parts: 3 }]));
  rgb("#8F5D3F").forEach((v, i) => assert.ok(Math.abs(v - same[i]) <= 2));
});
test("main colors of a photo ignore a plain backdrop", () => {
  const w = 60, h = 60, data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = x > 15 && x < 45 && y > 15 && y < 45 ? (y < 30 ? [190, 30, 30] : [40, 70, 160]) : [240, 240, 240];
    data.set([...c, 255], (y * w + x) * 4);
  }
  const m = mainColors({ data, width: w, height: h });
  assert.ok(m.some((c) => deltaE(c, "#BE1E1E") < 2) && m.some((c) => deltaE(c, "#2846A0") < 2));
  assert.ok(m.every((c) => deltaE(c, "#F0F0F0") > 20));
});

test("text is readable on every paint page the chart colors", () => {
  const charted = JSON.parse(readFileSync(new URL("../catalog/citadel.json", import.meta.url), "utf8")).items.filter((p) => p.g);
  assert.ok(charted.length >= 321, `${charted.length} paints have a chart color`);
  for (const p of charted) {
    assert.match(p.g, /^#[0-9A-F]{6}$/, p.id);
    if (p.gs) { assert.match(p.gs[0], /^(linear|radial)$/, p.id); for (const c of p.gs.slice(1)) assert.match(c, /^#[0-9A-F]{6}$/, p.id); }
    const v = onPaint(p.g), ok = (a, b) => assert.ok(contrast(v[a], v[b]) >= 4.4, `${p.id}: ${a} ${v[a]} on ${b} ${v[b]}`);
    ok("--ink", "--ground"); ok("--ink", "--raise"); ok("--dim", "--ground"); ok("--dim", "--raise"); ok("--good", "--raise"); ok("--warn", "--raise"); ok("--act-ink", "--act");
  }
});

test("text is readable on every Army Painter page", () => {
  for (const p of JSON.parse(readFileSync(new URL("../catalog/armypainter.json", import.meta.url), "utf8")).items) {
    const v = onPaint(p.h);
    for (const [a, b] of [["--ink", "--ground"], ["--ink", "--raise"], ["--dim", "--ground"], ["--dim", "--raise"], ["--good", "--raise"], ["--warn", "--raise"], ["--act-ink", "--act"]]) assert.ok(contrast(v[a], v[b]) >= 4.4, `${p.id}: ${a} ${v[a]} on ${b} ${v[b]}`);
  }
});
