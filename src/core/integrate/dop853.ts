// DOP853: explicit Runge–Kutta 8(5,3) with order-7 dense output (Hairer).
// Algorithm: docs/plans/dop853.md. Build plan: docs/plans/integrator-build.md.
//
// STUB: the options and the class shape are fixed so tests compile.
// The implementation is build steps B–E.

import type { OdeSystem, StepStats, StepStatus, Stepper } from "./types.ts";

export interface Dop853Options {
  /** Relative tolerance. Required. */
  rtol: number;
  /** Absolute tolerance: a scalar, or one per error component (length errorDimension). Required. */
  atol: number | Float64Array;
  /** Maximum step magnitude. Default Infinity. */
  hmax?: number;
  /** Safety factor in step-size prediction (Hairer `safe`). Default 0.9. */
  safety?: number;
  /** Lower bound on hnew/h (Hairer `fac1`). Default 0.333. */
  minFactor?: number;
  /** Upper bound on hnew/h (Hairer `fac2`). Default 6. */
  maxFactor?: number;
  /** Lund stabilization exponent (Hairer `beta`). Default 0. */
  beta?: number;
  /** Kahan-compensated update y ← y + Δ. Default true. */
  compensated?: boolean;
  /** Consecutive rejections allowed within one step() call. Default 50. */
  maxRejections?: number;
  /** No error control: every step has size h0. Default false. */
  fixedStep?: boolean;
}

const notYet = (what: string): never => {
  throw new Error(`Dop853.${what}: not implemented yet`);
};

export class Dop853 implements Stepper {
  readonly system: OdeSystem;

  constructor(system: OdeSystem, _options: Dop853Options) {
    this.system = system;
  }

  get t(): number { return notYet("t"); }
  get y(): Float64Array { return notYet("y"); }
  get tPrev(): number { return notYet("tPrev"); }
  get hNext(): number { return notYet("hNext"); }
  get stats(): Readonly<StepStats> { return notYet("stats"); }

  reset(_t0: number, _y0: Float64Array, _direction: 1 | -1 = 1, _h0?: number): void { notYet("reset"); }
  step(_tLimit?: number): StepStatus { return notYet("step"); }
  interpolate(_t: number, _out: Float64Array): void { notYet("interpolate"); }
  rewind(): void { notYet("rewind"); }
}
