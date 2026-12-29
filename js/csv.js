// Reads a paint list exported from another app and pairs each line with a paint in the catalog.
const flat = (s) => String(s ?? "").normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/colour/g, "color").replace(/\bgray/g, "grey");
const stem = (w) => (w.length > 3 && w.endsWith("es") && /(sh|ch|ss)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
const words = (s) => flat(s).split(/[^a-z0-9]+/).filter(Boolean).map(stem);
const key = (s) => words(s).join("");
const code = (s) => flat(s).replace(/[^a-z0-9]/g, "");

// ---------- reading the file ----------
export function decode(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0x50 && b[1] === 0x4b) throw new Error("That's a spreadsheet file. Save it as CSV first, then choose the CSV.");
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("windows-1252").decode(b); }
}
function split(text, sep) {
  const out = []; let row = [], cell = "", quoted = false;
  const endRow = () => { row.push(cell.trim()); if (row.some(Boolean)) out.push(row); row = []; cell = ""; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === sep) { row.push(cell.trim()); cell = ""; }
    else if (c === "\n" || c === "\r") endRow();
    else cell += c;
  }
  endRow();
  return out;
}
export function parseCSV(text) {
  text = text.replace(/^\uFEFF/, "");
  const said = text.match(/^sep=(.)\r?\n/i);
  if (said) return split(text.slice(said[0].length), said[1]);
  const first = text.split(/\r?\n/).find((l) => l.trim()) || "";
  const sep = [",", ";", "\t", "|"].map((s) => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  return split(text, sep);
}

const HEADS = {
  name: ["paint name", "color name", "name", "paint", "title", "product name", "product", "color"],
  brand: ["brand", "manufacturer", "maker", "company", "brand name"],
  range: ["range", "paint class", "class", "line", "product line", "paint range", "set", "series", "category", "type", "paint type"],
  code: ["sku", "code", "product code", "paint code", "number", "item number", "ref", "reference"],
  own: ["owned", "own", "have", "in collection", "count", "quantity", "qty", "amount", "stock", "inventory"],
  wish: ["wishlist", "wish list", "wish", "wanted", "want", "to buy", "shopping list"],
  low: ["running low", "low", "low stock", "restock"],
  status: ["status", "state", "list", "collection"],
  opened: ["opened", "date opened", "opened on"],
  note: ["notes", "note", "comment", "comments"],
  hex: ["hex", "hex code", "hex color", "color hex", "rgb hex", "color", "color code"],
};
const isHex = (s) => /^#?[0-9a-f]{6}$/i.test(s || "");
const no = (s) => /^(0+(\.0+)?|no|n|false|none|-|)$/i.test(s.trim());

// Rows become { name, brand, range, code, hex, note, count, own, wish, low }.
export function readRows(text) {
  const table = parseCSV(text), top = (table[0] || []).map((h) => flat(h).replace(/[^a-z0-9]+/g, " ").trim()), col = {}, used = new Set();
  for (const [k, names] of Object.entries(HEADS)) for (const n of names) {
    const i = top.findIndex((h, j) => h === n && !used.has(j));
    if (i < 0 || (k === "hex" && !table.slice(1).some((r) => isHex(r[i]))) || (k === "name" && n === "color" && table.slice(1).some((r) => isHex(r[i])))) continue;
    col[k] = i; used.add(i); break;
  }
  if (col.name == null) throw new Error("No column of paint names was found. The first line of the file should name its columns, like Brand and Paint Name.");
  const body = table.slice(1).filter((r) => r[col.name]), get = (r, k) => (col[k] == null ? "" : r[col[k]] || "");
  const ownFilled = body.some((r) => !no(get(r, "own")));
  return body.map((r) => {
    const st = get(r, "status"), hex = get(r, "hex"), wish = col.wish != null && !no(get(r, "wish")) || /wish|want|to buy/i.test(st);
    const low = col.low != null && !no(get(r, "low")) || /\blow\b|restock/i.test(st), out = /not owned|don.?t (own|have)|used up|empty/i.test(st);
    const own = low || (col.own != null && (ownFilled || get(r, "own")) ? !no(get(r, "own")) : !wish && !out && !(col.status != null && st && no(st)));
    return { name: get(r, "name"), brand: get(r, "brand"), range: get(r, "range"), code: get(r, "code"), note: get(r, "note").replace(/^'(?=[=+@-])/, ""), opened: /^\d{4}-\d\d-\d\d$/.test(get(r, "opened")) ? get(r, "opened") : "", hex: isHex(hex) ? "#" + hex.replace("#", "").toUpperCase() : "", count: Math.floor(Number(get(r, "own"))) || 1, own, wish: wish && !own, low };
  });
}

// ---------- pairing with the catalog ----------
const BRANDS = [["citadel", /citadel|games workshop|warhammer|^gw$/], ["armypainter", /army painter|warpaint|speedpaint/], ["vallejo", /vallejo/], ["proacryl", /pro ?acryl|monument/], ["twothincoats", /two thin coats|duncan rhodes|^ttc$/], ["ak", /^ak\b/], ["scale75", /scale ?(75|color)/], ["reaper", /reaper/], ["greenstuff", /green stuff/], ["turbodork", /turbo ?dork/], ["kimera", /kimera/], ["warcolours", /warcolou?rs/], ["foundry", /foundry/], ["coatdarms", /coat d ?arms/], ["tamiya", /tamiya/], ["ammo", /\bammo\b|\bmig\b/], ["p3", /\bp3\b|privateer/]];
export const brandKey = (s) => BRANDS.find(([, re]) => re.test(flat(s).replace(/[^a-z0-9]+/g, " ").trim()))?.[0];
// The Army Painter reuses names across ranges, and the product code says which range it is.
const CODES = [[/^wp1\d{3}/, "Warpaints"], [/^wp2\d{3}/, "Speedpaint"], [/^wp3\d{3}/, "Warpaints Fanatic"], [/^aw\d/, "Warpaints Air"]];
const TYPE_WORDS = { base: "base", layer: "layer", wash: "wash shade", contrast: "contrast", dry: "dry", metallic: "metallic metal", ink: "ink", air: "air airbrush", technical: "technical effect", primer: "primer", spray: "spray" };
const EVERYDAY = ["base", "layer", "standard", "metallic", "contrast", "wash"];
const older = (p) => /\(older\)/.test(p.r);

const pairs = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; };
function alike(a, b) {
  if (a.length < 4 || b.length < 4) return 0;
  const A = pairs(a), B = pairs(b); let n = 0;
  for (const [g, c] of A) n += Math.min(c, B.get(g) || 0);
  return (2 * n) / (a.length + b.length - 2);
}

// Returns each row with how sure the match is: "sure" (p), "check" (p is the best guess of opts), or "none".
export function matchRows(rows, items) {
  const pools = new Map();
  const pool = (bk, brand) => {
    const id = bk || (brand ? "b:" + key(brand) : "all");
    if (!pools.has(id)) {
      const ps = items.filter((p) => (bk ? p.bk === bk || (!p.bk && brandKey(p.b) === bk) : !brand || key(p.b) === key(brand))), names = new Map(), codes = new Map();
      for (const p of ps) { const k = key(p.n); names.has(k) ? names.get(k).push(p) : names.set(k, [p]); if (p.c) codes.set(code(p.c), [...(codes.get(code(p.c)) || []), p]); }
      pools.set(id, { names, codes, ranges: [...new Set(ps.map((p) => p.r).filter(Boolean))].map((r) => [r, words(r.replace(/\(older\)/, ""))]) });
    }
    return pools.get(id);
  };
  return rows.map((row) => {
    const bk = brandKey(row.brand), P = pool(bk, bk ? "" : row.brand), c = code(row.code);
    const paren = row.name.match(/\(([^)]*)\)/)?.[1] || "", byCode = bk === "armypainter" ? CODES.find(([re]) => re.test(c))?.[1] || "" : "";
    const hint = new Set(words(`${row.brand} ${row.range} ${paren} ${byCode}`));
    const said = P.ranges.filter(([, w]) => w.length && w.every((x) => hint.has(x))), most = Math.max(0, ...said.map((x) => x[1].length)), ranges = new Set(said.filter((x) => x[1].length === most).map((x) => x[0]));

    const k = key(row.name), bare = key(row.name.replace(/\([^)]*\)/g, ""));
    let found = P.names.get(k) || P.names.get(bare) || [], loose = false;
    const coded = (bk && c && P.codes.get(c)) || [];
    if (coded.length) {
      const both = coded.filter((p) => found.includes(p));
      if (both.length) found = both; else { loose = !coded.some((p) => alike(key(p.n), bare) > 0.6); found = [...coded, ...found]; }
    }
    if (!found.length) {
      loose = true;
      found = [...P.names].map(([n, ps]) => [alike(n, bare), ps]).filter((x) => x[0] >= 0.75).sort((a, b) => b[0] - a[0]).slice(0, 4).flatMap((x) => x[1]);
    }
    if (!found.length) return { row, state: "none", opts: [] };

    let best = found;
    const narrow = (f) => { const n = best.filter(f); if (n.length) best = n; };
    if (ranges.size) { if (found.some((p) => ranges.has(p.r))) narrow((p) => ranges.has(p.r)); else if (!coded.length) loose = true; }
    if (best.length > 1) narrow((p) => (TYPE_WORDS[p.t] || "").split(" ").some((w) => w && hint.has(w)));
    if (best.length === 1 && !loose) return { row, state: "sure", p: best[0], opts: found };
    const rank = (p) => (best.includes(p) ? 0 : 100) + (older(p) ? 10 : 0) + (EVERYDAY.includes(p.t) ? EVERYDAY.indexOf(p.t) : 9);
    const opts = loose ? [...new Set([...best, ...found])] : [...found].sort((a, b) => rank(a) - rank(b));
    return { row, state: "check", p: opts[0], opts };
  });
}
export const typeFor = (row) => { const w = new Set(words(`${row.range} ${row.name}`)); return Object.entries(TYPE_WORDS).find(([, l]) => l.split(" ").some((x) => w.has(x)))?.[0] || "standard"; };
