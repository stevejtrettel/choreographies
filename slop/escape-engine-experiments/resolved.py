# How much of the wedge is resolved at each level, and does "spacing x sideways stretch" predict it?
#   python escape-engine/experiments/resolved.py <results file> <finest level> [tag for the output name]
#   -> printed, and output/escape-engine/experiments/resolved-<finest>.txt
# For each level l (grid spacing h = sqrt(2)/2^l) and each decided point p of that level's grid:
#   P = h x (sideways stretch of p at its escape call)
#   "neighbours agree" = every one of its 4 grid neighbours at that level that is in the wedge is decided
#   with the same body.
import sys, os, math
import numpy as np
path, F = sys.argv[1], int(sys.argv[2]); tag = sys.argv[3] if len(sys.argv) > 3 else ""      # tag: e.g. -1-1-2 for other masses
N = 2 ** F
cls = np.full((2 * N + 1, 2 * N + 1), -1, dtype=np.int8); side = np.full((2 * N + 1, 2 * N + 1), np.inf)      # any domain of the disk
for line in open(path, encoding="utf8"):
    if line.startswith("#"): continue
    c = line.split()
    if len(c) < 21 or int(c[0]) > F: continue
    s = 2 ** (F - int(c[0])); a, b = int(c[1]) * s + N, int(c[2]) * s + N
    cls[a, b] = int(c[4]) if c[3] == "escaped" else 0
    if c[13] != "NaN": side[a, b] = float(c[13])
bins = [0, 0.01, 0.03, 0.1, 0.3, 1, 3, 10, 100, 1e4, np.inf]
out = []
out.append("share of wedge points, by level:  decided | decided with P < 0.1 | decided whose neighbours all agree")
tables = []
for l in range(6, F + 1):
    s = 2 ** (F - l); h = math.sqrt(2) / 2 ** l
    g = cls[::s, ::s]; sd = side[::s, ::s]
    wedge = g >= 0; dec = g > 0
    agree = dec.copy()
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nb = np.full_like(g, -1)
        xs = slice(max(0, dx), g.shape[0] + min(0, dx)); xd = slice(max(0, -dx), g.shape[0] + min(0, -dx))
        ys = slice(max(0, dy), g.shape[1] + min(0, dy)); yd = slice(max(0, -dy), g.shape[1] + min(0, -dy))
        nb[xd, yd] = g[xs, ys]
        agree &= (nb == g) | (nb < 0)
    P = h * sd
    n = wedge.sum()
    out.append(f"  level {l:2d}: {n:8d} points   decided {100 * dec.sum() / n:5.1f}%   P < 0.1: {100 * (dec & (P < 0.1)).sum() / n:5.1f}%   neighbours agree: {100 * agree.sum() / n:5.1f}%")
    row = []
    for lo, hi in zip(bins[:-1], bins[1:]):
        m = dec & (P >= lo) & (P < hi)
        row.append((int(m.sum()), 100 * (agree & m).sum() / max(1, m.sum())))
    tables.append((l, row))
out.append("")
out.append("share of decided points whose neighbours all agree, by P = spacing x sideways stretch (count in brackets):")
out.append("  level   " + "  ".join(f"{lo:g}-{hi:g}".rjust(15) for lo, hi in zip(bins[:-1], bins[1:])))
for l, row in tables:
    out.append(f"  {l:5d}   " + "  ".join(f"{p:5.1f}% ({n:6d})".rjust(15) for n, p in row))
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine", "experiments", f"resolved-{F}{tag}.txt"), "w", encoding="utf8").write("\n".join(out) + "\n")
print("\n".join(out))
