// Looking at finished work: the display cabinet, a before and after slider, and a contrast check.
import * as St from "./store.js";
import * as C from "./catalog.js";
import { openPhoto } from "./photo.js";
import * as K from "./card.js";
import { $, app, esc, icon, head, empty, fillPhotos, toast, plural } from "./ui.js";

// ---------- cabinet ----------
const shown = () => { const s = St.S(), seen = new Set(), out = []; for (const x of [...St.models().filter((m) => m.n.done), ...St.palettes().filter((p) => p.status === "done")]) if (x.photos[0] && !seen.has(x.photos[0])) { seen.add(x.photos[0]); const pal = s.palettes[x.id] || x.links?.map((i) => s.palettes[i]).find(Boolean), main = pal && St.palettePaints(pal).map(C.paint).find((p) => C.kind(p) === "solid"); out.push({ x, ph: x.photos[0], to: `#/${s.models[x.id] ? "model" : "palette"}/${x.id}`, c: main?.h || "#8c979a", say: x.army || x.kit || "" }); } return out; };
export function cabinet() {
  const l = shown(), more = St.models().filter((m) => m.n.done && !m.photos.length).length;
  return head("Display cabinet", { back: "#/tools", right: l.length > 1 ? `<button class="btn" data-act="cb-play">${icon("play")}Slideshow</button>` : "" }) + (l.length ? `<div class="cabinet">${l.map((i) => `<a href="${i.to}" style="--c:${i.c}"><img data-ph="${esc(i.ph)}" alt=""><span><strong>${esc(i.x.name || "Untitled")}</strong><small>${esc(i.say)}</small></span></a>`).join("")}</div>${more ? `<p class="lead" style="margin-top:20px">${plural(more, "finished entry", "finished entries")} without a photo yet. Take one and it joins the cabinet.</p>` : ""}` : empty("The cabinet is empty", "Finish a model, give it a photo, and it goes on display here under the lights.", `<a class="btn pri" href="#/models">See my models</a>`));
}
let show = 0;
async function play() {
  const l = shown(), d = $("#light"); let i = 0; const next = async () => { if (!d.open) return clearInterval(show); const it = l[i++ % l.length], u = await St.photoURL(it.ph); if (!u) return; const im = Object.assign(new Image(), { src: u, alt: "" }); im.className = "slide"; const c = $(".show", d); if (!c) return; c.append(im); $("#showT").textContent = it.x.name || ""; while (c.children.length > 2) c.firstChild.remove(); };
  d.innerHTML = `<button class="ib" aria-label="Close slideshow">${icon("x")}</button><div class="show"></div><p id="showT"></p>`; d.onclick = () => { clearInterval(show); d.close(); }; d.showModal(); await next(); clearInterval(show); show = setInterval(next, 4500);
}

// ---------- before and after ----------
export const cmp = { id: "", a: 0, b: 1 };
const thing = (id) => St.timed(id);
export function compare(id) {
  const x = thing(id), back = `#/${St.S().models[id] ? "model" : "palette"}/${id}`; if (!x || x.photos.length < 2) return head("Before and after", { back }) + empty("Two photos make a before and after", "Take one of the bare model and one when it's done.", `<a class="btn pri" href="${back}">Go back</a>`);
  if (cmp.id !== id) Object.assign(cmp, { id, a: 0, b: x.photos.length - 1 }); cmp.a = Math.min(cmp.a, x.photos.length - 1); cmp.b = Math.min(cmp.b, x.photos.length - 1);
  const pick = (k, l) => `<h3>${l}</h3><div class="thumbs" role="group" aria-label="${l}">${x.photos.map((ph, i) => `<button data-act="cmp-pick" data-k="${k}" data-v="${i}" aria-pressed="${cmp[k] === i}" aria-label="Photo ${i + 1}"><img data-ph="${esc(ph)}" alt=""></button>`).join("")}</div>`;
  return head("Before and after", { back, right: `<button class="ib" data-act="cmp-share" aria-label="Share the picture">${icon("share")}</button>` }) + `<div class="split"><div><div class="cmp" id="cmp" style="--at:50%"><img data-ph="${esc(x.photos[cmp.b])}" alt="After"><img class="was" data-ph="${esc(x.photos[cmp.a])}" alt="Before"><i></i><input type="range" min="0" max="100" value="50" id="cmpAt" aria-label="Slide between before and after"></div></div><div>${pick("a", "Before")}${pick("b", "After")}</div></div>`;
}
async function comparePic() {
  const x = thing(cmp.id), { c, x: g } = await K.sheet(1600, 1200), ims = await Promise.all([cmp.a, cmp.b].map(async (i) => K.image(await St.photoURL(x.photos[i])))); ims.forEach((im, i) => im && K.cover(g, im, i * 802, 0, 798, 1060));
  g.fillStyle = K.col("ink"); g.font = K.big(70); g.fillText(K.fit(g, x.name || "", 1100), 40, 1152); g.fillStyle = K.col("dim"); g.font = K.big(32); g.textAlign = "right"; g.fillText("Painting Plastic", 1560, 1150); return c;
}

// ---------- contrast check ----------
export const va = { src: null, mode: "grey", n: 4, id: "", say: null };
/** What the spread of light and dark says about a paint job. `ls` are lightness values, 0 to 100. */
export function verdict(ls) {
  const s = [...ls].sort((a, b) => a - b), at = (q) => s[Math.floor(q * (s.length - 1))], lo = at(0.05), hi = at(0.95), d = hi - lo;
  if (d < 32) return ["Flat", "Most of it sits at about the same brightness, so it'll look like one color from across the table. Take the shadows darker and add one more highlight."];
  if (hi < 62) return ["Dark overall", "The shadows are there but nothing gets bright. Push the top highlights, especially on the head and shoulders."];
  if (lo > 42) return ["Light overall", "Bright, but the recesses aren't dark enough to separate the parts. A wash or some dark lining would help."];
  if (d < 52) return ["Good, could go further", "It reads well up close. For the table, push the brightest highlights another step."];
  return ["Strong contrast", "Darks are dark, lights are light. This will read from three feet away."];
}
export function values(id) {
  if (id && va.id !== id) { va.id = id; va.src = null; }
  const h = head("Contrast check", { back: id ? `#/${St.S().models[id] ? "model" : "palette"}/${id}` : "#/tools", lead: "Color hides weak contrast. Take it away and you see what the table sees." });
  if (!va.src) return h + (id ? `<p class="loading">Opening the photo…</p>` : `<div class="empty"><h2>Pick a photo of a painted model</h2><p>A plain background works best. The photo stays on this device.</p><button class="btn pri" data-act="va-photo">${icon("camera")}Choose a photo</button></div>`);
  return h + `<div class="split"><div><canvas id="vaC" class="vac" role="img" aria-label="The photo ${va.mode === "color" ? "in color" : "without color"}"></canvas></div><div><div class="seg" role="group" aria-label="View">${[["color", "Color"], ["grey", "Grey"], ["steps", "Steps"]].map(([k, l]) => `<button data-act="va-mode" data-v="${k}" aria-pressed="${va.mode === k}">${l}</button>`).join("")}</div>${va.mode === "steps" ? `<label class="f"><span id="vaN">${va.n} steps of light</span><input type="range" id="vaSteps" min="2" max="8" value="${va.n}"></label>` : ""}<div class="vafar"><canvas id="vaS" aria-hidden="true"></canvas><p>From across the table</p></div>${va.say ? `<h2>${va.say[0]}</h2><p class="lead" style="margin-top:8px">${va.say[1]}</p><p class="lead">A rough reading of the middle of the photo, so a bright or dark background can skew it.</p>` : ""}<div class="btns"><button class="btn" data-act="va-photo">${icon("camera")}Another photo</button></div></div></div>`;
}
const Lof = (d, i) => { const l = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), y = 0.2126 * l(d[i]) + 0.7152 * l(d[i + 1]) + 0.0722 * l(d[i + 2]); return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y; };
function take(canvas) {
  va.src = canvas; const x = canvas.getContext("2d"), w = canvas.width, h = canvas.height, d = x.getImageData(Math.round(w * 0.28), Math.round(h * 0.18), Math.round(w * 0.44), Math.round(h * 0.64)).data, ls = []; for (let i = 0; i < d.length; i += 52) if (d[i - i % 4 + 3]) ls.push(Lof(d, i - i % 4)); va.say = verdict(ls); app.render();
}
export async function mountValues(id) {
  if (!va.src) { if (!id) return; const x = thing(id), u = x?.photos[0] && await St.photoURL(x.photos[0]), im = u && await K.image(u); if (!im) return app.go("#/tools/values"); const c = document.createElement("canvas"), k = Math.min(1, 1100 / Math.max(im.width, im.height)); c.width = im.width * k; c.height = im.height * k; c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); return take(c); }
  const c = $("#vaC"), s = $("#vaS"); if (!c) return; c.width = va.src.width; c.height = va.src.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(va.src, 0, 0);
  if (va.mode !== "color") { const im = x.getImageData(0, 0, c.width, c.height), d = im.data, n = va.n - 1; for (let i = 0; i < d.length; i += 4) { let v = Lof(d, i) / 100; if (va.mode === "steps") v = Math.round(v * n) / n; d[i] = d[i + 1] = d[i + 2] = v * 255; } x.putImageData(im, 0, 0); }
  s.height = 84; s.width = Math.round(84 * c.width / c.height); s.getContext("2d").drawImage(c, 0, 0, s.width, s.height);
}
export const act = {
  "cb-play": () => play(),
  "cmp-pick": ({ k, v }) => { cmp[k] = +v; app.render(); }, "cmp-share": async () => { toast("Making the picture…"); await app.hand(await K.png(await comparePic()), K.file(`${thing(cmp.id).name || "model"}-before-after`), "Before and after"); },
  "va-photo": async () => { const [f] = await app.pick("#file"); if (!f) return; try { const c = await openPhoto(f, 1100); if (location.hash !== "#/tools/values") { va.id = ""; history.replaceState(history.state, "", "#/tools/values"); } take(c); } catch (e) { toast(e.message); } },
  "va-mode": ({ v }) => { va.mode = v; app.render(); },
};
export const input = { cmpAt: (t) => $("#cmp").style.setProperty("--at", `${t.value}%`), vaSteps: (t) => { va.n = +t.value; $("#vaN").textContent = `${va.n} steps of light`; mountValues(va.id); } };
export { fillPhotos };
