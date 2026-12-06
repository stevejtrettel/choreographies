# Tonight's census runs (2026-12-04)

Three runs with the refinement census (`slop/refine-census.ts`), one after another on
this machine (10 cores, 9 workers). Output in `output/refine/<name>/` (not in git).

## 1. The 11 sets near E (the paper's §6 and Fig. 9)

The paper (§6) points to the cylinder set 11 near the Euler point E1: a thin sliver
along the obtuse isosceles line, the Anosova domain's left edge x = 0, widest at E,
with more 11 sets found by zooming in on that line ("stutters approaching E"). Fig. 9 is
meant to show it stretched 100× across the line. The census in the repo (finest pixel
5.3e-5) and the raw survey (finest spacing 3.9e-5, old computer's
`~/Desktop/choreographies/output/refine/`) don't resolve it.

Pilot (`pilot-11`, x up to 3e-4, y up to 0.12, spacing 2e-5): the sliver is there, about
5–7e-5 wide all the way up the window, about 1.4e-4 near E. It runs past y = 0.12, so the
run takes the whole edge.

**The lattice must not touch x = 0.** Exactly isosceles starts all failed (stalled to the
per-start time cap) and cut the rate from 2,750 to 43 starts/s. The window starts half a
finest step off the edge.

## 2–3. Cylinder sets for unequal masses (the paper's §7)

At the masses of the escape engine's runs (branch `escape-engine`, Julia), on the
engine's disk and lattice, so cylinder sets and escape maps match point for point:
(2, 2, 1) on the lower half disk (mirror symmetry), (1, 1.1, 1.21) on the whole disk.
Starts: `slop/census-disc.ts`, a port of the engine's start map; masses scaled to total 3.

Checked: at equal masses, 60 random disk starts give the same 12-letter words as the
census start of the same triangle folded into the Anosova region (60 of 60).
Pilots (`pilot-221`, `pilot-1121`, 12 letters, 3 levels): about 2,300 starts/s; the
first two letters give six clean sectors.

Lessons from the survey (2026-11-01) and the escape engine, built in:
- refine only cells whose corners differ (as before);
- a low, fixed letter target (15, not 25): the figures need about 8; the survey spent
  its budget splitting at letters 15–17 everywhere;
- per-start cap 15 s, jobs of 200, cells with an untrusted corner refined last (the
  survey's mid-run fixes);
- dilation at the two coarsest levels, so thin strands between coarse corners are found;
- level-0 spacing √2/2^8 (the engine's level 8), down 7 levels to √2/2^15.

## The commands

```
node slop/refine-census.ts init eleven --window=0.000000078125,0,0.000300078125,0.8660254 --spacing=0.00002 --levels=7 --letters=15 --workers=9 --job=200 --round=50000 --max-seconds=15 --dilate-levels=2
node slop/refine-census.ts init disc-221 --masses=2,2,1 --spacing=0.0055242717280199 --levels=7 --letters=15 --workers=9 --job=200 --round=50000 --max-seconds=15 --dilate-levels=2
node slop/refine-census.ts init disc-1121 --masses=1,1.1,1.21 --spacing=0.0055242717280199 --levels=7 --letters=15 --workers=9 --job=200 --round=50000 --max-seconds=15 --dilate-levels=2
nohup caffeinate -is sh -c 'node slop/refine-census.ts run eleven --hours=1.5; node slop/refine-census.ts run disc-221 --hours=3; node slop/refine-census.ts run disc-1121 --hours=3.5' > /dev/null 2>&1 &
```

The 11 run was started early, 2026-12-04 afternoon (1 h budget).

Also overnight, shallow (preliminary pictures): the escape engine's other masses, so every
mass ratio with an escape map gets a cylinder map too. (1, 1, 2) on the lower half disk,
(1, 2, 4) on the whole disk; 3 levels are enough for a figure-size picture:

```
node slop/refine-census.ts init disc-112 --masses=1,1,2 --spacing=0.0055242717280199 --levels=3 --letters=12 --workers=9 --job=200 --round=50000 --max-seconds=15 --dilate-levels=2
node slop/refine-census.ts init disc-124 --masses=1,2,4 --spacing=0.0055242717280199 --levels=3 --letters=12 --workers=9 --job=200 --round=50000 --max-seconds=15 --dilate-levels=2
```

## What actually ran (2026-12-04/05)

- `eleven`: 1 h, done. The 11 set near E is a curved wedge from E (about 1e-4 wide) to a tip
  on the isosceles line at y ≈ 0.18.
- `eleven-near` (x 1e-7 to 1e-5, y 0.15 to 0.2): 24 min. Confirms the tip at y ≈ 0.182 and no
  11 above it down to 1e-7.
- The 11 readings in the column nearest the edge (x ≈ 8e-8) above y ≈ 0.4 are a precision
  artifact: there bodies 2 and 3 pass within about 4e-9 of each other, and runs at different
  tolerances disagree on whether they pass at all. Double precision holds to about x = 1e-7;
  closer needs double-double.
- The 6-hour queue (started 2026-12-05 09:01 UTC, log `output/refine/night-2026-12-05.log`):
  disc-221 1.5 h (7 levels, 15 letters), disc-1121 1.75 h (same), disc-112 and disc-124
  0.75 h each (4 levels, 12 letters), eleven-line 0.75 h (the stutter search: x 1e-7 to 1e-5,
  y 0.2 to L), then eleven resumed 0.5 h.
- A note for next time: in zsh a variable holding several options is not split into words;
  write the options out (a first launch got "null workers" and did nothing).

## Queued for later: the notches at the binary collisions

The disc runs left out starts whose triangle's shortest side is under 5% of its longest
(`--exclude=0.05`): grey notches on the rim at the three binary collisions. Expected inside: a
tight pair alternating, words ijij… (as next to B in the Anosova census, where Fig. 5 fills its
hole that way). Steve (2026-12-05): compute them, or at least plenty of points in them, to make
sure nothing strange happens there. Plan: per mass ratio, a run in a small window (u, v) around
each notch with a much smaller --exclude (e.g. 0.005), and a check that the words just inside
agree with the rim of the notch and with the ijij… expectation.

Watch: `tail output/refine/<name>/progress.log`, or `node slop/refine-census.ts status <name>`.
A stopped run resumes with the same `run` command.
