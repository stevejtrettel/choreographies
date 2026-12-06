# Candidate stable islands in existing maps: connected clusters of starts undecided at t = 1000 (Steve, 2026-12-05:
# "look inside the existing data for unknown islands"). Reads the reason maps (reason_map.py), so nothing is recomputed.
#   python escape-engine/experiments/island_candidates.py <reason name> <m1,m2,m3> [min size, default 8]
# Clusters: 8-neighbour connected sets of code 4 (undecided at 1000, not rerun) or 7 (stable at 1e4).
# Per cluster: size, compactness (size / bounding-box area; a solid blob is near 0.8, a thin line near 0), centre (u, v),
# the triangle at the centre (sides opposite bodies 1, 2, 3, largest = 1; "collinear" if the two smaller add up to the
# largest within 1%), and its bounding box in the map's level coordinates.
# -> output/escape-engine/experiments/island_candidates-<reason name>.txt and a .csv of every cluster of at least min size.
import sys, os, math
import numpy as np

name, raw = sys.argv[1], [float(x) for x in sys.argv[2].split(",")]
minsize = int(sys.argv[3]) if len(sys.argv) > 3 else 8
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
z = np.load(os.path.join(root, "reasons", name + ".npz"))
code, a0, b0, L = z["code"], int(z["a0"]), int(z["b0"]), int(z["level"])
h = math.sqrt(2) / 2 ** L
M = [x * 3 / sum(raw) for x in raw]; m1, m2, m3 = M; mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)
def triangle(u, v):                # src/startmap.jl
    rho2 = u * u + v * v; phi = math.sqrt(max(0, 1 - rho2 / 4)); s1, s2, s3 = u * phi, v * phi, 1 - rho2 / 2
    Z1 = math.sqrt(max(1e-300, (1 + s1) / 2)); Z2 = (s2 - 1j * s3) / (2 * Z1)
    d = Z1 / math.sqrt(mu1); e = Z2 / math.sqrt(mu2); c = -(m3 / (m1 + m2 + m3)) * e
    q = [c + m2 / (m1 + m2) * d, c - m1 / (m1 + m2) * d, c + e]
    r = [abs(q[1] - q[2]), abs(q[0] - q[2]), abs(q[0] - q[1])]; mx = max(r); return [x / mx for x in r]
und = (code == 4) | (code == 7)
# core: undecided points whose four direct neighbours are undecided too; a line one or two points wide has none, a blob does.
# Clusters are ranked by their core size (2026-12-05: 8-neighbour clusters merge band-edge lines into large sprawls).
core = und.copy(); core[1:] &= und[:-1]; core[:-1] &= und[1:]; core[:, 1:] &= und[:, :-1]; core[:, :-1] &= und[:, 1:]
pts = set(zip(*map(lambda t: t.tolist(), np.nonzero(und)))); comps = []      # 8-neighbour flood fill
while pts:
    seed = pts.pop(); stack = [seed]; comp = [seed]
    while stack:
        y, x = stack.pop()
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                q = (y + dy, x + dx)
                if q in pts: pts.remove(q); stack.append(q); comp.append(q)
    comps.append(comp)
n = len(comps); comps.sort(key=lambda c: sum(core[q] for q in c), reverse=True)
rows = []
for comp in comps:
    if sum(core[q] for q in comp) < minsize: break
    ys = np.array([c[0] for c in comp]); xs = np.array([c[1] for c in comp])
    box = (ys.max() - ys.min() + 1) * (xs.max() - xs.min() + 1); sizes = {0: len(comp)}; k = 0; ncore = int(sum(core[q] for q in comp))
    u = (xs.mean() + a0) * h; v = (ys.mean() + b0) * h; r = triangle(u, v); s = sorted(r)
    col = abs(s[0] + s[1] - s[2]) < 0.01
    rows.append((ncore, int(sizes[k]), sizes[k] / box, u, v, r, col, xs.min() + a0, xs.max() + a0, ys.min() + b0, ys.max() + b0))
tot = int((code > 0).sum())
out = [f"{name}: masses {raw}, level {L}; {int(und.sum())} undecided of {tot} ({100 * und.sum() / tot:.2f}%) in {n} clusters; "
       f"{len(rows)} with a core of at least {minsize} points"]
out.append("  core   size  compact   u        v        sides r23 r13 r12   collinear   a range       b range")
for nc, s, c, u, v, r, col, ax, bx, ay, by in rows[:40]:
    out.append(f"  {nc:5d}  {s:5d}  {c:5.2f}  {u:+.4f}  {v:+.4f}  {r[0]:.3f} {r[1]:.3f} {r[2]:.3f}   {'yes' if col else '   '}   {ax}..{bx}   {ay}..{by}")
print("\n".join(out))
os.makedirs(os.path.join(root, "experiments"), exist_ok=True)
open(os.path.join(root, "experiments", f"island_candidates-{name}.txt"), "w", encoding="utf8").write("\n".join(out) + "\n")
with open(os.path.join(root, "experiments", f"island_candidates-{name}.csv"), "w", encoding="utf8") as f:
    f.write("core,size,compact,u,v,r23,r13,r12,collinear,a0,a1,b0,b1\n")
    for nc, s, c, u, v, r, col, ax, bx, ay, by in rows:
        f.write(f"{nc},{s},{c:.3f},{u:.6f},{v:.6f},{r[0]:.4f},{r[1]:.4f},{r[2]:.4f},{int(col)},{ax},{bx},{ay},{by}\n")
# The core points of the clusters listed, for the rerun test (rerun_names.jl): up to SAMPLE (environment, default 150)
# per cluster, chosen at random with a fixed seed, for the TOP (default 12) clusters.
# -> output/escape-engine/experiments/island_candidates-<reason name>-cores.txt: "cluster L a b" per line
rng = np.random.default_rng(20261205); SAMPLE = int(os.environ.get("SAMPLE", "150")); TOP = int(os.environ.get("TOP", "12"))
with open(os.path.join(root, "experiments", f"island_candidates-{name}-cores.txt"), "w", encoding="utf8") as f:
    for i, comp in enumerate(comps[:min(TOP, len(rows))]):
        cp = [q for q in comp if core[q]]
        for j in rng.permutation(len(cp))[:SAMPLE]:
            y, x = cp[j]; f.write(f"{i + 1} {L} {x + a0} {y + b0}\n")
