# Look for stable islands in a uniform map, from the run's own results only (no prior knowledge of where they are).
#   python escape-engine/experiments/stable_search.py <runner file under runs/> <level> <name> [threshold, default 1e4]
#   -> output/escape-engine/experiments/stable_search-<name>.txt
#      output/escape-engine/pictures/stable_search-<name>.png
# Idea: a start on a stable (quasi-periodic) orbit never escapes and its stretch grows only polynomially, so it ends
# :undecided at the end time with a small largest stretch; a chaotic start that has not escaped passes the stretch
# limit (1e10) and ends :uncertain. So "undecided with largest stretch below a threshold" is the candidate for stable.
# The threshold is a choice: the histogram printed first shows whether the undecided split into two groups.
# Clusters: 4-neighbour connected sets of candidate lattice points; for each, its size, centre (u, v), and the
# triangle at the centre (side lengths, largest = 1, opposite which body).
# Picture: one block per lattice point. Escaped: the body's colour by mass rank (palette.for_masses). Candidate
# stable: black. Undecided with larger stretch: mid grey. Uncertain or failed: white. Outside the disk: light grey.
import sys, os, math
import numpy as np
from PIL import Image
from palette import for_masses, masses_in

path, L, name = sys.argv[1], int(sys.argv[2]), sys.argv[3]
T = float(sys.argv[4]) if len(sys.argv) > 4 else 1e4
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
full = os.path.join(root, "runs", path)
raw = masses_in(full); M = [x * 3 / sum(raw) for x in raw]
COL, _ = for_masses(raw)
N = 2 ** L
out_k = np.full((2 * N + 1, 2 * N + 1), -2, dtype=np.int8)        # -2 outside/no data, -1 uncertain/failed, 0 undecided, 1-3 body
big = np.full((2 * N + 1, 2 * N + 1), np.nan)                     # largest stretch
tend = np.full((2 * N + 1, 2 * N + 1), np.nan)
counts = {}
for line in open(full, encoding="utf8"):
    if line.startswith("#"): continue
    c = line.split()
    if len(c) < 21 or int(c[0]) > L: continue
    s = 2 ** (L - int(c[0])); a = int(c[1]) * s; b = int(c[2]) * s
    o = c[3]; counts[o] = counts.get(o, 0) + 1
    out_k[b + N, a + N] = int(c[4]) if o == "escaped" else 0 if o == "undecided" else -1
    big[b + N, a + N] = float(c[14]); tend[b + N, a + N] = float(c[5])
log = []
def say(s=""): print(s, flush=True); log.append(s)
tot = sum(counts.values())
say(f"{path}, level {L}: masses {raw} (scaled {', '.join(f'{m:.4f}' for m in M)}); {tot} starts")
say("  " + ", ".join(f"{k} {v} ({100 * v / tot:.1f}%)" for k, v in sorted(counts.items())))
und = out_k == 0
say("largest stretch of the undecided starts, by decade (log10):")
lb = np.log10(big[und]); edges = np.arange(0, 11)
h, _ = np.histogram(np.clip(lb, 0, 10.99), bins=np.arange(0, 12))
for e, n in zip(range(11), h): say(f"  1e{e:<2d} to 1e{e + 1:<2d}: {n:7d} {'#' * int(60 * n / max(1, h.max()))}")
esc = out_k > 0
if esc.any():
    say(f"for comparison, escaped starts: median largest stretch 1e{np.median(np.log10(big[esc])):.1f}")

cand = und & (big < T)
say(f"candidate stable (undecided, largest stretch < {T:.0e}): {int(cand.sum())} starts")
# connected clusters
lab = np.zeros(cand.shape, dtype=np.int32); n = 0; sizes = []
for (i, j) in zip(*np.nonzero(cand)):
    if lab[i, j]: continue
    n += 1; stack = [(i, j)]; lab[i, j] = n; pts = []
    while stack:
        y, x = stack.pop(); pts.append((y, x))
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            yy, xx = y + dy, x + dx
            if 0 <= yy < cand.shape[0] and 0 <= xx < cand.shape[1] and cand[yy, xx] and not lab[yy, xx]:
                lab[yy, xx] = n; stack.append((yy, xx))
    sizes.append((len(pts), n, pts))
sizes.sort(reverse=True)
m1, m2, m3 = M; mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)
def triangle(u, v):                # src/startmap.jl, as picture_paper_disc.py
    rho2 = u * u + v * v; phi = math.sqrt(max(0, 1 - rho2 / 4)); s1, s2, s3 = u * phi, v * phi, 1 - rho2 / 2
    Z1 = math.sqrt(max(1e-300, (1 + s1) / 2)); Z2 = (s2 - 1j * s3) / (2 * Z1)
    d = Z1 / math.sqrt(mu1); e = Z2 / math.sqrt(mu2); c = -(m3 / (m1 + m2 + m3)) * e
    return [c + m2 / (m1 + m2) * d, c - m1 / (m1 + m2) * d, c + e]
h = math.sqrt(2) / N
say(f"clusters: {len(sizes)}; the largest 12 (size in lattice points, share of the disk, centre (u, v), "
    f"sides r23 r13 r12 with largest = 1, median largest stretch):")
disk = int((out_k > -2).sum())
for size, k, pts in sizes[:12]:
    ys = np.array([p[0] for p in pts]); xs = np.array([p[1] for p in pts])
    u = (xs.mean() - N) * h; v = (ys.mean() - N) * h
    q = triangle(u, v); r = [abs(q[1] - q[2]), abs(q[0] - q[2]), abs(q[0] - q[1])]; mx = max(r)
    say(f"  {size:6d}  {100 * size / disk:5.2f}%  ({u:+.4f}, {v:+.4f})  sides {r[0] / mx:.3f} {r[1] / mx:.3f} {r[2] / mx:.3f}  "
        f"stretch 1e{np.median(np.log10(big[ys, xs])):.1f}  a {xs.min() - N}..{xs.max() - N}, b {ys.min() - N}..{ys.max() - N}")

# picture: row 0 = top = v largest
img = np.full(out_k.shape + (3,), 225, dtype=np.uint8)
for k in (1, 2, 3): img[out_k == k] = COL[k]
img[out_k == -1] = 255
img[und & ~cand] = 128
img[cand] = 0
img = img[::-1]
s = max(1, 1024 // (2 * N + 1))
img = np.repeat(np.repeat(img, s, axis=0), s, axis=1)
os.makedirs(os.path.join(root, "pictures"), exist_ok=True); os.makedirs(os.path.join(root, "experiments"), exist_ok=True)
Image.fromarray(img).save(os.path.join(root, "pictures", f"stable_search-{name}.png"))
open(os.path.join(root, "experiments", f"stable_search-{name}.txt"), "w", encoding="utf8").write("\n".join(log) + "\n")
say(f"picture stable_search-{name}.png {img.shape[1]} x {img.shape[0]}")
