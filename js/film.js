// Short videos: a test model turning on its base, or a model's photos from bare plastic to finished. Made on the device.
import * as St from "./store.js";
import * as C from "./catalog.js";
import * as F from "./forge.js";
import * as K from "./card.js";
import { FIGURES } from "./forge-gl.js";
import { $, app, esc, icon, finish, openSheet, closeSheet, toast } from "./ui.js";

const W = 720, H = 900, KINDS = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
export const canFilm = () => typeof MediaRecorder !== "undefined" && !!HTMLCanvasElement.prototype.captureStream;
let job = 0, made = null;
const live = (n) => n === job && $("#sheet")?.open && !!$("#fmBox");
const say = (t, at) => { const p = $("#fmSay"), b = $("#fmBar"); if (p) p.textContent = t; if (b) b.style.width = `${Math.round(at * 100)}%`; };

/** Plays `draw(ctx, seconds)` on a canvas for `secs` and records it as it plays. Null when it was called off. */
async function record(draw, secs, n) {
  const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"); draw(x, 0);
  const type = KINDS.find((k) => MediaRecorder.isTypeSupported(k)), rec = new MediaRecorder(c.captureStream(30), { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 5e6 }), bits = [];
  rec.ondataavailable = (e) => { if (e.data.size) bits.push(e.data); };
  const ended = new Promise((ok, no) => { rec.onstop = ok; rec.onerror = () => no(new Error("This browser couldn't record the video.")); }); rec.start();
  await new Promise((ok) => { let t = 0, last = 0; const step = (now) => { if (last) t += Math.min(0.1, (now - last) / 1000); last = now; if (!live(n) || t >= secs) return ok(); draw(x, t); say("Recording", 0.4 + 0.6 * t / secs); requestAnimationFrame(step); }; requestAnimationFrame(step); }); // time stands still while the app is in the background
  rec.stop(); await ended; return live(n) ? new Blob(bits, { type: (rec.mimeType || type || "video/webm").split(";")[0] }) : null;
}
async function make(title, plan) {
  if (!canFilm()) return toast("This browser can't record video.");
  const n = ++job; drop(); openSheet(`<h2 id="sheetT">${esc(title)}</h2><div id="fmBox"><p class="lead" id="fmSay" role="status">Getting ready</p><span class="gbar"><i id="fmBar" style="width:0"></i></span><p class="lead" style="margin-top:14px">Keep this open. It takes a few seconds.</p></div>`);
  try {
    const { draw, secs } = await plan((t, at) => live(n) && say(t, at * 0.4)); if (!live(n)) return;
    const blob = await record(draw, secs, n); if (!blob) return; if (!blob.size) throw new Error("This browser couldn't record the video.");
    made = { blob, url: URL.createObjectURL(blob), title, file: `${K.file(title).replace(/\.png$/, "")}.${blob.type.includes("mp4") ? "mp4" : "webm"}` };
    $("#fmBox").innerHTML = `<video class="film" src="${made.url}" loop muted playsinline ${matchMedia("(prefers-reduced-motion:reduce)").matches ? "controls" : "autoplay"}></video><div class="btns"><button class="btn pri" data-act="fm-save">${icon("share")}Save or share</button></div>`;
  } catch (e) { console.warn(e); if (live(n)) { closeSheet(); toast(e.message || "The video couldn't be made."); } }
}
const drop = () => { if (made) URL.revokeObjectURL(made.url); made = null; };
const foot = (x, name, cs) => {
  const g = x.createLinearGradient(0, H - 260, 0, H); g.addColorStop(0, "rgb(0 0 0/0)"); g.addColorStop(1, "rgb(0 0 0/.75)"); x.fillStyle = g; x.fillRect(0, H - 260, W, 260);
  if (cs.length) K.strip(x, cs, 40, H - 74, W - 80, 44); x.fillStyle = "#fff"; x.font = K.big(58); x.fillText(K.fit(x, name, W - 80), 40, H - (cs.length ? 98 : 48));
};
export const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** Which photo is up at a moment, how far the next has faded in, and how far into its own time it is. */
export function reel(n, t, each = 1.5, fade = 0.5) { const i = Math.min(n - 1, Math.floor(t / each)), into = t - i * each; return { i, mix: i < n - 1 ? ease((into - (each - fade)) / fade) : 0, into }; }
/** At most `max` of them, always with the first and the last. */
export const thin = (l, max = 14) => (l.length <= max ? l : Array.from({ length: max }, (_, i) => l[Math.round(i * (l.length - 1) / (max - 1))]));

const turn = (t) => make(t.name || FIGURES[t.fig].name, async (step) => {
  await K.sheet(8, 8); const N = 60, fr = await F.turn(t, N, W, H, (i) => step("Turning the model", i / N)), g = K.col("panel") || "#2a3236", d = K.col("ground"), cs = F.testPaints(t).map((i) => C.paint(i).h).slice(0, 9);
  return { secs: 6, draw(x, s) { const r = x.createRadialGradient(W / 2, H * 0.45, 30, W / 2, H * 0.5, W * 0.75); r.addColorStop(0, g); r.addColorStop(1, d); x.fillStyle = r; x.fillRect(0, 0, W, H); x.drawImage(fr[Math.floor(s / 6 * N) % N], 0, -30, W, H); foot(x, t.name || FIGURES[t.fig].name, cs); } };
});
const story = (m) => make(m.name || "From start to finish", async (step) => {
  await K.sheet(8, 8); const ims = [], l = thin(m.photos); for (const ph of l) { const u = await St.photoURL(ph), im = u && await K.image(u); if (im) { const c = document.createElement("canvas"); c.width = W * 1.12; c.height = H * 1.12; const k = c.getContext("2d"); K.cover(k, im, 0, 0, c.width, c.height); ims.push(c); } step("Opening the photos", ims.length / l.length); }
  if (ims.length < 2) throw new Error("Two photos are needed, and they have to be on this device.");
  const r = [m.id, ...(m.links || [])].map(St.recipe).find(Boolean), cs = r ? St.palettePaints(r).map(C.paint).filter((p) => !p.gone).map((p) => p.h).slice(0, 9) : [], secs = (ims.length - 1) * 1.5 + 3.5;
  const put = (x, c, z, a) => { const w = W * z, h = H * z; x.globalAlpha = a; x.drawImage(c, (W - w) / 2, (H - h) / 2, w, h); x.globalAlpha = 1; };
  return { secs, draw(x, s) { const a = reel(ims.length, s); put(x, ims[a.i], 1 + Math.min(0.1, a.into * 0.025), 1); if (a.mix) put(x, ims[a.i + 1], 1, a.mix); const e = ease((s - (secs - 3)) / 0.6); if (e) { x.globalAlpha = e; x.save(); foot(x, m.name || "", cs); x.restore(); x.globalAlpha = 1; } } };
});
export const act = {
  "fm-turn": () => { const t = St.S().tests[F.fg.id]; if (t) turn(t); }, "fm-story": ({ id }) => { const m = St.timed(id); if (m) story(m); },
  "fm-save": () => made && app.hand(made.blob, made.file, made.title),
};
export { finish };
