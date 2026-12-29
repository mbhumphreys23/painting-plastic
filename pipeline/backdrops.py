#!/usr/bin/env python3
"""Look at each bottle photo's backdrop, so the app can melt it into the paint's color.

The photos themselves are never changed. Three short notes go in the paint list:
  w  how far the bottle reaches from the middle of the photo, in percent
  l  how much to brighten a light grey backdrop to make it white, in percent
  e  1 when the photo has a colored backdrop of its own, 2 when it is dark; its edges fade instead
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image

CAT = Path(__file__).resolve().parent.parent / "catalog"


def look(path):
    a = np.asarray(Image.open(path).convert("RGB"), float)
    h, w = a.shape[:2]
    n = max(2, w // 40)
    # The bottle often touches the top and bottom, so judge the backdrop by the sides.
    side = np.concatenate([a[:, :n].reshape(-1, 3), a[:, -n:].reshape(-1, 3)])
    low, mid = np.percentile(side.min(1), 25), np.median(side, 0)
    out = {}
    if low < 170 or mid.max() - mid.min() > 24:
        return {"w": 30, "e": 2 if mid.max() < 90 else 1}
    if low < 246:
        out["l"] = min(150, round(25500 / low) + 2)  # used to find the bottle, and in the app only in part, or white caps vanish
    ink = 255 - np.minimum(a * out.get("l", 100) / 100, 255).min(2)
    mass = np.where(ink > 40, ink, 0).sum(0)
    if not mass.sum():
        return {**out, "w": 30}
    c = np.cumsum(mass) / mass.sum()
    x0, x1 = np.searchsorted(c, [0.015, 0.985])
    reach = max(w / 2 - x0, x1 - w / 2) / w * 100
    return {"w": int(min(50, max(10, round(reach / 2) * 2))), **out}


def main():
    for f in sorted(CAT.glob("*.json")):
        book = json.loads(f.read_text())
        if not isinstance(book, dict) or not isinstance(book.get("items"), list):
            continue
        for p in book["items"]:
            for k in "wlex":
                p.pop(k, None)
            photo = CAT / "img" / f"{p['id']}.webp"
            if p.get("i") and photo.exists():
                p.update(look(photo))
        f.write_text(json.dumps(book, ensure_ascii=False, separators=(",", ":")))


if __name__ == "__main__":
    main()
