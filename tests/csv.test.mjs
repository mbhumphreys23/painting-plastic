import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { decode, matchRows, parseCSV, readRows } from "../js/csv.js";

const dir = new URL("../catalog/", import.meta.url);
const items = readdirSync(dir).filter((f) => f.endsWith(".json")).flatMap((f) => { const b = JSON.parse(readFileSync(new URL(f, dir), "utf8")); return (Array.isArray(b.items) ? b.items : []).map((p) => ({ ...p, b: b.brand, bk: b.key })); });
const match = (csv) => matchRows(readRows(csv), items);
const HEAD = "Brand,SKU,Paint Name,Paint Class,Size,Count\r\n";
const one = (line) => match(HEAD + line)[0];

test("quotes, line breaks, semicolons and old encodings are read", () => {
  assert.deepEqual(parseCSV('a,b\r\n"x, ""y""","1\n2"\r\n\r\n'), [["a", "b"], ['x, "y"', "1\n2"]]);
  assert.deepEqual(parseCSV("\uFEFFName;Brand\nKhorne Red;Citadel"), [["Name", "Brand"], ["Khorne Red", "Citadel"]]);
  assert.equal(decode(new Uint8Array([0x47, 0x72, 0xfc, 0x6e]).buffer), "Grün");
  assert.throws(() => decode(new Uint8Array([0x50, 0x4b, 3, 4]).buffer), /CSV/);
  assert.throws(() => readRows("hello\nworld"), /paint names/);
});
test("paintRack lines land on the right range", () => {
  for (const [line, r, n] of [
    ["Army Painter,WP1106,Lava Orange,,18 ml,1", "Warpaints (older)", "Lava Orange"],
    ["Army Painter,WP1141,Hydra Turquoise,,18 ml,1", "Warpaints (older)", "Hydra Turquoise"],
    ["Army Painter,WP3147,Barbarian Flesh,Warpaints Fanatic,18 ml,1", "Warpaints Fanatic", "Barbarian Flesh"],
    ["Citadel,21-25,Abaddon Black,Base,12 ml,1", "Base", "Abaddon Black"],
    ["Citadel,29-27,Snakebite Leather,Contrast,18 ml,1", "Contrast", "Snakebite Leather"],
    ["Citadel Classic,,Chainmail,,,1", "Classic (older)", "Chainmail"],
    ["Citadel Classic,24-19,Biel-Tan Green,Shade,24 ml,1", "Shade", "Biel-Tan Green"],
    ["Warhammer Colour,21-28,Leadbelcher,Base,12 ml,1", "Base", "Leadbelcher"],
  ]) { const m = one(line); assert.equal(m.state, "sure", line); assert.deepEqual([m.p.r, m.p.n], [r, n]); }
});
test("anything uncertain is left for the painter to check", () => {
  const air = one("Citadel,,Abaddon Black,,,1");
  assert.equal(air.state, "check"); assert.equal(air.p.r, "Base"); assert.ok(air.opts.length > 1);
  const typo = one("Citadel,,Mephistin Red,Base,,1");
  assert.equal(typo.state, "check"); assert.equal(typo.p.n, "Mephiston Red");
  assert.equal(one("Scale75,,Abaddon Black,,,1").state, "none");
  assert.equal(one("Citadel,,Zzyzx Quartz,,,1").state, "none");
});
test("owned, wishlist and low are understood", () => {
  const f = (csv) => readRows(csv).map((r) => [r.own, r.wish, r.low].map(Number).join(""));
  assert.deepEqual(f("Name,Count\nA,2\nB,0"), ["100", "000"]);
  assert.equal(readRows("Name,Count\nA,2")[0].count, 2);
  assert.deepEqual(f("Name,Brand\nA,x"), ["100"]);
  assert.deepEqual(f("Name,Owned,Wishlist\nA,yes,no\nB,no,yes\nC,,"), ["100", "010", "000"]);
  assert.deepEqual(f("Name,Status\nA,Owned\nB,Wishlist\nC,Running low"), ["100", "010", "101"]);
});
