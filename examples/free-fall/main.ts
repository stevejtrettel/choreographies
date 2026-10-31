// Free-fall (brake) orbits, equal masses: bodies at rest at (−1/2, 0), (1/2, 0), (x, y),
// scaled to energy E = −1 (positions × U, see freeFallStart), so (x, y) only picks
// the starting shape. Click (x, y) in the region x ≥ 0, y ≥ 0, (x + 1/2)² + y² ≤ 1
// to integrate it live, in the center-of-mass frame, in a view sized to the start.
// The scaled motion is λ^{3/2} times slower (λ = U); playback is sped up by the
// same factor, so every start animates at its natural pace.
// Optional URL parameters: ?x=…&y=…&speed=<multiplier>&tol=<tolerance>&steps=1

import "../../viz/viz.css";
import "../page.css";
import { freeFallStart, initialState, NBodySystem, type InitialConditionSet } from "../../src/index.ts";
import { RegionPicker } from "../../viz/region-picker.ts";
import { LiveOrbit } from "../../viz/live-orbit.ts";

const MASSES = [1, 1, 1];
const ENERGY = -1;
const VIEW_FACTOR = 2.5; // view half-width, in units of the start's largest distance from the center of mass

const params = new URLSearchParams(location.search);
const speedFactor = Number(params.get("speed") ?? 1);
const live = new LiveOrbit(document.getElementById("orbit")!, document.getElementById("overlay")!, {
  speed: speedFactor,
  tolerance: Number(params.get("tol") ?? 1e-12),
  trailLength: 2000,
  showSteps: params.get("steps") === "1",
});

// "steps": draw the trails as dots at the integrator's accepted steps instead of
// curves (which are drawn from dense output between steps). Also ?steps=1.
const stepsBox = document.getElementById("steps") as HTMLInputElement;
stepsBox.checked = params.get("steps") === "1";
stepsBox.addEventListener("change", () => live.setShowSteps(stepsBox.checked));
const system = new NBodySystem({ masses: MASSES });

const inRegion = (x: number, y: number) => x >= 0 && y >= 0 && (x + 0.5) ** 2 + y * y <= 1;

// Boundary: x-axis from (0, 0) to (1/2, 0), the arc of radius 1 about (−1/2, 0)
// up to (0, √3/2), then down the y-axis.
const boundary: [number, number][] = [[0, 0], [0.5, 0]];
for (let k = 1; k <= 60; k++) {
  const a = (k / 60) * (Math.PI / 3);
  boundary.push([-0.5 + Math.cos(a), Math.sin(a)]);
}

// Known periodic orbits: Li & Liao, the equal-mass ones (Table A1).
const files = import.meta.glob<InitialConditionSet>("../../data/ics/li-liao-2018-free-fall.json", { eager: true, import: "default" });
const table = Object.values(files)[0]!;
const points = table.orbits.filter((ic) => ic.masses?.every((m) => m === 1) ?? true).map((ic) => {
  const { y0 } = initialState(table, ic);
  return { label: ic.name.replace(/ \(.*\)$/, ""), x: y0[4]!, y: y0[5]! }; // "F15 (1, 1, 1)" → "F15"
});

function launch(x: number, y: number): void {
  const { y0, scale } = freeFallStart(system, x, y, ENERGY);
  let r = 0;
  for (let i = 0; i < 3; i++) r = Math.max(r, Math.hypot(y0[2 * i]!, y0[2 * i + 1]!));
  const R = VIEW_FACTOR * r;
  live.setSpeed(speedFactor * scale ** 1.5);
  live.start(MASSES, y0, { xmin: -R, xmax: R, ymin: -R, ymax: R });
  picker.setCurrent(x, y);
  const url = new URL(location.href);
  url.searchParams.set("x", String(x));
  url.searchParams.set("y", String(y));
  history.replaceState(null, "", url);
}

const picker = new RegionPicker(document.getElementById("picker")!, {
  xRange: [-0.06, 0.62],
  yRange: [-0.06, 0.92],
  boundary,
  contains: inRegion,
  points,
  tick: 0.1,
  onPick: (x, y) => launch(x, y),
});

// Start at the URL's point, or at F15 (a periodic orbit with no close encounters).
const f15 = points.find((p) => p.label === "F15")!;
const px = Number(params.get("x")), py = Number(params.get("y"));
if (params.has("x") && params.has("y") && inRegion(px, py)) launch(px, py);
else launch(f15.x, f15.y);
