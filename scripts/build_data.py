"""Turn the LCTH spreadsheet into the JSON files the web app reads.

Usage:  python scripts/build_data.py ["LCTH recipes.xlsx"]

Writes data/lcth.json (ingredients, drinks, processing) and data/hints.json.
Every place where the sheet is corrected or interpreted is listed in the
tables below, and mirrored for players in docs/open-questions.md.
"""
import collections
import json
import pathlib
import re
import sys
import unicodedata

import openpyxl

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "LCTH recipes.xlsx"

# ---------------------------------------------------------------- corrections

# Recipe text -> ingredient or group name, where a case-insensitive match fails.
ALIASES = {
    "honey?": "Honey",
    "honey?(sweetener?)": "Sweeteners",
    "mushroom": "Natural Mushroom",
    "cold brew coffe": "Cold Brew Coffee",
}

# Processing sheet name -> ingredient name.
PROCESS_ALIASES = {
    "angelica tea leaf": "Angelica",
    "lavender tea leaf": "Lavender",
    "chamomile tea leaf": "Chamomile",
    "sweet potato": "Mole-shaped Sweet Potato",
    "green grape": "Green Grapes",
    "hearts": "Heart",
    "winter jasmine": "Fresh Winter Jasmine",
}

# Iced Black Tea is listed as Black Tea Leaf + Ice + Milk, which is Iced Milk
# Tea. Its price is Black Tea + the usual 0.77 for ice, so it is the iced tea.
RECIPE_FIXES = {
    "iced-black-tea": ["Black Tea Leaf", "Hot Water", "Ice"],
}

# Recipes the sheet itself marks as uncertain or incomplete.
UNVERIFIED = {
    "citrus-soda": "The sheet is unsure whether this takes Honey or any sweetener.",
    "grape-soda": "The sheet is unsure about the Honey.",
}
INCOMPLETE = {"iced-pansy-pineapple-tea", "cool-pineapple-eucalyptus-sparkling-water"}
REMOVED = {"fruit-juice"}

# Used by recipes but missing from the ingredients sheet.
EXTRA_INGREDIENTS = [
    {"name": "Strawberry Syrup", "category": "Season", "pack": "Haunted Castle"},
    {"name": "Magic Sauce", "category": "Season", "pack": "Camping in the Forest"},
]

PACK_ALIASES = {
    "opera theater": "Opera Theatre",
    "traditional teahouse": "Tradition Teahouse",
    "cupcake": "Cupcake House",
}
# "Season Exclusive" on the ingredients sheet; the recipes name the real pack.
PACK_BY_INGREDIENT = {"snowflake": "Ice Square", "merry-sprinkle": "Merry Christmas"}

# Drinks without a recipe sit in blocks of five in the same (newest first)
# order as the ingredient sheet's packs. The pack is inferred from that.
PACK_BLOCKS = {
    "classic-cafe-s-more": "Indoor Camping",
    "warm-sea-of-wishes": "Little Mermaid",
    "amacha": "Blue Hydrangea Festa",
    "violet-berry-tea": "Small Animal Cafe",
    "clover-honey-tea": "Thumbelina",
    "narcissus-jasmine-tea": "Spring Perfume",
    "london-fog-earl-grey": "Sherlock Holmes",
    "marigold-woolly-candy-tea": "Sheep Pasture",
    "christmas-chocolate-latte": "Christmas in London",
    "molten-choco-latte": "Molten Choco-Cake",
    "blue-rose-tea": "Abandoned Mansion",
    "hana-latte": "Cookie Shop",
    "genie-lemon-coffee": "Arabian Nights",
}

# Conversions implied by ingredient names and notes, absent from Processing.
INFERRED_PROCESSING = [
    ("drying", "Fresh Magnolia", "Dried Magnolia"),
    ("roasting", "Dried Magnolia", "Roasted Magnolia"),
    ("roasting", "Grandma's Tea Leaf", "Roasted Grandma's Tea Leaf"),
    ("roasting", "Fresh Sunflower", "Roasted Sunflower"),
    ("roasting", "Fresh Barley", "Roasted Barley"),
    ("drying", "Cherry Blossoms", "Dried Cherry Blossoms"),
    ("drying", "Natural Mushroom", "Dried Mushroom"),
]

GROUP_NAMES = {"peppermints", "sweeteners", "flower tea", "fruit", "any ingredient"}
# The sheet never lists the members of Flower Tea and Fruit. These are guesses:
# plain flowers, and fruit that is neither dried nor seasonal.
FLOWERS = ["Hibiscus", "Blue Mallow", "Chamomile", "Rose", "Lavender", "Bergamot Blossom", "Jasmine",
           "Azalea", "Fresh Marigold", "Dried Marigold", "Fresh Pansy", "Dried Pansy",
           "Roasted Magnolia", "Roasted Camellia"]

# ------------------------------------------------------------------- helpers

SMALL_WORDS = {"of", "the", "in", "and", "with", "to", "a"}
warnings = []


def slug(s):
    s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def clean(s):
    return re.sub(r"\s+", " ", str(s)).strip()


def title(s, small=True):
    words = clean(s).split(" ")
    return " ".join(
        w if small and i and w in SMALL_WORDS else w[:1].upper() + w[1:] for i, w in enumerate(words)
    )


def num(v):
    return round(float(v), 4) if isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0 else None


def pack_name(s):
    s = clean(s)
    return title(PACK_ALIASES.get(s.lower(), s))


def rows(wb, name):
    return [(list(r) + [None] * 20)[:20] for r in wb[name].iter_rows(values_only=True)][1:]


wb = openpyxl.load_workbook(SRC, data_only=True, read_only=True)

# --------------------------------------------------------------- ingredients

ingredients, teapots = {}, []
for r in rows(wb, "ingredients"):
    if not r[1]:
        continue
    name = title(ALIASES.get(clean(r[1]).lower(), r[1]), small=False)
    iid = slug(name)
    if name.lower() in GROUP_NAMES or name.lower().startswith("ingredients must"):
        continue
    note = clean(r[8] or "")
    if iid == "hot-water":
        teapots.append({"name": note, "price": num(r[4]), "currency": "heart" if r[5] == "Heart" else "dollar"})
        if iid in ingredients:
            continue
    m = re.search(r"\[(.+?)\]", note)
    how = m.group(1) if m else ""
    unit = {"Dollar": "dollar", "Heart": "heart"}.get(r[7], "item")
    pack = PACK_BY_INGREDIENT.get(iid) or (pack_name(r[13]) if r[13] else None)
    category = "Season" if pack else {"Fruit": "Fruit", "Tea leaves": "Tea leaves", "All": "Other"}.get(r[3], "Other")
    ingredients[iid] = {
        "id": iid,
        "name": name,
        "category": category,
        "cost": num(r[6]) if unit != "item" else None,
        "unit": unit,
        "shopPrice": num(r[4]),
        "shopCurrency": "heart" if r[5] == "Heart" else "dollar",
        "source": how or ("Item Store" if r[9] else ("Season" if pack else note or "Unknown")),
        "store": bool(r[9]),
        "penguin": bool(r[10]) or bool(pack),
        "cupboard": bool(r[11]),
        "fridge": bool(r[12]),
        "pack": pack,
    }
ingredients["ice"].update(cupboard=False, fridge=False, source="Ice machine")
ingredients["hot-water"]["source"] = "Teapot"
for extra in EXTRA_INGREDIENTS:
    iid = slug(extra["name"])
    ingredients[iid] = {
        "id": iid, "cost": None, "unit": "item", "shopPrice": None, "shopCurrency": "dollar", "source": "Season",
        "store": False, "penguin": True, "cupboard": False, "fridge": True, "storageUnknown": True, **extra,
    }


def ing_id(name, aliases=ALIASES):
    n = clean(name)
    n = aliases.get(n.lower(), n)
    iid = slug(n)
    if n.lower() in GROUP_NAMES:
        return "@" + ("any" if n.lower().startswith("any") else iid)
    if iid not in ingredients:
        warnings.append(f"unknown ingredient {name!r}")
    return iid


groups = {
    "peppermints": ["fresh-peppermint", "dried-peppermint", "roasted-peppermint"],
    "sweeteners": ["sugar", "honey"],
    "flower-tea": [slug(f) for f in FLOWERS],
    "fruit": [i["id"] for i in ingredients.values() if i["category"] == "Fruit" and not i["name"].startswith("Dried")],
}

# -------------------------------------------------------------------- drinks

prices = {}
for r in rows(wb, "DrinksPrices"):
    if r[1]:
        p = {k: num(r[c]) for k, c in (("heart", 4), ("happy", 5), ("rain", 6), ("broken", 7), ("wrong", 8))}
        prices[r[1]] = {k: v for k, v in p.items() if v}

drinks, block = {}, None
for r in rows(wb, "DrinksRecipes"):
    if not r[2]:
        continue
    name = title(r[2])
    did = slug(name)
    note = clean(r[9] or "")
    m = re.search(r"Pack: *(.+)$", note)
    fixed = RECIPE_FIXES.get(did)
    recipe = [ing_id(x) for x in (fixed or [x for x in r[4:8] if x])]
    pack = pack_name(m.group(1)) if m else None
    d = {"id": did, "name": name, "recipe": recipe, "price": prices.get(r[1], {}), "desc": clean(r[8] or "")}
    if not recipe:
        block = PACK_BLOCKS.get(did, block)
        pack, d["packInferred"] = block, True
    if pack:
        d["pack"] = pack
    if "selected in order" in note.lower():
        d["ordered"] = True
    if fixed:
        d["corrected"] = True
    if did in UNVERIFIED:
        d["unverified"] = UNVERIFIED[did]
    if did in INCOMPLETE:
        d["incomplete"] = True
    if did in REMOVED:
        d["removed"] = True
    if did in drinks:
        warnings.append(f"duplicate drink {name!r}")
    drinks[did] = d

# ---------------------------------------------------------------- processing

seeds, processing = [], []
for r in rows(wb, "Processing"):
    if r[4]:
        out = clean(r[5])
        pid = None if out.lower().startswith("random") else ing_id(out, PROCESS_ALIASES)
        seeds.append({
            "id": slug(r[4]), "name": clean(r[4]), "output": pid, "outputName": out if pid is None else None,
            "cost": num(r[1]), "currency": "heart" if r[2] == "Hearts" else "dollar",
        })
    for kind, a, b in (("drying", r[8], r[10]), ("roasting", r[13], r[15])):
        if a and b:
            processing.append({"kind": kind, "input": ing_id(a, PROCESS_ALIASES), "output": ing_id(b, PROCESS_ALIASES)})
for kind, a, b in INFERRED_PROCESSING:
    processing.append({"kind": kind, "input": ing_id(a), "output": ing_id(b), "inferred": True})
for p in processing:
    p["id"] = f"{p['kind']}:{p['input']}"

# --------------------------------------------------------------------- hints

HINT_ALIASES = {
    "apple mint tea [without peppermints]": "apple-mint-tea",
    "apple mint tea [with peppermints]": "apple-mint-mint",
    "green opera [4 ingredients]": "green-opera",
    "green opera [3 ingredients]": "opera",
    "ice flower lemonade": None,
}
hints, unmatched = [], collections.Counter()
for r in rows(wb, "Order Hints"):
    if not r[1]:
        continue
    order = clean(r[2] or "")
    did = HINT_ALIASES.get(order.lower(), slug(title(order))) if order else None
    if did not in drinks:
        unmatched[order or "(no order)"] += 1
        did = None
    h = {"c": clean(r[0] or "Anyone"), "h": clean(r[1]), "d": did}
    if not did:
        h["o"] = order or None
    if r[5] and "verify" in str(r[5]).lower():
        h["v"] = 1
    hints.append(h)

customers = collections.defaultdict(lambda: {"hot": 0, "cold": 0, "drinks": collections.Counter()})
for h in hints:
    if not h["d"]:
        continue
    cold = "ice" in drinks[h["d"]]["recipe"]
    for c in re.split(r"\s*,\s*", h["c"]):
        if c == "Anyone" or c == "Blond boy":
            continue
        customers[c]["cold" if cold else "hot"] += 1
        customers[c]["drinks"][h["d"]] += 1

out = {
    "ingredients": list(ingredients.values()),
    "groups": groups,
    "teapots": teapots,
    "drinks": list(drinks.values()),
    "seeds": seeds,
    "processing": processing,
    "customers": [
        {"name": c, "hot": v["hot"], "cold": v["cold"], "drinks": sorted(v["drinks"])}
        for c, v in sorted(customers.items())
    ],
}
(ROOT / "data").mkdir(exist_ok=True)
for fn, data in (("lcth.json", out), ("hints.json", hints)):
    text = json.dumps(data, ensure_ascii=False, indent=None if fn == "hints.json" else 1, separators=(",", ":") if fn == "hints.json" else None)
    (ROOT / "data" / fn).write_text(text + "\n", encoding="utf-8", newline="\n")

sys.stdout.reconfigure(encoding="utf-8")
known = [d for d in drinks.values() if d["recipe"]]
print(f"{len(ingredients)} ingredients, {len(drinks)} drinks ({len(known)} with a recipe, "
      f"{sum(1 for d in drinks.values() if d['price'].get('heart'))} with a price), {len(seeds)} seeds, "
      f"{len(processing)} conversions, {len(hints)} hints ({sum(1 for h in hints if h['d'])} matched)")
print("unmatched hint orders:", dict(unmatched))
print("no pack:", [d["name"] for d in drinks.values() if not d["recipe"] and not d.get("pack")])
print("warnings:", collections.Counter(warnings) or "none")
