// A model turned all the way round: frames from a short video or a set of photos, kept as one picture and dragged to spin.
import { openPhoto } from "./photo.js";
import { photoURL } from "./store.js";
import { icon, esc } from "./ui.js";

const SIDE = 540, COLS = 6, MAX = 36;
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
const heard = (el, name, ms = 8000) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error("slow")), ms); el.addEventListener(name, () => { clearTimeout(t); ok(); }, { once: true }); el.addEventListener("error", () => { clearTimeout(t); no(new Error("video")); }, { once: true }); });

async function fromVideo(file, put, tell) {
  const v = document.createElement("video"), u = URL.createObjectURL(file); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = u;
  try {
    try { await heard(v, "loadeddata", 20000); } catch { throw new Error("This browser can't open that video. Record it as MP4, or use photos instead."); }
    if (!isFinite(v.duration)) { v.currentTime = 1e6; await heard(v, "seeked").catch(() => {}); } // some recordings don't say how long they are
    const len = Math.min(isFinite(v.duration) ? v.duration : v.currentTime, 60); if (!(len > 0.8)) throw new Error("That video is too short. Film one full turn, about ten seconds.");
    const n = 24; put.size(v.videoWidth, v.videoHeight, n);
    for (let i = 0; i < n; i++) { const go = heard(v, "seeked"); v.currentTime = Math.min(len - 0.05, (len * i) / n) + 0.001; await go; put.frame(v, i); tell(i + 1, n); if (i % 6 === 5) await pause(0); }
  } finally { URL.revokeObjectURL(u); v.removeAttribute("src"); v.load(); }
}
async function fromPhotos(files, put, tell) {
  const step = Math.max(1, files.length / MAX), use = Array.from({ length: Math.min(MAX, files.length) }, (_, i) => files[Math.floor(i * step)]);
  for (const [i, f] of use.entries()) { const c = await openPhoto(f, SIDE); if (!i) put.size(c.width, c.height, use.length); put.frame(c, i); tell(i + 1, use.length); }
}
/** Makes one sheet of frames. Gives back { blob, n, cols, w, h }. */
export async function build(files, tell = () => {}) {
  const video = files.length === 1 && (/^video\//.test(files[0].type) || /\.(mp4|mov|webm|m4v)$/i.test(files[0].name));
  if (!video && files.length < 6) throw new Error("Choose one video, or at least 6 photos taken all the way round.");
  const c = document.createElement("canvas"), x = c.getContext("2d"), o = { cols: COLS };
  const put = {
    size(w, h, n) { const k = Math.min(1, SIDE / Math.max(w, h)); Object.assign(o, { w: Math.round(w * k), h: Math.round(h * k), n }); c.width = o.w * COLS; c.height = o.h * Math.ceil(n / COLS); },
    frame(im, i) { const iw = im.videoWidth || im.width, ih = im.videoHeight || im.height, k = Math.max(o.w / iw, o.h / ih), w = iw * k, h = ih * k, px = (i % COLS) * o.w, py = Math.floor(i / COLS) * o.h; x.save(); x.beginPath(); x.rect(px, py, o.w, o.h); x.clip(); x.drawImage(im, px + (o.w - w) / 2, py + (o.h - h) / 2, w, h); x.restore(); },
  };
  await (video ? fromVideo(files[0], put, tell) : fromPhotos([...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })), put, tell));
  const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.8)); if (!blob) throw new Error("That was too large for this device. Try a shorter video.");
  return { blob, n: o.n, cols: COLS, w: o.w, h: o.h };
}

export const view = (s) => `<div class="spin" data-spin="${esc(s.ph)}" data-n="${+s.n}" data-cols="${+s.cols}" data-w="${+s.w}" data-h="${+s.h}"><canvas width="${+s.w}" height="${+s.h}" style="aspect-ratio:${+s.w}/${+s.h}"></canvas><label><span class="skip">Turn the model</span>${icon("spin")}<input type="range" min="0" max="${s.n - 1}" value="0" aria-label="Turn the model"></label></div>`;
/** Brings the turntables on screen to life: drag sideways, use the slider, or let it go for a last bit of momentum. */
export async function mount(root = document) {
  for (const el of root.querySelectorAll("[data-spin]")) {
    const { spin, n: N, cols, w: W, h: H } = el.dataset, n = +N, w = +W, h = +H, c = el.querySelector("canvas"), x = c.getContext("2d"), r = el.querySelector("input"); delete el.dataset.spin;
    const u = await photoURL(spin).catch(() => null); if (!u) { el.classList.add("lost"); continue; }
    const im = new Image(); im.src = u; try { await im.decode(); } catch { continue; }
    let at = 0, v = 0, from = null;
    const show = (f) => { at = ((f % n) + n) % n; const i = Math.floor(at); x.drawImage(im, (i % cols) * w, Math.floor(i / cols) * h, w, h, 0, 0, w, h); r.value = i; };
    const glide = () => { if (from || Math.abs(v) < 0.02 || !el.isConnected) return; show(at + v); v *= 0.94; requestAnimationFrame(glide); };
    c.onpointerdown = (e) => { from = { x: e.clientX, at }; v = 0; c.setPointerCapture(e.pointerId); };
    c.onpointermove = (e) => { if (!from) return; const to = from.at - ((e.clientX - from.x) / c.clientWidth) * n; v = Math.max(-1.5, Math.min(1.5, to - (from.last ?? from.at))); from.last = to; show(to); };
    c.onpointerup = c.onpointercancel = () => { from = null; if (!matchMedia("(prefers-reduced-motion:reduce)").matches) glide(); };
    r.oninput = () => { v = 0; show(+r.value); };
    show(0);
  }
}
