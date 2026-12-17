// Three islands side by side, each start coloured by when a body escapes (the paper's escape-time
// scale, as in "fig: island times"), black if none had escaped by the decay map's t_max. The panels
// share one height and together span the text width; each has its own scale in x and y.
//
//   node figures/island-times.ts [--height=<pt>] [--name=island-times]
//
// No axis numbers (the panels have different scales): each panel's window goes in the caption,
// which the script prints. --axes puts the tick numbers back, for checking.
//
// Data: decay maps from slop/decay-map.ts (output/decay-map/<name>.json, not in git), times in mean
// crossing times τ. The rest points of the centre orbit are marked c.

import { readFileSync } from "node:fs";

import { dataUrl } from "./lib/raster.ts";
import { done, writeFigure } from "./lib/render.ts";
import { FONT, INK, INK_SOFT, PAPER, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, svgDocument } from "./lib/svg.ts";

interface MapData {
  readonly x0: number; readonly y0: number; readonly spacing: number; readonly cols: number; readonly rows: number;
  readonly settings: { readonly tMax: number };
  readonly panels: readonly { readonly masses: number[]; readonly codes: number[]; readonly times: number[] }[];
}
interface Panel { readonly file: string; readonly title: string; readonly box: [number, number, number, number]; readonly marks: number[] }

// box: [x0, x1, y0, y1], inside the decay map's window.
const PANELS: Panel[] = [
  { file: "island-122-t3600", title: "1 : 2 : 2", box: [0.055, 0.095, 0, 0.06], marks: [0.07588] },
  { file: "island-334-t3600", title: "3 : 3 : 4", box: [0.08, 0.15, 0, 0.12], marks: [0.10867] },
  { file: "island-889-t3600", title: "8 : 8 : 9", box: [0.035, 0.16, 0, 0.065], marks: [0.07095, 0.12379] },
];

// The escape-time scale: crossing times → colour, interpolated in log t; clamped at both ends.
const STOPS: [number, string][] = [
  [1.8, "#fef7e0"], [2, "#fef4de"], [3, "#fde9d7"], [5, "#fbdbcd"], [10, "#f8c8c0"], [20, "#f5b5b3"],
  [30, "#f1a6ac"], [50, "#e78aa2"], [100, "#d86496"], [150, "#d04e8e"], [200, "#c5428a"], [300, "#ae3785"],
  [500, "#91297f"], [1000, "#6a1875"], [2000, "#441056"], [3000, "#2f0c45"], [3600, "#240a3d"],
];
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const T_LO = STOPS[0]![0], T_HI = STOPS[STOPS.length - 1]![0];
function timeColor(t: number): number[] {
  const u = Math.log(Math.min(T_HI, Math.max(T_LO, t)));
  let k = 0;
  while (k < STOPS.length - 2 && u > Math.log(STOPS[k + 1]![0])) k++;
  const [ta, ca] = STOPS[k]!, [tb, cb] = STOPS[k + 1]!, f = (u - Math.log(ta)) / (Math.log(tb) - Math.log(ta));
  const a = hex(ca), b = hex(cb);
  return [0, 1, 2].map((c) => Math.round(a[c]! * (1 - f) + b[c]! * f));
}
const BOUND = [0, 0, 0], FAILED = [190, 190, 190];

// ---- layout
const opt = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const AXES = process.argv.includes("--axes");
const LEFT = AXES ? 22 : 1, GAP = AXES ? 30 : 10, TOP = AXES ? 14 : 1, BOTTOM = AXES ? 46 : 34, RIGHT = AXES ? 4 : 1;
const aspect = (p: Panel) => (p.box[1] - p.box[0]) / (p.box[3] - p.box[2]);
const fit = (TEXT_WIDTH - LEFT - RIGHT - GAP * (PANELS.length - 1)) / PANELS.reduce((s, p) => s + aspect(p), 0);
const HEIGHT = Number(opt("height") ?? fit);
const H = TOP + HEIGHT + BOTTOM;

const tick = { stroke: INK_SOFT, "stroke-width": STROKE.hair }, small = { size: FONT.small, fill: INK_SOFT } as const;
const steps = (a: number, b: number, d: number) => Array.from({ length: Math.floor((b - a) / d + 1e-6) + 1 }, (_, k) => +(Math.ceil(a / d - 1e-9) * d + k * d).toFixed(6)).filter((v) => v <= b + 1e-9);
const out: string[] = [], caption: string[] = [];
let left = LEFT;
for (const p of PANELS) {
  const data = JSON.parse(readFileSync(`output/decay-map/${p.file}.json`, "utf8")) as MapData, map = data.panels[0]!;
  const [x0, x1, y0, y1] = p.box, h = data.spacing, width = HEIGHT * aspect(p);
  const X = (x: number) => left + ((x - x0) / (x1 - x0)) * width, Y = (y: number) => TOP + ((y1 - y) / (y1 - y0)) * HEIGHT;

  // One pixel per start, centred on its lattice point; the image is clipped to the box.
  const c0 = Math.round((x0 - data.x0) / h), c1 = Math.round((x1 - data.x0) / h), r0 = Math.round((y0 - data.y0) / h), r1 = Math.round((y1 - data.y0) / h);
  const w = c1 - c0 + 1, hp = r1 - r0 + 1, pixels = new Uint8Array(w * hp * 4);
  let counts = [0, 0, 0];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    if (c < 0 || c >= data.cols || r < 0 || r >= data.rows) continue;
    const k = r * data.cols + c, code = map.codes[k]!;
    if (code < 0) continue;
    const rgb = code === 3 ? BOUND : code === 4 ? FAILED : timeColor(map.times[k]!);
    counts[code === 3 ? 1 : code === 4 ? 2 : 0]!++;
    const o = 4 * ((r1 - r) * w + (c - c0));
    pixels[o] = rgb[0]!; pixels[o + 1] = rgb[1]!; pixels[o + 2] = rgb[2]!; pixels[o + 3] = 255;
  }
  console.log(`${p.title}: ${p.file}, spacing ${h}, t_max ${data.settings.tMax}; ${w} × ${hp} starts: escaped ${counts[0]}, bound ${counts[1]}, failed ${counts[2]}`);
  const sx = width / (x1 - x0), sy = HEIGHT / (y1 - y0);
  out.push(`<svg${attrs({ x: left, y: TOP, width, height: HEIGHT, overflow: "hidden" })}><image${attrs({ x: -h / 2 * sx, y: -h / 2 * sy, width: w * h * sx, height: hp * h * sy, preserveAspectRatio: "none", style: "image-rendering:pixelated", href: dataUrl({ width: w, height: hp, channels: 4, data: pixels }) })}/></svg>`);
  out.push(`<rect${attrs({ x: left, y: TOP, width, height: HEIGHT, fill: "none", stroke: INK, "stroke-width": STROKE.outline })}/>`);
  for (const x of p.marks) {
    out.push(`<circle${attrs({ cx: X(x), cy: Y(0), r: 1.8, fill: PAPER, stroke: INK, "stroke-width": 0.6 })}/>`);
  }
  if (AXES) out.push(label(left + width / 2, TOP - 4, p.title, { anchor: "middle", size: FONT.label }));
  else out.push(label(left + width / 2, TOP + HEIGHT + 10, p.title, { anchor: "middle", size: FONT.label }));
  caption.push(`${p.title}: x ${x0}–${x1}, y ${y0}–${y1}`);

  // Ticks: about three to five per axis.
  if (!AXES) { left += width + GAP; continue; }
  const nice = (span: number, n: number) => [0.005, 0.01, 0.02, 0.025, 0.05].find((d) => span / d <= n) ?? 0.1;
  const DX = nice(x1 - x0, width < 70 ? 2 : 5), DY = nice(y1 - y0, 4);
  const dec = (d: number) => (d < 0.01 || Math.round(d * 1000) % 10 ? 3 : 2);
  for (const x of steps(x0, x1, DX)) {
    out.push(`<line${attrs({ x1: X(x), y1: Y(y0), x2: X(x), y2: Y(y0) + 2.5, ...tick })}/>`);
    out.push(label(X(x), Y(y0) + 10, x.toFixed(dec(DX)), { anchor: "middle", ...small }));
  }
  for (const y of steps(y0, y1, DY)) {
    out.push(`<line${attrs({ x1: X(x0) - 2.5, y1: Y(y), x2: X(x0), y2: Y(y), ...tick })}/>`);
    out.push(label(X(x0) - 4, Y(y) + 2.5, y.toFixed(dec(DY)), { anchor: "end", ...small }));
  }
  left += width + GAP;
}
if (AXES) out.push(label(TEXT_WIDTH - RIGHT, TOP + HEIGHT + 19, "x", { anchor: "end", size: FONT.label }));

// The legend: the scale on a log axis, ticks at the paper's times, and black for bound.
const bw = 170, bh = 5, bx = AXES ? TEXT_WIDTH - RIGHT - bw : (TEXT_WIDTH - bw) / 2 + 20, by = TOP + HEIGHT + (AXES ? 28 : 18), n = 120;
const LX = (t: number) => bx + (Math.log(t / T_LO) / Math.log(T_HI / T_LO)) * bw;
for (let k = 0; k < n; k++) {
  const [r, g, b] = timeColor(T_LO * (T_HI / T_LO) ** ((k + 0.5) / n));
  out.push(`<rect${attrs({ x: bx + (k * bw) / n, y: by, width: bw / n + 0.2, height: bh, fill: `rgb(${r},${g},${b})` })}/>`);
}
out.push(`<rect${attrs({ x: bx, y: by, width: bw, height: bh, fill: "none", stroke: INK_SOFT, "stroke-width": STROKE.hair })}/>`);
for (const t of [2, 10, 30, 100, 300, 1000, 3000]) {
  out.push(`<line${attrs({ x1: LX(t), y1: by + bh, x2: LX(t), y2: by + bh + 2, ...tick })}/>`);
  out.push(label(LX(t), by + bh + 9, `${t}`, { anchor: "middle", ...small }));
}
out.push(label(bx - 4, by + bh, "\\text{escape time (crossing times)}", { anchor: "end", ...small }));
out.push(`<rect${attrs({ x: bx + bw + 8, y: by, width: 8, height: bh, fill: "#000" })}/>`);
out.push(label(bx + bw + 19, by + bh, "\\text{bound}", small));

console.log(`windows (for the caption): ${caption.join("; ")}`);
await writeFigure(opt("name") ?? "island-times", svgDocument(TEXT_WIDTH, H, out.join("\n")));
await done();
