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
export const codeIn = (text) => /#\/r\/(1[\w-]{20,})/.exec(text || "")?.[1] || "";

// ---------- the recipe book ----------
// Recipes people send in are issues on the app's public repo. One shows here once its owner gives it the "recipe" label.
export const submitURL = (name, link) => `https://github.com/${REPO}/issues/new?${new URLSearchParams({ title: `Recipe: ${name || "Untitled"}`, body: `${link}\n\nAnything worth adding? A photo of the finished model is welcome.` })}`;
let sent = null;
export async function community() {
  if (sent) return sent;
  const r = await fetch(`https://api.github.com/repos/${REPO}/issues?labels=recipe&state=all&per_page=100`, { headers: { Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error("offline");
  const out = [];
  for (const x of await r.json()) { const code = codeIn(x.body); if (!code || x.pull_request) continue; try { out.push({ ...(await unpack(code)), code, by: str(x.user?.login, 40) }); } catch { /* a broken link in an issue is just left out */ } }
  return (sent = out);
}
