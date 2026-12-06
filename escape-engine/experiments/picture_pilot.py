# Pilot comparison (2026-12-06): one level-13 tile cropped from reasons/2-3-4-patch-A-13 (each lattice point drawn
# 4 x 4) beside the same tile computed uniformly at level 15 (one pixel per point), escapes in the paper colours
# faded by stretch, stable black; at level 15 (no 1e4 rerun) "undecided at 1000" is drawn dark grey (island + sticky).
#   python picture_pilot.py <level-15 reason name> <level-13 a0> <b0> <out name>
import sys, os
import numpy as np
from PIL import Image
from palette import stretch_brightness
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
name15, A0, B0, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
COL = np.zeros((4, 3), np.float32)   # 2:3:4: body 1 (mass 2) lightest blue, body 2 (3) green, body 3 (4) orange
COL[1], COL[2], COL[3] = (0x2a, 0x78, 0xd6), (0x1b, 0xaf, 0x7a), (0xeb, 0x68, 0x34)
def draw(z, sl=None):
    code, body, P = z["code"], z["body"], z["P"]
    if sl: code, body, P = code[sl], body[sl], P[sl]
    esc = body > 0
    bs = np.where(esc, stretch_brightness(np.where(np.isfinite(P), P, 1e30)), 0.0)
    img = np.full(code.shape + (3,), 255.0, np.float32)
    img[esc] = 255 - (255 - COL[body[esc]]) * bs[esc][:, None]
    img[(code == 7) | (code == 9)] = 0; img[code == 4] = 70; img[code == 0] = 235
    return img[::-1]
z13 = np.load(os.path.join(root, "reasons", "2-3-4-patch-A-13.npz"))
a0, b0 = int(z13["a0"]), int(z13["b0"])
left = draw(z13, (slice(B0 - b0, B0 - b0 + 65), slice(A0 - a0, A0 - a0 + 65)))
left = np.repeat(np.repeat(left, 4, 0), 4, 1)[:257, :257]
right = draw(np.load(os.path.join(root, "reasons", name15 + ".npz")))
gap = np.full((257, 12, 3), 255.0)
both = np.concatenate([left, gap, right], 1)
both = np.repeat(np.repeat(both, 2, 0), 2, 1)
Image.fromarray(both.round().clip(0, 255).astype(np.uint8)).save(os.path.join(root, "pictures", out + ".png"))
