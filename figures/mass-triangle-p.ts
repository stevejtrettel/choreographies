// P's family over the mass triangle (coarse, from the Nov 25 mass survey: 0.02 grid, not in git).
// P is the collinear brake orbit at the base of the 2:3:4 island: the light body (2) in the middle,
// at rest at x ≈ 0.077, half period ≈ 1.77. Followed from 2:3:4 to neighbouring mass ratios by
// continuation (the symmetric orbit nearest in rest point and half period; given up where the
// nearest is farther than 0.03, i.e. the grid is too coarse to tell which orbit is P's).
//
// Three triangles: stable along the line (blue, darker = more margin, 2 − |T_along|), stable off the
// line (orange, likewise), and both together (green where both hold). White: unstable. Gray: P's
// family not followed there.
//
//   node figures/mass-triangle-p.ts [--survey=<survey-h0.02-split.json>] [--gap=0.03]

import { readFileSync } from "node:fs";

import { done, writeFigure } from "./lib/render.ts";
import { FONT, INK, INK_SOFT, PAPER, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, svgDocument } from "./lib/svg.ts";

const opt = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const FILE = opt("survey", `${process.env.HOME}/Desktop/choreographies/output/searches-2026-11-25/mass-survey/survey-h0.02-split.json`);
const GAP = Number(opt("gap", "0.03"));

interface Orbit { a: number; b: number; halfPeriod: number; along: number; off: number }
const data = JSON.parse(readFileSync(FILE, "utf8")) as { h: number; results: { masses: number[]; orbits: Orbit[] }[] };
const H = data.h, n = (m: number) => Math.round(m / H), key = (m1: number, m3: number) => `${n(m1)},${n(m3)}`;
const at = new Map(data.results.map((r) => [key(r.masses[0]!, r.masses[2]!), r]));
const sym = (o: Orbit) => Math.abs(o.a - o.b) < 1e-6;

// Continuation from 2:3:4 (m1 ≤ m2 half: masses 3, 4 outside, 2 in the middle).
const start = at.get(key(0.34, 0.22))!;
const family = new Map<string, Orbit>([[key(0.34, 0.22), start.orbits.filter(sym).sort((u, v) => Math.abs(u.a - 0.077) - Math.abs(v.a - 0.077))[0]!]]);
const queue: [number, number][] = [[0.34, 0.22]];
while (queue.length) {
  const [m1, m3] = queue.shift()!, o = family.get(key(m1, m3))!;
  for (const [d1, d3] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]] as const) {
    const n1 = m1 + d1 * H, n3 = m3 + d3 * H, k = key(n1, n3), r = at.get(k);
    if (!r || family.has(k)) continue;
    const best = r.orbits.filter(sym).map((q) => ({ q, d: Math.hypot(q.a - o.a, (q.halfPeriod - o.halfPeriod) / 5) })).sort((u, v) => u.d - v.d)[0];
    if (best && best.d < GAP) { family.set(k, best.q); queue.push([n1, n3]); }
  }
}
console.log(`P's family followed at ${family.size} of ${data.results.length} mass ratios (m1 ≤ m2)`);

// Layout: three triangles across the text width.
const GAPX = 14, SIDE = (TEXT_WIDTH - 2 * GAPX) / 3, TH = (SIDE * Math.sqrt(3)) / 2, TOP = 14;
const out: string[] = [];
/** Page point of masses (m1, m2, m3) in the triangle at `left`: m1 bottom left, m2 bottom right, m3 top. */
const P = (left: number, m1: number, m3: number): [number, number] => {
  const m2 = 1 - m1 - m3;
  return [left + SIDE * (m2 + m3 / 2), TOP + TH * (1 - m3)];
};
const shade = (rgb: number[], t: number) => `rgb(${rgb.map((c) => Math.round(255 + (c - 255) * (0.25 + 0.75 * t))).join(",")})`;
const BLUE = [42, 120, 214], ORANGE = [235, 104, 52], GREEN = [27, 150, 100], GRAY = "#dddcd6";
const margin = (t: number) => Math.max(0, Math.min(1, (2 - Math.abs(t)) / 2));

type Paint = (o: Orbit | undefined) => string;
const panels: [string, Paint][] = [
  ["along the line", (o) => (!o ? GRAY : Math.abs(o.along) < 2 ? shade(BLUE, margin(o.along)) : PAPER)],
  ["off the line", (o) => (!o ? GRAY : Math.abs(o.off) < 2 ? shade(ORANGE, margin(o.off)) : PAPER)],
  ["both", (o) => (!o ? GRAY : Math.abs(o.along) < 2 && Math.abs(o.off) < 2 ? shade(GREEN, Math.min(margin(o.along), margin(o.off))) : PAPER)],
];
panels.forEach(([title, paint], p) => {
  const left = p * (SIDE + GAPX), r = (H * SIDE) / Math.sqrt(3); // hexagon of the triangular lattice
  for (let i = 1; i * H < 1 - 1e-9; i++) for (let j = 1; (i + j) * H < 1 - 1e-9; j++) {
    const m1 = i * H, m3 = j * H, m2 = 1 - m1 - m3;
    // The m1 > m2 half is the mirror image (x → −x): the same orbit, the same stability.
    const o = family.get(m1 <= m2 + 1e-9 ? key(m1, m3) : key(m2, m3));
    const [cx, cy] = P(left, m1, m3);
    const hex = Array.from({ length: 6 }, (_, k) => { const t = Math.PI / 6 + (k * Math.PI) / 3; return `${(cx + r * Math.cos(t)).toFixed(2)},${(cy + r * Math.sin(t)).toFixed(2)}`; }).join(" ");
    out.push(`<polygon points="${hex}"${attrs({ fill: paint(o), stroke: "none" })}/>`);
  }
  const corners = [P(left, 1, 0), P(left, 0, 0), P(left, 0, 1)];
  out.push(`<polygon points="${corners.map((c) => c.join(",")).join(" ")}"${attrs({ fill: "none", stroke: INK, "stroke-width": STROKE.outline, "stroke-linejoin": "round" })}/>`);
  out.push(label(left + SIDE / 2, TOP - 4, `\\text{${title}}`, { anchor: "middle", size: FONT.label }));
  const mark = (m1: number, m3: number, name: string, side: 1 | -1) => {
    const [x, y] = P(left, m1, m3);
    out.push(`<circle${attrs({ cx: x, cy: y, r: 1.3, fill: "none", stroke: INK, "stroke-width": 0.6 })}/>`);
    out.push(label(x + side * 3, y - 2.5, name, { anchor: side > 0 ? "start" : "end", size: FONT.tiny, fill: INK, halo: true }));
  };
  mark(1 / 3, 2 / 9, "3:4:2", 1); mark(4 / 9, 2 / 9, "4:3:2", -1); mark(1 / 3, 1 / 3, "1:1:1", 1);
  // Corners: the heavy body there.
  out.push(label(corners[0]![0] + 1, TOP + TH + 8, "m_1", { anchor: "start", size: FONT.tiny, fill: INK_SOFT }));
  out.push(label(corners[1]![0] - 1, TOP + TH + 8, "m_2", { anchor: "end", size: FONT.tiny, fill: INK_SOFT }));
  out.push(label(corners[2]![0] + 4, TOP + 3, "m_3 \\text{(middle)}", { size: FONT.tiny, fill: INK_SOFT }));
});

await writeFigure("mass-triangle-p", svgDocument(TEXT_WIDTH, TOP + TH + 11, out.join("\n")));
await done();
