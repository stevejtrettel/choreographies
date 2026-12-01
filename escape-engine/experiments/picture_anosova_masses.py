# A map at unequal masses redrawn on the Agekyan-Anosova domain D: one copy of D for each assignment of roles.
#   python escape-engine/experiments/picture_anosova_masses.py <m1,m2,m3> <runner file under runs/> <level> <output name> [pixels per unit, default 1400]
#   -> output/escape-engine/pictures/<output name>.png
# D: two bodies at (-1/2, 0) and (1/2, 0), which are the pair farthest apart, and the third at (x, y), x >= 0,
# y >= 0, (x + 1/2)^2 + y^2 <= 1 (so it is nearer the right-hand body). With equal masses every assignment of the
# three bodies to the roles (left, right, inside) gives the same picture; with unequal masses there are six, and
# three when m1 = m2 (exchanging bodies 1 and 2 pairs them up). Each panel is one assignment.
# For each pixel the triangle is formed, then its point on the mass-weighted disk the data was computed on (the
# formulas of src/startmap.jl, inverted; the mirror image is used when needed, which leaves the escaper unchanged),
# and the nearest computed lattice point is shown. No start is recomputed.
import sys, os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from palette import COL, BODY
raw = [float(x) for x in sys.argv[1].split(",")]; M = [x * 3 / sum(raw) for x in raw]
plain = "plain" in sys.argv; sys.argv = [a for a in sys.argv if a != "plain"]      # plain: no words, only the small drawings of the roles
path, L, out = sys.argv[2], int(sys.argv[3]), sys.argv[4]; K = int(sys.argv[5]) if len(sys.argv) > 5 else 1400
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
m1, m2, m3 = M; mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)

def weighted_point(q1, q2, q3):
    "the mass-weighted disk point (u, v) of a triangle (its mirror image if it is in the other hemisphere)"
    Z1 = math.sqrt(mu1) * (q1 - q2); Z2 = math.sqrt(mu2) * (q3 - (m1 * q1 + m2 * q2) / (m1 + m2))
    I = np.abs(Z1) ** 2 + np.abs(Z2) ** 2; rot = np.conj(Z1) / np.maximum(np.abs(Z1), 1e-300)      # bodies 1 and 2 at the same place: the rim point s1 = -1
    Z1 = np.abs(Z1) / np.sqrt(I); Z2 = Z2 * rot / np.sqrt(I)
    s1 = 2 * Z1 ** 2 - 1; w = 2 * Z1 * Z2; s2 = w.real; s3 = np.abs(w.imag)
    phi = np.sqrt(np.maximum(1e-300, (1 + s3) / 2))
    return s1 / phi, s2 / phi
def weighted_triangle(u, v):
    rho2 = u * u + v * v; phi = math.sqrt(1 - rho2 / 4); s1, s2, s3 = u * phi, v * phi, 1 - rho2 / 2
    Z1 = math.sqrt((1 + s1) / 2); Z2 = complex(s2, -s3) / (2 * Z1)
    d = Z1 / math.sqrt(mu1); e = Z2 / math.sqrt(mu2); c = -(m3 / (m1 + m2 + m3)) * e
    return c + m2 / (m1 + m2) * d, c - m1 / (m1 + m2) * d, c + e
random.seed(3); worst = 0.0                     # check: the start map's triangle at the mapped point has the same side lengths, body by body
for _ in range(2000):
    q = [complex(random.uniform(-1, 1), random.uniform(-1, 1)) for _ in range(3)]
    u, v = weighted_point(*[np.array(z) for z in q]); t = weighted_triangle(float(u), float(v))
    a = [abs(q[0] - q[1]), abs(q[0] - q[2]), abs(q[1] - q[2])]; b = [abs(t[0] - t[1]), abs(t[0] - t[2]), abs(t[1] - t[2])]
    worst = max(worst, max(abs(a[i] / a[0] - b[i] / b[0]) / (a[i] / a[0]) for i in range(3)))
print(f"check on 2,000 random triangles: side ratios at the mapped point differ by at most {worst:.1e} (relative)")
assert worst < 1e-8

N = 2 ** L; grid = np.full((2 * N + 1, 2 * N + 1), -1, dtype=np.int8)
for line in open(os.path.join(root, "runs", path), encoding="utf8"):
    if line.startswith("#"): continue
    c = line.split()
    if len(c) < 21 or int(c[0]) > L: continue
    s = 2 ** (L - int(c[0])); grid[int(c[2]) * s + N, int(c[1]) * s + N] = int(c[4]) if c[3] == "escaped" else 0
half = not (grid[N + 1:, :] >= 0).any(); swap = np.array([0, 2, 1, 3], dtype=np.int8)
def look(u, v):
    a = np.clip(np.rint(u / math.sqrt(2) * N).astype(np.int64), -N, N); b = np.clip(np.rint(v / math.sqrt(2) * N).astype(np.int64), -N, N)
    if half:
        up = b > 0; k = grid[np.where(up, -b, b) + N, a + N]
        return np.where(up & (k >= 0), swap[np.maximum(k, 0)], k)
    return grid[b + N, a + N]

Wd, Hd = K // 2 + 1, int(K * math.sqrt(3) / 2) + 1
X, Y = np.meshgrid(np.arange(Wd) / K, (Hd - 1 - np.arange(Hd)) / K); inside = (X + 0.5) ** 2 + Y ** 2 <= 1
T = (X + 1j * Y).astype(np.complex128); Lp = np.full_like(T, -0.5); Rp = np.full_like(T, 0.5)
# for m1 = m2 the three assignments chosen are the ones that lie in the computed lower half disk (body 3 nearer body 2 there),
# so the panels show the same colours as the half disk; their twins under exchanging 1 and 2 are not drawn
# and they are drawn in the order their pieces lie in the half disk, left to right
roles = [(3, 1, 2), (1, 3, 2), (1, 2, 3)] if m1 == m2 else [(1, 2, 3), (2, 1, 3), (1, 3, 2), (3, 1, 2), (2, 3, 1), (3, 2, 1)]     # (left, right, inside)
try: font = ImageFont.truetype("arial.ttf", 24); small = ImageFont.truetype("arial.ttf", 18)
except Exception: font = small = ImageFont.load_default()
pad = 30; top = 130; sheet = Image.new("RGB", (len(roles) * (Wd + pad) + pad, Hd + top + 20), (255, 255, 255)); d = ImageDraw.Draw(sheet)
plain or d.text((pad, 10), f"masses ({sys.argv[1]}): the Agekyan-Anosova domain, one copy for each assignment of roles", fill=(0, 0, 0), font=font)
for n, (l, r, t) in enumerate(roles):
    q = [None, None, None]; q[l - 1] = Lp; q[r - 1] = Rp; q[t - 1] = T
    u, v = weighted_point(*q); k = look(u, v)
    if half: print(f"panel {n + 1} {(l, r, t)}: share of its points taken from the mirror image {100 * float((v[inside] > 1e-9).mean()):.2f}%")
    img = np.full((Hd, Wd, 3), 255, dtype=np.uint8); m = inside & (k >= 0); img[m] = COL[k[m]]
    x0 = pad + n * (Wd + pad); sheet.paste(Image.fromarray(img), (x0, top))
    cx, cy = x0 + 90, 90                                   # the roles, as a small drawing: ends on the line, third above
    P = {l: (cx - 50, cy), r: (cx + 50, cy), t: (cx + 18, cy - 34)}
    d.line([P[l], P[r], P[t], P[l]], fill=(90, 90, 90), width=2)
    for body, (px, py) in P.items():
        R = round(11 * math.sqrt(raw[body - 1] / min(raw)))            # a heavier body is drawn larger
        d.ellipse([px - R, py - R, px + R, py + R], fill=BODY[body], outline=(0, 0, 0)); d.text((px, py), str(body), fill=(255, 255, 255), font=small, anchor="mm")
    plain or d.text((cx + 80, cy - 30), f"masses {raw[l-1]:g}, {raw[r-1]:g} at the ends", fill=(0, 0, 0), font=small)
    plain or d.text((cx + 80, cy - 6), f"mass {raw[t-1]:g} inside", fill=(0, 0, 0), font=small)
sheet.save(os.path.join(root, "pictures", out + ".png")); print(sheet.size, len(roles), "panels")
