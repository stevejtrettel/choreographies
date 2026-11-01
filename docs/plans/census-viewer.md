# A deep-zoom viewer for the syzygy census

Status: **built** (2026-11-01): the viewer, and the click-to-integrate page. Steve asked for "a nice,
beautiful html page that lets us zoom in / look at all the data".

## 1. The problem

The data is too big for one page.
- The survey has 13.9 million starts. Its finest spacing is 3.9e-5, so the
  whole triangle at full resolution is 12,800 × 22,170 pixels.
- The zoom windows `swirl` and `fan` go 10× and 20× finer still, inside their
  small windows.

The current map page (`slop/refine-map.ts`) paints one raster and embeds it in
the HTML. It works up to about 20 million pixels, and the page then weighs
100 MB or more.

## 2. The idea: map tiles that hold words, not colours

Do what web maps do.
- Cut the picture into 256 × 256 tiles at every zoom level, from the whole
  triangle in one tile down to the finest data.
- The page loads only the tiles in view.

Each tile pixel stores **the id of a word**, not a colour: 24 bits, written as
the pixel's red, green and blue. The page decodes the ids and colours them
itself. So the page can still do everything the current one does:
- choose how many letters to colour by;
- hover to see the word, and light up every patch with the same beginning;
- show refinement levels;

all without fetching new tiles.

- **Finer data on top.** Where a zoom window (`swirl`, `fan`) has data, its
  starts replace the survey's, down to the window's own finest level. Outside
  the windows, the deepest zoom stops at the survey's finest spacing.
- **Painting a tile.** As now, each start fills the square of its level, with
  finer levels on top. A coarser zoom level is a nearest-sample downsampling of
  the level below it, so no colour is ever averaged into one that means
  nothing.
- **Storage.** Large areas are a single word, so the tiles compress well.
  Tiles are written only where there is data.

## 3. The page

- **Moving around:** drag to pan, scroll or pinch to zoom, and a reset button.
  Coordinates are shown at the cursor. The scale is in triangle units.
- **The controls** sit in one row above the map:
  - letters: 1–17 in the whole view, 1–20 in the swirl view (the page opens
    at 4). Past these the boundaries are not resolved and the map turns
    blocky; the caps are `MAX_L` in the page;
  - colour by word, by level, or by source (which census each pixel comes
    from);
  - view: the whole triangle, or the swirl window.

  Since 2026-11-01 the tiles are built from `survey swirl`; `fan` was left
  out (it had run only a few minutes).
- **Hover** shows the word under the cursor, faded after its trusted length;
  the reason trust ended; the start's level; and (x, y).
- **Click** pins that word's beginning: every patch of it lights up, and the
  rest fades.
- A **"watch this orbit"** link opens `examples/free-fall/?x=…&y=…` at that
  start.
- A **legend** lists the largest beginnings in view, with their colours and
  share of the view.
- **Colours:** OKLCH hues spaced by the golden angle, as now. Untrusted areas
  are grey, and outside the region is the page surface. The page has light and
  dark modes.

## 4. Files

- `slop/census-tiles.ts survey:6 swirl:6` builds `data/census/`, which is
  committed, so a clone has the map. Its README says how the data was made.
  `name:z` draws a run only down to zoom z: both runs stop at zoom 6, to keep
  the repository small. The raw runs (1.5 GB) stay in `output/`.
  The folder holds:
  - `tiles/<z>/<x>_<y>.png` (word codes);
  - `tiles.json` (the tiles that exist);
  - `words.json` (id → word, reason, starts);
  - `datasets.json` (windows, finest spacing, levels, starts).
- `vite.config.ts` serves `data/census/` at `/census/` in dev, under both
  `npm run dev` and `npm run slop`.
- `viz/census-map.ts` is the map. It loads the census, fetches and colours
  the tiles, and handles pan, zoom and pinch. It reports hovers and clicks as
  points: word, trust, level, dataset, and the start itself.
- `viz/census-controls.ts` is the controls row: letters, colour mode, and the
  view (Whole / Swirl). The letter caps are `MAX_LETTERS` there.
- The pages:
  - `slop/census-viewer/`: the viewer, with a legend, hover card and
    highlight (`npm run slop`, /census-viewer/);
  - `examples/syzygy-orbits/`: click a start and its orbit is integrated
    live beside the map, while its word is spelled under the census's word
    (`npm run dev`, /syzygy-orbits/).
- **The region's edge.** Squares of starts near the edge of the region reach
  past it. So the builder clears every pixel whose centre is outside the
  region: x ≥ 0, y > 0, (x + ½)² + y² ≤ 1, and at least `exclude` from (½, 0).
- **Which start a click picks.** The tiles give a pixel the start whose square
  holds the pixel's centre. When squares are smaller than pixels (zoomed out),
  rounding the click point itself can land on a neighbouring start. The map
  rounds the pixel's centre instead, so the word shown and the start
  integrated always match. (Found with the orbit page: a click was spelled
  against the neighbour's word.)
