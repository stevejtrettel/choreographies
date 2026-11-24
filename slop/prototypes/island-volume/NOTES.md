# Island volume (2026-11-23)

Question: do the stored island tori (rest starts only) fill a 4D region of the İ = 0 section, or
was the sample too small to tell?

`box-count.ts`: box counting over the 6204 stable grid + fine starts (line y = 0 left out: collinear,
its tori lie in y′ = ẏ′ = 0), 62 M points, each coordinate scaled to its range, k⁴ cells.

   k:            6     8    12    16    24    32    48    64    96   128
   slope, all:  2.9   2.9   3.1   3.2   3.3   3.4   3.6   3.7   3.7   3.4
   one torus:   1.4   2.2   1.7   1.0   1.7   1.3   1.7   1.7   1.6   1.7

The family climbs to ≈ 3.7 (4 minus the edge effects of an irregular region; one torus sits near 2
for the same reason), well clear of 2 and 3: a genuinely 4D region. It turns down at k = 128 (cells
≈ 0.8 % of the range): finer than that the survey cannot tell neighboring tori apart, so that is the
resolution of the sample (≈ 12 points per occupied cell at k = 96, so it's tori spacing, not
points per torus).
