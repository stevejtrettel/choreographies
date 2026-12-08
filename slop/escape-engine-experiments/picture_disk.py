# Picture of a uniform runner file on any domain of the disk (wedge, lower half, whole disk).
#   python escape-engine/experiments/picture_disk.py <runner file under runs/> <level> <output name>
#   -> output/escape-engine/pictures/<output name>.png, one pixel per lattice point of that level, cropped to the
#      points present. u to the right, v up (so the lower half disk is the lower half of the picture).
# Colour = decided, by mass rank: lightest body blue, middle green, heaviest orange (palette.py; ties in body order). Near-black = not decided. White = no point.
import sys, os
import numpy as np
from PIL import Image
from palette import for_masses, masses_in
path, L, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, "..", "..", "output", "escape-engine")
COL, _ = for_masses(masses_in(os.path.join(root, "runs", path)))      # colours by mass rank: lightest blue, middle green, heaviest orange (the paper)
N = 2 ** L; img = np.full((2 * N + 1, 2 * N + 1), -1, dtype=np.int8); count = [0, 0, 0, 0]
for line in open(os.path.join(root, "runs", path), encoding="utf8"):
    if line.startswith("#"): continue
    c = line.split()
    if len(c) < 21: continue
    l = int(c[0])
    if l > L: continue
    s = 2 ** (L - l); k = int(c[4]) if c[3] == "escaped" else 0
    img[N - int(c[2]) * s, N + int(c[1]) * s] = k; count[k] += 1
ys, xs = np.where(img >= 0); img = img[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
rgb = np.full(img.shape + (3,), 255, dtype=np.uint8); rgb[img >= 0] = COL[img[img >= 0]]
Image.fromarray(rgb).save(os.path.join(root, "pictures", out + ".png"))
tot = sum(count)
print(f"{tot} points: not decided {count[0]} ({100 * count[0] / tot:.1f}%), body 1 {count[1]} ({100 * count[1] / tot:.1f}%), body 2 {count[2]} ({100 * count[2] / tot:.1f}%), body 3 {count[3]} ({100 * count[3] / tot:.1f}%); picture {rgb.shape[1]} x {rgb.shape[0]}")
