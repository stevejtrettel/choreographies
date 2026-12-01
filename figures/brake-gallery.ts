// A gallery of periodic brake orbits: the 30 equal-mass free-fall orbits of
// Li & Liao (2018), Table A1, each drawn over half a period, from one brake
// triangle (filled dots) to the other (open dots).
//
//   node figures/brake-gallery.ts [columns]

import { bodyPathData, extent, integrate, loadSet, positions, polygonPoints } from "./lib/orbit.ts";
import { done, writeFigure } from "./lib/render.ts";
import { bodyColor, FAINT, FONT, INK_SOFT, PAPER, RULE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, fitFrame, label, svgDocument } from "./lib/svg.ts";

const COLUMNS = Number(process.argv[2] ?? 6);
const set = loadSet("li-liao-2018-free-fall.json");

// The equal-mass orbits, in the order F1, F2, …
const number = (name: string): number => Number(/^F(\d+)/.exec(name)![1]);
const entries = set.orbits
  .filter((o) => (o.masses ?? set.masses).every((m) => Number(m) === 1))
  .sort((a, b) => number(a.name) - number(b.name));

const GAP = 6, LABEL = 11;
const cell = (TEXT_WIDTH - GAP * (COLUMNS - 1)) / COLUMNS;
const rows = Math.ceil(entries.length / COLUMNS);
const W = TEXT_WIDTH, H = rows * (cell + LABEL) + (rows - 1) * GAP;

const out: string[] = [];
entries.forEach((ic, k) => {
  const orbit = integrate(set, ic, Number(ic.period) / 2);
  if (orbit.endSpeed > 1e-4) console.warn(`${ic.name}: not at rest at T/2 (speed ${orbit.endSpeed.toExponential(1)} of the top speed)`);
  const left = (k % COLUMNS) * (cell + GAP), top = Math.floor(k / COLUMNS) * (cell + LABEL + GAP);
  const frame = fitFrame(extent(orbit.samples), { left: left + 3, top: top + 3, width: cell - 6, height: cell - 6 });
  const start = positions(orbit.samples[0]!), end = positions(orbit.samples.at(-1)!);

  const triangle = { fill: FAINT, "fill-opacity": 0.5, stroke: RULE, "stroke-width": 0.3, "stroke-linejoin": "round" };
  out.push(`<polygon points="${polygonPoints(start, frame)}"${attrs(triangle)}/>`);
  out.push(`<polygon points="${polygonPoints(end, frame)}"${attrs({ ...triangle, "stroke-dasharray": "1.4 1" })}/>`);
  for (let b = 0; b < 3; b++) {
    out.push(`<path d="${bodyPathData(orbit.samples, b, frame, 0.01)}"${attrs({ fill: "none", stroke: bodyColor(b), "stroke-width": 0.55, "stroke-linecap": "round", "stroke-linejoin": "round" })}/>`);
  }
  for (const [pts, open] of [[start, false], [end, true]] as const) {
    pts.forEach(([x, y], b) => {
      out.push(`<circle${attrs({ cx: frame.x(x), cy: frame.y(y), r: 1.15, fill: open ? PAPER : bodyColor(b), stroke: bodyColor(b), "stroke-width": 0.5 })}/>`);
    });
  }
  out.push(label(left + cell / 2, top + cell + LABEL - 3, `F_{${number(ic.name)}}`, { anchor: "middle", size: FONT.small, fill: INK_SOFT }));
});

await writeFigure("brake-gallery", svgDocument(W, H, out.join("\n")));
await done();
