// A periodic brake orbit, in the plane and on the shape sphere (the paper's Fig. 1).
//
//   node figures/brake-orbit.ts ["F1 (1, 1, 1)" [longitude latitude]]
//
// The orbit is an entry of data/ics/li-liao-2018-free-fall.json; the two angles
// (degrees) say where the shape sphere is seen from.
//
// Left: the three bodies fall from rest at the triangle ABC, come to rest again
// half a period later at A′B′C′, and return the way they came. Right: the same
// motion as a curve of triangle shapes on the shape sphere. It crosses the
// equator (the collinear shapes) at each syzygy; the equator's three arcs are
// colored by the body that is in the middle there.

import { ThreeBodyShape } from "../src/index.ts";
import { bodyPathData, extent, integrate, loadSet, positions, polygonPoints } from "./lib/orbit.ts";
import { done, writeFigure } from "./lib/render.ts";
import { paperSphere } from "./lib/shape-disc.ts";
import { sphereView, type Vec3 } from "./lib/sphere.ts";
import { bodyColor, FAINT, FONT, INK, INK_SOFT, PAPER, PAPER_NAME, RULE, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, fitFrame, label, svgDocument } from "./lib/svg.ts";

const name = process.argv[2] ?? "F1 (1, 1, 1)";
/** Viewing directions of the shape sphere [longitude, latitude], chosen by eye. */
const VIEWS: Record<string, [number, number]> = { "F1 (1, 1, 1)": [45, 32] };
const set = loadSet("li-liao-2018-free-fall.json");
const ic = set.orbits.find((o) => o.name === name);
if (!ic) throw new Error(`no orbit named ${name} in ${set.id}`);
const period = Number(ic.period);
const orbit = integrate(set, ic, period / 2);
console.log(`${name}: speed at T/2 is ${orbit.endSpeed.toExponential(1)} of the top speed; ${orbit.syzygies.length} syzygies; closest approach ${orbit.closest.toExponential(1)}`);

const W = TEXT_WIDTH, H = 196;
const out: string[] = [];

// ---------------------------------------------------------------- the plane
{
  const frame = fitFrame(extent(orbit.samples), { left: 14, top: 14, width: 196, height: H - 28 });
  const start = positions(orbit.samples[0]!), end = positions(orbit.samples.at(-1)!);

  // The two brake triangles.
  out.push(`<polygon points="${polygonPoints(start, frame)}"${attrs({ fill: FAINT, "fill-opacity": 0.55, stroke: RULE, "stroke-width": STROKE.guide, "stroke-linejoin": "round" })}/>`);
  out.push(`<polygon points="${polygonPoints(end, frame)}"${attrs({ fill: FAINT, "fill-opacity": 0.55, stroke: RULE, "stroke-width": STROKE.guide, "stroke-linejoin": "round", "stroke-dasharray": "2.2 1.6" })}/>`);

  // The paths, one color per body.
  for (let b = 0; b < 3; b++) {
    out.push(`<path d="${bodyPathData(orbit.samples, b, frame)}"${attrs({ fill: "none", stroke: bodyColor(b), "stroke-width": STROKE.orbit, "stroke-linecap": "round", "stroke-linejoin": "round" })}/>`);
  }

  // The bodies at the two brake instants: filled at t = 0, open at t = T/2. Labels are
  // pushed away from the triangle's center so they sit outside it.
  const letters = ["A", "B", "C"];
  const mark = (pts: [number, number][], open: boolean, prime: string) => {
    const cx = (pts[0]![0] + pts[1]![0] + pts[2]![0]) / 3, cy = (pts[0]![1] + pts[1]![1] + pts[2]![1]) / 3;
    pts.forEach(([x, y], b) => {
      const X = frame.x(x), Y = frame.y(y);
      out.push(`<circle${attrs({ cx: X, cy: Y, r: 2.1, fill: open ? PAPER : bodyColor(b), stroke: bodyColor(b), "stroke-width": 0.9 })}/>`);
      const dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy);
      const lx = X + (7.5 * dx) / l, ly = Y - (7.5 * dy) / l + 0.33 * FONT.label;
      // Name the vertices by the paper's body number: A is body 1, B body 2, C body 3.
      out.push(label(lx, ly, letters[PAPER_NAME[b]! - 1]! + prime, { anchor: "middle" }));
    });
  };
  mark(start, false, "");
  mark(end, true, "'");
}

// ---------------------------------------------------------------- the shape sphere
{
  const shape = new ThreeBodyShape(orbit.masses);
  // Everything on the sphere goes through paperSphere: the sphere as the paper draws it (lib/shape-disc.ts).
  const raw = shape.specialPoints();
  const special = {
    collisions: raw.collisions.map((c) => ({ ...c, s: paperSphere(c.s) as Vec3 })),
    euler: raw.euler.map((e) => ({ ...e, s: paperSphere(e.s) as Vec3 })),
    lagrange: raw.lagrange.map((l) => ({ ...l, s: paperSphere(l.s) as Vec3 })),
  };
  const s: Vec3[] = orbit.samples.map((sample) => { const v: [number, number, number] = [0, 0, 0]; shape.shape(sample.y, v); return paperSphere(v); });

  // Where the sphere is seen from: chosen by eye for the orbits in VIEWS; otherwise
  // the longitude that puts the most of the curve on the near side.
  let [longitude, latitude] = VIEWS[name] ?? [Number.NaN, 28];
  if (process.argv[3] !== undefined) longitude = Number(process.argv[3]);
  if (process.argv[4] !== undefined) latitude = Number(process.argv[4]);
  if (Number.isNaN(longitude)) {
    let best = -Infinity;
    for (let lon = 0; lon < 360; lon += 2) {
      const trial = sphereView(0, 0, 1, lon, latitude);
      let score = 0;
      for (const v of s) score += Math.min(0.4, trial.project(v)[2]); // depth, capped: no credit for being dead center
      if (score > best) { best = score; longitude = lon; }
    }
  }
  console.log(`sphere seen from longitude ${longitude}°, latitude ${latitude}°`);
  const view = sphereView(276, H / 2 + 1, 66, longitude, latitude);
  const { cx, cy, radius } = view;

  out.push(`<defs><radialGradient id="ball" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eeede8"/></radialGradient></defs>`);
  out.push(`<circle${attrs({ cx, cy, r: radius, fill: "url(#ball)", stroke: INK, "stroke-width": STROKE.outline })}/>`);

  const draw = (c: { near: string; far: string }, style: Record<string, string | number>, farStyle: Record<string, string | number> = {}) => {
    if (c.far) out.push(`<path d="${c.far}"${attrs({ fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round", ...style, "stroke-dasharray": "1.6 1.6", "stroke-opacity": 0.55, ...farStyle })}/>`);
    if (c.near) out.push(`<path d="${c.near}"${attrs({ fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round", ...style })}/>`);
  };

  // The isosceles great circles: through the poles and each collision point.
  for (const c of special.collisions) draw(view.greatCircle([-c.s[1], c.s[0], 0]), { stroke: RULE, "stroke-width": STROKE.hair });

  // The equator, in three arcs: from collision to collision through the Euler point
  // between them, in the color of the body that is in the middle on that arc.
  for (const e of special.euler) {
    for (const c of special.collisions.filter((c) => c.pair.includes(e.middle))) {
      draw(view.arc(e.s, c.s), { stroke: bodyColor(e.middle), "stroke-width": 1.3 });
    }
  }

  // The orbit's shape curve.
  draw(view.curve(s), { stroke: INK, "stroke-width": STROKE.orbit }, { "stroke-dasharray": "0.2 1.5", "stroke-opacity": 0.8 });

  // Special points and their names.
  const dotAt = (v: Vec3, text: string, dx: number, dy: number, fill = INK) => {
    const [x, y, depth] = view.project(v);
    if (depth < -0.02) return;
    out.push(`<circle${attrs({ cx: x, cy: y, r: 1.5, fill, stroke: PAPER, "stroke-width": 0.5 })}/>`);
    if (text && depth > 0.15) out.push(label(x + dx, y + dy, text, { anchor: dx > 0 ? "start" : dx < 0 ? "end" : "middle", size: FONT.small, fill: INK_SOFT, halo: true }));
  };
  for (const c of special.collisions) {
    const names = c.pair.map((b) => PAPER_NAME[b]!).sort().join("");
    const [x, y] = view.project(c.s);
    dotAt(c.s, `B_{${names}}`, x < cx ? -3.5 : 3.5, 7.5);
  }
  for (const e of special.euler) {
    const [x] = view.project(e.s);
    dotAt(e.s, `E_${PAPER_NAME[e.middle]!}`, x < cx ? -3 : 3, 7.5, bodyColor(e.middle));
  }
  dotAt(special.lagrange[0]!.s, "L", 0, -4.5);

  // The two brake shapes: filled at t = 0, open at t = T/2, as in the plane.
  const ends: [Vec3, boolean][] = [[s[0]!, false], [s.at(-1)!, true]];
  for (const [v, open] of ends) {
    const [x, y, depth] = view.project(v);
    out.push(`<circle${attrs({ cx: x, cy: y, r: 2.1, fill: open ? PAPER : INK, stroke: INK, "stroke-width": 0.9, opacity: depth < 0 ? 0.45 : 1 })}/>`);
  }
}

await writeFigure("brake-orbit", svgDocument(W, H, out.join("\n")));
await done();
