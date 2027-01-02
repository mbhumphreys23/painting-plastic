// Palettes: a photo of the thing you painted, and the exact paints you used, part by part.
import { S, mine, palettes, palettePaints, paletteSteps, ROLES, SECTION_IDEAS } from "./store.js";
import * as C from "./catalog.js";
import { palCard } from "./paints.js";
import { modelsWith, recipe } from "./store.js";
import * as Tm from "./timer.js";
import { view as spinView } from "./spin.js";
import { $, esc, icon, pot, chip, strip, finish, head, searchBox, empty, plural, rows, openSheet } from "./ui.js";
import { photoURL } from "./store.js";
import { ink } from "./color.js";

export const STATUS = [["planned", "Planned"], ["painting", "Painting"], ["done", "Finished"]];
export const pv = { status: "", q: "", edit: false };

export function gallery() {
  const all = palettes();
  let h = head("Palettes", { right: `<a class="ib" href="#/mood" aria-label="New palette from a picture">${icon("camera")}</a><button class="ib" data-act="new-palette" aria-label="New palette">${icon("plus")}</button>` });
  if (!all.length) return h + empty("Start with a model you're proud of", "Add its photo, then list the paints for each part: armour, cloth, skin, base. Next time you paint that army, the recipe is here.", `<button class="btn pri" data-act="new-palette">Make a palette</button><a class="btn" href="#/mood">${icon("camera")}Pick colors from a picture</a>`);
  if (all.length > 5) h += searchBox("Search palettes and the paints in them", pv.q);
  h += `<div class="pills">${[["", "All"], ...STATUS].map(([k, l]) => `<button data-act="p-status" data-v="${k}" aria-pressed="${pv.status === k}">${l} <small>${k ? all.filter((p) => p.status === k).length : all.length}</small></button>`).join("")}</div>`;
  return h + `<div id="list">${galleryList()}</div>`;
}
export function galleryList() {
  const q = pv.q.toLowerCase();
  const ps = palettes().filter((p) => (!pv.status || p.status === pv.status) && (!q || `${p.name} ${p.kit} ${p.notes} ${palettePaints(p).map((i) => C.paint(i).n).join(" ")}`.toLowerCase().includes(q)));
  return ps.length ? `<div class="pals">${ps.map(palCard).join("")}</div>` : `<p class="lead">No palettes match.</p>`;
}

// One paint in a recipe. The swatch is the paint it calls for; if you don't own it, the right half is what you'd use.
function part(rec, sec, st, i, n, fit) {
  const r = fit.get(st.p), p = r.p, m = mine(p.id), at = `data-sec="${sec.id}" data-id="${st.id}"`;
  if (pv.edit) return `<li class="part"><span class="no">${n}</span><div class="editrow"><span class="nm">${chip(p)}${esc(p.n)}</span><select data-ch="step-role" ${at} aria-label="How ${esc(p.n)} is used">${ROLES.map((x) => `<option ${x === st.role ? "selected" : ""}>${x}</option>`).join("")}</select><span class="mv"><button class="ib" data-act="step-up" ${at} aria-label="Move ${esc(p.n)} up" ${i ? "" : "disabled"}>${icon("up")}</button><button class="ib" data-act="step-x" ${at} aria-label="Remove ${esc(p.n)}">${icon("trash")}</button></span><input class="in" data-in="step-note" ${at} value="${esc(st.note || "")}" placeholder="Note: thinned, mixed 2:1, recesses only…" maxlength="200" aria-label="Note for ${esc(p.n)}">${st.ph ? `<div class="btns" style="margin:0;grid-column:1/-1"><button class="btn sm" data-act="step-photo" data-rec="${rec.id}" ${at}>${icon("camera")}Change step photo</button><button class="btn sm" data-act="step-photo-x" data-rec="${rec.id}" ${at}>Remove it</button></div>` : ""}</div></li>`;
  const sw = r.state === "own" ? `<span class="sw"><i style="background:${finish(p)}"></i></span>` : `<span class="sw"><i style="background:${finish(p)}"></i>${r.use ? `<i style="background:${finish(r.use)}"></i>` : `<i class="gap"></i>`}</span>`;
  const foot = p.gone ? "" : r.state === "own" ? `<b class="flag ${m.low ? "low" : "ok"}">${m.low ? "Running low" : `${icon("check")}In your inventory`}</b>` : "";
  const alt = r.state === "own" ? "" : `<button class="instead ${r.use ? "" : "miss"}" data-act="swap" data-rec="${rec.id}" data-id="${st.id}">${r.use ? `${pot(r.use)}<span class="rt"><small>Use yours instead</small><strong>${esc(r.use.n)}</strong><b class="flag">${C.closeness(r.d)}</b></span>` : `<span class="rt"><strong>${m.wish ? "Missing, on your wishlist" : "Missing"}</strong><small>No good match in your inventory</small></span>`}<span class="more">${r.use ? "Change" : "Options"}</span></button>`;
  return `<li class="part ${st.done ? "isdone" : ""}"><button class="no" data-act="step-done" ${at} aria-pressed="${!!st.done}" aria-label="Step ${n}, ${esc(p.n)}: ${st.done ? "done" : "mark as done"}">${st.done ? icon("check") : n}</button>${st.ph ? "" : `<button class="ib stepcam" data-act="step-photo" data-rec="${rec.id}" ${at} aria-label="Add a photo of step ${n}, ${esc(p.n)}">${icon("camera")}</button>`}<div class="pcard"><a class="pmain" href="#/paint/${encodeURIComponent(p.id)}">${sw}<span class="rt"><span class="role">${esc(st.role)}</span><strong>${esc(p.n)}</strong><small>${esc([p.b, p.r === p.b ? "" : p.r].filter(Boolean).join(", "))}</small>${st.note ? `<em>${esc(st.note)}</em>` : ""}${foot}</span>${pot(p)}</a>${st.ph ? `<button class="stepshot" data-act="zoom" data-ph="${esc(st.ph)}" aria-label="Photo of step ${n}, ${esc(p.n)}, open larger"><img data-ph="${esc(st.ph)}" alt=""></button>` : ""}${alt}</div></li>`;
}
export function recipeParts(p) {
  const fit = C.matchSteps(paletteSteps(p));
  return p.sections.map((s, si) => `<div class="sech">${pv.edit ? `<input class="in" list="secs" data-in="sec-name" data-sec="${s.id}" value="${esc(s.name)}" aria-label="Part name" maxlength="40"><button class="ib" data-act="sec-up" data-sec="${s.id}" aria-label="Move ${esc(s.name)} up" ${si ? "" : "disabled"}>${icon("up")}</button><button class="ib" data-act="sec-x" data-sec="${s.id}" aria-label="Remove ${esc(s.name)}">${icon("trash")}</button>` : `<h2>${esc(s.name || "Unnamed part")}</h2>`}</div><ol class="recipe">${s.steps.map((st, i) => part(p, s, st, i, i + 1, fit)).join("")}<li class="part end"><button class="btn line" data-act="add-paints" data-id="${p.id}" data-sec="${s.id}">${icon("plus")}Add paints</button></li></ol>`).join("") + `<datalist id="secs">${SECTION_IDEAS.map((x) => `<option>${x}</option>`).join("")}</datalist>`;
}

export function palette(id) {
  const p = S().palettes[id]; if (!p) return head("Palette not found", { back: "#/palettes" });
  const ids = palettePaints(p), ps = ids.map(C.paint), missing = ps.filter((x) => !mine(x.id).own && !x.gone), steps = paletteSteps(p), done = steps.filter((s) => s.done).length, toBuy = missing.filter((x) => !mine(x.id).wish);
  const right = pv.edit ? `<button class="btn pri" data-act="p-edit">Done</button>` : `<button class="ib" data-act="p-send" data-id="${id}" aria-label="Share this palette">${icon("share")}</button><button class="btn" data-act="p-edit">${icon("edit")}Edit</button>`;
  let h = head("", { back: "#/palettes", right });
  let left = `<div class="big">${p.photos.length ? p.photos.map((ph, i) => `<button data-act="zoom" data-ph="${ph}" aria-label="Photo ${i + 1} of ${p.photos.length}, open larger"><span class="shot"><img data-ph="${ph}" alt=""></span></button>`).join("") : `<button class="nophoto" data-act="p-photo" data-id="${id}">${icon("camera")}Add a photo of what you painted</button>`}</div>${ps.length ? `<div class="pstrip strip">${ps.map((x) => `<i style="background:${finish(x)}"></i>`).join("")}</div>` : ""}<div class="under">`;
  if (pv.edit) {
    left += `<div><input class="tname" data-in="p-name" data-id="${id}" value="${esc(p.name)}" placeholder="Name this palette" aria-label="Palette name" maxlength="80">
<label class="f"><span>Army, game or kit</span><input class="in" data-in="p-kit" data-id="${id}" value="${esc(p.kit)}" placeholder="Blood Angels, Kill Team…" maxlength="80"></label></div><div class="seg" role="group" aria-label="Status">${STATUS.map(([k, l]) => `<button data-act="p-set-status" data-v="${k}" aria-pressed="${p.status === k}">${l}</button>`).join("")}</div>
<label class="f"><span>Notes</span><textarea class="in" data-in="p-notes" data-id="${id}" placeholder="Basing, airbrush settings, what you'd do differently…">${esc(p.notes)}</textarea></label>
<div class="btns"><button class="btn" data-act="p-photo" data-id="${id}">${icon("camera")}Add photos</button>${p.photos.length ? `<button class="btn" data-act="p-photo-x" data-id="${id}">Remove this photo</button>` : ""}${p.photos.length > 1 ? `<button class="btn" data-act="p-cover" data-id="${id}">Make this the cover</button>` : ""}<button class="btn" data-act="p-copy" data-id="${id}">${icon("copy")}Duplicate</button><button class="btn bad" data-act="p-del" data-id="${id}">${icon("trash")}Delete palette</button></div>`;
  } else {
    left += `<h1>${esc(p.name || "Untitled palette")}</h1><p class="meta">${esc([p.kit, STATUS.find((s) => s[0] === p.status)[1]].filter(Boolean).join(", "))}</p>`;
    if (ps.length) left += `<p class="have"><span>${missing.length ? `You have ${ps.length - missing.length} of ${ps.length} paints` : ps.length === 1 ? "You have this paint" : `You have all ${ps.length} paints`}</span>${toBuy.length ? `<button class="link" data-act="p-wish" data-id="${id}">Add ${toBuy.length === 1 ? "the missing one" : `the missing ${toBuy.length}`} to my wishlist</button>` : ""}</p>${done ? `<p class="meta">${done} of ${plural(steps.length, "step")} done. <button class="link" data-act="p-reset" data-id="${id}">Start over</button></p>` : ""}`;
    if (p.notes) left += `<p class="notes" style="margin-top:14px">${esc(p.notes)}</p>`;
    left += `${steps.length ? `<div class="btns"><a class="btn pri" href="#/bench/${id}">${icon("steps")}Paint it step by step</a>${Object.keys(S().racks).length ? `<a class="btn" href="#/racks/find/${id}">${icon("rack")}Find these on my rack</a>` : ""}</div>` : ""}<div class="btns">${p.photos.length ? `<button class="btn" data-act="pick-photo" data-id="${id}">${icon("drop")}Find paints from the photo</button>` : ""}<button class="btn" data-act="p-photo" data-id="${id}">${icon("camera")}Add photos</button>${p.photos.length > 1 ? `<a class="btn" href="#/compare/${id}">${icon("compare")}Before and after</a><button class="btn" data-act="fm-story" data-id="${id}">${icon("film")}Make a film</button>` : ""}${p.photos.length ? `<a class="btn" href="#/values/${id}">${icon("value")}Check contrast</a>` : ""}${steps.length ? `<a class="btn" href="#/card/${id}">${icon("print")}Print a recipe card</a>` : ""}${spinButton(p)}</div>${Tm.box(p)}${p.spin ? spinView(p.spin) : ""}`;
  }
  const ms = modelsWith(id), from = p.guide && S().guides[p.guide];
  if (!pv.edit && (ms.length || from)) left += `<p class="meta">${from ? `From the guide <a class="link" href="#/guide/${from.id}">${esc(from.name)}</a>. ` : ""}${ms.length ? `Used for ${ms.map((m) => `<a class="link" href="#/model/${m.id}">${esc(m.name)}</a>`).join(", ")}.` : ""}</p>`;
  return h + `<div class="split"><div class="stick">${left}</div></div><div>${recipeParts(p)}<div class="btns"><button class="btn" data-act="sec-add" data-id="${id}">${icon("plus")}Add another part</button></div></div></div>`;
}

export const spinButton = (x) => `<button class="btn" data-act="spin" data-id="${x.id}">${icon("spin")}${x.spin ? "Change 360° view" : "Make a 360° view"}</button>`;
export function sectionSheet(p) {
  const have = new Set(p.sections.map((s) => s.name));
  openSheet(`<h2 id="sheetT">Which part?</h2><div class="btns">${SECTION_IDEAS.filter((x) => !have.has(x)).map((x) => `<button class="btn" data-act="sec-new" data-id="${p.id}" data-v="${x}">${x}</button>`).join("")}</div><form id="secForm" data-id="${p.id}" style="margin-top:18px"><label class="f"><span>Or name it yourself</span><input class="in" name="v" maxlength="40" required></label><button class="btn pri">Add part</button></form>`);
}

// ---------- choose paints for a part ----------
export const pk = { pal: "", sec: "", q: "", own: true };
export function paintSheet(pal, sec) {
  Object.assign(pk, { pal, sec, q: "", own: C.owned().length > 0 });
  const s = recipe(pal).sections.find((x) => x.id === sec);
  openSheet(`<h2 id="sheetT">Paints for ${esc(s?.name || "this part")}</h2><div class="seg" role="group" aria-label="Which paints"><button data-act="pk-own" data-v="1" aria-pressed="${pk.own}">My inventory</button><button data-act="pk-own" data-v="" aria-pressed="${!pk.own}">Every brand</button></div><label class="search">${icon("search")}<input id="pkq" type="search" placeholder="Name, brand or type" aria-label="Search paints" autocomplete="off"></label><div id="pkl">${pkList()}</div><div class="addbar"><button class="btn pri" data-act="close-sheet">Done</button></div>`, "tall");
}
export function pkList() {
  const sec = recipe(pk.pal)?.sections.find((s) => s.id === pk.sec), inn = new Set(sec?.steps.map((s) => s.p));
  const from = pk.own ? C.owned() : C.all(), ps = pk.q ? C.search(pk.q, from) : [...from].sort(C.byColor);
  if (!ps.length) return pk.own && !pk.q ? empty("You haven't added any paints yet", "Switch to Every brand to pick from the full catalog.") : `<p class="lead">No paints match.</p>`;
  return `<ul class="rows">${ps.slice(0, 120).map((p) => `<li class="row"><button class="rmain" data-act="pk-add" data-id="${esc(p.id)}">${pot(p)}<span class="rt"><strong>${esc(p.n)}</strong><small>${esc([p.b, p.r === p.b ? "" : p.r].filter(Boolean).join(", "))}</small>${inn.has(p.id) ? `<b class="flag ok">Added</b>` : ""}</span>${chip(p)}</button></li>`).join("")}</ul>${ps.length > 120 ? `<p class="lead" style="margin-top:12px">Showing 120 of ${ps.length}. Search to narrow it down.</p>` : ""}`;
}
export function choosePalette(p) {
  const ps = palettes();
  openSheet(`<h2 id="sheetT">Add ${esc(p.n)} to…</h2>${ps.map((x) => `<h3 style="margin:16px 0 0">${esc(x.name || "Untitled palette")}</h3><div class="btns" style="margin-top:8px">${x.sections.map((s) => `<button class="btn" data-act="to-sec" data-id="${esc(p.id)}" data-pal="${x.id}" data-sec="${s.id}">${esc(s.name || "Unnamed part")}</button>`).join("")}</div>`).join("")}<div class="btns" style="margin-top:24px"><button class="btn pri" data-act="new-palette" data-id="${esc(p.id)}">${icon("plus")}New palette</button></div>`);
}

// ---------- share picture ----------
export async function shareCard(p) {
  const css = getComputedStyle(document.documentElement), v = (k) => css.getPropertyValue(k).trim(), big = (n) => `${v("--dw")} ${Math.round(n * v("--k"))}px ${v("--disp")}`, txt = (n, w = 500) => `${w} ${n}px "Sofia Semi"`;
  await Promise.all([document.fonts.load(big(60)), document.fonts.load(txt(30))]);
  const W = 1080, pad = 56, secs = p.sections.filter((s) => s.steps.length), ps = palettePaints(p).map(C.paint);
  const url = p.photos[0] && await photoURL(p.photos[0]);
  let im = null; if (url) { im = new Image(); im.src = url; await im.decode(); }
  const ph = im ? Math.round(Math.min(1240, Math.max(640, W * im.height / im.width))) : 0, lh = 84, rowsH = secs.reduce((n, s) => n + 84 + Math.ceil(s.steps.length / 2) * lh, 0);
  const c = document.createElement("canvas"), x = c.getContext("2d");
  x.font = big(72);
  const lines = wrap(x, p.name || "Untitled palette", W - pad * 2);
  c.width = W; c.height = ph + 90 + pad + lines.length * 70 + (p.kit ? 50 : 0) + rowsH + 100;
  x.fillStyle = v("--ground"); x.fillRect(0, 0, W, c.height);
  if (im) { const k = Math.max(W / im.width, ph / im.height), w = im.width * k, h = im.height * k; x.save(); x.beginPath(); x.rect(0, 0, W, ph); x.clip(); x.drawImage(im, (W - w) / 2, (ph - h) / 2, w, h); x.restore(); }
  ps.forEach((q, i) => { x.fillStyle = q.h; x.fillRect(Math.floor(i * W / ps.length), ph, Math.ceil(W / ps.length), 90); });
  let y = ph + 90 + pad + 46;
  x.fillStyle = v("--ink"); x.font = big(72); for (const l of lines) { x.fillText(l, pad, y); y += 70; }
  if (p.kit) { x.fillStyle = v("--dim"); x.font = txt(36); x.fillText(fit(x, p.kit, W - pad * 2), pad, y - 8); y += 50; }
  const cw = (W - pad * 2) / 2;
  for (const s of secs) {
    x.fillStyle = v("--ink"); x.font = big(42); x.fillText(fit(x, s.name, W - pad * 2), pad, y + 22); y += 60;
    s.steps.forEach((st, i) => {
      const q = C.paint(st.p), px = pad + (i % 2) * cw, py = y + Math.floor(i / 2) * lh;
      x.fillStyle = q.h; x.beginPath(); x.roundRect(px, py - 14, 60, 60, 10); x.fill(); x.strokeStyle = "rgba(0,0,0,.25)"; x.lineWidth = 2; x.stroke();
      x.fillStyle = ink(q.h); x.font = big(28); x.textAlign = "center"; x.fillText(i + 1, px + 30, py + 25); x.textAlign = "left";
      x.fillStyle = v("--ink"); x.font = txt(31, 650); x.fillText(fit(x, q.n, cw - 90), px + 76, py + 14);
      x.fillStyle = v("--dim"); x.font = txt(26); x.fillText(fit(x, `${st.role}, ${q.b}`, cw - 90), px + 76, py + 43);
    });
    y += Math.ceil(s.steps.length / 2) * lh + 24;
  }
  x.fillStyle = v("--dim"); x.font = big(32); x.fillText("Painting Plastic", pad, c.height - 40);
  return new Promise((ok) => c.toBlob(ok, "image/png"));
}
function wrap(x, t, w) { const out = []; let l = ""; for (const word of t.split(/\s+/)) { if (l && x.measureText(l + " " + word).width > w) { out.push(l); l = word; } else l = l ? l + " " + word : word; } out.push(fit(x, l, w)); return out.slice(0, 3); }
function fit(x, t, w) { if (x.measureText(t).width <= w) return t; while (t && x.measureText(t + "…").width > w) t = t.slice(0, -1); return t.trimEnd() + "…"; }
export { strip, rows, $ };
