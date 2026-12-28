// Reads a photo's parts and shape away from the screen, so the app stays responsive.
import { findParts } from "./regions.js";
import { readShape } from "./shade.js";
onmessage = ({ data: { px, w, h } }) => {
  try { const parts = findParts(px, w, h), shape = readShape(px, w, h, parts.subject); postMessage({ parts, shape }); } catch (e) { postMessage({ error: String(e) }); }
};
