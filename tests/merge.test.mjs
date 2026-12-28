import test from "node:test";
import assert from "node:assert/strict";
import { join, merge3, same, tidy } from "../js/merge.js";

const EMPTY = { v: 1, paints: {}, custom: {}, palettes: {}, guides: {}, models: {}, set: { primer: "auto" }, seen: null };
const st = (x) => ({ ...structuredClone(EMPTY), ...x });
const pal = (id, x = {}) => ({ id, name: id, photos: [], updated: 1, sections: [], ...x });
const both = (base, a, b) => { const x = merge3(base, a, b), y = merge3(base, b, a); assert.ok(same(x, y), "the same result whichever device merges"); return x; };

test("changes to different things are both kept, and deletions carry over", () => {
  const base = st({ paints: { a: { own: true }, b: { own: true } }, palettes: { p: pal("p"), q: pal("q") } });
  const mine = st({ paints: { a: { own: true, low: true }, b: { own: true }, c: { wish: true } }, palettes: { p: pal("p") } });
  const theirs = st({ paints: { a: { own: true, note: "x" } }, palettes: { p: pal("p", { name: "New", updated: 2 }), q: pal("q") } });
  const m = both(base, mine, theirs);
  assert.deepEqual(m.paints, { a: { own: true, low: true, note: "x" }, c: { wish: true } });
  assert.deepEqual(Object.keys(m.palettes), ["p"]); assert.equal(m.palettes.p.name, "New");
});
test("the later edit wins, and an edit beats a deletion", () => {
  const base = { p: pal("p"), q: pal("q") };
  const m = both(base, { p: pal("p", { name: "old", updated: 5 }), q: pal("q", { notes: "kept", updated: 3 }) }, { p: pal("p", { name: "late", updated: 9 }) });
  assert.equal(m.p.name, "late"); assert.equal(m.q.notes, "kept");
});
test("steps, photos and links added on both sides are all kept in order", () => {
  const s = (...ids) => [{ id: "s", name: "Armour", steps: ids.map((id) => ({ id, p: id })) }];
  const m = merge3(pal("p", { sections: s("1", "2"), photos: ["x", "y"] }), pal("p", { sections: s("1", "3", "2"), photos: ["y", "x"], updated: 3 }), pal("p", { sections: s("2", "4"), photos: ["x", "y", "z"], updated: 2 }));
  assert.deepEqual(m.sections[0].steps.map((x) => x.id), ["3", "2", "4"]);
  assert.deepEqual(m.photos, ["y", "z", "x"]);
});
test("a unit never gains or loses models when both devices moved some", () => {
  const u = (n, updated) => ({ id: "m", n, updated });
  assert.deepEqual(both(u({ boxed: 5 }, 1), u({ boxed: 4, built: 1 }, 2), u({ boxed: 4, primed: 1 }, 3)).n, { boxed: 4, primed: 1 });
});
test("the first sync keeps everything and doesn't double paints added by hand", () => {
  const c = (id) => ({ id, n: "Mud", b: "Mine", r: "", t: "wash", h: "#123456" });
  const mine = st({ paints: { a: { own: true, note: "drawer 1" }, "my-1": { own: true }, z: { own: true } }, custom: { "my-1": c("my-1") }, palettes: { p: pal("p", { sections: [{ id: "s", steps: [{ id: "t", p: "my-1" }] }] }) } });
  const theirs = st({ paints: { a: { wish: true, note: "nice" }, "my-2": { own: true } }, custom: { "my-2": c("my-2") }, guides: { g: pal("g") }, set: { primer: "red" } });
  const m = join(EMPTY, mine, theirs);
  assert.deepEqual(Object.keys(m.custom), ["my-2"]); assert.equal(m.palettes.p.sections[0].steps[0].p, "my-2");
  assert.deepEqual(m.paints, { a: { own: true, note: "drawer 1\nnice" }, "my-2": { own: true }, z: { own: true } });
  assert.ok(m.guides.g); assert.equal(m.set.primer, "red");
  assert.equal(mine.palettes.p.sections[0].steps[0].p, "my-1", "the device's own copy isn't touched");
});
test("owned beats wishlist when the two disagree", () => {
  assert.deepEqual(tidy(st({ paints: { a: { own: true, wish: true }, b: { low: true, added: 3 } } })).paints, { a: { own: true } });
});
