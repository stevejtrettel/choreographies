// One brake orbit in the plane and on the shape sphere (for the paper's §The Shape Sphere, after the
// sphere is introduced): F1 (1, 0.8, 0.6) of Li–Liao, the orbit of the syzygy row, over half a period.
// Left: its paths, with each syzygy's line, numbered. Right: its shape curve on the (mass-weighted)
// shape sphere, seen in 3D; it crosses the equator, the collinear shapes, at each syzygy, on the arc
// of the body in the middle. The crossings are numbered as the lines are.
//
//   node figures/orbit-shape.ts ["F1 (1, 0.8, 0.6)"] [--lon=100] [--lat=15] [--triangles]

import { bodyPathData, extent, integrate, loadSet, positions, type Sample } from "./lib/orbit.ts";
import { massDisc, namesByMass } from "./lib/mass-disc.ts";
import { done, writeFigure } from "./lib/render.ts";
import { sphereView, type Vec3 } from "./lib/sphere.ts";
import { colorOfName, FAINT, FONT, INK, INK_SOFT, PAPER, RULE, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, fitFrame, label, svgDocument, type Frame } from "./lib/svg.ts";

const args = process.argv.slice(2), option = (k: string, d: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=")[1] ?? d;
const TRIANGLES = args.includes("--triangles"); // the two brake triangles in the plane (off: they clutter the syzygy lines)
const name = args.find((s) => !s.startsWith("--")) ?? "F1 (1, 0.8, 0.6)";
const set = loadSet("li-liao-2018-free-fall.json");
const ic = set.orbits.find((o) => o.name === name);
if (!ic) throw new Error(`no orbit named ${name}`);
const orbit = integrate(set, ic, Number(ic.period) / 2, 1e-13, 5e-4);
const masses = orbit.masses, NAME = namesByMass(masses), color = (b: number) => colorOfName(NAME[b]!);
const heaviest = Math.max(...masses);
console.log(`${name}: word ${orbit.syzygies.map((z) => NAME[z.middle]).join("")}`);

// Layout, in points: the plane (left), the sphere (right).
const GAP = 14, PW = (TEXT_WIDTH - GAP) / 2, PH = PW * 0.86, top0 = 2; // no titles and no frame: just the two pictures
const out: string[] = [];

// ---- the plane
const box = extent(orbit.samples), start = positions(orbit.samples[0]!), end = positions(orbit.samples.at(-1)!);
function plane(top: number, syzygies: boolean) {
  const frame = fitFrame(box, { left: 6, top: top + 6, width: PW - 12, height: PH - 12 }), id = `plane-${top}`;
  out.push(`<defs><clipPath id="${id}"><rect${attrs({ x: 0, y: top, width: PW, height: PH })}/></clipPath></defs><g clip-path="url(#${id})">`);
  if (TRIANGLES) out.push(`<polygon points="${start.map(([x, y]) => frame.p(x, y)).join(" ")}"${attrs({ fill: FAINT, "fill-opacity": 0.7, stroke: RULE, "stroke-width": STROKE.guide, "stroke-linejoin": "round" })}/>`);
  if (TRIANGLES) out.push(`<polygon points="${end.map(([x, y]) => frame.p(x, y)).join(" ")}"${attrs({ fill: "none", stroke: INK_SOFT, "stroke-width": STROKE.hair, "stroke-dasharray": "1.8 1.3", "stroke-linejoin": "round" })}/>`);
  const numbers: string[] = [];
  if (syzygies) orbit.syzygies.forEach((z, k) => {
    const [line, tip] = syzygyLine(z.y, z.middle, frame, { x0: 0, y0: top, x1: PW, y1: top + PH });
    out.push(line);
    numbers.push(label(tip[0], tip[1] + 2.4, `${k + 1}`, { anchor: "middle", size: FONT.tiny, fill: INK, halo: true }));
  });
  for (const b of [0, 1, 2].sort((a, c) => masses[c]! - masses[a]!)) {
    out.push(`<path d="${bodyPathData(orbit.samples, b, frame)}"${attrs({ fill: "none", stroke: color(b), "stroke-width": (1.1 * masses[b]!) / heaviest, "stroke-linecap": "round", "stroke-linejoin": "round" })}/>`);
  }
  for (const [pts, open] of [[start, false], [end, true]] as const) pts.forEach(([x, y], b) => {
    out.push(`<circle${attrs({ cx: frame.x(x), cy: frame.y(y), r: 0.9 + (1.1 * masses[b]!) / heaviest, fill: open ? PAPER : color(b), stroke: color(b), "stroke-width": 0.7 })}/>`);
  });
  out.push(`</g>`, ...numbers);
}

/** A syzygy's line across the whole panel (gray), and a point just inside the panel at one end of it, for its number. */
function syzygyLine(y: Float64Array, middle: number, frame: Frame, panel: { x0: number; y0: number; x1: number; y1: number }): [string, [number, number]] {
  const p = positions({ t: 0, y }), [a, b] = [0, 1, 2].filter((k) => k !== middle).map((k) => p[k]!) as [[number, number], [number, number]];
  const A = [frame.x(a[0]), frame.y(a[1])], B = [frame.x(b[0]), frame.y(b[1])], dx = B[0]! - A[0]!, dy = B[1]! - A[1]!;
  // The part of the line A + t (B − A) inside the panel, less a margin for the number.
  const m = 5, ts: number[] = [];
  for (const [x, d, lo, hi] of [[A[0]!, dx, panel.x0 + m, panel.x1 - m], [A[1]!, dy, panel.y0 + m, panel.y1 - m]] as const) {
    if (Math.abs(d) < 1e-9) continue;
    ts.push((lo - x) / d, (hi - x) / d);
  }
  const lo = Math.max(...[0, 1, 2, 3].filter((i) => i % 2 === 0).map((i) => Math.min(ts[i]!, ts[i + 1]!)).filter(Number.isFinite));
  const hi = Math.min(...[0, 1, 2, 3].filter((i) => i % 2 === 0).map((i) => Math.max(ts[i]!, ts[i + 1]!)).filter(Number.isFinite));
  const at = (t: number): [number, number] => [A[0]! + t * dx, A[1]! + t * dy];
  const [x1, y1] = at(lo - 10), [x2, y2] = at(hi + 10), tip = at(hi);
  return [`<line${attrs({ x1, y1, x2, y2, stroke: INK_SOFT, "stroke-width": 0.4 })}/>`, tip];
}

// ---- the shape sphere
const disc = massDisc(masses, NAME);
const sv = new Float64Array(3), q = new Float64Array(6);
/** The point of the (turned) sphere of a state y. */
const onSphere = (y: Float64Array): Vec3 => { q.set(y.subarray(0, 6)); disc.shape.shape(q, sv); return disc.turn([...sv]); };
function sphere(top: number) {
  const R = PH / 2 - 8, view = sphereView(PW + GAP + PW / 2, top + PH / 2, R, Number(option("lon", "100")), Number(option("lat", "15")));
  const { cx, cy } = view, sp = disc.shape.specialPoints();
  out.push(`<circle${attrs({ cx, cy, r: R, fill: "#f6f5f1", stroke: INK, "stroke-width": STROKE.outline })}/>`);
  const draw = (c: { near: string; far: string }, style: Record<string, string | number>, farOpacity = 0.4) => {
    if (c.far) out.push(`<path d="${c.far}"${attrs({ fill: "none", "stroke-linecap": "round", ...style, "stroke-dasharray": "1.2 1.4", "stroke-opacity": farOpacity, "stroke-width": STROKE.hair })}/>`);
    if (c.near) out.push(`<path d="${c.near}"${attrs({ fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round", ...style })}/>`);
  };
  // The equator, the collinear shapes: from each Euler point to the two collisions of its middle body, in that body's color.
  for (const e of sp.euler) for (const c of sp.collisions.filter((c) => c.pair.includes(e.middle))) {
    draw(view.arc(disc.turn(e.s), disc.turn(c.s)), { stroke: colorOfName(NAME[e.middle]!), "stroke-width": 1.3 });
  }
  // The shape curve.
  draw(view.curve(orbit.samples.map((x: Sample) => onSphere(x.y))), { stroke: INK, "stroke-width": 0.7 }, 0.6);
  const dot = (s: Vec3, r: number, fill: string, stroke = PAPER) => {
    const [x, y, depth] = view.project(s);
    out.push(`<circle${attrs({ cx: x, cy: y, r, fill, stroke, "stroke-width": 0.5, opacity: depth < 0 ? 0.45 : 1 })}/>`);
    return [x, y, depth] as const;
  };
  for (const c of sp.collisions) dot(disc.turn(c.s), 1.2, INK);
  for (const l of sp.lagrange) dot(disc.turn(l.s), 1.1, INK);
  dot(onSphere(orbit.samples[0]!.y), 1.7, INK);
  dot(onSphere(orbit.samples.at(-1)!.y), 1.7, PAPER, INK);
  // Each syzygy: where the curve crosses the equator, numbered.
  // Where two crossings are close on the page, their numbers go to either side, away from each other.
  const at = orbit.syzygies.map((z) => dot(onSphere(z.y), 1.8, PAPER, INK));
  at.forEach(([x, y, depth], k) => {
    const near = at.findIndex(([x2, y2], j) => j !== k && Math.hypot(x2 - x, y2 - y) < 9);
    const side = near < 0 ? 0 : Math.sign(x - at[near]![0]) || (k < near ? -1 : 1);
    out.push(label(x + 5.5 * side, y + (depth >= 0 ? 9 : -4.5), `${k + 1}`, { anchor: "middle", size: FONT.tiny, fill: depth >= 0 ? INK : INK_SOFT, halo: true }));
  });
}

plane(top0, true); sphere(top0);
await writeFigure("orbit-shape", svgDocument(TEXT_WIDTH, top0 + PH + 2, out.join("\n")));
await done();
