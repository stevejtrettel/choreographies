# choreographies

Tools for finding, refining, analyzing, and visualizing periodic
solutions of the planar N-body problem, especially choreographies.
A collaboration between Steve Trettel and Richard Montgomery.

Early days. Start with [`docs/plans/plan.md`](docs/plans/plan.md).

## Layout

```text
src/core/     numerics: no DOM, no Node APIs (checked by tsconfig.core.json)
src/viz/      three.js / SVG views; they draw data from core, no numerics
demos/        browser pages (Vite) wiring core → viz
examples/     Node scripts
test/         one *.test.ts per module, run with node --test
docs/plans/      exploratory design notes, which change often
docs/decisions/  accepted decisions, which are dated and binding
```

## Running

```bash
npm install
npm run typecheck        # strict TS, no emit; core is checked without DOM/Node types
npm test                 # node --test on test/*.test.ts
npm run dev              # live demos in the browser (Vite), opens /live/
npm run example:orbits   # Node example: statistics + examples/out/orbits.svg
```

The live demo accepts URL parameters: `?orbit=moth-1&speed=10&tol=1e-9`, or
`?vx=0.3&vy=0.5` for a point of the initial-condition plane.

There is no build step: Node runs the `.ts` sources directly.
