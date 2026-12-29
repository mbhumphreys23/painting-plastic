#!/usr/bin/env python3
"""Add shop photos, product codes and newly released paints to catalog/*.json.

    python3 pipeline/refresh.py            fetch the shop lists and any photos not saved yet
    python3 pipeline/refresh.py --redo     also remake every photo

Paints already in the catalog keep their id and color, so nobody's collection breaks. A paint the
shops stop listing stays too. New paints get a color read from the shop's swatch or the bottle.
extra_photos.py adds the photos these shops don't have. Needs Pillow.
"""
import datetime, io, json, re, statistics, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image, ImageDraw

import seed

ROOT = Path(__file__).resolve().parent.parent
CAT, IMG = ROOT / "catalog", ROOT / "catalog/img"
UA = {"User-Agent": "Mozilla/5.0 (paint catalog refresh)"}
SIZE = 288

AP, P3, MIL, GN, WG, TI = "thearmypainter.com", "warmachine.gg", "shop.millenniumgames.com", "gnomishbazaar.com", "www.wargamesusa.com", "tistaminis.com"
MIE = "mierce-miniatures.com"
SKIP = re.compile(r"\bset\b|bundle|\bpack\b|brush set|\bmega\b|\(\d+ colors\)|marker|sponge|freeze warning|varnish, 100|\b200 ?ml|apron|mug\b|\bbox\b| ork skin$|^historical: wwii|vol\. \d", re.I)

# Each rule: shop, collection, brand, title pattern (n = name, c = code), range, type, photo crop, where to read the color.
# crop: whole = trim the white border; right = bottle on the right of a swatch card; left = bottle on the left; keep = leave the backdrop.
# trust: the shop's color replaces the starting one, because the label shows the maker's own swatch.
# splash: show the second photo, the bottle splashing into its own paint, when there is one; the color still comes from the plain bottle.
# color: dot-left / dot-right = the round swatch on the card; edge = the backdrop; hexagon = the label card; triangle = the shaded sample; body = the paint seen in the container.
R = []
def rule(shop, coll, brand, pat, rng, typ, crop="whole", color="body", img=0, only=None, trust=False, splash=False):
    R.append(dict(shop=shop, coll=coll, brand=brand, pat=re.compile(pat, re.I), rng=rng, typ=typ, crop=crop, color=color, img=img, only=only, trust=trust, splash=splash))

rule(AP, "all", "armypainter", r"^Warpaints Fanatic Metallic: (?P<n>.+)", "Warpaints Fanatic", "metallic", splash=True)
rule(AP, "all", "armypainter", r"^Warpaints Fanatic Wash: (?P<n>.+)", "Warpaints Fanatic", "wash", splash=True)
rule(AP, "all", "armypainter", r"^Warpaints Fanatic Effects: (?P<n>.+)", "Warpaints Fanatic", "technical", splash=True)
rule(AP, "all", "armypainter", r"^Warpaints Fanatic(?::| -) (?P<n>.+)", "Warpaints Fanatic", "standard", trust=True, splash=True)
rule(AP, "all", "armypainter", r"^Speedpaint: (?P<n>.+)", "Speedpaint", "contrast", trust=True)
rule(AP, "all", "armypainter", r"^Warpaints Air Metallics: (?P<n>.+)", "Warpaints Air", "metallic")
rule(AP, "all", "armypainter", r"^Warpaints Air(?: Fluorescent)?(?::| -) (?P<n>.+)", "Warpaints Air", "air", trust=True)
rule(AP, "all", "armypainter", r"^John Blanche Masterclass: (?P<n>.+)", "John Blanche Masterclass", "standard", color="hexagon")
rule(AP, "all", "armypainter", r"^Historical: (?P<n>.+)", "Historical", "standard", color="hexagon")
rule(AP, "all", "armypainter", r"^Colour Primer: (?P<n>.+)", "Colour Primer", "spray")
rule(P3, "p3-paints", "p3", r"^P3 Paints: (?P<n>.+)", "P3 Paints", "standard", "keep", "edge")
rule(MIL, "paints", "twothincoats", r"^(?P<n>.+?)(?: 15ml)?$", "Two Thin Coats", "standard", "left", "dot-right", only="Two Thin Coats")
G = r"^Monument Hobbies Pro Acryl: "
rule(GN, "monument-hobbies", "proacryl", G + r"AMP Colors - (?P<n>.+?) \(22ml\) \((?P<c>AMP-\w+)\)", "AMP Colors", "standard")
rule(GN, "monument-hobbies", "proacryl", G + r"(?:[\w ]+ - )?(?P<n>[^-()]+?)(?: \((?:Satin|Metallic|Matte)\))* \(22ml\) \((?P<c>MPA-S\d+)\)", "Signature Series", "standard")
rule(GN, "monument-hobbies", "proacryl", G + r"(?P<n>.+?)(?: \(Metallic\))? \(22ml\) \((?P<c>MPA-F?\d+)\)", "Pro Acryl", "standard")
rule(GN, "monument-hobbies", "proacryl", G + r"PRIME - (?P<n>.+?) \(\d+ml\) \((?P<c>MPAP-\d+)\)", "PRIME", "primer")
rule(GN, "monument-hobbies", "proacryl", G + r"1-Step (?P<c>5\d\d) - (?P<n>.+)", "1-Step", "contrast")
rule(GN, "monument-hobbies", "proacryl", G + r"Expert Acrylics (?P<c>\d+) - (?P<n>.+)", "Expert Acrylics", "standard")
A = r"^AK Interactive "
rule(GN, "all", "ak", A + r"3GEN Figures: (?P<n>.+?) \(1\dml\) \((?P<c>AK\d+)\)", "3rd Gen Figures", "standard", color="edge")
rule(GN, "all", "ak", A + r"3GEN: (?P<n>.+?)(?: - (?:Metallic|Intense|Color Punch|Auxiliary|Pastel))? \(18ml\) \((?P<c>AK\d+)\)", "3rd Gen", "standard", color="edge", img=1)
rule(GN, "all", "ak", A + r"Quick Gen: (?P<n>.+?) \(18ml\) \((?P<c>AK\d+)\)", "Quick Gen", "contrast", color="triangle", img=1, trust=True)
rule(GN, "all", "ak", A + r"The Inks: (?P<n>.+?) \(30ml\) \((?P<c>AK\d+)\)", "The Inks", "ink")
rule(GN, "all", "ak", r"^AK Interactive: (?P<n>.+? Wash) \(18ml\) \((?P<c>AK\d+)\)", "Washes", "wash")
for kind, typ in (("Base", "base"), ("Layer", "layer"), ("Shade", "wash"), ("Contrast", "contrast"), ("Technical", "technical"), ("Dry", "dry")):
    rule(WG, "citadel", "citadel", rf"^(?P<n>.+?) - (?:Citadel )?{kind} Paint", kind, typ)
rule(WG, "citadel", "citadel", r"^(?P<n>.+?) - Warhammer Tone Pro Paint", "Tone Pro", "layer")
rule(WG, "citadel", "citadel", r"^(?P<n>.+?) - (?:Citadel )?Spray Primer", "Spray", "spray")
for coll, kind, typ in (("games-workshop-citadel-base-paints", "Base", "base"), ("games-workshop-citadel-layer-paints", "Layer", "layer"), ("games-workshop-citadel-shade-paints", "Shade", "wash"),
                        ("games-workshop-contrast-paints", "Contrast", "contrast"), ("games-workshop-citadel-dry-paints", "Dry", "dry"),
                        ("games-workshop-citadel-technical-paints", "Technical", "technical"), ("games-workshop-air-paints-airbrush", "Air", "air")):
    rule(TI, coll, "citadel", r"^(?:\w+: ?|Technical )?(?P<n>.+?)(?: New)?$", kind, typ)
rule(TI, "vallejo-game-colour", "vallejo", r"Game Colou?r (?:Paint )?(?:Game )?Ink (?P<n>.+?) \((?P<c>\d\d\.\d+)\)$", "Game Color Ink", "ink")
rule(TI, "vallejo-game-colour", "vallejo", r"Paint - (?P<n>.+? Wash) \((?P<c>73\.\d+)\)$", "Game Color Wash", "wash")
rule(TI, "vallejo-game-colour", "vallejo", r"Game (?:Color|Extra Opaque) (?P<n>.+?) \((?P<c>72\.\d+)\)$", "Game Color", "standard")
C = r" \((?P<c>\d\d\.\d+)\)$"
rule(TI, "vallejo-model-colour", "vallejo", r"Model Colour Paint -? ?(?P<n>.+?)" + C, "Model Color", "standard", "right", "dot-left")
rule(TI, "model-air", "vallejo", r"Model Air Paint -? ?(?P<n>.+?)(?: ?\(6/Bx\))?" + C, "Model Air", "air", "right", "dot-left")
rule(TI, "vallejo-game-air", "vallejo", r"Game Air (?P<n>.+?)" + C, "Game Air", "air")
rule(TI, "vallejo-metal-colour", "vallejo", r"Metal Colour Paint (?P<n>.+?) 32 ?ml" + C, "Metal Color", "metallic", "right", "dot-left", trust=True)
rule(TI, "vallejo-model-wash", "vallejo", r"Model Wash (?P<n>.+?)" + r" \((?P<c>76\.\d+)\)$", "Model Wash", "wash", "right", "dot-left")
rule(TI, "vallejo-xpress-color", "vallejo", r"^Vallejo\s+(?P<n>.+?) Xpress Color(?: New)?$", "Xpress Color", "contrast")
rule(TI, "vallejo-1", "vallejo", r"Panzer Aces Paint (?P<n>.+?)" + C, "Panzer Aces", "standard", "right", "dot-left")
rule(TI, "vallejo-1", "vallejo", r"Mecha Colour Paint (?!Primer)(?P<n>.+?)" + C, "Mecha Color", "air", "right", "dot-left")
rule(TI, "vallejo-1", "vallejo", r"True Metallic (?P<n>.+? (?:Base|Light|Shade|Airbrush))$", "True Metallic Metal", "metallic")
rule(TI, "vallejo-1", "vallejo", r"Hobby Primer (?P<n>.+?)(?: New)?$", "Hobby Paint", "spray")
rule(TI, "vallejo-1", "vallejo", r"Surface Primer Acrylic- ?(?P<n>.+?) 60ml", "Surface Primer", "primer")

# Gnomish Bazaar has the newer Vallejo paints the shop above doesn't, Mierce the Squidmar range.
for coll, name, pre, typ in (("vallejo-model-color", "Model Color", "70", "standard"), ("vallejo-game-color", "Game Color", "72", "standard"), ("vallejo-game-air", "Game Air", "76", "air")):
    rule(GN, coll, "vallejo", rf"^Vallejo {name}: (?P<n>.+?) \((?P<c>{pre}\.\d+)\)", name, typ)
rule(MIE, "all-hobby-brands", "vallejo", r"^Vallejo Squidmar Color (?P<n>.+?)(?<! Set)$", "Squidmar Color", "standard", "dark", "bottle")

SPELL = ((r"\barmor\b", "armour"), (r"\bgray", "grey"), (r"aluminum", "aluminium"), (r"\bmatte\b", "matt"), (r"flour", "fluor"), (r"turqoise", "turquoise"), (r"vermillion", "vermilion"), (r"inmaculate", "immaculate"),
         (r"\boff white", "offwhite"), (r"fleshtone", "flesh tone"), (r"silvergrey", "silver grey"), (r"\bij([an])\b|\blj([an])\b", r"ij\1\2"), (r"tanker", "tank crew"), (r"[.']", ""))
ALIAS = {"anthonian-camoshade": "athonian-camoshade", "carrosburg-crimson": "carroburg-crimson", "saytr-brown": "satyr-brown", "ultramarine-blue-contrast": "ultramarines-blue", "death-world-forest": "deathworld-forest",
         "iyaden-yellow": "iyanden-yellow", "hexos-palesune": "hexos-palesun", "templeguard-blue": "temple-guard-blue", "trollslayer-orange": "troll-slayer-orange", "flayed-one-flesh-layer": "flayed-one-flesh",
         "gehannas-gold": "gehennas-gold", "deathclaw-browns": "deathclaw-brown", "mortarion-grime": "mortarian-grime", "catachan-flesh-tone": "catachan-flesh", "spiritstone": "spiritstone-red", "tyrant-blue": "tyran-blue"}
METAL = re.compile(r"\b(gold|silver|bronze|copper|brass|steel|iron|alumini?um|metal|metallic|chrome|gun ?metal|platinum|tin|mythril|plate armou?r|alloy|pewter|zinc)\b", re.I)
NOT_METAL = re.compile(r"gold(en)? (yellow|brown|ochre)|steel (blue|grey)|flesh|chrome (oxide )?green|iron oxide|metal medium|steel legion|copper brown|tin bitz wash", re.I)


def fetch(u, tries=3):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=40).read()
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(1.5 * (i + 1))


def listing(job):
    shop, coll = job
    out = []
    for page in range(1, 30):
        try:
            got = json.loads(fetch(f"https://{shop}/collections/{coll}/products.json?limit=250&page={page}"))["products"]
        except Exception as e:
            print(f"  {shop}/{coll} page {page}: {e}")
            break
        out += got
        if len(got) < 250:
            break
        time.sleep(0.3)
    return job, out


def key(n):
    n = re.sub(r"\((metallic|fluo\w*|satin|matte?)\)|\bcolou?r\b|\b(fs|ral) ?\d+|air paint$|- ?(air ?)+$|- layer$|^games workshop warhammer paints|^citadel contrast:|^base ", "", n.lower())
    for a, b in SPELL:
        n = re.sub(a, b, n)
    k = seed.slug(n)
    return ALIAS.get(k, k)


def hx(px):
    return "#%02X%02X%02X" % tuple(int(statistics.median(p[i] for p in px)) for i in range(3))


def gap(a, b):
    return max(abs(x - y) for x, y in zip(a, b))


def region(im, x0, y0, x1, y1):
    w, h = im.size
    return list(im.crop((int(x0 * w), int(y0 * h), max(int(x0 * w) + 1, int(x1 * w)), max(int(y0 * h) + 1, int(y1 * h)))).resize((24, 24)).getdata())


def trim(im, tol=14):
    """Cut away a plain light border."""
    w, h = im.size
    m = im.convert("L").point(lambda v: 255 if v < 255 - tol else 0)
    b = m.getbbox()
    return im.crop(b) if b and (b[2] - b[0]) > w * 0.1 and (b[3] - b[1]) > h * 0.2 else im


def square(im, pad=0.04):
    s = int(max(im.size) * (1 + 2 * pad))
    o = Image.new("RGB", (s, s), "white")
    o.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
    return o.resize((SIZE, SIZE), Image.LANCZOS)


def disc(im, side):
    """The round swatch on a shop's card: the largest flat patch of color on that side."""
    w, h = im.size
    best = None
    xs = range(8, 48, 4) if side == "left" else range(56, 92, 4)
    for x in xs:
        for y in range(16, 84, 4):
            px = region(im, x / 100 - 0.05, y / 100 - 0.05, x / 100 + 0.05, y / 100 + 0.05)
            sd = sum(statistics.pstdev([p[i] for p in px]) for i in range(3))
            if min(statistics.mean(p[i] for p in px) for i in range(3)) > 244:
                continue
            if best is None or sd < best[0]:
                best = (sd, hx(px))
    return best[1] if best and best[0] < 14 else None


def load(u):
    im = Image.open(io.BytesIO(fetch(u + ("&" if "?" in u else "?") + "width=700")))
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGB", im.size, "white")
        bg.paste(im, mask=im.split()[3])
        return bg
    return im.convert("RGB")


# AK prints some bottles on a card in the paint's color, always in the same spot. This is the bottle's outline there, on a 700 pixel card.
BOTTLE = [(440, 64), (552, 64), (555, 100), (556, 154), (559, 170), (560, 226), (562, 230), (561, 262), (574, 268), (574, 550), (419, 550), (419, 268), (431, 262), (430, 230), (433, 226), (434, 170), (436, 154), (438, 100)]


def lift(im):
    """Take the bottle off AK's colored card and put it on white. The foot of the card is white already, so its shadow stays."""
    k, (w, h) = 700 / im.width, im.size
    mask = Image.new("L", (1400, 1400))
    ImageDraw.Draw(mask).polygon([(2 * x, 2 * y) for x, y in BOTTLE], fill=255)
    ImageDraw.Draw(mask).rectangle((760, 1106, 1240, 1400), fill=255)
    out = Image.new("RGB", (w, h), "white")
    out.paste(im, mask=mask.resize((w, h), Image.LANCZOS))
    return square(out.crop((int(380 / k), int(60 / k), int(620 / k), int(625 / k))))


# Where the paint itself shows in each container, as fractions of the trimmed photo.
PA = (0.25, 0.93, 0.48, 0.97)
SPOTS = {
    "Warpaints Fanatic": (0.58, 0.51, 0.68, 0.57), "Speedpaint": (0.48, 0.62, 0.58, 0.66), "Warpaints Air": (0.38, 0.7, 0.48, 0.78), "Colour Primer": (0.32, 0.8, 0.42, 0.88),
    "Pro Acryl": PA, "Signature Series": PA, "AMP Colors": PA, "1-Step": PA, "PRIME": (0.2, 0.91, 0.55, 0.95), "Expert Acrylics": (0.38, 0.7, 0.56, 0.76),
    "Quick Gen": (0.3, 0.94, 0.7, 0.97), "The Inks": (0.42, 0.91, 0.56, 0.94), "Washes": (0.25, 0.945, 0.7, 0.975),
    "Game Color": (0.3, 0.955, 0.7, 0.985), "Game Color Wash": (0.3, 0.955, 0.7, 0.985), "Game Color Ink": (0.3, 0.955, 0.7, 0.985), "Xpress Color": (0.3, 0.955, 0.7, 0.985), "True Metallic Metal": (0.3, 0.955, 0.7, 0.985),
}
POT = (0.84, 0.7, 0.92, 0.8)  # Citadel: the bare side of the pot


def coats(im):
    """Two Thin Coats has three photo styles: swatch card, plain grey, and grey-blue fade."""
    w, h = im.size
    if w > h * 1.15:
        return im.crop(((w - h) // 2, 0, (w + h) // 2, h)).resize((SIZE, SIZE), Image.LANCZOS), hx(region(im, 0.44, 0.31, 0.47, 0.35))
    if min(im.getpixel((3, 3))) < 240:
        return im.crop((int(w * 0.1), int(h * 0.05), int(w * 0.95), int(h * 0.9))).resize((SIZE, SIZE), Image.LANCZOS), hx(region(im, 0.13, 0.15, 0.24, 0.22))
    col = hx(region(im, 0.6, 0.34, 0.76, 0.42))
    b = im.crop((int(w * 0.18), int(h * 0.19), int(w * 0.41), int(h * 0.79)))
    b = b.resize((round(b.width * SIZE / b.height), SIZE), Image.LANCZOS)
    x0 = (SIZE - b.width) // 2
    out = Image.new("RGB", (SIZE, SIZE))
    # carry the card's grey out to the sides, row by row, so there is no seam
    out.paste(b.crop((0, 0, 2, SIZE)).resize((x0, SIZE)), (0, 0))
    out.paste(b.crop((b.width - 2, 0, b.width, SIZE)).resize((SIZE - x0 - b.width, SIZE)), (x0 + b.width, 0))
    out.paste(b, (x0, 0))
    return out, col


def photo(r, prod):
    ims = [i["src"] for i in prod["images"]]
    im = load(ims[min(r["img"], len(ims) - 1)])
    w, h = im.size
    c, col = r["crop"], None
    if r["brand"] == "twothincoats":
        return coats(im)
    if r["color"].startswith("dot"):
        col = disc(im, r["color"][4:])
    elif r["color"] == "edge":
        src = im if r["img"] == 0 or len(ims) < 2 else load(ims[0])
        col = hx(region(src, 0.12, 0.42, 0.4, 0.56) if r["brand"] == "ak" else region(src, 0.02, 0.3, 0.12, 0.6))
    elif r["color"] == "hexagon" and len(ims) > 1:
        col = hx(region(load(ims[1]), 0.42, 0.22, 0.58, 0.3))
    elif r["color"] == "triangle":
        col = hx(region(load(ims[0]), 0.3, 0.27, 0.38, 0.35))
    if r["brand"] == "ak" and w == h and min(im.getpixel((int(w * 0.55), h // 2))) < 235 and gap(im.getpixel((int(w * 0.55), h // 2)), im.getpixel((int(w * 0.9), h // 2))) < 12:
        return lift(im), col  # the bottle on a card in the paint's own color
    if r["rng"] == "John Blanche Masterclass":  # a little color scale beside the bottle
        im.paste("white", (int(w * 0.7), 0, w, h))
    if c == "keep":
        s = min(w, h)
        out = im.crop(((w - s) // 2, (h - s) // 2, (w + s) // 2, (h + s) // 2)).resize((SIZE, SIZE), Image.LANCZOS)
    else:
        if c == "dark":  # a small bottle on black: clear everything black that touches the corner
            from PIL import ImageDraw, ImageFilter
            m = im.convert("L").point(lambda v: 255 if v > 10 else 0).filter(ImageFilter.MaxFilter(3))
            ImageDraw.floodfill(m, (0, 0), 128)
            m = m.point(lambda v: 0 if v == 128 else 255).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
            white = Image.new("RGB", im.size, "white")
            white.paste(im, (0, 0), m)
            out = square(trim(white))
            return out, hx(region(out, 0.42, 0.4, 0.58, 0.45))
        out = trim(im)
        if c == "right" and out.width > out.height * 0.75:
            out = trim(im.crop((int(w * 0.52), 0, w, h)))
        if r["color"] == "body":
            if r["brand"] == "vallejo" and out.width > out.height * 0.75:  # a card: color on the left, bottle on the right
                col = disc(im, "left") or hx(region(out, 0.03, 0.08, 0.2, 0.3))
                im.paste("white", (int(w * 0.82), 0, w, int(h * 0.2)))  # the maker's logo in the corner
                out = trim(im.crop((int(w * 0.52), 0, w, h)))
            else:
                col = hx(region(out, *(POT if r["brand"] == "citadel" else SPOTS.get(r["rng"], SPOTS["Game Color"]))))
        if r["rng"] == "Metal Color":  # the card shows a shiny highlight, the bottle shows the metal
            col = hx(region(out, 0.3, 0.92, 0.7, 0.96))
        out = square(out)
    if r["splash"] and len(ims) > 1:
        out = square(trim(load(ims[1])))
    return out, col


def kind(r, n):
    if r["rng"] == "Squidmar Color" and re.search(r" Ink$|^Fluorescent|Yellow", n):
        return "ink" if n.endswith("Ink") else "standard"
    if r["typ"] in ("standard", "air", "layer", "base") and METAL.search(n) and not NOT_METAL.search(n):
        return "metallic"
    if r["brand"] == "twothincoats" and (n.endswith("Wash")):
        return "wash"
    if r["brand"] == "twothincoats" and n.endswith("Glaze"):
        return "ink"
    if r["typ"] == "standard" and re.search(r"\bwash$|\bshade$| tone$", n, re.I):
        return "wash"
    if r["brand"] == "proacryl" and n.startswith("Transparent"):
        return "ink"
    if re.search(r"\bmedium$|\b(varnish|retarder|stabili[sz]er|thinner|mask)\b", n, re.I):
        return "technical"
    return r["typ"]


def match(lists):
    """Pair shop products with catalog paints. Returns [(rule, product, entry, is_new)]."""
    cats = {b: json.loads((CAT / f"{b}.json").read_text()) for b in seed.BRANDS}
    by = {b: {(p["r"], key(p["n"])): p for p in c["items"]} for b, c in cats.items()}
    ids = {p["id"]: p for c in cats.values() for p in c["items"]}
    coded = {(p["r"], p["c"]): p for p in cats["vallejo"]["items"] if p.get("c")}
    taken, todo = set(), []
    for r in R:
        for prod in lists[(r["shop"], r["coll"])]:
            t = re.sub(r"\s+", " ", prod["title"]).strip()
            if r["only"] and prod["product_type"] != r["only"] or SKIP.search(t) or "OLD VERSION" in t or not prod["images"]:
                continue
            m = r["pat"].search(t)
            if not m or (prod["id"], r["shop"]) in taken:
                continue
            taken.add((prod["id"], r["shop"]))
            n = seed.tidy(m["n"].strip(" -"))
            if n.isupper():
                n = seed.tidy(n.title())
            n = re.sub(r"^(Games Workshop Warhammer Paints|Citadel Contrast:|Base) |( - Air| Air Paint|- Layer)( Air)?$", "", n)
            for bad, good in (("Flourescent", "Fluorescent"), ("Turqoise", "Turquoise"), ("Saytr", "Satyr"), ("Inmaculate", "Immaculate"), ("Flour ", "Fluor ")):
                n = n.replace(bad, good)
            k = key(n)
            e = by[r["brand"]].get((r["rng"], k))
            if not e and r["brand"] == "ak" and r["rng"] == "3rd Gen":
                e = next((by["ak"][(g, k)] for g in ("3rd Gen AFV", "3rd Gen Figures") if (g, k) in by["ak"]), None)
            if not e and r["brand"] == "vallejo" and r["rng"] == "True Metallic Metal":
                e = by["vallejo"].get((r["rng"], key(re.sub(r" (Base|Light|Shade|Airbrush)$", r" (\1)", n))))
            if not e and r["rng"] == "Contrast" and k == "ultramarine-blue":
                e = by["citadel"].get(("Contrast", "ultramarines-blue"))
            if not e and r["rng"] == "Game Color Ink":
                e = by["vallejo"].get((r["rng"], k + "-ink"))
            if not e:  # same paint, punctuated differently ("Off-white" and "Off White")
                e = ids.get(seed.pid(r["brand"], r["rng"], n))
            code = m.groupdict().get("c") or (prod["variants"][0].get("sku") if r["rng"] == "Squidmar Color" else None)
            if not e and r["brand"] == "vallejo" and (r["rng"], code) in coded:  # the same number under a new name: keep the paint, note the name
                e = coded[(r["rng"], code)]
                e["a"] = n
            new = e is None
            if new:
                e = {"id": seed.pid(r["brand"], r["rng"], n), "n": n, "r": r["rng"], "t": kind(r, n)}
                ids[e["id"]] = e
                by[r["brand"]][(r["rng"], k)] = e
            elif e.get("_seen"):
                continue
            e["_seen"] = 1
            if code:
                e["c"] = code
            e["u"] = f"https://{r['shop']}/products/{prod['handle']}"
            todo.append((r, prod, e, new))
    return cats, todo


def main():
    redo = "--redo" in sys.argv
    IMG.mkdir(exist_ok=True)
    jobs = sorted({(r["shop"], r["coll"]) for r in R})
    with ThreadPoolExecutor(5) as ex:
        lists = dict(ex.map(listing, jobs))
    cats, todo = match(lists)
    wanted = [a[7:] for a in sys.argv if a.startswith("--only=")]  # --only=ak limits the run to one brand
    if wanted:
        todo = [t for t in todo if t[0]["brand"] in wanted]
    first = not any(p.get("i") for c in cats.values() for p in c["items"])
    day = datetime.date.today().isoformat()

    def work(t):
        r, prod, e, new = t
        f = IMG / f"{e['id']}.webp"
        if f.exists() and not redo and not new and (e.get("i") or not r["trust"]):
            return t, None, None
        try:
            return t, *photo(r, prod)
        except Exception as x:
            print("  photo failed:", e["n"], x)
            return t, None, None

    added = 0
    with ThreadPoolExecutor(12) as ex:
        for (r, prod, e, new), im, col in ex.map(work, todo):
            f = IMG / f"{e['id']}.webp"
            if im:
                im.save(f, "WEBP", quality=80, method=4)
            if f.exists():
                e["i"] = 1
            if r["rng"] == "Colour Primer":  # the maker matches these to the bottled paint
                twin = next((p for p in cats["armypainter"]["items"] if p["r"] not in ("Colour Primer", "Warpaints (older)") and key(p["n"]) == key(e["n"])), None)
                col = twin["h"] if twin else col
            elif r["trust"] and col and not new and (r["rng"] == "Metal Color" or e["t"] not in ("metallic", "wash", "technical")):
                e["h"] = col
            if new and re.search("immaculate white|varnish", e["n"], re.I):
                col = "#F2F1EC"
            if new and not col and re.search("white|varnish|medium$", e["n"], re.I):
                col = "#F2F1EC"
            if new and col:
                e["h"] = col
                if not first:
                    e["d"] = day
                cats[r["brand"]]["items"].append(e)
                added += 1
            elif new:
                f.unlink(missing_ok=True)
    for b, c in cats.items():
        for p in c["items"]:
            p.pop("_seen", None)
        c["items"].sort(key=lambda p: (p["r"], p["n"]))
        (CAT / f"{b}.json").write_text(json.dumps(c, ensure_ascii=False, separators=(",", ":")))
        print(f"{c['brand']}: {len(c['items'])} paints, {sum(1 for p in c['items'] if p.get('i'))} with photos")
    print(f"{added} new")


if __name__ == "__main__":
    main()
