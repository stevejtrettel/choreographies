// Levi-Civita regularization of the two-body problem, live.
// Two unit masses; their relative position q = q2 − q1 solves Kepler with
// μ = m1 + m2 = 2, here on the energy level h = −μ/(2a) with a = 1. Left: the
// bodies, at −(m2/M) q and (m1/M) q about the center of mass. Right: the four
// points ±z, ±iz, an orbit of multiplication by i. ±z square to q, so body 2 is
// (m1/M)(±z)²; ±iz square to −q, so body 1 is (m2/M)(±iz)². z ↦ −z is the other
// square root of the same configuration; z ↦ iz swaps the bodies. Each point is
// drawn in its body's color, the minus copies smaller.
//
// The slider sets the angular momentum ℓ = q × q̇ (per unit reduced mass) as a
// fraction of the circular orbit's ℓ = √(μa). Every orbit starts at apocenter
// on the positive x-axis, moving counterclockwise. At ℓ = 0 the bodies start at
// rest, collide, and bounce, while z just passes through 0.
//
// DOP853 integrates RegularizedKepler in fictitious time s (dt = |q| ds). Trail
// samples are evenly spaced in s, so they bunch up in t near pericenter by
// themselves. The clock plays in t or in s; with a = 1 one orbit lasts π√2 in
// both (t = ∫ |q| ds and the mean of |q| over s is a).
// Optional URL parameters: ?l=<fraction 0..1>&clock=t|s&speed=<multiplier>

import "../../viz/viz.css";
import "../page.css";
import { Dop853, fromLeviCivita, RegularizedKepler, toLeviCivita } from "../../src/index.ts";
import { OrbitView } from "../../viz/orbit-view.ts";
import { currentTheme, onThemeChange } from "../../viz/theme.ts";

const MASSES = [1, 1];
const MU = MASSES[0]! + MASSES[1]!;
const BODY1 = -MASSES[1]! / MU, BODY2 = MASSES[0]! / MU; // body positions are these times q (center of mass at 0)
const A = 1; //                               semi-major axis
const ENERGY = -MU / (2 * A);
const L_CIRCLE = Math.sqrt(MU * A); //        ℓ of the circular orbit
const S_PERIOD = Math.PI / Math.sqrt(-ENERGY / 2); // q's period in s: π/ω, z oscillating with ω = √(−h/2)
const SAMPLES_PER_ORBIT = 1000; //            trail samples, evenly spaced in s; the trail holds one orbit
const DS = S_PERIOD / SAMPLES_PER_ORBIT;
const TOLERANCE = 1e-12;

const params = new URLSearchParams(location.search);
const speed = Number(params.get("speed") ?? 1); // time units (t or s) per second
const $ = (id: string) => document.getElementById(id)!;

const theme = currentTheme();
const qView = new OrbitView($("q"), theme, { trailLength: SAMPLES_PER_ORBIT });
const zView = new OrbitView($("z"), theme, { trailLength: SAMPLES_PER_ORBIT });
onThemeChange((t) => { qView.applyTheme(t); zView.applyTheme(t); });
qView.setBodyCount(2, MASSES);
zView.setBodyCount(4, [1, 0.35, 1, 0.35], [1, 1, 0, 0]); // z, −z in body 2's color; iz, −iz in body 1's
qView.setBounds({ xmin: -1.25, xmax: 1.25, ymin: -1.25, ymax: 1.25 }); // bodies stay within a(1 + e)·½ ≤ 1
zView.setBounds({ xmin: -1.6, xmax: 1.6, ymin: -1.6, ymax: 1.6 }); //   |z| = √|q| ≤ √2

const system = new RegularizedKepler({ mu: MU, energy: ENERGY });
const stepper = new Dop853(system, { rtol: TOLERANCE, atol: TOLERANCE });
const w = new Float64Array(5); //     the latest sample [z, z′, t]
let s = 0; //                         its fictitious time
const next = new Float64Array(5);
const q = new Float64Array(2), v = new Float64Array(2);
const bodies = new Float64Array(4), zs = new Float64Array(8);
let eccentricity = 0;

type Clock = "t" | "s";
let clock: Clock = params.get("clock") === "s" ? "s" : "t";
let now = 0; // the playback clock, in t or s

/** Start at apocenter with ℓ = fraction · ℓ_circle. */
function start(fraction: number): void {
  const l = fraction * L_CIRCLE;
  eccentricity = Math.sqrt(Math.max(0, 1 - (l * l) / (MU * A)));
  const r = A * (1 + eccentricity);
  toLeviCivita(Float64Array.of(r, 0), Float64Array.of(0, l / r), w);
  w[4] = 0;
  s = 0;
  now = 0;
  stepper.reset(0, w);
  qView.clearTrails();
  zView.clearTrails();
  draw();
}

/** Push the sample w to both views. */
function draw(): void {
  fromLeviCivita(w, q, v);
  bodies[0] = BODY1 * q[0]!; bodies[1] = BODY1 * q[1]!;
  bodies[2] = BODY2 * q[0]!; bodies[3] = BODY2 * q[1]!;
  const x = w[0]!, y = w[1]!;
  zs[0] = x; zs[1] = y; //    z
  zs[2] = -x; zs[3] = -y; //  −z
  zs[4] = -y; zs[5] = x; //   iz
  zs[6] = y; zs[7] = -x; //   −iz
  qView.push(bodies);
  zView.push(zs);
}

/** Advance the clock by dt, drawing every sample (spaced DS in s) up to it. */
function advance(dt: number): void {
  now += dt;
  for (;;) {
    const sNext = s + DS;
    while (stepper.t < sNext) {
      const status = stepper.step();
      if (status !== "ok") { $("readout").textContent = `Integration stopped at s = ${stepper.t}: ${status}`; return; }
    }
    stepper.interpolate(sNext, next);
    if ((clock === "s" ? sNext : next[4]!) > now) return;
    w.set(next);
    s = sNext;
    draw();
  }
}

// Controls.
const ell = $("ell") as HTMLInputElement, ellValue = $("ell-value"), clockSelect = $("clock") as HTMLSelectElement;
function setUrl(): void {
  const url = new URL(location.href);
  url.searchParams.set("l", ell.value);
  url.searchParams.set("clock", clock);
  history.replaceState(null, "", url);
}
function onSlider(): void {
  const f = Number(ell.value);
  ellValue.textContent = `ℓ/ℓ○ = ${f.toFixed(3)}`;
  start(f);
  setUrl();
}
ell.value = params.get("l") ?? "0.3";
ell.addEventListener("input", onSlider);
clockSelect.value = clock;
clockSelect.addEventListener("change", () => {
  clock = clockSelect.value as Clock;
  now = clock === "s" ? s : w[4]!; // keep going from the current sample
  setUrl();
});
onSlider();

// Animation.
const readout = $("readout");
let lastFrame: number | null = null;
function frame(time: number): void {
  const dt = lastFrame === null ? 0 : Math.min(Math.max(0, (time - lastFrame) / 1000), 0.1);
  lastFrame = time;
  advance(speed * dt);
  qView.render();
  zView.render();
  const r = Math.hypot(q[0]!, q[1]!);
  readout.textContent = `e = ${eccentricity.toFixed(4)} · t = ${w[4]!.toFixed(3)} · s = ${s.toFixed(3)} · |q| = ${r.toExponential(2)}`
    + ` · energy-level drift 2|z′|² − h|z|² − μ = ${system.constraint(w).toExponential(1)}`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
