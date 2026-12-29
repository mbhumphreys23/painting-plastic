import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const root = new URL("..", import.meta.url), read = (p) => readFileSync(new URL(p, root), "utf8");
const TYPES = ["base", "layer", "standard", "wash", "contrast", "dry", "metallic", "ink", "air", "technical", "primer", "spray"];
const LISTS = ["barcodes.json", "sets.json", "carts.json", "recipes.json", "community.json"], files = readdirSync(new URL("catalog/", root)).filter((f) => f.endsWith(".json") && !LISTS.includes(f));

test("every paint has what the app needs, with unique ids", () => {
  const ids = new Set();
  assert.equal(files.length, 17);
  for (const f of files) for (const p of JSON.parse(read(`catalog/${f}`)).items) {
    assert.ok(p.id && p.n && p.r, JSON.stringify(p));
    assert.match(p.h, /^#[0-9A-F]{6}$/, p.id);
    assert.ok(TYPES.includes(p.t), `${p.id} ${p.t}`);
    assert.ok(!ids.has(p.id), `duplicate ${p.id}`); ids.add(p.id);
    if (p.i) assert.ok(existsSync(new URL(`catalog/img/${p.id}.webp`, root)), `photo missing for ${p.id}`);
    if (p.s) assert.ok(existsSync(new URL(`catalog/swatch/${p.id}.webp`, root)), `sample missing for ${p.id}`);
    if (p.u) assert.match(p.u, /^https:\/\//);
  }
});
test("the offline list names files that exist", () => {
  const sw = read("sw.js"), named = [...sw.matchAll(/"([\w./-]+\.(?:js|css|html|png|svg|webp|woff2|webmanifest))"/g)].map((m) => m[1]);
  assert.ok(named.length > 10);
  for (const f of named) assert.ok(existsSync(new URL(f, root)), f);
  for (const f of readdirSync(new URL("js/", root))) assert.ok(named.includes(`js/${f}`), `sw.js is missing js/${f}`);
});

const all = new Map(files.flatMap((f) => { const b = JSON.parse(read(`catalog/${f}`)); return b.items.map((p) => [p.id, { ...p, b: b.brand }]); }));
test("the brands you can turn on are described as they are", async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.indexedDB ??= { open: () => ({}) };
  const { MORE, BRAND_KEYS } = await import("../js/catalog.js");
  assert.deepEqual([...BRAND_KEYS, ...MORE.map((m) => m[0])].sort(), files.map((f) => f.replace(".json", "")).sort());
  for (const [k, name, n, pre] of MORE) { const b = JSON.parse(read(`catalog/${k}.json`)); assert.equal(b.brand, name); assert.equal(b.items.length, n, k); assert.ok(b.items.every((p) => p.id.startsWith(pre + "-")), k); }
});
test("barcodes, boxed sets, carts and recipes only name paints that exist", async () => {
  const { ean } = await import("../js/scan.js"), codes = JSON.parse(read("catalog/barcodes.json"));
  assert.ok(Object.keys(codes).length > 3000);
  for (const [c, ids] of Object.entries(codes)) { assert.equal(ean(c), c); assert.ok(ids.length && ids.every((i) => all.has(i)), c); }
  for (const x of JSON.parse(read("catalog/sets.json"))) { assert.ok(x.n && x.ids.length > 2 && x.of >= x.ids.length, x.n); assert.ok(x.ids.every((i) => all.get(i)?.b), x.n); assert.match(x.u, /^https:\/\//); }
  const carts = JSON.parse(read("catalog/carts.json"));
  for (const [id, v] of Object.entries(carts.items)) { assert.ok(all.has(id), id); assert.ok(v.every(([s, n, ok]) => carts.shops[s] && Number.isInteger(n) && (ok === 0 || ok === 1)), id); }
  for (const r of [...JSON.parse(read("catalog/recipes.json")), ...JSON.parse(read("catalog/community.json"))]) for (const [, steps] of r.s) for (const [id] of steps) assert.ok(all.has(id), `${r.n} ${id}`);
});

test("the look's fonts and pictures exist and work offline", () => {
  const sw = read("sw.js"), css = read("css/app.css");
  const used = new Set([...css.matchAll(/url\(["']?\.\.\/([\w./-]+)["']?\)/g)].map((m) => m[1])); assert.ok(used.size > 5);
  for (const f of used) { assert.ok(existsSync(new URL(f, root)), `${f} is missing`); assert.ok(sw.includes(`"${f}"`), `sw.js is missing ${f}`); }
});

test("paints marked as cut out have a see-through photo", () => {
  const cut = [...all.values()].filter((p) => p.x); assert.ok(cut.length > 3000);
  for (const p of cut) {
    const b = readFileSync(new URL(`catalog/img/${p.id}.webp`, root)), kind = b.toString("latin1", 12, 16);
    assert.ok(kind === "VP8X" ? b[20] & 0x10 : kind === "VP8L", `${p.id} still has a background`);
  }
});
