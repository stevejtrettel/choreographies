// How big is the stable region on the line around each stable collinear brake orbit, over the mass
// triangle (slop/prototypes/mass-survey/segment.ts; output/, not in git). One dot per sampled mass
// ratio (mirrored onto the m1 > m2 half), coloured by the length of the segment of rest starts
// around the orbit's rest point that stay bound: --kind=plane (a small step off the line: the
// island's footprint, default) or --kind=line (exactly on the line). Gray ring: length 0.
//
//   node figures/mass-segments.ts [--file=output/mass-survey/segments.json] [--kind=plane] [--crop=u0,u1,m3lo,m3hi]

import { readFileSync } from "node:fs";

import { done, writeFigure } from "./lib/render.ts";
import { FONT, INK, INK_SOFT, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, svgDocument } from "./lib/svg.ts";

const opt = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const KIND = opt("kind", "plane") as "plane" | "line";
type R = { family: string; masses: number[]; line: [number, number]; plane: [number, number] };
const data = JSON.parse(readFileSync(opt("file", "output/mass-survey/segments.json"), "utf8")) as { results: R[] };
const rows = data.results.filter((r) => r.family !== "check-342");
const len = (r: R) => r[KIND][1] - r[KIND][0];
const LMAX = Math.max(...rows.map(len));
console.log(`${rows.length} samples; ${KIND} length up to ${LMAX.toFixed(4)}`);

const [U0, U1, Z0, Z1] = opt("crop", "0,1,0,1").split(",").map(Number) as [number, number, number, number];
const CROPPED = [U0, U1, Z0, Z1].join() !== "0,1,0,1";
const BAR = 40, SIDE = (TEXT_WIDTH - BAR - 30) / (U1 - U0), TH = (SIDE * Math.sqrt(3)) / 2, TOP = 6;
const VW = SIDE * (U1 - U0), VH = TH * (Z1 - Z0), LEFT = 24 - SIDE * U0;
const P = (m1: number, m3: number): [number, number] => [LEFT + SIDE * (1 - m1 - m3 + m3 / 2), TOP + TH * (Z1 - m3)];
const inView = ([x, y]: [number, number]) => x >= LEFT + SIDE * U0 - 1 && x <= LEFT + SIDE * U1 + 1 && y >= TOP - 1 && y <= TOP + VH + 1;
// Sequential: light yellow (short) to dark blue (long).
const RAMP = [[255, 237, 160], [120, 198, 121], [44, 127, 184], [37, 52, 148]];
const color = (t: number) => {
  const s = Math.min(1, Math.max(0, t)) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(s)), f = s - i;
  return `rgb(${[0, 1, 2].map((c) => Math.round(RAMP[i]![c]! * (1 - f) + RAMP[i + 1]![c]! * f)).join(",")})`;
};

const out: string[] = [];
if (CROPPED) out.push(`<rect${attrs({ x: LEFT + SIDE * U0, y: TOP, width: VW, height: VH, fill: "none", stroke: INK, "stroke-width": STROKE.outline })}/>`);
else out.push(`<polygon points="${[P(1, 0), P(0, 0), P(0, 1)].map((c) => c.join(",")).join(" ")}"${attrs({ fill: "none", stroke: INK, "stroke-width": STROKE.outline, "stroke-linejoin": "round" })}/>`);
const R0 = CROPPED ? 2.2 : 1.6;
for (const r of [...rows].sort((a, b) => len(a) - len(b))) for (const mirror of [false, true]) {
  const [m1, m2, m3] = r.masses as [number, number, number];
  const at = P(mirror ? m2 : m1, m3);
  if (!inView(at)) continue;
  const L = len(r);
  out.push(L > 0
    ? `<circle${attrs({ cx: at[0], cy: at[1], r: R0, fill: color(L / LMAX), stroke: "none" })}/>`
    : `<circle${attrs({ cx: at[0], cy: at[1], r: R0 * 0.7, fill: "none", stroke: INK_SOFT, "stroke-width": 0.3 })}/>`);
}
const mark = (m1: number, m3: number, name: string) => {
  const at = P(m1, m3);
  if (!inView(at)) return;
  out.push(`<circle${attrs({ cx: at[0], cy: at[1], r: 1.3, fill: "none", stroke: INK, "stroke-width": 0.6 })}/>`);
  out.push(label(at[0] + 3, at[1] - 2.5, name, { size: FONT.tiny, fill: INK, halo: true }));
};
mark(1 / 3, 2 / 9, "3:4:2"); mark(4 / 9, 2 / 9, "4:3:2"); mark(1 / 3, 1 / 3, "1:1:1"); mark(8 / 25, 9 / 25, "8:8:9");
// Colour bar.
const bx = TEXT_WIDTH - BAR + 6, by = TOP + 10, bh = Math.min(VH - 20, 100);
for (let k = 0; k < 50; k++) out.push(`<rect${attrs({ x: bx, y: by + bh - ((k + 1) * bh) / 50, width: 6, height: bh / 50 + 0.2, fill: color((k + 0.5) / 50) })}/>`);
out.push(`<rect${attrs({ x: bx, y: by, width: 6, height: bh, fill: "none", stroke: INK_SOFT, "stroke-width": STROKE.hair })}/>`);
for (const t of [0, 0.5, 1]) out.push(label(bx + 9, by + bh - t * bh + 2, (t * LMAX).toFixed(3), { size: FONT.tiny, fill: INK_SOFT }));
out.push(label(bx, by - 4, `\\text{${KIND === "plane" ? "footprint" : "on the line"}}`, { size: FONT.tiny, fill: INK }));

await writeFigure(`mass-segments-${KIND}${CROPPED ? "-crop" : ""}`, svgDocument(TEXT_WIDTH, TOP + VH + 6, out.join("\n")));
await done();
