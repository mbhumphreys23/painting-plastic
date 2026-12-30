// Keeps the collection the same on every device, through a private GitHub repo only its owner can open.
// The collection is one file there, and each photo is its own file. With no signal, changes wait on the device.
import * as St from "./store.js";
import { join, merge3, same, tidy } from "./merge.js";

export const REPO = "painting-plastic-data";
const CFG = "painting-plastic-sync-v1", BASE = "painting-plastic-sync-base-v1", FILE = "collection.json", API = "https://api.github.com";
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

let status = { state: load(CFG) ? "wait" : "off" };
let tell = () => {}, arrived = () => {};
export const now = () => status;
export const account = () => load(CFG);
const set = (state, msg = "") => { status = { state, msg }; tell(status); };

class SyncError extends Error { constructor(kind, msg) { super(msg); this.kind = kind; } }
const SAY = {
  offline: "No connection to GitHub. Changes are saved here and will sync when you're back online.",
  key: "GitHub didn't accept the key. It may have been deleted or run out. Make a new one and connect again.",
  gone: `The key can't see a repo named ${REPO}. Check that the repo exists and that the key includes it.`,
  perm: "The key can read your collection but not save to it. Make one with Contents set to Read and write.",
  public: `The repo ${REPO} is public. Make it private on GitHub, then connect again.`,
  busy: "GitHub asked the app to slow down. It will carry on in a few minutes.",
  bad: "The synced copy couldn't be read, so nothing was changed. Update the app on this device and try again.",
  full: "This device is out of space, so new changes from your other devices can't be saved here.",
};
const fail = (kind) => new SyncError(kind, SAY[kind]);

async function api(cfg, path, { method = "GET", body, raw } = {}) {
  let r;
  try {
    r = await fetch(API + path, { method, cache: "no-store", signal: AbortSignal.timeout(90000), headers: { Authorization: `Bearer ${cfg.key}`, Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  } catch { throw fail("offline"); }
  if (r.status === 401) throw fail("key");
  if (r.status === 429 || r.status === 403) {
    const why = await r.text().catch(() => "");
    throw fail(r.status === 429 || r.headers.get("x-ratelimit-remaining") === "0" || /rate limit|abuse/i.test(why) ? "busy" : "perm");
  }
  if (r.status >= 500) throw fail("offline");
  return r;
}
const b64 = async (blob) => { const u = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => no(f.error); f.readAsDataURL(blob); }); return u.slice(u.indexOf(",") + 1); };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function files(cfg) {
  const r = await api(cfg, `${cfg.at}/git/trees/HEAD?recursive=1`);
  if (r.status === 409) return new Map(); // a brand new repo with nothing in it
  if (r.status === 404) {
    if ((await api(cfg, cfg.at)).status === 404) throw fail("gone");
    return new Map();
  }
  if (!r.ok) throw fail("offline");
  return new Map((await r.json()).tree.map((f) => [f.path, f.sha]));
}
async function read(cfg, sha) {
  const r = await api(cfg, `${cfg.at}/git/blobs/${sha}`, { raw: true });
  if (!r.ok) throw fail("offline");
  let j; try { j = await r.json(); } catch { throw fail("bad"); }
  if (j?.app !== "painting-plastic" || j.kind !== "sync" || j.format !== 1 || !j.state?.paints || !j.state.palettes) throw fail("bad");
  return j;
}
const photoFile = (id) => `photos/${id}.jpg`;

async function once(cfg) {
  for (let go = 0; go < 6; go++) {
    if (go) await wait(400 * 2 ** go + Math.random() * 400);
    St.catchUp();
    const there = await files(cfg), sha = there.get(FILE), base = load(BASE), sent = St.plain();
    let theirs = null, rev = cfg.rev || 0;
    if (sha) {
      if (base && sha === cfg.sha) theirs = base;
      // An older copy than one already seen here is GitHub catching up. It must not undo anything.
      else { const j = await read(cfg, sha); if (base && j.rev < rev) theirs = null; else { theirs = { ...St.EMPTY(), ...j.state }; rev = j.rev; } }
    }
    const merged = !theirs ? sent : base ? tidy(merge3(base, sent, theirs)) : join(St.EMPTY(), sent, theirs);

    // Photos go first, so no device ever hears about a photo it can't get yet.
    const refs = [...St.photoRefs(merged)].filter((id) => /^[\w-]+$/.test(id)), here = new Set(await St.photoKeys());
    const up = refs.filter((id) => here.has(id) && !there.has(photoFile(id)));
    for (const [i, id] of up.entries()) {
      set("busy", up.length > 1 ? `Sending photo ${i + 1} of ${up.length}` : "Sending a photo");
      const body = { message: "Add a photo", content: await b64(await St.getPhoto(id)) };
      for (let n = 0; ; n++) {
        const r = await api(cfg, `${cfg.at}/contents/${photoFile(id)}`, { method: "PUT", body });
        if (r.ok || r.status === 422) break; // 422: another device just sent the same one
        if (r.status === 404) throw fail("perm");
        if (n > 4) throw fail("offline");
        await wait(500 * 2 ** n);
      }
      if (up.length > 20) await wait(800);
    }

    let at = sha;
    if (!theirs || !same(merged, theirs)) {
      rev++;
      const file = new Blob([JSON.stringify({ app: "painting-plastic", kind: "sync", format: 1, rev, saved: new Date().toISOString(), state: merged })]);
      const r = await api(cfg, `${cfg.at}/contents/${FILE}`, { method: "PUT", body: { message: "Update collection", content: await b64(file), ...(sha ? { sha } : {}) } });
      if (r.status === 409 || r.status === 422) continue; // another device saved first: take its changes in and try again
      if (r.status === 404) throw fail("perm");
      if (!r.ok) throw fail("offline");
      at = (await r.json()).content.sha;
    }
    if (!load(CFG)) return; // disconnected meanwhile
    const { ok, changed } = St.adopt(sent, merged);
    if (!ok) throw fail("full");
    // The agreed copy is only noted once this device holds it, or what it's missing would look deleted.
    if (!keep(BASE, merged)) { localStorage.removeItem(BASE); throw fail("full"); }
    Object.assign(cfg, { rev, sha: at, last: Date.now() }); keep(CFG, cfg);
    if (changed) arrived();

    const down = refs.filter((id) => !here.has(id) && there.has(photoFile(id)));
    let left = down.length;
    if (left) {
      const queue = [...down];
      const count = () => set("busy", `Getting ${left} ${left === 1 ? "photo" : "photos"}`);
      count();
      await Promise.all([1, 2, 3, 4].map(async () => {
        for (let id; (id = queue.pop());) {
          const r = await api(cfg, `${cfg.at}/git/blobs/${there.get(photoFile(id))}`, { raw: true });
          if (r.ok) { const b = new Blob([await r.arrayBuffer()], { type: "image/jpeg" }); try { await St.putPhoto(id, b); } catch { throw fail("full"); } }
          left--; count();
        }
      }));
      arrived();
    }
    return;
  }
  throw fail("busy");
}

let running = null, again = false, timer = 0, hold = 0;
/** Brings this device and the synced copy together. Safe to call at any time. */
export function sync(byHand) {
  clearTimeout(timer);
  if (!load(CFG) || (!byHand && Date.now() < hold)) return Promise.resolve();
  if (running) { again = true; return running; }
  const work = async () => {
    const cfg = load(CFG); if (!cfg) return;
    if (byHand || status.state !== "ok") set("busy"); // routine checks stay quiet
    try { await once(cfg); hold = 0; if (load(CFG)) set("ok"); }
    catch (e) {
      if (!(e instanceof SyncError)) console.error(e);
      const kind = e.kind || "bad";
      hold = kind === "offline" ? 0 : Date.now() + (kind === "busy" ? 3 : 10) * 60000;
      if (load(CFG)) set(kind === "offline" || kind === "busy" ? "wait" : "bad", e.kind ? e.message : "Something went wrong while syncing. Your collection on this device is safe.");
    }
  };
  // Two tabs of the app take turns.
  running = (navigator.locks ? navigator.locks.request("painting-plastic-sync", work) : work()).finally(() => { running = null; if (again) { again = false; soon(); } });
  return running;
}
const soon = (ms = 1500) => { clearTimeout(timer); timer = setTimeout(sync, ms); };

export async function connect(key) {
  const cfg = { key: key.trim() };
  if (!/^[\w-]{20,}$/.test(cfg.key)) throw new Error("That doesn't look like a GitHub key. It starts with github_pat_.");
  const u = await api(cfg, "/user"); if (!u.ok) throw fail("key");
  cfg.owner = (await u.json()).login; cfg.at = `/repos/${cfg.owner}/${REPO}`;
  const r = await api(cfg, cfg.at); if (r.status === 404) throw fail("gone"); if (!r.ok) throw fail("offline");
  if ((await r.json()).private !== true) throw fail("public");
  localStorage.removeItem(BASE);
  if (!keep(CFG, cfg)) throw fail("full");
  hold = 0;
  await sync(true);
}
export function disconnect() { clearTimeout(timer); localStorage.removeItem(CFG); localStorage.removeItem(BASE); set("off"); }

/** `onStatus` hears how it's going, `onArrive` hears when another device's changes are in. */
export function start({ onStatus, onArrive }) {
  tell = onStatus; arrived = onArrive;
  // A collection that vanished from this browser was lost, not deleted. Forgetting the last agreed copy brings it all back
  // from the other devices; keeping it would make everything look deleted and empty them too.
  if (St.blank) localStorage.removeItem(BASE);
  St.onSaved(() => soon());
  addEventListener("online", () => soon(200));
  document.addEventListener("visibilitychange", () => sync());
  setInterval(() => { if (!document.hidden) sync(); }, 30000);
  return sync();
}
