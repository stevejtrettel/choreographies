// Every followed family of collinear brake orbits on one mass triangle: where each is stable both
// along and off the line (the sets where islands like 2:3:4's can sit), one colour per family.
// Families from slop/prototypes/mass-survey/family.ts (output/mass-survey/family-<name>-h<h>.json,
// not in git), each over m1 ≤ m2 and drawn mirrored on the other half (masses m1 ↔ m2, x → −x).
//
//   node figures/mass-triangle-families.ts [--h=0.0025]

import { existsSync, readFileSync } from "node:fs";

import { dataUrl } from "./lib/raster.ts";
import { done, writeFigure } from "./lib/render.ts";
import { FONT, INK, INK_SOFT, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, svgDocument } from "./lib/svg.ts";

const opt = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const h = opt("h", "0.0025");
// A legend entry may gather several followed walks (the two corner walks share most of their orbits).
const GROUPS: { title: string; names: string[]; color: number[] }[] = [
  { title: "the family of P (the 2:3:4 island)", names: ["P"], color: [27, 150, 100] },
  { title: "near equal masses", names: ["upper"], color: [235, 104, 52] },
  { title: "heavy middle body", names: ["cornerPlus", "cornerMinus"], color: [42, 120, 214] },
  { title: "at rest at the 2nd return", names: ["k2a", "k2b"], color: [150, 90, 190] },
  { title: "at rest at the 3rd return", names: ["k3a", "k3b"], color: [200, 160, 40] },
];
// Followed but never stable both ways: Pmirror (P's twin, at rest nearer the lighter outer body).
interface Orbit { i: number; j: number; along: number; off: number }
// Where two families are stable at the same masses, the one listed later here is drawn on top.
const DRAW = ["the family of P (the 2:3:4 island)", "heavy middle body", "at rest at the 3rd return", "at rest at the 2nd return", "near equal masses"];
const families = [...GROUPS].sort((a, b) => DRAW.indexOf(a.title) - DRAW.indexOf(b.title)).flatMap((g) => g.names.map((name) => ({ name, g }))).map(({ name, g }) => {
  const file = `output/mass-survey/family-${name}-h${h}.json`;
  if (!existsSync(file)) { console.log(`missing ${file}`); return null; }
  const d = JSON.parse(readFileSync(file, "utf8")) as { h: number; results: Orbit[] };
  const stable = new Set(d.results.filter((r) => Math.abs(r.along) < 2 && Math.abs(r.off) < 2).map((r) => `${r.i},${r.j}`));
  const exists = new Set(d.results.map((r) => `${r.i},${r.j}`));
  console.log(`${name}: ${d.results.length} mass ratios, ${stable.size} stable both ways`);
  return { name, H: d.h, stable, exists, color: g.color, group: g.title };
}).filter((f) => f !== null);

// --crop=u0,u1,m3lo,m3hi: draw only that window (u: across the triangle, 0 at m1's corner, 1 at m2's).
const CROP = opt("crop", "0,1,0,1").split(",").map(Number) as [number, number, number, number];
const [U0, U1, Z0, Z1] = CROP, CROPPED = CROP.join() !== "0,1,0,1";
const SIDE = (CROPPED ? TEXT_WIDTH - 150 : TEXT_WIDTH * 0.62) / (U1 - U0), TH = (SIDE * Math.sqrt(3)) / 2;
const VW = SIDE * (U1 - U0), VH = TH * (Z1 - Z0), LEFT = (CROPPED ? TEXT_WIDTH - 2 - VW : (TEXT_WIDTH - VW) / 2) - SIDE * U0, TOP = 6;
const P = (m1: number, m3: number): [number, number] => [LEFT + SIDE * (1 - m1 - m3 + m3 / 2), TOP + TH * (Z1 - m3)];
const DOT = 72 / 450, w = Math.round(VW / DOT), hpx = Math.round(VH / DOT), pixels = new Uint8Array(w * hpx * 4);
for (let py = 0; py < hpx; py++) for (let px = 0; px < w; px++) {
  const m3 = Z1 - ((py + 0.5) * DOT) / TH, m2 = U0 + ((px + 0.5) * DOT) / SIDE - m3 / 2, m1 = 1 - m2 - m3;
  if (m1 < 0 || m2 < 0 || m3 < 0) continue;
  let c = [255, 255, 255], hits = 0;
  for (const f of families) {
    const N = Math.round(1 / f.H), j = Math.round(m3 / f.H);
    let i = Math.round(m1 / f.H);
    if (i > N - i - j) i = N - i - j;
    if (f.stable.has(`${i},${j}`)) { c = f.color; hits++; }
  }
  const k = 4 * (py * w + px);
  pixels[k] = c[0]!; pixels[k + 1] = c[1]!; pixels[k + 2] = c[2]!; pixels[k + 3] = 255;
}
const out: string[] = [];
out.push(`<image${attrs({ x: LEFT + SIDE * U0, y: TOP, width: VW, height: VH, preserveAspectRatio: "none", href: dataUrl({ width: w, height: hpx, channels: 4, data: pixels }) })}/>`);
if (CROPPED) {
  out.push(`<rect${attrs({ x: LEFT + SIDE * U0, y: TOP, width: VW, height: VH, fill: "none", stroke: INK, "stroke-width": STROKE.outline })}/>`);
  // m3 ticks on the left edge.
  for (let z = Math.ceil(Z0 * 50) / 50; z <= Z1 + 1e-9; z += 0.02) {
    const y = TOP + TH * (Z1 - z);
    out.push(label(LEFT + SIDE * U0 - 3, y + 2, z.toFixed(2), { anchor: "end", size: FONT.tiny, fill: INK_SOFT }));
  }
  out.push(label(LEFT + SIDE * U0 - 3, TOP + VH + 9, "m_3", { anchor: "end", size: FONT.tiny, fill: INK_SOFT }));
} else out.push(`<polygon points="${[P(1, 0), P(0, 0), P(0, 1)].map((c) => c.join(",")).join(" ")}"${attrs({ fill: "none", stroke: INK, "stroke-width": STROKE.outline, "stroke-linejoin": "round" })}/>`);
const mark = (m1: number, m3: number, name: string, side: 1 | -1) => {
  const [x, y] = P(m1, m3);
  out.push(`<circle${attrs({ cx: x, cy: y, r: 1.3, fill: "none", stroke: INK, "stroke-width": 0.6 })}/>`);
  out.push(label(x + side * 3, y - 2.5, name, { anchor: side > 0 ? "start" : "end", size: FONT.tiny, fill: INK, halo: true }));
};
if (!CROPPED) { mark(1 / 3, 2 / 9, "3:4:2", 1); mark(4 / 9, 2 / 9, "4:3:2", -1); }
if (!CROPPED || (Z0 < 1 / 3 && Z1 > 1 / 3)) mark(1 / 3, 1 / 3, "1:1:1", 1);
if (!CROPPED) out.push(label(LEFT - 2, TOP + TH + 8, "m_1", { anchor: "start", size: FONT.tiny, fill: INK_SOFT }));
if (!CROPPED) out.push(label(LEFT + SIDE + 2, TOP + TH + 8, "m_2", { anchor: "end", size: FONT.tiny, fill: INK_SOFT }));
if (!CROPPED) out.push(label(LEFT + SIDE / 2 + 4, TOP + 3, "m_3 \\text{(middle)}", { size: FONT.tiny, fill: INK_SOFT }));
// Legend.
GROUPS.forEach((g, k) => {
  const y = TOP + 12 + k * 10;
  out.push(`<rect${attrs({ x: 4, y: y - 5, width: 6, height: 6, fill: `rgb(${g.color.join(",")})` })}/>`);
  out.push(label(13, y, `\\text{${g.title}}`, { size: FONT.tiny, fill: INK }));
});
out.push(label(4, TOP + 12 + GROUPS.length * 10 + 2, "\\text{stable along and off the line}", { size: FONT.tiny, fill: INK_SOFT }));
await writeFigure(CROPPED ? "mass-triangle-families-crop" : "mass-triangle-families", svgDocument(TEXT_WIDTH, TOP + VH + 11, out.join("\n")));
await done();
