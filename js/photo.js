// Opens whatever photo a phone hands over. Browsers read JPG, PNG, WebP, GIF, BMP and AVIF; HEIC and camera RAW need help.
const ascii = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));

export function sniff(b) {
  if (b[0] === 0xff && b[1] === 0xd8) return "jpeg";
  if (ascii(b, 4, 4) === "ftyp") {
    const n = Math.min(b.length, (b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]), brands = [];
    for (let i = 8; i + 4 <= n; i += 4) if (i !== 12) brands.push(ascii(b, i, 4));
    if (brands.some((x) => /^(avif|avis)$/.test(x))) return "avif";
    if (brands.some((x) => /^(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(x))) return "heic";
    return brands[0] === "crx " ? "raw" : "video";
  }
  if (["II*\0", "MM\0*", "IIRO", "IIU\0"].includes(ascii(b, 0, 4)) || ascii(b, 0, 8) === "FUJIFILM") return "raw";
  return "";
}

// RAW files (DNG, CR2, NEF, ARW…) carry a finished JPG preview. This finds the biggest one, and which way up the camera was.
export function rawPreview(b) {
  let best = null;
  for (let i = 0; i + 4 < b.length; i++) {
    if (b[i] !== 0xff || b[i + 1] !== 0xd8 || b[i + 2] !== 0xff) continue;
    const j = jpegAt(b, i); if (!j) continue;
    if (!best || j.width * j.height > best.width * best.height) best = j;
    i = j.end - 1;
  }
  return best && { ...best, turn: best.turned ? 1 : tiffTurn(b) };
}
function jpegAt(b, start) {
  let i = start + 2, width = 0, height = 0, turned = false;
  while (i + 9 < b.length && b[i] === 0xff) {
    const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
    if (m === 0xc0 || m === 0xc1 || m === 0xc2) { height = (b[i + 5] << 8) | b[i + 6]; width = (b[i + 7] << 8) | b[i + 8]; }
    else if (m === 0xc3) return null; // the sensor data itself, which browsers can't show
    else if (m === 0xe1 && ascii(b, i + 4, 4) === "Exif") turned = tiffTurn(b.subarray(i + 10, i + 2 + len)) > 1;
    i += 2 + len;
    if (m !== 0xda) continue;
    for (; i + 1 < b.length; i++) if (b[i] === 0xff && b[i + 1] !== 0 && !(b[i + 1] >= 0xd0 && b[i + 1] <= 0xd7)) { if (b[i + 1] === 0xd9) return width ? { start, end: i + 2, width, height, turned } : null; break; }
  }
  return null;
}
function tiffTurn(b) {
  const le = b[0] === 0x49, v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  try { let at = v.getUint32(4, le); const n = v.getUint16(at, le); at += 2; for (let i = 0; i < n; i++, at += 12) if (v.getUint16(at, le) === 0x112) { const t = v.getUint16(at + 8, le); return t >= 1 && t <= 8 ? t : 1; } } catch { /* not a TIFF header */ }
  return 1;
}

const native = (blob) => createImageBitmap(blob, { imageOrientation: "from-image" }).catch(async () => {
  // Very large photos can fail there but still open as a page image.
  const u = URL.createObjectURL(blob), im = new Image(); im.src = u;
  try { await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(u), 60000); }
});
function heic(buf) {
  return new Promise((ok, no) => {
    const w = new Worker(new URL("heic-worker.js", import.meta.url)), end = (f, v) => { w.terminate(); f(v); };
    w.onerror = () => end(no, new Error(navigator.onLine ? "That HEIC photo couldn't be opened. Try sharing it as a JPG." : "Go online once to add HEIC photos. After that they work offline too."));
    w.onmessage = ({ data: d }) => (d.error ? end(no, new Error("That HEIC photo couldn't be opened. It may be damaged.")) : end(ok, new ImageData(d.px, d.width, d.height)));
    w.postMessage(buf, [buf]);
  });
}
const size = (im) => [im.naturalWidth || im.width, im.naturalHeight || im.height];

/** Any photo file as a canvas no longer than `max` on its longest side, the right way up. */
export async function openPhoto(file, max = 1600, clear = false) { // `clear` keeps see-through parts instead of putting white behind them
  let head;
  try { head = new Uint8Array(await file.slice(0, 256).arrayBuffer()); } catch { throw new Error("Your phone didn't hand that photo over. If it's only in the cloud, download it first, then try again."); }
  const kind = sniff(head);
  if (kind === "video") throw new Error("That's a video. Pick a photo instead.");
  let im, turn = 1;
  try { im = await native(file); } catch {
    if (kind === "heic") im = await heic(await file.arrayBuffer());
    else if (kind === "raw") {
      const b = new Uint8Array(await file.arrayBuffer()), p = rawPreview(b);
      if (!p) throw new Error("That RAW file has no preview to use. Save it as a JPG first.");
      turn = p.turn; im = await native(new Blob([b.subarray(p.start, p.end)], { type: "image/jpeg" }));
    } else throw new Error(kind || /jpe?g|png|webp|gif/.test(file.type) ? "That photo couldn't be opened. It may be damaged or too large." : `This app can't open ${file.type?.startsWith("image/") ? file.type.slice(6).toUpperCase() : "that kind of"} files. Try a JPG, PNG or HEIC.`);
  }
  if (im instanceof ImageData) { const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; c.getContext("2d").putImageData(im, 0, 0); im = c; }
  const [w, h] = size(im), k = Math.min(1, max / Math.max(w, h)), dw = Math.max(1, Math.round(w * k)), dh = Math.max(1, Math.round(h * k)), side = turn > 4;
  const c = document.createElement("canvas"); c.width = side ? dh : dw; c.height = side ? dw : dh;
  const x = c.getContext("2d"); if (!clear) { x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); }
  x.setTransform(...[[1, 0, 0, 1, 0, 0], [-1, 0, 0, 1, dw, 0], [-1, 0, 0, -1, dw, dh], [1, 0, 0, -1, 0, dh], [0, 1, 1, 0, 0, 0], [0, 1, -1, 0, dh, 0], [0, -1, -1, 0, dh, dw], [0, -1, 1, 0, 0, dw]][turn - 1]);
  x.drawImage(im, 0, 0, dw, dh); im.close?.();
  return c;
}
