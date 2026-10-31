// Shared by the examples: integrate an N-body state live and draw it in an
// OrbitView. Trails are sampled by distance (traceTo), so close encounters stay
// smooth. If the integration stops (e.g. a near-collision collapses the step
// size), a one-line message appears in `overlay`.
//
// Periodic orbits: given a period T, the integration runs exactly to T and then
// starts over, so a periodic orbit loops forever without drifting. A relative
// periodic orbit (y(T) = R(θ) y(0), rotating about the center of mass) can be
// drawn in either frame:
//   inertial: restart from R(θ) times the previous start, so the orbit turns by θ per period;
//   rotating: restart from y(0) and draw R(−θ t/T) y(t), in which the orbit closes.
//             The background axes are the inertial x and y directions, so they turn
//             by −θ per period.

import {
  Dop853, nBodySystem, TraceState, traceTo, type NBodySystem, type SampleStatus,
} from "../src/index.ts";
import { OrbitView, type Bounds } from "./orbit-view.ts";
import { currentTheme, onThemeChange } from "./theme.ts";

export interface LiveOrbitOptions {
  /** Time units per second of wall-clock time. */
  readonly speed: number;
  /** rtol = atol for DOP853. */
  readonly tolerance: number;
  readonly trailLength?: number;
  /** Draw the trails as dots at the accepted integrator steps instead of curves. Default false. */
  readonly showSteps?: boolean;
  /** Called with every state drawn (each trail sample, and the start), e.g. to feed a second view. */
  readonly onSample?: (y: Float64Array) => void;
}

/** How to loop a (relative) periodic orbit. */
export interface Loop {
  readonly period: number;
  /** θ with y(T) = R(θ) y(0). Default 0. */
  readonly rotation?: number;
  /** Frame to draw a relative periodic orbit in. Default "inertial". */
  readonly frame?: "inertial" | "rotating";
  /** Called at the end of every period with max |y(T) − R(θ) y(0)|. */
  readonly onPeriod?: (closure: number) => void;
}

export class LiveOrbit {
  private readonly view: OrbitView;
  private readonly overlay: HTMLElement;
  private readonly options: LiveOrbitOptions;
  private system: NBodySystem | null = null;
  private stepper: Dop853 | null = null;
  private trace: TraceState | null = null;
  private y = new Float64Array(0);
  // The state the current period started from, and where the next one starts.
  private start0 = new Float64Array(0);
  private next = new Float64Array(0);
  private loop: Loop | null = null;
  // Accepted steps not yet reached by the drawn trail (the stepper runs ahead of
  // the frame time); each becomes a dot once the trail gets there.
  private pendingSteps: { t: number; y: Float64Array }[] = [];
  private bounds: Bounds = { xmin: -1, xmax: 1, ymin: -1, ymax: 1 };
  private simT = 0;
  private periods = 0; // full periods completed since start()
  private status: SampleStatus = "ok";
  private lastFrame: number | null = null;
  private speed: number;

  constructor(container: HTMLElement, overlay: HTMLElement, options: LiveOrbitOptions) {
    this.overlay = overlay;
    this.options = options;
    this.speed = options.speed;
    this.view = new OrbitView(container, currentTheme(), options.trailLength !== undefined ? { trailLength: options.trailLength } : {});
    onThemeChange((t) => this.view.applyTheme(t));
    this.view.setDotsVisible(options.showSteps ?? false);
    requestAnimationFrame((now) => this.frame(now));
  }

  /**
   * Start integrating state y0 = [q | v] for the given masses, drawn in
   * `bounds`. With a `loop`, start over at the end of every period.
   */
  start(masses: readonly number[], y0: Float64Array, bounds: Bounds, loop?: Loop): void {
    this.system = nBodySystem({ masses: [...masses] });
    this.stepper = new Dop853(this.system.odeSystem(), { rtol: this.options.tolerance, atol: this.options.tolerance });
    this.stepper.reset(0, y0);
    this.trace = new TraceState(y0.length);
    this.trace.begin(0, y0);
    this.y = Float64Array.from(y0);
    this.start0 = Float64Array.from(y0);
    this.next = new Float64Array(y0.length);
    this.loop = loop !== undefined && loop.period > 0 ? loop : null;
    this.bounds = bounds;
    this.simT = 0;
    this.periods = 0;
    this.view.setAxesAngle(0);
    this.pendingSteps = [];
    this.status = "ok";
    this.overlay.hidden = true;
    this.view.setBodyCount(this.system.bodies, masses);
    this.view.setBounds(bounds);
    this.view.push(this.y);
    this.options.onSample?.(this.y);
  }

  /** Draw the trails as dots at the accepted integrator steps (true) or as curves (false). */
  setShowSteps(show: boolean): void {
    this.view.setDotsVisible(show);
  }

  /** Time units per second of wall-clock time. */
  setSpeed(speed: number): void {
    this.speed = speed;
  }

  /** The angle to turn the state at time t (within a period) by before drawing it. */
  private drawAngle(t: number): number {
    const l = this.loop;
    return l !== null && l.frame === "rotating" && l.rotation !== undefined ? (-l.rotation * t) / l.period : 0;
  }

  private frame(now: number): void {
    // The clock starts at the first frame's own timestamp.
    const dt = this.lastFrame === null ? 0 : Math.min(Math.max(0, (now - this.lastFrame) / 1000), 0.1);
    this.lastFrame = now;
    const { system, stepper, trace } = this;
    if (system !== null && stepper !== null && trace !== null && this.status === "ok") {
      let target = this.simT + this.speed * dt;
      const span = Math.max(this.bounds.xmax - this.bounds.xmin, this.bounds.ymax - this.bounds.ymin);
      const draw = (t: number, s: Float64Array, out: Float64Array) => {
        const a = this.drawAngle(t);
        if (a === 0) out.set(s); else system.rotateAboutCenterOfMass(s, a, out);
      };
      const dot = new Float64Array(this.y.length);
      const emit = (t: number, s: Float64Array) => {
        while (this.pendingSteps.length > 0 && this.pendingSteps[0]!.t <= t) {
          const p = this.pendingSteps.shift()!;
          draw(p.t, p.y, dot);
          this.view.pushDot(dot);
        }
        draw(t, s, this.y);
        this.view.push(this.y);
        this.options.onSample?.(this.y);
      };
      // Trail samples come from dense output (spaced by distance); each accepted
      // step also gets a dot, so the integrator's actual steps can be shown.
      const opts = {
        ds: 0.003 * span, dtMax: 0.05, positions: 2 * system.bodies,
        onStep: () => this.pendingSteps.push({ t: stepper.t, y: stepper.y.slice() }),
      };
      // Finish each full period exactly, then start over (no drift).
      const loop = this.loop;
      while (loop !== null && target >= loop.period && this.status === "ok") {
        this.status = traceTo(stepper, loop.period, trace, emit, opts);
        if (this.status !== "ok") break;
        // Where the orbit should be now: R(θ) times where this period started.
        // (The stepper may have stepped past T; y(T) comes from dense output.)
        const theta = loop.rotation ?? 0;
        system.rotateAboutCenterOfMass(this.start0, theta, this.next);
        stepper.interpolate(loop.period, dot);
        let closure = 0;
        for (let k = 0; k < this.next.length; k++) closure = Math.max(closure, Math.abs(dot[k]! - this.next[k]!));
        loop.onPeriod?.(closure);
        // Inertial frame: carry on from R(θ) y(0). Rotating frame: back to y(0).
        if (loop.frame !== "rotating") this.start0.set(this.next);
        stepper.reset(0, this.start0);
        trace.begin(0, this.start0);
        this.pendingSteps = []; // steps past T belong to the discarded continuation
        target -= loop.period;
        this.periods += 1;
      }
      if (this.status === "ok") this.status = traceTo(stepper, target, trace, emit, opts);
      this.simT = target;
      // The inertial axes, seen from the rotating frame: R(−θ (k + t/T)) after k periods.
      if (loop !== null) this.view.setAxesAngle(this.drawAngle(target) - (loop.frame === "rotating" ? (loop.rotation ?? 0) * this.periods : 0));
      if (this.status !== "ok") {
        this.overlay.hidden = false;
        this.overlay.textContent = `Integration stopped at t = ${stepper.t.toFixed(6)} (${this.status}).`;
      }
    }
    this.view.render();
    requestAnimationFrame((t) => this.frame(t));
  }
}
