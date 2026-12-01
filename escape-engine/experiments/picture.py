# Pictures of the wedge from a runner file, one per lattice level.
#   python escape-engine/experiments/picture.py <results file> <level> [<level> ...]
#   -> output/escape-engine/pictures/level-<L>.png   (one pixel per lattice point of that level)
# Colour = decided: the escaping body (1 blue, 2 red-orange, 3 green). Black = not decided (uncertain, or no
# escape by the end time, or failed). White = outside the wedge, or a point of that level not in the file.
# The picture has a horizontal, b vertical (b = 0 at the top); the centre of the disk is the top-left corner.
import sys, os, math
import numpy as np
from PIL import Image

from palette import BODY as COLOURS, BLACK

def load(path):
    rows = []
    with open(path, encoding="utf8") as f:
        for line in f:
            if line.startswith("#"):
                continue
            c = line.split()
            if len(c) < 21:
                continue
            rows.append((int(c[0]), int(c[1]), int(c[2]), c[3], int(c[4])))
    return rows

def picture(rows, L, out):
    N = 2 ** L
    height = int(math.ceil(N * math.sqrt(3) / 2)) + 1
    img = np.full((height, N, 3), 255, dtype=np.uint8)
    counts = {"decided": 0, "black": 0}
    for (l, a, b, outcome, body) in rows:
        if l > L:
            continue
        s = 2 ** (L - l)
        x, y = a * s, -b * s
        if not (0 <= x < N and 0 <= y < height):
            continue
        if outcome == "escaped" and body in COLOURS:
            img[y, x] = COLOURS[body]; counts["decided"] += 1
        else:
            img[y, x] = BLACK; counts["black"] += 1
    os.makedirs(os.path.dirname(out), exist_ok=True)
    image = Image.fromarray(img)
    scale = max(1, 1024 // N)                              # small levels are enlarged, each lattice point a square block
    if scale > 1:
        image = image.resize((N * scale, height * scale), Image.NEAREST)
    image.save(out)
    total = counts["decided"] + counts["black"]
    print(f"level {L}: {total} points, {counts['decided']} decided ({100 * counts['decided'] / max(1, total):.1f}%), {counts['black']} black -> {out}")

if __name__ == "__main__":
    rows = load(sys.argv[1])
    here = os.path.dirname(os.path.abspath(__file__))
    for L in map(int, sys.argv[2:]):
        picture(rows, L, os.path.join(here, "..", "..", "output", "escape-engine", "pictures", f"level-{L}.png"))
