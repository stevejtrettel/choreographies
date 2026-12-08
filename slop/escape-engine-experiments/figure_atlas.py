# One figure per mass ratio: the whole disk, with the Agekyan-Anosova copies it needs above and below it.
#   python escape-engine/experiments/figure_atlas.py <m1,m2,m3> <runner file under runs/> <level> <output name>
#   -> output/escape-engine/pictures/<output name>.png
# The disk (the mass-weighted shape sphere as computed, see the brief) is cut into six pieces: in each, one pair of
# bodies is the pair farthest apart and the third body is nearer one of them. Three pieces lie in the upper half
# and three in the lower. Each piece is an Agekyan-Anosova domain D: the far pair at (-1/2, 0) and (1/2, 0), the
# third body at (x, y), x >= 0 (nearer the right-hand end), y >= 0, (x + 1/2)^2 + y^2 <= 1.
# How many copies are different: all masses different, six (three drawn above the disk, three below, each under
# or over its piece); m1 = m2, three (the lower ones; the upper ones are the same with bodies 1 and 2 exchanged);
# all equal, one (drawn under the lower middle piece, whose copy is not a mirror image of it).
# Only a fundamental part of the disk is computed (wedge, lower half or all of it). Everywhere else the colour comes
# from the symmetries of the masses: the bodies are relabelled by a permutation that leaves the masses unchanged
# until the triangle falls in the computed part, and the escaping body is relabelled back. The mirror image of a
# triangle has the same escaper. Each pixel shows the nearest computed lattice point. No start is recomputed.
import sys, os, math, itertools
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from palette import for_masses
raw = [float(x) for x in sys.argv[1].split(",")]; M = [x * 3 / sum(raw) for x in raw]
path, L, out = sys.argv[2], int(sys.argv[3]), sys.argv[4]
COL, BODY = for_masses(raw)                              # colours by mass rank: lightest blue, middle green, heaviest orange (the paper)
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
m1, m2, m3 = M; mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)
PERMS = [p for p in itertools.permutations(range(3)) if all(raw[p[i]] == raw[i] for i in range(3))]     # identity first
print(f"masses {raw}: {len(PERMS)} relabelling(s) leave them unchanged")

def start_triangle(u, v):
    rho2 = u * u + v * v; phi = np.sqrt(np.maximum(0, 1 - rho2 / 4)); s1, s2, s3 = u * phi, v * phi, 1 - rho2 / 2
    Z1 = np.sqrt(np.maximum(1e-300, (1 + s1) / 2)); Z2 = (s2 - 1j * s3) / (2 * Z1)
    d = Z1 / math.sqrt(mu1); e = Z2 / math.sqrt(mu2); c = -(m3 / (m1 + m2 + m3)) * e
    return [c + m2 / (m1 + m2) * d, c - m1 / (m1 + m2) * d, c + e]

def weighted_point(q1, q2, q3):
    Z1 = math.sqrt(mu1) * (q1 - q2); Z2 = math.sqrt(mu2) * (q3 - (m1 * q1 + m2 * q2) / (m1 + m2))
    I = np.abs(Z1) ** 2 + np.abs(Z2) ** 2; rot = np.conj(Z1) / np.maximum(np.abs(Z1), 1e-300)
    Z1 = np.abs(Z1) / np.sqrt(I); Z2 = Z2 * rot / np.sqrt(I)
    s1 = 2 * Z1 ** 2 - 1; w = 2 * Z1 * Z2; s2 = w.real; s3 = np.abs(w.imag)
    phi = np.sqrt(np.maximum(1e-300, (1 + s3) / 2)); return s1 / phi, s2 / phi

N = 2 ** L; grid = np.full((2 * N + 1, 2 * N + 1), -1, dtype=np.int8)                 # [b + N, a + N]
for line in open(os.path.join(root, "runs", path), encoding="utf8"):
    if line.startswith("#"): continue
    c = line.split()
    if len(c) < 21 or int(c[0]) > L: continue
    s = 2 ** (L - int(c[0])); grid[int(c[2]) * s + N, int(c[1]) * s + N] = int(c[4]) if c[3] == "escaped" else 0
print(f"{int((grid >= 0).sum())} computed points at level {L}")

def colour_of(q):
    "the escaping body (0 = not decided, -1 = no data) for arrays of triangles q = [q1, q2, q3]"
    res = np.full(q[0].shape, -1, dtype=np.int8)
    for near in (0, 1):                                   # first the lattice point itself, then its neighbours (points on the symmetry lines are not starts)
        for p in PERMS:
            todo = res < 0
            if not todo.any(): return res
            u, v = weighted_point(q[p[0]][todo], q[p[1]][todo], q[p[2]][todo])
            a = np.rint(u / math.sqrt(2) * N).astype(np.int64); b = np.rint(v / math.sqrt(2) * N).astype(np.int64)
            best = np.full(a.shape, -1, dtype=np.int8)
            for db, da in (((0, 0),) if near == 0 else ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1))):
                k = grid[np.clip(b + db, -N, N) + N, np.clip(a + da, -N, N) + N]; best = np.where(best < 0, k, best)
            back = np.array([0, p[0] + 1, p[1] + 1, p[2] + 1], dtype=np.int8)      # canonical body i is original body p[i]
            sub = np.where(best >= 0, back[np.maximum(best, 0)], -1).astype(np.int8)
            res[todo] = sub
    return res

def render(k, inside):
    img = np.full(k.shape + (3,), 255, dtype=np.uint8); m = inside & (k >= 0); img[m] = COL[k[m]]; return img

# the disk
S = 1800
X, Y = np.meshgrid((np.arange(S) + 0.5) / S * 2 * math.sqrt(2) - math.sqrt(2), math.sqrt(2) - (np.arange(S) + 0.5) / S * 2 * math.sqrt(2))
inside = X * X + Y * Y < 1.9999
q = start_triangle(np.where(inside, X, 0.0), np.where(inside, Y, -0.5))
disk = render(colour_of(q), inside)
# its six pieces: (left end, right end, inside) = (far body 1, far body 2 which the inside body is nearer, inside body)
r = {(0, 1): np.abs(q[0] - q[1]), (0, 2): np.abs(q[0] - q[2]), (1, 2): np.abs(q[1] - q[2])}
dist = lambda i, j: r[(min(i, j), max(i, j))]
piece = np.zeros(X.shape, dtype=np.int8); ROLES = {}
for n, (l, rr, t) in enumerate(itertools.permutations(range(3)), start=1):
    far = (dist(l, rr) >= dist(l, t)) & (dist(l, rr) >= dist(rr, t)); piece[far & (dist(t, rr) < dist(t, l)) & inside & (piece == 0)] = n; ROLES[n] = (l + 1, rr + 1, t + 1)
edge = np.zeros(piece.shape, dtype=bool); edge[:, 1:] |= piece[:, 1:] != piece[:, :-1]; edge[1:, :] |= piece[1:, :] != piece[:-1, :]
thick = edge.copy()
for dy in (-1, 0, 1):
    for dx in (-1, 0, 1): thick |= np.roll(np.roll(edge, dy, axis=0), dx, axis=1)
disk[thick & inside & (piece > 0)] = (255, 255, 255)
cent = {n: (X[piece == n].mean(), Y[piece == n].mean()) for n in ROLES if (piece == n).any()}
upper = sorted([n for n in cent if cent[n][1] > 0], key=lambda n: cent[n][0]); lower = sorted([n for n in cent if cent[n][1] <= 0], key=lambda n: cent[n][0])
assert len(upper) == 3 and len(lower) == 3, (upper, lower)
if len(PERMS) == 1: shown = {"top": upper, "bottom": lower}
elif len(PERMS) == 2: shown = {"top": [], "bottom": lower}
else: shown = {"top": [], "bottom": [None, lower[1], None]}
names = {}
for n in [x for x in shown["top"] + shown["bottom"] if x]: names[n] = "ABCDEF"[len(names)]

try: font = ImageFont.truetype("arial.ttf", 22); big = ImageFont.truetype("arialbd.ttf", 64)
except Exception: font = big = ImageFont.load_default()
def letter(draw, x, y, name): draw.text((x, y), name, fill=(255, 255, 255), font=big, anchor="mm", stroke_width=5, stroke_fill=(0, 0, 0))
def legend(draw, cx, cy, roles, scale=1.3):
    l, rr, t = roles; P = {l: (cx - 50 * scale, cy + 14 * scale), rr: (cx + 50 * scale, cy + 14 * scale), t: (cx + 20 * scale, cy - 20 * scale)}
    draw.line([P[l], P[rr], P[t], P[l]], fill=(90, 90, 90), width=3)
    for body, (px, py) in P.items():
        R = round(11 * scale * math.sqrt(raw[body - 1] / min(raw)) * 0.8)
        draw.ellipse([px - R, py - R, px + R, py + R], fill=BODY[body], outline=(0, 0, 0)); draw.text((px, py), str(body), fill=(255, 255, 255), font=font, anchor="mm")

# the copies
GAP = 36                                                 # white space between neighbouring copies
K = 2 * ((S + 80 - 2 * 20 - 2 * GAP) // 3 - 1)            # as large as fits three in a row, almost touching
Wd, Hd = K // 2 + 1, int(K * math.sqrt(3) / 2) + 1
Xd, Yd = np.meshgrid(np.arange(Wd) / K, (Hd - 1 - np.arange(Hd)) / K); ind = (Xd + 0.5) ** 2 + Yd ** 2 <= 1
def copy_of(roles):
    l, rr, t = roles; qq = [None, None, None]; qq[l - 1] = np.full(Xd.shape, -0.5 + 0j); qq[rr - 1] = np.full(Xd.shape, 0.5 + 0j); qq[t - 1] = Xd + 1j * Yd
    return Image.fromarray(render(colour_of(qq), ind))
lg = 110; row = lg + Hd + 30; top_h = row if shown["top"] else 0; W = S + 80
sheet = Image.new("RGB", (W, top_h + S + row + 20), (255, 255, 255)); d = ImageDraw.Draw(sheet)
dimg = Image.fromarray(disk); dd = ImageDraw.Draw(dimg)
for n, name in names.items():
    ys, xs = np.where(piece == n); cy, cx = ys.mean(), xs.mean(); i = np.argmin((ys - cy) ** 2 + (xs - cx) ** 2); letter(dd, xs[i], ys[i], name)
sheet.paste(dimg, (40, top_h))
cols = [20 + Wd / 2 + i * (Wd + GAP) for i in range(3)]
for which, y0 in (("top", 0), ("bottom", top_h + S + 30)):
    for col, n in zip(cols, shown[which]):
        if not n: continue
        im = copy_of(ROLES[n]); x0 = int(col - Wd / 2); sheet.paste(im, (x0, y0 + lg))
        legend(d, x0 + Wd * 0.62, y0 + 55, ROLES[n], 1.6); letter(d, x0 + Wd * 0.36, y0 + lg + Hd * 0.62, names[n])
sheet.save(os.path.join(root, "pictures", out + ".png")); print(sheet.size, {names[n]: ROLES[n] for n in names})
