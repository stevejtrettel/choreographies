# Initial conditions from papers

One JSON file per source table. Every file here appears automatically in the
"Initial conditions from papers" demo (`npm run dev`) and is validated by
`test/initial-conditions.test.ts`.

Enter numbers **exactly as printed**, as strings, so all published digits are
kept. Each entry's `kind` says how the paper parametrizes the state:

| kind | fields | state |
|---|---|---|
| `collinear-vertical` | `x`, `ydot` (one per body) | q_i = (x_i, 0), v_i = (0, ẏ_i) |
| `cartesian` | `q`, `v` (body-major, length 2N each) | as given |
| `suvakov` | `vx`, `vy` | bodies at (−1,0), (1,0), (0,0); velocities v, v, −2v |
| `free-fall` | `x`, `y` | bodies at rest at (−1/2, 0), (1/2, 0), (x, y) (Li–Liao brake orbits) |

Optional per entry: `period`, `duration` (suggested run length), `notes`.

```json
{
  "id": "short-id",
  "title": "Shown in the dropdown",
  "source": "Author, title, arXiv id, table number",
  "masses": [1, 1, 1],
  "notes": "Normalization, checks done on the numbers.",
  "orbits": [
    { "name": "…", "kind": "collinear-vertical", "x": ["…", "…", "…"], "ydot": ["…", "…", "…"] }
  ]
}
```

A new parametrization means a new `kind` in
`src/core/ics/initial-conditions.ts`, with a test.
