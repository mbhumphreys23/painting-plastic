// Bench tools: match a color, pick from a photo, mix, color wheel, near-twins, coverage, new paints, settings.
import { S, mine, photoURL, recipe, models, total, boxCount } from "./store.js";
import * as Sy from "./sync.js";
import { FAMILIES, HARMONIES, fromWheel, harmony, hex, hsl, ink, lab, mainColors, mixPaint, toWheel } from "./color.js";
import { oldPots } from "./stats.js";
import { BLOCKS, homeOrder } from "./paints.js";
import * as C from "./catalog.js";
import { $, esc, icon, pot, chip, strip, finish, head, empty, plural, rows, row, openSheet } from "./ui.js";

const link = (p) => `#/paint/${encodeURIComponent(p.id)}`;
const flat = (...c) => `<span class="art" style="background:${c.length > 1 ? `linear-gradient(90deg,${c.map((x, i) => `${x} ${100 * i / c.length}% ${100 * (i + 1) / c.length}%`).join(",")})` : c[0]}"></span>`;

const art = (k) => `<span class="art icart">${icon(k)}</span>`;
export function tools() {
  const old = oldPots().length;
  const wheel = `conic-gradient(#B3202A,#E4701E,#EDBE2B,#3B8A45,#178C8C,#2459B0,#6A3A93,#D2558F,#B3202A)`;
  const groups = [
    ["Create", [
      ["tests", art("forge"), "Test model", "Paint a 3D miniature with your own paints."],
      ["mood", art("picture"), "Palette from a picture", "Pull paints out of a film still, box art or a sunset."],
      ["schemes", flat("#4E1218", "#8B1F24", "#C9A050"), "Scheme on a photo", "Try paints on a photo of your own model."],
      ["armies", art("army"), "Armies", "Badges, points and a date to be ready by."],
      ["guides", flat("#8B1A17", "#C6A14A", "#2B4C8C"), "Paint guides", "Follow guides you find online with the paints you have."],
      ["book", flat("#0E3F6B", "#1C6FA8", "#9CC3DD"), "Recipe book", "Ready recipes, matched to your paints."],
    ]],
    ["At the desk", [
      ["session", art("clock"), "How long have you got?", "20 minutes or all evening, planned from your own pile."],
      ["roll", art("dice"), "Roll for it", "Can't choose what to paint? Let the die decide."],
      ["racks", art("rack"), "Rack map", "Find any pot without reading the lids."],
      ["kit", art("brush"), "Supplies", "Brushes, primer and glue: what's wearing out."],
      ["lids", art("print"), "Lid labels", "Print a color sticker for every pot."],
      ["scan", art("scan"), "Scan bottles", "Add paints by barcode, or check what's at home."],
      ["tools/values", art("value"), "Contrast check", "See your model the way the table sees it."],
    ]],
    ["Looking back", [
      ["record", art("medal"), "Service record", "Rank, ribbons, goals and painting days."],
      ["games", art("swords"), "Battle log", "Games played, and how each army is doing."],
      ["journal", art("journal"), "Journal", "Your hobby diary. It mostly writes itself."],
      ["cabinet", art("cabinet"), "Display cabinet", "Everything you've finished, under the lights."],
      ["tools/stats", art("stats"), "My stats", "Time, models, and what your collection is made of."],
      [`year/${new Date().getFullYear()}`, art("year"), "My year in paint", "A look back you can share."],
    ]],
    ["Color", [
      ["tools/match", flat("#7E1F22", "#A83A2E", "#D26B46"), "Match a color", "Pick or tap any color and see the closest paints."],
      ["tools/mix", flat("#2459B0", "#3B7A4F", "#EDBE2B"), "Try a mix", "See roughly what two or three paints make."],
      ["eye", art("sight"), "Train your eye", "Name your paints on sight. Harder than it sounds."],
      ["tools/wheel", `<span class="art" style="background:${wheel};border-radius:50%"></span>`, "Color wheel", "See which of your paints go together."],
      ["tools/twins", flat("#3F6B3B", "#426E3D"), "Near twins", "Paints you own that are almost the same."],
    ]],
    ["The collection", [
      ["tools/range", flat("#C8A24A", "#929C9F"), "What you're missing", "The colors and types you don't have yet."],
      ["tools/pots", art("paints"), "Check old pots", old ? `${plural(old, "pot")} ${old === 1 ? "hasn't" : "haven't"} been checked in a long while.` : "Keeps an eye on paints that may have dried out."],
      ...(fresh().length ? [["tools/new", flat("#6A3A93", "#D2558F"), "New in the shops", "Paints the brands added recently."]] : []),
    ]],
  ];
  return head("Tools") + `<a class="trynow" href="#/try">Things to try${icon("next")}</a>` + groups.map(([g, l]) => `<section class="tgroup"><h2 class="sh">${g}</h2><nav class="tl" aria-label="${g}">${l.map(([k, a, n, d]) => `<a href="#/${k}">${a}<span><strong>${n}</strong><small>${d}</small></span></a>`).join("")}</nav></section>`).join("");
}
export const fresh = () => { const cut = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10); return C.all().filter((p) => p.d && p.d >= cut).sort((a, b) => b.d.localeCompare(a.d)); };

// ---------- match a color ----------
export const mt = { h: "#8F1D1F", kind: "solid", own: false };
export const KINDS = [["solid", "Acrylics"], ["metal", "Metallics"], ["clear", "Washes and contrast"]];
export function matchList(m = mt, tag) {
  const r = C.nearest(m.h, m.own ? C.owned() : C.all().filter(C.current), { kindOf: m.kind, n: 12 });
  if (!r.length) return `<p class="lead">${m.own ? "You don't own any of these yet." : "No paints to compare."}</p>`;
  if (tag) return `<ul class="rows">${r.slice(0, 6).map(({ p, d }) => `<li class="row"><button class="rmain" data-act="${tag}" data-id="${esc(p.id)}">${pot(p)}<span class="rt"><strong>${esc(p.n)}</strong><small>${esc(p.b)}${mine(p.id).own ? ", you own it" : ""}</small><b class="flag">${C.closeness(d)}</b></span>${chip(p)}<span class="ic">${icon("plus")}</span></button></li>`).join("")}</ul>`;
  return rows(r.map((x) => x.p), (p) => ({ extra: `<b class="flag ${mine(p.id).own ? "ok" : ""}">${C.closeness(r.find((x) => x.p === p).d)}${mine(p.id).own ? ", you own it" : ""}</b>` }));
}
export const kindPick = (m, act) => `<div class="seg" role="group" aria-label="Kind of paint">${KINDS.map(([k, l]) => `<button data-act="${act}-kind" data-v="${k}" aria-pressed="${m.kind === k}">${l}</button>`).join("")}</div><div class="bar"><label><input type="checkbox" data-ch="${act}-own" ${m.own ? "checked" : ""} style="width:22px;height:22px;accent-color:var(--act)"> Only paints I own</label></div>`;
export function match() {
  return head("Match a color", { back: "#/tools" }) + `<div class="split"><div class="stick"><div class="swatch" id="mSw" style="background:${mt.h};color:${ink(mt.h)}">${mt.h}</div><label class="f"><span>Color</span><input class="in" type="color" id="mCol" value="${mt.h}"></label><button class="btn pri" data-act="match-photo">${icon("camera")}Pick from a photo</button></div><div style="margin-top:18px">${kindPick(mt, "m")}<div id="mList">${matchList()}</div></div></div>`;
}

// ---------- pick colors from a photo ----------
export const ph = { h: "#808080", kind: "solid", own: true, pal: "", sec: "", ctx: null, mains: [] };
export async function photoPicker(src, { pal = "", sec = "", sw = "" } = {}) {
  const im = new Image(); im.src = src; await im.decode();
  const k = Math.min(1, 900 / Math.max(im.width, im.height)), w = Math.round(im.width * k), h = Math.round(im.height * k);
  const p = recipe(pal);
  Object.assign(ph, { pal, sec: sec || p?.sections[0]?.id || "", own: pal ? C.owned().length > 0 : mt.own });
  openSheet(`<h2 id="sheetT">${pal ? "Find paints from the photo" : sw ? "Tap the dry paint" : "Tap a color"}</h2><p class="lead">Tap or drag on the photo. The circle shows the color under your finger.${sw ? " Daylight gives the truest color." : ""}</p><div class="picker" id="phBox"><canvas id="phC" width="${w}" height="${h}"></canvas><span class="dot" id="phDot" hidden></span></div><div class="dots" id="phMains" role="group" aria-label="Main colors in the photo"></div>${pal ? `<label class="f"><span>Add to</span><select data-ch="ph-sec">${p.sections.map((s) => `<option value="${s.id}" ${s.id === ph.sec ? "selected" : ""}>${esc(s.name || "Unnamed part")}</option>`).join("")}</select></label>${kindPick(ph, "ph")}<div id="phList"></div>` : ""}<div class="addbar"><button class="btn pri" data-act="${pal ? "close-sheet" : sw ? "swatch-use" : "match-use"}" data-id="${esc(sw)}">${pal ? "Done" : sw ? "Use this color for this paint" : "Match this color"}</button></div>`, "tall");
  const c = $("#phC"), x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(im, 0, 0, w, h); ph.ctx = x;
  const s = document.createElement("canvas"), sk = Math.min(1, 120 / Math.max(w, h)); s.width = Math.max(8, Math.round(w * sk)); s.height = Math.max(8, Math.round(h * sk));
  const sx = s.getContext("2d"); sx.drawImage(im, 0, 0, s.width, s.height);
  ph.mains = mainColors(sx.getImageData(0, 0, s.width, s.height));
  $("#phMains").innerHTML = ph.mains.map((m) => `<button data-act="ph-main" data-v="${m}" style="background:${m}" aria-label="Color ${m}"></button>`).join("");
  let on = false;
  const at = (e) => { const b = c.getBoundingClientRect(), r = Math.min(b.width / w, b.height / h), ox = (b.width - w * r) / 2, oy = (b.height - h * r) / 2, px = (e.clientX - b.left - ox) / r, py = (e.clientY - b.top - oy) / r; if (px < 0 || py < 0 || px >= w || py >= h) return; sample(px, py); const d = $("#phDot"), bb = $("#phBox").getBoundingClientRect(); d.hidden = false; d.style.left = e.clientX - bb.left + "px"; d.style.top = e.clientY - bb.top - (e.pointerType === "touch" ? 46 : 0) + "px"; d.style.background = ph.h; };
  c.onpointerdown = (e) => { on = true; c.setPointerCapture(e.pointerId); at(e); }; c.onpointermove = (e) => on && at(e); c.onpointerup = c.onpointercancel = () => { if (on) { on = false; setPick(ph.h); } };
  if (ph.mains[0]) setPick(ph.mains[0]);
}
function sample(px, py) {
  const n = 7, d = ph.ctx.getImageData(Math.max(0, Math.round(px) - 3), Math.max(0, Math.round(py) - 3), n, n).data, m = [0, 1, 2].map((i) => { const v = []; for (let j = i; j < d.length; j += 4) if (d[j - i + 3]) v.push(d[j]); return v.sort((a, b) => a - b)[v.length >> 1] ?? 0; });
  ph.h = hex(...m);
}
export function setPick(h) {
  ph.h = h;
  $("#phMains")?.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === h));
  const l = $("#phList"); if (l) l.innerHTML = `<div class="swatch" style="height:64px;background:${h};color:${ink(h)}">${h}</div>${matchList(ph, "ph-add")}`;
}
export const palettePhoto = async (p) => photoURL(p.photos[0]);

// ---------- mixer ----------
export const mx = { parts: [] };
export function mixer() {
  const ps = mx.parts.map((x) => ({ ...x, paint: C.paint(x.id) })), h = ps.length > 1 ? mixPaint(ps.map((x) => ({ h: x.paint.h, parts: x.n }))) : null;
  let out = head("Try a mix", { back: "#/tools", lead: "A rough guide. Real pigments surprise you, so test on your palette first." }) + `<div class="split"><div>`;
  out += h ? `<div class="swatch" style="background:${h};color:${ink(h)}">${ps.map((x) => x.n).join(" : ")}</div>` : "";
  out += `<div>${ps.map((x, i) => `<div class="mixp">${chip(x.paint)}<span class="rt"><strong>${esc(x.paint.n)}</strong><small>${esc(x.paint.b)}</small></span><span class="cnt"><button class="ib" data-act="mx-less" data-v="${i}" aria-label="${x.n > 1 ? "One part less" : "Remove"} ${esc(x.paint.n)}">${x.n > 1 ? "−" : icon("x")}</button><b>${x.n}</b><button class="ib" data-act="mx-more" data-v="${i}" aria-label="One part more ${esc(x.paint.n)}">${icon("plus")}</button></span></div>`).join("")}</div>`;
  out += `<div class="btns">${ps.length < 4 ? `<button class="btn ${ps.length < 2 ? "pri" : ""}" data-act="mx-add">${icon("plus")}Add ${ps.length ? "another" : "a"} paint</button>` : ""}${h ? `<button class="btn" data-act="mx-save">Save this mix as a paint</button>` : ""}</div></div><div>`;
  if (h) out += `<section><h2 class="sh">Or skip the mixing</h2>${matchList({ h, kind: "solid", own: false })}</section>`;
  return out + `</div></div>`;
}
export function mixSheet() {
  openSheet(`<h2 id="sheetT">Add to the mix</h2><label class="search">${icon("search")}<input id="mxq" type="search" placeholder="Search paints" aria-label="Search paints" autocomplete="off"></label><div id="mxl">${mixList("")}</div>`, "tall");
}
export const mixList = (q) => { const own = C.owned(), from = q || !own.length ? C.all() : own; return `<ul class="rows">${(q ? C.search(q, from) : [...from].sort(C.byColor)).slice(0, 100).map((p) => row(p, { act: "mx-pick" })).join("")}</ul>`; };

// ---------- color wheel ----------
export const wh = { id: "", how: "opposite", all: false };
/** The chosen paint and the paints nearest each color that goes with it. */
export function harmonize() {
  const own = C.owned(), base = C.paint(wh.id), from = (wh.all ? C.all().filter(C.current) : own).filter((p) => C.kind(p) === "solid" && p.id !== base.id), used = new Set();
  return harmony(base.h, wh.how).map((h) => { const hit = C.nearest(h, from, { n: 8 }).find((x) => !used.has(x.p.id)); if (hit) used.add(hit.p.id); return { h, p: hit?.p, d: hit?.d }; });
}
export function wheel() {
  const ps = C.owned(), R = 250;
  if (ps.length < 3) return head("Color wheel", { back: "#/tools" }) + empty("Your wheel needs paints", "Mark at least three paints as owned and they appear here by hue.", `<a class="btn pri" href="#/catalog">Open the catalog</a>`);
  if (!ps.some((p) => p.id === wh.id)) { const vivid = ps.filter((p) => C.kind(p) === "solid").sort((a, b) => Math.hypot(...lab(b.h).slice(1)) - Math.hypot(...lab(a.h).slice(1))); wh.id = (vivid[0] || ps[0]).id; }
  const spot = (h) => { const [hu] = hsl(h), [, a, b] = lab(h), r = 40 + Math.min(1, Math.hypot(a, b) / 78) * (R - 62), t = (toWheel(hu) - 90) * Math.PI / 180; return { x: R + Math.cos(t) * r, y: R + Math.sin(t) * r }; };
  const dots = ps.map((p) => ({ p, ...spot(p.h) }));
  for (let i = 0; i < 24; i++) for (let a = 0; a < dots.length; a++) for (let b = a + 1; b < dots.length; b++) { const dx = dots[b].x - dots[a].x, dy = dots[b].y - dots[a].y, d = Math.hypot(dx, dy) || 0.1, m = 17 - d; if (m > 0) { const k = m / d / 4; dots[a].x -= dx * k; dots[a].y -= dy * k; dots[b].x += dx * k; dots[b].y += dy * k; } }
  const ring = Array.from({ length: 72 }, (_, i) => { const a = (i * 5 - 92.5) * Math.PI / 180, b = a + 0.09, P = (t, r) => `${(R + Math.cos(t) * r).toFixed(1)} ${(R + Math.sin(t) * r).toFixed(1)}`; return `<path d="M${P(a, R)}A${R} ${R} 0 0 1 ${P(b, R)}L${P(b, R - 14)}A${R - 14} ${R - 14} 0 0 0 ${P(a, R - 14)}Z" fill="hsl(${fromWheel(i * 5).toFixed(0)} 66% 46%)"/>`; }).join("");
  const base = C.paint(wh.id), set = harmonize(), missing = FAMILIES.filter(([k]) => !ps.some((p) => C.fam(p) === k)).map((f) => f[1].toLowerCase());
  const rim = (h) => { const t = (toWheel(hsl(h)[0]) - 90) * Math.PI / 180; return `${(R + Math.cos(t) * (R - 16)).toFixed(1)} ${(R + Math.sin(t) * (R - 16)).toFixed(1)}`; };
  const spokes = (wh.how === "mono" ? [base.h] : [base.h, ...set.map((x) => x.h)]).map((h) => `<path d="M${R} ${R}L${rim(h)}" class="spoke"/>`).join("");
  const parts = [[base, "Your main color"], ...set.map((x) => [x.p, x.p ? C.closeness(x.d) : "Nothing close", x.h])];
  const svg = `<svg class="wheel" viewBox="-6 -6 512 512" role="group" aria-label="Your paints by hue">${ring}${spokes}${dots.sort((a, b) => (a.p.id === wh.id) - (b.p.id === wh.id)).map(({ p, x, y }) => `<circle role="button" tabindex="0" data-act="wh-base" data-id="${esc(p.id)}" aria-label="${esc(p.n)}" aria-pressed="${p.id === wh.id}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${p.id === wh.id ? 17 : 11}" fill="${p.h}"/>`).join("")}</svg>`;
  return head("Color wheel", { back: "#/tools", lead: "Tap one of your paints to build a scheme around it. Strong colors sit near the rim, muted ones near the middle." }) + `<div class="split"><div>${svg}</div><div><div class="pills wrap" role="group" aria-label="Kind of scheme" style="margin-top:18px">${HARMONIES.map(([k, l]) => `<button data-act="wh-how" data-v="${k}" aria-pressed="${wh.how === k}">${l}</button>`).join("")}</div>
<div class="bar"><label><input type="checkbox" class="cb" data-ch="wh-all" ${wh.all ? "" : "checked"}> Only paints I own</label></div>
<ul class="rows">${parts.map(([p, say, want], i) => (p ? `<li class="row"><a class="rmain" href="${link(p)}">${want ? `<span class="seam"><i style="background:${want}"></i><i style="background:${finish(p)}"></i></span>` : `<span class="seam"><i style="background:${finish(p)}"></i></span>`}<span class="rt"><strong>${esc(p.n)}</strong><small>${esc(p.b)}</small><b class="flag ${mine(p.id).own ? "ok" : ""}">${i ? `${say} to the ideal color` : say}</b></span>${pot(p)}</a></li>` : `<li class="row"><span class="rmain"><span class="seam"><i style="background:${want}"></i><i class="gap"></i></span><span class="rt"><strong>${say}</strong></span></span></li>`)).join("")}</ul>
<div class="btns"><button class="btn pri" data-act="wh-use">Start a palette with these</button></div>${missing.length ? `<p class="lead" style="margin-top:16px">You own no ${missing.length > 1 ? missing.slice(0, -1).join(", ") + " or " + missing.at(-1) : missing[0]}.</p>` : ""}</div></div>`;
}

// ---------- near twins ----------
export function twins() {
  const ps = C.owned(), out = [], labs = ps.map((p) => lab(p.h));
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    if (Math.abs(labs[i][0] - labs[j][0]) > 6 || C.kind(ps[i]) !== C.kind(ps[j])) continue;
    const m = C.nearest(ps[i].h, [ps[j]], { kindOf: C.kind(ps[i]), n: 1 })[0]; if (m?.d < 3) out.push([ps[i], ps[j], m.d]);
  }
  out.sort((a, b) => a[2] - b[2]);
  return head("Near twins", { back: "#/tools", lead: out.length ? "These are close enough to stand in for each other. Handy when one runs out, and a hint not to rebuy both." : "" }) + (out.length ? out.slice(0, 60).map(([a, b, d]) => `<div class="pair">${[a, b].map((p) => `<a href="${link(p)}" style="background:${p.h};color:${ink(p.h)}">${esc(p.n)}<small>${esc(p.b)}</small></a>`).join("")}</div>`).join("") : empty("No near twins", ps.length ? "Every paint you own is a distinct color." : "Mark the paints you own and any doubles show up here."));
}

// ---------- coverage ----------
export function coverage() {
  const own = C.owned(), all = C.all().filter((p) => C.kind(p) === "solid");
  const bar = (label, n, max, col, hint) => `<div style="margin-bottom:14px"><div class="sh" style="margin:0"><strong>${label}</strong><span>${n}</span></div><span class="meter" style="display:block"><i style="width:${max ? 100 * n / max : 0}%;${col ? `background:${col}` : ""}"></i></span>${hint || ""}</div>`;
  const fams = FAMILIES.map(([k, l, c]) => [k, l, c, own.filter((p) => C.fam(p) === k).length]), mf = Math.max(1, ...fams.map((f) => f[3]));
  const types = Object.entries(C.TYPES).map(([k, l]) => [l, own.filter((p) => p.t === k).length]).filter((x) => x[1] || ["Wash", "Metallic", "Primer", "Contrast"].includes(x[0])), mtp = Math.max(1, ...types.map((x) => x[1]));
  const gaps = own.length > 5 ? fams.filter((f) => !f[3]).map(([k, , c]) => C.nearest(c, all.filter((p) => C.current(p) && C.fam(p) === k), { n: 1 })[0]?.p).filter(Boolean) : [];
  return head("What you're missing", { back: "#/tools" }) + `<div class="split"><div><h2 class="sh">Colors you own</h2>${fams.map(([, l, c, n]) => bar(l, n, mf, c)).join("")}</div><div>${gaps.length ? `<h2 class="sh">To fill the gaps</h2>${rows(gaps, { tick: true })}<br>` : ""}<h2 class="sh">Types you own</h2>${types.map(([l, n]) => bar(l, n, mtp)).join("")}</div></div>`;
}
export const news = () => head("New in the shops", { back: "#/tools" }) + rows(fresh().slice(0, 150), { tick: true });

// ---------- settings ----------
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? `${plural(m, "minute")} ago` : new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }); };
export function syncLine() {
  const s = Sy.now(), a = Sy.account(), last = a?.last ? `Last synced ${ago(a.last)}.` : "";
  return s.state === "busy" ? `<strong>${esc(s.msg || "Syncing")}…</strong>` : s.state === "ok" ? `<strong>Up to date.</strong> ${last}` : `${esc(s.msg || "Waiting to sync.")} ${last}`;
}
function syncing() {
  const a = Sy.account();
  if (a) return `<section><h2 class="sh">Sync between devices</h2><p id="syncNow" role="status">${syncLine()}</p><p class="lead">Changes here carry over to every device you connect, through your private <a class="link" href="https://github.com/${esc(a.owner)}/${Sy.REPO}" target="_blank" rel="noopener">${Sy.REPO}</a> repo. To add a device, copy the key and paste it in Settings there. Treat it like a password.</p><div class="btns"><button class="btn pri" data-act="sync-now">Sync now</button><button class="btn" data-act="sync-key">Copy key</button><button class="btn" data-act="sync-off">Stop syncing</button></div></section>`;
  const make = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: "Painting Plastic sync", description: "Lets the Painting Plastic app sync between devices", expires_in: "none", contents: "write" })}`;
  const repo = `https://github.com/new?${new URLSearchParams({ name: Sy.REPO, visibility: "private" })}`;
  return `<section><h2 class="sh">Sync between devices</h2><p class="lead">Make a change on one device and it shows up on the others. Your collection is kept in a private GitHub repo named ${Sy.REPO}. The first time, what's on each device is combined.</p>
<ol class="lead steps"><li><a class="link" href="${esc(repo)}" target="_blank" rel="noopener">Make the private repo</a> on GitHub, if you haven't yet. The name is filled in, so check that it says Private and press Create repository.</li><li><a class="link" href="${esc(make)}" target="_blank" rel="noopener">Make a key on GitHub</a>. Under Repository access, choose Only select repositories, then ${Sy.REPO}. Then press Generate token and copy it.</li><li>Paste the key here.</li><li>Do step 3 on your other device with the same key.</li></ol>
<form id="syncForm"><label class="f"><span>Key</span><input class="in" name="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…" required></label><p id="syncErr" role="alert"></p><div class="btns"><button class="btn pri">Connect</button></div></form></section>`;
}
const size = () => { try { return localStorage.getItem("painting-plastic-text") || ""; } catch { return ""; } };
function yours(st) {
  const ac = st.set.accent, h = homeOrder(), all = [...h, ...BLOCKS.map((b) => b[0]).filter((k) => !h.includes(k))], name = Object.fromEntries(BLOCKS);
  return `<section><h2 class="sh">Make it yours</h2><label class="f"><span>Your name</span><input class="in" id="myName" value="${esc(st.set.name || "")}" maxlength="40" placeholder="Goes on your service record"></label>
<div class="setrow"><span class="rt"><strong>Accent color</strong><small>${ac ? esc(C.paint(ac.id).n) : "The setting's own. Swap it for any paint you like"}</small></span><button class="btn" data-act="accent"><i class="chip" style="background:var(--act)"></i>Change</button></div>
<div class="setrow col"><span class="rt"><strong>Text size</strong><small>Just for this device</small></span><div class="seg" role="group" aria-label="Text size">${[["small", "Small"], ["", "Normal"], ["big", "Large"], ["huge", "Largest"]].map(([k, l]) => `<button data-act="text-size" data-v="${k}" aria-pressed="${size() === k}">${l}</button>`).join("")}</div></div>
<div class="setrow col"><span class="rt"><strong>The app opens on</strong></span><div class="seg" role="group" aria-label="The app opens on">${[["last", "My last project"], ["home", "Home"]].map(([k, l]) => `<button data-act="start-on" data-v="${k}" aria-pressed="${(st.set.start || "last") === k}">${l}</button>`).join("")}</div></div></section>
<section><h2 class="sh">What Home shows</h2><ul class="rows">${all.map((k) => { const on = h.includes(k), i = h.indexOf(k); return `<li class="row setrow ${on ? "" : "isoff"}"><span class="rt"><strong>${name[k]}</strong></span>${on ? `<button class="ib" data-act="home-up" data-v="${k}" aria-label="Move ${name[k].toLowerCase()} up" ${i ? "" : "disabled"}>${icon("up")}</button>` : ""}<button class="tick" data-act="home-on" data-v="${k}" aria-pressed="${on}" aria-label="Show ${name[k].toLowerCase()}">${icon(on ? "check" : "plus")}</button></li>`; }).join("")}</ul></section>`;
}
export function settings() {
  const on = S().set.look || "scifi", st = S();
  const looks = [["scifi", "Sci-fi", "Cold steel and rust orange", ["#e8703a", "#8c979a", "#3f6f7a"]], ["fantasy", "Fantasy", "Old ink and dried blood", ["#c5493a", "#b08d57", "#4a5a3a"]], ["historical", "Historical", "Olive drab over a map", ["#d8a93a", "#6b7048", "#8a6a4a"]]];
  return head("Settings", { back: "#/" }) + `<h2 class="sh">Setting</h2><div class="looks" role="group" aria-label="Setting">${looks.map(([k, l, d, cs]) => `<button data-look="${k}" data-act="look" data-v="${k}" aria-pressed="${on === k}"><strong>${l}</strong><small>${d}</small>${strip(cs.map((h) => ({ h })))}</button>`).join("")}</div><p class="lead" style="margin-top:12px">Changes the lettering and colors on every screen. It carries over to your synced devices.</p>
${yours(st)}
${syncing()}
<section><h2 class="sh">Import paints</h2><p class="lead">Coming from another paint app, such as paintRack? Bring your collection in from a CSV file.</p><div class="btns"><a class="btn" href="#/import">Import from another app</a></div></section>
<section><h2 class="sh">Export to a spreadsheet</h2><p class="lead">Every paint you own or want, with counts, dates and notes. Opens in Excel, Google Sheets or Numbers, and this app can import it again.</p><div class="btns"><button class="btn" data-act="export-csv" data-v="all">Save as a spreadsheet</button></div></section>
<section><h2 class="sh">Backup</h2><p class="lead">${Sy.account() ? "Your collection is synced, but a file of your own is a good extra copy." : "Your paints, models, guides, palettes and photos are saved only on this device. Save a backup file now and then, and use it to move to a new phone."}</p><div class="btns"><button class="btn pri" data-act="backup">Save a backup</button><button class="btn" data-act="restore">Restore from a backup</button></div></section>
<section><h2 class="sh">What's saved here</h2><p>${plural(Object.values(st.paints).filter((p) => p.own).length, "paint")}, ${plural(models().reduce((n, m) => n + total(m), 0), "model")}, ${plural(boxCount(), "unopened box", "unopened boxes")}, ${plural(Object.keys(st.guides).length, "guide")} and ${plural(Object.keys(st.palettes).length, "palette")}. ${plural([st.palettes, st.guides, st.models, st.boxes].flatMap((o) => Object.values(o)).reduce((n, p) => n + p.photos.length, 0), "photo")}.</p></section>
<section><h2 class="sh">About the colors</h2><p class="lead">The catalog has ${C.all().length.toLocaleString()} paints. On-screen colors are approximate. Barcodes, stock and box pictures come from hobby shops' public pages. This is a personal hobby app and isn't connected to any of the paint brands or guide authors. <a class="link" href="pipeline/sources/README.md">Color data credits</a></p></section>`;
}
export { finish };
