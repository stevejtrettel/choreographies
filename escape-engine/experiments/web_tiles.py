# Tiles for a web viewer of an adaptive map: an image pyramid of small indexed pictures holding, per sample, which
# body escapes and a bucket of its stretch, so that the page colours them itself (and can change the brightness curve).
#   python escape-engine/experiments/web_tiles.py <base level> <target level> <run name> <output name> [tile, default 512]
#   reads output/escape-engine/runs/wedge-double.txt (or PICTURE_BASE) and runs/adaptive-<run name>/
#   -> output/escape-engine/web/<output name>/<variant>/<z>/<x>_<y>.png and sizes.txt
# Index stored at each pixel (one sample; unrefined cells are blocks of their sample, as in the pictures):
#     0            outside the map
#     1            sea: unresolved. A decided sample with P at or beyond P_DARK, or an uncertain or failed one.
#     2            black: not decided by the end time although its stretch stayed within the limit (the long-lived caps)
#     3 + 8(k-1) + j   body k = 1, 2, 3 escapes; j = 0..7 the bucket of P between P_FULL and P_DARK, even in log P
#                  (j = 0: P at most P_FULL, or inside a cell the rule finished with a colour)
# P = grid spacing of the sample's level x its sideways stretch (palette.py has the curve the pictures use).
# Variants, to measure what the sea costs:
#     all   the sea is not merged: an unresolved decided sample keeps its body (j = 7), uncertain ones are 1
#     sea   as described above (Steve, 2026-11-24: "I would compress the sea")
#     clean as sea, and at every zoom a sample that is not sea is kept only if at least 2 of its 8 neighbours are
#           not sea either: isolated black or resolved samples sprinkled in the sea are folded into it
# Each tile is also written as lossless WebP, to compare the two formats (sizes.txt lists both).
# Zoom z of the pyramid is lattice level z: every other sample of the level above, which are exactly the samples of
# the coarser lattice (the lattices are nested). Tiles that are all 0 are not written.
import sys, os, math, io
import numpy as np
from PIL import Image
from palette import P_FULL, P_DARK
Image.MAX_IMAGE_PIXELS = None
base, target, name, outname = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3], sys.argv[4]; T = int(sys.argv[5]) if len(sys.argv) > 5 else 512
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, "..", "..", "output", "escape-engine")
runs = os.path.join(root, "runs"); adir = os.path.join(runs, f"adaptive-{name}"); web = os.path.join(root, "web", outname)
Nb = 2 ** base; hb = int(math.ceil(Nb * math.sqrt(3) / 2)) + 1; k = 2 ** (target - base)

def read(path, maxlevel):
    L, A, B, C, P, K = [], [], [], [], [], []
    with open(path, encoding="utf8") as f:
        for line in f:
            if line.startswith("#"): continue
            c = line.split()
            if len(c) < 21: continue
            l = int(c[0])
            if l > maxlevel: continue
            esc = c[3] == "escaped"
            L.append(l); A.append(int(c[1])); B.append(-int(c[2])); C.append(int(c[4]) if esc else 0)
            P.append(float(c[13]) if (esc and c[13] != "NaN") else float("inf"))
            K.append(2 if c[3] == "undecided" else 1)                     # what a sample that did not escape is: black or sea
    L = np.array(L); return L, np.array(A), np.array(B), np.array(C, dtype=np.int8), (math.sqrt(2) / 2.0 ** L * np.array(P)), np.array(K, dtype=np.uint8)

def index(C, P, K, merge):
    t = np.clip((np.log10(np.maximum(P, 1e-30)) - math.log10(P_FULL)) / (math.log10(P_DARK) - math.log10(P_FULL)), 0.0, 1.0)
    j = np.minimum((t * 8).astype(np.int64), 7)
    idx = np.where(C > 0, 3 + 8 * (C.astype(np.int64) - 1) + j, K).astype(np.uint8)
    if merge: idx[(C > 0) & (t >= 1.0)] = 1
    return idx

def build(merge):
    full = np.zeros((hb * k, Nb * k), dtype=np.uint8)
    L, A, B, C, P, K = read(os.path.join(runs, os.environ.get("PICTURE_BASE", "wedge-double.txt")), base)
    s = 2 ** (base - L); x = A * s; y = B * s; ok = (x < Nb) & (y < hb)
    g = np.zeros((hb, Nb), dtype=np.uint8); g[y[ok], x[ok]] = index(C, P, K, merge)[ok]
    full[:] = np.repeat(np.repeat(g, k, axis=0), k, axis=1)
    for level in range(base + 1, target + 1):
        p = os.path.join(adir, f"level-{level}.txt")
        if not os.path.exists(p): continue
        L, A, B, C, P, K = read(p, level); idx = index(C, P, K, merge); s = 2 ** (target - level)
        for dy in range(s):
            for dx in range(s):
                yy = B * s + dy; xx = A * s + dx; ok = (yy < full.shape[0]) & (xx < full.shape[1])
                full[yy[ok], xx[ok]] = idx[ok]
    for level in range(base, target + 1):                                # cells finished with a colour: fully resolved inside
        p = os.path.join(adir, f"finished-{level}.txt")
        if not os.path.exists(p) or os.path.getsize(p) == 0: continue
        d = np.loadtxt(p, dtype=np.int64, ndmin=2); s = 2 ** (target - level); x0 = d[:, 0] * s; y0 = -(d[:, 1] + 1) * s
        val = (3 + 8 * (d[:, 2] - 1)).astype(np.uint8)
        for dy in range(s):
            for dx in range(s):
                yy = y0 + dy; xx = x0 + dx; ok = (yy >= 0) & (yy < full.shape[0]) & (xx < full.shape[1])
                full[yy[ok], xx[ok]] = np.where(full[yy[ok], xx[ok]] > 0, val[ok], 0)
    return full

lines = []
def cleaned(a):
    keep = a > 1; n = np.zeros(a.shape, dtype=np.int8)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dy == 0 and dx == 0: continue
            sh = np.zeros_like(keep); ys = slice(max(dy, 0), a.shape[0] + min(dy, 0)); yd = slice(max(-dy, 0), a.shape[0] + min(-dy, 0))
            xs = slice(max(dx, 0), a.shape[1] + min(dx, 0)); xd = slice(max(-dx, 0), a.shape[1] + min(-dx, 0))
            sh[yd, xd] = keep[ys, xs]; n += sh
    out = a.copy(); out[keep & (n < 2)] = 1; return out

variants = [v for v in (("all", False), ("sea", True), ("clean", True)) if v[0] in os.environ.get("WEB_VARIANTS", "all,sea,clean").split(",")]
for variant, merge in variants:
    full = build(merge); total = {}; ntiles = {}; wtotal = {}
    for z in range(target, base - 4, -1):
        a = full[::2 ** (target - z), ::2 ** (target - z)]; d = os.path.join(web, variant, str(z)); os.makedirs(d, exist_ok=True); total[z] = 0; ntiles[z] = 0; wtotal[z] = 0
        if variant == "clean": a = cleaned(a)
        for ty in range(0, a.shape[0], T):
            for tx in range(0, a.shape[1], T):
                t = a[ty:ty + T, tx:tx + T]
                if not t.any(): continue
                buf = io.BytesIO(); Image.fromarray(t, mode="L").save(buf, format="PNG", optimize=True)
                open(os.path.join(d, f"{tx // T}_{ty // T}.png"), "wb").write(buf.getvalue()); total[z] += buf.tell(); ntiles[z] += 1
                wb = io.BytesIO(); Image.fromarray(t, mode="L").save(wb, format="WEBP", lossless=True, quality=100, method=6)
                open(os.path.join(d, f"{tx // T}_{ty // T}.webp"), "wb").write(wb.getvalue()); wtotal[z] += wb.tell()
    share = {v: float((full == v).mean()) for v in (1, 2)}; inside = float((full > 0).mean())
    lines.append(f"{variant}: sea {100 * share[1] / inside:.1f}% of the map, black {100 * share[2] / inside:.1f}%; " +
                 "  ".join(f"z{z}: {ntiles[z]} tiles {total[z] / 1e6:.2f} MB" for z in sorted(total)) + f"  | PNG: all levels {sum(total.values()) / 1e6:.2f} MB, deepest alone {total[target] / 1e6:.2f} MB | WebP lossless: all levels {sum(wtotal.values()) / 1e6:.2f} MB, deepest alone {wtotal[target] / 1e6:.2f} MB")
    print(lines[-1]); del full
os.makedirs(web, exist_ok=True); open(os.path.join(web, "sizes.txt"), "a", encoding="utf8").write("\n".join(lines) + "\n")
