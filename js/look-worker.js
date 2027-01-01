// Looks at one square around a tap, away from the screen. The app runs a few of these side by side.
import { finder, look } from "./partfinder.js";
let view, up;
onmessage = async ({ data }) => {
  if (data.view) { view = data.view; up = finder(); return; }
  try { const r = look(await up, view, data.x, data.y, data.size); postMessage({ r }, [r.p.buffer]); } catch (e) { postMessage({ error: String(e) }); }
};
