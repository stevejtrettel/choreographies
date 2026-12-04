// The Anosova domain (the paper's Fig. 2).
//
// m2 and m3 sit on the x-axis at (∓1/2, 0), a unit apart; m1 at (x, y) makes the
// triangle. Every triangle with unlabelled vertices is similar to exactly one
// with m1 in the shaded domain: x ≥ 0 (m1 nearer m3 than m2), y ≥ 0 (up to
// reflection) and |m1 − m2| ≤ 1 (the side m2m3 is the longest). Its edges are
// isosceles or collinear triangles, and its corners are the Euler
// configuration E (m1 midway), the binary collision B (m1 at m3) and the
// equilateral triangle L.
//
//   node figures/anosova-domain.ts

import { DOMAIN_HEIGHT } from "../src/index.ts";
import { done, writeFigure } from "./lib/render.ts";
import { colorOfName, FONT, INK, INK_SOFT, PAPER, RULE, STROKE } from "./lib/style.ts";
import { attrs, domainPath, label, n, svgDocument } from "./lib/svg.ts";

const S3 = DOMAIN_HEIGHT;
const DOMAIN = "#d6d4cb";

// The window, in the plane, and its scale on the page.
const x0 = -0.74, x1 = 0.86, y0 = -0.16, y1 = 1.0, scale = 150;
const margin = { left: 22, right: 6, top: 6, bottom: 16 };
const W = margin.left + (x1 - x0) * scale + margin.right, H = margin.top + (y1 - y0) * scale + margin.bottom;
const X = (x: number) => margin.left + (x - x0) * scale, Y = (y: number) => margin.top + (y1 - y) * scale;
const out: string[] = [];
const small = { size: FONT.small, fill: INK_SOFT } as const;

out.push(`<defs><clipPath id="window"><rect${attrs({ x: X(x0), y: Y(y1), width: (x1 - x0) * scale, height: (y1 - y0) * scale })}/></clipPath></defs>`);
out.push(`<g clip-path="url(#window)">`);

// The domain.
out.push(`<path d="${domainPath(X, Y, scale)}"${attrs({ fill: DOMAIN, stroke: INK, "stroke-width": STROKE.outline, "stroke-linejoin": "round" })}/>`);

// The isosceles triangles beyond the domain, faint: the line x = 0 and the unit circles about m2 and m3.
const faint = { fill: "none", stroke: RULE, "stroke-width": STROKE.guide, "stroke-dasharray": "2 1.6" };
out.push(`<line${attrs({ x1: X(0), y1: Y(y0), x2: X(0), y2: Y(y1), ...faint })}/>`);
for (const c of [-0.5, 0.5]) {
  out.push(`<circle${attrs({ cx: X(c), cy: Y(0), r: scale, ...faint })}/>`);
}

// The x-axis.
out.push(`<line${attrs({ x1: X(x0), y1: Y(0), x2: X(x1), y2: Y(0), stroke: INK_SOFT, "stroke-width": STROKE.guide })}/>`);
out.push(`</g>`);

// The radius 1 from m2 to the arc, to say what the arc is.
const angle = (16 * Math.PI) / 180, rx = -0.5 + Math.cos(angle), ry = Math.sin(angle);
out.push(`<line${attrs({ x1: X(-0.5), y1: Y(0), x2: X(rx), y2: Y(ry), stroke: INK_SOFT, "stroke-width": STROKE.hair })}/>`);
const mx = -0.5 + 0.42 * Math.cos(angle), my = 0.42 * Math.sin(angle);
out.push(label(X(mx), Y(my) - 3, "1", { anchor: "middle", ...small, halo: true }));

// A triangle, with m1 in the domain.
const m1: [number, number] = [0.19, 0.47];
out.push(`<polygon points="${n(X(-0.5))},${n(Y(0))} ${n(X(0.5))},${n(Y(0))} ${n(X(m1[0]))},${n(Y(m1[1]))}"${attrs({ fill: "none", stroke: INK, "stroke-width": STROKE.orbit, "stroke-linejoin": "round" })}/>`);

// The corners of the domain.
const corner = (x: number, y: number) => `<circle${attrs({ cx: X(x), cy: Y(y), r: 1.4, fill: INK, stroke: PAPER, "stroke-width": 0.5 })}/>`;
out.push(corner(0, 0), corner(0, S3));
out.push(label(X(0) - 3, Y(0) + 9, "E", { anchor: "end", ...small }));
out.push(label(X(0) - 3, Y(S3) - 3, "L", { anchor: "end", ...small }));
out.push(label(X(0.5) + 3.5, Y(0) - 4.5, "B", { anchor: "start", ...small }));

// The three bodies.
const body = (x: number, y: number, name: number) => `<circle${attrs({ cx: X(x), cy: Y(y), r: 2.4, fill: colorOfName(name), stroke: PAPER, "stroke-width": 0.6 })}/>`;
out.push(body(-0.5, 0, 2), body(0.5, 0, 3), body(m1[0], m1[1], 1));
out.push(label(X(-0.5), Y(0) + 10, "m_2", { anchor: "middle" }));
out.push(label(X(0.5), Y(0) + 10, "m_3", { anchor: "middle" }));
out.push(label(X(m1[0]) + 4, Y(m1[1]) - 3, "m_1", {}));

// Ticks: the axis at −1/2, 0, 1/2 and the height √3/2 of L.
const tick = (x: number) => `<line${attrs({ x1: X(x), y1: Y(0), x2: X(x), y2: Y(0) + 2.2, stroke: INK_SOFT, "stroke-width": STROKE.hair })}/>`;
out.push(tick(0));
out.push(label(X(x0) + 2, Y(0) - 3, "x", { ...small }));
out.push(label(X(0) + 2.5, Y(y1) + 7, "y", { ...small }));
out.push(label(X(0) - 3, Y(S3) + 8, "\\text{√3/2}", { anchor: "end", size: FONT.tiny, fill: INK_SOFT }));

await writeFigure("anosova-domain", svgDocument(W, H, out.join("\n")));
await done();
