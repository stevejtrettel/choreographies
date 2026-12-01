# Figures for the paper

Each script here writes one figure of *Surveying three-body brake orbits* to
`figures/out/`, as a vector `.pdf` for LaTeX, a `.png` preview and an `.svg`.
`figures/out/` is not committed (it is gitignored): run `npm run figures` to make it.

```bash
npm run figures:setup                # once per computer: the browser that prints the PDFs
npm run figures                      # all of them
node figures/brake-orbit.ts          # one of them
```

| Script | Figure | Options |
|---|---|---|
| `shape-space.ts` | The space of triangles twice: the Anosova plane with its six tiles and the Anosova domain shaded, and the shape sphere with the same tile (paper Figs. 2, 7) | |
| `brake-orbit.ts` | A periodic brake orbit in the plane, between its two brake triangles, and as a curve on the shape sphere (paper Fig. 1) | `["F1 (1, 1, 1)" [longitude latitude]]`: any orbit of `data/ics/li-liao-2018-free-fall.json`, and where the sphere is seen from |
| `brake-gallery.ts` | The 30 equal-mass periodic brake orbits of Li & Liao (2018), half a period each | `[columns]` |
| `cylinder-map.ts` | The cylinder sets of the Anosova domain as one map, with two windows enlarged (paper Figs. 5, 6, 8) | `ink` or `color`, `--depth=14`, `--fill=8` |
| `collision-swap.ts` | Why borders are binary collisions: two triangles on either side of an isosceles one, dropped; bodies 1 and 3 swing past each other opposite ways round, giving 13… and 31…; the same on the shape sphere near B13 | `--angle=45`, `--offset=0.18`: where the two starts are |
| `cylinder-discs.ts` | The cylinder sets of the first k syzygies on the disc of triangle shapes, one disc for each k, with their words written in up to k = 5 (the pictures of the paper's §6, continued). Written as `cylinder-discs-<first k>-<last k>-<coloring>` | the coloring (see `lib/word-color.ts`): `checker` (default: the hue is the middle body at syzygy k, in a pale or deep shade that changes across every border), `syzygy` (the hue, with a brightness that varies: where the middle body is between the other two), `last` (the hue alone), `family` or `none`; `--k=1,2,3,4`; `--columns=2` |
| `cylinder-counts.ts` | How many cylinder sets there are for each k, on a log scale: the sets found, those whose word has no repeated letter, the ceiling 2^(k−2) for the latter, and the effective number 2^H from the entropy of the sets' areas. Gray bands: how much each count depends on the sampling. Prints the table | `--letters=20` |
| `cylinder-disc.ts` | The same on the whole disc of triangle shapes: first letter, first two, and every border to a depth (the pictures of the paper's §6) | `ink` or `color`, `--depth=12`, `--fill=6` |

## In LaTeX

Figures are drawn at their final size: 360 pt wide, the text width of amsart,
with 7–8.5 pt labels in Computer Modern. Include them unscaled:

```latex
\includegraphics{figures/out/cylinder-map-color.pdf}
```

## How they are made

- **Sizes are in points**, and all of the look (colors, stroke widths, font
  sizes) is in `lib/style.ts`.
- **Body names.** The code calls the free body 3; the paper calls it 1.
  `PAPER_NAME` in `lib/style.ts` is the one place that says which name each
  body gets in the figures. Colors go with the paper's names: body 1 blue,
  2 orange, 3 green, as on the website.
- **Spheres are drawn as the paper's discs see them.** The code's shape vector
  goes through `paperSphere` (`lib/shape-disc.ts`) before it is drawn, so a
  sphere seen from the side, a disc (the sphere from above) and the Anosova
  plane all agree: E1, then B13 to its right.
- **Orbits are Bézier curves, not polylines.** A solution comes with its
  velocity, and two points with their velocities determine a cubic
  (`bodyPath` in `lib/orbit.ts`), so a path is a few dozen smooth pieces.
  Orbits are integrated with Levi-Civita regularization of close pairs: these
  orbits have close approaches (F1 comes within 4e-4 of a collision).
- **Cylinder maps are rasters** (600 dpi) inside vector frames and labels,
  drawn from the census in `data/census/` by `lib/word-map.ts`. A line is drawn
  where the words of neighboring starts differ, heavier the earlier the letter
  at which they first differ. Gray: starts with no trusted word (the disc the
  census left out around the binary collision B, and thin strips beside it).
- **Borders are binary collisions, and crossing one swaps two neighboring
  letters** of the word (…13… becomes …31…): the two bodies pass each other on
  the other side. This is an observation from the census (about 82% of border
  samples to depth 14 are clean swaps; most of the rest look like several
  borders closer together than the sampling). The `checker` coloring rests on
  it: a swap changes the parity of the word, so a shade chosen by parity
  changes across every border (`parity` in `lib/word-color.ts`). Measured in
  the Anosova domain for k = 1 … 8, at most 3% of border samples have the same
  color on both sides, against a third with the hue alone.
- **The `syzygy` coloring** of `cylinder-discs` reads `data/syzygy-map/`, which
  `node figures/compute-syzygy-map.ts` writes (see the README there).
- **The PDF** is printed by Chromium through Playwright (`lib/render.ts`), a
  dev dependency pinned to one version so every computer prints the same PDF.
  Its browser is a separate download, once per computer: `npm run
  figures:setup`. Without it the scripts write the `.svg` only. The fonts come
  from the `katex` package.
