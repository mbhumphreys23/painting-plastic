// Pictures to share: the drawing helpers behind the army, test model and year cards.
import { $ } from "./ui.js";

const css = (k) => getComputedStyle(document.documentElement).getPropertyValue(k).trim();
export const col = (k) => css("--" + k);
export const big = (n) => `${css("--dw")} ${Math.round(n * css("--k"))}px ${css("--disp")}`;
export const txt = (n, w = 500) => `${w} ${n}px "Sofia Semi"`;
const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
export const image = load;
let strokes = null;

/** A canvas in the app's colors, with its fonts and brush strokes ready. */
export async function sheet(w, h) {
  await Promise.all([document.fonts.load(big(60)), document.fonts.load(txt(30)), document.fonts.load(txt(30, 650))]);
  strokes ||= await Promise.all([0, 1, 2].map((i) => load(`look/stroke${i}.webp`)));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); x.fillStyle = col("ground"); x.fillRect(0, 0, w, h); x.textBaseline = "alphabetic";
  return { c, x };
}
/** One dry-brushed stroke of color. */
export function dab(x, h, X, Y, W, H, i = 0) {
  const s = strokes?.[i % 3]; if (!s) { x.fillStyle = h; x.fillRect(X, Y, W, H); return; }
  const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(W)); c.height = Math.max(1, Math.round(H));
  const y = c.getContext("2d"); y.drawImage(s, 0, 0, c.width, c.height); y.globalCompositeOperation = "source-in"; y.fillStyle = h; y.fillRect(0, 0, c.width, c.height); x.drawImage(c, X, Y);
}
export const strip = (x, hs, X, Y, W, H) => { const w = W / hs.length; hs.forEach((h, i) => dab(x, h, X + i * w - 6, Y, w + 14, H, i)); };
export function fit(x, t, w) { if (x.measureText(t).width <= w) return t; while (t && x.measureText(t + "…").width > w) t = t.slice(0, -1); return t.trimEnd() + "…"; }
/** Writes text over as many lines as it takes (up to `max`) and returns where the next line would go. */
export function lines(x, t, X, Y, w, lh, max = 3) {
  const out = []; let l = "";
  for (const word of String(t).split(/\s+/)) { if (l && x.measureText(`${l} ${word}`).width > w) { out.push(l); l = word; } else l = l ? `${l} ${word}` : word; }
  out.push(l); out.slice(0, max).forEach((s, i) => x.fillText(fit(x, s, w), X, Y + i * lh));
  return Y + Math.min(max, out.length) * lh;
}
/** Fills a box with a picture, cropping what doesn't fit. */
export function cover(x, im, X, Y, W, H) { const k = Math.max(W / im.width, H / im.height), w = im.width * k, h = im.height * k; x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.drawImage(im, X + (W - w) / 2, Y + (H - h) / 2, w, h); x.restore(); }
export const png = (c) => new Promise((ok) => c.toBlob(ok, "image/png"));
export const file = (name) => `${(name || "painting-plastic").replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "").toLowerCase()}.png`;
export { $ };
