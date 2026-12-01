# The syzygy map: the shape of the first syzygies of free fall

For a grid of free-fall starts in the Anosova domain, the collinear shape of
each of the first 8 syzygies. Written by `node figures/compute-syzygy-map.ts`
(about 75 s on 4 cores) and read by `figures/lib/syzygy-map.ts`, for the
brightness in `figures/cylinder-discs.ts`.

The census in `data/census/` records which body is in the middle at each
syzygy (the word). This adds where it is: at a syzygy the bodies are on a
line, and

    ρ = (distance from the middle body to the nearer of the other two) / (distance between those two)

runs from 1/2 (midway: the Euler configuration) down to 0 (a binary collision).

- **The starts.** Equal masses at rest at (−½, 0), (½, 0) and (x, y), scaled to
  energy −1, for (x, y) the cell centers ((i + ½) h, (j + ½) h), h = 0.001, in
  the domain x ≥ 0, y ≥ 0, (x + ½)² + y² ≤ 1: 307,105 starts.
- **The integration.** DOP853 at tolerance 1e-9 with switching Levi-Civita
  regularization of close pairs. One run per start, with no trust check: unlike
  the census's words, these values are not validated against a second run.

## Files

- `meta.json`: the grid (`spacing`, `nx`, `ny`), the number of syzygies, the
  tolerance, the range of log10 ρ stored, and how many starts reached each syzygy.
- `syzygy-<k>.png`, k = 1 … 8: one pixel per grid cell, row 0 at the top
  (largest y). A pixel is three bytes:
  - red: 0 where there is no start (outside the domain); otherwise
    1 + 3·middle + nearer, with the bodies numbered 0, 1, 2 as in the code
    (0, 1 on the axis, 2 at (x, y)): which body is in the middle, and which of
    the other two it is nearer to;
  - green, blue: log10 ρ as a 16-bit number (green the high byte),
    65535 · (log10 ρ − logMin) / (logMax − logMin), with logMin = −8.
