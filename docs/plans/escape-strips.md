# Escape strips: what the early-escape curves are, and a plan for a careful picture

Status (2026-11-23): **paused**. The exploration below is done. A first refinement plan was drafted
in another session and dropped, and the long-term plan will be made afresh, step by step, with Steve.
Data in `output/escape-strips/`; code `slop/escape-strips.ts` (runs), `slop/escape-strips-map.ts` (whole-grid
labels), `slop/escape-strips-zoom.ts` (zoom windows), `slop/escape-strips-orbit.ts` (single orbits),
`slop/escape-strips-sequence.ts` (the zoom-sequence figure).

## Question

The equal-mass escape-time maps (`docs/plans/escape-wedge.md`) show curves of early escape: parallel arcs
toward the collision corner, horseshoes in the middle band. What are they, and can we describe or draw
them carefully?

## Method

Each start is rerun with stage 1's double-precision trust pair (switching Levi-Civita, 1e-13 and 1e-14,
same start state), with a syzygy detector on both runs. A run stops at an agreed escape, at divergence, or
at t = 1000. Kept: every syzygy of the 1e-13 run (time, middle body, closeness), how many leading letters
the two runs agree on, the escaper, and tLast (the last time the escaper was within 2 L0 of the pair).

**Label.** The raw syzygy word is too fine to use directly:
- the number of turns of a tight pair varies smoothly across a strip;
- the letters after tLast are the departing binary spinning;
- near-collision letters ("33", "11") flicker.

The label that works is the **bound-pair sequence**: each run of ≥ 4 syzygies alternating between the same
two bodies (that pair turning while the third is away) becomes a pair token. Repeats are merged, letters
between runs are dropped, and the escaper goes last. Example: "23 13 >2" means the 2–3 pair, then the 1–3
pair, then body 2 escapes.

## Findings

1. **The labeller reproduces stage 1.** On the 512 grid (34,316 starts, 42 min on 2 workers) it finds the
   same 13,370 escapes.

2. **Early strips are label classes; later ones are thinner than the 512 grid.** On the 512 grid, by
   escape time:

   | escape time | neighbouring escapes with the same body | with different labels |
   |---|---|---|
   | t < 10 | 95% | 6% |
   | 10–20 | 67% | 37% |
   | 20–40 | 50% | 58% |
   | > 40 | ~40% | ~75% |

   Agreement of about 33% is chance. So past t ≈ 10, neighbouring 512 nodes mostly sit in different strips.

3. **Zoom windows** (64 × 64 pixels of the 1024 map, sampled at 384 × 384, 6× finer than 1024; 147,456
   starts each, about 25 min on 18 workers):

   | window | escapes (double precision) | labelled escapes in strips of ≥ 50 nodes | labels |
   |---|---|---|---|
   | arcs (near the collision corner) | 62.9% | 62.0% | 103 |
   | shoe (middle band, horseshoe) | 41.2% | 35.4% | 154 |
   | band (middle band) | 34.4% | 26.4% | 310 |

4. **The arcs form one family indexed by a turn count.** Every orange arc has the label "23 13 >2". What
   changes from arc to arc is the number of syzygies in the first (2–3) phase: 10, 12, 14, … 34. That is
   one more turn of the 2–3 pair per arc, constant across each arc up to ±1 at its edges. The earliest
   escape in each arc grows steadily with the count (t ≈ 18 → 41), and the arcs accumulate on the
   collision corner.

5. **Strips come in adjacent pairs with the escaper swapped.** For example "13 >2" next to "23 >1": body 3
   binds with 1 on one side and with 2 on the other, and the remaining body leaves. The shared edge is
   presumably a curve of triple-collision orbits. This matches what I recall of Tanikawa, Umehara and
   Mikkola on the free-fall problem (escape regions bounded by triple-collision curves); to be checked
   against the papers.

6. **The horseshoe is two strips.** In the shoe window, the blob and the inner stripe are "13 23 >1"; the
   outer horseshoe is "13 >2". Both have sharp boundaries, and escape time rises toward the edges. Nested
   ring families like the arcs appear beside it.

7. **The whole 1024 grid** (136,991 starts, 23 min on 18 workers) gives 52,936 double-precision escapes,
   matching stage 1's cheap-trusted 38.6%. On the label map (`maps/strips-pairs4-1024.png`) the same
   families recur across the wedge.

8. **Deep zooms (16× the 1024 grid; 24 × 24 pixel windows at 384 × 384):**
   - **Arc tips** (`maps/zoom-tips.png`): each arc ends in a rounded tip followed by a black tongue of starts
     with no escape by t = 1000 (13,830 of the 147,456 starts). Something long-lived sits beyond each tip.
   - **Rings** (`maps/zoom-rings.png`): closed, nested rings around a centre, each one a "13 23 13 >2" strip;
     the earliest escape changes steadily from ring to ring (t ≈ 57 → 87). Rings around a point suggest
     something special at the centre, possibly a periodic brake orbit.
   - **Each ring is one turn count.** All starts in a ring have the same path: the 1–3 pair for 11
     syzygies, the 2–3 pair for a fixed count, then 1–3 again and body 2 escapes. The middle count steps
     25, 27, … 65 from ring to ring, one turn of the 2–3 pair per ring, so the rings are real, not aliasing.
     The count rises toward the centre (mean distance 194 → 28 pixels as it goes 23 → 65), and the earliest
     escape grows with it (t 58 → 95).

9. **Ring centre (96× zoom, 4 × 4 pixels at 384 × 384; `maps/zoom-ringcore.png`):**
   - **Finite peak.** The 2–3 count plateaus at exactly 67 over a whole disk (39,611 starts). Through the
     first two phases the closest approach to an end stays at about 6e-3 of the size everywhere, so this
     is not a binary collision.
   - **Rings within rings.** Inside the 67-disk, the next 1–3 phase forms its own rings: its count rises
     20 → 24 toward a second centre, offset from the first, with a core where it is exactly 24.
   - **Third level (768× zoom, 0.5 × 0.5 pixel at 384 × 384; `maps/zoom-ringcore2.png`).** Inside the
     third-phase-24 core (88,326 starts), the fourth phase (the 2–3 pair again) forms rings around a new
     centre. Its count rises 10, 12, 16, 20, ~30, ~40, then ~50–60 within 5 pixels of the centre, up to 199
     for a few starts, with no plateau at this resolution. Only 44 core starts lose double-precision
     agreement before their fourth phase is counted.
   - **The third centre is an escape island** (`slop/escape-strips-orbit.ts`). After the third phase
     (t ≈ 116), body 1 is thrown out of the 2–3 pair, and its energy relative to the pair crosses zero:

     | start | body 1 energy | outcome |
     |---|---|---|
     | island centre (k 797.9515, l 461.3614) | +1.4e-2 | escapes, t ≈ 117–122 |
     | partway out | +2.7e-3 | escapes, more slowly |
     | near the island's edge | −6.7e-5 | barely bound; R = 219 at t = 1000, still receding |

     No start comes near rest (minimum kinetic energy about 0.04), so this is not a periodic brake orbit.

## Picture so far

- **Rings are contours of an ejection energy.** After each phase one body is thrown out with energy E
  relative to the pair it leaves; E is smooth in the start, and the ring families are its level sets
  (excursion time grows like |E|^−3/2).
- **Peak below zero:** a plateau of equal count, with the next phase nesting its own rings inside (levels 1
  and 2).
- **Peak above zero:** an escape island, with the count unbounded toward its edge, where the ejection is
  parabolic (level 3; probably also the blob with horseshoes in the shoe window). Predicted growth: count
  ∝ d^−3/2 at distance d from the edge, if E falls off linearly with d. To be tested with a line sample.
- **Conjecture: the trapped (black) set is where the nesting never ends,** with every level peaking below zero.
- **Implication for the picture:** colour or contour by the smooth ejection energies instead of integer
  counts. A moderate grid plus interpolation could place strip and ring edges well below pixel size.
   - **Conjecture.** The nesting repeats phase after phase. Its limit is a start with infinitely many
     phases, a point of the trapped (non-escaping) set, which ties the rings to the black region. Two
     levels have been seen, not more.

## Handoff: state for the planning session (2026-11-23)
**Goal (Steve).** A long-term plan for high-resolution pictures of the structured sets (strips, arcs, rings,
islands) that sit in the chaotic sea. Refine where structure is; leave the rest "to chaos".

**Prior art in this repo.** The syzygy census refines along boundaries (`slop/refine-census.ts`,
`docs/plans/deep-syzygy-census.md` §4):
- a dyadic lattice; a cell is refined when its corners' words differ;
- priority goes to the earliest differing letter, so coarse structure is resolved first;
- cells whose corners are untrusted rank last;
- optional dilation catches thin features at coarse levels;
- rounds are resumable.

The same machinery fits here, with the census's word compare replaced by the escape-strip label.

**Data** (all in `output/escape-strips/`; one JSON line per start: k, l, code, t, tDiv, tLast,
syz = [t, middle, closeness] of the 1e-13 run, agree, ms):
- `pilot-512.jsonl` and `pilot-1024.jsonl`: the whole wedge on the 512 and 1024 grids;
- `zoom-<name>.jsonl`: the windows arcs, shoe, band, tips, rings, ringcore and ringcore2. The `--zoom`
  spec for each is in `pilot.log`. Files are 0.1–0.8 GB, mostly the departing binary's syzygies.

**Tools:**
- `slop/escape-strips.ts`: run starts on a grid or a zoom window;
- `slop/escape-strips-map.ts`: whole-grid label statistics and maps;
- `slop/escape-strips-zoom.ts`: render a window and list its strips;
- `slop/escape-strips-orbit.ts`: follow single starts and print the ejected body's energy.
- `slop/escape-strips-sequence.ts`: the zoom-sequence figure, `maps/sequence.png`. Five nested panels: the
  trusted wedge map, then shoe, a crop of rings, ringcore and ringcore2, at 1×, 8×, 32×, 128× and 1024×, each
  with a box marking the next.

The dropped refinement plan left `slop/escape-strips-compact.ts`, `-profile.ts` and `-replay*.ts` (not
committed) and their outputs in `output/escape-strips/compact/` and `analysis/`.

**Costs.** About 60–100 starts per second on 18 workers in double precision. Deep zooms are slower, since
more starts run until they diverge.

**Questions for the plan:**
- **Refinement criterion.** Label differences, as the census does, or the smooth ejection energies, which
  allow interpolating edges below the grid spacing?
- **"Leave to chaos" rule.** For example: stop refining a cell when, after a level or two, its corners
  are mostly untrusted or have all-different labels.
- **Record format.** Store per-phase pair, turn count and ejection energy instead of every syzygy.
- **Precision.** Double precision is enough for the strips; the double-double runs are only needed near
  the island edges and deep levels.
- **Rendering.** How to draw strip edges from the refined data.

**State of the escape-wedge run.** The 64-digit pass is paused (`output/escape-wedge/paused.txt`) with
1,200 of 12,569 nodes done. Resume: remove `paused.txt`, then run
`julia -t 18 --project=slop/julia slop/julia/escape-wedge.jl --run` with `WEDGE_QD_CAP=600` and
`fill.txt` = "I3td I3qd".

## Toward a careful high-resolution picture (options to discuss)

Double precision is enough for the strips themselves, which makes them cheap: about 100 starts per second
on 18 workers, versus minutes per start for the 64-digit runs on the chaotic remainder.

| option | starts | time on 18 workers | what it gives |
|---|---|---|---|
| A. Whole wedge at 4096 | ≈ 2.2 M | ≈ 6 h | one global label map, 4× finer than now; strips to t ≈ 20–40 resolved; thin filaments still not |
| B. Whole wedge at 8192 | ≈ 8.8 M | ≈ 25 h | 8× finer |
| C. Boundary refinement | depends on boundary length; probably well under B | ? | sharp strip edges to any depth, cheap interiors |
| D. Deep windows | ≈ 4 M per 2048² window | ≈ 12 h each | 6–8 representative close-ups (arc tips, ring families, filaments) |

Option C is a quadtree: refine only cells whose corners differ in label, as the syzygy census does
(`slop/refine-census.ts`).

**Points to decide:**
- **Label.** Is the bound-pair sequence the right label, or should turn counts be included? With counts,
  each arc is its own strip; without them, the whole family is one label.
- **Picture.** Colour by escaper with escape-time shading, as now, or one colour per strip family, or
  both?
- **Record size.** Store less per start: the label, the turn counts and tLast rather than every syzygy. The
  zoom files are about 0.8 GB per 147k starts, mostly the spinning binary's syzygies.
- **Trust.** Starts that diverge in double precision stay black in this picture. The strips are where
  double precision is trustworthy, which is the point of this approach.
