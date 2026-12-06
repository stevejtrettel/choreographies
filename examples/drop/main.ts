// Dropping the third mass, for the talk: the space of free-fall starts. Bodies 1 and 2 are
// pinned at (−1/2, 0) and (1/2, 0); body 3 follows the mouse; the shaded curvilinear triangle
// (x ≥ 0, y ≥ 0, (x + 1/2)² + y² ≤ 1) holds every shape once, up to relabeling and mirroring.
// A click lets go: all three start at rest and fall, integrated live (switching Levi-Civita),
// with the triangle left shaded in the background. After that, a click anywhere restarts the
// same trajectory; "pick again" (or R) goes back to placing body 3.
// Not scaled to energy −1, and not moved to the center of mass: bodies at rest have total
// momentum 0, so the center of mass stays put, and the picture does not jump at the drop
// (the picking view and the orbit view show the same box).
// Optional URL parameters: ?x=…&y=…&speed=<time units per second>

import "../../viz/viz.css";
import "../../viz/page.css";
import { LiveOrbit } from "../../viz/live-orbit.ts";
import { currentTheme, onThemeChange } from "../../viz/theme.ts";

const MASSES = [1, 1, 1];
const HALF_W = 1.5, HALF_H = 1.1; // the box shown, in both views
const VIEW_FACTOR = 2.5;          // the orbit stays within this many times the start's largest distance from the center of mass
const MIN_DISTANCE = 0.05;        // body 3 may not be dropped this close to body 1 or 2 ...
const MIN_HEIGHT = 0.02;          // ... or this close to their line (the orbit would be collinear)

const $ = (id: string) => document.getElementById(id)!;
const params = new URLSearchParams(location.search);
const plane = $("plane") as unknown as SVGSVGElement;
const PICKING_BOX = plane.getAttribute("viewBox")!;
const b3 = $("b3") as unknown as SVGCircleElement;
const again = $("again"), hint = $("hint");

const paint = (colors: readonly string[]) => {
  for (const [i, id] of ["b1", "b2", "b3"].entries()) $(id).setAttribute("fill", colors[i]!);
};
paint(currentTheme().bodies);
onThemeChange((t) => paint(t.bodies));

const live = new LiveOrbit($("orbit"), $("overlay"), {
  speed: Number(params.get("speed") ?? 1.5),
  tolerance: 1e-12,
  trailLength: 3000,
  regularize: true,
});

/** The point (x, y) of the plane under the pointer. */
function worldAt(e: PointerEvent): { x: number; y: number } {
  const p = plane.createSVGPoint();
  p.x = e.clientX; p.y = e.clientY;
  const q = p.matrixTransform(plane.getScreenCTM()!.inverse());
  return { x: q.x, y: -q.y };
}

/** Body 3 can be dropped at (x, y): clear of bodies 1 and 2 and of their line. */
const droppable = (x: number, y: number) =>
  Math.abs(y) >= MIN_HEIGHT && Math.hypot(x + 0.5, y) >= MIN_DISTANCE && Math.hypot(x - 0.5, y) >= MIN_DISTANCE;

function place(x: number, y: number): void {
  b3.setAttribute("cx", String(x));
  b3.setAttribute("cy", String(-y));
  b3.setAttribute("visibility", "visible");
  b3.classList.toggle("bad", !droppable(x, y));
}

/** The start being shown (null while placing body 3). */
let dropped: { x: number; y: number } | null = null;

function drop(x: number, y: number): void {
  dropped = { x, y };
  // At rest at (∓1/2, 0) and (x, y); the center of mass stays at (x/3, y/3).
  const y0 = Float64Array.of(-0.5, 0, 0.5, 0, x, y, 0, 0, 0, 0, 0, 0);
  const r = Math.max(Math.hypot(-0.5 - x / 3, -y / 3), Math.hypot(0.5 - x / 3, -y / 3), Math.hypot(2 * x / 3, 2 * y / 3));
  const k = Math.max(1, (VIEW_FACTOR * r) / HALF_W); // a start far out gets a larger box
  live.start(MASSES, y0, { xmin: -k * HALF_W, xmax: k * HALF_W, ymin: -k * HALF_H, ymax: k * HALF_H });
  plane.setAttribute("viewBox", `${-k * HALF_W} ${-k * HALF_H} ${2 * k * HALF_W} ${2 * k * HALF_H}`); // the triangle stays aligned with the orbit view
  plane.classList.add("dropped");
  hint.hidden = true;
  again.hidden = false;
  const url = new URL(location.href);
  url.searchParams.set("x", x.toFixed(4));
  url.searchParams.set("y", y.toFixed(4));
  history.replaceState(null, "", url);
}

function reset(): void {
  dropped = null;
  live.stop();
  plane.classList.remove("dropped");
  plane.setAttribute("viewBox", PICKING_BOX);
  hint.hidden = false;
  again.hidden = true;
  b3.setAttribute("visibility", "hidden");
  const url = new URL(location.href);
  url.searchParams.delete("x");
  url.searchParams.delete("y");
  history.replaceState(null, "", url);
}

plane.addEventListener("pointermove", (e) => { const { x, y } = worldAt(e); place(x, y); });
plane.addEventListener("pointerleave", () => { if (!plane.classList.contains("dropped")) b3.setAttribute("visibility", "hidden"); });
plane.addEventListener("pointerdown", (e) => { const { x, y } = worldAt(e); if (droppable(x, y)) drop(x, y); });
// After the drop the picking view lets clicks through to the orbit view: a click restarts the orbit.
$("orbit").addEventListener("pointerdown", () => { if (dropped !== null) drop(dropped.x, dropped.y); });
again.addEventListener("click", reset);
addEventListener("keydown", (e) => { if (e.key === "r" || e.key === "R" || e.key === "Escape") reset(); });

// A start given in the URL is dropped at once.
if (params.has("x") && params.has("y") && droppable(Number(params.get("x")), Number(params.get("y")))) drop(Number(params.get("x")), Number(params.get("y")));
