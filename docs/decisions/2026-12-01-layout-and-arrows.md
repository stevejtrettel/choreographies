# Repository layout and dependency arrows

Date: 2026-12-01. Status: accepted. Carried out by [the refactor plan](../plans/refactor.md);
until its moves are done, some folders below do not exist yet.

## Decision

Every folder has one role:

| Folder | Language | Role |
|---|---|---|
| `src/` | TS | the math library and live computation; no DOM, no Node APIs |
| `draw/` | TS | pure drawing math: projections, color, fields → pixels, paths, SVG; no DOM, no Node APIs |
| `viz/` | TS | live renderers: canvas, WebGL/three.js, pan-zoom, workers (browser) |
| `pages/` | TS | web pages and the talk (renamed from `examples/`) |
| `figures/` | TS | scripts that write static paper figures |
| `tools/` | TS | offline producers of data, reusing the live code |
| `test/` | TS | tests |
| `compute/` | Julia | offline computation: a shared core and one folder per study, with its own tests |
| `scripts/` | glue | Python, page builds, shell |
| `data/` | — | committed inputs and published results (see [data rules](2026-12-01-data.md)) |
| `output/` | — | everything generated; ignored by git |
| `docs/` | — | plans and decisions |
| `slop/` | any | unreviewed experiments (see [slop rule](2026-12-01-slop.md)) |

Imports run one way:

```
draw    → src
viz     → draw, src
figures → draw, src
pages   → viz, draw, src
tools   → draw, src
test    → anything it tests, except slop
```

- Live code (`viz/`, `pages/`) and static code (`figures/`) never import each other.
- Nothing outside `slop/` imports `slop/`.
- TypeScript and Julia never call each other. They meet only through files in `data/` and
  `output/`, whose formats are written down.
- Constants needed by more than one language (e.g. the DOP853 coefficients) live once, as JSON in
  `data/constants/`.

## Why

- A folder's role tells you what it may depend on and where new code goes.
- `src/` and `draw/` stay free of the DOM and Node, so the same math runs in a page, a worker, a
  figure script or an offline tool.
- One-way arrows keep the core usable on its own and make breakage local.
- Keeping TS and Julia apart (two deliberate implementations, checked against each other by tests)
  avoids a cross-language build.

## Consequences

- A test (`test/layers.test.ts`) reads every import and enforces these arrows. Current violations
  are listed in it as named exceptions and deleted as they are fixed.
- `src/` and `draw/` are each typechecked without DOM and Node types.
