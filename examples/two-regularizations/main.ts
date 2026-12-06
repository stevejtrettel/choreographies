// Two regularizations of one free-fall orbit, for the talk. The orbit is drawn from
// switching Levi-Civita (viz/live-orbit.ts); a second run of the same start in Lemaître's
// global regularization shadows it (TwinCheck, from the syzygy-orbits page). The chart
// is the distance between the two as a fraction of the size. When it passes the
// "diverged" line, or the runs disagree about a syzygy, the orbit is cut off there:
// from that moment we can't tell which of the two (if either) is right.
// Click in the orbit picture to start body 3 there, with bodies 1 and 2 where they started:
// the free-fall start (x, y) with body 3 at the click, once bodies 1 and 2 are moved to (∓1/2, 0).
// Optional URL parameters: ?x=…&y=…&tol=<tolerance, both runs>&speed=<multiplier>

import "../../viz/viz.css";
import "../../viz/page.css";
import { freeFallStart, NBodySystem } from "../../src/index.ts";
import { LineChart } from "../../viz/line-chart.ts";
import { LiveOrbit } from "../../viz/live-orbit.ts";
import { TwinCheck, type TrustEnd } from "../syzygy-orbits/twin-check.ts";

const MASSES = [1, 1, 1];
const ENERGY = -1;
const VIEW_FACTOR = 2.5; // view half-width, in units of the start's largest distance from the center of mass
const CHART_DT = 0.02;   // time between points of the chart

const $ = (id: string) => document.getElementById(id)!;
const params = new URLSearchParams(location.search);
// 1e-8, not the census's 1e-13: the two runs then part ways within a few seconds of watching.
const TOLERANCE = Number(params.get("tol") ?? 1e-8);
const system = new NBodySystem({ masses: MASSES });
const speed = Number(params.get("speed") ?? 1);

const twin = new TwinCheck(MASSES, TOLERANCE);
const chart = new LineChart($("chart"), { scale: "log", xLabel: "t", yLabel: "distance between the two runs / size", minXSpan: 10, guides: [{ y: 1e-3, label: "diverged" }] });
// The chart redraws only when asked, and only if something changed: ask every frame.
const drawChart = (): void => { chart.render(); requestAnimationFrame(drawChart); };
requestAnimationFrame(drawChart);
let lastChartT = -Infinity;
let ended = false;
/** The initial state of the orbit shown: where bodies 1 and 2 started. */
let start0 = Float64Array.of(-0.5, 0, 0.5, 0);

const live = new LiveOrbit($("orbit"), $("overlay"), {
  speed: 1,
  tolerance: TOLERANCE,
  trailLength: 4000,
  regularize: true,
  onSample: (y, t) => {
    if (ended) return;
    const end = twin.sample(y, t);
    if (t - lastChartT >= CHART_DT && twin.distance > 0) { chart.push(t, twin.distance); lastChartT = t; }
    if (end) cutOff(end); else showTrust();
  },
  onSyzygy: (z) => {
    if (ended) return;
    const end = twin.syzygy(z);
    if (end) cutOff(end);
  },
});

function cutOff(end: TrustEnd): void {
  ended = true;
  live.stop();
  chart.mark(end.t, "cut off");
  showTrust();
}

function showTrust(): void {
  const box = $("trust"), end = twin.end;
  box.className = `census-meta ${end ? "ended" : "ok"}`;
  box.textContent = end
    ? `Cut off at t = ${end.t.toFixed(1)}: ${end.detail}. Up to there the two agree on ${end.letters} syzygies.`
    : `The two runs are ${twin.distance.toExponential(1)} of the size apart`;
}

function launch(x: number, y: number): void {
  const { y0, scale } = freeFallStart(system, x, y, ENERGY);
  start0 = Float64Array.from(y0);
  let r = 0;
  for (let i = 0; i < 3; i++) r = Math.max(r, Math.hypot(y0[2 * i]!, y0[2 * i + 1]!));
  const R = VIEW_FACTOR * r;
  ended = false; lastChartT = -Infinity;
  chart.clear();
  twin.start(y0);
  live.setSpeed(speed * scale ** 1.5); // the scaled motion is scale^{3/2} slower: keep its natural pace
  live.start(MASSES, y0, { xmin: -R, xmax: R, ymin: -R, ymax: R });
  showTrust();
  const url = new URL(location.href);
  url.searchParams.set("x", String(x));
  url.searchParams.set("y", String(y));
  history.replaceState(null, "", url);
}

// --- Clicks in the picture: body 3 starts at the click, bodies 1 and 2 where they started.
const MIN_DISTANCE = 0.02; // from body 1 or 2, in the units of their separation: closer would be a collision at the start
$("orbit").addEventListener("click", (e) => {
  const p = live.pointAt(e.clientX, e.clientY);
  // The similarity taking the starting positions of bodies 1 and 2 to (−1/2, 0) and
  // (1/2, 0) takes the click to (x, y): x + iy = (p − m) / (q2 − q1), m their midpoint.
  const q = start0;
  const ax = q[2]! - q[0]!, ay = q[3]! - q[1]!, cx = p.x - (q[0]! + q[2]!) / 2, cy = p.y - (q[1]! + q[3]!) / 2, n = ax * ax + ay * ay;
  const x = (cx * ax + cy * ay) / n, y = (cy * ax - cx * ay) / n;
  if (Math.abs(y) < 1e-3 || Math.hypot(x + 0.5, y) < MIN_DISTANCE || Math.hypot(x - 0.5, y) < MIN_DISTANCE) return; // collinear, or on a body
  launch(x, y);
});

launch(Number(params.get("x") ?? 0.05), Number(params.get("y") ?? 0.3));
