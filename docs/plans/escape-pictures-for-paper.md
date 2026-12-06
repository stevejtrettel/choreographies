# Escape pictures for the paper: how to render them (for the work computer)

The paper's unequal-mass cylinder-set page (Figure 9, `figures/mass-cylinders.ts` on the Mac) draws
one disc per mass ratio. The escape page must match it disc for disc, so that the two pages can be
read side by side. The Mac composes the page (rim, dots, labels, layout); the work computer renders
only the escape picture of each disc, as below. Compute nothing new: draw from the existing runs.

## What to deliver

One PNG per mass ratio, in this order (the rows of Figure 9):

| row | masses | run |
|---|---|---|
| 1 | 1 : 1 : 1 | `wedge-double.txt` (level 11); the level-14 wedge too, separately, if it can be read |
| 2 | 1 : 1.1 : 1.21 | `masses-1-1.1-1.21\base.txt` |
| 3 | 1 : 1 : 2 | `masses-1-1-2\base.txt` |
| 4 | 1 : 2 : 2 | `masses-2-2-1\base.txt` |
| 5 | 1 : 2 : 4 | `masses-1-2-4\base.txt` |

- Square, 1600 × 1600 px. The disc fills the square exactly (its edge touches all four sides).
- Transparent outside the disc. No outline, no rim, no dots, no labels: the Mac draws those.
- Name them `escape-disc-1-1-1.png`, `escape-disc-1-1.1-1.21.png`, `escape-disc-1-1-2.png`,
  `escape-disc-1-2-2.png`, `escape-disc-1-2-4.png`, in `output\escape-engine\pictures\paper\`.
- With them, a short text file listing for each PNG: the run and level drawn, and, in page
  coordinates (X, Y) of the unit disc (X right, Y up, centre 0), the positions of the three binary
  collisions, the three Euler points and L. The Mac computes these too; the list is a check that
  both sides agree on the orientation.

## Projection: equal-area, the disc as computed

Use the run's own disc unchanged: the Lambert equal-area picture of the upper half (s3 ≥ 0) of the
mass-weighted shape sphere, seen from its pole, the disc of radius √2 in (u, v). Do not use a
"geometric" sphere. Only turn it (and, if needed, flip it) as below.

Note: in these coordinates the pole is the equilateral triangle L only for equal masses. At other
masses L is off centre. Leave it there; do not re-centre on L.

## Names of the bodies (by mass)

The paper names bodies by mass: **1 = the lightest, 3 = the second lightest, 2 = the heaviest**.
Ties go by body number in the run (the lower number counts as lighter). So for a run with masses
in body order m = (m1, m2, m3): sort the bodies by (mass, body number); the first gets paper name 1,
the second 3, the third 2.

## Orientation

Let θ(a, b) be the angle, in the run's (u, v) disc, of the binary collision of the bodies with
paper names a and b (all three collisions lie on the rim, radius √2).

- The collision of paper bodies 1 and 3 (the two lightest) goes to the **top** of the page.
- Going **clockwise** from the top, the next collision must be that of paper bodies 1 and 2 (the
  lightest and the heaviest). The collision of 2 and 3 (the two heaviest) is then the third.

As a formula: a page point (X, Y) of the unit disc, r = √(X² + Y²) ≤ 1, page angle φ = atan2(Y, X),
reads the run's disc at

    ψ = θ(1, 3) + σ (φ − 90°),     (u, v) = √2 · r · (cos ψ, sin ψ),

with σ = +1 or −1, whichever puts θ(1, 2) first clockwise from the top. (Check: with σ, a sphere
angle θ appears on the page at φ = 90° + σ (θ − θ(1, 3)); clockwise from the top means decreasing
φ, so θ(1, 2) must come before θ(2, 3) in that direction.) The radius maps linearly because both
pictures are the same equal-area disc: page radius 1 is the run's radius √2.

For each page pixel (i, j) of an N × N image: X = 2 (i + ½)/N − 1, Y = 1 − 2 (j + ½)/N.

## Colours

The paper's body colours, fixed for the whole paper (they differ from palette.py's for_masses,
which swaps the middle and the heaviest):

| paper body | mass rank | colour |
|---|---|---|
| 1 | lightest | blue `#2a78d6` |
| 3 | second lightest | green `#1baf7a` |
| 2 | heaviest | orange `#eb6834` |

Colour each start by the paper name of the body that escapes (convert the run's escaper body
number with the naming above). Ties (1:1:2 and 1:2:2) keep two bodies of equal mass apart by body
number, as above, so the two equal bodies are always different colours.

Everything else as in the current pictures: white sea (not decided is white), and the decided
points fade toward white with the stretch, full colour at P ≤ 0.1 down to 32 % colour at P ≥ 2
(palette.stretch_brightness). Whether P comes from the map's spacing or from the point's name
level is still Steve's call: render with the current default and say which it is.

## Symmetry

Only part of each disc is computed (wedge, half disc or whole disc). Fill the rest from the
symmetries of the masses, as export_disk.py does: relabel the bodies, look up, relabel the escaper
back.

## Checks before sending

- 1 : 1 : 1 must show the usual six-fold picture with a collision at the top and one each at
  lower left and lower right (the page angles 90°, 210°, 330°), the Euler points between them.
- At 1 : 2 : 4 the collisions are not evenly spaced: the top one is 1–3, the next clockwise 1–2.
