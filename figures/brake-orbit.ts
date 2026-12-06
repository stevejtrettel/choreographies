// A periodic brake orbit, in the plane and as a curve of shapes (the paper's Fig. 1).
//
//   node figures/brake-orbit.ts ["F1 (1, 1, 1)"]
//
// The orbit is an entry of data/ics/li-liao-2018-free-fall.json.
//
// (a) The three bodies fall from rest at the triangle ABC, come to rest again
// half a period later at A′B′C′, and return the way they came. (b) The same
// motion as a curve in the disc of triangle shapes. It touches the rim (the
// collinear shapes) at each syzygy, marked in the color of the body in the middle.

import { ThreeBodyShape } from "../src/index.ts";
import { bodyPathData, extent, integrate, loadSet, positions, polygonPoints } from "./lib/orbit.ts";
import { done, writeFigure } from "./lib/render.ts";
import { paperSphere } from "./lib/shape-disc.ts";
import { bodyColor, FAINT, FONT, INK, INK_SOFT, PAPER, PAPER_NAME, RULE, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, fitFrame, label, svgDocument } from "./lib/svg.ts";

const name = process.argv[2] ?? "F1 (1, 1, 1)";
const set = loadSet("li-liao-2018-free-fall.json");
const ic = set.orbits.find((o) => o.name === name);
if (!ic) throw new Error(`no orbit named ${name} in ${set.id}`);
const period = Number(ic.period);
const orbit = integrate(set, ic, period / 2);
console.log(`${name}: speed at T/2 is ${orbit.endSpeed.toExponential(1)} of the top speed; ${orbit.syzygies.length} syzygies; closest approach ${orbit.closest.toExponential(1)}`);

const W = TEXT_WIDTH, H = 196;
/** The instant of the arrowheads, as a fraction of the half-period. */
const ARROW_AT = 0.22;
const TILE_LIGHT = "#fbfbf9", TILE_SHADED = "#ebeae5";
const out: string[] = [];

// ---------------------------------------------------------------- the plane
{
  const frame = fitFrame(extent(orbit.samples), { left: 14, top: 14, width: 196, height: H - 28 });
  const start = positions(orbit.samples[0]!), end = positions(orbit.samples.at(-1)!);

  // The two brake triangles: where the bodies start (tinted) and where they stop again (dashed).
  out.push(`<polygon points="${polygonPoints(start, frame)}"${attrs({ fill: FAINT, "fill-opacity": 0.7, stroke: RULE, "stroke-width": STROKE.guide, "stroke-linejoin": "round" })}/>`);
  out.push(`<polygon points="${polygonPoints(end, frame)}"${attrs({ fill: "none", stroke: INK_SOFT, "stroke-width": STROKE.guide, "stroke-linejoin": "round", "stroke-dasharray": "2.2 1.6" })}/>`);

  // The paths, one color per body.
  for (let b = 0; b < 3; b++) {
    out.push(`<path d="${bodyPathData(orbit.samples, b, frame)}"${attrs({ fill: "none", stroke: bodyColor(b), "stroke-width": STROKE.orbit, "stroke-linecap": "round", "stroke-linejoin": "round" })}/>`);
  }

  // Which way each body goes: an arrowhead on each path, all at the same instant.
  const when = orbit.samples.reduce((best, x) => (Math.abs(x.t - ARROW_AT * orbit.duration) < Math.abs(best.t - ARROW_AT * orbit.duration) ? x : best));
  for (let b = 0; b < 3; b++) {
    const X = frame.x(when.y[2 * b]!), Y = frame.y(when.y[2 * b + 1]!);
    const vx = when.y[6 + 2 * b]!, vy = -when.y[6 + 2 * b + 1]!, l = Math.hypot(vx, vy);
    const ux = vx / l, uy = vy / l, size = 4.2, half = 1.7;
    const tip = [X + 0.5 * size * ux, Y + 0.5 * size * uy], back = [X - 0.5 * size * ux, Y - 0.5 * size * uy];
    out.push(`<path d="M${tip[0]!.toFixed(2)},${tip[1]!.toFixed(2)}L${(back[0]! - half * uy).toFixed(2)},${(back[1]! + half * ux).toFixed(2)}L${(back[0]! + half * uy).toFixed(2)},${(back[1]! - half * ux).toFixed(2)}Z"${attrs({ fill: bodyColor(b) })}/>`);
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

// ---------------------------------------------------------------- the disc of shapes
// Triangles up to reflection are the upper hemisphere of the shape sphere; seen from above
// it is a disc (lib/shape-disc.ts), as in the paper's pictures of syzygy words. Its rim is
// the collinear triangles, so the curve meets the rim at each syzygy (and turns back: the
// reflection folds the lower hemisphere onto the upper). The three diameters are the
// isosceles triangles; with the rim they cut the disc into six tiles, shaded alternately,
// each a copy of the Anosova domain.
{
  const shape = new ThreeBodyShape(orbit.masses);
  const raw = shape.specialPoints();
  const cx = 274, cy = H / 2 + 3, R = 68;
  const page = (v: readonly number[]): [number, number] => { const p = paperSphere(v); return [cx + R * p[0], cy - R * p[1]]; };
  const shapeOf = (y: Float64Array): [number, number, number] => { const v: [number, number, number] = [0, 0, 0]; shape.shape(y, v); return v; };
  const angleOf = (v: readonly number[]) => { const [x, y] = page(v); return Math.atan2(cy - y, x - cx); };

  // The six tiles: sectors between the rim points B and E, every other one shaded.
  const rimPoints = [...raw.collisions.map((c) => angleOf(c.s)), ...raw.euler.map((e) => angleOf(e.s))].sort((u, v) => u - v);
  const at = (t: number): [number, number] => [cx + R * Math.cos(t), cy - R * Math.sin(t)];
  out.push(`<circle${attrs({ cx, cy, r: R, fill: TILE_LIGHT })}/>`);
  for (let k = 0; k < 6; k += 2) {
    const [p, q] = [at(rimPoints[k]!), at(rimPoints[k + 1]!)];
    out.push(`<path d="M${cx},${cy}L${p[0].toFixed(2)},${p[1].toFixed(2)}A${R},${R} 0 0 0 ${q[0].toFixed(2)},${q[1].toFixed(2)}Z"${attrs({ fill: TILE_SHADED })}/>`);
  }

  // The isosceles diameters: from each collision through the center to the Euler point opposite.
  for (const c of raw.collisions) {
    const [x, y] = page(c.s);
    out.push(`<line${attrs({ x1: x, y1: y, x2: 2 * cx - x, y2: 2 * cy - y, stroke: RULE, "stroke-width": STROKE.guide })}/>`);
  }

  // The rim, in six arcs: from each Euler point to the collisions on either side, in the
  // color of the body in the middle there.
  for (const e of raw.euler) for (const c of raw.collisions.filter((c) => c.pair.includes(e.middle))) {
    const [x0, y0] = page(e.s), [x1, y1] = page(c.s);
    const sweep = ((angleOf(c.s) - angleOf(e.s) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI > 0 ? 0 : 1;
    out.push(`<path d="M${x0.toFixed(2)},${y0.toFixed(2)}A${R},${R} 0 0 ${sweep} ${x1.toFixed(2)},${y1.toFixed(2)}"${attrs({ fill: "none", stroke: bodyColor(e.middle), "stroke-width": 1.4 })}/>`);
  }

  // The orbit's curve of shapes.
  const d = orbit.samples.map((sample, i) => { const [x, y] = page(shapeOf(sample.y)); return `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`; }).join("");
  out.push(`<path d="${d}"${attrs({ fill: "none", stroke: INK, "stroke-width": STROKE.orbit, "stroke-linejoin": "round", "stroke-linecap": "round" })}/>`);

  // The syzygies, on the rim, in the color of the body in the middle.
  for (const z of orbit.syzygies) {
    const [x, y] = page(shapeOf(z.y));
    out.push(`<circle${attrs({ cx: x, cy: y, r: 2, fill: bodyColor(z.middle), stroke: INK, "stroke-width": 0.5 })}/>`);
  }
  console.log(`syzygy word over the half-period: ${orbit.syzygies.map((z) => PAPER_NAME[z.middle]).join("")}`);

  // Special points and their names, outside the rim.
  const named = (v: readonly number[], text: string, fill: string) => {
    const [x, y] = page(v), t = Math.atan2(cy - y, x - cx);
    out.push(`<circle${attrs({ cx: x, cy: y, r: 1.4, fill, stroke: PAPER, "stroke-width": 0.5 })}/>`);
    const lx = cx + (R + 8) * Math.cos(t), ly = cy - (R + 8) * Math.sin(t) + 2.5;
    out.push(label(lx, ly, text, { anchor: Math.abs(Math.cos(t)) < 0.3 ? "middle" : Math.cos(t) > 0 ? "start" : "end", size: FONT.small, fill: INK_SOFT }));
  };
  for (const c of raw.collisions) named(c.s, `B_{${c.pair.map((b) => PAPER_NAME[b]!).sort().join("")}}`, INK);
  for (const e of raw.euler) named(e.s, `E_${PAPER_NAME[e.middle]!}`, bodyColor(e.middle));
  out.push(`<circle${attrs({ cx, cy, r: 1.4, fill: INK })}/>`);
  out.push(label(cx + 3, cy - 3, "L", { size: FONT.small, fill: INK_SOFT, halo: true }));

  // The two brake shapes: filled at t = 0, open at t = T/2, as in the plane.
  for (const [sample, open] of [[orbit.samples[0]!, false], [orbit.samples.at(-1)!, true]] as const) {
    const [x, y] = page(shapeOf(sample.y));
    out.push(`<circle${attrs({ cx: x, cy: y, r: 2.2, fill: open ? PAPER : INK, stroke: INK, "stroke-width": 0.9 })}/>`);
  }
}

out.push(label(4, 10, "\\text{(a)}", { size: FONT.small, fill: INK_SOFT }), label(200, 10, "\\text{(b)}", { size: FONT.small, fill: INK_SOFT }));

await writeFigure("brake-orbit", svgDocument(W, H, out.join("\n")));
await done();
