# Pictures of a labelled window (the output of itinerary.jl), one pixel per lattice point, enlarged if small.
#   python escape-engine/experiments/picture_labels.py <name>
#   reads output/escape-engine/experiments/itinerary-<name>.txt
#   -> output/escape-engine/pictures/labels-<name>-body.png    colour = escaping body, black = not decided
#      output/escape-engine/pictures/labels-<name>-shape.png   colour = the label's sequence of pairs and escaper
#                                                               (counts ignored); black = not decided
#      output/escape-engine/pictures/labels-<name>-count.png   colour cycles with the largest count in the label
#                                                               (one colour step per 2 syzygies); black = not decided
import sys, os, re, colorsys, hashlib
import numpy as np
from PIL import Image
name = sys.argv[1]
here = os.path.dirname(os.path.abspath(__file__))
rows = [l.split() for l in open(os.path.join(here, "..", "..", "output", "escape-engine", "experiments", f"itinerary-{name}.txt"), encoding="utf8")]
A = np.array([int(r[1]) for r in rows]); B = np.array([-int(r[2]) for r in rows])
a0, b0 = A.min(), B.min(); W, H = A.max() - a0 + 1, B.max() - b0 + 1
BODY = {1: (230, 159, 0), 2: (0, 114, 178), 3: (0, 158, 115)}
def shape_colour(label):
    h = int(hashlib.md5(re.sub(r"x\d+", "", label).encode()).hexdigest()[:6], 16)
    r, g, b = colorsys.hsv_to_rgb((h % 360) / 360.0, 0.55 + 0.4 * ((h >> 9) % 100) / 100.0, 0.6 + 0.4 * ((h >> 16) % 100) / 100.0)
    return (int(255 * r), int(255 * g), int(255 * b))
def count_colour(label):
    counts = [int(x) for x in re.findall(r"x(\d+)", label)]
    if not counts: return (90, 90, 90)
    r, g, b = colorsys.hsv_to_rgb(((max(counts) // 2) % 12) / 12.0, 0.85, 0.95)
    return (int(255 * r), int(255 * g), int(255 * b))
imgs = {k: np.full((H, W, 3), 255, dtype=np.uint8) for k in ("body", "shape", "count")}
for r, a, b in zip(rows, A, B):
    y, x = b - b0, a - a0
    if r[3] != "escaped":
        for k in imgs: imgs[k][y, x] = (0, 0, 0)
        continue
    imgs["body"][y, x] = BODY[int(r[4])]
    imgs["shape"][y, x] = shape_colour(r[8])
    imgs["count"][y, x] = count_colour(r[8])
pics = os.path.join(here, "..", "..", "output", "escape-engine", "pictures"); os.makedirs(pics, exist_ok=True)
scale = max(1, 1024 // max(W, H))
for k, im in imgs.items():
    image = Image.fromarray(im)
    if scale > 1: image = image.resize((W * scale, H * scale), Image.NEAREST)
    image.save(os.path.join(pics, f"labels-{name}-{k}.png"))
print(f"{name}: {W} x {H} points, {sum(1 for r in rows if r[3] == 'escaped')} decided, {len({re.sub(r'x[0-9]+', '', r[8]) for r in rows if r[3] == 'escaped'})} label shapes")
