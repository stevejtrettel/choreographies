// Why the borders between cylinder sets are binary collisions, and why crossing
// one swaps two letters of the word.
//
// Two triangles on either side of an isosceles one are dropped. In both, bodies
// 1 and 3 fall almost straight at each other and swing past in a hairpin; on
// one side of the border they pass each other one way round, on the other side
// the other way (exactly on the border they collide). During the swing the line
// through them turns right around and sweeps across body 2 twice: two syzygies
// in quick succession, first with one of the pair in the middle and then with
// the other. Which comes first depends on the way round: 13… or 31….
//
// On the shape sphere, the same thing: the curve of shapes loops around the
// collision point B13, crossing the equator on each side of it, and the two
// loops go around it in opposite senses.
//
//   node figures/collision-swap.ts [--angle=45] [--offset=0.18]
//
// The starts are m1 at distance 1 ∓ offset from m2 = (−1/2, 0), in the direction
// `angle` degrees above the axis (distance 1 is the isosceles triangle).

import { ThreeBodyShape, type Syzygy } from "../src/index.ts";
import { bodyPathData, extent, freeFall, integrate, positions, polygonPoints, type DrawnOrbit, type Sample } from "./lib/orbit.ts";
import { done, writeFigure } from "./lib/render.ts";
import { paperSphere } from "./lib/shape-disc.ts";
import { sphereView, type Vec3 } from "./lib/sphere.ts";
import { bodyColor, FAINT, FONT, INK, INK_SOFT, PAPER, PAPER_NAME, RULE, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, fitFrame, label, n, svgDocument, type Frame } from "./lib/svg.ts";

const option = (name: string, fallback: number): number => {
  const a = process.argv.find((s) => s.startsWith(`--${name}=`));
  return a ? Number(a.split("=")[1]) : fallback;
};
const ANGLE = (option("angle", 45) * Math.PI) / 180, OFFSET = option("offset", 0.18);

// The code's index of the bodies the paper calls 1, 2, 3: the pair that meets is 1 and 3.
const [B1, B2, B3] = [1, 2, 3].map((name) => PAPER_NAME.indexOf(name)) as [number, number, number];

interface Run { readonly orbit: DrawnOrbit; readonly first: Syzygy; readonly second: Syzygy; readonly word: string }

/** Drop the triangle with m1 at distance r from m2, and follow it to a little past its second syzygy. */
function run(r: number): Run {
  const { set, ic } = freeFall(-0.5 + r * Math.cos(ANGLE), r * Math.sin(ANGLE));
  const probe = integrate(set, ic, 1.5, 1e-12, 0.01);
  const [first, second] = probe.syzygies as [Syzygy, Syzygy];
  const orbit = integrate(set, ic, second.t + 0.2 * second.t, 1e-12, 2e-4);
  return { orbit, first, second, word: [first, second].map((z) => PAPER_NAME[z.middle]!).join("") };
}
const runs = [run(1 - OFFSET), run(1 + OFFSET)];
for (const r of runs) console.log(`word ${r.word}…: syzygies at t = ${r.first.t.toFixed(5)}, ${r.second.t.toFixed(5)}; bodies 1 and 3 are ${separation(r.first).toExponential(1)} apart at the first`);

function separation(z: Syzygy): number { return Math.hypot(z.y[2 * B1]! - z.y[2 * B3]!, z.y[2 * B1 + 1]! - z.y[2 * B3 + 1]!); }
const at = (z: Syzygy, body: number): [number, number] => [z.y[2 * body]!, z.y[2 * body + 1]!];

const W = TEXT_WIDTH, H = 196;
const out: string[] = [];
const PANEL = 108, GAP = 10, TOP = 15, WHOLE = 78, CLOSE = 66;
const small = { size: FONT.small, fill: INK_SOFT } as const;

/** An arrowhead at the page point (x, y), pointing along the direction (dx, dy) given in mathematical coordinates (y up). */
function arrowhead(x: number, y: number, dx: number, dy: number, fill: string, size = 4.2): string {
  const angle = (Math.atan2(-dy, dx) * 180) / Math.PI;
  return `<path d="M${n(0.45 * size)},0 L${n(-0.55 * size)},${n(-0.42 * size)} L${n(-0.55 * size)},${n(0.42 * size)} Z" fill="${fill}" transform="translate(${n(x)} ${n(y)}) rotate(${n(angle)})"/>`;
}

/** The paths of some bodies, clipped to a rectangle. */
function paths(samples: readonly Sample[], bodies: readonly number[], frame: Frame, clip: string, width: number): string {
  return `<g clip-path="url(#${clip})">` + bodies.map((b) =>
    `<path d="${bodyPathData(samples, b, frame, 0.01)}"${attrs({ fill: "none", stroke: bodyColor(b), "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round" })}/>`).join("") + "</g>";
}

runs.forEach(({ orbit, first, second, word }, k) => {
  const left = 2 + k * (PANEL + GAP);
  out.push(label(left + PANEL / 2, TOP - 5, `\\text{the word begins }${word}`, { anchor: "middle", ...small }));

  // ---- The whole fall, to a little past the second syzygy.
  const wholeRect = { left: left + 11, top: TOP + 9, width: PANEL - 22, height: WHOLE - 16 };
  const frame = fitFrame(extent(orbit.samples), wholeRect);
  const start = positions(orbit.samples[0]!);
  out.push(`<defs><clipPath id="whole${k}"><rect${attrs({ x: left, y: TOP, width: PANEL, height: WHOLE })}/></clipPath></defs>`);
  out.push(`<polygon points="${polygonPoints(start, frame)}"${attrs({ fill: FAINT, "fill-opacity": 0.55, stroke: RULE, "stroke-width": STROKE.guide, "stroke-linejoin": "round" })}/>`);
  out.push(paths(orbit.samples, [0, 1, 2], frame, `whole${k}`, STROKE.orbit));
  start.forEach(([x, y], b) => {
    out.push(`<circle${attrs({ cx: frame.x(x), cy: frame.y(y), r: 2, fill: bodyColor(b), stroke: PAPER, "stroke-width": 0.5 })}/>`);
    const cx = (start[0]![0] + start[1]![0] + start[2]![0]) / 3, cy = (start[0]![1] + start[1]![1] + start[2]![1]) / 3;
    const l = Math.hypot(x - cx, y - cy);
    out.push(label(frame.x(x) + (6.5 * (x - cx)) / l, frame.y(y) - (6.5 * (y - cy)) / l + 0.33 * FONT.small, `${PAPER_NAME[b]!}`, { anchor: "middle", size: FONT.small }));
  });

  // ---- The swing, enlarged: the square around where bodies 1 and 3 pass each other.
  const p1 = at(first, B1), p3 = at(first, B3), q1 = at(second, B1), q3 = at(second, B3);
  const cx = (p1[0] + p3[0] + q1[0] + q3[0]) / 4, cy = (p1[1] + p3[1] + q1[1] + q3[1]) / 4;
  const half = 1.25 * Math.max(separation(first), separation(second));
  const closeTop = TOP + WHOLE + 8, side = Math.min(PANEL, CLOSE), closeLeft = left + (PANEL - side) / 2;
  const close = fitFrame({ x0: cx - half, y0: cy - half, x1: cx + half, y1: cy + half }, { left: closeLeft, top: closeTop, width: side, height: side });
  // Where it is in the picture above, joined to the enlargement.
  const m = Math.max(1.6, half * frame.scale);
  out.push(`<rect${attrs({ x: frame.x(cx) - m, y: frame.y(cy) - m, width: 2 * m, height: 2 * m, fill: "none", stroke: INK, "stroke-width": 0.4 })}/>`);
  for (const sx of [-1, 1]) out.push(`<line${attrs({ x1: frame.x(cx) + sx * m, y1: frame.y(cy) + m, x2: closeLeft + (sx === -1 ? 0 : side), y2: closeTop, stroke: INK_SOFT, "stroke-width": STROKE.hair })}/>`);
  out.push(`<rect${attrs({ x: closeLeft, y: closeTop, width: side, height: side, fill: PAPER, stroke: INK, "stroke-width": 0.4 })}/>`);
  out.push(`<defs><clipPath id="close${k}"><rect${attrs({ x: closeLeft, y: closeTop, width: side, height: side })}/></clipPath></defs>`);

  // The line of the syzygies: through the pair, toward body 2 (it hardly turns between the two).
  const p2 = at(first, B2), dx = p2[0] - cx, dy = p2[1] - cy, d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d;
  out.push(`<g clip-path="url(#close${k})"><line${attrs({ x1: close.x(cx - 3 * half * ux), y1: close.y(cy - 3 * half * uy), x2: close.x(cx + 3 * half * ux), y2: close.y(cy + 3 * half * uy), stroke: RULE, "stroke-width": STROKE.guide, "stroke-dasharray": "2 1.5" })}/></g>`);
  out.push(paths(orbit.samples, [B1, B3], close, `close${k}`, STROKE.orbit));
  // Arrowheads on the two paths, where they come into the square and where they leave.
  for (const b of [B1, B3]) {
    const inside = orbit.samples.map((sample, i) => (Math.abs(sample.y[2 * b]! - cx) < half && Math.abs(sample.y[2 * b + 1]! - cy) < half ? i : -1)).filter((i) => i >= 0);
    for (const fraction of [0.1, 0.93]) {
      const sample = orbit.samples[inside[Math.floor(fraction * (inside.length - 1))]!]!;
      out.push(arrowhead(close.x(sample.y[2 * b]!), close.y(sample.y[2 * b + 1]!), sample.y[6 + 2 * b]!, sample.y[6 + 2 * b + 1]!, bodyColor(b)));
    }
  }
  // An arrowhead on the line, on the side of body 2, with its name.
  const tipX = close.x(cx + 0.84 * half * ux), tipY = close.y(cy + 0.84 * half * uy);
  out.push(arrowhead(tipX, tipY, ux, uy, INK_SOFT));
  out.push(label(tipX - 4 * ux - 7 * uy, tipY + 4 * uy - 7 * ux + 2.5, "\\text{to }2", { anchor: "middle", size: FONT.tiny, fill: INK_SOFT, halo: true }));

  // Under it, the order of the bodies along that line at the two syzygies.
  [first, second].forEach((z, i) => {
    const other = z.middle === B1 ? B3 : B1, y = closeTop + side + 10 + i * 9.5;
    out.push(label(left + 2, y + 2.2, i === 0 ? "\\text{first syzygy}" : "\\text{second syzygy}", { size: FONT.tiny, fill: INK_SOFT }));
    const x = left + 56;
    out.push(`<line${attrs({ x1: x - 4, y1: y, x2: x + 44, y2: y, stroke: RULE, "stroke-width": STROKE.guide })}/>`);
    // The pair close together, body 2 far off: the one on body 2's side is in the middle.
    [[other, 0], [z.middle, 9], [B2, 40]].forEach(([body, dx]) => {
      out.push(`<circle${attrs({ cx: x + dx!, cy: y, r: 2.4, fill: bodyColor(body!), stroke: PAPER, "stroke-width": 0.5 })}/>`);
    });
  });
});

// ---------------------------------------------------------------- the shape sphere, near B13
{
  const left = 2 + 2 * (PANEL + GAP), width = W - left - 2, top = TOP, height = H - TOP - 3;
  const shape = new ThreeBodyShape([1, 1, 1]), special = shape.specialPoints();
  const B: Vec3 = paperSphere(special.collisions.find((c) => c.pair.includes(B1) && c.pair.includes(B3))!.s);
  const E = (body: number): Vec3 => paperSphere(special.euler.find((e) => e.middle === body)!.s);
  out.push(label(left + width / 2, TOP - 5, "\\text{on the shape sphere, near }B_{13}", { anchor: "middle", ...small }));

  // The curves of shapes; how far they stray from B13 at the second syzygy sets the enlargement.
  const curves = runs.map(({ orbit }) => orbit.samples.map((s) => { const v: [number, number, number] = [0, 0, 0]; shape.shape(s.y, v); return paperSphere(v) as Vec3; }));
  const angleFrom = (s: Vec3) => Math.acos(Math.min(1, s[0] * B[0] + s[1] * B[1] + s[2] * B[2]));
  const reach = Math.max(...runs.map((r) => { const v: [number, number, number] = [0, 0, 0]; shape.shape(r.second.y, v); return angleFrom(paperSphere(v)); }),
    ...runs.map((r) => { const v: [number, number, number] = [0, 0, 0]; shape.shape(r.first.y, v); return angleFrom(paperSphere(v)); }));
  // Seen from straight above B13 and from so close that the sphere is almost flat.
  const radius = (0.3 * width) / reach;
  const view = sphereView(left + width / 2, top + 0.66 * height, radius, (Math.atan2(B[1], B[0]) * 180) / Math.PI, 0);
  out.push(`<defs><clipPath id="patch"><rect${attrs({ x: left, y: top, width, height })}/></clipPath></defs>`);
  out.push(`<rect${attrs({ x: left, y: top, width, height, fill: "#f6f5f1", stroke: "none" })}/>`);
  const g: string[] = [];
  // The equator on either side of B13, in the color of the body in the middle there.
  for (const body of [B1, B3]) g.push(`<path d="${view.arc(B, E(body)).near}"${attrs({ fill: "none", stroke: bodyColor(body), "stroke-width": 1.6 })}/>`);
  // The two curves, the second dashed, with arrowheads; only their parts near B13 matter here.
  const inPatch = (s: Vec3) => { const [x, y] = view.project(s); return x > left && x < left + width && y > top && y < top + height; };
  curves.forEach((curve, k) => {
    const nearby = curve.filter((s) => angleFrom(s) < 6 * reach);
    g.push(`<path d="${view.curve(nearby).near}"${attrs({ fill: "none", stroke: INK, "stroke-width": STROKE.orbit, "stroke-linejoin": "round", ...(k === 1 ? { "stroke-dasharray": "3 1.6" } : {}) })}/>`);
    const shown = nearby.filter(inPatch);
    for (const fraction of [0.12, 0.9]) {
      const i = Math.floor(fraction * (shown.length - 2)), [x, y] = view.project(shown[i]!), [x2, y2] = view.project(shown[i + 1]!);
      g.push(arrowhead(x, y, x2 - x, -(y2 - y), INK, 5));
    }
    // The curve's word, beside where it leaves at the top.
    const [x, y] = view.project(shown[Math.floor(0.9 * (shown.length - 2))]!);
    const inward = x < left + width / 2 ? 1 : -1;
    g.push(label(x + 7 * inward, y + 2.5, `${runs[k]!.word}…`, { anchor: inward === 1 ? "start" : "end", size: FONT.small, halo: true }));
  });
  out.push(`<g clip-path="url(#patch)">${g.join("")}</g>`);
  const [bx, by] = view.project(B);
  out.push(`<circle${attrs({ cx: bx, cy: by, r: 1.8, fill: INK, stroke: PAPER, "stroke-width": 0.5 })}/>`);
  out.push(label(bx, by - 5, "B_{13}", { anchor: "middle", ...small }));
  out.push(label(left + 4, top + height - 5, "\\text{1 in the middle}", { ...small, size: FONT.tiny }));
  out.push(label(left + width - 4, top + height - 5, "\\text{3 in the middle}", { anchor: "end", ...small, size: FONT.tiny }));
  for (const [x, body] of [[left + 4, B1], [left + width - 4 - 22, B3]] as const) out.push(`<line${attrs({ x1: x, y1: top + height - 14, x2: x + 22, y2: top + height - 14, stroke: bodyColor(body), "stroke-width": 1.6 })}/>`);
  out.push(`<rect${attrs({ x: left, y: top, width, height, fill: "none", stroke: INK, "stroke-width": 0.4 })}/>`);
}

await writeFigure("collision-swap", svgDocument(W, H, out.join("\n")));
await done();
