#!/usr/bin/env python3
"""Read the shops' lists for what's printed on the pots and what comes in a box.

    python3 pipeline/shops.py

Writes three files next to the catalog:
  barcodes.json  {barcode: [paint id, ...]}         the numbers under the bars, 13 digits
  sets.json      [{n, b, of, ids, u}]               boxed sets; `of` is how many paints the shop says are inside
  carts.json     {shops: [...], items: {id: [[shop, variant, in stock]]}}   what each shop can put in a cart

A product is only paired with a paint when its whole title is accounted for, so a near name is left out, not guessed.
Barcodes found on an earlier run are kept, and only new products are looked up.
"""
import html, json, re
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import refresh as r
import seed

CAT = r.CAT
MIE, TOT = "mierce-miniatures.com", "totalcards.net"
JOBS = [(r.AP, "all"), (r.P3, "p3-paints"), (r.GN, "acrylicos-vallejo"), (r.GN, "the-army-painter"), (r.GN, "ak-interactive-paint"), (r.GN, "all-monument-paints"), (r.GN, "p3-paint"), (r.GN, "scale75"),
        (r.WG, "all-paints"), (r.WG, "paint-sets-kits"), (r.WG, "the-army-painter"), (r.WG, "citadel"), (r.TI, "vallejo-1"), (r.TI, "army-painter-1"), (r.TI, "ak-interactive"), (r.TI, "green-stuff-world-paints"), (r.TI, "paint-sets"), (r.TI, "formula-p3-paints"),
        (r.TI, "coat-darms-paints"), (r.MIL, "paints"), (r.MIL, "turbo-dork"), (MIE, "all-hobby-brands"), (TOT, "citadel")]
# Shops that can take a filled cart, the ones in the US first.
SHOPS = {r.GN: "Gnomish Bazaar", r.MIL: "Millennium Games", r.WG: "Wargames USA", r.AP: "The Army Painter", r.P3: "Warmachine (P3)", r.TI: "Tista Minis (Canada)", MIE: "Mierce Miniatures (UK)", TOT: "Total Cards (UK)"}

BRAND = [("armypainter", r"army painters?\b|warpaints|speed ?paint|john blanche"), ("vallejo", r"vallejo|\bval\d"), ("ak", r"\bak[ -]?interactive|\bak\d{4,}|3gen\b"), ("proacryl", r"pro ?acryl|monument hobbies|expert acrylics"), ("p3", r"\bp3\b"),
         ("scale75", r"scale ?75|scalecolor"), ("greenstuff", r"green stuff world"), ("coatdarms", r"coat d.arms"), ("turbodork", r"turbo dork"), ("tamiya", r"tamiya"), ("twothincoats", r"two thin coats"), ("citadel", r"citadel|warhammer tone pro|warhammer.*(spray|paint)")]
VENDOR = {"Games Workshop": "citadel", "Monument Hobbies": "proacryl", "Asmodee": "twothincoats"}
CODE = {"vallejo": r"\b(?:VAL|VJP)?(\d\d\.?\d{3})\b", "ak": r"\b(AK-?\d{4,5})\b", "proacryl": r"\b(MPA-?[SF]?\d+|MPAP-?\d+|AMP-?\w?\d+)\b", "armypainter": r"(?:\b|AMY|TAP)((?:WP|AW|CP)\d{4})[PS]?\b", "p3": r"\b(?:SFP3-)?(N\d{3})\b", "scale75": r"\b(S\w{1,2}-\d+)\b"}
# Words in a title that say nothing about which color it is, and the ones that say which range.
NOISE = set("""the a and by of new formula edition 2025 paint paints acrylic acrylics acrylicos model color colour colors colours hobby hobbies interactive monument army painter painters warpaints warpaint vallejo citadel warhammer games workshop gw pro acryl ak ml 12ml 14ml
15ml 17ml 18ml 22ml 24ml 30ml 32ml 35ml 60ml 100ml 120ml 200ml 400ml 400 fl oz bottle dropper pot singles single series signature waterbased water based p3 formula scale75 scalecolor green stuff world coat d arms darms turbo dork tamiya two thin coats 2 0 3gen gen 3g 3rd generation
fanatic speedpaint speed air airbrush base layer shade contrast technical dry spray primer wash ink inks metallic metallics metal effects effect fluorescent game xpress mecha panzer aces surface quick the standard matte matt satin gloss intense pastel punch auxiliary afv figures figure tone prime john blanche masterclass historical can sprays pip val gwx bx 6
alchemy n fx fluor inktensity 1 step expert amp true tmm mm""".split())
HINT = [("Base", r"\bbase\b"), ("Layer", r"\blayer\b"), ("Shade", r"\bshade\b"), ("Contrast", r"contrast"), ("Technical", r"technical"), ("Dry", r"\bdry\b"), ("Air", r"\bair\b"), ("Spray", r"spray"), ("Tone Pro", r"tone pro"),
        ("Warpaints Fanatic", r"fanatic"), ("Speedpaint", r"speed ?paint"), ("Warpaints Air", r"\bair\b"), ("Colour Primer", r"primer|spray"), ("John Blanche Masterclass", r"blanche"), ("Historical", r"historical"),
        ("Game Color", r"game colou?r"), ("Model Color", r"model colou?r"), ("Model Air", r"model air"), ("Game Air", r"game air"), ("Xpress Color", r"xpress"), ("Metal Color", r"metal colou?r"), ("Mecha Color", r"mecha"), ("True Metallic Metal", r"true metallic"),
        ("Quick Gen", r"quick ?gen"), ("3rd Gen", r"3 ?gen|3rd gen|\b3g\b"), ("The Inks", r"the inks"), ("Metal n' Alchemy", r"alchemy"), ("Inktensity", r"inktensity"), ("Squidmar Color", r"squidmar")]
OLD = re.compile(r"\(older\)")
BOX = re.compile(r"\bsets?\b|triad|bundle|\bmega\b|collection|\bcase\b|\bpack\b|\bkit\b|complete", re.I)
NOT_BOX = re.compile(r"brush(es)? set|marker|pigment|tufts?|basing|tool|palette|pencil|pencil|weathering|diorama|texture|knife|drill|plants|rpg|decal|filter|enamel|oil\b|liner|playmarker|book|magazine|sticker|terrain", re.I)


def brand_of(p, shop=""):
    t = p["title"].lower()
    return next((k for k, pat in BRAND if re.search(pat, t)), None) or {r.AP: "armypainter", r.P3: "p3"}.get(shop) or VENDOR.get(p.get("vendor"))


def ean(s):
    """A valid 13-digit barcode, or nothing. American 12-digit ones get their leading zero."""
    d = re.sub(r"\D", "", str(s or ""))
    d = d.zfill(13) if len(d) in (12, 13) else ""
    return d if d and d[:3] not in ("000",) and (10 - sum(int(x) * (3 if i % 2 else 1) for i, x in enumerate(d[:12])) % 10) % 10 == int(d[12]) else ""


def flat(c):
    return re.sub(r"[^A-Z0-9]", "", c.upper())


def words(s):
    return [w for w in r.key(s).split("-") if w]


class Book:
    """Finds the paint a shop's title means."""

    def __init__(self, cats):
        self.items = {k: c["items"] for k, c in cats.items()}
        self.id = {p["id"]: p for c in cats.values() for p in c["items"]}
        self.page = {p["u"].split("/products/")[0].split("//")[-1] + "/" + p["u"].rsplit("/", 1)[-1]: p for p in self.id.values() if "/products/" in p.get("u", "")}
        self.code = defaultdict(dict)
        self.names = {k: sorted(((words(p["n"]), p) for p in ps), key=lambda x: -len(x[0])) for k, ps in self.items.items()}
        for k, ps in self.items.items():
            for p in ps:
                if p.get("c"):
                    self.code[k].setdefault(flat(p["c"]), p)

    def learn(self, k, code, p):
        self.code[k].setdefault(flat(code), p)

    def named(self, k, text, hints="", strict=True):
        """The paint whose name is in `text`, when only filler words are left over."""
        ws, best = words(re.sub(r"\([^)]*\d[^)]*\)|#\d+|\b(PIP|VAL|TAM)\d+\b", " ", text)), []
        for nw, p in self.names[k]:
            if best and len(nw) < len(best[0][0]):
                break
            for i in range(len(ws) - len(nw) + 1):
                if ws[i:i + len(nw)] == nw and (not strict or all(w in NOISE or w.isdigit() for w in ws[:i] + ws[i + len(nw):])):
                    best.append((nw, p))
                    break
        ps = [p for _, p in best]
        said = [rng for rng, pat in HINT if re.search(pat, hints or text, re.I)]
        if len(ps) > 1 or said:
            hit = [p for p in ps if p["r"] in said]
            if hit:
                ps = hit
            elif said and k in ("citadel", "armypainter", "vallejo", "ak") and any(q["r"] in said for q in self.items[k]):
                return None  # the title names a range this paint isn't in
        if len(ps) > 1:
            ps = [p for p in ps if not OLD.search(p["r"])] or ps
        if len(ps) > 1 and k == "citadel":  # a plain title means the pot, not the airbrush bottle or the can
            ps = [p for p in ps if p["r"] not in ("Air", "Spray", "Tone Pro")] or ps
        return ps[0] if len(ps) == 1 else None

    def find(self, shop, prod):
        p = self.page.get(f"{shop}/{prod['handle']}")
        if p:
            return p
        k = brand_of(prod, shop)
        if not k or k not in self.items:
            return None
        t = re.sub(r"\s+", " ", prod["title"])
        # Vallejo's metals come in four strengths, named before the color in shops and after it in the catalog
        t = re.sub(r"(?:TMM|True Metallic Metal:?|True Metallic) (Base|Shade|Light|Airbrush)(?: -)? ([^(]+?)(?= \(|$)", r"True Metallic Metal \2 \1", t, flags=re.I)
        if k in CODE:
            for said in (t, prod["variants"][0].get("sku") or ""):
                m = re.search(CODE[k], said, re.I)
                p = m and self.code[k].get(flat(m[1]))
                if p:
                    return p
        return self.named(k, t)


def plain(h):
    h = re.sub(r"<(br|/p|/li|/div|/h\d|/tr|/td)[^>]*>", "\n", h or "", flags=re.I)
    return [re.sub(r"\s+", " ", x).strip(" -–•*+·") for x in html.unescape(re.sub(r"<[^>]+>", " ", h)).split("\n") if x.strip()]


def claimed(title, text):
    for t in (title, text):
        for pat in (r"\((\d+) ?(?:x|- ?\d+ml|colou?rs?|paints?|\))", r"(\d+) ?x ?(?:17|18|22|12|8|32) ?ml", r"\b(\d+)[ -](?:\w+ ){0,3}?(?:colou?rs?|paints?|bottles)\b", r"includes the following (\d+)"):
            m = re.search(pat, t, re.I)
            if m and 2 <= int(m[1]) <= 250:
                return int(m[1])
    return 0


def contents(book, k, prod):
    lines = plain(prod["body_html"])
    text, ids = "\n".join(lines), []

    def add(p):
        if p and p["id"] not in ids:
            ids.append(p["id"])
    if k in CODE:
        own = {flat(m) for m in re.findall(CODE[k], prod["title"], re.I)}
        for m in re.finditer(CODE[k], text, re.I):
            if flat(m[1]) not in own:
                add(book.code[k].get(flat(m[1])))
    if len(ids) < 2:
        ids.clear()
        for ln in lines:
            for part in [ln] if len(ln) < 70 and "," not in ln else re.split(r",| and |:|;|\. ", ln) if len(ln) < 700 else []:
                part = re.sub(r"^\+? ?\d+ ?x ", "", part.strip(" .+-"))
                if 2 < len(part) < 70:
                    add(book.named(k, part, hints=part if re.search(r"warpaints|speedpaint|blanche|metallic:|effects:|wash:", part, re.I) else prod["title"]))
    return ids, claimed(prod["title"], text)


def main():
    cats = {f.stem: json.loads(f.read_text()) for f in CAT.glob("*.json") if f.stem not in ("barcodes", "sets", "carts", "recipes")}
    book = Book(cats)
    with ThreadPoolExecutor(6) as ex:
        lists = dict(ex.map(r.listing, JOBS))
    for p in lists[(r.AP, "all")]:  # The Army Painter's own numbers, which other shops print in their titles
        e, m = book.page.get(f"{r.AP}/{p['handle']}"), re.search(CODE["armypainter"], p["variants"][0].get("sku") or "", re.I)
        if e and m:
            book.learn("armypainter", m[1], e)
            e.setdefault("c", m[1].upper())
    for p in lists[(r.P3, "p3-paints")]:
        e, m = book.page.get(f"{r.P3}/{p['handle']}"), re.search(CODE["p3"], p["variants"][0].get("sku") or "", re.I)
        if e and m:
            book.learn("p3", m[1], e)

    for (shop, _), prods in lists.items():
        for p in prods:  # and Vallejo's, for the metals the starting list has without one
            m = re.search(r"\b(77\.\d{3})\b", p["title"])
            e = m and book.find(shop, p)
            if e and not e.get("c") and e["r"] == "True Metallic Metal":
                e["c"] = m[1]
                book.learn("vallejo", m[1], e)

    pairs, boxes, miss = {}, {}, Counter()
    for (shop, _), prods in lists.items():
        for prod in prods:
            if not prod["variants"] or (shop, prod["handle"]) in pairs or (shop, prod["handle"]) in boxes:
                continue
            t = prod["title"]
            page = f"{shop}/{prod['handle']}" in book.page
            if BOX.search(t) and not page:
                if not NOT_BOX.search(t):
                    boxes[(shop, prod["handle"])] = prod
                continue
            if not page and re.search(r"marker|brush|pigment|\bmega\b|200 ?ml|120 ?ml", t, re.I):
                continue
            p = book.find(shop, prod)
            if p:
                pairs[(shop, prod["handle"])] = (prod, p)
            elif brand_of(prod, shop):
                miss[(shop, brand_of(prod, shop))] += 1

    # ---- barcodes ----
    f, seen = CAT / "barcodes.json", Path(__file__).with_name("looked.json")  # looked.json: shop pages already read
    known = json.loads(f.read_text()) if f.exists() else {}
    looked, votes = set(json.loads(seen.read_text())) if seen.exists() else set(), defaultdict(Counter)
    for c, ids in known.items():
        for i in ids:
            if i in book.id:
                votes[c][i] += 1
    todo = [(s, h, p) for (s, h), (_, p) in pairs.items() if f"{s}/{h}" not in looked]

    def look(job):
        s, h, p = job
        try:
            return job, [ean(v.get("barcode")) for v in json.loads(r.fetch(f"https://{s}/products/{h}.js"))["variants"]]
        except Exception as e:
            return job, None

    by = defaultdict(list)
    for j in todo:
        by[j[0]].append(j)

    def shopful(js):
        with ThreadPoolExecutor(4) as ex:
            return list(ex.map(look, js))

    with ThreadPoolExecutor(len(SHOPS)) as ex:
        for got in ex.map(shopful, by.values()):
            for (s, h, p), codes in got:
                if codes is None:
                    continue
                looked.add(f"{s}/{h}")
                for c in filter(None, codes):
                    votes[c][p["id"]] += 1 + 2 * (f"{s}/{h}" in book.page)
    codes, exact = {}, defaultdict(list)
    for c, v in votes.items():
        top = v.most_common()
        ids = [i for i, n in top if n == top[0][1]][:4]
        if not (c.startswith("2540") or c == "9011972" or len(c) < 12):  # shops' own numbers
            codes[c] = ids
    for p in cats["vallejo"]["items"]:  # Vallejo's numbers are its prefix, the paint's code and a check digit
        d = "8429551" + p.get("c", "").replace(".", "")
        if len(d) == 12:
            d += str((10 - sum(int(x) * (3 if i % 2 else 1) for i, x in enumerate(d)) % 10) % 10)
            exact[d].append(p["id"])
    codes.update(exact)
    f.write_text(json.dumps(dict(sorted(codes.items())), separators=(",", ":")))
    seen.write_text(json.dumps(sorted(looked), indent=0))
    have = {i for v in codes.values() for i in v}
    print(f"{len(codes)} barcodes for {len(have)} paints, {sum(len(v) > 1 for v in codes.values())} shared")
    for k, c in cats.items():
        cur = [p for p in c["items"] if not OLD.search(p["r"])]
        print(f"  {c['brand']}: {sum(p['id'] in have for p in cur)} of {len(cur)}")

    # ---- carts ----
    hosts = list(SHOPS)
    cart = defaultdict(dict)
    for (s, h), (prod, p) in pairs.items():
        v = next((v for v in prod["variants"] if v.get("available")), prod["variants"][0])
        old = cart[p["id"]].get(hosts.index(s))
        if not old or (v.get("available") and not old[1]):
            cart[p["id"]][hosts.index(s)] = [v["id"], int(bool(v.get("available")))]
    (CAT / "carts.json").write_text(json.dumps({"shops": [[h, SHOPS[h]] for h in hosts], "items": {i: [[s, *v] for s, v in sorted(m.items())] for i, m in sorted(cart.items())}}, separators=(",", ":")))
    print("carts:", {SHOPS[h]: sum(n in m for m in cart.values()) for n, h in enumerate(hosts)})

    # ---- boxed sets ----
    out = {}
    for (s, h), prod in boxes.items():
        k = brand_of(prod, s)
        if not k or k not in cats:
            continue
        ids, of = contents(book, k, prod)
        if len(ids) < 3 or (of and len(ids) < of * 0.6) or (of and len(ids) > of + 1):
            miss["sets"] += 1
            continue
        n = re.sub(r"\s+", " ", re.sub(r"( New)+$|\((?:WP|AW|AK|VAL|MPA|SSE|72|70|71|77)[\w.-]*\)|- New Formula|^(The )?Army Painters? |^Vallejo:? |^AK Interactive:? |^Monument Hobbies Pro Acryl: | - (AK Interactive|Monument Hobbies Pro Acryl)$", "", prod["title"].strip(), flags=re.I)).strip(" -:")
        n = n.title() if n.isupper() else n
        x = {"n": n[:90], "b": cats[k]["brand"], "of": max(of, len(ids)) if of else len(ids), "ids": ids, "u": f"https://{s}/products/{h}", **({} if of else {"q": 1})}
        key = (k, frozenset(ids))
        if key not in out or len(out[key]["n"]) > len(x["n"]):
            out[key] = x
    sets = sorted(out.values(), key=lambda x: (x["b"], x["n"].lower()))
    (CAT / "sets.json").write_text(json.dumps(sets, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(sets)} sets, {sum(len(x['ids']) == x['of'] and not x.get('q') for x in sets)} complete", Counter(x["b"] for x in sets))
    print("not paired:", miss.most_common(30))
    for k, c in cats.items():
        (CAT / f"{k}.json").write_text(json.dumps(c, ensure_ascii=False, separators=(",", ":")))


if __name__ == "__main__":
    main()
