import test from "node:test";
import assert from "node:assert/strict";
import { rawPreview, sniff } from "../js/photo.js";

const box = (...brands) => new Uint8Array([0, 0, 0, 8 + 8 + 4 * (brands.length - 1), ...Buffer.from("ftyp" + brands[0] + "\0\0\0\0" + brands.slice(1).join(""), "latin1")]);
test("tells photo types apart by what's inside, not the file name", () => {
  assert.equal(sniff(box("heic", "mif1", "heic")), "heic");
  assert.equal(sniff(box("mif1", "mif1", "heic")), "heic");
  assert.equal(sniff(box("avif", "avif", "mif1")), "avif");
  assert.equal(sniff(box("isom", "mp42")), "video");
  assert.equal(sniff(new Uint8Array([255, 216, 255, 224])), "jpeg");
  assert.equal(sniff(Buffer.from("II*\0\x08\0\0\0", "latin1")), "raw");
});
test("a RAW file gives its largest preview, skips sensor data, and keeps its rotation", () => {
  const jpg = (sof, w, h) => [255, 216, 255, sof, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 0, 17, 0, 255, 218, 0, 2, 1, 2, 3, 255, 0, 255, 217];
  const head = [73, 73, 42, 0, 8, 0, 0, 0, 1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0];
  const p = rawPreview(new Uint8Array([...head, ...jpg(0xc0, 160, 120), ...jpg(0xc3, 8000, 6000), ...jpg(0xc0, 4000, 3000)]));
  assert.deepEqual([p.width, p.height, p.turn], [4000, 3000, 6]);
  assert.equal(rawPreview(new Uint8Array([...head, ...jpg(0xc3, 8000, 6000)])), null);
});
