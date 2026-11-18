// The space of triangles, twice (the paper's Figs. 2 and 7).
//
// Left, the Anosova plane: put m2 and m3 at (∓1/2, 0) and m1 at z = (x, y);
// every triangle is similar to exactly one of these. The line x = 0 and the two
// unit circles about m2 and m3 are the isosceles triangles; they cut the upper
// half-plane into six tiles, each holding every triangle once if we forget
// which body is which. The shaded tile is the Anosova domain.
//
// Right, the shape sphere: the same picture before stereographic projection.
// The real axis is the equator (the collinear triangles), colored by the body
// in the middle; the three curves are the three great circles through the
// poles L; the twelve tiles are the six above and their mirror images below.
//
//   node figures/shape-space.ts

import { ThreeBodyShape } from "../src/index.ts";
import { done, writeFigure } from "./lib/render.ts";
import { paperSphere } from "./lib/shape-disc.ts";
import { sphereView, type Vec3 } from "./lib/sphere.ts";
import { colorOfName, FONT, INK, INK_SOFT, PAPER, PAPER_NAME, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, n, svgDocument } from "./lib/svg.ts";

const W = TEXT_WIDTH, H = 150;
const TILE = "#dddcd5"; // the shaded tile, in both panels
const out: string[] = [];
const S3 = Math.sqrt(3) / 2;

// The code's index (0, 1, 2) of the body the paper calls 1, 2, 3.
const index = (name: number): number => PAPER_NAME.indexOf(name);
const PAIRS = [[1, 2], [1, 3], [2, 3]] as const;

// ---------------------------------------------------------------- the Anosova plane
{
  const left = 4, width = 222, x0 = -1.78, x1 = 1.78, yLow = -0.3, yHigh = 1.12;
  const scale = width / (x1 - x0), top = (H - (yHigh - yLow) * scale) / 2 + 3;
  const X = (x: number) => left + (x - x0) * scale, Y = (y: number) => top + (yHigh - y) * scale;
  const dot = (x: number, y: number, fill: string, r = 1.7) => `<circle${attrs({ cx: X(x), cy: Y(y), r, fill, stroke: PAPER, "stroke-width": 0.5 })}/>`;

  // The Anosova domain: x ≥ 0, y ≥ 0, inside the unit circle about m2 = (−1/2, 0).
  out.push(`<path d="M${n(X(0))},${n(Y(0))} L${n(X(0.5))},${n(Y(0))} A${n(scale)},${n(scale)} 0 0 0 ${n(X(0))},${n(Y(S3))} Z" fill="${TILE}"/>`);

  // The isosceles triangles: the line x = 0 and the upper halves of the two unit circles.
  const thin = { fill: "none", stroke: INK_SOFT, "stroke-width": STROKE.guide };
  out.push(`<line${attrs({ x1: X(0), y1: Y(0), x2: X(0), y2: Y(yHigh), ...thin })}/>`);
  for (const c of [-0.5, 0.5]) {
    out.push(`<path d="M${n(X(c - 1))},${n(Y(0))} A${n(scale)},${n(scale)} 0 0 1 ${n(X(c + 1))},${n(Y(0))}"${attrs(thin)}/>`);
  }

  // A triangle: m2 and m3 on the axis, m1 somewhere in the domain.
  const z: [number, number] = [0.21, 0.5];
  out.push(`<polygon points="${n(X(-0.5))},${n(Y(0))} ${n(X(0.5))},${n(Y(0))} ${n(X(z[0]))},${n(Y(z[1]))}"${attrs({ fill: "none", stroke: INK, "stroke-width": STROKE.outline, "stroke-linejoin": "round" })}/>`);

  // The real axis, the collinear triangles, colored by the body in the middle:
  // m2 left of −1/2, m1 between, m3 right of 1/2.
  const axis = (a: number, b: number, name: number) =>
    `<line${attrs({ x1: X(a), y1: Y(0), x2: X(b), y2: Y(0), stroke: colorOfName(name), "stroke-width": 1.3, "stroke-linecap": "butt" })}/>`;
  out.push(axis(x0, -0.5, 2), axis(-0.5, 0.5, 1), axis(0.5, x1, 3));

  // Special points: the Euler points E, the Lagrange point L, and the collisions B at m2 and m3.
  out.push(dot(0, 0, colorOfName(1), 1.5), dot(1.5, 0, colorOfName(3), 1.5), dot(-1.5, 0, colorOfName(2), 1.5), dot(0, S3, INK, 1.5));
  const small = { size: FONT.small, fill: INK_SOFT } as const;
  out.push(label(X(0), Y(0) + 9, "E_1", { anchor: "middle", ...small }));
  out.push(label(X(1.5), Y(0) + 9, "E_3", { anchor: "middle", ...small }));
  out.push(label(X(-1.5), Y(0) + 9, "E_2", { anchor: "middle", ...small }));
  out.push(label(X(-0.5), Y(0) + 9, "B_{12}", { anchor: "middle", ...small }));
  out.push(label(X(0.5), Y(0) + 9, "B_{13}", { anchor: "middle", ...small }));
  out.push(label(X(0) - 4, Y(S3) - 3.5, "L", { anchor: "end", ...small }));
  out.push(label(X(x1) - 1, Y(yHigh) + 7, "B_{23}\\text{ at }∞", { anchor: "end", ...small }));

  // The three bodies, in their colors, with their names.
  out.push(dot(-0.5, 0, colorOfName(2), 2.3), dot(0.5, 0, colorOfName(3), 2.3), dot(z[0], z[1], colorOfName(1), 2.3));
  out.push(label(X(-0.5) - 4, Y(0) - 4.5, "m_2", { anchor: "end" }));
  out.push(label(X(0.5) + 4.5, Y(0) - 4.5, "m_3", {}));
  out.push(label(X(z[0]) + 4, Y(z[1]) - 3.5, "m_1", {}));
}

// ---------------------------------------------------------------- the shape sphere
{
  const shape = new ThreeBodyShape([1, 1, 1]), special = shape.specialPoints();
  // All points go through paperSphere: the sphere as the paper draws it (lib/shape-disc.ts).
  const euler = (name: number): Vec3 => paperSphere(special.euler.find((e) => e.middle === index(name))!.s);
  const collision = (a: number, b: number): Vec3 => paperSphere(special.collisions.find((c) => c.pair.includes(index(a)) && c.pair.includes(index(b)))!.s);
  const L: Vec3 = paperSphere(special.lagrange.find((p) => p.orientation === 1)!.s);

  // Look at the shaded tile: from above the middle of its equator side.
  const mid = [euler(1)[0] + collision(1, 3)[0], euler(1)[1] + collision(1, 3)[1]];
  const view = sphereView(294, H / 2 + 2, 58, (Math.atan2(mid[1]!, mid[0]!) * 180) / Math.PI + 8, 30);
  const { cx, cy, radius } = view;

  out.push(`<defs><radialGradient id="ball" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eeede8"/></radialGradient></defs>`);
  out.push(`<circle${attrs({ cx, cy, r: radius, fill: "url(#ball)" })}/>`);

  // The shaded tile: the spherical triangle L, E1, B13 (all on the near side from here).
  const side = (a: Vec3, b: Vec3) => view.arc(a, b).near;
  const tile = side(L, euler(1)) + side(euler(1), collision(1, 3)).replace(/^M/, "L") + side(collision(1, 3), L).replace(/^M/, "L") + "Z";
  out.push(`<path d="${tile}" fill="${TILE}"/>`);

  const draw = (c: { near: string; far: string }, style: Record<string, string | number>) => {
    if (c.far) out.push(`<path d="${c.far}"${attrs({ fill: "none", "stroke-linecap": "round", ...style, "stroke-dasharray": "1.6 1.6", "stroke-opacity": 0.5 })}/>`);
    if (c.near) out.push(`<path d="${c.near}"${attrs({ fill: "none", "stroke-linecap": "round", ...style })}/>`);
  };
  // The isosceles great circles, through the poles and each collision point.
  for (const [a, b] of PAIRS) { const c = collision(a, b); draw(view.greatCircle([-c[1], c[0], 0]), { stroke: INK_SOFT, "stroke-width": STROKE.guide }); }
  // The equator, in three arcs, each in the color of the body in the middle there:
  // from the Euler point of that body to the two collisions it takes part in.
  for (const name of [1, 2, 3]) for (const [a, b] of PAIRS.filter((pair) => pair[0] === name || pair[1] === name)) {
    draw(view.arc(euler(name), collision(a, b)), { stroke: colorOfName(name), "stroke-width": 1.3 });
  }
  out.push(`<circle${attrs({ cx, cy, r: radius, fill: "none", stroke: INK, "stroke-width": STROKE.outline })}/>`);

  const point = (s: Vec3, text: string, dx: number, dy: number, fill: string, anchor: "start" | "middle" | "end" = "middle") => {
    const [x, y, depth] = view.project(s);
    if (depth < 0.05) return;
    out.push(`<circle${attrs({ cx: x, cy: y, r: 1.5, fill, stroke: PAPER, "stroke-width": 0.5 })}/>`);
    out.push(label(x + dx, y + dy, text, { anchor, size: FONT.small, fill: INK_SOFT, halo: true }));
  };
  for (const name of [1, 2, 3]) point(euler(name), `E_${name}`, 0, 9, colorOfName(name));
  for (const [a, b] of PAIRS) point(collision(a, b), `B_{${a}${b}}`, 0, 9, INK);
  point(L, "L", 4, -3, INK, "start");
}

await writeFigure("shape-space", svgDocument(W, H, out.join("\n")));
await done();
