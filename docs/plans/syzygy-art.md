# The syzygy plane as an art piece: curves, faces, colors

Status: **being built** (2026-11-01). Steve's goal: "write down nice beautiful
curves that divide the regions, and then have colors inside, on the whole
plane, zoomable, and with the resolution of the word slider". There will be
an interactive page and an SVG export. Strokes are weighted by split letter.

## 1. One set of curves serves every word length

Take two neighbouring starts with words a and b. Their **split letter** s(a,
b) is the first n at which the coloring by n letters separates them:
- the first letter where a and b differ, if both are trusted that far;
- otherwise, if they agree as far as both are trusted but one is trusted
  further, s = (the shorter trust) + 1, the first n at which one of them
  turns grey. Such a curve is marked as a *trust* curve;
- never, if they agree and are trusted equally far.

So the regions colored by n letters are bounded exactly by the curves with
s ≤ n. We extract every boundary curve once, tagged with its s, and the slider
shows those with s ≤ n. Early splits are the coarse structure, so they get
thick strokes, and later splits get thinner and thinner ones.

## 2. From the census to curves (in the triangle)

The source is the committed map data, `data/census/`, so anyone with the
repository can rebuild it. Its tiles at zoom 6 are a grid of word labels over
the triangle, with spacing 5.3e-5.

1. **Label grid.** Each pixel gets its word index (−1 for outside the region,
   or the excluded collision disk).
2. **Boundary edges.** Between every two pixels side by side or one above the
   other, with different labels, there is a unit edge on the pixel boundary,
   tagged with s. The edge of the region (data against no data) gets s = 0:
   the frame.
3. **Curves.** The unit edges are joined into polylines at the pixel corners.
   A polyline ends wherever three or more edges meet (a junction), or where s
   changes. Each polyline also keeps the labels on its two sides.
4. **Smoothing.** The polylines are staircases. They are relaxed a few times
   (each interior point moved halfway to the average of its neighbours, with
   the ends fixed), then simplified, keeping the curve within about 0.3 of a
   pixel. The result looks drawn, and never strays more than a pixel from
   the data.

## 3. Faces and fills at n letters

The curves with s ≤ n form a planar graph whose faces are the regions at n
letters. Faces are traced in the usual way: at each junction, sort the edges
by angle, and walk "next edge on the left". Edges with s > n are skipped, and
junctions they leave behind with two edges become plain points.
- **Fill.** A face's color is the color of its beginning at n letters, taken
  from the label on the edge's left.
- **Holes.** A region with another region inside it is drawn as its outer
  cycle, and the inner faces are painted over it: faces are drawn in order
  of decreasing area.

## 4. The whole plane

Möbius maps take the curves to curves exactly. So each copy of the triangle
is drawn by mapping the curves' points through that copy's map. The fill
colors are relabeled for that copy (true words), or not (up to relabeling),
as on the raster plane page (`plane-coloring.md`).
- A segment can be stretched a lot near the collision points and in the copy
  at infinity. Such segments are subdivided until their image is under a few
  pixels.
- Only copies in view are drawn, and faces smaller than a pixel on screen are
  skipped.

## 5. Files

- **`slop/art-curves.ts`** reads `data/census/` and writes
  `data/art/curves.bin`, with a small JSON header: the polylines (points in
  triangle coordinates as float32), their split letters, kinds, and the word
  indices on their two sides.
- **`viz/art-plane.ts`** is the renderer. For a view and n it traces the
  faces, maps them to the copies in view, and draws fills, then strokes
  weighted by s, on a Canvas. The same paths are written out as SVG for
  export.
- **`examples/syzygy-art/`** is the page: letters, the coloring, stroke
  weight, background, and an SVG export of the current view.
