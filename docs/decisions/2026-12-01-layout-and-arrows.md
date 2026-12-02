# Repository layout and dependency arrows

Date: 2026-12-01. Status: accepted. Carried out by [the refactor plan](../plans/refactor.md);
until its moves are done, `compute/` is still `escape-engine/`.

## Decision

Two folders are libraries; the others use them, hold data or docs, or are unreviewed. Every
folder has one role:

| Folder | Language | Role |
|---|---|---|
| `src/` | TS | **library**: the math and live computation; no DOM, no Node APIs |
| `viz/` | TS | live renderers: canvas, WebGL/three.js, pan-zoom, workers (browser) |
| `examples/` | TS | web pages and the talk |
| `figures/` | TS | scripts that write static paper figures |
| `test/` | TS | tests |
| `compute/` | Julia | **library**: offline and high-precision computation; a core and one folder per study, with its own tests |
| `scripts/` | glue | Python, page builds, shell |
| `data/` | — | committed inputs and published results (see [data rules](2026-12-01-data.md)) |
| `output/` | — | everything generated; ignored by git |
| `docs/` | — | plans and decisions |
| `slop/` | any | unreviewed experiments (see [slop rule](2026-12-01-slop.md)) |

Imports run one way:

```
viz      → src
figures  → src
examples → viz, src
scripts  → src
test     → anything it tests, except slop
```

- Live code (`viz/`, `examples/`) and static code (`figures/`) never import each other.
- Nothing outside `slop/` imports `slop/`.
- TypeScript and Julia never call each other. They meet only through files whose formats are
  written down: data in `data/`, and test fixtures that make the two libraries agree.

## Why

- A folder's role tells you what it may depend on and where new code goes.
- `src/` stays free of the DOM and Node, so the same math runs in a page, a worker, a figure
  script or a test.
- One-way arrows keep the core usable on its own and make breakage local.
- Keeping TS and Julia apart (two deliberate implementations, checked against each other by tests)
  avoids a cross-language build.

## Consequences

- A test (`test/layers.test.ts`) reads every import and enforces these arrows. Current violations
  are listed in it as named exceptions and deleted as they are fixed.
- `src/` is typechecked without DOM and Node types.
- New folders (e.g. a shared drawing layer, offline TS tools) are added by a new decision when
  a real need appears.
