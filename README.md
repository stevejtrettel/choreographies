# choreographies

Tools for finding, refining, analyzing, and visualizing solutions of the
planar N-body problem: choreographies and other periodic orbits, brake orbits
and syzygies. A collaboration between Steve Trettel and Richard Montgomery.

## Running

```bash
npm install
npm run dev          # the examples in the browser: a main page with one card per example
npm test             # tests (node --test)
npm run typecheck    # strict TypeScript; src/ is also checked without DOM/Node types
npm run slop         # the experimental pages in slop/
npm run figures      # the paper's figures, to figures/out/ (see figures/README.md)
```

There is no build step: Node runs the `.ts` sources directly.

- **To add initial conditions** (e.g. from a paper's table), drop a JSON file
  in `data/ics/` (format in its README). It appears in the examples' dropdowns
  and is checked by the tests.
- **Examples take URL parameters,** e.g. `/free-fall/?x=0.25&y=0.36&speed=2`.

## Layout

```text
src/        the mathematics: model, integrator, coordinates, initial conditions
            (no DOM, no Node APIs; checked by src/tsconfig.json)
viz/        drawing: orbit view, region picker, shape sphere, theme, live runner
examples/   pages; examples/index.html lists one card per folder
figures/    scripts that draw the paper's figures; figures/out/ holds the PDFs
data/       inputs as JSON; data/ics/ holds initial conditions from papers
test/       tests of src/
docs/       plans and decisions; index in docs/README.md
slop/       experiments and one-off scripts (see slop/README.md)
output/     everything generated: images, results, builds (gitignored)
```

Dependencies run one way: `examples/ → viz/ → src/`, and `figures/ → src/`. Code in `slop/` may use
anything; nothing else uses `slop/`.

Start with [`docs/README.md`](docs/README.md) for the plans and decisions.
