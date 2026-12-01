# Prototypes

Slop versions of machinery that may later move into `src/` (with tests). One folder
per topic, each with a `NOTES.md`: the math, the decisions and why, the checks, and a
dated log of results. Steve reads these before anything is promoted.

Rules:
- Nothing outside a prototype imports from it (prototypes may import `src/`).
- Not typechecked or tested; run with `node slop/prototypes/<topic>/<script>.ts`.
- When something is promoted, its notes say where it went.

| Folder | What | Status |
|---|---|---|
| `floquet/` | Monodromy and Floquet multipliers (linear stability) of periodic orbits, via Cartesian and Lemaître variational equations; trace test | started 2026-11-19 |
| `section/` | The İ = 0 Poincaré section around the 3–4–2 progenitor: collinear first (tori as closed curves, rotation numbers) | started 2026-11-20 |
| `eight-section/` | Simó's figure-eight section (syzygy passages, his 2D slice 𝒞₂): survival scan to check against his fig. 2 | started 2026-11-21 |
| `eight-demo/` | The figure-eight demo as it grew (design history, NOTES §1–23) and research around it: two-frequency analysis, resonances, the Simó comparison page and PDF | started 2026-11-22; page superseded by section-demo |
| `section-demo/` | The section demo, generic: scene files (the eight first), starts map, orbit, section view, stored or live tori; the clean form of eight-demo | started 2026-11-22 |
| `periodic-newton/` | Periodic brake orbits rebuilt from the ground up: H_k(x, y) = shape velocity at the k-th return, 2D Newton, shotgun over the island and triangle, Li–Liao equal-mass check, path animations | started 2026-11-24 |
| `mass-survey/` | For every mass ratio: the collinear brake orbits, their exact stability along / off the line, and the size of the island around each stable one; a big new island at 0.32 : 0.32 : 0.36 | started 2026-11-25 |
