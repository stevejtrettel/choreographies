# The overnight job list (NOTES.md §2), in priority order (the runner works through it in order):
#   1. eight-stable  200 stable interior initial conditions   ours, global, ours at 1e-13
#   2. brake-stable   60 stable interior                      ours, global, ours at 1e-13
#   3. eight-lost    200 lost (any)                           ours, global
#   4. brake-lost    150 lost                                 ours, global
#   5. brake-boundary  every boundary initial condition       ours, global
#   6. eight-boundary  every boundary one in Simó's window    ours, global
# Boundary: on the survey's lattice (grid + fine merged), stable with a lost 4-neighbor or the reverse.
# Run: python3 slop/prototypes/global-check/make-jobs.py  →  output/global-check/jobs.json
import json, random
O = "output/"
def load(path): return [json.loads(l) for l in open(O + path + "/results.jsonl") if l.strip()]
def boundary(R, phases, h):
    g = {(round(r["x"] / h), round(r["y"] / h)): r for r in R if r["phase"] in phases}
    out = set()
    for (i, j), r in g.items():
        s = r["stopped"] == "returns"
        for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            q = g.get((i + di, j + dj)) or g.get((i + 2 * di, j + 2 * dj))  # fine step, else the coarse one
            if q and (q["stopped"] == "returns") != s: out.add(r["id"]); break
    return out
rng = random.Random(1)
jobs = []
def add(problem, rows, group, kinds):
    for r in rows: jobs.append({"problem": problem, "id": r["id"], "phase": r["phase"], "x": r["x"], "y": r["y"], "survey": r["stopped"], "group": group, "kinds": kinds})
E = load("eight-section/survey/eight"); B = load("section/survey/island")
bE = boundary(E, {"grid", "fine"}, 0.0025); bB = boundary(B, {"grid", "fine"}, 0.00025)
stable = lambda R, b: [r for r in R if r["stopped"] == "returns" and r["id"] not in b and r["phase"] in ("grid", "fine")]
lost = lambda R: [r for r in R if r["stopped"] != "returns"]
add("eight", rng.sample(stable(E, bE), 200), "eight-stable", ["ours", "global", "ours13"])
add("brake", rng.sample(stable(B, bB), 60), "brake-stable", ["ours", "global", "ours13"])
add("eight", rng.sample(lost(E), 200), "eight-lost", ["ours", "global"])
add("brake", rng.sample(lost(B), 150), "brake-lost", ["ours", "global"])
add("brake", sorted((r for r in B if r["id"] in bB), key=lambda r: r["id"]), "brake-boundary", ["ours", "global"])
add("eight", sorted((r for r in E if r["id"] in bE), key=lambda r: r["id"]), "eight-boundary", ["ours", "global"])
json.dump(jobs, open(O + "global-check/jobs.json", "w"))
from collections import Counter
print(len(jobs), Counter(j["group"] for j in jobs), "boundary stable:", sum(j["survey"] == "returns" for j in jobs if "boundary" in j["group"]))
