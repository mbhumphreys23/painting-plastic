// Barcode scanning: point the camera at bottles, one after another, to add them or to check whether you already have them.
import { S, mine, bottles } from "./store.js";
import * as C from "./catalog.js";
import { openPhoto } from "./photo.js";
import { $, esc, icon, pot, chip, sub, head, plural, openSheet, fillPhotos } from "./ui.js";

export const sc = { auto: false, seen: [], state: "", paused: false }; // seen: [{ code, ids }], newest first
/** A barcode as 13 digits, or "" when it can't be one. American 12-digit codes get their leading zero. */
export function ean(t) {
  let d = String(t || "").replace(/\D/g, ""); if (d.length === 12) d = "0" + d; if (d.length !== 13) return "";
  return (10 - ([...d.slice(0, 12)].reduce((n, x, i) => n + x * (i % 2 ? 3 : 1), 0) % 10)) % 10 === +d[12] ? d : "";
}
/** The paints behind a barcode. What you taught the app comes first. */
export const lookup = (code, codes, own = S().codes || {}) => (own[code] ? [own[code]] : codes?.[code] || []);

// ---------- reading ----------
let native, wasm;
async function reader() {
  if (native === undefined) native = "BarcodeDetector" in self && (await BarcodeDetector.getSupportedFormats().catch(() => [])).includes("ean_13") ? new BarcodeDetector({ formats: ["ean_13", "upc_a"] }) : null;
  if (native) return async (src) => (await native.detect(src)).map((x) => x.rawValue);
  wasm ||= new Promise((ok, no) => {
    const s = document.createElement("script"), at = new URL("../vendor/zxing/", import.meta.url).href; s.src = at + "reader.js";
    s.onload = () => { ZXingWASM.prepareZXingModule({ overrides: { locateFile: (f, pre) => (f.endsWith(".wasm") ? at + "zxing_reader.wasm" : pre + f) } }); ok(ZXingWASM); }; s.onerror = () => { wasm = null; no(new Error("The scanner couldn't load. Go online once, and it works offline after that.")); };
    document.head.append(s);
  });
  const Z = await wasm;
  return async (src) => (await Z.readBarcodes(src instanceof ImageData ? src : grab(src), { formats: ["EAN13", "UPCA"], tryHarder: true, maxNumberOfSymbols: 2 })).filter((r) => r.isValid).map((r) => r.text);
}
let pad;
function grab(src) {
  const w = src.videoWidth || src.width, h = src.videoHeight || src.height, k = Math.min(1, 1100 / Math.max(w, h)); pad ||= document.createElement("canvas"); pad.width = Math.round(w * k); pad.height = Math.round(h * k);
  const x = pad.getContext("2d", { willReadFrequently: true }); x.drawImage(src, 0, 0, pad.width, pad.height); return x.getImageData(0, 0, pad.width, pad.height);
}
export async function readPhoto(file) { const c = await openPhoto(file, 2000), read = await reader(); return (await read(c)).map(ean).find(Boolean) || ""; }

// ---------- the camera ----------
let stream = null, turn = 0, codes = null;
export function stop() { turn++; stream?.getTracks().forEach((t) => t.stop()); stream = null; }
const say = (t) => { sc.state = t; const e = $("#scanSay"); if (e) { e.textContent = t; e.hidden = !t; } };
export async function start(onCode) {
  stop(); const me = turn, v = $("#scanV"); if (!v) return;
  try { codes ||= await C.data("barcodes"); } catch { say("The barcode list didn't load. Open this once while online."); return; }
  if (me !== turn) return;
  if (!navigator.mediaDevices?.getUserMedia) return say("This browser can't use the camera here. Type the number under the bars, or use a photo.");
  say("Starting the camera…");
  try {
    const [read, st] = await Promise.all([reader(), navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } })]);
    if (me !== turn) return st.getTracks().forEach((t) => t.stop());
    stream = st; v.srcObject = st; await v.play(); st.getVideoTracks()[0]?.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
    say(""); let last = "", at = 0, twice = "";
    while (me === turn && v.isConnected) {
      const got = v.readyState > 1 && !document.hidden && !$("dialog[open]") ? (await read(v).catch(() => [])).map(ean).find(Boolean) : "";
      if (me !== turn) return;
      // Two looks have to agree, and the same bottle isn't read again until it has been gone for a moment.
      if (got && got === twice && (got !== last || Date.now() - at > 2500)) { last = got; navigator.vibrate?.(60); onCode(got); }
      if (got) { twice = got; if (got === last) at = Date.now(); }
      await new Promise((ok) => setTimeout(ok, got ? 90 : 130));
    }
  } catch (e) { if (me === turn) say(e.name === "NotAllowedError" ? "Camera access is off. Allow it in your browser's site settings, or type the number under the bars." : e.name === "NotFoundError" ? "No camera was found. Type the number under the bars, or use a photo." : e.message || "The camera couldn't start."); }
}
export async function found(code) {
  codes ||= await C.data("barcodes");
  let ids = lookup(code, codes); const need = [...new Set(ids.map(C.brandOfId).filter(Boolean))]; if (need.length) await C.loadCatalog(need);
  ids = ids.filter((id) => !C.paint(id).gone);
  sc.seen = [{ code, ids }, ...sc.seen.filter((x) => x.code !== code)].slice(0, 200);
  return ids;
}

// ---------- screen ----------
function card(x) {
  const { code, ids } = x;
  if (!ids.length) return `<li class="scard"><div class="rt"><strong>Not in the list yet</strong><small>${code}</small></div><button class="btn sm" data-act="scan-teach" data-code="${code}">Choose the paint</button></li>`;
  if (ids.length > 1) return `<li class="scard col"><div class="rt"><strong>Which one is it?</strong><small>These share a barcode in our list.</small></div>${ids.map((id) => { const p = C.paint(id); return `<button class="rmain" data-act="scan-is" data-code="${code}" data-id="${esc(id)}">${pot(p)}<span class="rt"><strong>${esc(p.n)}</strong><small>${sub(p)}</small></span>${chip(p)}</button>`; }).join("")}</li>`;
  const p = C.paint(ids[0]), m = mine(p.id), n = bottles(p.id), id = esc(p.id);
  return `<li class="scard"><a class="rmain" href="#/paint/${encodeURIComponent(p.id)}">${pot(p)}<span class="rt"><strong>${esc(p.n)}</strong><small>${sub(p)}</small><b class="flag ${n ? "ok" : ""}">${n ? (n > 1 ? `You have ${n}` : "You have this") : m.wish ? "On your wishlist" : "You don't have this"}</b></span></a><div class="sbt">${n ? `<button class="btn sm" data-act="scan-more" data-id="${id}">+1 bottle</button>` : `<button class="btn sm pri" data-act="scan-add" data-id="${id}">Add</button>${m.wish ? "" : `<button class="ib" data-act="scan-wish" data-id="${id}" aria-label="Add ${esc(p.n)} to my wishlist">${icon("heart")}</button>`}`}<button class="ib" data-act="scan-teach" data-code="${code}" aria-label="${esc(p.n)} is the wrong paint">${icon("edit")}</button></div></li>`;
}
export const list = () => (sc.seen.length ? `<h2 class="sh">${plural(sc.seen.length, "bottle")} scanned</h2><ul class="scards">${sc.seen.map(card).join("")}</ul>` : `<p class="lead">Hold a bottle's barcode in the frame. You can scan one after another without stopping. In a shop, this tells you what you already have at home.</p>`);
export function screen() {
  return head("Scan bottles", { back: "#/paints" }) + `<div class="split"><div class="stick"><div class="cam"><video id="scanV" muted playsinline></video><i class="aim"></i><p id="scanSay" role="status" ${sc.state ? "" : "hidden"}>${esc(sc.state)}</p></div><div class="bar" style="margin-top:12px"><label><input type="checkbox" class="cb" data-ch="scan-auto" ${sc.auto ? "checked" : ""}> Add each one as I scan it</label></div><form id="scanForm" class="codeform"><input class="in" name="code" inputmode="numeric" autocomplete="off" placeholder="Or type the number under the bars" aria-label="Barcode number"><button class="btn">Look up</button></form><div class="btns"><button class="btn" data-act="scan-photo">${icon("camera")}Read one from a photo</button></div></div><div id="scanList" aria-live="polite">${list()}</div></div>`;
}
export const refresh = () => { const e = $("#scanList"); if (e) { e.innerHTML = list(); fillPhotos(e); } };

// ---------- teaching it a barcode ----------
export const tq = { code: "", q: "" };
export function teach(code) {
  Object.assign(tq, { code, q: "" });
  openSheet(`<h2 id="sheetT">Which paint is this?</h2><p class="lead">Barcode ${esc(code)}. The app remembers your answer.</p><label class="search">${icon("search")}<input id="tqq" type="search" placeholder="Name, brand or code" aria-label="Search paints" autocomplete="off"></label><div id="tql">${teachList()}</div>`, "tall");
}
export function teachList() {
  if (tq.q.trim().length < 2) return `<p class="lead">Type a couple of letters of its name.</p>`;
  const ps = C.search(tq.q).slice(0, 60);
  return ps.length ? `<ul class="rows">${ps.map((p) => `<li class="row"><button class="rmain" data-act="scan-is" data-code="${esc(tq.code)}" data-id="${esc(p.id)}">${pot(p)}<span class="rt"><strong>${esc(p.n)}</strong><small>${sub(p)}</small></span>${chip(p)}</button></li>`).join("")}</ul>` : `<p class="lead">No paints match.</p>`;
}
