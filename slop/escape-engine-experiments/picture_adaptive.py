# Pictures of an adaptive run: the uniform base, with finer points where cells were split.
#   python escape-engine/experiments/picture_adaptive.py <base level> <target level> <run name> [crops]
#   reads output/escape-engine/runs/wedge-double.txt and output/escape-engine/runs/adaptive-<name>/
#   -> output/escape-engine/pictures/adaptive-<name>-full.png      one pixel per point of the target level
#      output/escape-engine/pictures/adaptive-<name>-depth.png     where the refinement went (base resolution)
#      output/escape-engine/pictures/adaptive-<name>-crop-<k>.png  the <crops> tiles with the most new points
# With a fifth argument `dots`: only adaptive-<name>-dots.png, where every computed point is one pixel at its own
# place and nothing is enlarged (unrefined regions become sparse dots instead of blocks), except that cells the
# rule finished with a colour are filled. With `dim`: only adaptive-<name>-dim.png, the usual picture with each
# block darkened by how coarse its sample is (verified cells and target-level samples at full brightness).
# Colour = decided (body 1 blue, 2 red-orange, 3 green); black = not decided; white = outside the wedge.
# Each pixel shows the finest computed point at or up-left of it, so an unrefined region looks like the base
# picture enlarged, and a refined region has full detail.
# Depth picture: dark grey = base cell not split; mid grey = split once; white = split twice or more;
# colour = a finished cell that the rule coloured (all corners resolved with one body).
import sys, os, math
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None

from palette import for_masses, masses_in, stretch_brightness

def read_points(path, maxlevel, sideways=None):
    L, A, B, C = [], [], [], []
    with open(path, encoding="utf8") as f:
        for line in f:
            if line.startswith("#"): continue
            c = line.split()
            if len(c) < 21: continue
            l = int(c[0])
            if l > maxlevel: continue
            L.append(l); A.append(int(c[1])); B.append(-int(c[2])); C.append(int(c[4]) if c[3] == "escaped" else 0)
            if sideways is not None: sideways.append(float(c[13]) if c[13] != "NaN" else float("inf"))
    return np.array(L), np.array(A), np.array(B), np.array(C, dtype=np.int8)

def main():
    base, target, name = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
    ncrops = int(sys.argv[4]) if len(sys.argv) > 4 else 4
    mode = sys.argv[5] if len(sys.argv) > 5 else ""
    dots = mode == "dots"; dim = mode == "dim"; stretchy = mode == "stretch"      # stretch: brightness from each point's own stretch (palette.py)            # dim: blocks kept, but darker the coarser the sample
    DIM = {0: 0.30, 1: 0.50, 2: 0.72}                      # brightness by levels short of the target (a visual choice only)
    dots_placeholder = None      # every computed point as one pixel at its own place, nothing enlarged
    here = os.path.dirname(os.path.abspath(__file__))
    runs = os.path.join(here, "..", "..", "output", "escape-engine", "runs")
    pics = os.path.join(here, "..", "..", "output", "escape-engine", "pictures"); os.makedirs(pics, exist_ok=True)
    adir = os.path.join(runs, f"adaptive-{name}")
    # PICTURE_BASE=<runner file under runs/>: another uniform base (e.g. masses-1-1-2/base.txt). If it has points
    # left of the centre (a < 0) the picture is the lower half disk, with the centre in the middle of the top edge.
    basefile = os.environ.get("PICTURE_BASE", "wedge-double.txt")
    global COL
    COL, _ = for_masses(masses_in(os.path.join(runs, basefile)))      # colours by mass rank: lightest blue, middle red-orange, heaviest green
    if os.environ.get("PICTURE_COLOURS", "") == "paper":              # the paper's rule (picture_paper_disc.py, zoom_picker.py):
        ms = masses_in(os.path.join(runs, basefile))                  # by (mass, body): blue, green, orange; equal masses:
        order = sorted(range(3), key=lambda i: (ms[i], i))            # body 1 blue, 2 green, 3 orange (Steve 2026-12-07:
        COL = COL.copy()                                              # the old wedge picture had green and orange flipped)
        for r, c in zip(order, [(0x2a, 0x78, 0xd6), (0x1b, 0xaf, 0x7a), (0xeb, 0x68, 0x34)]): COL[r + 1] = c
    Nb = 2 ** base
    side = [] if stretchy else None
    L, A, B, C = read_points(os.path.join(runs, basefile), base, side)
    XO = Nb if (A < 0).any() else 0                        # offset of the centre, in base-level points
    hb = Nb + 1 if XO else int(math.ceil(Nb * math.sqrt(3) / 2)) + 1
    # the base picture, one pixel per base point; -1 = outside the wedge
    Wb = Nb + XO
    grid = np.full((hb, Wb), -1, dtype=np.int8)
    s = 2 ** (base - L); x = A * s + XO; y = B * s
    ok = (x >= 0) & (x < Wb) & (y < hb)
    grid[y[ok], x[ok]] = C[ok]
    if stretchy:
        pg = np.full((hb, Wb), np.inf, dtype=np.float32)
        pg[y[ok], x[ok]] = (math.sqrt(2) / 2.0 ** L * np.array(side))[ok]
    k = 2 ** (target - base)
    full = np.repeat(np.repeat(grid, k, axis=0), k, axis=1)
    if dots:
        full = np.where(full >= 0, 0, -1).astype(np.int8)
        full[::k, ::k] = np.where(grid >= 0, grid, full[::k, ::k])
    new_count = np.zeros_like(full, dtype=bool)
    Pmap = np.repeat(np.repeat(pg, k, axis=0), k, axis=1) if stretchy else None
    lev = np.full(full.shape, base, dtype=np.int8) if dim else None
    for level in range(base + 1, target + 1):
        p = os.path.join(adir, f"level-{level}.txt")
        if not os.path.exists(p): continue
        side = [] if stretchy else None
        L, A, B, C = read_points(p, level, side)
        s = 2 ** (target - level)
        if stretchy: Pl = (math.sqrt(2) / 2.0 ** L * np.array(side)).astype(np.float32)
        for dy in range(1 if dots else s):
            for dx in range(1 if dots else s):
                yy = B * s + dy; xx = A * s + dx + XO * k
                ok = (yy < full.shape[0]) & (xx >= 0) & (xx < full.shape[1])
                full[yy[ok], xx[ok]] = C[ok]
                if dim: lev[yy[ok], xx[ok]] = level
                if stretchy: Pmap[yy[ok], xx[ok]] = Pl[ok]
        ok = (B * s < full.shape[0]) & (A * s + XO * k < full.shape[1]) & (A * s + XO * k >= 0)
        new_count[(B * s)[ok], (A * s + XO * k)[ok]] = True
        print(f"level {level}: {len(L)} points drawn")
    img = np.full(full.shape + (3,), 255, dtype=np.uint8)
    inside = full >= 0
    img[inside] = COL[full[inside]]
    if stretchy:
        bs = stretch_brightness(Pmap); del Pmap
        for level in range(base, target + 1):                 # cells the rule finished with a colour: full brightness
            p = os.path.join(adir, f"finished-{level}.txt")
            if not os.path.exists(p) or os.path.getsize(p) == 0: continue
            d = np.loadtxt(p, dtype=np.int64, ndmin=2); s = 2 ** (target - level)
            x0 = d[:, 0] * s + XO * k; y0 = -(d[:, 1] + 1) * s
            for dy in range(s):
                for dx in range(s):
                    yy = y0 + dy; xx = x0 + dx; ok = (yy >= 0) & (yy < full.shape[0]) & (xx >= 0) & (xx < full.shape[1])
                    bs[yy[ok], xx[ok]] = 1.0
        # PICTURE_GROUND=white (Steve, 2026-12-05, to try): not decided is white, and a decided point fades toward
        # white, not black, by the same curve. Written as adaptive-<name>-stretch-white.png.
        white = os.environ.get("PICTURE_GROUND", "") == "white"
        if white:
            bs[full == 0] = 0.0
            for c in range(3): img[..., c] = np.where(inside, 255.0 - (255.0 - img[..., c]) * bs, img[..., c]).astype(np.uint8)
        else:
            for c in range(3): img[..., c] = np.where(inside, img[..., c] * bs, img[..., c]).astype(np.uint8)
        out = f"adaptive-{name}-stretch{'-white' if white else ''}{'-paper' if os.environ.get('PICTURE_COLOURS', '') == 'paper' else ''}.png"
        Image.fromarray(img).save(os.path.join(pics, out)); print("stretch picture", out, img.shape[1], "x", img.shape[0]); return
    if dim:
        for level in range(base, target + 1):                 # verified cells are known inside: full brightness
            p = os.path.join(adir, f"finished-{level}.txt")
            if not os.path.exists(p) or os.path.getsize(p) == 0: continue
            d = np.loadtxt(p, dtype=np.int64, ndmin=2); s = 2 ** (target - level)
            x0 = d[:, 0] * s + XO * k; y0 = -(d[:, 1] + 1) * s
            for dy in range(s):
                for dx in range(s):
                    yy = y0 + dy; xx = x0 + dx; ok = (yy >= 0) & (yy < full.shape[0]) & (xx >= 0) & (xx < full.shape[1])
                    lev[yy[ok], xx[ok]] = target
        f = np.ones(full.shape, dtype=np.float32)
        for short, b in DIM.items(): f[lev == target - 3 + short] = b
        f[lev < target - 3] = DIM[0]
        img = (img.astype(np.float32) * np.where(inside, f, 1.0)[..., None]).astype(np.uint8)
        Image.fromarray(img).save(os.path.join(pics, f"adaptive-{name}-dim.png")); print("dim picture", img.shape[1], "x", img.shape[0]); return
    if dots:
        # cells the rule finished with a colour (all corners resolved, one body) are known inside: fill them
        for level in range(base, target + 1):
            p = os.path.join(adir, f"finished-{level}.txt")
            if not os.path.exists(p) or os.path.getsize(p) == 0: continue
            d = np.loadtxt(p, dtype=np.int64, ndmin=2); s = 2 ** (target - level)
            x0 = d[:, 0] * s + XO * k; y0 = -(d[:, 1] + 1) * s
            for dy in range(s):
                for dx in range(s):
                    yy = y0 + dy; xx = x0 + dx; ok = (yy >= 0) & (yy < full.shape[0]) & (xx >= 0) & (xx < full.shape[1])
                    full[yy[ok], xx[ok]] = np.where(full[yy[ok], xx[ok]] >= 0, d[ok, 2], -1)
        img = np.full(full.shape + (3,), 255, dtype=np.uint8); inside = full >= 0; img[inside] = COL[full[inside]]
        Image.fromarray(img).save(os.path.join(pics, f"adaptive-{name}-dots.png")); print("dots picture", img.shape[1], "x", img.shape[0]); return
    Image.fromarray(img).save(os.path.join(pics, f"adaptive-{name}-full.png"))
    print("full picture", img.shape[1], "x", img.shape[0])

    # where the refinement went, at base resolution
    depth = np.zeros((hb, Wb), dtype=np.int8)
    for level in range(base, target):
        p = os.path.join(adir, f"split-{level}.txt")
        if not os.path.exists(p): continue
        s = 2 ** (level - base)
        d = np.loadtxt(p, dtype=np.int64, ndmin=2)
        if d.size == 0: continue
        a = d[:, 0] // s + XO; b = (-d[:, 1] - 1) // s          # the base cell containing this cell (b negative: rows -b-1)
        ok = (a >= 0) & (a < Wb) & (b < hb) & (b >= 0)
        np.maximum.at(depth, (b[ok], a[ok]), level - base + 1)
    dimg = np.full((hb, Wb, 3), 255, dtype=np.uint8)
    shade = np.array([(40, 40, 40), (140, 140, 140), (255, 255, 255)], dtype=np.uint8)
    wedge = grid >= 0
    dimg[wedge] = shade[np.minimum(depth[wedge], 2)]
    p = os.path.join(adir, f"finished-{base}.txt")
    if os.path.exists(p) and os.path.getsize(p) > 0:
        d = np.loadtxt(p, dtype=np.int64, ndmin=2)
        a = d[:, 0] + XO; b = -d[:, 1] - 1
        ok = (a >= 0) & (a < Wb) & (b < hb) & (b >= 0)
        dimg[b[ok], a[ok]] = COL[d[ok, 2]]
    Image.fromarray(dimg).save(os.path.join(pics, f"adaptive-{name}-depth.png"))

    # crops: the tiles of 1024 x 1024 fine pixels with the most new points
    T = 1024
    ty, tx = full.shape[0] // T, full.shape[1] // T
    counts = new_count[:ty * T, :tx * T].reshape(ty, T, tx, T).sum(axis=(1, 3))
    order = np.dstack(np.unravel_index(np.argsort(-counts, axis=None), counts.shape))[0]
    for n, (r, c) in enumerate(order[:ncrops]):
        Image.fromarray(img[r * T:(r + 1) * T, c * T:(c + 1) * T]).save(os.path.join(pics, f"adaptive-{name}-crop-{n + 1}.png"))
        print(f"crop {n + 1}: fine pixels x {c * T}-{(c + 1) * T}, y {r * T}-{(r + 1) * T}, {int(counts[r, c])} new points")

main()
