# The syzygy coloring of the whole plane

Status: **being built** (2026-11-01). Steve's question: every point of the plane,
taken as body 3's starting position, should be one of the census's starts up to
symmetry. If so, copy the census picture around and color the whole plane.

## 1. Every point of the plane is a census start, relabeled or mirrored

Equal masses start at rest at q₁ = (−½, 0), q₂ = (½, 0) and q₃ = z = (x, y).
- **Shapes.** A point z is the shape of the triangle up to rotation, scaling
  and translation. Every labeled shape is one such z, except three: the
  collisions z = ±½ (bodies 1–3 or 2–3), and z = ∞ (bodies 1–2, relative to
  the triangle's size).
- **Free fall.** Starting from rest, only the shape matters: the scale is
  fixed by the energy, and a rotation just rotates the whole motion.

Two operations don't change the physics:
- **Relabeling the bodies** (6 permutations, since the masses are equal). The
  orbit is the same, with its labels permuted, so the syzygy word has its
  letters permuted.
- **Mirroring** (y ↦ −y). The orbit is mirrored. The word doesn't change: the
  middle body stays the middle body.

Together they make a group of 12. The census triangle
  x ≥ 0, y ≥ 0, (x + ½)² + y² ≤ 1
is one twelfth of the plane under it:
- x ≥ 0 says r₂₃ ≤ r₁₃;
- (x + ½)² + y² ≤ 1 says r₁₃ ≤ r₁₂;
- so the side lengths come in one order, r₂₃ ≤ r₁₃ ≤ r₁₂, and y ≥ 0 fixes the
  orientation.

Every edge of the triangle is a collision or isosceles line:
- y = 0 is collinear;
- x = 0 is isosceles with bodies 1 and 2 equal, the line of 1–2 collisions;
- the arc is isosceles with bodies 2 and 3 equal.

So the copies meet along curves that are word boundaries anyway.

## 2. The copies are Möbius images

Relabeling changes which two bodies sit at (∓½, 0). Moving them back there is
a similarity, and on z = x + iy it acts as a Möbius map. For example:
- swapping bodies 1 and 2 gives z ↦ −z;
- swapping bodies 2 and 3 gives z ↦ −½ + 1/(z + ½).

So the 12 copies are curved and of different sizes. One of them contains the
point at infinity. It is the tiling of the shape sphere, drawn on the plane.

## 3. Folding a point into the triangle

There is no need to compose maps. Directly, for any z:
1. Compute the three distances r₁₂, r₁₃, r₂₃.
2. Choose new labels (a, b, c) for the old bodies so that r_bc ≤ r_ac ≤ r_ab.
3. Apply the similarity taking q_a to (−½, 0) and q_b to (½, 0):
     z′ = −½ + (q_c − q_a) / (q_b − q_a)   (complex division).
4. If Im z′ < 0, conjugate (mirror).

Then z′ is in the census triangle. The word at z is the census word at z′ with
each letter k replaced by the old label of new body k.

**Checked numerically** (2026-11-01). I took six points spread over different
copies, including (−2.5, 0.3) and (0.1, −1.6), and integrated each directly
(switching Levi-Civita, 1e-13). Each gave exactly the relabeled word of its
folded point, for 20 letters. A control point inside the triangle folds to
itself.

## 4. Coloring

- **True words** (the default). Each point is colored by the beginning of its
  own labeled word. A beginning and its relabeling are different words, so
  the six relabeled copies get different colors, and a copy and its mirror
  image share them.
  - Within one beginning length, a census beginning p (which starts with 3)
    and a permutation σ give the labeled beginning σ(p). Different pairs give
    different labeled beginnings: p starts "32" (99.97% of starts), which
    pins down σ.
  - So the colors can come from p's rank and σ.
- **Up to relabeling** (a toggle). Each point is colored by its census
  beginning p, so all 12 copies show the same picture, a kaleidoscope.

## 5. The page and the code

- **`src/ics/free-fall-symmetry.ts`** (new; since 2026-12-03 `src/coords/anosova.ts`): `foldFreeFall(x, y)` returns
  (x′, y′), the permutation, and whether it mirrored. Tests:
  - the folded point lies in the triangle;
  - folding is the identity there;
  - each of the 12 group images of a point folds back to it;
  - the integrated word equals the relabeled word, on a few points.

  It is exported from `src/index.ts` only after the census run ends, since
  the run's workers reload `src/`. Until then the page imports it directly.
- **`viz/census-tiles.ts`** (new): the tile store taken out of
  `viz/census-map.ts`, which then uses it. It fetches, decodes and caches
  tiles, and reads the code at a point at a given zoom.
- **`viz/census-plane.ts`** (new): the plane map. For each screen pixel it:
  1. folds the pixel's point;
  2. picks the zoom from how much the fold shrinks or stretches there (the
     distance between the folded pixel and its folded neighbor);
  3. reads the code from the deepest loaded tile at that zoom or above,
     requesting the right one;
  4. colors it.

  It redraws when the view changes or tiles arrive, at half resolution while
  dragging. An option outlines the 12 copies: it marks a pixel whose folded
  point lies within a pixel of the triangle's edge.
- **`examples/syzygy-plane/`**: the page, with:
  - the letters (up to 17), the coloring (True words / Up to relabeling) and
    the copy outlines;
  - a hover card with the labeled word, the census start it comes from, and
    the relabeling;
  - a link that opens the start in `/syzygy-orbits/` to watch it.

## 6. On the shape sphere

The plane is a picture of the shape sphere: z ↦ shape is a stereographic
projection. That is why one copy holds the point at infinity, and why the copies
far out look so large. On the sphere the 12 copies are congruent spherical
triangles. The equator is the collinear shapes, the poles are the Lagrange
(equilateral) shapes, and the three binary collisions lie on the equator. It is
the distortion-free home of the picture.

**The maps** (`src/coords/shape.ts`, Montgomery's conventions; displayed as in
`viz/shape-sphere-view.ts`, (X, Y, Z) = (s1, s3, −s2)):
- **plane → sphere:** q = (−½, 0, ½, 0, x, y), then `ThreeBodyShape.shape(q)`.
- **sphere → plane:** q = `configuration(s, 1)`, then the similarity taking
  bodies 1 and 2 to (∓½, 0):
    z = −½ + (q₃ − q₁)/(q₂ − q₁).

**The colors** are a texture in longitude and latitude, 2048 × 1024 texels.
- **Fixed per texel:** where it folds to, its relabeling, and the zoom its size
  needs. Its size is the folded distance to the next texel. All of this is
  computed once.
- **Redone as tiles arrive:** the code read from the tiles.
- **Redone when the coloring changes:** only the color of each code, which is
  cheap.

The coloring is shared with the plane (`viz/census-coloring.ts`).

**The curves** (`data/art/`) are mapped point by point into each of the 12
copies on the sphere, and drawn as strokes weighted by split letter. Curves
under a texel are skipped.

**The periodic brake orbits** (Li & Liao 2018, the 30 equal-mass ones in
`data/ics/li-liao-2018-free-fall.json`) are marked in all 12 copies, with
their names on the copy in the census triangle.

**Files:** `viz/census-sphere.ts` (the view) and `examples/syzygy-sphere/`
(the page).
