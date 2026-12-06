// The Anosova domain (the paper's Fig. 2).
//
// m2 and m3 sit on the x-axis at (∓1/2, 0), a unit apart; m1 at (x, y) makes the
// triangle. Every triangle with unlabelled vertices is similar to exactly one
// with m1 in the shaded domain: x ≥ 0 (m1 nearer m3 than m2), y ≥ 0 (up to
// reflection) and |m1 − m2| ≤ 1 (the side m2m3 is the longest).
//
// Left: a triangle, with m1 in the domain behind it. Right: the domain again, its
// sides labelled by the triangles on them, and in small circles the triangle at
// its corners E, B, L, at a point of each side and at a point inside.
//
//   node figures/anosova-domain.ts [--left: only the left panel]

import { DOMAIN_HEIGHT } from "../src/index.ts";
import { done, writeFigure } from "./lib/render.ts";
import { colorOfName, FAINT, FONT, INK, INK_SOFT, PAPER, RULE, STROKE } from "./lib/style.ts";
import { attrs, domainPath, label, n, svgDocument } from "./lib/svg.ts";

const S3 = DOMAIN_HEIGHT;
const DOMAIN = "#d6d4cb";
const small = { size: FONT.small, fill: INK_SOFT } as const;
const out: string[] = [];
const H = 180;

const body = (x: number, y: number, name: number, r: number) =>
  `<circle${attrs({ cx: x, cy: y, r, fill: colorOfName(name), stroke: PAPER, "stroke-width": 0.5 })}/>`;
const dot = (x: number, y: number) => `<circle${attrs({ cx: x, cy: y, r: 1.4, fill: INK })}/>`;

// ---- Left: a triangle, with the domain behind it.
{
  const x0 = -0.62, x1 = 0.62, scale = 112;
  const X = (x: number) => 8 + (x - x0) * scale, Y = (y: number) => H / 2 + (S3 / 2 - y) * scale;
  out.push(`<line${attrs({ x1: X(x0), y1: Y(0), x2: X(x1), y2: Y(0), stroke: INK_SOFT, "stroke-width": STROKE.guide })}/>`);
  out.push(`<path d="${domainPath(X, Y, scale)}"${attrs({ fill: DOMAIN, stroke: INK, "stroke-width": STROKE.outline, "stroke-linejoin": "round" })}/>`);
  const m1: [number, number] = [0.19, 0.47];
  out.push(`<polygon points="${n(X(-0.5))},${n(Y(0))} ${n(X(0.5))},${n(Y(0))} ${n(X(m1[0]))},${n(Y(m1[1]))}"${attrs({ fill: "none", stroke: INK, "stroke-width": STROKE.orbit, "stroke-linejoin": "round" })}/>`);
  out.push(dot(X(0), Y(0)), dot(X(0), Y(S3)));
  out.push(label(X(0) - 3, Y(0) + 9, "E", { anchor: "end", ...small }));
  out.push(label(X(0) - 3, Y(S3) - 3, "L", { anchor: "end", ...small }));
  out.push(label(X(0.5) + 3.5, Y(0) - 4.5, "B", { ...small }));
  out.push(body(X(-0.5), Y(0), 2, 2.4), body(X(0.5), Y(0), 3, 2.4), body(X(m1[0]), Y(m1[1]), 1, 2.4));
  out.push(label(X(-0.5), Y(0) + 10, "m_2", { anchor: "middle" }));
  out.push(label(X(0.5), Y(0) + 10, "m_3", { anchor: "middle" }));
  out.push(label(X(m1[0]) + 4, Y(m1[1]) - 3, "m_1"));
}

// --left: the left panel alone, as its own figure (anosova-domain-left).
if (process.argv.includes("--left")) {
  await writeFigure("anosova-domain-left", svgDocument(156, 124, `<g transform="translate(0,-31)">${out.join("\n")}</g>`));
  await done();
  process.exit(0);
}

// ---- Right: the domain, with the triangle at seven of its points.
const scale = 150;
const ox = 236, oy = 138; // the page position of E
const X = (x: number) => ox + x * scale, Y = (y: number) => oy - y * scale;
out.push(`<path d="${domainPath(X, Y, scale)}"${attrs({ fill: DOMAIN, stroke: INK, "stroke-width": STROKE.outline, "stroke-linejoin": "round" })}/>`);

// The seven points, and where each one's circle sits on the page, in points from E: beside its
// point, just outside the domain for the points on the boundary and inside it for the one inside.
// `equal`: the sides of its triangle that are equal, ticked: "12" is m1m2, "13" m1m3, "23" m2m3.
const ARC_DEG = 40;
const ARC: [number, number] = [-0.5 + Math.cos((ARC_DEG * Math.PI) / 180), Math.sin((ARC_DEG * Math.PI) / 180)];
const out40 = (d: number): [number, number] => [ARC[0] * 150 + d * Math.cos((ARC_DEG * Math.PI) / 180), -ARC[1] * 150 - d * Math.sin((ARC_DEG * Math.PI) / 180)];
const INSETS: { at: [number, number]; circle: [number, number]; name?: string; equal?: string[] }[] = [
  { at: [0, S3], circle: [-30, -116], name: "L", equal: ["12", "13", "23"] },
  { at: [0, 0.42], circle: [-30, -58], equal: ["12", "13"] },
  { at: [0, 0], circle: [-30, 4], name: "E", equal: ["12", "13"] },
  { at: [0.25, 0], circle: [37, 23] },
  { at: [0.5, 0], circle: [104, 4], name: "B" },
  { at: ARC, circle: out40(27), equal: ["12", "23"] },
  { at: [0.08, 0.1], circle: [34, -48] },
];
const R = 16, unit = 23; // the circle's radius, and the side m2m3 inside it

for (const { at: [mx, my], circle, name, equal } of INSETS) {
  const px = X(mx), py = Y(my), cx = X(0) + circle[0], cy = Y(0) + circle[1], dx = cx - px, dy = cy - py;
  // The zoom: from the point to the two tangents of the circle.
  const d = Math.hypot(dx, dy), a = Math.asin(R / d), t = Math.sqrt(d * d - R * R), th = Math.atan2(dy, dx);
  const tan = (s: number) => `${n(px + t * Math.cos(th + s * a))},${n(py + t * Math.sin(th + s * a))}`;
  out.push(`<polygon points="${n(px)},${n(py)} ${tan(1)} ${tan(-1)}"${attrs({ fill: FAINT, "fill-opacity": 0.8, stroke: RULE, "stroke-width": STROKE.hair, "stroke-linejoin": "round" })}/>`);
  out.push(`<circle${attrs({ cx, cy, r: R, fill: PAPER, stroke: RULE, "stroke-width": STROKE.guide })}/>`);
  // The triangle, centered in the circle.
  const ymid = my / 2;
  const p = (x: number, y: number): [number, number] => [cx + x * unit, cy - (y - ymid) * unit];
  const [ax, ay] = p(-0.5, 0), [bx, by] = p(0.5, 0), [qx, qy] = p(mx, my);
  out.push(`<polygon points="${n(ax)},${n(ay)} ${n(bx)},${n(by)} ${n(qx)},${n(qy)}"${attrs({ fill: "none", stroke: INK_SOFT, "stroke-width": STROKE.guide, "stroke-linejoin": "round" })}/>`);
  out.push(body(ax, ay, 2, 1.7));
  if (name === "B") {
    // m1 on m3: one dot, half each color.
    const r = 1.9;
    out.push(`<path d="M${n(bx)},${n(by - r)} A${r},${r} 0 0 0 ${n(bx)},${n(by + r)} Z"${attrs({ fill: colorOfName(1) })}/>`);
    out.push(`<path d="M${n(bx)},${n(by - r)} A${r},${r} 0 0 1 ${n(bx)},${n(by + r)} Z"${attrs({ fill: colorOfName(3) })}/>`);
  } else {
    out.push(body(bx, by, 3, 1.7), body(qx, qy, 1, 1.7));
  }
  // A tick across the middle of each equal side.
  const ends: Record<string, [[number, number], [number, number]]> = { "12": [[qx, qy], [ax, ay]], "13": [[qx, qy], [bx, by]], "23": [[ax, ay], [bx, by]] };
  for (const side of equal ?? []) {
    const [[x1, y1], [x2, y2]] = ends[side]!;
    const mx2 = (x1 + x2) / 2, my2 = (y1 + y2) / 2, len = Math.hypot(x2 - x1, y2 - y1), h = 1.6;
    const nx = (-(y2 - y1) / len) * h, ny = ((x2 - x1) / len) * h;
    out.push(`<line${attrs({ x1: mx2 - nx, y1: my2 - ny, x2: mx2 + nx, y2: my2 + ny, stroke: INK, "stroke-width": STROKE.guide })}/>`);
  }
  out.push(name ? dot(px, py) : `<circle${attrs({ cx: px, cy: py, r: 1.2, fill: INK })}/>`);
}
out.push(label(X(0) + 4, Y(S3) + 9, "L", { ...small }));
out.push(label(X(0) + 3, Y(0) - 4, "E", { ...small }));
out.push(label(X(0.5) - 3, Y(0) - 4, "B", { anchor: "end", ...small }));

await writeFigure("anosova-domain", svgDocument(360, H, out.join("\n")));
await done();
