# The colours of every escape picture: identical to the earlier pictures (slop/escape-wedge-map.ts, viz/theme.ts).
# Index 0 = not decided; 1, 2, 3 = the escaping body (the earlier code 0, 1, 2).
import numpy as np
BLACK = (0x14, 0x14, 0x14)
BODY = {1: (0x2a, 0x78, 0xd6), 2: (0xeb, 0x68, 0x34), 3: (0x1b, 0xaf, 0x7a)}      # blue, red-orange, green
COL = np.array([BLACK, BODY[1], BODY[2], BODY[3]], dtype=np.uint8)

# Colour by mass rank, the paper's order (Steve, 2026-12-07; was middle red-orange, heaviest green until then): the
# lightest body blue #2a78d6, the middle one green #1baf7a, the heaviest orange #eb6834.
# Bodies of equal mass take neighbouring colours in body order (so the picture still shows which of them escapes).
RANK = [(0x2a, 0x78, 0xd6), (0x1b, 0xaf, 0x7a), (0xeb, 0x68, 0x34)]                    # lightest, middle, heaviest
def for_masses(masses):
    "(COL, BODY) for these masses: COL[k] is the colour of escaping body k (0 = not decided), BODY the same as a dictionary"
    order = sorted(range(3), key=lambda i: (masses[i], i))                             # body indices from lightest to heaviest
    body = {order[r] + 1: RANK[r] for r in range(3)}
    return np.array([BLACK, body[1], body[2], body[3]], dtype=np.uint8), body
def masses_in(path):
    "the masses recorded in the settings line of a runner file"
    import re
    with open(path, encoding="utf8") as f:
        m = re.search(r"masses=\(([^)]*)\)", f.readline())
    return [float(x) for x in m.group(1).split(",")] if m else [1.0, 1.0, 1.0]

# Brightness from the stretch (Steve, 2026-11-24: "it pulls out the structure"; "a tad gentler"; to be tuned
# interactively later). P = grid spacing of a point's level x its sideways stretch. Measured on uniform data
# (resolved-10.txt): neighbours agree for 92% of points with P < 0.01, 70% for 0.03-0.1, 46% for 0.1-0.3, 10% for
# 0.3-1, 2.5% for 1-3. Full colour up to P_FULL, falling evenly in log P to DARK at P_DARK and beyond. The two ends
# follow the measurement; the curve between, and DARK itself, are visual choices (first try: 0.22 at P = 1).
P_FULL, P_DARK, DARK = 0.1, 2.0, 0.32
def stretch_brightness(P):
    t = np.clip((np.log10(np.maximum(P, 1e-30)) - np.log10(P_FULL)) / (np.log10(P_DARK) - np.log10(P_FULL)), 0.0, 1.0)
    return (1.0 - (1.0 - DARK) * t).astype(np.float32)

# The reason maps (reason_map.py), one colour per code 0..9. No blue, green or orange: those are the bodies' colours
# in the escape pictures (Steve, 2026-12-06). 0 outside light grey, 1 escaped full colour dark purple, 2 escaped faded
# lavender, 3 chaotic (stretch limit) white, 4 undecided at 1000 not rerun yellow, 5 late escape brown, 6 undecided
# then chaotic pink, 7 stable black, 8 failed maroon, 9 skipped island interior dark grey.
REASON = np.array([(225, 225, 225), (90, 40, 140), (195, 175, 230), (255, 255, 255), (255, 210, 0), (140, 90, 40),
                   (230, 120, 230), (0, 0, 0), (120, 0, 30), (90, 90, 90)], np.uint8)
REASON_NAMES = "1 dark purple, 2 lavender, 3 white, 4 yellow, 5 brown, 6 pink, 7 black, 8 maroon, 9 dark grey, 0 light grey"
