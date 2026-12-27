import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const root = new URL("..", import.meta.url), read = (p) => readFileSync(new URL(p, root), "utf8");
const TYPES = ["base", "layer", "standard", "wash", "contrast", "dry", "metallic", "ink", "air", "technical", "primer", "spray"];
const files = readdirSync(new URL("catalog/", root)).filter((f) => f.endsWith(".json"));

test("every paint has what the app needs, with unique ids", () => {
  const ids = new Set();
  assert.equal(files.length, 7);
  for (const f of files) for (const p of JSON.parse(read(`catalog/${f}`)).items) {
    assert.ok(p.id && p.n && p.r, JSON.stringify(p));
    assert.match(p.h, /^#[0-9A-F]{6}$/, p.id);
    assert.ok(TYPES.includes(p.t), `${p.id} ${p.t}`);
    assert.ok(!ids.has(p.id), `duplicate ${p.id}`); ids.add(p.id);
    if (p.i) assert.ok(existsSync(new URL(`catalog/img/${p.id}.webp`, root)), `photo missing for ${p.id}`);
    if (p.u) assert.match(p.u, /^https:\/\//);
  }
});
test("the offline list names files that exist", () => {
  const sw = read("sw.js"), named = [...sw.matchAll(/"([\w./-]+\.(?:js|css|html|png|svg|woff2|webmanifest))"/g)].map((m) => m[1]);
  assert.ok(named.length > 10);
  for (const f of named) assert.ok(existsSync(new URL(f, root)), f);
  for (const f of readdirSync(new URL("js/", root))) assert.ok(named.includes(`js/${f}`), `sw.js is missing js/${f}`);
});
