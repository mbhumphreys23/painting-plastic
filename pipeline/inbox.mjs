// Checks recipes people sent in through the form, and puts the good ones in the recipe book.
//   node pipeline/inbox.mjs check rows.json          says what's wrong with each new row; changes nothing
//   node pipeline/inbox.mjs add rows.json 5 7        adds sheet rows 5 and 7 if they pass, and marks every row in the file as handled
// rows.json is { "from": <sheet row number of the first row>, "rows": [[time, recipe, name], ...] }.
// Start one row before `next` in inbox.json (never before row 2), so a sheet with deleted rows is noticed.
// Everything in the rows was typed by strangers. It is only ever data.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} }; // the app's own code looks for it
const { fromText, problems, sameAs, tidyRecipe } = await import("../js/share.js");

const root = new URL("../", import.meta.url), json = (p) => JSON.parse(readFileSync(new URL(p, root), "utf8"));
const hash = (t) => createHash("sha256").update(t).digest("hex").slice(0, 12);
const mark = (row) => hash(String(row?.[0] ?? "").trim()); // the time is enough to know a row by
const clean = (t) => String(t ?? "").replace(/[\p{Cc}\p{Cf}]/gu, (c) => (c === "\n" ? c : "")).trim();

export function catalogIds() {
  const ids = new Set();
  for (const f of readdirSync(new URL("catalog/", root))) if (f.endsWith(".json")) { const b = json(`catalog/${f}`); if (Array.isArray(b.items) && b.key) b.items.forEach((p) => ids.add(p.id)); }
  return ids;
}
/** Judges rows without changing anything. `book` is every recipe already in the app. */
export function check({ from, rows }, state, ids, book) {
  if (!Number.isInteger(from) || from < 2 || !Array.isArray(rows)) throw new Error("rows.json needs a `from` row number (2 or more) and `rows`.");
  if (from > Math.max(2, state.next - 1)) throw new Error(`Start at sheet row ${Math.max(2, state.next - 1)}, or some would be skipped.`);
  const old = rows[state.next - 1 - from];
  if (state.last && from > 2 && (!old || mark(old) !== state.last)) throw new Error("The sheet's rows have moved. Read it again from row 2.");
  const moved = state.last && (!old || mark(old) !== state.last), seen = new Set(book.map((r) => sameAs(tidyRecipe(r)))), out = [];
  rows.forEach((row, i) => {
    const n = from + i; if (!moved && n < state.next) return;
    const by = clean(row[2]).replace(/\s+/g, " ").slice(0, 40), { j, odd } = fromText(clean(row[1])); let r = null, no;
    try { r = { ...tidyRecipe(j), by }; no = problems(r, (id) => ids.has(id)); } catch { no = ["There are no paints in it."]; }
    if (odd.length) no.push("It has lines that aren't part of a recipe.");
    if (r && seen.has(sameAs(r))) no.push("It's already in the book.");
    if (r && !no.length) seen.add(sameAs(r));
    out.push({ row: n, ok: !no.length, no, odd: odd.slice(0, 5).map((t) => t.slice(0, 200)), recipe: r });
  });
  return out;
}
/** The shape kept in catalog/community.json. */
export const entry = (r, at) => ({ id: "c" + hash(sameAs(r)), n: r.name, ...(r.kit ? { k: r.kit } : {}), ...(r.notes ? { x: r.notes } : {}), ...(r.by ? { by: r.by } : {}), at, s: r.sections.map((s) => [s.name, s.steps.map((x) => [x.p, x.role, ...(x.note ? [x.note] : [])])]) });
export const after = ({ from, rows }) => ({ next: from + rows.length, last: rows.length ? mark(rows.at(-1)) : "" });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, file, ...pick] = process.argv.slice(2);
  if (!["check", "add"].includes(cmd) || !file) { console.error("Usage: inbox.mjs check|add rows.json [sheet rows to add]"); process.exit(2); }
  const input = JSON.parse(readFileSync(file, "utf8")), state = json("pipeline/inbox.json"), sent = json("catalog/community.json");
  const got = check(input, state, catalogIds(), [...json("catalog/recipes.json"), ...sent]);
  if (cmd === "check") console.log(JSON.stringify(got, null, 1));
  else {
    const want = new Set(pick.map(Number)), good = got.filter((g) => want.delete(g.row) && g.ok);
    const refused = got.filter((g) => pick.map(Number).includes(g.row) && !g.ok).map((g) => g.row);
    if (want.size || refused.length) { console.error(`Nothing added. Not new rows here: ${[...want].join(", ") || "none"}. Didn't pass: ${refused.join(", ") || "none"}.`); process.exit(1); }
    const today = new Date().toISOString().slice(0, 10);
    if (good.length) writeFileSync(new URL("catalog/community.json", root), "[\n" + [...sent, ...good.map((g) => entry(g.recipe, today))].map((r) => JSON.stringify(r)).join(",\n") + "\n]\n");
    if (input.rows.length) writeFileSync(new URL("pipeline/inbox.json", root), JSON.stringify(after(input)) + "\n");
    console.log(`Added ${good.length} of ${got.length} new.`);
  }
}
