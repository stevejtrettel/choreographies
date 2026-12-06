// The shape sphere and the Anosova plane, tiled by the twelve copies of the
// Anosova domain (the paper's Fig. 7).
//
// Left, the shape sphere, seen from above the Euler point E1. The equator is
// the collinear triangles, colored by the body in the middle; the three great
// circles through the poles are the isosceles triangles. Together they cut the
// sphere into twelve congruent tiles, shaded in a checkerboard: one tile is the
// Anosova domain (dark).
//
// Middle, the upper hemisphere flattened to a disc as the paper draws it from §Syzygies on:
// equal-area (Lambert) from above L, the rim the equator, B13 at the top. The isosceles circles
// through L become diameters, and the six tiles of the hemisphere six sectors; the Anosova domain
// is one of them.
//
// Right, the Anosova plane: m2 and m3 at (∓1/2, 0), m1 at z. It is the
// stereographic image of the sphere from the collision B23, which goes to ∞, so
// the plane is the sphere seen from E1 (the antipode of B23) opened out. The
// isosceles circles become the line x = 0 and the unit circles about m2 and m3.
//
//   node figures/shape-space.ts

import { DOMAIN_HEIGHT, ThreeBodyShape } from "../src/index.ts";
import { dataUrl } from "./lib/raster.ts";
import { done, writeFigure } from "./lib/render.ts";
import { paperSphere, rimLabels } from "./lib/shape-disc.ts";
import { sphereView, type Vec3 } from "./lib/sphere.ts";
import { colorOfName, FONT, INK, INK_SOFT, PAPER, PAPER_NAME, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, domainPath, label, n, svgDocument } from "./lib/svg.ts";

const W = TEXT_WIDTH, H = 122;
// The three panels: the sphere and the disc (centres, radius) and the plane (left edge, width).
const SPHERE_X = 54, DISC_X = 172, RADIUS = 50, PLANE_LEFT = 238, PLANE_WIDTH = W - 238;
/** The checkerboard: the light tiles, the shaded tiles, and the Anosova domain. */
const LIGHT = "#fbfbf9", SHADED = "#dcdad1", DOMAIN = "#a9a69a";
const out: string[] = [];
const S3 = DOMAIN_HEIGHT;

// The code's index (0, 1, 2) of the body the paper calls 1, 2, 3.
const index = (name: number): number => PAPER_NAME.indexOf(name);
const PAIRS = [[1, 2], [1, 3], [2, 3]] as const;

const small = { size: FONT.small, fill: INK_SOFT } as const;
const dotAt = (x: number, y: number, fill: string, r = 1.6) =>
  `<circle${attrs({ cx: x, cy: y, r, fill, stroke: PAPER, "stroke-width": 0.5 })}/>`;

// ---------------------------------------------------------------- the shape sphere
{
  const shape = new ThreeBodyShape([1, 1, 1]), special = shape.specialPoints();
  const euler = (name: number): Vec3 => paperSphere(special.euler.find((e) => e.middle === index(name))!.s);
  const collision = (a: number, b: number): Vec3 => paperSphere(special.collisions.find((c) => c.pair.includes(index(a)) && c.pair.includes(index(b)))!.s);
  const L: Vec3 = paperSphere(special.lagrange.find((p) => p.orientation === 1)!.s);
  const Lsouth: Vec3 = [L[0], L[1], -L[2]];

  // From near E1 (B23 is behind), turned a little toward B13 and raised, so the Anosova
  // domain faces us and no circle is seen edge-on.
  const e1 = euler(1);
  const LONGITUDE = (Math.atan2(e1[1], e1[0]) * 180) / Math.PI + 14, LATITUDE = 26;
  const view = sphereView(SPHERE_X, H / 2 + 1, RADIUS, LONGITUDE, LATITUDE);
  const { cx, cy, radius } = view;
  const toward: Vec3 = (() => { const lon = (LONGITUDE * Math.PI) / 180, lat = (LATITUDE * Math.PI) / 180; return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)]; })();
  const right = unit(cross([0, 0, 1], toward)), up = cross(toward, right);

  // The four great circles: the equator and the three isosceles circles.
  const normals: Vec3[] = [[0, 0, 1], ...PAIRS.map(([a, b]) => { const c = collision(a, b); return [-c[1], c[0], 0] as Vec3; })];

  // The fills, as a 600 dpi raster under the vector lines: each pixel is a point s of the near
  // side, shaded when it lies on the positive side of an odd number of the four circles (a
  // checkerboard), flipped if need be so the domain's neighbours are shaded, as in the plane.
  // The Anosova domain is the spherical triangle L, E1, B13. A little Lambert light on top.
  const parity = (s: Vec3) => normals.reduce((k, m) => k + (dot(s, m) > 0 ? 1 : 0), 0) % 2;
  const b13 = collision(1, 3);
  const centre = unit([L[0] + e1[0] + b13[0], L[1] + e1[1] + b13[1], L[2] + e1[2] + b13[2]]);
  const sides = [cross(L, e1), cross(e1, b13), cross(b13, L)].map((m) => (dot(m, centre) > 0 ? m : [-m[0], -m[1], -m[2]] as Vec3));
  const inDomain = (s: Vec3) => sides.every((m) => dot(m, s) >= 0);
  const flip = parity(centre);
  const light = unit([-0.45, 0.55, 1]); // in page terms: from the upper left, toward the viewer
  const dpi = 600, px = Math.ceil((2 * radius * dpi) / 72), image = new Uint8Array(px * px * 4);
  const colour = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [cLight, cShaded, cDomain] = [LIGHT, SHADED, DOMAIN].map(colour);
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
    const x = ((i + 0.5) / px) * 2 - 1, y = 1 - ((j + 0.5) / px) * 2, rr = x * x + y * y;
    if (rr > 1) continue;
    const z = Math.sqrt(1 - rr);
    const s: Vec3 = [x * right[0] + y * up[0] + z * toward[0], x * right[1] + y * up[1] + z * toward[1], x * right[2] + y * up[2] + z * toward[2]];
    const base = inDomain(s) ? cDomain! : parity(s) !== flip ? cShaded! : cLight!;
    const lambert = Math.max(0, x * light[0] + y * light[1] + z * light[2]);
    const k = 0.84 + 0.16 * lambert; // multiplies every shade alike, so the checkerboard keeps its contrast
    const o = 4 * (j * px + i);
    for (let c = 0; c < 3; c++) image[o + c] = Math.round(base[c]! * k);
    image[o + 3] = 255;
  }
  out.push(`<image${attrs({ x: cx - radius, y: cy - radius, width: 2 * radius, height: 2 * radius, href: dataUrl({ width: px, height: px, channels: 4, data: image }) })}/>`);

  const draw = (c: { near: string; far: string }, style: Record<string, string | number>) => {
    if (c.far) out.push(`<path d="${c.far}"${attrs({ fill: "none", "stroke-linecap": "round", ...style, "stroke-dasharray": "1.2 1.4", "stroke-opacity": 0.4, "stroke-width": STROKE.hair })}/>`);
    if (c.near) out.push(`<path d="${c.near}"${attrs({ fill: "none", "stroke-linecap": "round", ...style })}/>`);
  };
  for (const m of normals.slice(1)) draw(view.greatCircle(m), { stroke: INK_SOFT, "stroke-width": STROKE.guide });
  for (const name of [1, 2, 3]) for (const [a, b] of PAIRS.filter((pair) => pair[0] === name || pair[1] === name)) {
    draw(view.arc(euler(name), collision(a, b)), { stroke: colorOfName(name), "stroke-width": 1.3 });
  }
  out.push(`<circle${attrs({ cx, cy, r: radius, fill: "none", stroke: INK, "stroke-width": STROKE.outline })}/>`);

  const point = (s: Vec3, text: string, dx: number, dy: number, fill: string, anchor: "start" | "middle" | "end" = "middle") => {
    const [x, y, depth] = view.project(s);
    if (depth < 0.05) return;
    out.push(dotAt(x, y, fill, 1.5));
    if (text) out.push(label(x + dx, y + dy, text, { anchor, ...small, halo: true }));
  };
  point(e1, "E_1", 0, 9, colorOfName(1));
  point(collision(1, 2), "B_{12}", 2.5, 9, INK, "start");
  point(collision(1, 3), "B_{13}", 2.5, 8.5, INK, "start");
  point(L, "L", 3.5, -3, INK, "start");
  point(Lsouth, "", 0, 0, INK);

  // ---- the disc: sectors between the rim points, alternately shaded, the domain (between E1 and B13) dark.
  {
    const cx = DISC_X, cy = H / 2 + 1, R = RADIUS;
    const angle = (p: Vec3) => Math.atan2(p[1], p[0]);
    const rim = [1, 2, 3].map((k) => angle(euler(k))).concat(PAIRS.map(([a, b]) => angle(collision(a, b)))).sort((a, b) => a - b);
    const at = (t: number) => `${n(cx + R * Math.cos(t))},${n(cy - R * Math.sin(t))}`;
    const domainStart = rim.findIndex((t) => [angle(euler(1)), angle(b13)].some((u) => Math.abs(u - t) < 1e-9) && [angle(euler(1)), angle(b13)].some((u) => Math.abs(u - rim[(rim.indexOf(t) + 1) % 6]!) < 1e-9));
    for (let k = 0; k < 6; k++) {
      const i = (domainStart + k) % 6, a0 = rim[i]!, a1 = rim[(i + 1) % 6]! + (i === 5 ? 2 * Math.PI : 0);
      const fill = k === 0 ? DOMAIN : k % 2 === 1 ? SHADED : LIGHT;
      out.push(`<path d="M${n(cx)},${n(cy)}L${at(a0)}A${n(R)},${n(R)} 0 0 0 ${at(a1)}Z"${attrs({ fill })}/>`);
    }
    // The isosceles circles: diameters from each collision to the Euler point opposite.
    for (const [a, b] of PAIRS) {
      const t = angle(collision(a, b));
      out.push(`<line${attrs({ x1: cx + R * Math.cos(t), y1: cy - R * Math.sin(t), x2: cx - R * Math.cos(t), y2: cy + R * Math.sin(t), stroke: INK_SOFT, "stroke-width": STROKE.guide })}/>`);
    }
    out.push(`<circle${attrs({ cx, cy, r: R, fill: "none", stroke: INK, "stroke-width": STROKE.outline })}/>`);
    out.push(...rimLabels(cx - R, cy - R, 2 * R, FONT.small, true));
  }
}

// ---------------------------------------------------------------- the Anosova plane
{
  const left = PLANE_LEFT, width = PLANE_WIDTH, x0 = -2.05, x1 = 2.05, yLow = -1.3, yHigh = 1.3;
  const scale = width / (x1 - x0), top = (H - (yHigh - yLow) * scale) / 2;
  const X = (x: number) => left + (x - x0) * scale, Y = (y: number) => top + (yHigh - y) * scale;
  const clip = `<clipPath id="window"><rect${attrs({ x: X(x0), y: Y(yHigh), width: (x1 - x0) * scale, height: (yHigh - yLow) * scale })}/></clipPath>`;
  out.push(`<defs>${clip}</defs>`);

  // The checkerboard, as on the sphere: the upper half-plane, the right half-plane and the
  // two unit discs about m2 and m3, filled even-odd. The domain's neighbours are shaded.
  const rect = (a: number, b: number, c: number, d: number) => `M${n(X(a))},${n(Y(b))}H${n(X(c))}V${n(Y(d))}H${n(X(a))}Z`;
  const circle = (c: number) => `M${n(X(c - 1))},${n(Y(0))}A${n(scale)},${n(scale)} 0 1 0 ${n(X(c + 1))},${n(Y(0))}A${n(scale)},${n(scale)} 0 1 0 ${n(X(c - 1))},${n(Y(0))}Z`;
  const big = 3;
  const inside = (x: number, y: number) => ((y > 0 ? 1 : 0) + (x > 0 ? 1 : 0) + ((x + 0.5) ** 2 + y * y < 1 ? 1 : 0) + ((x - 0.5) ** 2 + y * y < 1 ? 1 : 0)) % 2 === 1;
  let board = rect(-big, big, big, 0) + rect(0, big, big, -big) + circle(-0.5) + circle(0.5);
  if (inside(0.2, 0.3)) board += rect(-big, big, big, -big);
  out.push(`<g clip-path="url(#window)">`);
  out.push(`<rect${attrs({ x: X(x0), y: Y(yHigh), width: (x1 - x0) * scale, height: (yHigh - yLow) * scale, fill: LIGHT })}/>`);
  out.push(`<path d="${board}" fill="${SHADED}" fill-rule="evenodd"/>`);
  out.push(`<path d="${domainPath(X, Y, scale)}" fill="${DOMAIN}"/>`);

  // The isosceles triangles: the line x = 0 and the two unit circles.
  const thin = { fill: "none", stroke: INK_SOFT, "stroke-width": STROKE.guide };
  out.push(`<line${attrs({ x1: X(0), y1: Y(yLow - 1), x2: X(0), y2: Y(yHigh + 1), ...thin })}/>`);
  for (const c of [-0.5, 0.5]) out.push(`<path d="${circle(c)}"${attrs(thin)}/>`);

  // The real axis, the collinear triangles, colored by the body in the middle.
  const axis = (a: number, b: number, name: number) =>
    `<line${attrs({ x1: X(a), y1: Y(0), x2: X(b), y2: Y(0), stroke: colorOfName(name), "stroke-width": 1.3, "stroke-linecap": "butt" })}/>`;
  out.push(axis(x0 - 1, -0.5, 2), axis(-0.5, 0.5, 1), axis(0.5, x1 + 1, 3));
  out.push(`</g>`);
  out.push(`<rect${attrs({ x: X(x0), y: Y(yHigh), width: (x1 - x0) * scale, height: (yHigh - yLow) * scale, fill: "none", stroke: INK, "stroke-width": STROKE.outline })}/>`);

  // Special points.
  out.push(dotAt(X(0), Y(0), colorOfName(1)), dotAt(X(1.5), Y(0), colorOfName(3)), dotAt(X(-1.5), Y(0), colorOfName(2)));
  out.push(dotAt(X(-0.5), Y(0), INK), dotAt(X(0.5), Y(0), INK), dotAt(X(0), Y(S3), INK), dotAt(X(0), Y(-S3), INK));
  const tag = (x: number, y: number, text: string, anchor: "start" | "middle" | "end" = "middle") =>
    out.push(label(X(x) + (anchor === "start" ? 2.5 : anchor === "end" ? -2.5 : 0), Y(y), text, { anchor, ...small, halo: true }));
  tag(0.04, -0.2, "E_1", "start");
  tag(-1.5, -0.2, "E_2");
  tag(1.5, -0.2, "E_3");
  tag(-0.5, -0.2, "B_{12}", "end");
  tag(0.5, -0.2, "B_{13}", "start");
  tag(0.04, S3 + 0.1, "L", "start");
  out.push(label(X(x1) - 3, Y(yHigh) + 9, "B_{23}\\text{ at }∞", { anchor: "end", ...small, halo: true }));
}

await writeFigure("shape-space", svgDocument(W, H, out.join("\n")));
await done();

function cross(a: Vec3, b: Vec3): Vec3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot(a: Vec3, b: Vec3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function unit(a: Vec3): Vec3 { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; }
