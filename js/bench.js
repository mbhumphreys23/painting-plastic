// Painting mode: one step fills the screen, so you can follow a recipe with wet hands from across the desk.
import * as St from "./store.js";
import * as C from "./catalog.js";
import * as Tm from "./timer.js";
import { ink, shade } from "./color.js";
import { where } from "./racks.js";
import { $, app, esc, icon, pot, finish, head, empty, plural, openSheet, closeSheet, toast } from "./ui.js";

export const bn = { id: "", i: 0, dry: 0, dryLen: 0, read: false, ears: null };
const rec = () => St.recipe(bn.id);
const steps = (r = rec()) => (r?.sections || []).flatMap((s) => s.steps.map((st, i) => ({ st, sec: s, i })));
const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
const HOW = { Primer: "Light passes from a hand's length away. Stop before it pools.", Base: "Two thin coats beat one thick one. Let the first dry.", Wash: "Load the brush, let it run into the recesses, wick away what pools on flat areas.", Layer: "Cover the raised areas and leave the darker color showing in the recesses.", Highlight: "Thin line on the edges that catch light from above.", "Edge highlight": "Drag the side of the brush along the sharpest edges.", Contrast: "One generous coat. Move it once, then leave it alone.", Drybrush: "Wipe nearly all the paint off first, then flick across the raised detail.", Glaze: "Very thin, very little on the brush. Pull toward where you want it darkest.", Detail: "Fine point, paint the consistency of milk.", Weathering: "Less than you think. Step back, then add more.", Varnish: "Warm, dry room. Two light coats." };
const DRY = { Primer: 20, Base: 5, Wash: 20, Layer: 4, Highlight: 3, "Edge highlight": 3, Contrast: 25, Drybrush: 1, Glaze: 8, Detail: 3, Weathering: 10, Varnish: 30 };

/** Opens on the first step not done yet. */
function begin(id) { stop(); bn.id = id; const s = steps(), k = s.findIndex((x) => !x.st.done); bn.i = k < 0 ? 0 : k; bn.dry = 0; }
export function screen(id) {
  if (bn.id !== id) begin(id);
  const r = rec(), all = steps(); if (!r) return head("Recipe not found", { back: "#/palettes" });
  const back = `#/${St.S().guides[id] ? "guide" : "palette"}/${id}`;
  if (!all.length) return head("", { back }) + empty("There are no steps yet", "Add some paints to this palette and they turn into steps here.", `<a class="btn pri" href="${back}">Back to the palette</a>`);
  const done = all.filter((x) => x.st.done).length, bar = `<div class="bsegs" aria-hidden="true">${all.map((x, i) => `<button tabindex="-1" data-act="bn-to" data-v="${i}" class="${x.st.done ? "done" : ""} ${i === bn.i ? "on" : ""}" style="--c:${C.paint(x.st.p).h}"></button>`).join("")}</div>`;
  const top = `<header class="btop"><a class="ib" href="${back}" data-act="back" aria-label="Leave painting mode">${icon("x")}</a><strong>${esc(r.name || "Untitled")}</strong>${clock(r)}</header>${bar}`;
  if (bn.i >= all.length) return `<div class="benchm end">${top}<div class="bend"><h1>${done === all.length ? "That's every step" : `${plural(all.length - done, "step")} skipped`}</h1><p>${done === all.length ? "Put the brush down and take a photo while the light is good." : "You can go back to them any time."}</p><div class="btns">${St.S().palettes[id] ? `<button class="btn pri" data-act="p-photo" data-id="${id}">${icon("camera")}Add a photo</button>${r.status === "done" ? "" : `<button class="btn" data-act="bn-finish">${icon("check")}Mark it finished</button>`}` : ""}${done < all.length ? `<button class="btn" data-act="bn-first">Go to the first one skipped</button>` : `<button class="btn" data-act="bn-over">Paint another from the start</button>`}<a class="btn" href="${back}">Back to the ${St.S().guides[id] ? "guide" : "palette"}</a></div></div></div>`;
  const { st, sec, i } = all[bn.i], fit = C.matchSteps(St.paletteSteps(r)).get(st.p), p = fit.p, use = fit.state === "sub" ? fit.use : p, nx = all[bn.i + 1], on = where(use.id);
  return `<div class="benchm" style="--c:${use.h}">${top}
<div class="bcolor" style="--c:${finish(use)}"><i class="dab d${bn.i % 3}"></i>${pot(use)}</div>
<div class="bsay"><p class="bwhere">${esc(sec.name || "This part")}, step ${i + 1} of ${sec.steps.length}</p><h1><span class="brole">${esc(st.role)}</span> ${esc(use.n)}</h1><p class="bsub">${esc(use.b)}${on ? `. On ${esc(on)}` : ""}${fit.state === "sub" ? `. Standing in for ${esc(p.n)}` : fit.state === "none" ? ". You don't own this one" : St.mine(use.id).low ? ". Running low" : ""}</p><p class="bnote">${esc(st.note || HOW[st.role] || "")}</p>${st.ph ? `<button class="bshot" data-act="zoom" data-ph="${esc(st.ph)}" aria-label="Photo of this step, open larger"><img data-ph="${esc(st.ph)}" alt=""></button>` : ""}</div>
<div class="btoolsm"><button class="btn sm" data-act="bn-dry" id="bnDry">${dryLabel(st)}</button><button class="btn sm" data-act="bn-read" aria-pressed="${bn.read}">${icon("speak")}Read aloud</button>${Ears ? `<button class="btn sm" data-act="bn-ears" aria-pressed="${!!bn.ears}">${icon("mic")}${bn.ears ? "Listening" : "Voice"}</button>` : ""}</div>
<div class="bgo"><button class="btn" data-act="bn-prev" ${bn.i ? "" : "disabled"} aria-label="Previous step">${icon("back")}</button><button class="btn pri" data-act="bn-next">${icon("check")}<span>${nx ? `Done. Next: ${esc(nx.st.role.toLowerCase())}` : "Done, that's the last one"}</span>${nx ? `<i class="chip" style="background:${finish(C.paint(nx.st.p))}"></i>` : ""}</button><button class="btn" data-act="bn-skip" aria-label="Skip this step">${icon("next")}</button></div></div>`;
}
const clock = (r) => { if (!St.timed(r.id)) return `<span></span>`; const on = St.S().run?.id === r.id; return `<button class="btn sm ${on ? "" : "pri"}" data-act="${on ? "t-stop" : "t-start"}" data-id="${r.id}">${icon(on ? "stop" : "play")}${on ? `<span data-clock>${Tm.since()}</span>` : "Start timer"}</button>`; };

// ---------- drying ----------
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const dryLabel = (st) => (bn.dry ? `${icon("clock")}<span>${mmss(bn.dry - Date.now())}</span> drying` : `${icon("clock")}${DRY[st.role] || 5} min to dry`);
let tick = 0;
function drying(min) {
  clearInterval(tick); bn.dry = min ? Date.now() + min * 60000 : 0; if (!min) return show();
  tick = setInterval(() => {
    const left = bn.dry - Date.now(), b = $("#bnDry span"); if (b) b.textContent = mmss(left);
    if (left <= 0) { clearInterval(tick); bn.dry = 0; chime(); navigator.vibrate?.([200, 100, 200]); toast("Dry enough for the next coat"); if (bn.read) say("Dry. Ready for the next coat."); show(); }
  }, 500); show();
}
let au = null;
function chime() { try { au ||= new AudioContext(); [0, 0.22].forEach((d, i) => { const o = au.createOscillator(), g = au.createGain(); o.frequency.value = i ? 880 : 660; g.gain.setValueAtTime(0.0001, au.currentTime + d); g.gain.exponentialRampToValueAtTime(0.25, au.currentTime + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, au.currentTime + d + 0.5); o.connect(g).connect(au.destination); o.start(au.currentTime + d); o.stop(au.currentTime + d + 0.55); }); } catch { /* no sound here */ } }

// ---------- voice ----------
const say = (t) => { if (!("speechSynthesis" in window)) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.rate = 1; speechSynthesis.speak(u); };
function speak() { const x = steps()[bn.i]; if (!x) return say("That's every step."); const f = C.matchSteps(St.paletteSteps(rec())).get(x.st.p), p = f.state === "sub" ? f.use : f.p; say(`${x.sec.name}. ${x.st.role}, ${p.n}. ${x.st.note || HOW[x.st.role] || ""}`); }
const Ears = window.SpeechRecognition || window.webkitSpeechRecognition;
/** What a spoken phrase asks for. The last word heard wins, so talking over yourself still works. */
export function heard(t) { const w = t.toLowerCase().match(/\b(next|done|back|previous|skip|dry|drying|repeat|again|read|stop)\b/g)?.at(-1); return { next: "next", done: "next", back: "prev", previous: "prev", skip: "skip", dry: "dry", drying: "dry", repeat: "read", again: "read", read: "read", stop: "stop" }[w] || ""; }
function listen() {
  if (bn.ears) { const e = bn.ears; bn.ears = null; e.onend = null; e.stop(); return show(); }
  const e = new Ears(); e.continuous = true; e.interimResults = false; e.lang = navigator.language || "en-US"; bn.ears = e;
  e.onresult = (v) => { if (window.speechSynthesis?.speaking) return; const c = heard(v.results[v.results.length - 1][0].transcript); if (c === "stop") listen(); else if (c === "read") speak(); else if (c) act[`bn-${c}`](); };
  e.onend = () => { if (bn.ears === e) try { e.start(); } catch { /* starts again on the next tap */ } };
  e.onerror = (x) => { if (["not-allowed", "service-not-allowed", "network"].includes(x.error)) { bn.ears = null; toast(x.error === "network" ? "Voice needs a connection in this browser." : "The app wasn't allowed to use the microphone."); show(); } };
  try { e.start(); toast("Say next, back, skip, dry or repeat"); } catch { bn.ears = null; } show();
}

// ---------- the screen stays on ----------
let lock = null;
const awake = async () => { try { if (!lock || lock.released) lock = await navigator.wakeLock?.request("screen"); } catch { /* the device decides */ } };
document.addEventListener("visibilitychange", () => { if (!document.hidden && $(".benchm")) awake(); });
export function mount() { awake(); const el = $(".benchm"); if (!el) return; let x = null; el.onpointerdown = (e) => { x = e.target.closest("button,a") ? null : [e.clientX, e.clientY]; }; el.onpointerup = (e) => { if (!x) return; const d = e.clientX - x[0]; if (Math.abs(d) > 70 && Math.abs(e.clientY - x[1]) < 60) move(d < 0 ? 1 : -1); x = null; }; $(".bsegs .on")?.scrollIntoView({ inline: "center", block: "nearest" }); }
export function stop() { clearInterval(tick); bn.dry = 0; if (bn.ears) { bn.ears.onend = null; bn.ears.stop(); bn.ears = null; } if ("speechSynthesis" in window) speechSynthesis.cancel(); lock?.release?.().catch(() => {}); lock = null; bn.id = ""; }
const show = () => app.render();
function move(by) { bn.i = Math.max(0, Math.min(steps().length, bn.i + by)); show(); if (bn.read) speak(); }
const mark = (on) => { const x = steps()[bn.i]; if (x) St.editPalette(bn.id, () => { if (on) x.st.done = true; else delete x.st.done; }); };

export const act = {
  "bn-next": () => { if (bn.i >= steps().length) return; const st = steps()[bn.i].st; bn.i++; St.editPalette(bn.id, () => { st.done = true; }); navigator.vibrate?.(12); if (bn.read) speak(); },
  "bn-prev": () => move(-1), "bn-skip": () => move(1), "bn-to": ({ v }) => { bn.i = +v; show(); },
  "bn-dry": () => { if (bn.dry) return drying(0); const st = steps()[bn.i]?.st; if (st) drying(DRY[st.role] || 5); },
  "bn-read": () => { bn.read = !bn.read; if (bn.read) speak(); else speechSynthesis?.cancel(); show(); },
  "bn-ears": () => listen(),
  "bn-first": () => { bn.i = Math.max(0, steps().findIndex((x) => !x.st.done)); show(); },
  "bn-over": () => { bn.i = 0; St.editPalette(bn.id, (p) => St.paletteSteps(p).forEach((s) => delete s.done)); },
  "bn-finish": () => { if (St.S().run?.id === bn.id) St.stopClock(); St.editPalette(bn.id, (p) => { p.status = "done"; }); toast(`${rec().name || "Palette"} finished`); },
};
export const key = (e) => { if (!$(".benchm")) return false; const k = { ArrowRight: "next", " ": "next", Enter: "next", ArrowLeft: "prev", s: "skip", d: "dry", r: "read" }[e.key]; if (!k || e.target.closest?.("button,a,input")) return false; e.preventDefault(); act[`bn-${k}`](); return true; };
export { mark, ink, shade, calm, openSheet, closeSheet };
