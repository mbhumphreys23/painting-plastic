// Your own picture as an army's emblem. It's cut out, shrunk and kept inside the badge, so it syncs and backs up with the army.
import { openPhoto } from "./photo.js";

const WORK = 420, OUT = 224;
const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1];
/** What's behind the emblem: already see-through, one plain color, or a picture with no background to speak of. */
export function backdrop(px, w, h) {
  const at = []; for (let x = 0; x < w; x++) at.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) at.push(y * w, y * w + w - 1);
  if (at.filter((i) => px[i * 4 + 3] < 40).length > at.length * 0.5) return { kind: "clear" };
  const c = [0, 1, 2].map((k) => mid(at.map((i) => px[i * 4 + k]))), near = at.filter((i) => Math.hypot(px[i * 4] - c[0], px[i * 4 + 1] - c[1], px[i * 4 + 2] - c[2]) < 42).length;
  return near > at.length * 0.8 ? { kind: "plain", c } : { kind: "picture" };
}
/** How solid each dot is, 0 to 255. `holes` also clears the background color inside the emblem, such as the eyes of a black skull. */
export function cut(px, w, h, bg, holes) {
  const n = w * h, out = new Uint8ClampedArray(n); if (bg.kind !== "plain") { for (let i = 0; i < n; i++) out[i] = px[i * 4 + 3]; return out; }
  const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = Math.hypot(px[i * 4] - bg.c[0], px[i * 4 + 1] - bg.c[1], px[i * 4 + 2] - bg.c[2]);
  const far = Float32Array.from(d).sort()[Math.floor(n * 0.98)] || 1, soft = (i) => 255 * Math.min(1, Math.max(0, (d[i] / far - 0.12) / 0.5));
  if (holes) { for (let i = 0; i < n; i++) out[i] = soft(i); return out; }
  out.fill(255); const q = [], lim = Math.max(26, far * 0.16), see = (i) => { if (out[i] === 255 && d[i] < lim) { out[i] = 0; q.push(i); } };
  for (let x = 0; x < w; x++) { see(x); see((h - 1) * w + x); } for (let y = 0; y < h; y++) { see(y * w); see(y * w + w - 1); }
  while (q.length) { const i = q.pop(), x = i % w; if (x) see(i - 1); if (x < w - 1) see(i + 1); if (i >= w) see(i - w); if (i < n - w) see(i + w); }
  return out;
}
/** Whether it's drawn in a single color, more or less, so it can take a paint's color. */
export function single(px, a) { let n = 0, s = 0; for (let i = 0; i < a.length; i++) if (a[i] > 200) { n++; if (Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) - Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) > 46) s++; } return s < n * 0.12; }
const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const small = (c) => { const u = c.toDataURL("image/webp", 0.86); return u.startsWith("data:image/webp") ? u : c.toDataURL("image/png"); };
export const safe = (u) => typeof u === "string" && /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(u);
const image = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("That picture couldn't be opened. Try a PNG or JPG.")); i.src = u; });

/** The chosen file, small, with any see-through parts kept. */
export async function read(file) {
  let im; if (/svg/.test(file.type)) { const u = URL.createObjectURL(file); try { im = await image(u); } finally { URL.revokeObjectURL(u); } } else im = await openPhoto(file, WORK, true);
  const W = im.naturalWidth || im.width || 1, H = im.naturalHeight || im.height || 1, k = WORK / Math.max(W, H), c = canvas(W * k, H * k), x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, c.width, c.height); return small(c);
}
/** Turns the small original into what the badge draws. `how`: "one" color, "full" color, or "fill" the whole badge. */
export async function shape(src, how = "") {
  const im = await image(src), c = canvas(im.width, im.height), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0);
  const w = c.width, h = c.height, d = x.getImageData(0, 0, w, h), px = d.data, bg = backdrop(px, w, h), flat = cut(px, w, h, bg, false); how ||= bg.kind === "picture" ? "fill" : single(px, flat) ? "one" : "full";
  if (how === "fill") { const k = OUT * 1.2 / Math.min(w, h), o = canvas(Math.min(w * k, OUT * 2), Math.min(h * k, OUT * 2)); o.getContext("2d").drawImage(c, (o.width - w * k) / 2, (o.height - h * k) / 2, w * k, h * k); return { how, img: small(o) }; }
  const a = how === "one" ? cut(px, w, h, bg, true) : flat; let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < a.length; i++) { px[i * 4 + 3] = a[i]; if (how === "one") px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 255; if (a[i] > 40) { const X = i % w, Y = (i / w) | 0; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } }
  if (x1 < x0) throw new Error("There's nothing to cut out in that picture."); x.putImageData(d, 0, 0);
  const W = x1 - x0 + 1, H = y1 - y0 + 1, k = OUT / Math.max(W, H), o = canvas(OUT, OUT), y = o.getContext("2d"); y.imageSmoothingQuality = "high"; y.drawImage(c, x0, y0, W, H, (OUT - W * k) / 2, (OUT - H * k) / 2, W * k, H * k); return { how, img: small(o) };
}
