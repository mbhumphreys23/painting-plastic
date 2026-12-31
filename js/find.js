// One search for everything: paints, models, armies, palettes, guides, boxes, and every screen in the app.
import * as St from "./store.js";
import * as C from "./catalog.js";
import { names, badgeOf } from "./armies.js";
import { badge } from "./badge.js";
import { $, chip, esc, icon, openSheet, closeSheet, listThumb, pot } from "./ui.js";

// [what it's called, where it goes (or an action), icon, other words people might type]
const PLACES = [
  ["Paint a test model", "#/tests", "forge", "3d forge miniature try colors preview figure"], ["Roll for what's next", "#/roll", "dice", "random dice choose d20 pile"], ["Armies", "#/armies", "army", "force faction points badge deadline"], ["Service record", "#/record", "medal", "ribbons rank achievements goals streak calendar"], ["Journal", "#/journal", "journal", "diary log history timeline notes"], ["Battle log", "#/games", "swords", "games played wins losses matches record"], ["Palette from a picture", "#/mood", "picture", "image photo mood colors extract film still"], ["Lid labels", "#/lids", "print", "print stickers pots caps"], ["How long have you got?", "#/session", "clock", "plan sitting session evening tonight time minutes"], ["Things to try", "#/try", "check", "new whats new features tour help"], ["Train your eye", "#/eye", "sight", "game quiz practice value guess"], ["Supplies", "#/kit", "brush", "brushes primer glue varnish basing tools restock"], ["Rack map", "#/racks", "rack", "shelf slot where storage organize"], ["Display cabinet", "#/cabinet", "cabinet", "gallery photos finished showcase"], ["Contrast check", "#/tools/values", "value", "greyscale value black and white photo"], ["My year in paint", `#/year/${new Date().getFullYear()}`, "year", "review wrapped recap"],
  ["My paints", "#/paints", "shelf", "inventory collection owned"], ["My models", "#/models", "models", "inventory pile of shame"], ["Unopened boxes", "#/boxes", "box", "shrink wrap kits"], ["Running low", "#/paints/low", "drop", "restock empty"], ["Wishlist", "#/paints/wish", "heart", "want buy"], ["Buy my wishlist", "#/shop", "cart", "shop cart order store"], ["Palettes", "#/palettes", "palettes", "recipes"], ["Paint guides", "#/guides", "guides", "tutorial"], ["Recipe book", "#/book", "book", "community recipes"], ["Test a color scheme on a photo", "#/schemes", "eye", "scheme tester"], ["Scan bottles", "#/scan", "scan", "barcode camera"], ["Match a color", "#/tools/match", "target", "picker closest"], ["Try a mix", "#/tools/mix", "drop", "mixer blend"], ["Color wheel", "#/tools/wheel", "palettes", "harmony complementary"], ["Near twins", "#/tools/twins", "copy", "duplicates same"], ["My stats", "#/tools/stats", "stats", "numbers charts"], ["Check old pots", "#/tools/pots", "paints", "dried out age"], ["What I'm missing", "#/tools/range", "tools", "gaps coverage"], ["Boxed sets", "#/sets", "box", "starter set"], ["Catalog", "#/catalog", "catalog", "brands browse citadel vallejo"], ["More brands", "#/brands", "plus", "turn on reaper scale75"], ["Import from another app", "#/import", "list", "csv paintrack"], ["Settings", "#/settings", "gear", "look accent sync backup name text size customize home"],
];
const DO = [["Add a model", "#/new-model", "models", "new unit"], ["Add an unopened box", "#/new-box", "box", "new kit"], ["New palette", "!new-palette", "palettes", "create recipe"], ["Write in the journal", "!jr-new", "journal", "new entry note"], ["Add a guide", "#/new-guide", "guides", "new tutorial"], ["Raise an army", "!ar-new", "army", "new force"], ["Log a game", "!gm-new", "swords", "battle match win loss"], ["Add a brush or supply", "!kt-new", "brush", "primer glue tool"], ["Set a goal", "!gl-new", "target", "new target"], ["Add a paint that isn't listed", "#/new", "paints", "custom mix"]];

let on = 0;
const of = (p) => [...new Set([p.b, p.r])].filter(Boolean).join(", ");
const item = (l, sub, to, art) => { const inner = `${art}<span class="rt"><strong>${esc(l)}</strong>${sub ? `<small>${esc(sub)}</small>` : ""}</span>`; return `<li class="row">${to[0] === "!" ? `<button class="rmain fi" data-act="fi-do" data-v="${to.slice(1)}">${inner}</button>` : `<a class="rmain fi" href="${esc(to)}">${inner}</a>`}</li>`; };
const ic = (k) => `<span class="fic">${icon(k)}</span>`;
const group = (t, l) => (l.length ? `<h3>${t}</h3><ul class="rows">${l.join("")}</ul>` : "");
const norm = (s) => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase();
/** Everything matching the words typed, best first within each kind. */
export function results(q) {
  const w = norm(q).split(/\s+/).filter(Boolean), s = St.S(), has = (...xs) => { const t = norm(xs.join(" ")); return w.every((x) => t.includes(x)); }, first = (n) => (norm(n).startsWith(w[0]) ? 0 : 1), sort = (l) => l.sort((a, b) => first(a.name) - first(b.name));
  const place = [...DO, ...PLACES].filter(([l, , , k]) => has(l, k)).sort((a, b) => first(a[0]) - first(b[0])).slice(0, 5), paints = C.search(q), mine = paints.filter((p) => St.mine(p.id).own), rest = paints.filter((p) => !St.mine(p.id).own);
  const named = (l, get) => l.some((x) => norm(get(x)).split(/\s+/).some((y) => y.startsWith(w[0])));
  const yours = group("Your paints", mine.slice(0, 8).map((p) => item(p.n, `${of(p)}${St.mine(p.id).low ? ", running low" : ""}`, `#/paint/${encodeURIComponent(p.id)}`, pot(p)))), ms = sort(St.models().filter((m) => has(m.name, m.army, m.game, m.spot, m.notes))), top = named(mine.slice(0, 8), (p) => p.n) && !named(ms, (m) => `${m.name} ${m.army}`); // a paint by that name beats a model that only mentions it
  return [
    top ? yours : "",
    group("Go to", place.map(([l, to, i]) => item(l, "", to, ic(i)))),
    group("Armies", names().filter((n) => has(n)).slice(0, 4).map((n) => item(n, "Army", `#/army/${encodeURIComponent(n)}`, `<span class="fic">${badge(badgeOf(n))}</span>`))),
    group("Models", ms.slice(0, 5).map((m) => item(m.name || "Unnamed model", m.army, `#/model/${m.id}`, listThumb(m.photos[0], "models")))),
    group("Palettes, guides and test models", [...sort(St.palettes().filter((p) => has(p.name, p.kit, p.notes))).map((p) => item(p.name || "Untitled palette", p.kit || "Palette", `#/palette/${p.id}`, listThumb(p.photos[0], "palettes"))), ...sort(St.guides().filter((g) => has(g.name, g.kit))).map((g) => item(g.name, "Guide", `#/guide/${g.id}`, ic("guides"))), ...St.listOf("tests").filter((t) => has(t.name)).map((t) => item(t.name, "Test model", `#/test/${t.id}`, ic("forge")))].slice(0, 6)),
    group("Boxes", St.boxes().filter((b) => has(b.name, b.game, b.army)).slice(0, 4).map((b) => item(b.name, b.game, `#/box/${b.id}`, listThumb(b.photos[0], "box")))),
    top ? "" : yours,
    group("Paints you don't own", rest.slice(0, mine.length ? 5 : 12).map((p) => item(p.n, of(p), `#/paint/${encodeURIComponent(p.id)}`, pot(p)))),
    group("Journal", Object.values(s.journal).filter((j) => has(j.text)).slice(0, 3).map((j) => item(j.text.slice(0, 70), j.d, "#/journal", ic("journal")))),
  ].join("") || `<p class="lead">Nothing matches “${esc(q)}”.</p>`;
}
const start = () => { const last = [...St.models(), ...St.palettes()].sort((a, b) => b.updated - a.updated).slice(0, 4); return group("Start something", DO.slice(0, 5).map(([l, to, i]) => item(l, "", to, ic(i)))) + group("Lately", last.map((x) => { const pal = !!St.S().palettes[x.id]; return item(x.name || "Untitled", pal ? "Palette" : x.army || "Model", `#/${pal ? "palette" : "model"}/${x.id}`, listThumb(x.photos[0], pal ? "palettes" : "models")); })) + group("Go to", PLACES.slice(0, 9).map(([l, to, i]) => item(l, "", to, ic(i)))); };
export function open() { on = 0; openSheet(`<h2 id="sheetT" class="vh">Search everything</h2><label class="search">${icon("search")}<input id="fiq" type="search" placeholder="Paints, models, screens, anything" aria-label="Search everything" autocomplete="off" enterkeyhint="go"></label><div id="fil">${start()}</div>`, "tall find"); $("#fiq").focus(); mark(); }
const all = () => [...document.querySelectorAll("#fil .fi")];
const mark = () => all().forEach((e, i) => e.classList.toggle("at", i === on));
export const input = { fiq: (t) => { on = 0; const q = t.value.trim(); $("#fil").innerHTML = q ? results(q) : start(); mark(); } };
export function key(e) {
  if ($("#fiq") && $("#sheet").open) { const l = all(); if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); on = (on + (e.key === "ArrowDown" ? 1 : -1) + l.length) % (l.length || 1); mark(); l[on]?.scrollIntoView({ block: "nearest" }); return true; } if (e.key === "Enter" && e.target.id === "fiq") { e.preventDefault(); l[on]?.click(); return true; } return false; }
  const hot = (e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !e.ctrlKey && !e.target.closest?.("input,textarea,select")); if (hot && !$("dialog[open]")) { e.preventDefault(); open(); return true; } return false;
}
export { chip, closeSheet };
