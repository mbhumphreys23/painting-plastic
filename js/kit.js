// Everything on the desk that isn't paint: brushes, primers, glue, basing. What's worn out and what's running low.
import * as St from "./store.js";
import { local } from "./timer.js";
import { app, esc, icon, head, empty, plural, openSheet, closeSheet, toast } from "./ui.js";

export const KINDS = { brush: ["Brushes", "Brush", ["New", "Good", "Losing its point", "Drybrush now"]], primer: ["Primers and varnish", "Primer or varnish", ["Full", "Plenty", "Running low", "Empty"]], glue: ["Glue and filler", "Glue or filler", ["Full", "Plenty", "Running low", "Empty"]], base: ["Basing", "Basing material", ["Full", "Plenty", "Running low", "Empty"]], tool: ["Tools", "Tool", ["New", "Good", "Wearing out", "Needs replacing"]] };
const list = () => Object.values(St.S().kit).sort((a, b) => a.name.localeCompare(b.name));
export const poor = () => list().filter((k) => k.at >= 2).sort((a, b) => b.at - a.at);
const months = (k) => { if (!k.got) return ""; const n = Math.round((Date.now() - new Date(k.got + "T12:00")) / (30.4 * 864e5)); return n < 1 ? "Got this month" : n < 24 ? `Had it ${plural(n, "month")}` : `Had it ${Math.round(n / 12)} years`; };
const row = (k) => { const s = KINDS[k.kind][2]; return `<li class="row"><div class="kitr"><button class="rmain" data-act="kt-edit" data-id="${k.id}"><span class="rt"><strong>${esc(k.name)}</strong><small>${esc([k.note, months(k)].filter(Boolean).join(", "))}</small></span></button><button class="lvl l${k.at}" data-act="kt-step" data-id="${k.id}" aria-label="${esc(k.name)}: ${s[k.at]}. Tap to change"><span aria-hidden="true">${[0, 1, 2, 3].map((i) => `<i class="${3 - k.at >= i ? "on" : ""}"></i>`).join("")}</span><small>${s[k.at]}</small></button></div></li>`; };
export function screen() {
  const l = list(), h = head("Supplies", { back: "#/tools", right: l.length ? `<button class="btn" data-act="kt-new">${icon("plus")}Add</button>` : "" });
  if (!l.length) return h + empty("What else is on the desk?", "Brushes, primer, glue, tufts. Keep track of what's wearing out so you find out before a Sunday, not on one.", `<div class="btns"><button class="btn pri" data-act="kt-new">Add something</button><button class="btn" data-act="kt-start">Start with the usual kit</button></div>`);
  const p = poor();
  return h + (p.length ? `<section class="first"><h2 class="sh">To replace</h2><p class="lead">${esc(p.map((k) => k.name).join(", "))}.</p><div class="btns"><button class="btn" data-act="kt-copy">${icon("copy")}Copy as a shopping list</button></div></section>` : "") + Object.entries(KINDS).map(([k, [name]]) => { const of = l.filter((x) => x.kind === k); return of.length ? `<section><h2 class="sh">${name}</h2><ul class="rows">${of.map(row).join("")}</ul></section>` : ""; }).join("");
}
const form = (k = {}) => openSheet(`<h2 id="sheetT">${k.id ? "Edit this" : "Add a brush or supply"}</h2><form id="kitForm" data-id="${k.id || ""}"><label class="f"><span>What is it?</span><input class="in" name="name" required maxlength="80" value="${esc(k.name || "")}" placeholder="Size 1 sable"></label><div class="two"><label class="f"><span>Kind</span><select name="kind">${Object.entries(KINDS).map(([v, [, n]]) => `<option value="${v}" ${k.kind === v ? "selected" : ""}>${n}</option>`).join("")}</select></label><label class="f"><span>Got it on</span><input class="in" type="date" name="got" max="${local(Date.now())}" value="${k.got || ""}"></label></div><label class="f"><span>Notes</span><input class="in" name="note" maxlength="200" value="${esc(k.note || "")}" placeholder="Faces and fine edges only"></label><div class="btns"><button class="btn pri">Save</button>${k.id ? `<button type="button" class="btn" data-act="kt-fresh" data-id="${k.id}">I bought a new one</button><button type="button" class="btn bad" data-act="kt-x" data-id="${k.id}">${icon("trash")}Delete</button>` : ""}</div></form>`);
const START = [["Size 1 brush", "brush"], ["Size 0 brush", "brush"], ["Drybrush", "brush"], ["Spray primer", "primer"], ["Matte varnish", "primer"], ["Plastic glue", "glue"], ["Super glue", "glue"], ["Texture paste", "base"], ["Grass tufts", "base"], ["Hobby knife", "tool"], ["Clippers", "tool"]];
export const act = {
  "kt-new": () => form(), "kt-edit": ({ id }) => form(St.S().kit[id]),
  "kt-start": () => app.undoable("Added the usual kit", () => { for (const [name, kind] of START) St.make("kit", { name, kind, at: 1, note: "", got: "" }, "k"); St.save(); }),
  "kt-step": ({ id }) => St.edit("kit", id, (k) => { k.at = (k.at + 1) % 4; }),
  "kt-fresh": ({ id }) => { closeSheet(); St.edit("kit", id, (k) => { k.at = 0; k.got = local(Date.now()); }); toast("Good as new"); },
  "kt-x": ({ id }) => { closeSheet(); app.undoable("Removed", () => { delete St.S().kit[id]; St.save(); }); },
  "kt-copy": async () => { try { await navigator.clipboard.writeText(poor().map((k) => `- ${k.name}`).join("\n")); toast("Copied"); } catch { toast("The list couldn't be copied from this browser."); } },
};
export const submit = { kitForm: (f, form) => { const g = { name: f.get("name").trim(), kind: KINDS[f.get("kind")] ? f.get("kind") : "tool", got: f.get("got") || "", note: f.get("note").trim() }, id = form.dataset.id; if (!g.name) return; closeSheet(); if (id) St.edit("kit", id, (k) => Object.assign(k, g)); else { St.make("kit", { ...g, at: g.got === local(Date.now()) ? 0 : 1 }, "k"); St.save(); } } };
