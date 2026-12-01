# Score adaptive runs against a uniform labelled window (the truth).
#   python escape-engine/experiments/score_window.py <itinerary name> <runs file or directory> ...
# Truth: output/escape-engine/experiments/itinerary-<name>.txt (uniform at its level). A point is "resolved" when
# it is decided and its 4 neighbours are decided with the same body. Prints, for the union of the given runner
# files (a directory means every level-*.txt in it): the share of the window's points that were computed, and the
# share of the resolved points that were computed.
import sys, os, glob
import numpy as np
name = sys.argv[1]
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, "..", "..", "output", "escape-engine")
rows = []
for line in open(os.path.join(root, "experiments", f"itinerary-{name}.txt"), encoding="utf8"):
    c = line.split()
    if len(c) < 9 or line.startswith("#"): continue
    rows.append((int(c[0]), int(c[1]), int(c[2]), int(c[4]) if c[3] == "escaped" else 0))
L = max(r[0] for r in rows)                                  # a runner file stores reduced names: bring every row to one level
rows = [(L, r[1] * 2 ** (L - r[0]), r[2] * 2 ** (L - r[0]), r[3]) for r in rows]
a0 = min(r[1] for r in rows); b0 = min(r[2] for r in rows)
W = max(r[1] for r in rows) - a0 + 1; H = max(r[2] for r in rows) - b0 + 1
g = np.zeros((W, H), dtype=np.int8)
for (_, a, b, body) in rows: g[a - a0, b - b0] = body
res = np.zeros_like(g, dtype=bool); i = g[1:-1, 1:-1]
res[1:-1, 1:-1] = (i > 0) & (g[:-2, 1:-1] == i) & (g[2:, 1:-1] == i) & (g[1:-1, :-2] == i) & (g[1:-1, 2:] == i)
# thin strands: decided, and the middle of a run of five points of the same body in some direction (across, up, or
# either diagonal), but not resolved in the 4-neighbour sense above. A strand one or two points wide is counted
# here and not above. Five in a row, not three: in the chaotic sea three in a row happens by chance for several
# percent of points (measured: the three-point version counted mostly noise), five for well under 0.1%.
line = np.zeros_like(g, dtype=bool); c0 = g[2:-2, 2:-2]; W0, H0 = g.shape
for dx, dy in ((1, 0), (0, 1), (1, 1), (1, -1)):
    run = c0 > 0
    for k in (-2, -1, 1, 2): run &= g[2 + k * dx:W0 - 2 + k * dx, 2 + k * dy:H0 - 2 + k * dy] == c0
    line[2:-2, 2:-2] |= run
thin = line & ~res
have = np.zeros_like(g, dtype=bool)
files = []
for p in sys.argv[2:]:
    p = os.path.join(root, "runs", p)
    files += sorted(glob.glob(os.path.join(p, "level-*.txt"))) if os.path.isdir(p) else [p]
for p in files:
    for line in open(p, encoding="utf8"):
        if line.startswith("#"): continue
        c = line.split()
        if len(c) < 21: continue
        l = int(c[0])
        if l > L: continue
        s = 2 ** (L - l); x = int(c[1]) * s - a0; y = int(c[2]) * s - b0
        if 0 <= x < W and 0 <= y < H: have[x, y] = True
# resolved points inside a cell the run finished with a colour are known without being computed
cover = np.zeros_like(g, dtype=bool); wrong = 0
for p in sys.argv[2:]:
    p = os.path.join(root, "runs", p)
    if not os.path.isdir(p): continue
    for f in glob.glob(os.path.join(p, "finished-*.txt")):
        l = int(os.path.basename(f)[9:-4])
        if l > L or os.path.getsize(f) == 0: continue
        s = 2 ** (L - l); c = np.loadtxt(f, dtype=np.int64, ndmin=2)
        x0 = c[:, 0] * s - a0; y0 = c[:, 1] * s - b0
        ok = (x0 + s >= 0) & (x0 < W) & (y0 + s >= 0) & (y0 < H)
        for (x, y, body) in zip(x0[ok], y0[ok], c[ok, 2]):
            xs = slice(max(x, 0), min(x + s, W - 1) + 1); ys = slice(max(y, 0), min(y + s, H - 1) + 1)
            cover[xs, ys] = True; wrong += int(((g[xs, ys] != body)).sum())
known = have | cover
print(f"truth {name}: level {L}, {W} x {H} points, decided {100 * (g > 0).mean():.1f}%, resolved {int(res.sum())} ({100 * res.mean():.1f}%)")
print(f"runs {sys.argv[2:]}: computed {int(have.sum())} points = {100 * have.mean():.1f}% of the window; reached {int(have[res].sum())} of the resolved = {100 * have[res].mean():.1f}%")
print(f"  counting coloured cells too: known {100 * known.mean():.1f}% of the window; reached {int(known[res].sum())} of the resolved = {100 * known[res].mean():.1f}%; truth points inside coloured cells with another verdict: {wrong} of {int(cover.sum())}")
print(f"  thin strands (middle of five in a row of one body, not resolved on all four sides): {int(thin.sum())} points; reached {int(known[thin].sum())} = {100 * known[thin].mean():.1f}%")
