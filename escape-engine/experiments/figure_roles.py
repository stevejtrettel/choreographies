# For masses with m1 = m2: the computed lower half disk cut into its three Agekyan-Anosova pieces, beside the three
# copies of the domain D (picture_anosova_masses.py must have been run for the same masses and output name).
#   python escape-engine/experiments/figure_roles.py <m1,m2,m3> <runner file under runs/> <level> <anosova picture name> <output name>
#   -> output/escape-engine/pictures/<output name>.png
# Pieces, left to right in the half disk: A = a light body is inside and nearer the other light body; B = a light
# body is inside and nearer the heavy body; C = the two equal bodies are the pair farthest apart (the heavy one inside). The pieces are found from the side lengths of the start map's triangle at each point.
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from palette import COL, BODY
plain = "plain" in sys.argv; sys.argv = [a for a in sys.argv if a != "plain"]      # plain: no words or letters; each piece carries the small drawing of its roles
raw = [float(x) for x in sys.argv[1].split(",")]; M = [x * 3 / sum(raw) for x in raw]
path, L, dname, out = sys.argv[2], int(sys.argv[3]), sys.argv[4], sys.argv[5]
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
m1, m2, m3 = M; assert m1 == m2; mu1 = m1 * m2 / (m1 + m2); mu2 = m3 * (m1 + m2) / (m1 + m2 + m3)
N = 2 ** L; grid = np.full((N + 1, 2 * N + 1), -1, dtype=np.int8)                 # rows: -b = 0..N ; columns: a + N
for line in open(os.path.join(root, "runs", path), encoding="utf8"):
    if line.startswith("#"): continue
    c = line.split()
    if len(c) < 21 or int(c[0]) > L: continue
    s = 2 ** (L - int(c[0])); grid[-int(c[2]) * s, int(c[1]) * s + N] = int(c[4]) if c[3] == "escaped" else 0
A_, B_ = np.meshgrid(np.arange(-N, N + 1), -np.arange(0, N + 1)); u = A_ * math.sqrt(2) / N; v = B_ * math.sqrt(2) / N
rho2 = u * u + v * v; ok = rho2 < 2
phi = np.sqrt(np.maximum(0, 1 - rho2 / 4)); s1, s2, s3 = u * phi, v * phi, 1 - rho2 / 2
Z1 = np.sqrt(np.maximum(1e-300, (1 + s1) / 2)); Z2 = (s2 - 1j * s3) / (2 * Z1)
d = Z1 / math.sqrt(mu1); e = Z2 / math.sqrt(mu2); cc = -(m3 / (m1 + m2 + m3)) * e
q1 = cc + m2 / (m1 + m2) * d; q2 = cc - m1 / (m1 + m2) * d; q3 = cc + e
r12, r13, r23 = np.abs(q1 - q2), np.abs(q1 - q3), np.abs(q2 - q3)
piece = np.zeros(u.shape, dtype=np.int8)                                         # 1 = A, 2 = B, 3 = C, left to right in the half disk
piece[(r12 >= r13) & (r12 >= r23)] = 3
far13 = (r13 > r12) & (r13 >= r23); far23 = (r23 > r12) & (r23 > r13)             # then the inside body is 2, resp. 1 (both light)
piece[far13] = np.where(r12[far13] <= r23[far13], 1, 2)                           # inside body 2: nearer body 1 (light) -> B, nearer body 3 (heavy) -> C
piece[far23] = np.where(r12[far23] <= r13[far23], 1, 2)
img = np.full(grid.shape + (3,), 255, dtype=np.uint8); m = ok & (grid >= 0); img[m] = COL[grid[m]]
edge = np.zeros(piece.shape, dtype=bool)
edge[:, 1:] |= piece[:, 1:] != piece[:, :-1]; edge[1:, :] |= piece[1:, :] != piece[:-1, :]
for sh in ((0, 1), (1, 0), (0, -1), (-1, 0)): edge |= np.roll(edge, sh, axis=(0, 1)) & False
thick = edge.copy()
for dy in (-1, 0, 1):
    for dx in (-1, 0, 1): thick |= np.roll(np.roll(edge, dy, axis=0), dx, axis=1)
img[thick & ok] = (255, 255, 255)
half = Image.fromarray(img)
try: big = ImageFont.truetype("arialbd.ttf", 64); font = ImageFont.truetype("arial.ttf", 26)
except Exception: big = font = ImageFont.load_default()
dr = ImageDraw.Draw(half)
ROLES = {1: (3, 1, 2), 2: (1, 3, 2), 3: (1, 2, 3)}                                # piece -> (left end, right end, inside), as in picture_anosova_masses.py
def legend(draw, cx, cy, roles, scale=1.6):
    l, r, t = roles; P = {l: (cx - 50 * scale, cy + 14 * scale), r: (cx + 50 * scale, cy + 14 * scale), t: (cx + 18 * scale, cy - 20 * scale)}
    box = [cx - 78 * scale, cy - 50 * scale, cx + 78 * scale, cy + 42 * scale]
    draw.rounded_rectangle(box, radius=12, fill=(255, 255, 255), outline=(0, 0, 0), width=2)
    draw.line([P[l], P[r], P[t], P[l]], fill=(90, 90, 90), width=3)
    for body, (px, py) in P.items():
        R = round(11 * scale * math.sqrt(raw[body - 1] / min(raw)) * 0.8)
        draw.ellipse([px - R, py - R, px + R, py + R], fill=BODY[body], outline=(0, 0, 0)); draw.text((px, py), str(body), fill=(255, 255, 255), font=font, anchor="mm")
for k, name in ((1, "A"), (2, "B"), (3, "C")):
    ys, xs = np.where((piece == k) & ok)
    # a point well inside the piece: the member farthest from the piece's edge, roughly (centroid snapped into the piece)
    cy, cx = ys.mean(), xs.mean(); i = np.argmin((ys - cy) ** 2 + (xs - cx) ** 2)
    if plain: legend(dr, xs[i], ys[i], ROLES[k])
    else: dr.text((xs[i], ys[i]), name, fill=(255, 255, 255), font=big, anchor="mm", stroke_width=4, stroke_fill=(0, 0, 0))
    print(name, f"{100 * ((piece == k) & ok).sum() / ok.sum():.1f}% of the half disk")
D = Image.open(os.path.join(root, "pictures", dname + ".png")); scale = half.width / D.width; D = D.resize((half.width, round(D.height * scale)), Image.LANCZOS)
dd = ImageDraw.Draw(D); n = 3
for k, name in enumerate("ABC"):
    plain or dd.text((half.width * (k + 0.18) / n, D.height * 0.62), name, fill=(255, 255, 255), font=big, anchor="mm", stroke_width=4, stroke_fill=(0, 0, 0))
sheet = Image.new("RGB", (half.width, 60 + half.height + 30 + D.height), (255, 255, 255)); ds = ImageDraw.Draw(sheet)
(plain or "notitle" in os.environ.get("FIGURE_OPTIONS", "")) or ds.text((8, 14), f"masses ({sys.argv[1]}): the lower half disk as computed, cut into the three pieces that are the three copies below", fill=(0, 0, 0), font=font)
sheet.paste(half, (0, 60)); sheet.paste(D, (0, 60 + half.height + 30))
sheet.save(os.path.join(root, "pictures", out + ".png")); print(sheet.size)
