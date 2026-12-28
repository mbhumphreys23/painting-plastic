import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { cleanLink, findPaints, readModels, titleFrom } from "../js/guidetext.js";

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.indexedDB = { open: () => ({}) };
const root = new URL("..", import.meta.url), brands = readdirSync(new URL("catalog/", root)).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(new URL(`catalog/${f}`, root), "utf8")));
globalThis.fetch = async (u) => ({ ok: true, json: async () => structuredClone(brands.find((b) => `catalog/${b.key}.json` === u)) });
const C = await import("../js/catalog.js"), St = await import("../js/store.js");
await C.loadCatalog();
const names = (t, o) => findPaints(t, C.all(), { roleFor: St.roleFor, ...o }).map((x) => x.p.n);

test("finds paints, parts and steps in a pasted guide", () => {
  const got = findPaints(`How to paint Blood Angels
Armour
Basecoat with Mephiston Red, then wash the recesses with Nuln Oil.
Edge highlight with Fire Dragon Bright.

Weapons:
- Leadbelcher (base)
- drybrush with Necron Compound`, C.all(), { roleFor: St.roleFor });
  assert.deepEqual(got.map((x) => [x.part, x.p.n, x.role]), [["Armour", "Mephiston Red", "Base"], ["Armour", "Nuln Oil", "Wash"], ["Armour", "Fire Dragon Bright", "Edge highlight"], ["Weapons", "Leadbelcher", "Base"], ["Weapons", "Necron Compound", "Drybrush"]]);
  assert.ok(got.every((x) => x.p.b === "Citadel"));
});
test("ordinary words are not mistaken for paints", () => {
  assert.deepEqual(names("Then paint the leather straps brown and let the white areas dry. Gold trim comes next, with a dark red cloak."), []);
  assert.deepEqual(names("Vallejo Black"), ["Black"]);
});
test("reads numbers, and prefers the brand a guide mentions", () => {
  assert.deepEqual(findPaints("Vallejo 70.950 over the base", C.all()).map((x) => x.p.bk), ["vallejo"]);
  const dup = [{ id: "a", n: "Bold Rose", bk: "ak", t: "standard", r: "" }, { id: "b", n: "Bold Rose", bk: "vallejo", t: "standard", r: "" }];
  assert.equal(findPaints("Bold Rose (Vallejo)", dup)[0].p.id, "b");
  assert.equal(findPaints("Bold Rose", dup, { owns: (p) => p.id === "b" })[0].p.id, "b");
});
test("links are cleaned and give a title", () => {
  assert.equal(cleanLink("example.com/how-to-paint-orks"), "https://example.com/how-to-paint-orks");
  assert.equal(cleanLink("javascript:alert(1)"), "");
  assert.equal(titleFrom("https://example.com/2024/how-to-paint-orks/"), "How to paint orks");
});
test("a missing paint gets a stand-in of the same sort from what you own", () => {
  const by = (n, t) => C.all().find((p) => p.n === n && (!t || p.t === t));
  const red = by("Mephiston Red", "base"), wash = by("Nuln Oil");
  for (const [p, others] of [[red, C.nearest(red.h, C.all(), { n: 3, not: red.id })]]) others.forEach((x) => St.setPaint(x.p.id, { own: true }, true));
  St.setPaint(by("Abaddon Black", "base").id, { own: true }, true);
  const r = C.matchSteps([{ p: red.id }]).get(red.id);
  assert.equal(r.state, "sub"); assert.ok(r.d < 10); assert.equal(C.kind(r.use), "solid");
  assert.equal(C.matchSteps([{ p: wash.id }]).get(wash.id).state, "none", "a black acrylic must not replace a black wash");
  assert.equal(C.matchSteps([{ p: red.id, sub: "none" }]).get(red.id).state, "none");
  const sameAgain = C.matchSteps([{ p: red.id }, { p: r.use.id }]).get(red.id);
  assert.ok(sameAgain.use !== r.use || sameAgain.d < 2, "a paint the guide already uses is not its own highlight");
  St.setPaint(red.id, { own: true }, true);
  assert.equal(C.matchSteps([{ p: red.id }]).get(red.id).state, "own");
});
test("models are read from a list and move through the stages", () => {
  assert.deepEqual(readModels("10 Intercessors\n3x Outriders\n- Captain (80 pts)\nBoyz x20\n\n"), [{ name: "Intercessors", n: 10 }, { name: "Outriders", n: 3 }, { name: "Captain", n: 1 }, { name: "Boyz", n: 20 }]);
  const m = St.newModel({ n: { boxed: 3 } });
  St.moveStage(m, "boxed", 1, 2); assert.deepEqual(m.n, { boxed: 1, built: 2 });
  St.moveStage(m, "boxed", -1); assert.equal(St.total(m), 3);
  St.resize(m, 1); St.resize(m, -1); St.resize(m, -1); assert.deepEqual(m.n, { built: 2 });
  St.resize(m, -1); St.resize(m, -1); assert.equal(St.total(m), 1);
});
