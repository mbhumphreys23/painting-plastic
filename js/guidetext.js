// Reads the words of a painting guide and picks out the paints it names. No screen code, so it can be tested alone.
const norm = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f'’`]/g, "").toLowerCase();
const words = (s) => [...s.matchAll(/[\p{L}\p{N}\p{M}'’`]+/gu)].map((m) => ({ w: norm(m[0]), raw: m[0], at: m.index, end: m.index + m[0].length })).filter((t) => t.w);

// Names made only of these words ("Dark Red", "Gold") also turn up in ordinary sentences, so they need more proof.
const PLAIN = new Set("a the of and to with air wash ink glaze shade tone base layer primer varnish spray medium retarder thinner clear flat gloss satin matt matte metal metallic green blue grey gray brown red yellow orange purple black white pink violet magenta cyan turquoise tan beige ivory khaki ochre gold golden silver bronze copper brass steel iron gunmetal chrome aluminium aluminum flesh skin leather bone wood sand stone earth dirt rust mud dust fire ice smoke hide fur blood shadow light dark deep pale bright warm cold cool burnt old pure heavy medium intermediate fluorescent transparent pastel royal forest sky desert night ocean sepia scarlet crimson emerald jade ruby lime plum salmon canvas cork concrete stencil pearl lavender lilac mahogany terracotta drab olive uniform camouflage camo basic neutral dead dirty true magic space dragon wolf fluor oxide rose graphite".split(" "));
const BRANDS = { citadel: /\b(citadel|games workshop|gw)\b/i, armypainter: /\b(army ?painter|warpaints?|speed ?paints?)\b/i, vallejo: /\b(vallejo|model colou?r|game colou?r|model air|game air|xpress colou?r|vmc|vgc|vma|vga)\b/i, proacryl: /\b(pro ?acryl|monument hobbies)\b/i, twothincoats: /\b(two thin coats|ttc|duncan rhodes)\b/i, ak: /\b(ak interactive|ak|3rd gen|3gen)\b/i, p3: /\b(p3|privateer press)\b/i };
const ROLE = [["Edge highlight", /\bedge(d|s)?\b(?! of)|\bedge[- ]?highlight/g], ["Drybrush", /\bdry[- ]?brush\w*/g], ["Primer", /\b(prim(e|ed|er|ing)|undercoat\w*)\b/g], ["Varnish", /\bvarnish\w*/g], ["Wash", /\b(wash(es|ed|ing)?|shad(e|es|ed|ing)|recess\w*|pin ?wash)\b/g], ["Glaze", /\bglaz\w+/g], ["Highlight", /(?<!edge[- ]?)\bhighlight\w*/g], ["Contrast", /\bcontrast\b/g], ["Layer", /\b(layer\w*|mid ?tone)\b/g], ["Base", /\b(base ?coat\w*|basecoat\w*|base)\b/g], ["Weathering", /\b(weather\w*|spong\w+|stippl\w+)\b/g], ["Detail", /\b(details?|dot|spot|pick out)\b/g]];
const HOLLOW = /^(the )?((paints?|colou?rs?)( (used|list|needed|required|i used|you.ll need))*|materials?|supplies|tools|you.?ll need|what you.?ll need|shopping list|paint list|share|menu|home|comments?|introduction)$/i;

function lastRole(s) {
  let best = "", at = -1;
  for (const [role, re] of ROLE) for (const m of s.toLowerCase().matchAll(re)) if (m.index > at || (m.index === at && !best)) { at = m.index; best = role; }
  return best;
}
const firstRole = (s) => { let best = "", at = 1e9; for (const [role, re] of ROLE) for (const m of s.toLowerCase().matchAll(re)) if (m.index < at) { at = m.index; best = role; } return best; };

let index = null, indexOf = null;
function build(all) {
  if (indexOf === all.length && index?.last === all.at(-1)) return index;
  index = new Map(); indexOf = all.length; index.last = all.at(-1);
  const names = new Map();
  const put = (label, p) => { const t = words(label).map((x) => x.w); if (!t.length) return; const k = t.join(" "); if (!names.has(k)) names.set(k, { t, ps: [] }); names.get(k).ps.push(p); };
  for (const p of all) { put(p.n, p); if (p.c && p.c.replace(/\D/g, "").length > 3) put(p.c, p); }
  for (const e of names.values()) { const k = e.t[0]; index.has(k) ? index.get(k).push(e) : index.set(k, [e]); }
  for (const l of index.values()) l.sort((a, b) => b.t.length - a.t.length);
  return index;
}

/** Paints named in `text`, in reading order: [{ p, opts, part, role }]. `opts` are other paints with the same name. */
export function findPaints(text, all, { owns = () => false, roleFor = () => "Base" } = {}) {
  const ix = build(all), out = [], seen = new Set();
  const docBrands = Object.fromEntries(Object.entries(BRANDS).map(([k, re]) => [k, [...text.matchAll(new RegExp(re.source, "gi"))].length]));
  const most = Math.max(...Object.values(docBrands));
  let part = "", near = null;
  for (const line of text.split(/\r?\n/)) {
    const toks = words(line), here = Object.keys(BRANDS).filter((k) => BRANDS[k].test(line)), hits = [];
    if (!toks.length) continue;
    for (let i = 0; i < toks.length; i++) {
      const e = (ix.get(toks[i].w) || []).find((c) => c.t.every((w, j) => toks[i + j]?.w === w) && believable(c, toks.slice(i, i + c.t.length), here, toks.length));
      if (e) { hits.push({ e, a: toks[i].at, b: toks[i + e.t.length - 1].end }); i += e.t.length - 1; }
    }
    if (!hits.length) {
      const t = line.trim().replace(/^[#*\-•\d.)\s]+/, "").replace(/[:：*#\s]+$/, "");
      if (here.length && toks.length < 6) near = here[0]; // a heading such as "Citadel paints"
      else if (t && toks.length <= 5 && t.length <= 40 && !/[.!?@/]/.test(t)) part = HOLLOW.test(t) ? "" : t[0].toUpperCase() + t.slice(1);
      continue;
    }
    const lead = line.slice(0, hits[0].a).match(/^[\s*\-•\d.)]*([\p{L}][\p{L} &'’-]{1,28}?)\s*[:：–—]/u);
    if (lead && !lastRole(lead[1]) && !HOLLOW.test(lead[1].trim()) && !Object.values(BRANDS).some((re) => re.test(lead[1]))) part = lead[1][0].toUpperCase() + lead[1].slice(1);
    hits.forEach((h, i) => {
      const before = line.slice(i ? hits[i - 1].b : 0, h.a), after = line.slice(h.b, hits[i + 1]?.a ?? line.length);
      const around = before.slice(-40) + " " + after.slice(0, 40);
      const score = (p) => {
        let s = 0;
        if (p.bk && BRANDS[p.bk]?.test(around)) s += 12; else if (here.includes(p.bk)) s += 8; else if (p.bk && p.bk === near) s += 6;
        if (most && docBrands[p.bk] === most) s += 4;
        if (p.r && norm(around).includes(norm(p.r))) s += 5;
        if (/\bspray|\bprim/i.test(around) && ["spray", "primer"].includes(p.t)) s += 5;
        if (/\bair\b|airbrush/i.test(around) && p.t === "air") s += 5;
        if (owns(p)) s += 3;
        if (/\(older\)$/.test(p.r || "")) s -= owns(p) ? 0 : 3;
        if (["air", "spray", "primer", "dry"].includes(p.t)) s -= 2;
        return s;
      };
      const opts = [...new Set(h.e.ps)].map((p) => [score(p), p]).sort((a, b) => b[0] - a[0]).map((x) => x[1]), p = opts[0];
      const tail = after.match(/^[\s,(:–—-]*((?:[\p{L}'’-]+\s*){1,3})/u)?.[1] || "";
      const role = lastRole(before.split(/[.;]/).at(-1)) || (/^\s*[(:–—-]/.test(after) || /^\s*(wash|shade|base ?coat|highlight|dry ?brush|glaze)/i.test(after) ? firstRole(tail) : "") || roleFor(p.t);
      const key = `${part}|${p.id}`;
      if (seen.has(key)) return;
      seen.add(key); out.push({ p, opts, part, role });
    });
  }
  return out;
}

function believable(c, got, brandsHere, len) {
  if (/^\d/.test(c.t[0]) && c.t.every((w) => /\d/.test(w))) return true; // a paint number like 70.950
  if (!c.t.every((w) => PLAIN.has(w))) return c.t.length > 1 || /^[A-Z]/.test(got[0].raw) || len < 5;
  const caps = got.every((g) => /^[A-Z]/.test(g.raw)), brand = c.ps.some((p) => brandsHere.includes(p.bk));
  return c.t.length > 1 ? caps || brand : caps && brand;
}

export function cleanLink(s) {
  let t = String(s || "").trim(); if (!t) return "";
  if (!/^[a-z][a-z\d+.-]*:/i.test(t)) t = "https://" + t;
  try { const u = new URL(t); return /^https?:$/.test(u.protocol) && u.hostname.includes(".") ? u.href : ""; } catch { return ""; }
}
export const siteOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
export function titleFrom(u) {
  try {
    const s = new URL(u).pathname.split("/").filter(Boolean).map(decodeURIComponent).filter((x) => /[a-z]{2,}[-_][a-z]/i.test(x)).pop() || "";
    const t = s.replace(/\.\w{2,5}$/, "").replace(/[-_]+/g, " ").replace(/\s+\d{5,}$/, "").trim();
    return t ? t[0].toUpperCase() + t.slice(1, 90) : "";
  } catch { return ""; }
}
/** "10 Intercessors", "3x Outriders", "Captain x1" -> [{ name, n }] */
export function readModels(text) {
  return text.split(/\r?\n/).map((l) => l.replace(/^[\s*•\-–]+/, "").replace(/\s*[\[(]\s*\d+\s*(pts?|points)\s*[\])]/i, "").trim()).filter(Boolean).map((l) => {
    const a = l.match(/^(\d{1,3})\s*[x×]?\s+(.+)$/i) || l.match(/^(\d{1,3})[x×]\s*(.+)$/i), b = !a && l.match(/^(.+?)\s*(?:[x×]\s*(\d{1,3})|\((\d{1,3})\))$/i);
    const n = +(a?.[1] || b?.[2] || b?.[3] || 1), name = (a?.[2] || b?.[1] || l).trim().slice(0, 80);
    return { name, n: Math.min(500, Math.max(1, n)) };
  }).filter((x) => /[\p{L}]/u.test(x.name));
}
