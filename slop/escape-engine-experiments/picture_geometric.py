# A map computed on the mass-weighted shape sphere, redrawn on the geometric shape sphere.
#   python escape-engine/experiments/picture_geometric.py <m1,m2,m3> <runner file under runs/> <level> <output name> [pixels across, default 2048]
#   -> output/escape-engine/pictures/<output name>.png : left, the disk as computed; right, the geometric disk
# Geometric disk: the Lambert equal-area picture of the shape sphere built as if the masses were equal, so the
# centre is the equilateral triangle and a point is the same triangle whatever the masses. For each of its pixels
# the triangle is formed, then that triangle's point on the mass-weighted sphere for the true masses (the formulas
# of src/startmap.jl, inverted), and the nearest computed lattice point is shown. No start is recomputed.
# If the file has only the lower half disk (m1 = m2), the upper half is filled by the mirror: (u, -v) with bodies
# 1 and 2 exchanged. White rings mark the equilateral triangle and the three binary collisions (on the rim).
import sys, os, math, cmath, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from palette import COL
raw = [float(x) for x in sys.argv[1].split(",")]; M = [x * 3 / sum(raw) for x in raw]
path, L, out = sys.argv[2], int(sys.argv[3]), sys.argv[4]; S = int(sys.argv[5]) if len(sys.argv) > 5 else 2048
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
m1, m2, m3 = M; mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)

def geometric_triangle(U, V):
    "bodies 1, 2, 3 of the triangle at the geometric disk point (arrays): the start map with equal masses"
    rho2 = U * U + V * V; phi = np.sqrt(np.maximum(0.0, 1 - rho2 / 4)); s1, s2, s3 = U * phi, V * phi, 1 - rho2 / 2
    Z1 = np.sqrt((1 + s1) / 2); Z2 = (s2 - 1j * s3) / (2 * Z1)
    d = Z1 / math.sqrt(0.5); e = Z2 / math.sqrt(2 / 3)
    return d / 2 + 0j, -d / 2 + 0j, e
def weighted_point(q1, q2, q3):
    "the mass-weighted disk point (u, v) of a triangle, for the true masses"
    Z1 = math.sqrt(mu1) * (q1 - q2); Z2 = math.sqrt(mu2) * (q3 - (m1 * q1 + m2 * q2) / (m1 + m2))
    I = np.abs(Z1) ** 2 + np.abs(Z2) ** 2; rot = np.conj(Z1) / np.abs(Z1)
    Z1 = np.abs(Z1) / np.sqrt(I); Z2 = Z2 * rot / np.sqrt(I)
    s1 = 2 * Z1 ** 2 - 1; w = 2 * Z1 * Z2; s2 = w.real; s3 = -w.imag
    phi = np.sqrt(np.maximum(1e-300, (1 + s3) / 2))
    return s1 / phi, s2 / phi
def weighted_triangle(u, v):
    "the start map itself, for the true masses (scalars)"
    rho2 = u * u + v * v; phi = math.sqrt(1 - rho2 / 4); s1, s2, s3 = u * phi, v * phi, 1 - rho2 / 2
    Z1 = math.sqrt((1 + s1) / 2); Z2 = complex(s2, -s3) / (2 * Z1)
    d = Z1 / math.sqrt(mu1); e = Z2 / math.sqrt(mu2); c = -(m3 / (m1 + m2 + m3)) * e
    return c + m2 / (m1 + m2) * d, c - m1 / (m1 + m2) * d, c + e
# check: the triangle at the mapped point has the same shape as the geometric triangle
random.seed(2); worst = 0.0
shape = lambda q: sorted([abs(q[0] - q[1]), abs(q[0] - q[2]), abs(q[1] - q[2])])
for _ in range(2000):
    r = math.sqrt(random.random()) * 1.41; t = random.random() * 2 * math.pi
    g = geometric_triangle(np.array(r * math.cos(t)), np.array(r * math.sin(t))); g = [complex(z) for z in g]
    u, v = weighted_point(*[np.array(z) for z in g]); wq = weighted_triangle(float(u), float(v))
    a = [abs(g[0] - g[1]), abs(g[0] - g[2]), abs(g[1] - g[2])]; b = [abs(wq[0] - wq[1]), abs(wq[0] - wq[2]), abs(wq[1] - wq[2])]
    worst = max(worst, max(abs(a[i] / a[0] - b[i] / b[0]) for i in range(3)))
print(f"check on 2,000 random points: side ratios of the geometric triangle and of the start map's triangle at the mapped point differ by at most {worst:.1e}")
assert worst < 1e-9

N = 2 ** L; grid = np.full((2 * N + 1, 2 * N + 1), -1, dtype=np.int8)        # [b + N, a + N]
for line in open(os.path.join(root, "runs", path), encoding="utf8"):
    if line.startswith("#"): continue
    c = line.split()
    if len(c) < 21 or int(c[0]) > L: continue
    s = 2 ** (L - int(c[0])); grid[int(c[2]) * s + N, int(c[1]) * s + N] = int(c[4]) if c[3] == "escaped" else 0
half = not (grid[N + 1:, :] >= 0).any()
swap = np.array([0, 2, 1, 3], dtype=np.int8)
def look(u, v):
    a = np.rint(u / math.sqrt(2) * N).astype(np.int64); b = np.rint(v / math.sqrt(2) * N).astype(np.int64)
    ok = (np.abs(a) <= N) & (np.abs(b) <= N)
    if half:
        up = b > 0; k = np.where(ok, grid[np.clip(np.where(up, -b, b), -N, N) + N, np.clip(a, -N, N) + N], -1)
        return np.where(up & (k >= 0), swap[np.maximum(k, 0)], k)
    return np.where(ok, grid[np.clip(b, -N, N) + N, np.clip(a, -N, N) + N], -1)
X, Y = np.meshgrid((np.arange(S) + 0.5) / S * 2 * math.sqrt(2) - math.sqrt(2), math.sqrt(2) - (np.arange(S) + 0.5) / S * 2 * math.sqrt(2))
inside = X * X + Y * Y < 2
def render(k):
    img = np.full((S, S, 3), 255, dtype=np.uint8); m = inside & (k >= 0); img[m] = COL[k[m]]; return Image.fromarray(img)
left = render(look(X, Y))
u, v = weighted_point(*geometric_triangle(np.where(inside, X, 0.0), np.where(inside, Y, 0.0)))
right = render(look(u, v))
def mark(img, u, v):
    d = ImageDraw.Draw(img); x = (u + math.sqrt(2)) / (2 * math.sqrt(2)) * S; y = (math.sqrt(2) - v) / (2 * math.sqrt(2)) * S
    d.ellipse([x - 9, y - 9, x + 9, y + 9], outline=(255, 255, 255), width=3); d.ellipse([x - 11, y - 11, x + 11, y + 11], outline=(0, 0, 0), width=1)
special = [(0.0, 0.0)] + [(1.4135 * math.cos(math.radians(t)), 1.4135 * math.sin(math.radians(t))) for t in (60, 180, -60)]      # equilateral; collisions 1-3, 1-2, 2-3
for U, V in special:
    mark(right, U, V); uu, vv = weighted_point(*geometric_triangle(np.array(U), np.array(V))); mark(left, float(uu), float(vv))
try: font = ImageFont.truetype("arial.ttf", 30)
except Exception: font = ImageFont.load_default()
sheet = Image.new("RGB", (2 * S + 40, S + 60), (255, 255, 255)); d = ImageDraw.Draw(sheet)
sheet.paste(left, (0, 60)); sheet.paste(right, (S + 40, 60))
d.text((8, 12), f"masses ({sys.argv[1]}): as computed (mass-weighted shape sphere)", fill=(0, 0, 0), font=font)
d.text((S + 48, 12), "same data on the geometric shape sphere (centre = equilateral)", fill=(0, 0, 0), font=font)
sheet.save(os.path.join(root, "pictures", out + ".png")); print(sheet.size, "lower half mirrored" if half else "whole disk")
