// Reads a photo and answers taps, away from the screen. The app runs a few of these side by side: they share the work of reading the whole photo, then each takes some of the closer views.
import { ask, hold, open, read, views } from "./segment.js";
let net, edge, me, all, links = [], waits = new Map(), came = new Map(), turn = 0, mine = new Map();
const key = (round, from) => `${round} ${from}`;
const heard = ({ data: { round, from, is } }) => { const k = key(round, from), f = waits.get(k); waits.delete(k); if (f) f(is); else came.set(k, is); };
const hear = (round, from) => new Promise((ok) => { const k = key(round, from); if (came.has(k)) { ok(came.get(k)); came.delete(k); } else waits.set(k, ok); });
const tell = (round, is) => links.forEach((p, i) => p.postMessage({ round, from: me, is: typeof is === "function" ? is(i) : is }));
const shares = (n) => { const at = (i) => Math.min(n, Math.round(n * i / all / 4) * 4); return Array.from({ length: all }, (_, i) => [at(i), i === all - 1 ? n : at(i + 1)]); };
async function start({ bytes, ports, photo }) {
  net = await open(bytes); let list; const own = (l, i) => l.map((v, j) => (!j || (j - 1) % all === i ? v : null));
  if (me) list = await hear("views", 0); else { const l = views(photo.px, photo.w, photo.h); postMessage({ list: l.map((v) => ({ ...v, pic: null })) }); tell("views", (i) => own(l, i)); list = own(l, 0); }
  const parts = shares(list[0].tw * list[0].th), swap = all > 1 ? async (rows) => { const r = turn++; tell(r, rows); return (await Promise.all(parts.map((_, i) => (i === me ? null : hear(r, i).then((v) => [parts[i][0], v]))))).filter(Boolean); } : null;
  mine.set(0, hold(net, await read(net, list[0], ...parts[me], swap), list[0], edge)); postMessage({ up: true });
  for (const [j, v] of list.entries()) if (j && v) { mine.set(j, hold(net, await read(net, v), v, edge)); postMessage({ closer: j }); }
}
onmessage = async ({ data }) => {
  try {
    if (data.start) { ({ me, all, edge } = data.start); data.start.ports.forEach((p, i) => { if (p) { links[i] = p; p.onmessage = heard; } }); return await start(data.start); }
    const seen = ask(net, mine.get(data.view), data.pts, data.box); postMessage({ seen }, seen.map((s) => s.p.buffer));
  } catch (e) { postMessage({ error: String(e) }); }
};
