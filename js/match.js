// What a paint is like besides its color: how it dries, and how well it covers.
// The makers don't publish either in a form anyone can compare, so these are what each range is known for. Your own rating always wins.
import { family } from "./color.js";

export const COVERS = ["", "See-through", "Needs several coats", "Covers in two coats", "Covers in one coat"];
export const FINISHES = { matte: "Matte", satin: "Satin", gloss: "Gloss", metal: "Metallic" };
const SEE = ["wash", "contrast", "ink"];
const MATTE = /^(3rd Gen|Scalecolor|Fantasy & Games|Warfront|Artist|Acrylic Flat|Model Color|Game Color$|Model Air|Game Air|Panzer Aces|Squidmar|Colour Primer|Historical|Paint System|Pure Pigments|Pro Acryl|Signature|Expert|AMP)/;

/** "matte", "satin", "gloss" or "metal". */
export function finishOf(p) {
  if (p.t === "metallic") return "metal";
  if (/gloss/i.test(p.n) || /Acrylic Gloss|Spray TS|Candy/.test(p.r) || p.t === "ink") return "gloss";
  if (MATTE.test(p.r || "") || p.t === "dry" || p.t === "primer") return "matte";
  return "satin";
}
/** 1 (see-through) to 4 (covers in one coat). `rated` is your own rating. */
export function coverOf(p, rated) {
  if (rated) return rated;
  if (SEE.includes(p.t) || /^(Transparent|Glaze)$/.test(p.r || "")) return 1;
  if (["primer", "spray", "metallic"].includes(p.t)) return p.t === "metallic" ? 3 : 4;
  // Yellows, reds, oranges and pinks are weak pigments in every range.
  const weak = ["yellow", "orange", "red", "pink", "white"].includes(p.f || family(p.h));
  const base = p.t === "base" || /One Coat|Pro Acryl|Signature|Pure Pigments/.test(p.r || "") ? 4 : p.t === "air" || p.t === "layer" ? 2 : 3;
  return Math.max(2, base - weak);
}
const GLOSS = { matte: 0, satin: 1, gloss: 2, metal: 2 };
/** How much further apart two paints are than their colors say. In the same units as deltaE. */
export function unlike(p, q, rate = () => 0) {
  const g = Math.abs(GLOSS[finishOf(p)] - GLOSS[finishOf(q)]), c = Math.abs(coverOf(p, rate(p.id)) - coverOf(q, rate(q.id)));
  return g * 0.9 + c * 0.8;
}
/** The same thing in words, seen from the paint you're replacing: "shinier, covers less". */
export function differs(p, q, rate = () => 0) {
  const g = GLOSS[finishOf(q)] - GLOSS[finishOf(p)], c = coverOf(q, rate(q.id)) - coverOf(p, rate(p.id));
  return [g > 0 ? "shinier" : g < 0 ? "more matte" : "", c > 0 ? "covers better" : c < 0 ? "covers less" : ""].filter(Boolean).join(", ");
}
