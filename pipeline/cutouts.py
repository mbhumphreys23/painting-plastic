"""Cuts the bottles out of the shop photos, so they can stand on any background.

A photo that cuts cleanly is saved over with a see-through background and its paint gets `x: 1` in the catalog.
One that doesn't is left as it was, and the app shows it as a small framed picture instead.

How it knows: bottles of one brand share a shape, so a cut is trusted when it matches several others. A white
bottle on white, whose edge can't be seen, borrows the outline of a matching bottle.

    python3 pipeline/cutouts.py            # photos that aren't cut out yet
    python3 pipeline/cutouts.py --check    # only say what it would do
"""
import json, sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as N

ROOT = Path(__file__).resolve().parent.parent
CAT, IMG, SIZE = ROOT / "catalog", ROOT / "catalog" / "img", 288
OLD = {"Classic (older)", "Formula P3 (older)"}  # snapshots of used pots on all sorts of tables
NEVER = {  # glitter or a backdrop all the way to the edge
    "td-turbo-dork-rainbow-roll", "td-turbo-dork-sparkle-motion", "td-turbo-dork-all-that-glitters",
    "ct-base-the-fang", "ct-contrast-dreadful-visage", "ct-spray-wraithbone", "ct-layer-pallid-wych-flesh"}


def group(p):
    """Paints whose bottles should look alike."""
    pre, rng = p["id"][:2], p["r"]
    if p["t"] == "spray":
        return pre + " spray"
    if pre == "ap":
        return "ap splash" if rng in ("Speedpaint", "Warpaints Air", "Warpaints Fanatic") and "100-ml" not in p["id"] else "ap " + ("older" if "older" in rng else "bottle")
    if rng == "The Inks":
        return "ak splash"
    return pre


def is_white(a):
    return a[[0, -1]].min() > 235 or a[2:-2, [0, -1]].min() > 235


def biggest(m, keep=0.02):
    lb, n = N.label(m)
    if n < 2:
        return m
    z = N.sum(m, lb, range(1, n + 1))
    return np.isin(lb, [i + 1 for i, v in enumerate(z) if v > max(z) * keep])


def edges(m):
    has = m.any(1)
    return has, np.where(has, m.argmax(1), m.shape[1]), np.where(has, m.shape[1] - 1 - m[:, ::-1].argmax(1), -1)


def waist(m, pad=2, start=0.8, between=(0.55, 0.78)):
    """Near the floor, anything wider than the bottle is its shadow."""
    ys = np.nonzero(m.any(1))[0]
    if len(ys) < 40:
        return m
    t, h = ys[0], ys[-1] - ys[0]
    _, l, r = edges(m)
    a = slice(t + int(h * between[0]), t + int(h * between[1]))
    lo, hi, m = int(np.median(l[a])) - pad, int(np.median(r[a])) + pad, m.copy()
    m[t + int(h * start):, :max(0, lo)] = 0
    m[t + int(h * start):, hi + 1:] = 0
    return m


def solid(m, k=11, body=None):
    """A bottle has no holes or notches: fill every row, even out ragged edges, and keep a straight body straight."""
    ys = np.nonzero(m.any(1))[0]
    if len(ys) < 40:
        return m
    t, b = ys[0], ys[-1]
    _, l, r = edges(m)
    l = N.percentile_filter(l[t:b + 1].astype(float), 20, k, mode="nearest")
    r = N.percentile_filter(r[t:b + 1].astype(float), 80, k, mode="nearest")
    if body:
        i, j = int(len(l) * body[0]), int(len(l) * body[1])
        l[i:j], r[i:j] = np.minimum(l[i:j], np.percentile(l[i:j], 12)), np.maximum(r[i:j], np.percentile(r[i:j], 88))
    x, o = np.arange(m.shape[1]), np.zeros_like(m)
    for n, y in enumerate(range(t, b + 1)):
        o[y] = (x >= l[n]) & (x <= r[n])
    return o


def flat(a, pre, splash):
    """What's left after clearing the plain background that touches the edges."""
    h, w = a.shape[:2]
    if is_white(a):
        bg = a.min(2) >= 246
        if not splash:
            y, grey = np.arange(h)[:, None], a.max(2) - a.min(2) < 26
            bg |= (a.min(2) >= (165 if pre == "ct" else 205)) & grey & (y > h * 0.85)
            if pre == "ct":  # the floor starts halfway up
                bg |= (a.min(2) >= 212) & grey & (y > h * 0.48)
    else:
        bg = np.sqrt(sum(N.gaussian_gradient_magnitude(a[:, :, c], 0.8) ** 2 for c in range(3))) < 5.5
    lb, _ = N.label(bg)
    e = np.unique(np.concatenate([lb[0], lb[-1], lb[:, 0], lb[:, -1]]))
    bg = np.isin(lb, e[e > 0])
    if splash:  # white caught between drops of paint
        lb, n = N.label(a.min(2) >= 240)
        for k in range(1, n + 1):
            xs = np.nonzero(lb == k)[1]
            if len(xs) > 25 and abs(xs.mean() - w / 2) > w * 0.12:
                bg |= lb == k
        return ~bg
    m = biggest(~bg)
    return m & N.binary_dilation(N.binary_opening(m, np.ones((9, 9))), iterations=3)


def behind(a):
    """A photo backdrop, row by row, from what shows at its two sides."""
    l, r, t = np.median(a[:, 2:16], 1), np.median(a[:, -16:-2], 1), np.linspace(0, 1, a.shape[1])[None, :, None]
    return l[:, None] * (1 - t) + r[:, None] * t


def outline(p):
    a = np.asarray(Image.open(IMG / f"{p['id']}.webp").convert("RGB")).astype(float)
    g, pre = group(p), p["id"][:2]
    if g.endswith("splash") or g == "ap spray":
        m = flat(a, pre, True)
    elif p["r"].startswith("3rd Gen") and p["r"] not in ("3rd Gen Figures", "3rd Gen Primer") or p["id"] in ("ak-3rd-gen-air-green-primer", "ak-3rd-gen-white-primer"):  # a white cap and label on white
        m = biggest(N.binary_opening(a.min(2) < 252, np.ones((2, 2))), 0.004)
        m = solid(waist(m, 1), 25, (0.42, 0.96))
    elif g == "ap older":  # a white cap, and a stray logo beside the base
        m = biggest(N.binary_opening(N.gaussian_filter(a.min(2), 0.8) < 252, np.ones((3, 3))), 0.02)
        m = solid(waist(m, 1, 0.75, (0.45, 0.7)), 9)
    elif pre == "tt" or not is_white(a) and pre not in ("p3", "td"):
        m = biggest(N.binary_opening(N.gaussian_filter(np.abs(a - behind(a)).max(2), 0.7) > 11, np.ones((5, 5))), 0.1)
        m = solid(waist(N.binary_fill_holes(m)), 7)
    elif pre == "ct":
        m = waist(N.binary_fill_holes(flat(a, pre, False)), 6, 0.5, (0.38, 0.47)) if p["t"] != "spray" else waist(N.binary_fill_holes(flat(a, pre, False)), 3)
        if p["t"] != "spray":  # a pot is one rounded shape: close the white glints across its lid
            m = np.maximum.accumulate(m, 0) & np.maximum.accumulate(m[::-1], 0)[::-1]
            m = np.maximum.accumulate(m, 1) & np.maximum.accumulate(m[:, ::-1], 1)[:, ::-1]
    else:
        m = waist(N.binary_fill_holes(flat(a, pre, False)), 3 if pre in ("p3", "td") else 2)
        if pre == "pa":
            m = solid(m, 9, (0.62, 0.96) if p["r"] != "PRIME" else (0.25, 0.96))
        elif p["t"] != "spray":
            m = solid(m, 5)
    return p["id"], m, (a.min(2) < 250) if is_white(a) else None


def shape(m):
    ys, xs = np.nonzero(m)
    if len(ys) < 400:
        return np.zeros(3200, np.float32), 1e-6
    b = m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    return (np.asarray(Image.fromarray((b * 255).astype("uint8")).resize((40, 80))) > 127).ravel().astype(np.float32), b.shape[1] / b.shape[0]


def trust(masks, among):
    """How well each outline agrees with the fifth most similar one."""
    v, r = map(np.array, zip(*map(shape, masks)))
    v2, r2 = map(np.array, zip(*map(shape, among)))
    both = v @ v2.T
    s = both / (v.sum(1)[:, None] + v2.sum(1)[None] - both + 1e-6) * np.minimum(r[:, None] / r2[None], r2[None] / r[:, None])
    return np.sort(s, 1)[:, -min(6, s.shape[1])]


def borrow(seen, masks):
    """An outline from another bottle that holds everything visible of this one and starts in the same place."""
    q = seen & (np.arange(SIZE)[:, None] < 250)
    if q.sum() < 800 or not len(masks):
        return None
    out = (q[None] & ~masks).sum((1, 2)) / q.sum()
    top = np.abs(masks.any(2).argmax(1) - np.nonzero(q.any(1))[0][0])
    left = np.abs(masks.any(1).argmax(1) - np.nonzero(q.any(0))[0][0])
    right = np.abs(masks.any(1)[:, ::-1].argmax(1) - np.nonzero(q.any(0)[::-1])[0][0])
    size = masks.sum((1, 2)) / solid(N.binary_fill_holes(q), 25).sum()
    ok = (size < 1.1) & (out < 0.02) & (top <= 6) & (left <= 4) & (right <= 4)
    if not ok.any():
        return None
    return masks[int(np.where(ok, out * 100 + 0.3 * (top + left + right), 1e9).argmin())]


def save(job):
    i, m = job
    f = IMG / f"{i}.webp"
    im = Image.open(f).convert("RGB")
    im.putalpha(Image.fromarray((m * 255).astype("uint8")).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7)))
    im.save(f, "WEBP", quality=80, method=4)


def seen_through(i):
    im = Image.open(IMG / f"{i}.webp")
    return i, (np.asarray(im.getchannel("A")) > 127 if im.mode == "RGBA" else None)


def main():
    check = "--check" in sys.argv
    books = {f: json.loads(f.read_text()) for f in sorted(CAT.glob("*.json"))}
    books = {f: b for f, b in books.items() if isinstance(b, dict) and "brand" in b}
    ps = {p["id"]: p for b in books.values() for p in b["items"] if p.get("i")}
    with Pool() as pool:
        done = {i: m for i, m in pool.imap_unordered(seen_through, ps, 60) if m is not None}
        todo = [p for i, p in ps.items() if i not in done]
        cut = {i: (m, seen) for i, m, seen in pool.imap_unordered(outline, todo, 30)}
        good = {}
        for g in sorted({group(p) for p in todo}):
            new = [p["id"] for p in todo if group(p) == g and p["r"] not in OLD and p["id"] not in NEVER]
            old = [i for i in done if group(ps[i]) == g]
            if not new or len(new) + len(old) < 7:
                continue
            masks, s = {i: cut[i][0] for i in new}, None
            s = trust([masks[i] for i in new], [*masks.values(), *(done[i] for i in old)])
            need = 0.45 if g.endswith("splash") else 0.86
            sure = np.stack([*(masks[i] for i, v in zip(new, s) if v > 0.95), *(done[i] for i in old)] or [np.zeros((SIZE, SIZE), bool)])
            for i, v in zip(new, s):
                if v < 0.93 and not g.endswith(("splash", "spray")) and cut[i][1] is not None and (m := borrow(cut[i][1], sure)) is not None:
                    good[i] = m
                elif v >= need:
                    good[i] = masks[i]
        if not check:
            list(pool.imap_unordered(save, good.items(), 30))
    for f, b in books.items():
        for p in b["items"]:
            p.pop("x", None)
            if p["id"] in done or p["id"] in good:
                p["x"] = 1
        if not check:
            f.write_text(json.dumps(b, ensure_ascii=False, separators=(",", ":")))
    left = [p["id"] for p in todo if p["id"] not in good]
    print(f"cut out {len(good)} more, {len(done) + len(good)} of {len(ps)} in all, {len(left)} stay framed")
    return good, left


if __name__ == "__main__":
    main()
