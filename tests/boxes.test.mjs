import test from "node:test";
import assert from "node:assert/strict";
import { rank, gameOf, words } from "../js/boxfind.js";

const p = (title, type = "", pics = [title]) => ({ title, type, vendor: "", shop: "Shop", pics: pics.map((x) => `https://cdn.shopify.com/${encodeURIComponent(x)}.jpg?v=1`) });
const names = (l) => l.map((x) => x.title);

test("the box asked for comes first, whatever order its words are in", () => {
  const l = rank([p("Combat Patrol: Necrons"), p("COMBAT PATROL: TYRANID ASSAULT BROOD"), p("Warhammer 40,000 - Tyranids - Combat Patrol")], "combat patrol tyranids");
  assert.equal(names(l)[0], "Warhammer 40,000 - Tyranids - Combat Patrol");
  assert.deepEqual(l.map((x) => x.full), [true, true, false]);
});
test("paints and someone's painted models are not boxes", () => {
  assert.deepEqual(names(rank([p("Leviathan Blue 15ml"), p("Turbo Dork Leviathan"), p("Leviathan Dreadnought Well Painted"), p("Leviathan (PB)"), p("Leviathan")], "leviathan")), ["Leviathan"]);
});
test("a product with nothing in common, or no picture, is left out", () => assert.equal(rank([p("Mystery Dungeon"), { ...p("Skaventide"), pics: [] }], "skaventide").length, 0));
test("a second picture never beats another product's first, and repeats go", () => {
  const l = rank([p("Skaventide", "", ["a", "b"]), p("Skaventide Starter Army", "", ["c"]), p("Skaventide", "", ["a"])], "skaventide");
  assert.deepEqual(l.map((x) => x.u.match(/(\w)\.jpg/)[1]), ["a", "c", "b"]);
});
test("the game is read off the title, the narrow one first", () => {
  assert.equal(gameOf("Warhammer 40,000 Kill Team: Hivestorm"), "Kill Team");
  assert.equal(gameOf("Combat Patrol: Tyranids"), "Warhammer 40,000");
  assert.equal(gameOf("Star Wars: Shatterpoint Core Set"), "Star Wars: Shatterpoint");
  assert.equal(gameOf("Leviathan Wilds"), "");
});
test("spellings agree", () => assert.deepEqual(words("Warhammer 40K: T'au Stealthsuits"), words("40,000 Tau stealthsuit")));

test("opening boxes moves their models over and the last one leaves the shelf", async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.indexedDB ??= { open: () => ({}) };
  const St = await import("../js/store.js");
  const b = St.newBox({ name: "Combat Patrol", game: "Warhammer 40,000", qty: 2, photos: ["ph-1"] });
  assert.ok(St.photoRefs(St.S()).has("ph-1"));
  const m = St.openBox(b.id, 12);
  assert.deepEqual([m.n, m.photos, m.game, St.S().boxes[b.id].qty, St.S().boxes[b.id].size], [{ boxed: 12 }, ["ph-1"], "Warhammer 40,000", 1, 12]);
  St.openBox(b.id, 12);
  assert.equal(St.S().boxes[b.id], undefined);
  assert.equal(St.models().length, 2);
});
