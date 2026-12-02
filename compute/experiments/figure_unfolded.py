# Masses with m1 = m2: the computed half disk and its Agekyan-Anosova pieces, laid out so that nothing is mirrored
# between the two. Letters on the pieces; above each drawing below, the small picture of where the bodies are.
#   python escape-engine/experiments/figure_unfolded.py <m1,m2,m3> <runner file under runs/> <level> <output name>
#   -> output/escape-engine/pictures/<output name>.png
# Top: the lower half disk as computed, drawn mirrored left to right (u increasing to the left), cut into its three
# pieces. Bottom, in the same left-to-right order: the piece with the two equal bodies at the ends (half an arch,
# the third body nearer the right end), then one whole arch for the heavy body and a light body at the ends, whose
# left and right halves are the other two pieces. Neighbouring pieces of the disk are mirror images of each other
# across the line they share, which is why the two with the same ends join into one arch.
# Arch: ends at (-1/2, 0) and (1/2, 0), the third body at (x, y), y >= 0, (|x| + 1/2)^2 + y^2 <= 1.
# The script checks that the map of every piece to its place below preserves handedness once the top is mirrored.
import sys, os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from palette import COL, BODY
raw = [float(x) for x in sys.argv[1].split(",")]; M = [x * 3 / sum(raw) for x in raw]
path, L, out = sys.argv[2], int(sys.argv[3]), sys.argv[4]
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
m1, m2, m3 = M; assert m1 == m2; mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)

def start_triangle(u, v):
    rho2 = u * u + v * v; phi = np.sqrt(np.maximum(0, 1 - rho2 / 4)); s1, s2, s3 = u * phi, v * phi, 1 - rho2 / 2
    Z1 = np.sqrt(np.maximum(1e-300, (1 + s1) / 2)); Z2 = (s2 - 1j * s3) / (2 * Z1)
    d = Z1 / math.sqrt(mu1); e = Z2 / math.sqrt(mu2); c = -(m3 / (m1 + m2 + m3)) * e
    return c + m2 / (m1 + m2) * d, c - m1 / (m1 + m2) * d, c + e

def weighted_point(q1, q2, q3):
    Z1 = math.sqrt(mu1) * (q1 - q2); Z2 = math.sqrt(mu2) * (q3 - (m1 * q1 + m2 * q2) / (m1 + m2))
    I = np.abs(Z1) ** 2 + np.abs(Z2) ** 2; rot = np.conj(Z1) / np.maximum(np.abs(Z1), 1e-300)
    Z1 = np.abs(Z1) / np.sqrt(I); Z2 = Z2 * rot / np.sqrt(I)
    s1 = 2 * Z1 ** 2 - 1; w = 2 * Z1 * Z2; s2 = w.real; s3 = np.abs(w.imag)
    phi = np.sqrt(np.maximum(1e-300, (1 + s3) / 2)); return s1 / phi, s2 / phi

ARCH = (3, 1, 2); HALF = (1, 2, 3)                       # (left end, right end, inside)

def place(u, v):
    "which drawing a disk point goes to, and where: (half or arch, x, y)"
    q = [complex(z) for z in start_triangle(np.array(u), np.array(v))]
    r12, r13, r23 = abs(q[0] - q[1]), abs(q[0] - q[2]), abs(q[1] - q[2])
    l, r, t = HALF if (r12 >= r13 and r12 >= r23) else ARCH
    w = (q[t - 1] - (q[l - 1] + q[r - 1]) / 2) / (q[r - 1] - q[l - 1])
    return ("half" if (l, r, t) == HALF else "arch"), w.real, abs(w.imag)

# handedness: the top is drawn with picture x = -u and picture y (up) = v; below, x and y
random.seed(7); h = 1e-6; bad = 0; n = 0
for _ in range(3000):
    r = math.sqrt(random.random()) * 1.38; th = -random.random() * math.pi; u, v = r * math.cos(th), r * math.sin(th)
    k, x, y = place(u, v)
    nb = [place(u + a, v + b) for a, b in ((h, 0), (-h, 0), (0, h), (0, -h))]
    if any(p[0] != k for p in nb) or any((p[1] > 0) != (x > 0) for p in nb): continue
    dxu = (nb[0][1] - nb[1][1]) / (2 * h); dyu = (nb[0][2] - nb[1][2]) / (2 * h); dxv = (nb[2][1] - nb[3][1]) / (2 * h); dyv = (nb[2][2] - nb[3][2]) / (2 * h)
    n += 1; bad += (-(dxu * dyv - dxv * dyu)) <= 0
print(f"handedness check: {n} points, {bad} where the drawing below would be a mirror image of the mirrored top")
assert bad == 0

N = 2 ** L; grid = np.full((N + 1, 2 * N + 1), -1, dtype=np.int8)                 # rows: -b ; columns: a + N
for line in open(os.path.join(root, "runs", path), encoding="utf8"):
    if line.startswith("#"): continue
    c = line.split()
    if len(c) < 21 or int(c[0]) > L: continue
    s = 2 ** (L - int(c[0])); grid[-int(c[2]) * s, int(c[1]) * s + N] = int(c[4]) if c[3] == "escaped" else 0

def look(u, v):
    a = np.clip(np.rint(u / math.sqrt(2) * N).astype(np.int64), -N, N); b = np.clip(np.rint(v / math.sqrt(2) * N).astype(np.int64), -N, N)
    assert not (b > 0).any(), "a point outside the computed half would be needed"
    return grid[-b, a + N]

try: font = ImageFont.truetype("arial.ttf", 26); big = ImageFont.truetype("arialbd.ttf", 72)
except Exception: font = big = ImageFont.load_default()
def letter(draw, x, y, name): draw.text((x, y), name, fill=(255, 255, 255), font=big, anchor="mm", stroke_width=5, stroke_fill=(0, 0, 0))

def legend(draw, cx, cy, roles, side, scale=1.5):
    l, r, t = roles; P = {l: (cx - 50 * scale, cy + 14 * scale), r: (cx + 50 * scale, cy + 14 * scale), t: (cx + side * 20 * scale, cy - 20 * scale)}
    draw.rounded_rectangle([cx - 78 * scale, cy - 50 * scale, cx + 78 * scale, cy + 42 * scale], radius=12, fill=(255, 255, 255), outline=(0, 0, 0), width=2)
    draw.line([P[l], P[r], P[t], P[l]], fill=(90, 90, 90), width=3)
    for body, (px, py) in P.items():
        R = round(11 * scale * math.sqrt(raw[body - 1] / min(raw)) * 0.8)
        draw.ellipse([px - R, py - R, px + R, py + R], fill=BODY[body], outline=(0, 0, 0)); draw.text((px, py), str(body), fill=(255, 255, 255), font=font, anchor="mm")

# top: the half disk, mirrored left to right, with the cuts between pieces
A_, B_ = np.meshgrid(np.arange(-N, N + 1), -np.arange(0, N + 1)); u = A_ * math.sqrt(2) / N; v = B_ * math.sqrt(2) / N; ok = u * u + v * v < 2
q1, q2, q3 = start_triangle(u, v); r12, r13, r23 = np.abs(q1 - q2), np.abs(q1 - q3), np.abs(q2 - q3)
# 3: the equal bodies at the ends; 1: inside body nearer the light end; 2: inside body nearer the heavy end
piece = np.where((r12 >= r13) & (r12 >= r23), 3, np.where(r12 <= r23, 1, 2)).astype(np.int8)
img = np.full(grid.shape + (3,), 255, dtype=np.uint8); m = ok & (grid >= 0); img[m] = COL[grid[m]]
edge = np.zeros(piece.shape, dtype=bool); edge[:, 1:] |= piece[:, 1:] != piece[:, :-1]; edge[1:, :] |= piece[1:, :] != piece[:-1, :]
thick = edge.copy()
for dy in (-1, 0, 1):
    for dx in (-1, 0, 1): thick |= np.roll(np.roll(edge, dy, axis=0), dx, axis=1)
img[thick & ok] = (255, 255, 255)
top = Image.fromarray(np.ascontiguousarray(img[:, ::-1])); dt = ImageDraw.Draw(top)
for k, name in ((3, "A"), (2, "B"), (1, "C")):                      # lettered left to right as drawn
    ys, xs = np.where((piece == k) & ok); cy, cx = ys.mean(), xs.mean(); i = np.argmin((ys - cy) ** 2 + (xs - cx) ** 2)
    letter(dt, top.width - 1 - xs[i], ys[i], name)

# bottom: half an arch for the equal ends, a whole arch for the unequal ends
K = 1300; Hd = int(K * math.sqrt(3) / 2) + 1

def domain(roles, xmin):
    Wd = int(round((0.5 - xmin) * K)) + 1
    X, Y = np.meshgrid(xmin + np.arange(Wd) / K, (Hd - 1 - np.arange(Hd)) / K); inside = (np.abs(X) + 0.5) ** 2 + Y ** 2 <= 1
    l, r, t = roles; q = [None, None, None]; q[l - 1] = np.full(X.shape, -0.5 + 0j); q[r - 1] = np.full(X.shape, 0.5 + 0j); q[t - 1] = X + 1j * Y
    uu, vv = weighted_point(*q); k = look(np.where(inside, uu, 0.0), np.where(inside, vv, -1.0))
    im = np.full((Hd, Wd, 3), 255, dtype=np.uint8); mm = inside & (k >= 0); im[mm] = COL[k[mm]]; return Image.fromarray(im)

half = domain(HALF, 0.0); arch = domain(ARCH, -0.5)
gap = 110; lg = 150; bw = half.width + gap + arch.width; W = max(top.width, bw); x0 = (W - bw) // 2
sheet = Image.new("RGB", (W, top.height + 60 + lg + Hd + 20), (255, 255, 255)); sheet.paste(top, ((W - top.width) // 2, 0))
y0 = top.height + 60 + lg; sheet.paste(half, (x0, y0)); sheet.paste(arch, (x0 + half.width + gap, y0)); ds = ImageDraw.Draw(sheet)
legend(ds, x0 + half.width * 0.45, y0 - 75, HALF, 1)
letter(ds, x0 + half.width * 0.36, y0 + Hd * 0.62, "A"); letter(ds, x0 + half.width + gap + arch.width * 0.27, y0 + Hd * 0.62, "B"); letter(ds, x0 + half.width + gap + arch.width * 0.73, y0 + Hd * 0.62, "C")
legend(ds, x0 + half.width + gap + arch.width * 0.27, y0 - 75, ARCH, -1); legend(ds, x0 + half.width + gap + arch.width * 0.73, y0 - 75, ARCH, 1)
sheet.save(os.path.join(root, "pictures", out + ".png")); print(sheet.size)
