# The clean engine's level-9 verdicts against the earlier 1024 wedge pipeline, node for node.
#   python escape-engine/experiments/compare_old_wedge.py
#   -> printed, and output/escape-engine/experiments/compare_old_wedge.txt
# Old: output/escape-wedge/stage1.jsonl (cheap stage: double, two runs at 1e-13 and 1e-14 must agree),
#      then the expensive stages (double-double, 48 and 64 digits): output/escape-maps/1-1-1/stage3/*,
#      output/escape-wedge/pilot.jsonl, run.jsonl. Codes 0..2 = trusted escape of that body (0-based).
# New: output/escape-engine/runs/wedge-double.txt (double, one run with stretch; escaped / uncertain / undecided).
# Node (k, l) of the old grid is the level-9 lattice point (a, b) = (k - 512, l - 512).
import json, os, collections
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output")
def jl(p):
    out = []
    if os.path.exists(p):
        for line in open(p, encoding="utf8"):
            try: out.append(json.loads(line))
            except Exception: pass
    return out
cheap = {}
for r in jl(os.path.join(root, "escape-wedge", "stage1.jsonl")):
    cheap[(r["k"] - 512, r["l"] - 512)] = r["code"]
deep = {}
d3 = os.path.join(root, "escape-maps", "1-1-1", "stage3")
if os.path.isdir(d3):
    for f in os.listdir(d3):
        for r in jl(os.path.join(d3, f)):
            if r.get("val") == 1: continue
            if r.get("code", 9) < 3: deep[(2 * r["i"] + 1 - 512, 2 * r["j"] + 1 - 512)] = r["code"]
for f in ("pilot.jsonl", "run.jsonl"):
    for r in jl(os.path.join(root, "escape-wedge", f)):
        if r.get("kind") != "main": continue
        if r.get("code", 9) < 3: deep[(r["k"] - 512, r["l"] - 512)] = r["code"]
new = {}
for line in open(os.path.join(root, "escape-engine", "runs", "wedge-double.txt"), encoding="utf8"):
    if line.startswith("#"): continue
    c = line.split()
    if len(c) < 21 or int(c[0]) > 9: continue
    s = 2 ** (9 - int(c[0]))
    new[(int(c[1]) * s, int(c[2]) * s)] = (c[3], int(c[4]), float(c[14]) if c[14] != "NaN" else float("nan"), float(c[5]))
lines = []
say = lambda s="": lines.append(s)
say(f"old nodes {len(cheap)}, new level-9 points {len(new)}, in both {len(set(cheap) & set(new))}")
both = sorted(set(cheap) & set(new))
conf = collections.Counter()
for p in both:
    if cheap[p] < 3 and new[p][0] == "escaped": conf[(cheap[p], new[p][1])] += 1
say("body numbering, where both cheap stages decide (old body 0..2 down, new body 1..3 across):")
for ob in range(3): say("   old %d: " % ob + "  ".join(f"new {nb}: {conf[(ob, nb)]:6d}" for nb in (1, 2, 3)))
perm = {ob: max((1, 2, 3), key=lambda nb: conf[(ob, nb)]) for ob in range(3)}
say(f"mapping used: old body -> new body {perm}")
oldfinal = {p: (perm[cheap[p]] if cheap[p] < 3 else (perm[deep[p]] if p in deep else 0)) for p in both}
oldcheap = {p: (perm[cheap[p]] if cheap[p] < 3 else 0) for p in both}
n = len(both)
nd = [p for p in both if new[p][0] == "escaped"]
say()
say(f"decided:  old cheap stage {sum(1 for p in both if oldcheap[p])} ({100 * sum(1 for p in both if oldcheap[p]) / n:.1f}%)   "
    f"new engine {len(nd)} ({100 * len(nd) / n:.1f}%)   old after all stages {sum(1 for p in both if oldfinal[p])} ({100 * sum(1 for p in both if oldfinal[p]) / n:.1f}%)")
agree = sum(1 for p in nd if oldfinal[p] == new[p][1]); differ = [p for p in nd if oldfinal[p] and oldfinal[p] != new[p][1]]; unk = sum(1 for p in nd if not oldfinal[p])
say(f"new decided {len(nd)}: old final verdict the same {agree}, DIFFERENT {len(differ)}, old never decided {unk}")
for p in differ[:15]:
    say(f"   (9, {p[0]}, {p[1]}): new body {new[p][1]} at t = {new[p][3]:.2f}, largest stretch {new[p][2]:.3g}; old body {oldfinal[p]} (cheap code {cheap[p]})")
oc = [p for p in both if oldcheap[p]]
k = collections.Counter(("same" if new[p][1] == oldcheap[p] else "DIFFERENT") if new[p][0] == "escaped" else new[p][0] for p in oc)
say(f"old cheap decided {len(oc)}: in the new engine {dict(k)}")
onlynew = [p for p in nd if not oldcheap[p]]
say(f"decided by the new engine but not by the old cheap stage: {len(onlynew)}; of those the old expensive stages agree on {sum(1 for p in onlynew if oldfinal[p] == new[p][1])}, differ on {sum(1 for p in onlynew if oldfinal[p] and oldfinal[p] != new[p][1])}, never decided {sum(1 for p in onlynew if not oldfinal[p])}")
unc = [p for p in both if new[p][0] == "uncertain"]
say(f"new uncertain {len(unc)}: old cheap decided {sum(1 for p in unc if oldcheap[p])}, old expensive decided {sum(1 for p in unc if not oldcheap[p] and oldfinal[p])}, old never decided {sum(1 for p in unc if not oldfinal[p])}")
und = [p for p in both if new[p][0] == "undecided"]
say(f"new undecided at t = 1000: {len(und)}: old cheap decided {sum(1 for p in und if oldcheap[p])}, old expensive decided {sum(1 for p in und if not oldcheap[p] and oldfinal[p])}, old never decided {sum(1 for p in und if not oldfinal[p])}")
open(os.path.join(root, "escape-engine", "experiments", "compare_old_wedge.txt"), "w", encoding="utf8").write("\n".join(lines) + "\n")
print("\n".join(lines))
