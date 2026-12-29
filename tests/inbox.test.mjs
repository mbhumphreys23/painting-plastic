import test from "node:test";
import assert from "node:assert/strict";

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.indexedDB ??= { open: () => ({}) };
const Sr = await import("../js/share.js"), { check, entry, after, catalogIds } = await import("../pipeline/inbox.mjs");
const ids = catalogIds(), names = { "ct-base-mephiston-red": "Mephiston Red", "ct-shade-nuln-oil": "Nuln Oil" }, paint = (id) => ({ n: names[id] || id });
const recipe = { name: "Émeraude: dark", kit: "Knights", notes: "First line\n\nName: not a name\n# not a part", sections: [{ name: "Armour", steps: [{ p: "ct-base-mephiston-red", role: "Base", note: "Two coats - thin [ish]" }, { p: "ct-shade-nuln-oil", role: "Wash" }] }, { name: "Empty", steps: [] }] };
const text = Sr.toText(recipe, paint), row = (t, by = "Sam") => ["2026-12-29 10:00:00", t, by], fresh = { next: 2, last: "" };
const one = (t, by, book = []) => check({ from: 2, rows: [row(t, by)] }, fresh, ids, book)[0];

test("a recipe reads the same after going through the form", () => {
  const { j, odd } = Sr.fromText(text), r = Sr.tidyRecipe(j);
  assert.deepEqual(odd, []); assert.equal(r.name, recipe.name); assert.equal(r.kit, "Knights"); assert.equal(r.notes, recipe.notes);
  assert.deepEqual(r.sections, [recipe.sections[0]]);
  assert.equal(new URL(Sr.submitURL(text)).searchParams.get(Sr.FORM.recipe), text);
});
test("a good recipe passes, and is kept in the shape the app reads", () => {
  const g = one(text.replace(/\n/g, "\r\n"), " Sam \u202e "); assert.deepEqual([g.ok, g.no], [true, []]);
  const e = entry(g.recipe, "2026-12-29"); assert.match(e.id, /^c[0-9a-f]{12}$/); assert.equal(e.by, "Sam");
  assert.deepEqual(Sr.tidyRecipe(e).sections, [recipe.sections[0]]);
});
test("recipes that don't meet the minimum are turned away", () => {
  assert.match(one(text.replace(/^Name:.*/, "Name: 1")).no[0], /name/);
  assert.match(one(text.replace(/\nWash:.*/, "")).no[0], /two different/);
  assert.match(one(text.replace("ct-shade-nuln-oil", "ct-made-up")).no[0], /catalog/);
  assert.match(one(text.replace("ct-shade-nuln-oil", "my-abcd12")).no[0], /catalog/);
  for (const bad of ["https://x.y", "see mystore.com", "me@mail.example"]) { assert.match(one(text + "\n" + bad).no[0], /addresses/); assert.match(one(text, bad).no[0], /addresses/); }
  assert.match(one("hello there").no.join(), /no paints/); assert.match(one("").no[0], /no paints/); assert.equal(one("Buy now\n" + text).ok, false);
});
test("the same recipe goes in once, whatever it's called", () => {
  const got = check({ from: 2, rows: [row(text), row(text.replace(/^Name:.*/, "Name: Other"))] }, fresh, ids, []);
  assert.deepEqual(got.map((g) => g.ok), [true, false]);
  assert.match(one(text, "", [entry(got[0].recipe, "x")]).no[0], /already/);
});
test("only new rows are looked at, and a sheet whose rows moved is noticed", () => {
  const a = row(text), b = ["2026-12-29 11:00:00", "junk", ""], st = after({ from: 2, rows: [a] }); assert.equal(st.next, 3);
  assert.deepEqual(check({ from: 2, rows: [a, b] }, st, ids, []).map((g) => g.row), [3]);
  assert.deepEqual(check({ from: 2, rows: [a] }, st, ids, []), []);
  assert.throws(() => check({ from: 3, rows: [b] }, st, ids, []), /Start at sheet row 2/);
  const later = after({ from: 2, rows: [a, a, b] }); assert.throws(() => check({ from: 4, rows: [a, a] }, later, ids, []), /moved/);
  assert.deepEqual(check({ from: 2, rows: [b] }, later, ids, []).map((g) => g.row), [2]);
});
