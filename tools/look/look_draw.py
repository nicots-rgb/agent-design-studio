"""Draw the directions for a new video's look from the library, so the choice is not the director's habit.

Why (2026-11-23 test, example-series videos campaign `reviews\\2026-11-23-style-default-test\\RESULTS.md`): left to choose, the
director lands on the same look for every brief, with or without the library. So the library is sampled by this
script, and the director's job becomes making each drawn direction serve the piece.

  python look_draw.py draw --need need.json [--n 3] [--out draw.json]     draw N directions (base look + one graft each)
  python look_draw.py redraw --draw draw.json --slot 2 --reason "..."     replace one direction; the reason is logged
  python look_draw.py record --draw draw.json --slot 2 [--frames a.png b.png] [--note "..."]
                                                                          the direction that was built into the film
  python look_draw.py usage [--min-draws 20]                              how often each look was drawn, built, chosen
  python look_draw.py fingerprint a.png [b.png ...]                       measure frames (ground, lightness, hues)

need.json: {"slug": "moon-phases", "brief": "<the brief's text>", "unavailable": ["photos", "footage", "3d",
"character_art"], "exclude_families": [], "exclude_materials": [], "pace": [], "exclude_ids": {"L21": "why"}}
  unavailable = what this piece cannot use (from the need, written before the draw); a look that needs one is left out.
  exclude_families / exclude_materials / pace (calm, medium, fast) = hard limits that come from the piece itself
  (a silent wall loop for children cannot be fast), each with its reason in the need notes, never a matter of taste.
  The seed is the hash of slug + brief, so the draw belongs to the brief and cannot be re-rolled by taste; a redraw
  needs a stated reason and takes the next number in the same sequence.

How it draws: every look that is feasible gets a weight = novelty / (1 + times already built), where novelty is its
distance (material, family, ground lightness, hues) from the nearest entry in the ledger of past looks, which includes
the director's measured default; "already used" counts every earlier draw too, so pieces drawn in the same week do not
share a base. A base closer than FLOOR to any past look is left out. The picks are sampled by weight, and the three
differ from each other in both family and material. Each direction also gets a graft: one named aspect taken from a second look of another family and
material, so no direction is a library entry as it stands.
"""
import argparse, hashlib, json, random, sys, datetime
from pathlib import Path

TK = Path(__file__).resolve().parents[2]
CAT = TK / "catalog"
INDEX, LEDGER, USAGE = CAT / "looks-index.json", CAT / "looks-ledger.json", CAT / "looks-usage.json"
ASPECTS = ["type treatment", "motion signature (how things enter, move and leave)", "surface and texture"]


def load(p, default):
    return json.load(open(p, encoding="utf-8")) if Path(p).exists() else default


def save(p, d):
    json.dump(d, open(p, "w", encoding="utf-8"), indent=1, ensure_ascii=False)


def hue_dist(a, b):
    """0..1: how different two sets of 30-degree hue bins are."""
    if not a and not b:
        return 0.0
    a, b = set(a), set(b)
    return 1 - len(a & b) / max(1, len(a | b))


def distance(x, y):
    """0..1 between two looks (index rows or ledger entries)."""
    xm, ym = x.get("measured", {}), y.get("measured", {})
    d = 0.40 * (x.get("material") != y.get("material"))
    d += 0.20 * (x.get("family") != y.get("family"))
    d += 0.25 * min(1.0, abs(xm.get("ground_lum", 0.5) - ym.get("ground_lum", 0.5)) / 0.6)
    d += 0.15 * hue_dist(xm.get("hues", []), ym.get("hues", []))
    return d


def novelty(look, ledger):
    past = ledger.get("looks", [])
    return min((distance(look, p) for p in past), default=1.0)


FLOOR = 0.35   # least novelty a base look may have (0 = identical to a past look, 1 = unlike all of them)


def used(usage, look):
    """How worn a look is: every film built from it, plus every time it was already drawn."""
    u = usage.get(look["id"], {})
    return u.get("built", 0) + u.get("drawn", 0)


def weighted_pick(rng, pool, weights):
    total = sum(weights)
    r, acc = rng.random() * total, 0.0
    for item, w in zip(pool, weights):
        acc += w
        if r <= acc:
            return item
    return pool[-1]


def feasible(index, need):
    un, exf = set(need.get("unavailable", [])), set(need.get("exclude_families", []))
    exm, pace = set(need.get("exclude_materials", [])), set(need.get("pace", []))
    exi = set(need.get("exclude_ids", {}))          # {"L21": "the reason from the brief"}
    return [l for l in index["looks"] if "material" in l and not (set(l["needs"]) & un) and l["family"] not in exf
            and l["material"] not in exm and (not pace or l["pace"] in pace) and l["id"] not in exi]


def pick_direction(rng, pool, ledger, usage, taken):
    """One direction: a base look and a graft, both unlike what is already taken in this draw."""
    fam = {t["family"] for t in taken}
    mat = {t["material"] for t in taken}
    cands = [l for l in pool if l["family"] not in fam and l["material"] not in mat] or \
            [l for l in pool if l["id"] not in {t["id"] for t in taken}]
    far = [l for l in cands if novelty(l, ledger) >= FLOOR]      # a base close to a past look defeats the draw
    cands = far if len(far) >= 5 else cands
    w = [(0.05 + novelty(l, ledger)) ** 2 / (1 + used(usage, l)) for l in cands]
    base = weighted_pick(rng, cands, w)
    gc = [l for l in pool if l["family"] != base["family"] and l["material"] != base["material"] and l["id"] != base["id"]]
    gw = [(0.05 + novelty(l, ledger)) / (1 + used(usage, l)) for l in gc]
    graft = weighted_pick(rng, gc, gw)
    return base, graft, rng.choice(ASPECTS)


def card(l):
    return {k: l[k] for k in ("id", "name", "family", "material", "ground", "pace", "type", "signature", "guide", "poster")}


def bump(usage, look_id, field):
    u = usage.setdefault(look_id, {"drawn": 0, "built": 0, "chosen": 0})
    u[field] = u.get(field, 0) + 1
    if field == "drawn":
        u["last_drawn"] = datetime.date.today().isoformat()


RECENT_DAYS = 30


def with_recent(ledger, usage, index):
    """The ledger plus every look drawn in the last RECENT_DAYS, so pieces drawn close together cannot share a base
    or its near twin (the library holds the same style more than once, e.g. two risographs)."""
    cut = (datetime.date.today() - datetime.timedelta(days=RECENT_DAYS)).isoformat()
    recent = [l for l in index["looks"] if usage.get(l["id"], {}).get("last_drawn", "") >= cut]
    return {**ledger, "looks": ledger.get("looks", []) + recent}


def make_slot(rng, pool, ledger, usage, taken_bases, n_roll):
    base, graft, aspect = pick_direction(rng, pool, ledger, usage, taken_bases)
    return {"roll": n_roll, "base": card(base), "graft": card(graft), "graft_aspect": aspect,
            "novelty": round(novelty(base, ledger), 2)}


def cmd_draw(a):
    need = json.load(open(a.need, encoding="utf-8"))
    index, ledger, usage = load(INDEX, None), load(LEDGER, {"looks": []}), load(USAGE, {})
    if index is None:
        sys.exit("no looks-index.json: run build_index.py first")
    pool = feasible(index, need)
    avoid = [p["label"] for p in ledger.get("looks", []) if p.get("avoid")]
    ledger = with_recent(ledger, usage, index)
    seed = hashlib.sha256((need["slug"] + "\n" + need["brief"]).encode("utf-8")).hexdigest()
    rng = random.Random(seed)
    slots, bases = [], []
    for i in range(a.n):
        s = make_slot(rng, pool, ledger, usage, bases, i + 1)
        slots.append(s)
        bases.append(next(l for l in pool if l["id"] == s["base"]["id"]))
        bump(usage, s["base"]["id"], "drawn")
        bump(usage, s["graft"]["id"], "drawn")
    out = {"slug": need["slug"], "date": datetime.date.today().isoformat(), "seed": seed, "pool": len(pool),
           "library": len(index["looks"]), "unavailable": need.get("unavailable", []),
           "need": {k: need[k] for k in ("unavailable", "exclude_families", "exclude_materials", "pace", "exclude_ids") if k in need},
           "rolls": a.n, "slots": slots,
           "redraws": [], "avoid": avoid}
    save(a.out or Path(a.need).with_name("draw.json"), out)
    save(USAGE, usage)
    show(out)


def cmd_redraw(a):
    draw = json.load(open(a.draw, encoding="utf-8"))
    if not a.reason or len(a.reason.strip()) < 20:
        sys.exit("a redraw needs a real reason (a hard conflict with the need written before the draw)")
    index, ledger, usage = load(INDEX, None), load(LEDGER, {"looks": []}), load(USAGE, {})
    pool = feasible(index, draw.get("need") or {"unavailable": draw["unavailable"]})
    ledger = with_recent(ledger, usage, index)
    rng = random.Random(draw["seed"])
    bases = []
    for _ in range(draw["rolls"]):          # replay the sequence so the next roll continues it
        b, _, _ = pick_direction(rng, pool, ledger, {}, bases); bases.append(b)
    keep = [next(l for l in pool if l["id"] == s["base"]["id"]) for i, s in enumerate(draw["slots"]) if i != a.slot - 1]
    old = draw["slots"][a.slot - 1]
    draw["rolls"] += 1
    new = make_slot(rng, pool, ledger, usage, keep, draw["rolls"])
    draw["slots"][a.slot - 1] = new
    draw["redraws"].append({"slot": a.slot, "was": old["base"]["id"] + "+" + old["graft"]["id"], "reason": a.reason.strip()})
    bump(usage, new["base"]["id"], "drawn"); bump(usage, new["graft"]["id"], "drawn")
    save(a.draw, draw); save(USAGE, usage)
    show(draw)


def cmd_record(a):
    from build_index import measure
    draw = json.load(open(a.draw, encoding="utf-8"))
    index, ledger, usage = load(INDEX, None), load(LEDGER, {"looks": []}), load(USAGE, {})
    s = draw["slots"][a.slot - 1]
    base = next(l for l in index["looks"] if l["id"] == s["base"]["id"])
    for sl in draw["slots"]:
        bump(usage, sl["base"]["id"], "built")
    bump(usage, s["base"]["id"], "chosen"); bump(usage, s["graft"]["id"], "chosen")
    entry = {"label": f"{draw['slug']}: {s['base']['name']} + {s['graft']['name']} ({s['graft_aspect'].split(' (')[0]})",
             "date": datetime.date.today().isoformat(), "slug": draw["slug"], "base": s["base"]["id"], "graft": s["graft"]["id"],
             "family": base["family"], "material": base["material"], "note": a.note or ""}
    if a.frames:
        ms = [measure(f) for f in a.frames]
        entry["measured"] = {"ground_lum": round(sum(m["ground_lum"] for m in ms) / len(ms), 3), "ground": ms[0]["ground"],
                             "hues": sorted({h for m in ms for h in m["hues"]})}
    else:
        entry["measured"] = base.get("measured", {})
    ledger.setdefault("looks", []).append(entry)
    save(LEDGER, ledger); save(USAGE, usage)
    print("recorded:", entry["label"])


def cmd_usage(a):
    index, usage = load(INDEX, {"looks": []}), load(USAGE, {})
    total = sum(u.get("drawn", 0) for u in usage.values())
    print(f"{total} draws so far across {len(index['looks'])} looks")
    for l in index["looks"]:
        u = usage.get(l["id"], {})
        if u:
            print(f"  {l['id']:5}{l['name'][:34]:36}drawn {u.get('drawn', 0)}  built {u.get('built', 0)}  chosen {u.get('chosen', 0)}")
    if total >= a.min_draws:
        never = [l["id"] for l in index["looks"] if l["id"] not in usage]
        print(f"never drawn after {total} draws ({len(never)}): review whether these earn their place:", ", ".join(never))


def cmd_fingerprint(a):
    from build_index import measure
    for f in a.frames:
        print(f, json.dumps(measure(f)))


def show(d):
    print(f"{d['slug']}: {len(d['slots'])} directions from {d['pool']} feasible looks of {d['library']} (seed {d['seed'][:10]})")
    for i, s in enumerate(d["slots"], 1):
        b, g = s["base"], s["graft"]
        print(f"\n  Direction {i}  (novelty {s['novelty']})")
        print(f"    BASE  {b['id']} {b['name']}  [{b['family']} / {b['material']} / {b['ground']} ground]")
        print(f"          {b['signature']}")
        print(f"          guide {b['guide']}\n          poster {b['poster']}")
        print(f"    GRAFT {g['id']} {g['name']}: take its {s['graft_aspect']}")
        print(f"          {g['signature'] if 'type' not in s['graft_aspect'] else g['type']}")
        print(f"          guide {g['guide']}")
    if d.get("avoid"):
        print("\n  Do not drift back to:", "; ".join(d["avoid"]))
    for r in d.get("redraws", []):
        print(f"  redraw of slot {r['slot']} (was {r['was']}): {r['reason']}")


def main():
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("draw"); s.add_argument("--need", required=True); s.add_argument("--n", type=int, default=3); s.add_argument("--out")
    s = sub.add_parser("redraw"); s.add_argument("--draw", required=True); s.add_argument("--slot", type=int, required=True); s.add_argument("--reason", required=True)
    s = sub.add_parser("record"); s.add_argument("--draw", required=True); s.add_argument("--slot", type=int, required=True)
    s.add_argument("--frames", nargs="*"); s.add_argument("--note")
    s = sub.add_parser("usage"); s.add_argument("--min-draws", type=int, default=20)
    s = sub.add_parser("fingerprint"); s.add_argument("frames", nargs="+")
    a = p.parse_args()
    sys.path.insert(0, str(Path(__file__).parent))
    {"draw": cmd_draw, "redraw": cmd_redraw, "record": cmd_record, "usage": cmd_usage, "fingerprint": cmd_fingerprint}[a.cmd](a)


if __name__ == "__main__":
    main()
