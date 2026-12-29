// Color math: conversions, how far apart two colors look (CIEDE2000), and what a paint mix comes out as.
const lin = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const gam = (v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));

export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const hex = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("").toUpperCase();

export function hsl(h) {
  const [r, g, b] = rgb(h).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const hue = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(hue * 60 + 360) % 360, s, l];
}

// The painter's wheel: red faces green, blue faces orange, yellow faces purple. Screens put those at other angles.
const RYB = [[0, 0], [35, 60], [60, 120], [135, 180], [218, 240], [280, 300], [360, 360]];
const along = (v, a, b) => { v = ((v % 360) + 360) % 360; const i = RYB.findIndex((r) => v < r[a]) - 1, p = RYB[i], q = RYB[i + 1]; return p[b] + ((v - p[a]) / (q[a] - p[a])) * (q[b] - p[b]); };
export const toWheel = (hue) => along(hue, 0, 1);
export const fromWheel = (at) => along(at, 1, 0);
export function fromHsl(h, s, l) { const f = (n) => { const k = (n + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return hex(f(0), f(8), f(4)); }
export const HARMONIES = [["opposite", "Opposite", [180]], ["split", "Split opposite", [150, 210]], ["beside", "Neighbors", [-30, 30]], ["triad", "Triad", [120, 240]], ["square", "Four-way", [90, 180, 270]], ["mono", "One color", []]];
/** The colors that go with `h`, as hex. "mono" is the same color darker and lighter. */
export function harmony(h, name) {
  const [hue, s, l] = hsl(h);
  if (name === "mono") return [-0.2, 0.17, 0.32].map((d) => fromHsl(hue, s * (d > 0.3 ? 0.8 : 1), Math.min(0.92, Math.max(0.08, l + d))));
  return HARMONIES.find((x) => x[0] === name)[2].map((t) => fromHsl(fromWheel(toWheel(hue) + t), s, l));
}

const labCache = new Map();
export function lab(h) {
  if (labCache.has(h)) return labCache.get(h);
  const [r, g, b] = rgb(h).map(lin);
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  const out = [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  labCache.set(h, out);
  return out;
}

export function deltaE(h1, h2) {
  const [L1, a1, b1] = lab(h1), [L2, a2, b2] = lab(h2), R = Math.PI / 180;
  const Cm = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2, G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const A1 = a1 * (1 + G), A2 = a2 * (1 + G), C1 = Math.hypot(A1, b1), C2 = Math.hypot(A2, b2);
  const ang = (b, a) => (a || b ? (Math.atan2(b, a) / R + 360) % 360 : 0), H1 = ang(b1, A1), H2 = ang(b2, A2);
  let dh = H2 - H1;
  if (!C1 || !C2) dh = 0; else if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const dL = L2 - L1, dC = C2 - C1, dH = 2 * Math.sqrt(C1 * C2) * Math.sin(dh / 2 * R), Lm = (L1 + L2) / 2, C = (C1 + C2) / 2;
  let H = H1 + H2;
  if (C1 && C2) H = Math.abs(H1 - H2) <= 180 ? H / 2 : H < 360 ? (H + 360) / 2 : (H - 360) / 2;
  const T = 1 - 0.17 * Math.cos((H - 30) * R) + 0.24 * Math.cos(2 * H * R) + 0.32 * Math.cos((3 * H + 6) * R) - 0.2 * Math.cos((4 * H - 63) * R);
  const SL = 1 + 0.015 * (Lm - 50) ** 2 / Math.sqrt(20 + (Lm - 50) ** 2), SC = 1 + 0.045 * C, SH = 1 + 0.015 * C * T;
  const RT = -2 * Math.sqrt(C ** 7 / (C ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((H - 275) / 25) ** 2)) * R);
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}

// How far apart two paints look. CIEDE2000 is made for small differences and can call neon pink close to grey, so plain Lab distance sets a floor.
export const apart = (a, b) => { const [x, y] = [lab(a), lab(b)]; return Math.max(deltaE(a, b), 0.3 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])); };

// Paint darkens as it mixes, unlike light. Kubelka-Munk per channel: average the absorption, not the color.
export function mixPaint(parts) {
  const tot = parts.reduce((n, p) => n + p.parts, 0);
  if (!tot) return null;
  const ks = (r) => ((1 - r) ** 2) / (2 * r);
  return hex(...[0, 1, 2].map((i) => {
    const k = parts.reduce((n, p) => n + ks(Math.min(0.98, Math.max(0.004, lin(rgb(p.h)[i])))) * p.parts / tot, 0);
    return gam(1 + k - Math.sqrt(k * k + 2 * k));
  }));
}

export const FAMILIES = [
  ["red", "Reds", "#B3202A"], ["orange", "Oranges", "#E4701E"], ["yellow", "Yellows", "#EDBE2B"], ["green", "Greens", "#3B8A45"],
  ["teal", "Teals", "#178C8C"], ["blue", "Blues", "#2459B0"], ["purple", "Purples", "#6A3A93"], ["pink", "Pinks", "#D2558F"],
  ["brown", "Browns", "#6E4428"], ["bone", "Bone and flesh", "#D9BE96"], ["white", "Whites", "#F1F0EA"], ["grey", "Greys", "#84898C"], ["black", "Blacks", "#1C1E20"],
];
export function family(h) {
  const [hu, , l] = hsl(h), [L, a, b] = lab(h), C = Math.hypot(a, b);
  if (L < 17 && C < 14) return "black";
  if (C < 9) return L > 86 ? "white" : L < 17 ? "black" : "grey";
  if (L > 90 && C < 16) return "white";
  if (hu >= 12 && hu < 60 && L > 60 && C < 42) return "bone";
  if (hu >= 8 && hu < 58 && (L < 48 || C < 40)) return "brown";
  if (hu < 14 || hu >= 345) return L > 62 ? "pink" : "red";
  if (hu < 40) return "orange";
  if (hu < 66) return L < 45 ? "brown" : "yellow";
  if (hu < 160) return "green";
  if (hu < 195) return "teal";
  if (hu < 250) return "blue";
  if (hu < 300) return "purple";
  return l < 0.3 ? "purple" : "pink";
}

export const ink = (h) => (lab(h)[0] > 58 ? "#14191A" : "#FFFFFF");
const blend = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(...x.map((v, i) => v + (y[i] - v) * t)); };
const lum = (h) => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// Everything a screen needs to sit on one paint's color: cards, lines and text that stay readable on it.
export function onPaint(g) {
  const dark = contrast(g, "#FFFFFF") >= 4.5, text = dark ? "#FFFFFF" : contrast(g, "#14191A") > 4.6 ? "#14191A" : "#000000";
  const raise = dark ? (contrast(g, "#FFFFFF") > 9 ? blend(g, "#FFFFFF", 0.1) : blend(g, "#000000", 0.24)) : contrast(g, "#FFFFFF") > 1.12 ? "#FFFFFF" : blend(g, text, 0.06);
  // As close to the wanted color as it can be while still reading on both the page and the cards.
  const clear = (c, on = [g, raise]) => { let t = 0; while (t < 1 && on.some((b) => contrast(blend(c, text, t), b) < 4.6)) t += 0.05; return blend(c, text, Math.min(1, t)); };
  return {
    "--ground": g, "--raise": raise, "--ink": text, "--dim": clear(blend(g, text, 0.6)), "--panel": blend(g, text, 0.14), "--line": blend(raise, text, 0.16), "--edge": blend(g, text, 0.55),
    "--act": text, "--act-ink": dark ? "#14191A" : "#FFFFFF", "--good": clear(dark ? "#A5DFC4" : "#17654A", [raise]), "--warn": clear(dark ? "#FFC58A" : "#8F4300", [raise]),
    "--glass": `rgb(${rgb(g).join(" ")}/.9)`, "color-scheme": dark ? "dark" : "light",
  };
}
export const shade = (h, k) => { const t = k < 0 ? 0 : 255; return hex(...rgb(h).map((v) => v + (t - v) * Math.abs(k))); };

// The main colors of a photo: k-means in Lab, weighted to the middle, ignoring the backdrop seen in the corners.
export function mainColors({ data, width: w, height: h }, k = 6) {
  const at = (x, y) => { const i = (y * w + x) * 4; return hex(data[i], data[i + 1], data[i + 2]); };
  const corners = [at(1, 1), at(w - 2, 1), at(1, h - 2), at(w - 2, h - 2)];
  const plain = corners.every((c) => deltaE(c, corners[0]) < 12);
  let pts = [];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    const c = at(x, y);
    if (plain && deltaE(c, corners[0]) < 14) continue;
    const d = Math.hypot(x / w - 0.5, y / h - 0.5);
    pts.push({ c, l: lab(c), w: Math.max(0.1, 1 - d * 1.4) });
  }
  if (pts.length < k * 4) return [];
  const cen = [pts.reduce((m, p) => (p.w > m.w ? p : m)).l];
  const dist = (p, q) => (p[0] - q[0]) ** 2 * 0.6 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
  while (cen.length < k) {
    let best = null, bd = -1;
    for (const p of pts) { const d = Math.min(...cen.map((c) => dist(p.l, c))) * p.w; if (d > bd) { bd = d; best = p; } }
    cen.push(best.l);
  }
  let groups;
  for (let it = 0; it < 10; it++) {
    groups = cen.map(() => []);
    for (const p of pts) { let bi = 0, bd = 1e9; cen.forEach((c, i) => { const d = dist(p.l, c); if (d < bd) { bd = d; bi = i; } }); groups[bi].push(p); }
    groups.forEach((g, i) => { if (g.length) { const t = g.reduce((n, p) => n + p.w, 0); cen[i] = [0, 1, 2].map((j) => g.reduce((n, p) => n + p.l[j] * p.w, 0) / t); } });
  }
  const out = groups.map((g, i) => {
    if (!g.length) return null;
    const near = g.reduce((m, p) => (dist(p.l, cen[i]) < dist(m.l, cen[i]) ? p : m));
    return { c: near.c, w: g.reduce((n, p) => n + p.w, 0) };
  }).filter(Boolean).sort((a, b) => b.w - a.w);
  return out.filter((x, i) => out.slice(0, i).every((y) => deltaE(x.c, y.c) > 7)).map((x) => x.c);
}
