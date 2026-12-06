# The equal-mass wedge redrawn on the Agekyan-Anosova domain D.
#   python escape-engine/experiments/picture_anosova.py [wedge picture under pictures/] [pixels per unit, default 3000]
#   -> output/escape-engine/pictures/anosova-D.png
# D: the two bodies farthest apart at (-1/2, 0) and (1/2, 0), the third at (x, y) with x >= 0, y >= 0,
# (x + 1/2)^2 + y^2 <= 1. In the wedge the farthest pair is bodies 1 and 2 and body 3 is nearer body 2, so
# body 1 sits at (-1/2, 0), body 2 at (1/2, 0), body 3 at (x, y) (mirrored to y > 0).
# The map (equal masses): with s the point of the shape sphere,
#     x = -(√3/2) s2 / (1 + s1),   y = (√3/2) s3 / (1 + s1)
# i.e. stereographic projection from the collision point of bodies 1 and 2 (s1 = -1), scaled by √3/2, while the
# wedge is the Lambert equal-area projection from the equilateral point (s3 = 1):  (s1, s2) = (u, v) √(1 - ρ²/4),
# s3 = 1 - ρ²/2. The formula is checked below against triangles built by the start map's own formulas.
import sys, os, math, random
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine", "pictures")
src = sys.argv[1] if len(sys.argv) > 1 else "adaptive-wedge14f-dim.png"; K = int(sys.argv[2]) if len(sys.argv) > 2 else 3000
outname = sys.argv[3] if len(sys.argv) > 3 else "anosova-D"      # third argument: the name of the picture written

def triangle(u, v):
    rho2 = u * u + v * v; phi = math.sqrt(1 - rho2 / 4); s1, s2, s3 = u * phi, v * phi, 1 - rho2 / 2
    Z1 = math.sqrt((1 + s1) / 2); Z2 = complex(s2, -s3) / (2 * Z1)
    dd = Z1 / math.sqrt(0.5); e = Z2 / math.sqrt(2 / 3); c = -e / 3
    return (c + dd / 2, c - dd / 2, c + e), (s1, s2, s3)
random.seed(1); worst = 0.0; inD = True
for _ in range(2000):
    r = math.sqrt(random.random()) * math.sqrt(2) * 0.999; th = -random.random() * math.pi / 3
    (q1, q2, q3), (s1, s2, s3) = triangle(r * math.cos(th), r * math.sin(th))
    w = (q3 - (q1 + q2) / 2) / (q1 - q2)                   # body 3 in the frame where 1 is at +1/2 and 2 at -1/2
    x, y = -w.real, abs(w.imag)                            # turn it round: body 2 at +1/2, body 3 above the line
    worst = max(worst, abs(x + math.sqrt(3) / 2 * s2 / (1 + s1)), abs(y - math.sqrt(3) / 2 * s3 / (1 + s1)))
    inD &= x >= -1e-12 and y >= -1e-12 and (x + 0.5) ** 2 + y ** 2 <= 1 + 1e-12
print(f"check on 2,000 random wedge points: formula against the triangle itself, largest difference {worst:.1e}; all inside D: {inD}")
assert worst < 1e-12 and inD

img = np.asarray(Image.open(os.path.join(root, src)).convert("RGB"))
if len(sys.argv) > 4 and sys.argv[4] == "half":                 # fourth argument `half`: average the wedge picture down by two first,
    h2, w2 = img.shape[0] // 2 * 2, img.shape[1] // 2 * 2       # so the projection adds no sampling patterns of its own
    img = img[:h2, :w2].reshape(h2 // 2, 2, w2 // 2, 2, 3).astype(np.float32).mean(axis=(1, 3)).round().astype(np.uint8)
Wf = img.shape[1]
Wd, Hd = K // 2 + 1, int(K * math.sqrt(3) / 2) + 1
X, Y = np.meshgrid(np.arange(Wd) / K, (Hd - 1 - np.arange(Hd)) / K)          # y up
inside = (X + 0.5) ** 2 + Y ** 2 <= 1
Xs, Ys = X * 2 / math.sqrt(3), Y * 2 / math.sqrt(3); r2 = Xs ** 2 + Ys ** 2
s1 = (1 - r2) / (1 + r2); s2 = -2 * Xs / (1 + r2); s3 = 2 * Ys / (1 + r2)
k = np.sqrt(2 / (1 + s3)); u = s1 * k; v = s2 * k
px = np.clip(np.rint(u / math.sqrt(2) * Wf).astype(np.int64), 0, img.shape[1] - 1)
py = np.clip(np.rint(-v / math.sqrt(2) * Wf).astype(np.int64), 0, img.shape[0] - 1)
out = np.full((Hd, Wd, 3), 255, dtype=np.uint8); out[inside] = img[py[inside], px[inside]]
Image.fromarray(out).save(os.path.join(root, outname + ".png")); print("picture", Wd, "x", Hd)
