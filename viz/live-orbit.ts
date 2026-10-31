// Shared by the examples: integrate an N-body state live and draw it in an
// OrbitView. Trails are sampled by distance (traceTo), so close encounters stay
// smooth. If the integration stops (e.g. a near-collision collapses the step
// size), a one-line message appears in `overlay`.
//
// Periodic orbits: given a period T, the integration runs exactly to T and then
// starts over from y0, so a periodic orbit loops forever without drifting.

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
}

export class LiveOrbit {
  private readonly view: OrbitView;
  private readonly overlay: HTMLElement;
  private readonly options: LiveOrbitOptions;
  private system: NBodySystem | null = null;
  private stepper: Dop853 | null = null;
  private trace: TraceState | null = null;
  private y = new Float64Array(0);
  private y0 = new Float64Array(0);
  private period: number | null = null;
  private bounds: Bounds = { xmin: -1, xmax: 1, ymin: -1, ymax: 1 };
  private simT = 0;
  private status: SampleStatus = "ok";
  private lastFrame: number | null = null;

  constructor(container: HTMLElement, overlay: HTMLElement, options: LiveOrbitOptions) {
    this.overlay = overlay;
    this.options = options;
    this.view = new OrbitView(container, currentTheme(), options.trailLength !== undefined ? { trailLength: options.trailLength } : {});
    onThemeChange((t) => this.view.applyTheme(t));
    requestAnimationFrame((now) => this.frame(now));
  }

  /**
   * Start integrating state y0 = [q | v] for the given masses, drawn in
   * `bounds`. With a `period`, restart from y0 every time t reaches it.
   */
  start(masses: readonly number[], y0: Float64Array, bounds: Bounds, period?: number): void {
    this.system = nBodySystem({ masses: [...masses] });
    this.stepper = new Dop853(this.system.odeSystem(), { rtol: this.options.tolerance, atol: this.options.tolerance });
    this.stepper.reset(0, y0);
    this.trace = new TraceState(y0.length);
    this.trace.begin(0, y0);
    this.y = Float64Array.from(y0);
    this.y0 = Float64Array.from(y0);
    this.period = period !== undefined && period > 0 ? period : null;
    this.bounds = bounds;
    this.simT = 0;
    this.status = "ok";
    this.overlay.hidden = true;
    this.view.setBodyCount(this.system.bodies);
    this.view.setBounds(bounds);
    this.view.push(this.y);
  }

  private frame(now: number): void {
    // The clock starts at the first frame's own timestamp.
    const dt = this.lastFrame === null ? 0 : Math.min(Math.max(0, (now - this.lastFrame) / 1000), 0.1);
    this.lastFrame = now;
    const { system, stepper, trace } = this;
    if (system !== null && stepper !== null && trace !== null && this.status === "ok") {
      let target = this.simT + this.options.speed * dt;
      const span = Math.max(this.bounds.xmax - this.bounds.xmin, this.bounds.ymax - this.bounds.ymin);
      const emit = (_t: number, s: Float64Array) => { this.y.set(s); this.view.push(this.y); };
      const opts = { ds: 0.003 * span, dtMax: 0.05, positions: 2 * system.bodies };
      // Finish each full period exactly, then start over from y0 (no drift).
      while (this.period !== null && target >= this.period && this.status === "ok") {
        this.status = traceTo(stepper, this.period, trace, emit, opts);
        if (this.status !== "ok") break;
        stepper.reset(0, this.y0);
        trace.begin(0, this.y0);
        target -= this.period;
      }
      if (this.status === "ok") this.status = traceTo(stepper, target, trace, emit, opts);
      this.simT = target;
      if (this.status !== "ok") {
        this.overlay.hidden = false;
        this.overlay.textContent = `Integration stopped at t = ${stepper.t.toFixed(6)} (${this.status}).`;
      }
    }
    this.view.render();
    requestAnimationFrame((t) => this.frame(t));
  }
}
