# Raw indexing over flat buffers in core

Date: 2026-10-30. Status: accepted, "for now". Revisit if setup or
analysis code gets clumsy.

## Decision

Numerical code in `src/core` reads and writes `Float64Array`s by direct
index arithmetic. There are no view objects (`Vec2`-style windows onto a buffer).

Planar positions of N bodies are stored body-major and interleaved:

    q = [x_0, y_0, x_1, y_1, …, x_{N-1}, y_{N-1}]      (length 2N)

Body `i` is at `q[2*i]`, `q[2*i + 1]`. Velocities, accelerations, forces,
and gradients with respect to positions use the same layout.

## Why

Benchmark of the planar N-body force kernel (Node 26, 2026-10-30), in ns per pair:

| | N = 3 | N = 10 | N = 100 |
|---|---|---|---|
| raw indexing | 8.5 | 3.6 | 3.3 |
| views, reused | 14.4 (1.7×) | 6.9 (1.9×) | 5.4 (1.6×) |
| views, allocated per call | 26.2 (3.1×) | 8.4 (2.3×) | 5.5 (1.7×) |

- For x, y data, views barely improve readability:
  `q[2*j] - q[2*i]` vs `Q[j].x - Q[i].x`.
- Views cost about 2× in hot kernels, and allocating views per call (an
  easy mistake) costs up to 3× at N = 3, our most common case.
- Views need a space/view layer to design and maintain.
- A convenience layer can be added *on top* later without touching the
  kernels. Removing views once everything depends on them would be hard.

## Consequences

- Each kernel documents the layout it expects.
- If a friendlier API is added for setting up problems or reading results, it
  wraps the kernels and never sits inside hot loops.
- Phase-space state layout (e.g. `[q | v]`) is decided separately, together
  with the integrator interface.
