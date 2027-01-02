// What's new: a short list of the big things the app can do, ticked off as you try them.
import * as St from "./store.js";
import { app, esc, head, icon, plural, toast } from "./ui.js";

const REV = 1; // raise this when the list changes enough to show the card on Home again
// [key, icon, name, what it's for, where it opens, which screens count as having tried it]
export const TOUR = [
  ["Plan a paint job", [
    ["test", "forge", "Paint a test model", "Turn a 3D miniature around and paint it with your own paints, before you open a pot.", "#/tests", /^tests?\b/],
    ["mood", "picture", "Palette from a picture", "Tap the colors you like in any photo. Get the closest paints you own.", "#/mood", /^mood/],
    ["session", "clock", "How long have you got?", "Say 20 minutes or all evening, and get a plan from your own pile.", "#/session", /^session/],
    ["roll", "dice", "Roll for it", "Can't choose what's next? Throw a die at the pile.", "#/roll", /^roll/],
  ]],
  ["At the desk", [
    ["bench", "play", "Painting mode", "Open a palette and press Paint it step by step. Big enough to read from the desk, with a drying timer.", "#/palettes", /^bench/],
    ["racks", "rack", "Rack map", "Tell the app where each pot sits and it points to it.", "#/racks", /^racks/],
    ["kit", "brush", "Supplies", "Brushes, primer and glue, and what's wearing out.", "#/kit", /^kit/],
    ["eye", "sight", "Train your eye", "Name your own paints on sight.", "#/eye", /^eye/],
  ]],
  ["Keep score", [
    ["army", "army", "Armies", "A badge with your own emblem, its points, and a date to have it ready.", "#/armies", /^army|^armies/],
    ["record", "medal", "Service record", "A rank, ribbons, and every day you painted.", "#/record", /^record/],
    ["journal", "journal", "Journal", "Your sessions write themselves in. Add notes and photos.", "#/journal", /^journal/],
    ["games", "flag", "Battle log", "Who you played, and how it went.", "#/games", /^games/],
  ]],
  ["Show it off", [
    ["cabinet", "picture", "Display cabinet", "Every finished model, lit on a shelf.", "#/cabinet", /^cabinet/],
    ["year", "play", "Your year in paint", "Hours, models, and your color of the year.", "", /^year/],
    ["lids", "print", "Lid labels", "Print a sheet of color dots for your pots.", "#/lids", /^lids/],
  ]],
];
const ALL = TOUR.flatMap((g) => g[1]);
const tried = () => { const t = St.S().set.tried || []; return ALL.filter((x) => t.includes(x[0])).length; };
/** Ticks off whatever this screen is about. True when that was news. */
export function visit(route) {
  const x = ALL.find((i) => i[5].test(route)), t = St.S().set.tried || [];
  if (!x || t.includes(x[0])) return false;
  St.S().set.tried = [...t, x[0]]; St.save(true); return true;
}
const bar = () => `<span class="gbar"><i style="width:${100 * tried() / ALL.length}%"></i></span>`;
/** The card on Home, there until it's opened or put away. */
export const card = () => ((St.S().set.news || 0) >= REV ? "" : `<div class="newsb"><a href="#/try"><strong>${ALL.length} things to try</strong><small>Paint a 3D model, roll for your next project, earn a rank.</small></a><button class="ib" data-act="nw-x" aria-label="Hide this">${icon("x")}</button></div>`);
export function screen(now = new Date()) {
  const t = St.S().set.tried || [], n = tried(), y = now.getMonth() === 0 && now.getDate() < 21 ? now.getFullYear() - 1 : now.getFullYear();
  return head("Things to try", { back: "#/tools" }) + `<div class="nwtop"><p class="lead">${n === ALL.length ? "You've tried every one." : n ? `${plural(n, "thing")} tried, ${ALL.length - n} to go.` : "Start anywhere. Each one ticks itself off when you open it."}</p>${bar()}</div>` + TOUR.map(([g, l]) => `<section><h2 class="sh">${g}</h2><ul class="rows nw">${l.map(([k, i, name, say, to]) => `<li class="row"><a class="rmain" href="${to || `#/year/${y}`}"><span class="fic">${icon(i)}</span><span class="rt"><strong>${esc(name)}</strong><small>${esc(say)}</small></span>${t.includes(k) ? `<span class="nwok" role="img" aria-label="Tried">${icon("check")}</span>` : ""}</a></li>`).join("")}</ul></section>`).join("");
}
export const seen = () => { if ((St.S().set.news || 0) < REV) { St.S().set.news = REV; St.save(true); } };
export const act = { "nw-x": () => { seen(); app.render(); document.querySelector(".search.fake")?.focus({ preventScroll: true }); toast("Find it again under Tools"); } };
