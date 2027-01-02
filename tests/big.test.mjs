import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const put = {};
globalThis.localStorage = { getItem: (k) => put[k] ?? null, setItem: (k, v) => { put[k] = v; }, removeItem: (k) => { delete put[k]; } };
globalThis.indexedDB ??= { open: () => ({}) };
globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {};
globalThis.document ??= { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
const [St, Ar, R, Ro, Ra, G, B, Bd] = await Promise.all(["store", "armies", "record", "roll", "racks", "gallery", "bench", "badge"].map((f) => import(`../js/${f}.js`)));
const DAY = 864e5, noon = (d) => new Date(`${d}T12:00`).getTime(), now = noon("2026-12-16"); // a Wednesday

test("an army's date turns into models a week, set against the real pace", () => {
  const fins = [{ d: "2026-12-10", k: 6 }, { d: "2026-11-20", k: 2 }, { d: "2026-01-01", k: 50 }]; // the last is too long ago to say anything
  const p = Ar.plan(10, "2026-12-30", fins, now);
  assert.equal(p.pace, 1);
  assert.ok(p.need > 4.5 && p.need < 5);
  assert.equal(Ar.plan(8, "", fins, now).on, "2027-02-10");
  assert.equal(Ar.plan(8, "2026-12-01", fins, now).late, true);
  assert.equal(Ar.plan(8, "", [], now).on, "");
});
test("armies keep apart in any alphabet, and spelling differences don't split one", () => {
  assert.equal(Ar.idOf(" Blood Angels "), Ar.idOf("blood angels"));
  assert.notEqual(Ar.idOf("Орки"), Ar.idOf("Эльдары"));
  assert.ok(Ar.idOf("!!!"));
});
test("weeks in a row count from logs, and a week that has only just begun doesn't break the run", () => {
  const m = St.newModel({ name: "Captain" }); m.n = { done: 5 }; m.fin = [{ d: "2026-12-02", k: 5 }];
  m.log = ["2026-11-25", "2026-12-02", "2026-12-09"].map((d) => ({ t: noon(d), m: 60 }));
  const f = R.facts(now);
  assert.deepEqual([f.streak, f.best, f.mins, f.done], [3, 3, 180, 5]);
  assert.equal(R.facts(now + 21 * DAY).streak, 0);
});
test("goals run Monday to Sunday, or the whole month or year", () => {
  assert.deepEqual(R.span("week", now), ["2026-12-14", "2026-12-20"]);
  assert.deepEqual(R.span("month", noon("2028-02-10")), ["2028-02-01", "2028-02-29"]);
  assert.deepEqual(R.span("year", now), ["2026-01-01", "2026-12-31"]);
});
test("ribbons read properly for one of something", () => {
  assert.equal(R.what(1, "test models painted"), "test model painted");
  assert.equal(R.what(1, "journal entries written"), "journal entry written");
  assert.equal(R.what(1, "armies of five or more, all painted"), "army of five or more, all painted");
  assert.equal(R.what(5, "models finished"), "models finished");
});
test("ranks climb and stop at the top", () => { assert.equal(R.rank(0).name, "Recruit"); assert.equal(R.rank(99999).next, undefined); });
test("the die only offers what's unfinished, and favors what's on the desk", () => {
  const ms = [{ id: "a", n: { painting: 1 }, army: "", updated: now }, { id: "b", n: { boxed: 3, done: 2 }, army: "", updated: now }, { id: "c", n: { done: 4 }, army: "", updated: now }];
  const t = Ro.table(ms, 180, now);
  assert.deepEqual(t.map((x) => x.m.id + x.k), ["apainting", "bboxed"]);
  assert.ok(t[0].w > t[1].w);
  assert.equal(Ro.pick(t, 0).m.id, "a"); assert.equal(Ro.pick(t, 0.9999).m.id, "b");
});
test("filling a rack leaves placed pots alone and stops when it's full", () => {
  const r = { rows: 2, cols: 2, slots: { "0-1": "kept" } }, ps = ["C", "A", "D", "B"].map((n) => ({ id: n, n, b: "X", h: "#808080" }));
  assert.equal(Ra.fill(r, "name", ps), 3);
  assert.deepEqual(r.slots, { "0-0": "A", "0-1": "kept", "1-0": "B", "1-1": "C" });
});
test("contrast gets an honest answer", () => {
  const ramp = (a, b) => Array.from({ length: 100 }, (_, i) => a + (b - a) * i / 99);
  assert.equal(G.verdict(ramp(40, 60))[0], "Flat");
  assert.equal(G.verdict(ramp(5, 55))[0], "Dark overall");
  assert.equal(G.verdict(ramp(50, 95))[0], "Light overall");
  assert.equal(G.verdict(ramp(5, 95))[0], "Strong contrast");
});
test("voice commands take the last word said", () => {
  assert.equal(B.heard("okay that's done"), "next"); assert.equal(B.heard("next no wait go back"), "prev");
  assert.equal(B.heard("say that again"), "read"); assert.equal(B.heard("nextdoor neighbours"), "");
});
test("an army nobody designed a badge for always gets the same one", () => { assert.deepEqual(Bd.guess("Rust Hounds"), Bd.guess("Rust Hounds")); assert.ok(Bd.badge(Bd.random([])).startsWith("<svg")); });
test("journal photos are kept, and the new lists sync like the old ones", async () => {
  St.make("journal", { text: "", d: "2026-12-16", photos: ["ph-j"] }, "j");
  assert.ok(St.photoRefs(St.S()).has("ph-j"));
  const base = { ...structuredClone(St.S()), armies: { x: { id: "x", name: "X", updated: 1 } } }, a = structuredClone(base), b = structuredClone(base);
  a.armies.x.motto = "Never late"; a.armies.x.updated = 2; b.racks.r = { id: "r", name: "Desk", rows: 1, cols: 1, slots: {}, updated: 2 }; b.goals.g = { id: "g", kind: "days", per: "week", n: 3, updated: 2 };
  const M = await import("../js/merge.js"), m = M.merge3(base, a, b);
  assert.equal(m.armies.x.motto, "Never late"); assert.equal(m.racks.r.name, "Desk"); assert.equal(m.goals.g.n, 3);
});
test("every file the app loads is saved for offline use", () => {
  const sw = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  for (const f of fs.readdirSync(new URL("../js", import.meta.url))) assert.ok(sw.includes(`js/${f}`), f);
});
test("the battle log counts wins and the current run, newest first", async () => {
  const Gm = await import("../js/games.js");
  for (const [d, out, army] of [["2026-12-01", "w", "Orks"], ["2026-12-08", "l", "orks"], ["2026-12-15", "l", "Orks"], ["2026-12-16", "d", "Khador"]]) St.make("games", { d, out, army, foe: "Tau" }, "b");
  const l = Gm.games("Orks"); assert.equal(l.length, 3);
  assert.deepEqual(Gm.tally(l), { w: 1, d: 0, l: 2, all: 3, run: { out: "l", n: 2 } });
  assert.equal(Gm.tally([]).run, null);
});
test("a test model survives the trip through a link, and junk in one doesn't", async () => {
  const Sr = await import("../js/share.js"), { FIGURES } = await import("../js/forge-gl.js");
  const t = { fig: "dragon", name: "Smog", primer: "black", varnish: "gloss", parts: { skin: { b: "ct-base-macragge-blue", h: "my-abcd1" } }, ground: 4, wear: { mud: true } };
  const { t: r, own } = await Sr.unpackTest(await Sr.packTest(t, () => ({ n: "Mine", b: "Me", h: "#112233", t: "standard" })), FIGURES);
  assert.deepEqual(r, t); assert.equal(own["my-abcd1"].h, "#112233");
  const evil = await Sr.unpackTest(await Sr.packTest({ ...t, parts: { skin: { b: "<img onerror=x>" }, nose: { b: "ct-base-macragge-blue" } }, ground: 99, wear: { fire: true } }, () => ({})), FIGURES);
  assert.deepEqual([evil.t.parts, evil.t.ground, evil.t.wear], [{}, undefined, {}]);
  await assert.rejects(Sr.unpackTest("1zz", FIGURES)); await assert.rejects(Sr.unpackTest(await Sr.packTest({ ...t, fig: "toString" }, () => ({})), FIGURES));
});
test("each week has one challenge, the same all week", () => {
  const a = R.challenge(undefined, noon("2026-12-14")), b = R.challenge(undefined, noon("2026-12-20"));
  assert.equal(a.name, b.name); assert.ok(a.to.startsWith("#/"));
  const seen = new Set(Array.from({ length: 10 }, (_, i) => R.challenge(undefined, now + i * 7 * DAY).name)); assert.ok(seen.size > 3);
});
test("every figure has its ten parts, ending with the base", async () => { const { FIGURES } = await import("../js/forge-gl.js"); for (const f of Object.values(FIGURES)) { assert.equal(f.parts.length, 10); assert.equal(f.parts[9][0], "base"); } });
test("a picture's colors find different paints, and a figure wears them all", async () => {
  const Mo = await import("../js/mood.js"), { FIGURES } = await import("../js/forge-gl.js"), C = await import("../js/catalog.js");
  const mk = (id, h, t = "standard") => ({ id, n: id, b: "X", r: "", h, t }), ps = [mk("red", "#B01010"), mk("red2", "#B41414"), mk("blue", "#1030A0"), mk("wash", "#B01011", "wash")];
  assert.deepEqual(Mo.matchAll(["#B01010", "#B11111", "#1030A0"], ps).map((x) => x.p.id), ["red", "red2", "blue"]);
  assert.equal(Mo.matchAll(["#B01010"], ps, new Set(["red"]))[0].p.id, "red2", "a paint already picked isn't offered twice");
  const im = { width: 9, height: 9, data: new Uint8ClampedArray(9 * 9 * 4).fill(255) }; for (let y = 0; y < 9; y++) for (let x = 0; x < 4; x++) im.data.set([176, 16, 16], (y * 9 + x) * 4); im.data.set([0, 255, 0], (4 * 9 + 1) * 4);
  assert.deepEqual([Mo.colorAt(im, 0.15, 0.5), Mo.colorAt(im, 0.999, 0), Mo.colorAt(im, 0, 0)], ["#B01010", "#FFFFFF", "#B01010"], "one stray pixel doesn't count, and the edges work");
  assert.deepEqual(Mo.spotOf(im, "#00FF00"), [1.5 / 9, 0.5]);
  for (const f of Object.keys(FIGURES)) assert.equal(Object.keys(Mo.dress(f, ps.slice(0, 3))).length, 9, f);
  assert.ok(C);
});
test("a hand-added paint both devices have stays put on racks, test models and badges when they join", async () => {
  const M = await import("../js/merge.js"), blank = St.EMPTY(), p = (id) => ({ id, n: "My mix", b: "", r: "", t: "standard", h: "#123456" });
  const a = { ...St.EMPTY(), custom: { "my-aaaa": p("my-aaaa") }, tests: { t: { id: "t", parts: { skin: { b: "my-aaaa" } } } }, racks: { r: { id: "r", slots: { "0-0": "my-aaaa" } } }, armies: { x: { id: "x", badge: { a: "my-aaaa", b: "#fff" } } } }, b = { ...St.EMPTY(), custom: { "my-bbbb": p("my-bbbb") } };
  const j = M.join(blank, a, b); assert.deepEqual([j.tests.t.parts.skin.b, j.racks.r.slots["0-0"], j.armies.x.badge.a, Object.keys(j.custom)], ["my-bbbb", "my-bbbb", "my-bbbb", ["my-bbbb"]]);
});
test("the eye trainer always has one right answer on offer, and the darker paint really is darker", async () => {
  const E = await import("../js/eye.js"), { lab } = await import("../js/color.js"), ps = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, n: `P${i}`, b: "X", h: "#" + [i * 6, (i * 53) % 256, (i * 97) % 256].map((v) => v.toString(16).padStart(2, "0")).join(""), t: "standard" }));
  for (let run = 0; run < 25; run++) {
    const q = E.ask("name", ps, run); assert.equal(new Set(q.a.map((p) => p.n)).size, 4); assert.equal(q.a.filter((p) => p.id === q.right).length, 1);
    const d = E.ask("dark", ps, run), o = d.a.find((p) => p.id !== d.right), r = d.a.find((p) => p.id === d.right); assert.ok(lab(r.h)[0] < lab(o.h)[0]);
  }
  assert.equal(E.ask("name", ps.slice(0, 2)), null);
});
test("things to try: opening a screen ticks it off once, every icon exists, and every link goes somewhere", async () => {
  const N = await import("../js/news.js"), S = await import("../js/store.js"), U = await import("../js/ui.js");
  S.S().set = {}; assert.equal(N.visit("test/abc"), true); assert.equal(N.visit("tests"), false); assert.equal(N.visit("paints"), false); assert.deepEqual(S.S().set.tried, ["test"]);
  const l = N.TOUR.flatMap((g) => g[1]); assert.equal(new Set(l.map((x) => x[0])).size, l.length);
  for (const [k, i, , , to, re] of l) { assert.ok(!/undefined/.test(U.icon(i)) && /d="M/.test(U.icon(i)), `${k} icon ${i}`); if (to && k !== "bench") assert.match(to.slice(2), re); }
  assert.match(N.screen(new Date("2027-01-03T12:00")), /year\/2026/);
});
test("a planned sitting never runs over, fills drying time, and leaves finished steps out", async () => {
  const Q = await import("../js/session.js"), S = await import("../js/store.js"), s = S.S(); s.models = {}; s.palettes = {};
  const step = (role, done) => ({ id: role + done, p: "x", role, ...(done ? { done: true } : {}) });
  s.palettes.p = { id: "p", name: "Red", status: "painting", photos: [], updated: 5, sections: [{ id: "a", name: "Armour", steps: [step("Base", true), step("Base"), step("Wash"), step("Layer"), step("Edge highlight")] }] };
  s.models.a = { id: "a", name: "Captain", links: ["p"], n: { painting: 1 }, photos: [], updated: 4 }; s.models.b = { id: "b", name: "Squad", links: [], n: { boxed: 5 }, photos: [], updated: 3 };
  const [p] = Q.projects(); assert.equal(Q.projects().length, 1); assert.equal(p.name, "Captain");
  for (let m = 10; m <= 300; m += 5) { const l = Q.lay(m, p), e = l.at(-1); if (l.length) assert.ok(e.at + e.min <= m, `${m}: ${e.at + e.min}`); l.reduce((t, r) => (assert.equal(r.at, t), t + r.min), 0); }
  const l = Q.lay(120, p); assert.equal(l.filter((r) => r.kind === "step").length, 4); const i = l.findIndex((r) => r.name.startsWith("Wash,")); assert.ok(l[i + 1].gap && /^Build one of Squad/.test(l[i + 1].name), JSON.stringify(l[i + 1]));
  assert.deepEqual(Q.lay(60, null, []), []); s.palettes = {}; s.models = {};
});
test("a progress film shows every photo in order, ends on the last, and keeps the first and last when there are too many", async () => {
  const { reel, thin } = await import("../js/film.js"); const seen = []; for (let t = 0; t < 8; t += 0.1) { const r = reel(4, t); assert.ok(r.mix >= 0 && r.mix <= 1); if (seen.at(-1) !== r.i) seen.push(r.i); }
  assert.deepEqual(seen, [0, 1, 2, 3]); assert.deepEqual(reel(4, 99).mix, 0); const l = thin(Array.from({ length: 50 }, (_, i) => i)); assert.equal(l.length, 14); assert.equal(l[0], 0); assert.equal(l.at(-1), 49); assert.equal(new Set(l).size, 14);
});
test("your own emblem: a plain background goes, details inside stay or go as asked, and only real pictures reach the badge", async () => {
  const E = await import("../js/emblem.js"), w = 40, h = 40, px = new Uint8ClampedArray(w * h * 4).fill(255), dot = (x, y, c) => px.set([...c, 255], (y * w + x) * 4);
  for (let y = 8; y < 32; y++) for (let x = 8; x < 32; x++) if (!(x > 16 && x < 23 && y > 16 && y < 23)) dot(x, y, [10, 10, 10]);
  const bg = E.backdrop(px, w, h), at = (x, y) => y * w + x; assert.equal(bg.kind, "plain"); const a = E.cut(px, w, h, bg, false), b = E.cut(px, w, h, bg, true);
  assert.deepEqual([a[at(1, 1)], a[at(10, 10)], a[at(20, 20)]], [0, 255, 255]); assert.deepEqual([b[at(1, 1)], b[at(10, 10)], b[at(20, 20)]], [0, 255, 0]); assert.ok(E.single(px, a));
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) dot(x, y, [x * 6, y * 6, (x * y) % 255]); assert.equal(E.backdrop(px, w, h).kind, "picture");
  const img = "data:image/png;base64,AAAA"; assert.ok(Bd.badge({ icon: "own", img, how: "one" }).includes(img)); assert.ok(!Bd.badge({ icon: "own", img: `${img}"><script>` }).includes("script")); assert.ok(!Bd.badge({ icon: "sword", img }).includes(img));
});
