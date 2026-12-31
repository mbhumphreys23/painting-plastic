// Unopened boxes: what's still in the shrink-wrap, sorted by game, each with a picture found by searching the web.
import { S, boxes, boxCount, newBox, editBox, addPhoto } from "./store.js";
import { shot, invHead } from "./paints.js";
import { $, esc, icon, head, searchBox, empty, plural, openSheet, closeSheet, toast, fillPhotos } from "./ui.js";
import * as F from "./boxfind.js";

export const bv = { q: "", by: "game", edit: false };
const BY = [["game", "Game"], ["name", "A to Z"], ["new", "Recently added"], ["old", "Waiting longest"]];

const card = (b, plain) => `<a class="pal" href="#/box/${b.id}">${b.photos[0] ? shot(b.photos[0]) : `<span class="shot"><span class="nophoto">${icon("box")}</span></span>`}${b.qty > 1 ? `<span class="times" aria-label="${b.qty} of these">×${b.qty}</span>` : ""}<strong>${esc(b.name || "Unnamed box")}</strong><small>${esc((plain ? [b.army] : [b.game, b.army]).filter(Boolean).join(", "))}</small></a>`;
export function shelf() {
  const w = bv.q.trim().toLowerCase().split(/\s+/).filter(Boolean), bs = boxes().filter((b) => w.every((x) => `${b.name} ${b.game} ${b.army} ${b.spot} ${b.notes}`.toLowerCase().includes(x)));
  if (!bs.length) return `<p class="lead">No boxes match.</p>`;
  const az = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }), grid = (l, plain) => `<div class="pals boxes">${l.map((b) => card(b, plain)).join("")}</div>`;
  if (bv.by === "old") bs.reverse(); // they come newest first
  if (bv.by === "name") bs.sort(az);
  if (bv.by !== "game") return grid(bs);
  const g = new Map(); for (const b of bs.sort(az)) { const k = b.game.trim(); g.has(k) ? g.get(k).push(b) : g.set(k, [b]); }
  return [...g.keys()].sort((a, b) => !a - !b || a.localeCompare(b)).map((k) => `<div class="grp"><h2 class="gh"><span>${esc(k || "No game set")}</span><small>${g.get(k).reduce((n, b) => n + b.qty, 0)}</small></h2>${grid(g.get(k), true)}</div>`).join("");
}
export function list() {
  const n = boxCount(), games = new Set(boxes().map((b) => b.game.trim()).filter(Boolean)).size, inside = boxes().reduce((k, b) => k + b.qty * (b.size || 0), 0);
  const h = invHead("boxes");
  if (!n) return h + empty("Track your unopened boxes", "Type what's on the box and the app looks for its picture. When you open one, its models move into your inventory.", `<a class="btn pri" href="#/new-box">Add a box</a>`);
  return h + `<div class="split-top"><div class="tallyline"><p class="big-line">${plural(n, "unopened box", "unopened boxes")}${games > 1 ? ` across ${games} games` : ""}</p>${inside ? `<p class="meta">At least ${plural(inside, "model")} inside</p>` : ""}</div><div class="btns"><a class="btn pri" href="#/new-box">${icon("plus")}Add a box</a></div></div>${boxes().length > 5 ? searchBox("Search my boxes", bv.q) : ""}<div class="bar"><label>Sort by<select data-ch="b-by">${BY.map(([k, l]) => `<option value="${k}" ${bv.by === k ? "selected" : ""}>${l}</option>`).join("")}</select></label></div><div id="list">${shelf()}</div>`;
}

// ---------- adding ----------
const known = (key, more = []) => [...new Set([...[...Object.values(S().boxes), ...Object.values(S().models)].map((x) => (x[key] || "").trim()).filter(Boolean), ...more])].sort().map((x) => `<option>${esc(x)}</option>`).join("");
const f = (attr, k, l, v, ph, more = "") => `<label class="f"><span>${l}</span><input class="in" ${attr}="${attr === "data-in" ? "b-" : ""}${k}" name="${k}" maxlength="120" value="${esc(v ?? "")}" placeholder="${ph}" autocomplete="off" ${more}></label>`;
const rest = (attr, b) => `<div class="two">${f(attr, "game", "Game", b.game, "Warhammer 40,000", 'list="dl-bg"')}${f(attr, "army", "Army or faction", b.army, "Tyranids", 'list="dl-ba"')}</div><datalist id="dl-bg">${known("game", F.GAME_NAMES)}</datalist><datalist id="dl-ba">${known("army")}</datalist><datalist id="dl-bs">${known("spot")}</datalist>`;
const num = (attr, k, l, v, min, ph = "") => f(attr, k, l, v, ph, `type="number" min="${min}" max="500" inputmode="numeric"`);

// What's being added, or the box whose picture is being changed (`id`). Kept here so a redraw loses nothing.
const blank = () => ({ id: null, name: "", game: "", army: "", spot: "", qty: 1, size: "", auto: true, own: false, pick: null, finds: [], left: 0, said: "", all: false, saving: false });
export let nb = blank();
let timer = 0, run = null, going = null;
export function reset() { clearTimeout(timer); run?.abort(); run = going = null; nb = blank(); }
export const wanting = () => !!$("#boxFound");

export function form() {
  if (nb.id) reset();
  return head("Add a box", { back: "#/boxes" }) + `<form id="boxForm" class="boxform">${f("data-nb", "name", "What's on the box", nb.name, "Combat Patrol Tyranids", "required")}${rest("data-nb", nb)}<div id="boxFound">${found()}</div><div class="two">${num("data-nb", "qty", "How many of this box", nb.qty, 1)}${num("data-nb", "size", "Models in each", nb.size, 0, "If you know")}</div>${f("data-nb", "spot", "Where it's kept", nb.spot, "Closet, top shelf", 'list="dl-bs"')}<button class="btn pri" id="boxSave">Add to my boxes</button></form>`;
}
const tile = (on, act, pic, title, by) => `<button type="button" ${act} aria-pressed="${on}">${pic}${on ? `<i class="on">${icon("check")}</i>` : ""}<span>${title}</span>${by ? `<small>${by}</small>` : ""}</button>`;
function found() {
  const few = nb.id || nb.all ? nb.finds : nb.finds.filter((x, i) => i < 6 || x.u === nb.pick?.u), p = nb.pick, any = nb.finds.length, long = nb.name.trim().length > 2;
  const say = nb.said || (!long ? "Type the name above and pictures show up here." : nb.left && !any ? "Looking for pictures…" : !any ? "No pictures found. Try fewer words, or bring your own." : p?.ph ? "Using your picture." : p ? (nb.auto ? "This looks like the one. Tap another if it isn't." : "Using the one you picked.") : nb.id ? "Tap the one that's yours." : nb.auto ? "Nothing matches every word. Tap one if it's yours." : "No picture picked.");
  let tiles = p?.ph ? tile(true, `data-act="b-again"`, `<img data-ph="${esc(p.ph)}" alt="">`, "Your picture", "") : "";
  tiles += few.map((x) => tile(p?.u === x.u, `data-act="b-pick" data-u="${esc(x.u)}"`, `<img src="${esc(F.thumb(x.u))}" alt="" loading="lazy" referrerpolicy="no-referrer">`, esc(x.title), esc(x.shop))).join("");
  if (any && !nb.id) tiles += tile(!p, `data-act="b-none"`, `<span class="none">${icon("x")}</span>`, "No picture", "");
  return `<div class="findhead"><h2>Picture</h2><p role="status">${esc(say)}</p></div>${tiles ? `<div class="finds">${tiles}</div>` : ""}<div class="btns">${few.length < nb.finds.length ? `<button type="button" class="btn sm" data-act="b-all">Show ${nb.finds.length - few.length} more</button>` : ""}${long ? `<a class="btn sm" href="${esc(F.googleImages(nb.name, nb.game))}" target="_blank" rel="noopener noreferrer">${icon("search")}Google Images</a>` : ""}${navigator.clipboard?.read ? `<button type="button" class="btn sm" data-act="b-paste">${icon("copy")}Paste a copied picture</button>` : ""}<button type="button" class="btn sm" data-act="b-file">${icon("camera")}Use my own photo</button></div>`;
}
const draw = () => { const e = $("#boxFound"); if (!e) return; const y = document.activeElement?.dataset?.u; e.innerHTML = found(); fillPhotos(e); if (y) e.querySelector(`[data-u="${CSS.escape(y)}"]`)?.focus({ preventScroll: true }); };

export function typed(k, v) {
  nb[k] = v;
  if (k === "game") nb.own = !!v;
  if (k === "name" || k === "game") { if (!nb.pick?.ph && k === "name") nb.auto = true; look(600); }
}
/** Searches after a pause in typing, and picks the best match until the person picks for themselves. */
export function look(ms = 600) {
  clearTimeout(timer); run?.abort(); run = null; nb.said = "";
  const me = nb, name = me.name.trim();
  if (name.length < 3) { me.finds = []; me.left = 0; if (me.auto) me.pick = null; going = null; draw(); return; }
  me.left = 1; if (!me.finds.length) draw();
  going = new Promise((done) => {
    timer = setTimeout(async () => {
      const c = (run = new AbortController());
      try {
        await F.search(name, me.game, (l, left) => {
          if (nb !== me) return;
          me.finds = l; me.left = left;
          if (me.auto && !me.id) { me.pick = l[0]?.full ? { u: l[0].u } : null; if (!me.own) guess(l[0]); }
          if (l.length || !left) draw();
        }, c.signal);
      } catch (e) { if (nb === me) { me.finds = []; me.left = 0; if (me.auto) me.pick = null; me.said = e.message; draw(); } }
      done();
    }, ms);
  });
}
// The shop's title usually says which game it is, so the empty game box fills itself in.
function guess(x) { const g = x?.full ? F.gameOf(`${nb.name} ${x.title} ${x.type}`) : "", e = $("[data-nb=game]"); if (e && document.activeElement !== e) e.value = nb.game = g; }
export const showAll = () => { nb.all = true; draw(); $("#boxFound .finds button:nth-child(7)")?.focus({ preventScroll: true }); };
export async function choose(p) {
  nb.auto = false; nb.said = ""; nb.pick = p;
  if (!nb.id) return draw();
  const me = nb; me.said = "Getting the picture…"; draw();
  try { await put(me.id, await addPhoto(await F.fetchPicture(p.u), 1200)); } catch { if (nb === me) { me.said = "That picture couldn't be fetched. Try another."; me.pick = null; draw(); } }
}
async function put(id, ph) { editBox(id, (b) => { b.photos = [ph]; }); closeSheet(); toast("Picture saved"); }
/** A picture from the camera roll or the clipboard. */
export async function take(file) {
  const me = nb;
  try { const ph = await addPhoto(file, 1200); if (nb !== me) return; if (me.id) return await put(me.id, ph); me.auto = false; me.said = ""; me.pick = { ph }; draw(); } catch (e) { toast(e.message || "That picture couldn't be used."); }
}
/** Lets go of a picture of your own and goes back to the ones found. */
export function unown() { nb.auto = true; nb.pick = nb.finds[0]?.full ? { u: nb.finds[0].u } : null; draw(); }
export async function paste() {
  let items; try { items = await navigator.clipboard.read(); } catch { return toast("The app wasn't allowed to read what you copied."); }
  for (const it of items) { const t = it.types.find((x) => x.startsWith("image/")); if (t) return take(await it.getType(t)); }
  const it = items.find((x) => x.types.includes("text/plain")), url = it && (await (await it.getType("text/plain")).text()).trim();
  if (/^https:\/\/\S+$/.test(url || "")) try { return await take(await F.fetchPicture(url)); } catch { return toast("That's a link, and its site won't share the picture. Open it, hold down on the picture and choose Copy image."); }
  toast("There's no picture copied yet. Hold down on one and choose Copy image.");
}
export async function submit() {
  const me = nb, name = me.name.trim(), go = $("#boxSave"); if (!name || me.saving) return null;
  me.saving = true; if (go) { go.disabled = true; go.textContent = "Adding…"; }
  // Tapped before the shops answered: give them a moment.
  if (me.auto && me.left && going) await Promise.race([going, new Promise((ok) => setTimeout(ok, 5000))]);
  let ph = me.pick?.ph, lost = false;
  if (me.pick?.u) try { ph = await addPhoto(await F.fetchPicture(me.pick.u), 1200); } catch { lost = true; }
  const whole = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(+v) || lo));
  const b = newBox({ name, game: me.game.trim(), army: me.army.trim(), spot: me.spot.trim(), qty: whole(me.qty, 1, 99), size: whole(me.size, 0, 500), photos: ph ? [ph] : [] });
  toast(lost ? `${name} added, but its picture couldn't be saved. Open it to try again.` : `${name} added`);
  if (nb !== me) return null; // moved to another screen meanwhile
  return b;
}

// ---------- one box ----------
export function box(id) {
  const b = S().boxes[id]; if (!b) return head("Box not found", { back: "#/boxes" });
  const ph = b.photos[0];
  const left = `<div class="big boxpic">${ph ? `<button data-act="zoom" data-ph="${esc(ph)}" aria-label="Open the picture larger">${shot(ph)}</button>` : `<button class="nophoto" data-act="b-pic" data-id="${id}">${icon("search")}Find a picture</button>`}</div>`;
  const right = bv.edit ? `<div class="under">${f("data-in", "name", "Name", b.name, "Combat Patrol Tyranids")}${rest("data-in", b)}<div class="two">${num("data-in", "size", "Models in each", b.size || "", 0, "If you know")}${f("data-in", "spot", "Where it's kept", b.spot, "Closet, top shelf", 'list="dl-bs"')}</div><label class="f"><span>Notes</span><textarea class="in" data-in="b-notes" placeholder="Price paid, who it's from, what it's for…">${esc(b.notes)}</textarea></label><div class="btns"><button class="btn" data-act="b-pic" data-id="${id}">${icon("search")}${ph ? "Change the picture" : "Find a picture"}</button><button class="btn bad" data-act="b-del" data-id="${id}">${icon("trash")}Remove</button></div></div>`
    : `<div class="under"><h1>${esc(b.name || "Unnamed box")}</h1><p class="meta">${esc([b.game, b.army].filter(Boolean).join(", "))}</p>${b.size ? `<p class="meta">${plural(b.size, "model")} in each box</p>` : ""}${b.spot ? `<p class="meta">Kept in: ${esc(b.spot)}</p>` : ""}<p class="meta">On the shelf since ${esc(new Date(b.created).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" }))}</p>${b.notes ? `<p class="notes">${esc(b.notes)}</p>` : ""}</div><section><div class="sh"><h2>${plural(b.qty, "unopened box", "unopened boxes")}</h2><span class="cnt"><button class="ib" data-act="b-qty" data-id="${id}" data-by="-1" aria-label="One box fewer" ${b.qty < 2 ? "disabled" : ""}>${icon("minus")}</button><b>${b.qty}</b><button class="ib" data-act="b-qty" data-id="${id}" data-by="1" aria-label="One more box">${icon("plus")}</button></span></div><div class="btns"><button class="btn pri" data-act="b-open" data-id="${id}">${icon("box")}I opened ${b.qty > 1 ? "one" : "it"}</button>${ph ? "" : `<button class="btn" data-act="b-pic" data-id="${id}">${icon("search")}Find a picture</button>`}</div></section>`;
  return head("", { back: "#/boxes", right: `<button class="btn ${bv.edit ? "pri" : ""}" data-act="b-edit">${bv.edit ? "Done" : `${icon("edit")}Edit`}</button>` }) + `<div class="split"><div class="stick">${left}</div><div>${right}</div></div>`;
}
export function pictureSheet(id) {
  const b = S().boxes[id]; reset(); Object.assign(nb, { id, name: b.name, game: b.game, own: true, auto: false });
  openSheet(`<h2 id="sheetT">Find a picture</h2><label class="f"><span>Search for</span><input class="in" data-nb="name" value="${esc(b.name)}" autocomplete="off"></label><div id="boxFound">${found()}</div>`, "tall");
  look(0);
}
export function openSheetFor(id) {
  const b = S().boxes[id];
  openSheet(`<h2 id="sheetT">Open ${esc(b.name)}</h2><p class="lead">Its models go into your inventory as not built${b.qty > 1 ? `, and ${plural(b.qty - 1, "box", "boxes")} ${b.qty === 2 ? "stays" : "stay"} on the shelf` : ", and the box leaves this shelf"}.</p><form id="openForm" data-id="${id}"><label class="f"><span>How many models were inside?</span><input class="in" type="number" name="count" min="1" max="500" inputmode="numeric" required value="${b.size || ""}"></label><button class="btn pri">Add them to my models</button></form>`);
}
