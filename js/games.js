// The battle log: games played, who won, and how each army is doing.
import * as St from "./store.js";
import { names, saved, badgeOf } from "./armies.js";
import { badge } from "./badge.js";
import { local } from "./timer.js";
import { $, app, esc, icon, head, empty, plural, openSheet, closeSheet, toast } from "./ui.js";

const OUT = { w: "Won", d: "Drew", l: "Lost" }, same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
export const games = (army) => Object.values(St.S().games).filter((g) => !army || same(g.army, army)).sort((a, b) => b.d.localeCompare(a.d) || b.created - a.created);
/** Won, drawn and lost, plus the run they're on. */
export function tally(l) {
  const n = { w: 0, d: 0, l: 0 }; for (const g of l) n[g.out]++;
  let run = 0; for (const g of l) { if (g.out !== l[0].out) break; run++; }
  return { ...n, all: l.length, run: l.length ? { out: l[0].out, n: run } : null };
}
const day = (d) => new Date(d + "T12:00").toLocaleDateString([], { month: "short", day: "numeric", ...(d.slice(0, 4) === local(Date.now()).slice(0, 4) ? {} : { year: "numeric" }) });
const row = (g, own) => `<li class="row"><button class="rmain game" data-act="gm-edit" data-id="${g.id}"><b class="gout ${g.out}">${OUT[g.out]}</b><span class="rt"><strong>${own ? "" : `${esc(g.army || "My army")} `}against ${esc(g.foe || "someone")}</strong><small>${esc([day(g.d), g.game, g.who && `with ${g.who}`].filter(Boolean).join(", "))}</small>${g.note ? `<em>${esc(g.note)}</em>` : ""}</span>${g.us || g.them ? `<span class="cv"><b>${+g.us || 0}-${+g.them || 0}</b>score</span>` : ""}</button></li>`;
const bar = (t) => `<div class="wdl" role="img" aria-label="${t.w} won, ${t.d} drawn, ${t.l} lost">${[["w", t.w], ["d", t.d], ["l", t.l]].filter(([, n]) => n).map(([k, n]) => `<i class="${k}" style="flex:${n}">${n}</i>`).join("")}</div>`;
const sums = (t) => `${bar(t)}<p class="meta">${plural(t.w, "win")}, ${plural(t.d, "draw")}, ${plural(t.l, "loss", "losses")}${t.run?.n > 2 ? `. ${{ w: "Won", d: "Drawn", l: "Lost" }[t.run.out]} the last ${t.run.n}` : ""}</p>`;
/** The part an army's page shows. */
export function forArmy(n) {
  const l = games(n), t = tally(l);
  return `<section><div class="sh"><h2>Battles</h2>${l.length > 4 ? `<a href="#/games">All ${l.length}</a>` : ""}</div>${l.length ? `${sums(t)}<ul class="rows">${l.slice(0, 4).map((g) => row(g, true)).join("")}</ul>` : `<p class="lead">Take them to the table, then write down how it went.</p>`}<div class="btns"><button class="btn" data-act="gm-new" data-v="${esc(n)}">${icon("swords")}Log a game</button></div></section>`;
}
export function screen() {
  const l = games(), h = head("Battle log", { back: "#/tools", right: l.length ? `<button class="btn pri" data-act="gm-new">${icon("plus")}Log a game</button>` : "" });
  if (!l.length) return h + empty("No battles yet", "Log a game after you play it: who you faced, who won, and the moment worth remembering.", `<button class="btn pri" data-act="gm-new">Log a game</button>`);
  const by = new Map(); for (const g of l) by.set(g.army, [...(by.get(g.army) || []), g]);
  const foes = new Map(); for (const g of l) if (g.foe) foes.set(g.foe.trim().toLowerCase(), [...(foes.get(g.foe.trim().toLowerCase()) || []), g]);
  const worst = [...foes.values()].filter((x) => x.length > 1).map((x) => [x[0].foe, tally(x)]).sort((a, b) => b[1].l - a[1].l)[0];
  return h + sums(tally(l)) + (by.size > 1 ? `<section><h2 class="sh">By army</h2><div class="armies">${[...by].sort((a, b) => b[1].length - a[1].length).map(([n, x]) => `<a class="armyc" href="#/army/${encodeURIComponent(n)}">${badge(badgeOf(n))}<span class="rt"><strong>${esc(n || "No army")}</strong><small>${plural(x.length, "game")}</small>${bar(tally(x))}</span></a>`).join("")}</div></section>` : "") + (worst?.[1].l > 1 ? `<p class="lead" style="margin-top:20px">${esc(worst[0])} ${worst[1].l === worst[1].all ? `have beaten you every time, ${worst[1].l} games running` : `have beaten you ${worst[1].l} times`}. Paint something to deal with them.</p>` : "") + `<section><h2 class="sh">Every game</h2><ul class="rows">${l.map((g) => row(g)).join("")}</ul></section>`;
}
function form(g = {}) {
  const l = games(), last = l[0], opts = (id, xs) => `<datalist id="${id}">${[...new Set(xs.filter(Boolean))].slice(0, 40).map((x) => `<option value="${esc(x)}">`).join("")}</datalist>`, army = g.army ?? last?.army ?? names()[0] ?? "";
  openSheet(`<h2 id="sheetT">${g.id ? "Edit this game" : "Log a game"}</h2><form id="gameForm" data-id="${g.id || ""}"><div class="seg wdlseg" role="radiogroup" aria-label="How did it go?">${Object.entries({ w: "Won", d: "Draw", l: "Lost" }).map(([k, n]) => `<label><input type="radio" name="out" value="${k}" ${(g.out || "w") === k ? "checked" : ""}><span>${n}</span></label>`).join("")}</div>
<div class="two"><label class="f"><span>My army</span><input class="in" name="army" list="gmA" maxlength="60" value="${esc(army)}" required></label><label class="f"><span>Against</span><input class="in" name="foe" list="gmF" maxlength="60" value="${esc(g.foe || "")}" placeholder="Orks"></label></div>
<div class="two"><label class="f"><span>My score</span><input class="in" type="number" name="us" min="0" max="9999" inputmode="numeric" value="${g.us ?? ""}"></label><label class="f"><span>Their score</span><input class="in" type="number" name="them" min="0" max="9999" inputmode="numeric" value="${g.them ?? ""}"></label></div>
<div class="two"><label class="f"><span>Day</span><input class="in" type="date" name="d" max="${local(Date.now())}" value="${g.d || local(Date.now())}" required></label><label class="f"><span>Played with</span><input class="in" name="who" list="gmW" maxlength="60" value="${esc(g.who || "")}"></label></div>
<label class="f"><span>Game</span><input class="in" name="game" list="gmG" maxlength="60" value="${esc(g.game ?? last?.game ?? St.models().find((m) => same(m.army, army))?.game ?? "")}" placeholder="Warhammer 40,000"></label>
<label class="f"><span>What happened?</span><textarea class="in" name="note" rows="3" maxlength="2000" placeholder="The dreadnought held the bridge alone for three turns.">${esc(g.note || "")}</textarea></label>
<div class="btns"><button class="btn pri">Save</button>${g.id ? `<button type="button" class="btn bad" data-act="gm-x" data-id="${g.id}">${icon("trash")}Delete</button>` : ""}</div>${opts("gmA", names())}${opts("gmF", l.map((x) => x.foe))}${opts("gmW", l.map((x) => x.who))}${opts("gmG", [...l.map((x) => x.game), ...St.models().map((m) => m.game)])}</form>`, "tall");
}
export const act = {
  "gm-new": ({ v } = {}) => form(v ? { army: v } : {}), "gm-edit": ({ id }) => form(St.S().games[id]),
  "gm-x": ({ id }) => { closeSheet(); app.undoable("Game deleted", () => { delete St.S().games[id]; St.save(); }); },
};
export const submit = {
  gameForm: (f, form) => {
    const t = (k) => (f.get(k) || "").trim(), g = { out: OUT[f.get("out")] ? f.get("out") : "w", army: names().find((n) => same(n, t("army"))) || t("army"), foe: t("foe"), d: f.get("d"), who: t("who"), game: t("game"), note: t("note"), us: t("us") === "" ? null : +t("us"), them: t("them") === "" ? null : +t("them") }, id = form.dataset.id; closeSheet();
    if (id) St.edit("games", id, (x) => Object.assign(x, g)); else { St.make("games", g, "b"); St.save(); toast(g.out === "w" ? "Victory logged" : g.out === "l" ? "Logged. Next time." : "Draw logged"); }
  },
};
export { $, saved };
