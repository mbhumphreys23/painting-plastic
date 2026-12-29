#!/usr/bin/env python3
"""Writes catalog/recipes.json: the starter recipes, by paint name. Stops if a name isn't in the catalog."""
import json, re
from pathlib import Path

CAT = Path(__file__).resolve().parent.parent / "catalog"
P = {}
for b in ("citadel", "armypainter", "vallejo", "proacryl", "twothincoats", "ak"):
    for p in json.loads((CAT / f"{b}.json").read_text())["items"]:
        if "older" not in p["r"] and p["t"] not in ("spray",) and p["r"] not in ("Air", "Tone Pro"):
            P.setdefault((b, p["n"].lower()), p["id"])

B, W, L, H, E, D, G, C = "Base", "Wash", "Layer", "Highlight", "Edge highlight", "Drybrush", "Glaze", "Contrast"
R = [
    ("Bright red armor", "Space marines, knights", {"Armour": [(B, "Mephiston Red", "Two thin coats over black or brown primer"), (W, "Nuln Oil", "Only in the recesses"), (L, "Evil Sunz Scarlet", "Leave the darker red showing near the recesses"), (E, "Wild Rider Red"), (E, "Fire Dragon Bright", "Just the corners")]}),
    ("Royal blue armor", "Space marines", {"Armour": [(B, "Macragge Blue"), (W, "Nuln Oil", "Only in the recesses"), (L, "Calgar Blue"), (E, "Fenrisian Grey", "Thin line on the sharpest edges")]}),
    ("Weathered silver", "Swords, guns, engines", {"Metal": [(B, "Leadbelcher"), (W, "Nuln Oil", "All over"), (D, "Ironbreaker"), (E, "Stormhost Silver", "Scratches and blade edges")]}),
    ("Rich gold", "Trim, icons, relics", {"Metal": [(B, "Retributor Armour"), (W, "Reikland Fleshshade", "All over"), (L, "Auric Armour Gold"), (E, "Liberator Gold"), (E, "Stormhost Silver", "The very tips")]}),
    ("Warm skin", "Humans", {"Skin": [(B, "Bugman's Glow"), (W, "Reikland Fleshshade"), (L, "Cadian Fleshtone"), (H, "Kislev Flesh", "Nose, cheeks, brow and knuckles")]}),
    ("Dark skin", "Humans", {"Skin": [(B, "Rhinox Hide"), (W, "Agrax Earthshade"), (L, "Mournfang Brown", "Thinned well"), (H, "Bloodreaver Flesh", "Nose, cheeks, brow and knuckles")]}),
    ("Orc green skin", "Orcs, goblins", {"Skin": [(B, "Waaagh! Flesh"), (W, "Biel-Tan Green"), (L, "Warboss Green"), (H, "Skarsnik Green")]}),
    ("Old bone", "Skulls, claws, parchment", {"Bone": [(B, "Zandri Dust"), (W, "Agrax Earthshade", "All over"), (L, "Ushabti Bone"), (H, "Screaming Skull")]}),
    ("Black armor", "Knights, marines", {"Armour": [(B, "Abaddon Black"), (E, "Eshin Grey", "Thick lines"), (E, "Dawnstone", "Thinner lines, top edges only")]}),
    ("Pale robes", "Cloth, cloaks", {"Cloth": [(B, "Rakarth Flesh"), (W, "Agrax Earthshade", "Pull it into the folds"), (L, "Pallid Wych Flesh"), (H, "White Scar", "The tops of the folds")]}),
    ("Brown leather", "Belts, boots, pouches", {"Leather": [(B, "Rhinox Hide"), (L, "Doombull Brown", "Small strokes, not smooth"), (E, "Skrag Brown"), (E, "Cadian Fleshtone", "A few scratches on the edges")]}),
    ("Dark green armor", "Marines, elves", {"Armour": [(B, "Caliban Green"), (W, "Nuln Oil", "Only in the recesses"), (L, "Warpstone Glow"), (E, "Moot Green")]}),
    ("Deep purple cloth", "Cloaks, sorcerers", {"Cloth": [(B, "Naggaroth Night"), (W, "Druchii Violet"), (L, "Xereus Purple"), (H, "Genestealer Purple")]}),
    ("Sunny yellow armor", "Marines, vehicles", {"Armour": [(B, "Averland Sunset", "Thin coats over a pale primer"), (W, "Casandora Yellow", "Only in the recesses"), (L, "Yriel Yellow"), (E, "Dorn Yellow")]}),
    ("Rusty metal", "Wrecks, old machines", {"Metal": [(B, "Leadbelcher"), (W, "Agrax Earthshade", "Heavy, let it pool"), ("Weathering", "Typhus Corrosion", "Dab it into corners and joints"), (D, "Ryza Rust", "Over the dried Typhus Corrosion"), (E, "Stormhost Silver", "Fresh scratches")]}),
    ("Muddy battlefield base", "Bases", {"Base": [(B, "Rhinox Hide"), (D, "Mournfang Brown"), (D, "Karak Stone"), (D, "Terminatus Stone", "Lightly, on the highest points")]}),
    ("Quick skeletons", "Whole army in a weekend", {"Bone": [(C, "Skeleton Horde", "One heavy coat over a pale primer"), (D, "Terminatus Stone")], "Metal": [(B, "Leadbelcher"), (W, "Agrax Earthshade")]}),
    ("Grey stone", "Ruins, bases, statues", {"Base": [(B, "Mechanicus Standard Grey"), (W, "Nuln Oil", "All over"), (D, "Dawnstone"), (D, "Longbeard Grey", "Lightly")]}),
]
out = []
for n, k, secs in R:
    s = []
    for part, steps in secs.items():
        s.append([part, [[P[("citadel", x[1].lower())], x[0], *x[2:]] for x in steps]])
    out.append({"n": n, "k": k, "s": s})
(CAT / "recipes.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
print(len(out), "recipes")
