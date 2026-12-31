// Combines two copies of the collection that changed separately, using the last copy both agreed on.
const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
export function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const keys = (o) => Object.keys(o).filter((k) => o[k] !== undefined), k = keys(a);
  return k.length === keys(b).length && k.every((x) => same(a[x], b[x]));
}
const keyOf = (x) => (typeof x === "string" ? x : isObj(x) && x.id ? x.id : null);
const listed = (l) => l.every((x) => keyOf(x) !== null) && new Set(l.map(keyOf)).size === l.length;

/**
 * What `mine` and `theirs` come to, given the `base` they both started from. A change on one side is kept.
 * Where both changed the same thing, the one edited last wins, or `mine` when there's no telling.
 * Something edited on one side and deleted on the other stays.
 */
export function merge3(base, mine, theirs, first = "mine") {
  if (same(mine, theirs) || same(theirs, base)) return mine;
  if (same(mine, base)) return theirs;
  if (isObj(mine) && isObj(theirs)) {
    const b = isObj(base) ? base : {}, out = {};
    const win = mine.updated > theirs.updated ? "mine" : theirs.updated > mine.updated ? "theirs" : first;
    for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      // A unit's count per stage only adds up as a whole.
      const v = k === "n" && isObj(mine.n) && isObj(theirs.n) && !same(mine.n, b.n) && !same(theirs.n, b.n) ? (win === "mine" ? mine.n : theirs.n) : merge3(b[k], mine[k], theirs[k], win);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs) && listed(mine) && listed(theirs)) return mergeList(Array.isArray(base) && listed(base) ? base : [], mine, theirs, first);
  if (mine === undefined && isObj(theirs)) return theirs;
  if (theirs === undefined && isObj(mine)) return mine;
  return first === "mine" ? mine : theirs;
}
function mergeList(base, mine, theirs, first) {
  const at = (l) => new Map(l.map((x) => [keyOf(x), x])), B = at(base), M = at(mine), T = at(theirs), out = new Map();
  for (const k of new Set([...M.keys(), ...T.keys()])) {
    if (M.has(k) && T.has(k)) out.set(k, merge3(B.get(k), M.get(k), T.get(k), first));
    else { const x = M.get(k) ?? T.get(k); if (!B.has(k) || !same(x, B.get(k))) out.set(k, x); }
  }
  // Follow the side that moved things around, then slot the other side's additions in after their neighbour.
  const kept = (l, o) => l.map(keyOf).filter((k) => B.has(k) && o.has(k)).join("\n");
  const moved = (l, o) => kept(l, o) !== base.map(keyOf).filter((k) => o.has(k)).join("\n");
  const m = moved(mine, M), t = moved(theirs, T), lead = m === t ? first : m ? "mine" : "theirs";
  const [a, b] = lead === "mine" ? [mine, theirs] : [theirs, mine], order = a.map(keyOf).filter((k) => out.has(k));
  b.map(keyOf).forEach((k, i, all) => {
    if (!out.has(k) || order.includes(k)) return;
    let j = i - 1; while (j >= 0 && !order.includes(all[j])) j--;
    order.splice(j < 0 ? 0 : order.indexOf(all[j]) + 1, 0, k);
  });
  return order.map((k) => out.get(k));
}

// Two devices can each be right on their own and still disagree together: owned beats wishlist.
export function tidy(s) {
  const paints = {};
  for (const [id, x] of Object.entries(s.paints)) {
    const p = { ...x };
    if (p.own) delete p.wish; else for (const k of ["low", "added", "qty", "opened", "checked"]) delete p[k];
    if (Object.keys(p).length) paints[id] = p;
  }
  return { ...s, paints };
}

// The first time a device joins, nothing is known to have been deleted, so everything on both sides is kept.
export function join(empty, mine, theirs) {
  mine = structuredClone(mine);
  // The same paint added by hand (or from the same CSV) on both devices is one paint, not two.
  const look = (p) => [p.n, p.b, p.r, p.t, p.h].map((x) => String(x || "").trim().toLowerCase()).join("\n");
  const known = new Map(Object.values(theirs.custom || {}).map((p) => [look(p), p.id])), to = new Map();
  for (const p of Object.values(mine.custom)) { const id = known.get(look(p)); if (id && id !== p.id && !mine.custom[id] && !theirs.custom[p.id]) { to.set(p.id, id); known.delete(look(p)); } }
  for (const [from, id] of to) {
    mine.custom[id] = { ...mine.custom[from], id }; delete mine.custom[from];
    if (mine.paints[from]) { mine.paints[id] = mine.paints[from]; delete mine.paints[from]; }
  }
  for (const [c, id] of Object.entries(mine.codes || {})) if (to.has(id)) mine.codes[c] = to.get(id);
  if (to.size) for (const x of Object.values(mine.schemes || {})) for (const c of x.coats) c.p = to.get(c.p) || c.p;
  if (to.size) for (const r of [...Object.values(mine.palettes), ...Object.values(mine.guides)]) for (const st of r.sections.flatMap((s) => s.steps)) { st.p = to.get(st.p) || st.p; if (st.sub) st.sub = to.get(st.sub) || st.sub; }
  if (to.size) { // the newer places a paint can be: test models, rack slots, badges
    const swap = (o, ks) => { for (const k of ks) if (to.has(o?.[k])) o[k] = to.get(o[k]); };
    for (const t of Object.values(mine.tests || {})) { swap(t, ["rim"]); for (const s of Object.values(t.parts || {})) swap(s, ["b", "s", "h"]); }
    for (const r of Object.values(mine.racks || {})) swap(r.slots, Object.keys(r.slots));
    for (const x of Object.values(mine.armies || {})) if (x.badge) swap(x.badge, ["a", "b", "c", "rim"]);
  }
  const paints = { ...theirs.paints };
  for (const [id, p] of Object.entries(mine.paints)) {
    const q = paints[id]; if (!q?.note || !p.note || p.note.includes(q.note)) continue;
    p.note = q.note.includes(p.note) ? q.note : `${p.note}\n${q.note}`;
  }
  return tidy(merge3(empty, mine, theirs));
}
