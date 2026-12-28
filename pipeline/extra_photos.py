#!/usr/bin/env python3
"""Fetch the bottle photos that refresh.py can't find: discontinued paints, ranges its shops don't carry,
and paints where its shop shows a color sample or a bad crop instead of the bottle.

    python3 pipeline/extra_photos.py          fetch the ones not saved yet
    python3 pipeline/extra_photos.py --redo   remake them all (do this after refresh.py --redo, which puts its own photos back)

extra_photos.json pairs each paint with one shop photo: {paint id: [photo, shop page, crop]}. The pairs were matched by
name and code and checked by eye, so nothing here guesses. Each crop is a function below. Needs Pillow.
"""
import json, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

from refresh import CAT, IMG, SIZE, load, square, trim

LIST = Path(__file__).with_name("extra_photos.json")


def whole(im):
    return square(trim(im))


def card(im):
    """Vallejo: a color sample on the left, the maker's logo in a corner, the bottle on the right."""
    w, h = im.size
    out = trim(im)
    if out.width > out.height * 0.75:
        im.paste("white", (int(w * 0.82), 0, w, int(h * 0.2)))
        im.paste("white", (0, 0, int(w * 0.6), int(h * 0.15)))
        out = trim(im.crop((int(w * 0.52), 0, w, h)))
    return square(out)


def logo(im):
    """Older Warpaints: a color sample top left and the maker's logo bottom right, around the bottle."""
    w, h = im.size
    if w < h * 0.9 or w > h * 1.1:
        return whole(im)
    im.paste(im.getpixel((int(w * 0.36), int(h * 0.01))), (0, 0, int(w * 0.36), int(h * 0.4)))
    return square(trim(im.crop((int(w * 0.335), 0, int(w * 0.645), h))))


def left(im):
    """The bottle on the left, with an advert beside it."""
    return square(trim(im.crop((0, 0, int(im.width * 0.53), im.height))))


def middle(im):
    """A bottle in the middle of a wide backdrop, with white above and below it."""
    w, h = im.size
    r = int(min(w, h) * 0.36)
    return square(im.crop((w // 2 - r, h // 2 - r, w // 2 + r, h // 2 + r)), 0)


def stamp(im):
    """Formula P3 on white with the shop's pale stamp behind it: keep the bottle, which is darker than the stamp."""
    w, h = im.size
    body = im.convert("L").point(lambda v: 255 if v < 150 else 0).crop((int(w * 0.3), 0, w, h)).getbbox()
    x0, x1, y1 = body[0] + int(w * 0.3), body[2] + int(w * 0.3), body[3]
    mid = im.convert("L").point(lambda v: 255 if v < 246 else 0).crop(((x0 * 2 + x1) // 3, 0, (x0 + x1 * 2) // 3, y1)).getbbox()
    pad = int(w * 0.012)
    return square(im.crop((max(0, x0 - pad), max(0, mid[1] - pad), min(w, x1 + pad), min(h, y1 + pad))))


def snapshot(im):
    """A photo of a used pot on a table: carry the backdrop out to the sides, row by row, so there is no seam."""
    b = im.resize((round(im.width * SIZE / im.height), SIZE), Image.LANCZOS)
    if b.width >= SIZE:
        return square(im, 0)
    x = (SIZE - b.width) // 2
    out = Image.new("RGB", (SIZE, SIZE))
    out.paste(b.crop((2, 0, 4, SIZE)).resize((x, SIZE)), (0, 0))
    out.paste(b.crop((b.width - 4, 0, b.width - 2, SIZE)).resize((SIZE - x - b.width, SIZE)), (x + b.width, 0))
    out.paste(b, (x, 0))
    return out


CROPS = {f.__name__: f for f in (whole, card, logo, left, middle, stamp, snapshot)}


def main():
    want, redo = json.loads(LIST.read_text()), "--redo" in sys.argv

    def work(job):
        pid, (src, _, crop) = job
        f = IMG / f"{pid}.webp"
        if redo or not f.exists():
            try:
                CROPS[crop](load(src)).save(f, "WEBP", quality=80, method=4)
            except Exception as e:
                print("  photo failed:", pid, e)

    with ThreadPoolExecutor(8) as ex:
        list(ex.map(work, want.items()))
    for path in sorted(CAT.glob("*.json")):
        c, n = json.loads(path.read_text()), 0
        for p in c["items"]:
            if p["id"] in want and (IMG / f"{p['id']}.webp").exists():
                p["i"] = 1
                p.setdefault("u", want[p["id"]][1])
                n += 1
        path.write_text(json.dumps(c, ensure_ascii=False, separators=(",", ":")))
        print(f"{c['brand']}: {n} extra photos")


if __name__ == "__main__":
    main()
