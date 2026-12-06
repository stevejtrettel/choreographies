# A window picture drawn from a reason map (reason_map.py), on a white ground, one pixel per lattice point.
#   python escape-engine/experiments/picture_reasons.py <reason name> <m1,m2,m3> [scale, default 3]
# -> output/escape-engine/pictures/<name>-paper.png   escapes in the paper's colours (by mass rank: lightest blue
#        #2a78d6, second green #1baf7a, heaviest orange #eb6834), faded toward white by palette.stretch_brightness of P;
#        stable (undecided at 1e4, or a skipped island interior) black; everything else white
#    output/escape-engine/pictures/<name>-tint.png    the same, with chaotic points tinted by the untrusted free-run body
#        (25% of the colour; Steve, 2026-12-05: a colour for every pixel, chaos still reading as white)
import sys, os
import numpy as np
from PIL import Image
from palette import stretch_brightness
name, raw = sys.argv[1], [float(x) for x in sys.argv[2].split(",")]; S = int(sys.argv[3]) if len(sys.argv) > 3 else 3
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "output", "escape-engine")
z = np.load(os.path.join(root, "reasons", name + ".npz")); code, body, P, bf = z["code"], z["body"], z["P"], z["body_free"]
order = sorted(range(3), key=lambda i: (raw[i], i))
COL = np.zeros((4, 3), np.float32)
for rank, rgb in zip(order, [(0x2a, 0x78, 0xd6), (0x1b, 0xaf, 0x7a), (0xeb, 0x68, 0x34)]): COL[rank + 1] = rgb
esc = body > 0
bs = np.where(esc, stretch_brightness(np.where(np.isfinite(P), P, 1e30)), 0.0)
img = np.full(code.shape + (3,), 255.0, np.float32)
img[esc] = 255 - (255 - COL[body[esc]]) * bs[esc][:, None]
stable = (code == 7) | (code == 9); img[stable] = 0
img[code == 0] = 235
def save(a, suffix):
    a = np.repeat(np.repeat(a[::-1], S, 0), S, 1)
    Image.fromarray(a.round().clip(0, 255).astype(np.uint8)).save(os.path.join(root, "pictures", f"{name}-{suffix}.png"))
save(img, "paper")
ch = ((code == 3) | (code == 6)) & (bf > 0)
img[ch] = 255 - (255 - COL[bf[ch]]) * 0.25
save(img, "tint")
print(f"{name}: {int(esc.sum())} escaped, {int(stable.sum())} stable, {int(ch.sum())} chaotic tinted")
