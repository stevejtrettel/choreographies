// Integrators side by side: one three-body start integrated by each, on one
// clock in physical time, at the same tolerance, each in its own pane. Each is
// drawn as dots at its accepted steps, dark where the step was taken in
// regularized coordinates. The chart shows chosen differences
// max |q_a(t) − q_b(t)| at every frame while both runs are going, and marks
// where a run stops. It says how far apart the runs are, not which one is right.

import { NBodySystem, PhysicalTimeStepper, RegularizedStepper, TraceState, traceTo, type SampleStatus, type Stepper } from "../../src/index.ts";
import { LineChart } from "../../viz/line-chart.ts";
import { stopMessage } from "../../viz/live-orbit.ts";
import { OrbitView, type Bounds } from "../../viz/orbit-view.ts";
import type { Theme } from "../../viz/theme.ts";

const TRAIL = 2000;

/** An integrator to compare: how to build its Stepper for a system and tolerance. */
export interface Integrator {
  readonly name: string;
  create(system: NBodySystem, tolerance: number): Stepper;
}

/** One chart curve: max |q_a − q_b| for integrators a and b (indices). */
export interface Difference {
  readonly a: number;
  readonly b: number;
  /** Needed with more than one difference (legend, end label). */
  readonly label?: string;
  readonly color?: string;
}

export interface ComparisonOptions {
  readonly masses: readonly number[];
  readonly tolerance: number;
  readonly integrators: readonly Integrator[];
  readonly differences: readonly Difference[];
  readonly yLabel: string;
}

/** Each pane: where the orbit is drawn, and where its counts go. */
export interface Pane {
  readonly view: HTMLElement;
  readonly label: HTMLElement;
}

interface Run {
  readonly integrator: Integrator;
  readonly view: OrbitView;
  readonly label: HTMLElement;
  stepper: Stepper | null;
  trace: TraceState | null;
  status: SampleStatus;
  stopped: boolean; // its stop has been marked on the chart
  // Accepted steps not yet reached by the drawn trail; each becomes a dot when it is.
  pending: { t: number; q: Float64Array; regularized: boolean }[];
  readonly at: Float64Array; // its state at the current frame time
}

/** Whether the next (or last) step of a stepper is in regularized coordinates. */
function regularized(s: Stepper, last: boolean): boolean {
  if (s instanceof PhysicalTimeStepper) return true;
  if (s instanceof RegularizedStepper) return (last ? s.lastChart : s.chart) !== null;
  return false;
}

export class Comparison {
  private readonly system: NBodySystem;
  private readonly options: ComparisonOptions;
  private readonly runs: Run[];
  private readonly chart: LineChart;
  private running = false;
  private t = 0;
  private span = 1;
  private E0 = 0;

  constructor(panes: readonly Pane[], chart: HTMLElement, theme: Theme, options: ComparisonOptions) {
    if (panes.length !== options.integrators.length) throw new RangeError("one pane per integrator");
    this.system = new NBodySystem({ masses: options.masses });
    this.options = options;
    this.runs = options.integrators.map((integrator, k) => {
      const view = new OrbitView(panes[k]!.view, theme, { trailLength: TRAIL });
      view.setDotsVisible(true);
      return { integrator, view, label: panes[k]!.label, stepper: null, trace: null, status: "ok", stopped: false, pending: [], at: new Float64Array(12) };
    });
    const labeled = options.differences.length > 1;
    this.chart = new LineChart(chart, {
      scale: "log", xLabel: "t", yLabel: options.yLabel, minXSpan: 10,
      ...(labeled ? { series: options.differences.map((d) => ({ label: d.label ?? "", ...(d.color !== undefined ? { color: d.color } : {}) })) } : {}),
    });
  }

  applyTheme(theme: Theme): void {
    for (const r of this.runs) r.view.applyTheme(theme);
  }

  /** The point of the plane under client coordinates in pane k (all panes show the same region). */
  pointAt(clientX: number, clientY: number, k: number): { x: number; y: number } {
    return this.runs[k]!.view.pointAt(clientX, clientY);
  }

  /** Start every integration at y0 = [q | v], drawn in `bounds`. */
  start(y0: Float64Array, bounds: Bounds): void {
    const masses = [...this.system.masses];
    for (const r of this.runs) {
      const stepper = r.integrator.create(this.system, this.options.tolerance), trace = new TraceState(12);
      stepper.reset(0, y0);
      trace.begin(0, y0);
      r.view.setBodyCount(3, masses);
      r.view.setBounds(bounds);
      r.view.push(y0);
      r.view.pushDot(y0, regularized(stepper, false));
      r.stepper = stepper;
      r.trace = trace;
      r.status = "ok";
      r.stopped = false;
      r.pending = [];
    }
    this.running = true;
    this.t = 0;
    this.span = Math.max(bounds.xmax - bounds.xmin, bounds.ymax - bounds.ymin);
    this.E0 = this.system.energy(y0.subarray(0, 6), y0.subarray(6));
    this.chart.clear();
    this.updateLabels();
  }

  stop(): void {
    this.running = false;
  }

  /** Advance every run by dt in physical time, and record the differences. */
  advance(dt: number): void {
    if (!this.running || !this.runs.some((r) => r.status === "ok")) return;
    const target = this.t + dt;
    for (const r of this.runs) {
      if (r.status !== "ok") continue;
      const stepper = r.stepper!;
      const emit = (t: number, y: Float64Array) => {
        while (r.pending.length > 0 && r.pending[0]!.t <= t) {
          const p = r.pending.shift()!;
          r.view.pushDot(p.q, p.regularized);
        }
        r.view.push(y);
      };
      const onStep = () => r.pending.push({ t: stepper.t, q: stepper.y.slice(0, 6), regularized: regularized(stepper, true) });
      r.status = traceTo(stepper, target, r.trace!, emit, { ds: 0.003 * this.span, dtMax: 0.05, positions: 6, onStep });
      if (r.status === "ok") stepper.interpolate(target, r.at);
      else if (!r.stopped) {
        r.stopped = true;
        this.chart.mark(stepper.t, `${r.integrator.name} stopped`);
      }
    }
    this.t = target;
    this.options.differences.forEach((d, k) => {
      const a = this.runs[d.a]!, b = this.runs[d.b]!;
      if (a.status !== "ok" || b.status !== "ok") return;
      let m = 0;
      for (let i = 0; i < 6; i++) m = Math.max(m, Math.abs(a.at[i]! - b.at[i]!));
      this.chart.push(target, m, k);
    });
    this.updateLabels();
  }

  render(): void {
    for (const r of this.runs) r.view.render();
    this.chart.render();
  }

  readout(): string {
    if (!this.running) return "";
    const stopped = this.runs.filter((r) => r.status !== "ok").map((r) => `${r.integrator.name} stopped`);
    return [`t = ${this.t.toFixed(3)}`, `tolerance ${this.options.tolerance} for all`, ...stopped].join(" · ");
  }

  private updateLabels(): void {
    for (const r of this.runs) {
      const s = r.stepper!, { accepted, rejected, evaluations } = s.stats, y = s.y;
      const dE = this.system.energy(y.subarray(0, 6), y.subarray(6)) - this.E0;
      const extra = s instanceof RegularizedStepper ? ` · ${s.switches} switches` : "";
      const failed = r.status === "ok" ? "" : `<br><span class="failed">${stopMessage(this.system, s.t, y, r.status)}</span>`;
      r.label.innerHTML = `${accepted} steps${rejected > 0 ? ` (+${rejected} rejected)` : ""} · ${evaluations} f-evaluations${extra}`
        + ` · energy error ${dE.toExponential(1)}${failed}`;
    }
  }
}
