import test from "node:test";
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
globalThis.indexedDB = { open: () => ({}) };
const St = await import("../js/store.js"), M = await import("../js/match.js"), Col = await import("../js/color.js"), Sn = await import("../js/scan.js"), Sh = await import("../js/shop.js"), Sr = await import("../js/share.js"), Tt = await import("../js/stats.js"), { tidy } = await import("../js/merge.js"), { readRows } = await import("../js/csv.js");
const reset = () => { const s = St.S(); for (const k of ["paints", "custom", "palettes", "guides", "models", "codes"]) s[k] = {}; s.run = null; };

test("bottles are counted, used up, and forgotten with the paint", () => {
  reset(); St.setPaint("ct-x", { own: true, qty: 3, opened: "2024-01-01" }); assert.equal(St.bottles("ct-x"), 3);
  St.useUp("ct-x"); assert.equal(St.bottles("ct-x"), 2); assert.equal(St.mine("ct-x").opened, undefined);
  St.setPaint("ct-x", { qty: 1 }); assert.equal(St.mine("ct-x").qty, undefined); assert.equal(St.bottles("ct-x"), 1);
  St.setPaint("ct-x", { rate: 2 }); St.useUp("ct-x"); assert.deepEqual(St.mine("ct-x"), { rate: 2, wish: true });
  assert.deepEqual(tidy({ paints: { a: { qty: 3, opened: "2024-01-01", rate: 3 } } }).paints, { a: { rate: 3 } });
});
test("notes from an older import become a count", () => {
  const s = { paints: { a: { own: true, note: "3 pots" }, b: { own: true, note: "Lovely\n2 pots" }, c: { own: true, note: "needs 2 pots of water" }, d: { own: true, qty: 4, note: "3 pots" } } };
  assert.equal(St.countPots(s), 2); assert.deepEqual(s.paints.a, { own: true, qty: 3 }); assert.deepEqual(s.paints.b, { own: true, qty: 2, note: "Lovely" }); assert.equal(s.paints.c.qty, undefined); assert.equal(s.paints.d.qty, 4);
});
test("the clock adds up, and one running clock hands over to the next", () => {
  reset(); const a = St.newPalette({ name: "A" }), b = St.newModel({ name: "B" });
  St.startClock(a.id); St.S().run.t -= 45 * 60000; St.startClock(b.id); assert.equal(St.spent(St.timed(a.id)), 45); assert.equal(St.S().run.id, b.id);
  assert.equal(St.stopClock(), 0); assert.equal(St.spent(St.timed(b.id)), 0); St.logTime(b.id, 90); assert.equal(St.spent(St.timed(b.id)), 90);
});
test("finishing models is dated, and moving one back takes that away", () => {
  const m = { n: { painting: 5 } }; St.moveStage(m, "painting", 1, 3); St.moveStage(m, "painting", 1, 1); St.moveStage(m, "done", -1, 2);
  assert.equal(m.n.done, 2); assert.equal(m.fin.reduce((n, x) => n + x.k, 0), 2);
});
test("step photos, swatches and turntables are kept when unused photos are cleared", () => {
  const s = { ...St.EMPTY(), palettes: { p: { photos: ["a"], spin: { ph: "b" }, sections: [{ steps: [{ p: "x", ph: "c" }] }] } }, models: { m: { photos: [], spin: { ph: "d" } } }, paints: { q: { sw: "e", photo: "f" } } };
  assert.deepEqual([...St.photoRefs(s)].sort(), ["a", "b", "c", "d", "e", "f"]);
});
test("finish and coverage nudge a match but don't overrule color", () => {
  const p = (r, t, n = "Blue", h = "#2040A0") => ({ id: r + n, r, t, n, h }), base = p("Base", "base"), layer = p("Layer", "layer"), flat = p("3rd Gen", "standard");
  assert.equal(M.unlike(base, base), 0); assert.ok(M.unlike(base, layer) > 0 && M.unlike(base, layer) < 4);
  assert.match(M.differs(base, layer), /covers less/); assert.match(M.differs(base, flat), /more matte/);
  assert.equal(M.unlike(base, layer, (id) => (id === layer.id ? 4 : 0)), 0, "your own rating counts");
});
test("the painter's wheel puts red across from green and back again", () => {
  for (const h of [0, 20, 90, 180, 240, 359]) assert.ok(Math.abs(Col.fromWheel(Col.toWheel(h)) - h) < 1e-6);
  const fam = (h, how) => Col.harmony(h, how).map(Col.family);
  assert.deepEqual(fam("#C02020", "opposite"), ["green"]); assert.deepEqual(fam("#2050C0", "opposite"), ["orange"]);
  assert.equal(Col.harmony("#C02020", "square").length, 3); assert.equal(Col.harmony("#808080", "mono").length, 3);
});
test("barcodes are checked, and what you taught the app wins", () => {
  assert.equal(Sn.ean("8429551701014"), ""); assert.equal(Sn.ean("5713799303904").length <= 13, true); assert.equal(Sn.ean("036000291452"), "0036000291452"); assert.equal(Sn.ean("123"), "");
  assert.deepEqual(Sn.lookup("1", { 1: ["a", "b"] }, {}), ["a", "b"]); assert.deepEqual(Sn.lookup("1", { 1: ["a"] }, { 1: "z" }), ["z"]);
});
test("the shop with the most in stock comes first, and its cart holds the ticked paints", () => {
  const carts = { shops: [["a.com", "A"], ["b.com", "B"], ["c.com", "C"]], items: { x: [[0, 11, 1], [1, 21, 1]], y: [[0, 12, 0], [1, 22, 1]] } }, r = Sh.compare(["x", "y", "z"], carts);
  assert.deepEqual(r.map((s) => [s.name, s.have.length, s.out.length]), [["B", 2, 0], ["A", 1, 1]]);
  assert.equal(Sh.cartURL(r[0]), "https://b.com/cart/21:1,22:1?storefront=true"); assert.equal(Sh.cartURL(r[0], new Set(["x"])), "https://b.com/cart/22:1?storefront=true");
});
test("the spreadsheet can be imported again", () => {
  const p = { id: "a", n: 'Red, "bright"', b: "Citadel", r: "Base", c: "", t: "base", h: "#AA0000" }, q = { ...p, id: "b", n: "Blue" };
  const [x, y] = readRows(Sh.csv([p, q], (id) => (id === "a" ? { own: true, qty: 3, low: true, opened: "2025-02-03", note: "=1+1" } : { wish: true })));
  assert.deepEqual([x.name, x.brand, x.range, x.count, x.own, x.low, x.opened, x.note], [p.n, "Citadel", "Base", 3, true, true, "2025-02-03", "=1+1"]);
  assert.equal(y.own, false); assert.equal(y.wish, true);
});
test("a recipe survives the trip through a link, and junk doesn't", async () => {
  const r = { name: "Émeraude", kit: "K", notes: "n", url: "", sections: [{ name: "Armour", steps: [{ p: "ct-a", role: "Base", note: "thin", ph: "ph-1" }, { p: "my-abcd1", role: "Layer" }] }, { name: "Empty", steps: [] }] };
  const got = await Sr.unpack(await Sr.pack(r, () => ({ n: "Mix", b: "Mine", h: "#112233", t: "standard" })));
  assert.equal(got.name, "Émeraude"); assert.deepEqual(got.sections, [{ name: "Armour", steps: [{ p: "ct-a", role: "Base", note: "thin" }, { p: "my-abcd1", role: "Layer" }] }]); assert.equal(got.own["my-abcd1"].h, "#112233");
  await assert.rejects(Sr.unpack("1garbage"), /incomplete/);
  assert.throws(() => Sr.tidyRecipe({ s: [["x", [["<img>", "Base"]]]] }), /no paints/);
  assert.equal(Sr.tidyRecipe({ u: "javascript:alert(1)", s: [["x", [["ct-a", "Base"]]]] }).url, "");
});
test("old pots are the ones not opened, bought or checked lately", () => {
  assert.equal(Tt.months(12, new Date(2026, 0, 15)).at(-1)[0], "2026-01"); assert.equal(Tt.months(12, new Date(2026, 0, 15))[0][0], "2025-02");
  assert.deepEqual(Tt.byMonth([["2026-01-31", 2], [new Date(2026, 0, 1).getTime(), 3]], Tt.months(2, new Date(2026, 0, 31))), [0, 5]);
});
test("neon paints aren't called close to grey", () => { assert.ok(Col.apart("#F81DFE", "#798486") > 30); assert.ok(Math.abs(Col.apart("#8F1D1F", "#921F20") - Col.deltaE("#8F1D1F", "#921F20")) < 1e-9); });
test("the last project is the one opened or changed last, not a finished or merely logged one", () => {
  reset(); mem.delete("painting-plastic-last"); assert.equal(St.lastProject(), null);
  const s = St.S(), pal = (id, updated, status = "painting") => { s.palettes[id] = { id, status, created: 1, updated, photos: [], sections: [] }; };
  const mod = (id, updated, n, more) => { s.models[id] = { id, n, created: 50, updated, photos: [], links: [], ...more }; };
  mod("box", 50, { boxed: 5 }); assert.equal(St.lastProject(), null, "only logged");
  pal("a", 10); pal("b", 20); pal("fin", 90, "done"); mod("allDone", 95, { done: 3 }); assert.equal(St.lastProject().id, "b");
  mod("m", 60, { painting: 1 }); assert.equal(St.lastProject().id, "m");
  mod("box", 70, { boxed: 5 }); assert.equal(St.lastProject().id, "box", "worked on since it was logged");
  St.opened("a"); assert.equal(St.lastProject().id, "a"); St.opened("ct-nothing"); St.opened("fin"); assert.equal(St.lastProject().id, "box");
  St.opened("a"); s.run = { id: "b", t: Date.now() }; assert.equal(St.lastProject().id, "b", "the running clock wins");
  s.run = null; delete s.palettes.a; assert.equal(St.lastProject().id, "box");
});
