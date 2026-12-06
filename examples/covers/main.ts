// One orbit and the spaces that regularize it, for the talk. Middle: the orbit in Cartesian
// space. Left: the plain shape sphere, and for each pair a double cover of it, the space of
// that pair's Levi-Civita regularization. Right: Lemaître's cover, one CP¹ for all three pairs.
//
// The orbit is integrated once, in Lemaître's coordinates x = (x1, x2) (src/regularize/lemaitre.ts),
// which pass smoothly through every binary collision. From x:
//   Cartesian:   LemaitreThreeBody.toCartesian.
//   Global:      the point [x1 : x2] of the Riemann sphere (the Hopf map).
//   Levi-Civita: with z12 = 2i x1x2, z23 = i(x1² − x2²), z31 = x1² + x2² (X_ij = z_ij², the
//                differences q1 − q2, q2 − q3, q3 − q1), the shape of a pair (a, b), third body c
//                is ζ = (√3/2)(q_a − q_b)/(q_c − (q_a + q_b)/2) = (√3/2) z_ab² / (z_ca² + z_ab²/2)
//                (equal masses). The Levi-Civita cover is the u with u² = ζ, i.e.
//                u = √(√3/2) · z_ab / √(z_ca² + z_ab²/2), drawn as the point [u : 1] of the
//                Riemann sphere: u = 0 over the pair's collision, u = ∞ over the antipode (the
//                other branch point). Only the square root of a nonvanishing quantity is left,
//                whose branch is followed by continuity, so the orbit passes through u = 0 at a
//                collision. (Checked: u² equals ζ computed from the Cartesian orbit.)
// Both kinds of cover use the sphere's convention of the regularization page: [x1 : x2] ↦
// (2 Re x1x̄2, 2 Im x1x̄2, |x1|² − |x2|²)/(|x1|² + |x2|²).
// Samples are adaptive: shorter steps in s where a lift moves quickly, so the curves stay smooth
// through close approaches. The orbit plays in physical time and loops.
// Optional URL parameters: ?x=…&y=…&speed=<time units per second>

import "../../viz/viz.css";
import "../../viz/page.css";
import { Dop853, freeFallStart, LemaitreThreeBody, NBodySystem, ThreeBodyShape } from "../../src/index.ts";
import { OrbitView } from "../../viz/orbit-view.ts";
import { ShapeSphereView, shapeMarkers, type Marker, type Vec3 } from "../../viz/shape-sphere-view.ts";
import { currentTheme, onThemeChange } from "../../viz/theme.ts";

const MASSES = [1, 1, 1];
const TOLERANCE = 1e-10;
const VIEW_FACTOR = 2.5;  // view half-width, in units of the start's largest distance from the center of mass
const MAX_SAMPLES = 1400; // a sphere keeps its last 1500 samples; the loop restarts before it would forget
const DS_MIN = 0.004, DS_MAX = 0.3; // sample spacing in s, adapted to keep the lifts moving at most MAX_STEP per sample
const MAX_STEP = 0.3;     // radians of arg u (Levi-Civita covers) per sample
const PAUSE = 2;          // seconds at the end of a loop
const K = Math.sqrt(Math.sqrt(3) / 2);

const $ = (id: string) => document.getElementById(id)!;
const params = new URLSearchParams(location.search);
const speed = Number(params.get("speed") ?? 0.8);
const px = Number(params.get("x") ?? 0.34), py = Number(params.get("y") ?? 0.38);

// --- complex numbers, as [re, im] --------------------------------------------------------------

type C = readonly [number, number];
const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cadd = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];
const cscale = (s: number, a: C): C => [s * a[0], s * a[1]];
const cdiv = (a: C, b: C): C => { const n = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / n, (a[1] * b[0] - a[0] * b[1]) / n]; };
/** The principal square root. */
function csqrt(a: C): C {
  const r = Math.hypot(a[0], a[1]);
  const re = Math.sqrt(Math.max(0, 0.5 * (r + a[0]))), im = Math.sqrt(Math.max(0, 0.5 * (r - a[0])));
  return [re, a[1] < 0 ? -im : im];
}

/** The point [a : b] of the Riemann sphere. */
function sphereOf(a: C, b: C, out: Vec3): void {
  const ab = cmul(a, [b[0], -b[1]]), n = a[0] * a[0] + a[1] * a[1] + b[0] * b[0] + b[1] * b[1];
  out[0] = (2 * ab[0]) / n; out[1] = (2 * ab[1]) / n; out[2] = (a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1]) / n;
}

// --- the covers over the shape sphere ------------------------------------------------------------

const PAIRS = [[0, 1], [1, 2], [2, 0]] as const; // chart c: the pair (c, c + 1), third body c + 2
const name = (i: number, j: number) => `B${i + 1}${j + 1}`;

/** Markers of chart c: the branch points (u = 0 and ∞), and the other two collisions, each twice (±u). */
function lcMarkers(c: number): Marker[] {
  const [a, b] = PAIRS[c]!, third = (c + 2) % 3;
  const markers: Marker[] = [
    { label: name(a, b), s: [0, 0, -1], kind: "collision" },
    { label: "antipode", s: [0, 0, 1], kind: "euler" },
  ];
  for (const other of [a, b]) {
    // The collision of `other` with the third body: those two at 0, the pair's remaining body at 1.
    const q = [0, 0, 0, 0, 0, 0];
    q[2 * (other === a ? b : a)] = 1;
    const num: C = [q[2 * a]! - q[2 * b]!, 0], den: C = [q[2 * third]! - 0.5 * (q[2 * a]! + q[2 * b]!), 0];
    const zeta = cscale(Math.sqrt(3) / 2, cdiv(num, den)), u = csqrt(zeta);
    for (const sign of [1, -1]) {
      const s: Vec3 = [0, 0, 0];
      sphereOf(cscale(sign, u), [1, 0], s);
      markers.push({ label: name(Math.min(other, third), Math.max(other, third)), s, kind: "collision" });
    }
  }
  return markers;
}
// Lemaître's cover: the octahedron over the binary collisions (ζ = x1/x2 = 0, ∞ over B12; ±1 over B23; ±i over B13).
const OCTAHEDRON: Marker[] = [
  { label: "B12", s: [0, 0, -1], kind: "collision" }, { label: "B12", s: [0, 0, 1], kind: "collision" },
  { label: "B23", s: [1, 0, 0], kind: "collision" }, { label: "B23", s: [-1, 0, 0], kind: "collision" },
  { label: "B13", s: [0, 1, 0], kind: "collision" }, { label: "B13", s: [0, -1, 0], kind: "collision" },
];

// --- views -----------------------------------------------------------------------------------------

const theme = currentTheme();
const shape = new ThreeBodyShape(MASSES);
const cartView = new ShapeSphereView($("cart"), theme, { markers: shapeMarkers(shape) });
const lcViews = [0, 1, 2].map((c) => new ShapeSphereView($(`lc${c}`), theme, { markers: lcMarkers(c) }));
const coverView = new ShapeSphereView($("cover"), theme, { markers: OCTAHEDRON });
const qView = new OrbitView($("q"), theme, { trailLength: 1500 });
const spheres = [cartView, ...lcViews, coverView];
onThemeChange((t) => { for (const v of spheres) v.applyTheme(t); qView.applyTheme(t); });

// --- the orbit: Lemaître's coordinates, sampled adaptively ---------------------------------------

const nbody = new NBodySystem({ masses: MASSES });
const { y0 } = freeFallStart(nbody, px, py, -1);
nbody.toCenterOfMassFrame(y0, y0);
const system = new LemaitreThreeBody({ masses: MASSES, energy: nbody.energy(y0.subarray(0, 6), y0.subarray(6)) });
let rMax = 0;
for (let i = 0; i < 3; i++) rMax = Math.max(rMax, Math.hypot(y0[2 * i]!, y0[2 * i + 1]!));
const R = VIEW_FACTOR * rMax;

let stepper: Dop853;
let w = new Float64Array(9), wNext = new Float64Array(9);
const y = new Float64Array(12), bodies = new Float64Array(6);
let s = 0, ds = 0.1, samples = 0, now = 0, endedAt: number | null = null;
// The last drawn sample's branch of each square root, and its u (for the next sample's continuity).
let lastB: C[] | null = null, lastU: C[] | null = null;
const point: Vec3 = [0, 0, 0];

interface Lift { readonly b: C[]; readonly u: C[]; readonly step: number }
/** The Levi-Civita lifts u of every chart at x, continuing the last drawn sample's branch. */
function lift(x: Float64Array): Lift {
  const x1: C = [x[0]!, x[1]!], x2: C = [x[2]!, x[3]!], x1s = cmul(x1, x1), x2s = cmul(x2, x2);
  const z: C[] = [cmul([0, 2], cmul(x1, x2)), cmul([0, 1], cadd(x1s, cscale(-1, x2s))), cadd(x1s, x2s)]; // z12, z23, z31
  const b: C[] = [], u: C[] = [];
  let step = 0;
  for (let c = 0; c < 3; c++) {
    const zc = z[c]!, zk = z[(c + 2) % 3]!;
    let root = csqrt(cadd(cmul(zk, zk), cscale(0.5, cmul(zc, zc))));
    const before = lastB?.[c];
    if (before !== undefined && root[0] * before[0] + root[1] * before[1] < 0) root = cscale(-1, root);
    b.push(root);
    const uc = cscale(K, cdiv(zc, root));
    u.push(uc);
    const prev = lastU?.[c];
    if (prev !== undefined) step = Math.max(step, Math.abs(Math.atan2(uc[1] * prev[0] - uc[0] * prev[1], uc[0] * prev[0] + uc[1] * prev[1])));
  }
  return { b, u, step };
}

function restart(): void {
  stepper = new Dop853(system, { rtol: TOLERANCE, atol: TOLERANCE });
  const w0 = new Float64Array(9);
  system.fromCartesian(y0, 0, w0);
  stepper.reset(0, w0);
  w = Float64Array.from(w0);
  s = 0; ds = 0.1; samples = 0; now = 0; endedAt = null;
  lastB = null; lastU = null;
  for (const v of spheres) v.clear();
  qView.setBodyCount(3, MASSES);
  qView.setBounds({ xmin: -R, xmax: R, ymin: -R, ymax: R });
  draw(w, lift(w));
}

/** Draw the sample x (a state of the Lemaître system) with its lifts. */
function draw(x: Float64Array, l: Lift): void {
  system.toCartesian(x, y);
  bodies.set(y.subarray(0, 6));
  qView.push(bodies);
  shape.shape(y, point);
  cartView.push(point);
  for (let c = 0; c < 3; c++) { sphereOf(l.u[c]!, [1, 0], point); lcViews[c]!.push(point); }
  sphereOf([x[0]!, x[1]!], [x[2]!, x[3]!], point);
  coverView.push(point);
  lastB = l.b; lastU = l.u;
  samples++;
  $("time").textContent = `t = ${x[8]!.toFixed(2)}`;
}

/** Advance the playback clock by dt, drawing every sample up to it. */
function advance(dt: number): void {
  if (endedAt !== null) {
    if ((now += dt) > endedAt + PAUSE) restart();
    return;
  }
  now += dt * speed;
  for (;;) {
    if (samples >= MAX_SAMPLES) { endedAt = now / speed; now = endedAt; return; }
    const sNext = s + ds;
    while (stepper.t < sNext) if (stepper.step() !== "ok") { endedAt = now / speed; now = endedAt; return; }
    stepper.interpolate(sNext, wNext);
    const l = lift(wNext);
    if (l.step > MAX_STEP && ds > DS_MIN) { // too far: a shorter step. Dense output covers only the last step, so start over from the last sample.
      ds = Math.max(DS_MIN, ds / 2);
      stepper.reset(s, w);
      continue;
    }
    if (wNext[8]! > now) return;                                                          // not yet reached by the clock
    w.set(wNext);
    s = sNext;
    draw(w, l);
    if (l.step < MAX_STEP / 3) ds = Math.min(DS_MAX, ds * 1.5);
  }
}

// After the orbit ends the clock counts wall-clock seconds, so the pause is PAUSE long whatever the speed.
let last: number | null = null;
function frame(t: number): void {
  const dt = last === null ? 0 : Math.min(0.1, (t - last) / 1000);
  last = t;
  advance(dt);
  for (const v of spheres) v.render();
  qView.render();
  requestAnimationFrame(frame);
}
restart();
requestAnimationFrame(frame);
