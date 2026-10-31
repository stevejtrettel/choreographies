// Example: integrate three orbits with DOP853, print statistics, and draw them
// to output/orbits.svg.
//
//   node slop/orbits.ts
//
// Curves are drawn from dense output (8 interpolated points per step). The dots
// are the accepted steps: they bunch up where the stepper has to slow down.
//

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { Dop853, initialState, nBodySystem, runLength, type InitialConditionSet, type OdeSystem } from "../src/index.ts";

interface OdeProblem { name: string; system: OdeSystem; t0: number; y0: Float64Array; period: number }

/** The figure-eight, from data/ics/. */
function figureEight(): OdeProblem {
  const set = JSON.parse(readFileSync(new URL("../data/ics/figure-eight.json", import.meta.url), "utf8")) as InitialConditionSet;
  const ic = set.orbits[0]!, { masses, y0 } = initialState(set, ic);
  return { name: "figure-eight", system: nBodySystem({ masses }).odeSystem(), t0: 0, y0, period: runLength(ic).period! };
}

/** Arenstorf orbit (Hairer–Nørsett–Wanner I, §II.0): restricted three-body problem, rotating frame. */
function arenstorf(): OdeProblem {
  const mu = 0.012277471, mup = 1 - mu;
  return {
    name: "Arenstorf orbit", t0: 0, period: 17.0652165601579625588917206249,
    y0: Float64Array.of(0.994, 0, 0, -2.00158510637908252240537862224),
    system: {
      dimension: 4,
      rhs(_t, y, out) {
        const y1 = y[0]!, y2 = y[1]!, a2 = (y1 + mu) ** 2 + y2 * y2, b2 = (y1 - mup) ** 2 + y2 * y2;
        const D1 = a2 * Math.sqrt(a2), D2 = b2 * Math.sqrt(b2);
        out[0] = y[2]!; out[1] = y[3]!;
        out[2] = y1 + 2 * y[3]! - (mup * (y1 + mu)) / D1 - (mu * (y1 - mup)) / D2;
        out[3] = y2 - 2 * y[2]! - (mup * y2) / D1 - (mu * y2) / D2;
      },
    },
  };
}

/** Kepler problem, μ = 1, semi-major axis 1 (period 2π), from pericentre. */
function kepler(e: number): OdeProblem {
  return {
    name: `Kepler e=${e}`, t0: 0, period: 2 * Math.PI,
    y0: Float64Array.of(1 - e, 0, 0, Math.sqrt((1 + e) / (1 - e))),
    system: {
      dimension: 4,
      rhs(_t, y, out) {
        const r2 = y[0]! * y[0]! + y[1]! * y[1]!, inv3 = 1 / (r2 * Math.sqrt(r2));
        out[0] = y[2]!; out[1] = y[3]!; out[2] = -y[0]! * inv3; out[3] = -y[1]! * inv3;
      },
    },
  };
}

// --- run -----------------------------------------------------------------------------

interface Run {
  readonly times: number[];
  readonly states: Float64Array[];   // one per accepted step, plus the start
  readonly dense: Float64Array[];    // interpolated states, SUB per step (if sampled)
  readonly steps: number[];          // accepted step sizes
  readonly stats: { accepted: number; rejected: number; evaluations: number };
  readonly closure: number;          // max |y(T) − y(0)|
  readonly ms: number;
}

const SUB = 8;

function integrate(p: OdeProblem, tol: number, sample = false): Run {
  const stepper = new Dop853(p.system, { rtol: tol, atol: tol });
  const tEnd = p.period;
  const times = [p.t0], states = [Float64Array.from(p.y0)], steps: number[] = [];
  const dense = [Float64Array.from(p.y0)];
  const start = performance.now();
  stepper.reset(p.t0, p.y0);
  while (stepper.t !== tEnd) {
    const status = stepper.step(tEnd);
    if (status !== "ok") throw new Error(`${p.name}: ${status} at t = ${stepper.t}`);
    times.push(stepper.t);
    states.push(Float64Array.from(stepper.y));
    steps.push(stepper.t - stepper.tPrev);
    if (sample) {
      for (let j = 1; j <= SUB; j++) {
        const out = new Float64Array(p.y0.length);
        stepper.interpolate(stepper.tPrev + (j / SUB) * (stepper.t - stepper.tPrev), out);
        dense.push(out);
      }
    }
  }
  const ms = performance.now() - start;
  let closure = 0;
  for (let i = 0; i < p.y0.length; i++) closure = Math.max(closure, Math.abs(stepper.y[i]! - p.y0[i]!));
  const { accepted, rejected, evaluations } = stepper.stats;
  return { times, states, dense, steps, stats: { accepted, rejected, evaluations }, closure, ms };
}

// --- statistics table --------------------------------------------------------------------

const problems = [
  { p: arenstorf(), label: "Arenstorf orbit" },
  { p: figureEight(), label: "figure-eight" },
  { p: kepler(0.9), label: "Kepler e = 0.9" },
];

console.log("one period of each orbit; closure = max |y(T) − y(0)|\n");
console.log("problem          tol     closure    accepted  rejected  evals    time");
for (const { p, label } of problems) {
  for (const tol of [1e-6, 1e-9, 1e-12, 1e-14]) {
    const r = integrate(p, tol);
    console.log(
      `${label.padEnd(16)} ${tol.toExponential(0).padEnd(7)} ${r.closure.toExponential(2).padEnd(10)} ` +
      `${String(r.stats.accepted).padStart(8)}  ${String(r.stats.rejected).padStart(8)}  ` +
      `${String(r.stats.evaluations).padStart(5)}  ${r.ms.toFixed(2).padStart(6)} ms`,
    );
  }
}

// --- picture ---------------------------------------------------------------------------

const DRAW_TOL = 1e-9;
const PANEL = 380, PLOT = 330, STEP_H = 130, GAP = 72, MARGIN = 28, LEFT = 56, HEADER = 54;
const WIDTH = LEFT + MARGIN + PANEL * 3 + GAP * 2;
const HEIGHT = MARGIN + HEADER + PLOT + 46 + STEP_H + 72;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const fmt = (x: number) => x.toPrecision(4);

interface Extra { readonly at: [number, number]; readonly label: string; readonly anchor?: "start" | "end" }
interface Curve {
  readonly xy: [number, number][];     // at accepted steps (dots)
  readonly path: [number, number][];   // dense samples (line)
  readonly cls: string;
  readonly label?: string;
}

function phasePanel(x0: number, y0: number, curves: Curve[], times: number[], extras: Extra[]): string {
  const all = curves.flatMap((c) => c.xy).concat(extras.map((e) => e.at));
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
  for (const [x, y] of all) { xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); }
  const pad = 0.08 * Math.max(xmax - xmin, ymax - ymin);
  xmin -= pad; xmax += pad; ymin -= pad; ymax += pad;
  const s = Math.min(PLOT / (xmax - xmin), PLOT / (ymax - ymin));
  const cx = x0 + PANEL / 2, cy = y0 + PLOT / 2, mx = (xmin + xmax) / 2, my = (ymin + ymax) / 2;
  const X = (x: number) => cx + (x - mx) * s, Y = (y: number) => cy - (y - my) * s;

  let out = `<rect class="frame" x="${x0}" y="${y0}" width="${PANEL}" height="${PLOT}" rx="6"/>`;
  out += `<line class="grid" x1="${X(xmin)}" y1="${Y(0)}" x2="${X(xmax)}" y2="${Y(0)}"/>`;
  out += `<line class="grid" x1="${X(0)}" y1="${Y(ymin)}" x2="${X(0)}" y2="${Y(ymax)}"/>`;
  for (const c of curves) {
    out += `<polyline class="line ${c.cls}" points="${c.path.map(([x, y]) => `${X(x).toFixed(2)},${Y(y).toFixed(2)}`).join(" ")}"/>`;
  }
  for (const c of curves) {
    c.xy.forEach(([x, y], i) => {
      out += `<circle class="dot ${c.cls}" cx="${X(x).toFixed(2)}" cy="${Y(y).toFixed(2)}" r="3">` +
        `<title>${c.label ? esc(c.label) + ", " : ""}step ${i}, t = ${fmt(times[i]!)}</title></circle>`;
    });
  }
  for (const c of curves.filter((q) => q.label !== undefined)) {
    const [x, y] = c.xy[0]!;
    out += `<text class="label" x="${(X(x) + 8).toFixed(2)}" y="${(Y(y) - 8).toFixed(2)}">${esc(c.label!)}</text>`;
  }
  for (const e of extras) {
    out += `<circle class="body" cx="${X(e.at[0])}" cy="${Y(e.at[1])}" r="4"/>`;
    const dx = e.anchor === "end" ? -9 : 7;
    out += `<text class="muted" x="${X(e.at[0]) + dx}" y="${Y(e.at[1]) + 14}" text-anchor="${e.anchor ?? "start"}">${esc(e.label)}</text>`;
  }
  return out;
}

function stepPanel(x0: number, y0: number, times: number[], steps: number[], tEnd: number): string {
  const logs = steps.map(Math.log10);
  const lo = Math.floor(Math.min(...logs)), hi = Math.ceil(Math.max(...logs));
  const X = (t: number) => x0 + (t / tEnd) * PANEL;
  const Y = (l: number) => y0 + STEP_H - ((l - lo) / (hi - lo)) * STEP_H;
  let out = "";
  for (let l = lo; l <= hi; l++) {
    out += `<line class="grid" x1="${x0}" y1="${Y(l)}" x2="${x0 + PANEL}" y2="${Y(l)}"/>`;
    out += `<text class="muted" x="${x0 - 6}" y="${Y(l) + 4}" text-anchor="end">1e${l}</text>`;
  }
  // Each step drawn at its midpoint in time.
  const pts = steps.map((h, i) => [X((times[i]! + times[i + 1]!) / 2), Y(Math.log10(h))] as const);
  out += `<polyline class="line s1" points="${pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ")}"/>`;
  pts.forEach(([x, y], i) => {
    out += `<circle class="dot s1" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="3"><title>step ${i + 1}: h = ${fmt(steps[i]!)} at t = ${fmt(times[i]!)}</title></circle>`;
  });
  out += `<text class="muted" x="${x0 + PANEL}" y="${y0 + STEP_H + 18}" text-anchor="end">t → ${fmt(tEnd)}</text>`;
  out += `<text class="muted" x="${x0}" y="${y0 + STEP_H + 18}">step size h (log scale)</text>`;
  return out;
}

const panels: string[] = [];
const top = MARGIN + HEADER;
problems.forEach(({ p, label }, j) => {
  const r = integrate(p, DRAW_TOL, true);
  const x0 = LEFT + j * (PANEL + GAP);
  let curves: Curve[], extras: Extra[] = [];
  if (p.system.dimension === 12) {
    curves = [0, 1, 2].map((b) => ({
      xy: r.states.map((y) => [y[2 * b]!, y[2 * b + 1]!] as [number, number]),
      path: r.dense.map((y) => [y[2 * b]!, y[2 * b + 1]!] as [number, number]),
      cls: `s${b + 1}`, label: `body ${b}`,
    }));
  } else {
    curves = [{
      xy: r.states.map((y) => [y[0]!, y[1]!] as [number, number]),
      path: r.dense.map((y) => [y[0]!, y[1]!] as [number, number]),
      cls: "s1",
    }];
    extras = label.startsWith("Arenstorf")
      ? [{ at: [-0.012277471, 0], label: "Earth" }, { at: [1 - 0.012277471, 0], label: "Moon" }]
      : [{ at: [0, 0], label: "Sun", anchor: "end" }];
  }
  panels.push(`<text class="title" x="${x0}" y="${MARGIN + 18}">${esc(label)}</text>`);
  panels.push(`<text class="muted" x="${x0}" y="${MARGIN + 38}">tol ${DRAW_TOL.toExponential(0)} · ${r.stats.accepted} steps (${r.stats.rejected} rejected) · closure ${r.closure.toExponential(1)}</text>`);
  panels.push(phasePanel(x0, top, curves, r.times, extras));
  panels.push(stepPanel(x0, top + PLOT + 46, r.times, r.steps, p.period));
});

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" font-family="system-ui, sans-serif" font-size="12">
<style>
  .bg { fill: #fcfcfb } .frame { fill: none; stroke: rgba(11,11,11,0.10) }
  .title { fill: #0b0b0b; font-size: 15px; font-weight: 600 } .label { fill: #0b0b0b; font-weight: 500 }
  .muted { fill: #52514e } .grid { stroke: #e1e0d9; stroke-width: 1 }
  .line { fill: none; stroke-width: 2; stroke-linejoin: round; opacity: 0.55 }
  .dot { stroke: #fcfcfb; stroke-width: 1 } .body { fill: #0b0b0b }
  .s1.line { stroke: #2a78d6 } .s1.dot { fill: #2a78d6 }
  .s2.line { stroke: #eb6834 } .s2.dot { fill: #eb6834 }
  .s3.line { stroke: #1baf7a } .s3.dot { fill: #1baf7a }
  @media (prefers-color-scheme: dark) {
    .bg { fill: #1a1a19 } .frame { stroke: rgba(255,255,255,0.10) }
    .title, .label { fill: #f0efec } .muted { fill: #c3c2b7 } .grid { stroke: #2c2c2a }
    .dot { stroke: #1a1a19 } .body { fill: #f0efec }
    .s1.line { stroke: #3987e5 } .s1.dot { fill: #3987e5 }
    .s2.line { stroke: #d95926 } .s2.dot { fill: #d95926 }
    .s3.line { stroke: #199e70 } .s3.dot { fill: #199e70 }
  }
</style>
<rect class="bg" width="100%" height="100%"/>
${panels.join("\n")}
<text class="muted" x="${LEFT}" y="${HEIGHT - 16}">Dots are accepted DOP853 steps (hover for t). Curves come from dense output, ${SUB} interpolated points per step.</text>
</svg>
`;

const outDir = new URL("../output/", import.meta.url);
mkdirSync(outDir, { recursive: true });
const file = new URL("orbits.svg", outDir);
writeFileSync(file, svg);
console.log(`\nwrote ${file.pathname}`);
