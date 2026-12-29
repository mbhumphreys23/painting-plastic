#!/usr/bin/env python3
"""Build the extra brands: the ones that stay off until someone turns them on in the catalog.

    python3 pipeline/more_brands.py          names and colors, plus any shop photos not saved yet
    python3 pipeline/more_brands.py --redo   also remake the photos

Names and colors come from pipeline/sources. Scale75, Green Stuff World and Turbo Dork get bottle photos from shops,
and Scale75 and Speedpaint get a real painted sample. Paints keep their id, so nobody's collection breaks. Needs Pillow.
"""
import json, re, sys
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

import refresh as r
import seed

CAT, IMG, SWATCH = r.CAT, r.IMG, r.CAT / "swatch"
# key: name, pot shape, id prefix, source file, {set: (range, type)}
BRANDS = {
    "scale75": ("Scale75", "dropper", "sc", "Scale75", {
        "Scale Color Range": ("Scalecolor", "standard"), "Metal N Alchemy Range": ("Metal n' Alchemy", "metallic"), "Artist Range": ("Artist", "standard"), "Fantasy & Games Range": ("Fantasy & Games", "standard"),
        "FX Range": ("FX Fluor", "standard"), "Instant Colors Range": ("Instant Colors", "contrast"), "Inktensity Range": ("Inktensity", "ink"), "Warfront  Range": ("Warfront", "standard"), "Soil Works": ("Soil Works", "technical"), "Primers": ("Primer", "primer")}),
    "reaper": ("Reaper", "dropper", "rp", "Reaper", {
        "Master Series Paints Core Colors": ("Master Series", "standard"), "Master Series Paints Pathfinder": ("Pathfinder", "standard"), "Master Series Paints Bones": ("Bones", "standard"),
        "Master Series Paints Core Colors Wash": ("Master Series", "wash"), "Master Series Paints Core Colors Primer": ("Master Series", "primer")}),
    "greenstuff": ("Green Stuff World", "dropper", "gs", "GreenStuffWorld", {
        "Acrylic Colors": ("Acrylic Color", "standard"), "Metallic Colors": ("Metallic", "metallic"), "Fluor Metallic": ("Fluor", "standard"), "Candy Ink Metallic": ("Candy Ink", "ink"), "Chameleon Colorshift Metallic": ("Chameleon", "metallic"),
        "Wash Ink": ("Wash Ink", "wash"), "Intensity Ink": ("Intensity Ink", "ink"), "Matt Surface": ("Surface Primer", "primer"), "Gloss Surface": ("Surface Primer", "primer")}),
    "coatdarms": ("Coat d'Arms", "pot", "cd", "CoatDArmes", {
        "Fantasy Range": ("Fantasy", "standard"), "Fantasy Range - Ink Wash": ("Ink Wash", "wash"), "Military Range": ("Military", "standard"), "World War II Range": ("World War II", "standard"), "Brushscape Range": ("Brushscape", "technical")}),
    "foundry": ("Foundry", "pot", "fo", "Foundry", {"Foundry Paint System": ("Paint System", "standard")}),
    "warcolours": ("Warcolours", "dropper", "wc", "Warcolours", {
        "One-coat paints": ("One Coat", "standard"), "Layer paints": ("Layer", "layer"), "Metallic paints": ("Metallic", "metallic"), "Transparent paints": ("Transparent", "ink"), "Inks for Shading and Glazing": ("Ink", "ink"),
        "Glazing paints": ("Glaze", "ink"), "Paints for undercoating": ("Undercoat", "primer")}),
    "tamiya": ("Tamiya", "bottle", "tm", "Tamiya", {
        "Acrylics Mini Gloss": ("Acrylic Gloss", "standard"), "Acrylics Mini Flat": ("Acrylic Flat", "standard"), "Tamiya Spray": ("Spray TS", "spray"), "Aircraft Spray": ("Spray AS", "spray")}),
    "ammo": ("Ammo by Mig", "dropper", "am", "Mig", {"Acrylics": ("Acrylic", "standard"), "Primers": ("One Shot Primer", "primer"), "Washes": ("Wash", "wash")}),
    "kimera": ("Kimera Kolors", "dropper", "km", "KimeraKolors", {"Kimera Kolors Pure Pigments": ("Pure Pigments", "standard")}),
    "turbodork": ("Turbo Dork", "bottle", "td", None, {}),
}
METAL = re.compile(r"\b(gold|silver|bronze|copper|brass|steel|gun ?metal|aluminium|aluminum|metallic|chrome|titan(ium)?|pewter)\b", re.I)
PLAIN = re.compile(r"gold(en)? (yellow|brown|ochre|skin|flesh|blond)|steel (blue|grey|legion)|flesh|new gold|copper verdigris", re.I)


def pid(pre, rng, n):
    return f"{pre}-{seed.slug(rng)}-{seed.slug(n)}"


def build(k):
    name, pot, pre, src, sets = BRANDS[k]
    out = {}
    for x in seed.mpp(src) if src else []:
        if x["set"] not in sets:
            continue
        rng, typ = sets[x["set"]]
        n = seed.tidy(x["name"])
        if typ == "standard" and METAL.search(n) and not PLAIN.search(n):
            typ = "metallic"
        if re.search(r"varnish|medium\b|thinner|retarder|sealer", n, re.I):
            typ = "technical"
        elif typ == "standard" and re.search(r"\b(wash|liner)$", n, re.I) and k == "reaper" and "Wash" in n:
            typ = "wash"
        i = pid(pre, rng, n)
        out.setdefault(i, {"id": i, "n": n, "r": rng, "t": typ, "h": x["hex"].upper()})
    return out


def shop_items(lists):
    """(brand, name, range, type, code, product, photo crop) for the shops' single bottles."""
    for p in lists[(r.GN, "scale75")]:
        m = re.match(r"Scale75: Scalecolor ?(?P<k>Metal n' Alchemy|Inktensity|FX Fluor)? ?- (?P<n>.+?)(?: \(Metallic\))? \((?P<c>S\w+-\d+)\)", re.sub(r"\s+", " ", p["title"]))
        if m and "Set" not in m["n"] and "Collection" not in m["n"]:
            yield "scale75", m["n"], m["k"] or "Scalecolor", {"Metal n' Alchemy": "metallic", "Inktensity": "ink"}.get(m["k"], "standard"), m["c"], p, "whole"
    for p in lists[(r.TI, "green-stuff-world-paints")]:
        t = re.sub(r"\s+", " ", re.sub(r"( New)+$", "", p["title"].strip()))
        for pat, rng, typ in ((r"Acrylic Color (.+)", "Acrylic Color", "standard"), (r"Metallics (?:Metallic Paint )?(?!Metal Filters)(.+)", "Metallic", "metallic"), (r"Fluor Fluor Paint (.+)", "Fluor", "standard"), (r"Inks Wash Ink (.+)", "Wash Ink", "wash"),
                              (r"Inks Intensity Ink (.+)", "Intensity Ink", "ink"), (r"Inks Candy Ink (.+)", "Candy Ink", "ink"), (r"Chameleon Paint Chameleon (.+)", "Chameleon", "metallic"), (r"Dipping Ink 60 ?ml - (.+?)(?: DIP)?", "Dipping Ink", "contrast")):
            m = re.fullmatch("Green Stuff World " + pat, t, re.I)
            if m and not re.search(r"\bset\b", t, re.I):
                n = m[1].title() if m[1].isupper() else m[1]
                yield "greenstuff", seed.tidy(n), rng, typ, None, p, "card"
                break
    for p in lists[(r.MIL, "turbo-dork")]:
        n = re.sub(r"^Turbo Dork ", "", p["title"].strip())
        if not re.search(r"palette|stick|\bset\b|brush|sticker|bottle|shirt|medium|\bpack\b", n, re.I):
            yield "turbodork", n, "Turbo Dork", "metallic", None, p, "keep"


def picture(p, crop):
    im = r.load(p["images"][0]["src"])
    w, h = im.size
    if crop == "keep":
        s, col = min(w, h), r.hx(r.region(im, 0.04, 0.3, 0.2, 0.6))
        return im.crop(((w - s) // 2, (h - s) // 2, (w + s) // 2, (h + s) // 2)).resize((r.SIZE, r.SIZE), Image.LANCZOS), col
    if crop == "card":  # the bottle on the left, a flat sample on the right
        b = r.trim(im)
        if b.width > b.height * 0.6:
            col = r.hx(r.region(im, 0.5, 0.35, 0.78, 0.45))
            return r.square(r.trim(im.crop((0, 0, int(w * 0.4), h)))), col if min(r.gap((255, 255, 255), tuple(int(col[i:i + 2], 16) for i in (1, 3, 5))), 99) > 8 else None
        return r.square(b), r.hx(r.region(b, 0.25, 0.86, 0.75, 0.95))
    b = r.trim(im)
    return r.square(b), r.hx(r.region(b, 0.3, 0.9, 0.7, 0.96))


def stroke(im):
    """A shop's painted sample on white, cut close."""
    b = r.trim(im, 30)
    return b.resize((420, max(1, round(b.height * 420 / b.width))), Image.LANCZOS)


def main():
    redo = "--redo" in sys.argv
    IMG.mkdir(exist_ok=True)
    SWATCH.mkdir(exist_ok=True)
    lists = dict(r.listing(j) for j in ((r.GN, "scale75"), (r.TI, "green-stuff-world-paints"), (r.MIL, "turbo-dork"), (r.AP, "speedpaint-singles")))
    cats = {}
    for k in BRANDS:
        f = CAT / f"{k}.json"
        cats[k] = {p["id"]: p for p in json.loads(f.read_text())["items"]} if f.exists() else {}
        for i, p in build(k).items():
            cats[k].setdefault(i, p)
    by = {k: {(p["r"], r.key(p["n"])): p for p in c.values()} for k, c in cats.items()}
    todo, seen = [], set()
    for k, n, rng, typ, code, prod, crop in shop_items(lists):
        if not prod["images"]:
            continue
        e = by[k].get((rng, r.key(n)))
        new = e is None
        if new:
            e = {"id": pid(BRANDS[k][2], rng, n), "n": n, "r": rng, "t": typ}
        if e["id"] in seen:
            continue
        seen.add(e["id"])
        if code:
            e["c"] = code
        host = {"scale75": r.GN, "greenstuff": r.TI, "turbodork": r.MIL}[k]
        e["u"] = f"https://{host}/products/{prod['handle']}"
        todo.append((k, e, new, prod, crop))

    def work(t):
        k, e, new, prod, crop = t
        f, s = IMG / f"{e['id']}.webp", SWATCH / f"{e['id']}.webp"
        im = col = None
        try:
            if redo or new or not f.exists():
                im, col = picture(prod, crop)
            if k == "scale75" and len(prod["images"]) > 1 and (redo or not s.exists()):
                stroke(r.load(prod["images"][1]["src"])).save(s, "WEBP", quality=82)
        except Exception as x:
            print("  photo failed:", e["n"], x)
        return t, im, col

    with ThreadPoolExecutor(12) as ex:
        for (k, e, new, *_), im, col in ex.map(work, todo):
            f = IMG / f"{e['id']}.webp"
            if im:
                im.save(f, "WEBP", quality=80, method=4)
            if f.exists():
                e["i"] = 1
            if (SWATCH / f"{e['id']}.webp").exists():
                e["s"] = 1
            if new and col:
                e["h"] = col
                cats[k][e["id"]] = e
            elif new:
                f.unlink(missing_ok=True)
    for k, c in cats.items():
        items = sorted(c.values(), key=lambda p: (p["r"], p["n"]))
        (CAT / f"{k}.json").write_text(json.dumps({"key": k, "brand": BRANDS[k][0], "pot": BRANDS[k][1], "items": items}, ensure_ascii=False, separators=(",", ":")))
        print(f"{BRANDS[k][0]}: {len(items)} paints, {sum(1 for p in items if p.get('i'))} with photos")

    # Speedpaint: the shop shows a face painted in one coat of each paint, on the right of its second picture.
    f = CAT / "armypainter.json"
    ap = json.loads(f.read_text())
    page = {p["u"].rsplit("/", 1)[-1]: p for p in ap["items"] if p.get("u") and p["r"] == "Speedpaint"}

    def face(prod):
        e = page.get(prod["handle"])
        s = e and SWATCH / f"{e['id']}.webp"
        if not e or len(prod["images"]) < 2:
            return
        try:
            if redo or not s.exists():
                im = r.load(prod["images"][1]["src"])
                w, h = im.size
                if min(im.getpixel((int(w * 0.93), int(h * 0.6)))) > 235:  # only the pictures laid out that way
                    im.crop((int(w * 0.54), int(h * 0.32), int(w * 0.86), int(h * 0.99))).resize((210, 440), Image.LANCZOS).save(s, "WEBP", quality=82)
            if s.exists():
                e["s"] = 1
        except Exception as x:
            print("  sample failed:", e["n"], x)

    with ThreadPoolExecutor(12) as ex:
        list(ex.map(face, lists[(r.AP, "speedpaint-singles")]))
    f.write_text(json.dumps(ap, ensure_ascii=False, separators=(",", ":")))
    print("Speedpaint samples:", sum(1 for p in ap["items"] if p.get("s")))


if __name__ == "__main__":
    main()
