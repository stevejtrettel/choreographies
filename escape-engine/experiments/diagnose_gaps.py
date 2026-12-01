# Why does the subdivision leave gaps in strands?
#   python escape-engine/experiments/diagnose_gaps.py <truth itinerary name> <base level> <target level> <base file> <run dir> [<run dir> ...]
# For every resolved point of the uniform truth (decided, 4 neighbours the same body) that the run neither computed
# nor covered with a coloured cell: the unsplit cell that contains it (found by walking down the split files), what
# the rule saw at that cell's corners, and whether a cell sharing an edge with it was split.
import sys, os, glob, math, collections
import numpy as np
name = sys.argv[1]; base = int(sys.argv[2]); target = int(sys.argv[3])
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, "..", "..", "output", "escape-engine")
RES, FACTOR = 0.1, 4.0
rows = []
for line in open(os.path.join(root, "experiments", f"itinerary-{name}.txt"), encoding="utf8"):
    c = line.split()
    if len(c) < 9 or line.startswith("#"): continue
    rows.append((int(c[0]), int(c[1]), int(c[2]), int(c[4]) if c[3] == "escaped" else 0))
L = max(r[0] for r in rows); rows = [(r[1] * 2 ** (L - r[0]), r[2] * 2 ** (L - r[0]), r[3]) for r in rows]
a0 = min(r[0] for r in rows); b0 = min(r[1] for r in rows); W = max(r[0] for r in rows) - a0 + 1; H = max(r[1] for r in rows) - b0 + 1
g = np.zeros((W, H), dtype=np.int8)
for a, b, body in rows: g[a - a0, b - b0] = body
res = np.zeros_like(g, dtype=bool); i = g[1:-1, 1:-1]
res[1:-1, 1:-1] = (i > 0) & (g[:-2, 1:-1] == i) & (g[2:, 1:-1] == i) & (g[1:-1, :-2] == i) & (g[1:-1, 2:] == i)
# the run's points near the window, keyed (level, a, b) in that level's coordinates, value (class, sideways)
pts = {}; m = 2 ** (L - base)           # margin of one base cell
def near(l, a, b):
    s = 2 ** (L - l); return a0 - 2 * m <= a * s <= a0 + W + 2 * m and b0 - 2 * m <= b * s <= b0 + H + 2 * m
files = [os.path.join(root, "runs", sys.argv[4])]; dirs = [os.path.join(root, "runs", d) for d in sys.argv[5:]]
for d in dirs: files += sorted(glob.glob(os.path.join(d, "level-*.txt")))
for p in files:
    for line in open(p, encoding="utf8"):
        if line.startswith("#"): continue
        c = line.split()
        if len(c) < 21: continue
        l = int(c[0]); a = int(c[1]); b = int(c[2])
        if l > target or not near(l, a, b): continue
        v = (int(c[4]) if c[3] == "escaped" else 0, float(c[13]))
        for ll in range(max(l, base), target + 1): pts[(ll, a * 2 ** (ll - l), b * 2 ** (ll - l))] = v
split = {}; coloured = {}
for l in range(base, target + 1):
    split[l] = set(); coloured[l] = set()
    for d in dirs:
        for kind, store in (("split", split), ("finished", coloured)):
            p = os.path.join(d, f"{kind}-{l}.txt")
            if os.path.exists(p):
                for line in open(p):
                    c = line.split()
                    if len(c) >= 2 and near(l, int(c[0]), int(c[1])): store[l].add((int(c[0]), int(c[1])))
tally = collections.Counter(); nb = collections.Counter(); levels = collections.Counter(); missed = 0; reached = 0
for x in range(W):
    for y in range(H):
        if not res[x, y]: continue
        A = x + a0; B = y + b0
        l = base
        while True:
            s = 2 ** (L - l); cell = (A // s, B // s)        # floor division: right for negative b too
            if l < target and cell in split[l]: l += 1; continue
            break
        s = 2 ** (L - l)
        if cell in coloured[l] or (l == L) or (A % s == 0 and B % s == 0 and (l, A // s, B // s) in pts and l >= L):
            reached += 1; continue
        if (L, A, B) in pts and L <= target: reached += 1; continue
        missed += 1; levels[l] += 1
        corners = [pts.get((l, cell[0] + i, cell[1] + j)) for i in (0, 1) for j in (0, 1)]
        corners = [c for c in corners if c is not None]
        h = math.sqrt(2) / 2 ** l; limit = RES * FACTOR * 2 ** (target - l)
        dec = [c for c in corners if c[0] > 0]
        truth_body = int(g[x, y])
        if not dec: kind = "all corners black"
        elif not any(c[0] == truth_body for c in dec): kind = "corners decided, but none with the strand's body"
        elif all(h * c[1] >= limit for c in dec if c[0] == truth_body): kind = "a corner has the strand's body, P at or above the rule's limit"
        else: kind = "a corner has the strand's body with P below the limit (other)"
        tally[kind] += 1
        neighbours = [(cell[0] + 1, cell[1]), (cell[0] - 1, cell[1]), (cell[0], cell[1] + 1), (cell[0], cell[1] - 1)]
        nb["a neighbouring cell of the same level was split" if any(n in split.get(l, ()) for n in neighbours) else "no neighbouring cell was split"] += 1
print(f"truth {name}: {int(res.sum())} resolved points; reached {reached}, missed {missed}")
print("the unsplit cell containing each missed point, by level:", dict(sorted(levels.items())))
for k, v in tally.most_common(): print(f"   {v:7d}  {100 * v / max(1, missed):5.1f}%  {k}")
for k, v in nb.most_common(): print(f"   {v:7d}  {100 * v / max(1, missed):5.1f}%  {k}")
