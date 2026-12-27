#!/usr/bin/env python3
"""Build catalog/<brand>.json (names, ranges, colors) from pipeline/sources.

Run once to start the catalog; pipeline/refresh.py then adds shop photos and new paints.
Entries: id, n name, r range, t type, h hex, and later c code, i photo, u shop link, $ price.
"""
import json, re, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "pipeline/sources"

BRANDS = {
    "citadel": ("Citadel", "pot"),
    "armypainter": ("Army Painter", "dropper"),
    "vallejo": ("Vallejo", "dropper"),
    "proacryl": ("Pro Acryl", "bottle"),
    "twothincoats": ("Two Thin Coats", "dropper"),
    "ak": ("AK Interactive", "dropper"),
    "p3": ("P3", "dropper"),
}
PRE = {"citadel": "ct", "armypainter": "ap", "vallejo": "va", "proacryl": "pa", "twothincoats": "tt", "ak": "ak", "p3": "p3"}
UPPER = {"wwi", "wwii", "us", "usa", "uk", "raf", "rlm", "ral", "nato", "idf", "iaf", "fs", "sla", "pla", "ija", "ijn", "afv", "bsc", "usmc", "raaf", "fea", "flg", "apc", "ii", "iii", "4bo", "7k", "6k"}

# Older paints that the color data files under the current Fanatic range by mistake.
OLD_WARPAINTS = set("""
airbrush-medium anti-shine-matt-varnish aztec-gold basilisk-brown blood-red brazen-copper broadsword-silver centaur-skin chaotic-red commando-green corpse-pale crusted-sore cultist-robe dark-stone deep-blue dirt-spatter electric-blue elven-armour elven-flesh enchanted-steel flesh-wash glittering-loot goblin-green golden-armour grim-black hemp-rope hoard-bronze hoplite-gold ice-storm iron-wolf jungle-green kobold-skin kraken-skin magic-blue mars-red monster-brown mummy-robes night-scales oozing-purple peachy-flesh phoenix-flames polished-silver satin-varnish stone-golem talos-bronze tanned-flesh toxic-mist troll-claws werewolf-fur zombie-flesh
""".split())

METAL = re.compile(r"\b(gold|silver|bronze|copper|brass|steel|iron|aluminium|aluminum|metal|metallic|chrome|gunmetal|platinum|tin|armou?r|pewter|magnesium)\b", re.I)


def slug(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower().replace("'", "")
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def tidy(name):
    name = re.sub(r"\s+", " ", name.replace("’", "'")).strip()
    return " ".join(w.upper() if re.sub(r"\W", "", w).lower() in UPPER else w for w in name.split(" "))


def pid(brand, rng, name):
    return f"{PRE[brand]}-{slug(rng)}-{slug(name)}"


def mpp(f):
    return json.loads((SRC / f"mpp-{f}.json").read_text())


def mini(f):
    return json.loads((SRC / f"minipainter-{f}.json").read_text())["paints"]


def hexof(x):
    return "#%02X%02X%02X" % tuple(x["rgb"][k] for k in "rgb") if x.get("rgb") else None


def build():
    out = {b: {} for b in BRANDS}

    def add(brand, name, rng, typ, hx):
        name = tidy(name)
        k = pid(brand, rng, name)
        if name and hx and k not in out[brand]:
            out[brand][k] = {"id": k, "n": name, "r": rng, "t": typ, "h": hx.upper()}

    # Citadel
    t = {"Layer": "layer", "Base": "base", "Dry": "dry", "Shade": "wash", "Air": "air", "Contrast": "contrast", "Technical": "technical", "Spray": "spray"}
    seen = set()
    other = {slug(x["name"]): hexof(x) for x in mini("citadel")}
    for x in mpp("CitadelColour"):
        if x["set"] in t:
            hx = x["hex"]
            alt = other.get(slug(x["name"]))
            # One source measured washes as a thin film and contrast as a full pot; the other the reverse.
            if alt and x["set"] == "Shade":
                hx = alt
            elif alt and x["set"] == "Contrast":
                hx = "#" + "".join("%02X" % ((int(hx[i:i + 2], 16) + int(alt[i:i + 2], 16)) // 2) for i in (1, 3, 5))
            add("citadel", x["name"], x["set"], "metallic" if x["type"] == "metallic" else t[x["set"]], hx)
            seen.add(slug(x["name"]))
    for x in mini("citadel"):
        if any(a.startswith("Tone Pro") for a in x["aliases"]):
            add("citadel", x["name"], "Tone Pro", "layer", hexof(x))
        elif slug(x["name"]) not in seen and x["name"] != "Nurgles Rot":
            role = x["usage_roles"][0]
            add("citadel", x["name"], role.title(), t.get(role.title(), "layer"), hexof(x))

    # Army Painter
    for x in mini("army_painter"):
        role = x["usage_roles"][0]
        if x["name"].endswith(" Tone"):
            role = "shade"
        rng = {"speedpaint": "Speedpaint", "air": "Warpaints Air"}.get(role, "Warpaints Fanatic")
        typ = {"speedpaint": "contrast", "air": "air", "shade": "wash", "technical": "technical", "metallic": "metallic"}.get(role, "standard")
        if rng != "Warpaints Fanatic" or slug(x["name"]) not in OLD_WARPAINTS:
            add("armypainter", x["name"], rng, typ, hexof(x))

    # Discontinued ranges, kept so old pots can still go on the rack
    for x in mpp("ArmyPainter"):
        n = x["name"].replace("Turqoise", "Turquoise")
        if x["set"] in ("Warpaints", "Warpaints Tone", "Warpaints Wash"):
            typ = "technical" if re.search(r"varnish|medium|\brust|mud|spatter|slime|glistening", n, re.I) else \
                "wash" if re.search(r"\b(tone|wash|shader)$", n, re.I) else "metallic" if METAL.search(n) else "standard"
            add("armypainter", n, "Warpaints (older)", typ, x["hex"])
    for x in mpp("CitadelClassic"):
        n = x["name"]
        if n == "Commando Khaki":  # a misspelt repeat of Kommando Khaki
            continue
        typ = "primer" if "Primer" in x["set"] else "wash" if "Wash" in x["set"] else "ink" if n.endswith(" Ink") else \
            "metallic" if METAL.search(n) or n in ("Chainmail", "Tin Bitz") else "standard"
        add("citadel", n if n == "Flesh Wash" else re.sub(" Wash$", "", n), "Classic (older)", typ, x["hex"])

    # Vallejo
    keep = {"Game Color": "standard", "Model Color": "standard", "Model Air": "air", "Game Air": "air", "Mecha Color": "air",
            "Metal Color": "metallic", "Game Color Wash": "wash", "Model Wash": "wash", "Panzer Aces": "standard", "Surface Primer": "primer", "Hobby Paint": "spray"}
    for x in mpp("Vallejo"):
        if x["set"] in keep:
            typ = keep[x["set"]]
            if typ in ("standard", "air") and re.search(r"metallic|\b(gold|silver|bronze|copper|brass|gunmetal|chrome|steel|aluminium)\b", x["name"], re.I) and not re.search(r"gold(en)? (yellow|brown|olive)|flesh|steel (blue|grey)", x["name"], re.I):
                typ = "metallic"
            if re.search(r"\bink\b", x["name"], re.I):
                typ = "ink"
            add("vallejo", x["name"], x["set"], typ, x["hex"])
    for x in mini("vallejo"):
        if "ink" in x["usage_roles"]:
            add("vallejo", x["name"], "Game Color Ink", "ink", hexof(x))
        elif x["usage_roles"][0] == "metallic" and re.search(r"\((Airbrush|Base|Light|Shade)\)", x["name"]):
            add("vallejo", x["name"], "True Metallic Metal", "metallic", hexof(x))

    # Pro Acryl
    for x in mpp("Monument"):
        n = x["name"]
        typ = "primer" if n.startswith("PRIME") else "technical" if "Medium" in n else "ink" if n.startswith("Transparent") else \
            "metallic" if re.search(r"gold\b|silver|copper|bronze", n, re.I) else "wash" if n.endswith("Wash") else "standard"
        add("proacryl", n.replace("PRIME ", ""), "PRIME" if typ == "primer" else "Pro Acryl", typ, x["hex"])

    # AK: current 3rd Gen line, Quick Gen, Deep Shades
    for x in mpp("AK"):
        if "(3rd Gen)" not in x["set"]:
            continue
        s = x["set"].replace(" (3rd Gen)", "")
        typ = {"Air": "air", "Ink": "ink", "Metallic": "metallic", "Primer": "primer", "Auxiliary": "technical"}.get(s, "standard")
        rng = {"Standard": "3rd Gen", "Pastel": "3rd Gen", "Intense": "3rd Gen", "Auxiliary": "3rd Gen", "Metallic": "3rd Gen", "Ink": "3rd Gen Inks", "Figures": "3rd Gen Figures", "AFV": "3rd Gen AFV", "Air": "3rd Gen Air", "Primer": "3rd Gen Primer"}[s]
        add("ak", x["name"], rng, typ, x["hex"])
    for x in mini("ak_interactive"):
        if x["usage_roles"][0] == "contrast":
            add("ak", x["name"], "Quick Gen", "contrast", hexof(x))

    # P3
    fix = {"Trollblod Highlight": "Trollblood Highlight", "'Jack Bone": "Jack Bone"}
    for x in mpp("P3"):
        n = fix.get(x["name"], x["name"])
        typ = "wash" if n.endswith("Wash") else "ink" if n.endswith("Ink") else \
            "metallic" if re.search(r"gold|steel|silver|bronze|brass|platinum|pig iron|deathless metal", n, re.I) else "standard"
        add("p3", n, "Formula P3 (older)", typ, x["hex"])
    return out


if __name__ == "__main__":
    out = build()
    for b, (name, pot) in BRANDS.items():
        f = ROOT / f"catalog/{b}.json"
        items = sorted(out[b].values(), key=lambda p: (p["r"], p["n"]))
        f.write_text(json.dumps({"key": b, "brand": name, "pot": pot, "items": items}, ensure_ascii=False, separators=(",", ":")))
        print(name, len(items))
