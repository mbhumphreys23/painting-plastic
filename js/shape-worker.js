// Reads a photo's parts and shape away from the screen, so the app stays responsive.
import { findParts } from "./regions.js";
import { readShape } from "./shade.js";
import { finder, trace } from "./partfinder.js";
onmessage = async ({ data: { px, w, h } }) => {
  try { const f = await finder(), view = f && trace(f, px, w, h), parts = findParts(px, w, h, view), shape = readShape(px, w, h, parts.subject); postMessage({ parts, shape }); } catch (e) { postMessage({ error: String(e) }); }
};
