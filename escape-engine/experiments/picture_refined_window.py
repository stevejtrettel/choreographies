# A refined window drawn from a reason map at the finest level (reason_map.py over a uniform base file plus an
# adaptive run's level files): each pixel shows its own point if computed, else the finest computed point at or
# up-left of it (base points every 2^k pixels). Paper colours by mass rank, faded by stretch; stable black;
# "undecided at 1000, not rerun" dark grey. (2026-12-06 island pilot.)
#   python picture_refined_window.py <reason name> <m1,m2,m3> <base step in pixels (power of 2)>
import sys, os
import numpy as np
from PIL import Image
from palette import stretch_brightness
name, raw, step = sys.argv[1], [float(x) for x in sys.argv[2].split(",")], int(sys.argv[3])
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
z = np.load(os.path.join(root, "reasons", name + ".npz")); code, body, P = z["code"].copy(), z["body"].copy(), z["P"].copy()
a0, b0 = int(z["a0"]), int(z["b0"])
order = sorted(range(3), key=lambda i: (raw[i], i)); COL = np.zeros((4, 3), np.float32)
for rank, rgb in zip(order, [(0x2a, 0x78, 0xd6), (0x1b, 0xaf, 0x7a), (0xeb, 0x68, 0x34)]): COL[rank + 1] = rgb
H, W = code.shape; B, A = np.mgrid[0:H, 0:W]
s = 2
while s <= step:      # fill gaps from the next coarser lattice (coordinates relative to a multiple-of-step origin)
    gap = code == 0
    if (a0 % step) or (b0 % step): sys.exit("window origin must be a multiple of the base step")
    bb, aa = (B[gap] // s) * s, (A[gap] // s) * s
    code[gap], body[gap], P[gap] = code[bb, aa], body[bb, aa], P[bb, aa]
    s *= 2
esc = body > 0
bs = np.where(esc, stretch_brightness(np.where(np.isfinite(P), P, 1e30)), 0.0)
img = np.full(code.shape + (3,), 255.0, np.float32)
img[esc] = 255 - (255 - COL[body[esc]]) * bs[esc][:, None]
img[(code == 7) | (code == 9)] = 0; img[code == 4] = 70; img[code == 0] = 235
Image.fromarray(img[::-1].round().clip(0, 255).astype(np.uint8)).save(os.path.join(root, "pictures", name + "-refined.png"))
