#!/usr/bin/env python3
"""Read each paint's color from the Warhammer Colour chart and save it with the Citadel paints.

    python3 pipeline/warhammer_chart.py

The chart is catalog/charts/warhammer-colour-chart.jpg. Each paint on it gets, in catalog/citadel.json:
  g   the page background, one flat color
  gs  the chart's fade, for paints it doesn't show flat: ["linear" or "radial", colors...]
The paint's own color, h, is left alone, because color matching uses it. Needs Pillow.
"""
import json, statistics
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CHART, LIST = ROOT / "catalog/charts/warhammer-colour-chart.jpg", ROOT / "catalog/citadel.json"

# The chart is one grid of 8 columns. Every line below is a row of it, - is a space with no paint.
LEFT, ACROSS, TOP, DOWN, W, H = 34, 303.5, 790, 137.17, 287, 126
ROWS = """
Base
-|-|-|Averland Sunset|Jokaero Orange|Ratskin Flesh|Bugman's Glow|Mephiston Red
Khorne Red|Gal Vorbak Red|Screamer Pink|Barak-Nar Burgundy|Daemonette Hide|Phoenician Purple|Naggaroth Night|The Fang
Kantor Blue|Night Lords Blue|Macragge Blue|Caledor Sky|Thousand Sons Blue|Stegadon Scale Green|Incubi Darkness|Nocturne Green
Lupercal Green|Caliban Green|Waaagh! Flesh|Death Korps Drab|Castellan Green|Deathworld Forest|Death Guard Green|Orruk Flesh
Ionrach Skin|Rakarth Flesh|Wraithbone|Morghast Bone|Hobgrot Hide|Zandri Dust|Steel Legion Drab|XV-88
Mournfang Brown|Catachan Flesh|Thondia Brown|Rhinox Hide|Dryad Bark|Abaddon Black|Corvus Black|Mechanicus Standard Grey
Celestra Grey|Grey Seer|Corax White|Warplock Bronze|Balthasar Gold|Screaming Bell|Grey Knights Steel|Iron Hands Steel
Leadbelcher|Iron Warriors|Retributor Armour|Runelord Brass|-|-|-|-
Shade
-|-|-|Soulblight Grey|Nuln Oil|Targor Rageshade|Agrax Earthshade|Reikland Fleshshade
Seraphim Sepia|Casandora Yellow|Mortarian Grime|Athonian Camoshade|Fuegan Orange|Berserker Bloodshade|Carroburg Crimson|Druchii Violet
Drakenhof Nightshade|Tyran Blue|Coelia Greenshade|Poxwalker|Biel-Tan Green|Kroak Green|-|-
Layer
-|-|-|Dorn Yellow|Phalanx Yellow|Flash Gitz Yellow|Yriel Yellow|Lugganath Orange
Fire Dragon Bright|Troll Slayer Orange|Wild Rider Red|Squig Orange|Evil Sunz Scarlet|Wazdakka Red|Word Bearers Red|Pink Horror
Emperor's Children|Fulgrim Pink|Warpfiend Grey|Slaanesh Grey|Dechala Lilac|Kakophoni Purple|Genestealer Purple|Xereus Purple
Blue Horror|Fenrisian Grey|Russ Grey|Hoeth Blue|Calgar Blue|Teclis Blue|Alaitoc Blue|Altdorf Guard Blue
Thunderhawk Blue|Dark Reaper|Lothern Blue|Baharroth Blue|Temple Guard Blue|Ahriman Blue|Sotek Green|Kabalite Green
Sons of Horus Green|Sybarite Green|Gauss Blaster Green|Skarsnik Green|Warboss Green|Warpstone Glow|Moot Green|Vulkan Green
Loren Forest|Straken Green|Elysian Green|Nurgling Green|Ogryn Camo|Krieg Khaki|Deepkin Flesh|Pallid Wych Flesh
Flayed One Flesh|Kislev Flesh|Cadian Fleshtone|Ungor Flesh|Tau Light Ochre|Bestigor Flesh|Deathclaw Brown|Skrag Brown
Tuskgor Fur|Knight-Questor Flesh|Screaming Skull|Ushabti Bone|Tallarn Sand|Karak Stone|Baneblade Brown|Zamesi Desert
Balor Brown|Gorthor Brown|Bloodreaver Flesh|Doombull Brown|Stormvermin Fur|Skavenblight Dinge|Eshin Grey|Dawnstone
Administratum Grey|Ulthuan Grey|White Scar|Canoptek Alloy|Auric Armour Gold|Liberator Gold|Gehenna's Gold|Skullcrusher Brass
Fulgurite Copper|Sycorax Bronze|Hashut Copper|Brass Scorpion|Castellax Bronze|Stormhost Silver|Runefang Steel|Ironbreaker
Contrast
-|-|-|Flesh Tearers Red|Baal Red|Blood Angels Red|Gore-Grunta Fur|Gryph-Hound Orange
Magmadroth Flame|Nazdreg Yellow|Aggaros Dunes|Iyanden Yellow|Imperial Fist|Ironjawz Yellow|Bad Moon Yellow|Mantis Warriors Green
Militarum Green|Striking Scorpion Green|Karandras Green|Warp Lightning|Ork Flesh|Dark Angels Green|Aeldari Emerald|Terradon Turquoise
Kroxigor Scales|Akhelian Green|Nighthaunt Gloom|Stormfiend|Leviadon Blue|Space Wolves Grey|Frostheart|Talassar Blue
Asurmen Blue|Ultramarines Blue|Celestium Blue|Luxion Purple|Leviathan Purple|Shyish Purple|Sigvald Burgundy|Volupus Pink
Doomfire Magenta|Cygor Brown|Wyldwood|Snakebite Leather|Garaghak's Sewer|Ratling Grime|Basilicanum Grey|Black Templar
Black Legion|Fyreslayer Flesh|Guilliman Flesh|Darkoath Flesh|Skeleton Horde|Plaguebearer Flesh|Creed Camo|Gutrippa Flesh
Hexwraith Flame|Aethermatic Blue|Briar Queen Chill|Gryph-Charger Grey|Pylar Glacier|Dreadful Visage|Magos Purple|Apothecary White
Technical
-|-|-|Armageddon Dust|Stirland Mud|Astrogranite|Valhallan Blizzard|Mordant Earth
Agrellan Badland|Agrellan Earth|Martian Ironcrust|Martian Ironearth|Blood For The Blood God|Nihilakh Oxide|Nurgle's Rot|Tesseract Glow
Typhus Corrosion|Spiritstone Red|Soulstone Blue|Waystone Green|Lahmian Medium|Contrast Medium|Stormshield|'Ardcoat
Air
-|-|-|Khorne Red|Mephiston Red|Evil Sunz Scarlet|Troll Slayer Orange|Averland Sunset
Flash Gitz Yellow|Phalanx Yellow|Ogryn Camo|Elysian Green|Deathworld Forest|Castellan Green|Caliban Green|Moot Green
Night Lords Blue|Kantor Blue|Temple Guard Blue|Lothern Blue|Macragge Blue|Fenrisian Grey|Russ Grey|The Fang
Phoenician Purple|Kislev Flesh|Baneblade Brown|Zandri Dust|Ushabti Bone|Typhon Ash|Mournfang Brown|Abaddon Black
Corvus Black|Mechanicus Standard Grey|Dawnstone|Administratum Grey|Ulthuan Grey|White Scar|Angron Red Clear|Mortarion Green Clear
Calth Blue Clear|Eidolon Purple Clear|Leadbelcher|Grey Knights Steel|Runefang Steel|Balthasar Gold|Thallax Gold|Air Caste Thinner
Dry
-|-|-|Hexos Palesun|Ryza Rust|Astorath Red|Lucius Lilac|Skink Blue
Etherium Blue|Hoeth Blue|Imrik Blue|Underhive Ash|Nurgling Green|Niblet Green|Tyrant Skull|Terminatus Stone
Golgfag Brown|Sylvaneth Bark|Eldar Flesh|Stormfang|Longbeard Grey|Golden Griffon|Necron Compound|Dawnstone
Wrack White|-|-|-|-|-|-|Praxeti White
""".strip().splitlines()
RANGES = ("Base", "Shade", "Layer", "Contrast", "Technical", "Air", "Dry")
MOVED = {"Nighthaunt Gloom": "Technical", "Hexwraith Flame": "Technical"}  # the catalog keeps these two where they were first sold
TWINS = {("Base", "Catachan Flesh"): "Catachan Fleshtone", ("Contrast", "Mantis Warriors Green"): "Mantis Warrior"}  # listed under both names
GEMS = ("Spiritstone Red", "Soulstone Blue", "Waystone Green")


def hx(c):
    return "#%02X%02X%02X" % tuple(int(v) for v in c)

def middle(px):
    return tuple(statistics.median(p[i] for p in px) for i in range(3))

def gap(a, b):
    return max(abs(x - y) for x, y in zip(a, b))


def read(sw, rng, name, metal):
    """The page color and the fade of one swatch. The lettering stays out of the top edge, so that strip is clean."""
    strip = lambda f: middle([sw.getpixel((min(W - 13, max(8, int(f * (W - 1)) + d)), y)) for d in range(-3, 4) for y in range(8, 20)])
    if rng in ("Shade", "Contrast"):
        fade = [strip(i / 8) for i in range(9)]
        # A shade is printed thin to thick, so the thick end is its color. A contrast paint is mostly its color, then pools dark.
        return fade[-1] if rng == "Shade" else sorted(fade, key=lambda c: sum(gap(c, o) for o in fade))[0], ["linear", *fade]
    if metal or name.endswith(" Clear") or name in GEMS:
        ring = [[] for _ in range(6)]
        for y in range(8, H - 8, 2):
            for x in range(8, W - 8, 2):
                ring[min(5, int(6 * abs(complex(x - W / 2, y - H / 2)) / (W / 2)))].append(sw.getpixel((x, y)))
        # Lettering is the darkest thing here (or the lightest on a gem), so read past it.
        fade = [sorted(r, key=sum)[int(len(r) * (0.35 if name in GEMS else 0.75))] for r in ring]
        return fade[1] if name in GEMS else fade[-1], ["radial", *fade]
    return middle([sw.getpixel((x, y)) for x in range(8, W - 8, 3) for y in [*range(8, 22), *range(H - 20, H - 8)]]), None


def main():
    im, data = Image.open(CHART).convert("RGB"), json.loads(LIST.read_text())
    by = {(p["r"], p["n"]): p for p in data["items"]}
    for p in data["items"]:
        p.pop("g", None), p.pop("gs", None)
    rng, row, done, lost = "", 0, 0, []
    for line in ROWS:
        if line in RANGES:
            rng = line
            continue
        for col, name in enumerate(line.split("|")):
            if name == "-":
                continue
            x, y = round(LEFT + col * ACROSS), round(TOP + row * DOWN)
            hits = [p for p in (by.get((MOVED.get(name, rng), n)) for n in (name, TWINS.get((rng, name)))) if p]
            if not hits:
                lost.append(f"{rng}: {name}")
                continue
            color, fade = read(im.crop((x, y, x + W, y + H)), rng, name, hits[0]["t"] == "metallic")
            for p in hits:
                p["g"] = hx(color)
                if fade:
                    p["gs"] = [fade[0], *map(hx, fade[1:])]
            done += 1
        row += 1
    LIST.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(f"{done} paints colored from the chart", f"not in the catalog: {', '.join(lost)}" if lost else "")


if __name__ == "__main__":
    main()
