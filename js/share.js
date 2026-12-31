// Recipes as links: the whole recipe travels inside the address, so nothing is stored anywhere.
import { TYPES } from "./catalog.js";

const REPO = "mbhumphreys23/painting-plastic";
const b64 = (u) => { let s = ""; for (const x of u) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const un64 = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const LIMIT = 200000; // no real recipe unpacks to more than this
async function through(bytes, stream, cap) {
  const r = new Blob([bytes]).stream().pipeThrough(stream).getReader(), out = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (cap && n > cap) { r.cancel(); throw new Error("too big"); } out.push(value); }
  return new Uint8Array(await new Blob(out).arrayBuffer());
}
/** `paint` looks a paint up. Your own paints aren't in anyone else's catalog, so their name and color go along. */
export async function pack(r, paint) {
  const own = {};
  const j = { n: r.name, k: r.kit || undefined, x: r.notes || undefined, u: r.url || undefined, s: r.sections.filter((s) => s.steps.length).map((s) => [s.name, s.steps.map((st) => { if (st.p.startsWith("my-")) { const p = paint(st.p); own[st.p] = [p.n, p.b, p.h, p.t]; } return [st.p, st.role, ...(st.note ? [st.note] : [])]; })]), ...(Object.keys(own).length ? { o: own } : {}) };
  return "1" + b64(await through(new TextEncoder().encode(JSON.stringify(j)), new CompressionStream("deflate-raw")));
}
const str = (v, n) => String(v ?? "").slice(0, n);
/** Reads a link someone sent. Anything unexpected in it is dropped. */
export async function unpack(t) {
  let j;
  try { if (t[0] !== "1") throw 0; j = JSON.parse(new TextDecoder().decode(await through(un64(t.slice(1)), new DecompressionStream("deflate-raw"), LIMIT))); } catch { throw new Error("This recipe link is incomplete. Ask for it again, and copy the whole link."); }
  return tidyRecipe(j);
}
export function tidyRecipe(j) {
  const own = {};
  for (const [id, o] of Object.entries(j.o || {}).slice(0, 60)) if (/^my-\w{4,40}$/.test(id) && Array.isArray(o)) own[id] = { id, n: str(o[0], 80) || "Paint", b: str(o[1], 60), r: "", h: /^#[0-9a-f]{6}$/i.test(o[2]) ? o[2] : "#808080", t: TYPES[o[3]] ? o[3] : "standard", pot: "dropper" };
  const sections = (Array.isArray(j.s) ? j.s : []).slice(0, 40).map((s) => ({ name: str(s?.[0], 40), steps: (Array.isArray(s?.[1]) ? s[1] : []).slice(0, 60).filter((x) => /^[a-z0-9]{2}-[\w-]{1,80}$/i.test(x?.[0])).map((x) => ({ p: x[0], role: str(x[1], 24) || "Base", ...(x[2] ? { note: str(x[2], 200) } : {}) })) })).filter((s) => s.steps.length);
  if (!sections.length) throw new Error("There are no paints in this recipe link.");
  return { name: str(j.n, 80), kit: str(j.k, 80), notes: str(j.x, 4000), url: /^https?:\/\//.test(j.u || "") ? str(j.u, 500) : "", sections, own };
}
export const linkFor = (code) => `${location.origin}${location.pathname}#/r/${code}`;

// ---------- the recipe book ----------
// Recipes people send in go through a Google Form. pipeline/inbox.mjs checks them, and the good ones land in catalog/community.json.
export const FORM = { id: "1FAIpQLScwNAvBn9c8pAcThOY3dj4zbKEyUIeM2Bi8fJ5c8a12rc6DeQ", recipe: "entry.355705871", by: "entry.236767790" };
const line = (v, n) => str(v, n).replace(/\s+/g, " ").trim();
/** The recipe as plain text, so people can see what they're sending. `fromText` reads it back. */
export function toText(r, paint) {
  const parts = r.sections.filter((s) => s.steps.length).map((s) => [`# ${line(s.name, 40) || "Paints"}`, ...s.steps.map((st) => `${line(st.role, 24).replace(/:/g, "") || "Base"}: ${line(paint(st.p).n, 80)} [${st.p}]${st.note ? ` - ${line(st.note, 200)}` : ""}`)].join("\n"));
  return [`Name: ${line(r.name, 80)}`, ...(r.kit ? [`For: ${line(r.kit, 80)}`] : []), "", parts.join("\n\n"), ...(r.notes?.trim() ? ["", "Notes:", str(r.notes, 4000).trim()] : [])].join("\n");
}
export function fromText(text) {
  const j = { n: "", k: "", x: "", s: [] }, rows = String(text ?? "").slice(0, 20000).split(/\r?\n/), odd = [];
  for (let i = 0; i < rows.length; i++) {
    const t = rows[i].trim(); let m;
    if (!t) continue;
    if (/^notes:/i.test(t)) { j.x = [t.slice(6), ...rows.slice(i + 1)].join("\n").trim(); break; }
    if ((m = /^#\s*(.*)$/.exec(t))) j.s.push([m[1], []]);
    else if ((m = /^([^:]{1,24}):.*?\[([a-z0-9]{2}-[\w-]{1,80})\](?:\s*-\s*(.*))?$/i.exec(t))) { if (!j.s.length) j.s.push(["Paints", []]); j.s.at(-1)[1].push([m[2], m[1].trim(), ...(m[3] ? [m[3]] : [])]); }
    else if (!j.s.length && (m = /^name:\s*(.*)$/i.exec(t))) j.n = m[1];
    else if (!j.s.length && (m = /^for:\s*(.*)$/i.exec(t))) j.k = m[1];
    else odd.push(t);
  }
  return { j, odd };
}
const LINK = /https?:|www\.|\b[\w-]+\.(?:com|net|org|io|co|gg|me|ly|shop|store|xyz|info|app|dev|ru|uk|de|tv)\b|\S@\S+\.\S/i;
/** What stops a recipe going in the book, in words for the person sending it. `known` says whether a paint is in the catalog. */
export function problems(r, known) {
  const steps = r.sections.flatMap((s) => s.steps), out = [];
  if (!/\p{L}.*\p{L}/su.test(r.name || "")) out.push("Give the recipe a name first.");
  if (new Set(steps.map((s) => s.p)).size < 2) out.push("A recipe needs at least two different paints.");
  if (steps.some((s) => !known(s.p))) out.push("The recipe book only takes paints from the catalog, not ones you added yourself.");
  if ([r.name, r.kit, r.notes, r.by, ...r.sections.map((s) => s.name), ...steps.flatMap((s) => [s.role, s.note])].some((t) => LINK.test(t || ""))) out.push("Take out any web or email addresses first.");
  return out;
}
/** Two recipes with the same paints used the same way, in the same order, are the same recipe. */
export const sameAs = (r) => r.sections.flatMap((s) => s.steps.map((x) => `${x.p}/${x.role.toLowerCase()}`)).join(" ");
export const submitURL = (text) => `https://docs.google.com/forms/d/e/${FORM.id}/viewform?${new URLSearchParams({ usp: "pp_url", [FORM.recipe]: text })}`;

// ---------- test models as links ----------
/** `t` is a test model. Paints of your own go as plain colors, since nobody else has them. */
export async function packTest(t, paint) {
  const own = {}, j = { f: t.fig, n: t.name || undefined, m: t.primer, v: t.varnish || undefined, r: t.rim, g: t.ground, w: t.wear && Object.keys(t.wear), p: {} };
  for (const [k, s] of Object.entries(t.parts)) { j.p[k] = [s.b || 0, s.s || 0, s.h || 0]; for (const id of j.p[k]) if (String(id).startsWith("my-")) { const p = paint(id); own[id] = [p.n, p.b, p.h, p.t]; } }
  if (String(t.rim || "").startsWith("my-")) { const p = paint(t.rim); own[t.rim] = [p.n, p.b, p.h, p.t]; }
  if (Object.keys(own).length) j.o = own;
  return "1" + b64(await through(new TextEncoder().encode(JSON.stringify(j)), new CompressionStream("deflate-raw")));
}
/** Reads one back. `figures` says which figures and parts exist; anything else is dropped. */
export async function unpackTest(code, figures) {
  let j; const bad = () => new Error("This test model link is incomplete. Ask for it again, and copy the whole link.");
  try { if (code[0] !== "1") throw 0; j = JSON.parse(new TextDecoder().decode(await through(un64(code.slice(1)), new DecompressionStream("deflate-raw"), LIMIT))); } catch { throw bad(); }
  if (!j || !Object.hasOwn(figures, j.f)) throw bad();
  const ok = (id) => typeof id === "string" && /^[a-z0-9]{2}-[\w-]{1,80}$/i.test(id), own = {}, parts = {};
  for (const [id, o] of Object.entries(j.o || {}).slice(0, 40)) if (/^my-\w{4,40}$/.test(id) && Array.isArray(o)) own[id] = { id, n: str(o[0], 80) || "Paint", b: str(o[1], 60), r: "", h: /^#[0-9a-f]{6}$/i.test(o[2]) ? o[2] : "#808080", t: TYPES[o[3]] ? o[3] : "standard", pot: "dropper" };
  for (const [k] of figures[j.f].parts) { const s = j.p?.[k]; if (!Array.isArray(s)) continue; const x = {}; ["b", "s", "h"].forEach((r, i) => { if (ok(s[i])) x[r] = s[i]; }); if (Object.keys(x).length) parts[k] = x; }
  return { t: { fig: j.f, name: str(j.n, 80), primer: str(j.m, 12) || "grey", varnish: ["matte", "satin", "gloss"].includes(j.v) ? j.v : "", parts, ...(ok(j.r) ? { rim: j.r } : {}), ...(j.g >= 1 && j.g <= 6 ? { ground: Math.round(j.g) } : {}), ...(Array.isArray(j.w) ? { wear: Object.fromEntries(j.w.filter((x) => ["chips", "mud", "rust"].includes(x)).map((x) => [x, true])) } : {}) }, own };
}
export const testLink = (code) => `${location.origin}${location.pathname}#/t/${code}`;
