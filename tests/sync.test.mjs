import test from "node:test";
import assert from "node:assert/strict";

// A browser that lost the collection but kept the sync settings must be refilled, never empty the other devices.
const box = new Map([["painting-plastic-sync-v1", JSON.stringify({ key: "k", owner: "o", at: "/repos/o/r", rev: 3, sha: "S" })]]);
globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: (k) => box.delete(k) };
const done = (r, k) => queueMicrotask(() => r[k]?.());
globalThis.indexedDB = { open: () => { const r = { result: { transaction: () => { const t = { objectStore: () => ({ getAllKeys: () => ({ result: [] }) }) }; setTimeout(() => t.oncomplete()); return t; } } }; done(r, "onsuccess"); return r; } };
globalThis.addEventListener = () => {}; globalThis.document = { addEventListener() {}, hidden: true };
globalThis.setInterval = () => 0;
const full = { v: 1, paints: { a: { own: true }, b: { own: true } }, custom: {}, palettes: {}, guides: {}, models: {}, set: {} };

test("a wiped or damaged browser gets the collection back and saves nothing over it", async () => {
  box.set("painting-plastic-sync-base-v1", JSON.stringify(full));
  box.set("painting-plastic-paints-v1", '{"paints":{"a":{"ow');
  const sent = [];
  globalThis.fetch = async (u, o = {}) => {
    if (o.method === "PUT") sent.push(JSON.parse(Buffer.from(JSON.parse(o.body).content, "base64")));
    const body = u.includes("/git/trees/") ? { tree: [{ path: "collection.json", sha: "S" }] } : u.includes("/git/blobs/") ? { app: "painting-plastic", kind: "sync", format: 1, rev: 3, state: full } : { content: { sha: "T" } };
    return new Response(JSON.stringify(body));
  };
  globalThis.FileReader = class { async readAsDataURL(b) { this.result = "data:;base64," + Buffer.from(await b.arrayBuffer()).toString("base64"); this.onload(); } };
  const St = await import("../js/store.js"), Sy = await import("../js/sync.js");
  await Sy.start({ onStatus() {}, onArrive() {} });
  assert.equal(Sy.now().state, "ok");
  assert.deepEqual(Object.keys(St.S().paints), ["a", "b"]);
  for (const f of sent) assert.deepEqual(f.state.paints, full.paints);
});
