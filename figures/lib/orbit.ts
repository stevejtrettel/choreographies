// Orbits for drawing: integrate, keep samples dense enough to be exact on paper,
// and turn them into smooth Bézier curves.

import { readFileSync } from "node:fs";

import {
  Dop853, initialState, NBodySystem, RegularizedStepper, runLength, SyzygyDetector, TraceState, traceTo,
  type InitialCondition, type InitialConditionSet, type Stepper, type Syzygy,
} from "../../src/index.ts";
import type { Frame } from "./svg.ts";

/** One instant of an orbit: the state y = [q | v]. */
export interface Sample { readonly t: number; readonly y: Float64Array }

export interface DrawnOrbit {
  readonly name: string;
  readonly masses: number[];
  /** The time integrated over. */
  readonly duration: number;
  readonly samples: Sample[];
  readonly syzygies: Syzygy[];
  /** Largest speed at the end, relative to the largest speed met: ~0 at a brake instant. */
  readonly endSpeed: number;
  /** Closest approach of any two bodies. */
  readonly closest: number;
}

export function loadSet(file: string): InitialConditionSet {
  return JSON.parse(readFileSync(new URL(`../../data/ics/${file}`, import.meta.url), "utf8")) as InitialConditionSet;
}

/**
 * Integrate an entry of data/ics/ from its initial condition for `duration`
 * (default: its period). For a periodic brake orbit pass half the period: the
 * second half retraces the first, so the first is the whole picture.
 * Samples are at most `ds` apart in position: make it smaller than the
 * smallest feature to be drawn (a close encounter that will be enlarged).
 */
export function integrate(set: InitialConditionSet, ic: InitialCondition, duration?: number, tol = 1e-13, ds = 0.001): DrawnOrbit {
  const { masses, y0 } = initialState(set, ic);
  const T = duration ?? runLength(ic).period;
  if (T === undefined) throw new RangeError(`${ic.name}: no period, give a duration`);
  const system = new NBodySystem({ masses });
  // Three bodies: Levi-Civita coordinates for a close pair, so near-collisions are
  // integrated accurately (the free-fall orbits come within 1e-4 of collision).
  const N = masses.length;
  const stepper: Stepper = N === 3
    ? new RegularizedStepper(system, { rtol: tol, atol: tol })
    : new Dop853(system, { rtol: tol, atol: tol });
  stepper.reset(0, y0);

  const samples: Sample[] = [{ t: 0, y: Float64Array.from(y0) }], syzygies: Syzygy[] = [];
  const detector = N === 3 ? new SyzygyDetector() : null;
  detector?.begin(0, y0);
  let closest = Infinity, topSpeed = 0;
  const speed = (y: Float64Array) => { let s = 0; for (let k = 2 * N; k < 4 * N; k++) s = Math.max(s, Math.abs(y[k]!)); return s; };

  const trace = new TraceState(system.dimension);
  trace.begin(0, y0);
  const status = traceTo(stepper, T, trace, (t, y) => { samples.push({ t, y: Float64Array.from(y) }); }, {
    ds, dtMax: T / 300, positions: 2 * N,
    onStep: (s) => {
      if (detector) syzygies.push(...detector.scan(s));
      topSpeed = Math.max(topSpeed, speed(s.y));
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        closest = Math.min(closest, Math.hypot(s.y[2 * i]! - s.y[2 * j]!, s.y[2 * i + 1]! - s.y[2 * j + 1]!));
      }
    },
  });
  if (status !== "ok") throw new Error(`${ic.name}: ${status}`);
  // The stepper may have stepped past T; the last sample is at exactly T.
  return { name: ic.name, masses, duration: T, samples, syzygies, endSpeed: speed(samples.at(-1)!.y) / topSpeed, closest };
}

/** One cubic Bézier piece: its three remaining control points (the first is the previous end). */
type Cubic = readonly [number, number, number, number, number, number];

/**
 * The path of body `body` as cubic Bézier pieces.
 *
 * A solution of an ODE comes with its velocity, and a cubic is determined by
 * its two ends and the velocities there (Hermite interpolation): for a piece
 * from time a to b the inner control points are q(a) + v(a)(b − a)/3 and
 * q(b) − v(b)(b − a)/3. Pieces are made as long as possible while staying
 * within `tolerance` of every sample they skip, so the curve is smooth at any
 * magnification with a few hundred numbers rather than thousands of points.
 */
export function bodyPath(samples: readonly Sample[], body: number, tolerance: number): { start: [number, number]; pieces: Cubic[] } {
  const N = samples[0]!.y.length / 4, ix = 2 * body, iv = 2 * N + 2 * body;
  const q = (s: Sample): [number, number] => [s.y[ix]!, s.y[ix + 1]!];

  // Does the Hermite cubic from sample i to sample j pass within tolerance of the samples between?
  const fits = (i: number, j: number): boolean => {
    const a = samples[i]!, b = samples[j]!, h = b.t - a.t;
    for (let m = i + 1; m < j; m++) {
      const s = samples[m]!, u = (s.t - a.t) / h, w = 1 - u;
      for (let c = 0; c < 2; c++) {
        const p0 = a.y[ix + c]!, p3 = b.y[ix + c]!;
        const p1 = p0 + (a.y[iv + c]! * h) / 3, p2 = p3 - (b.y[iv + c]! * h) / 3;
        const value = w * w * w * p0 + 3 * w * w * u * p1 + 3 * w * u * u * p2 + u * u * u * p3;
        if (Math.abs(value - s.y[ix + c]!) > tolerance) return false;
      }
    }
    return true;
  };

  const pieces: Cubic[] = [];
  let i = 0;
  while (i < samples.length - 1) {
    // Grow the piece by doubling, then back off to the last length that fits.
    let step = 1;
    while (i + 2 * step < samples.length && fits(i, i + 2 * step)) step *= 2;
    let j = Math.min(samples.length - 1, i + 2 * step);
    while (j > i + step && !fits(i, j)) j--;
    const a = samples[i]!, b = samples[j]!, h = b.t - a.t;
    pieces.push([
      a.y[ix]! + (a.y[iv]! * h) / 3, a.y[ix + 1]! + (a.y[iv + 1]! * h) / 3,
      b.y[ix]! - (b.y[iv]! * h) / 3, b.y[ix + 1]! - (b.y[iv + 1]! * h) / 3,
      b.y[ix]!, b.y[ix + 1]!,
    ]);
    i = j;
  }
  return { start: q(samples[0]!), pieces };
}

/** The SVG path data of a body's curve, in the page coordinates of `frame`. */
export function bodyPathData(samples: readonly Sample[], body: number, frame: Frame, tolerancePt = 0.02): string {
  const { start, pieces } = bodyPath(samples, body, tolerancePt / frame.scale);
  let d = `M${frame.p(start[0], start[1])}`;
  for (const c of pieces) d += `C${frame.p(c[0], c[1])} ${frame.p(c[2], c[3])} ${frame.p(c[4], c[5])}`;
  return d;
}

/** The bounding box of the positions of all bodies over all samples. */
export function extent(samples: readonly Sample[]): { x0: number; y0: number; x1: number; y1: number } {
  const N = samples[0]!.y.length / 4;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of samples) for (let i = 0; i < N; i++) {
    const x = s.y[2 * i]!, y = s.y[2 * i + 1]!;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
}

/** The positions of the bodies at a sample, as [x, y] pairs. */
export const positions = (s: Sample): [number, number][] =>
  Array.from({ length: s.y.length / 4 }, (_, i) => [s.y[2 * i]!, s.y[2 * i + 1]!] as [number, number]);

/** A polygon's SVG points attribute in the page coordinates of `frame`. */
export const polygonPoints = (pts: readonly (readonly [number, number])[], frame: Frame): string =>
  pts.map(([x, y]) => frame.p(x, y)).join(" ");

/** The free-fall start with the bodies at rest at (−1/2, 0), (1/2, 0), (x, y), as an entry to integrate. */
export function freeFall(x: number, y: number): { set: InitialConditionSet; ic: InitialCondition } {
  const ic: InitialCondition = { name: `free fall from (${x}, ${y})`, kind: "free-fall", x, y };
  return { set: { id: "free-fall", title: "", source: "", masses: [1, 1, 1], orbits: [ic] }, ic };
}
