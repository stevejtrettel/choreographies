// A contact sheet of the Li–Liao (2018) periodic brake orbits, half a period each, for choosing
// orbits for the paper's figures: one small panel per orbit, grouped by masses, named as in the
// data file. Paths in the paper's body colors; the start triangle shaded.
//
//   node figures/orbit-sheet.ts ["1, 1, 1"]   (only the orbits with these masses; default all)

import { bodyPathData, extent, integrate, loadSet, positions } from "./lib/orbit.ts";
import { done, writeFigure } from "./lib/render.ts";
import { bodyColor, FAINT, INK_SOFT, RULE, STROKE } from "./lib/style.ts";
import { attrs, fitFrame, label, svgDocument } from "./lib/svg.ts";

const only = process.argv[2];
const set = loadSet("li-liao-2018-free-fall.json");
const orbits = set.orbits.filter((o) => !only || o.name.includes(`(${only})`));
const COLS = 8, CELL = 64, PAD = 4, CAP = 9, W = COLS * CELL;
const out: string[] = [];
orbits.forEach((ic, i) => {
  const o = integrate(set, ic, Number(ic.period) / 2, 1e-11, 0.004);
  const left = (i % COLS) * CELL, top = Math.floor(i / COLS) * (CELL + CAP);
  const frame = fitFrame(extent(o.samples), { left: left + PAD, top: top + PAD, width: CELL - 2 * PAD, height: CELL - 2 * PAD });
  out.push(`<rect${attrs({ x: left + 1, y: top + 1, width: CELL - 2, height: CELL - 2, fill: "none", stroke: RULE, "stroke-width": STROKE.hair })}/>`);
  out.push(`<polygon points="${positions(o.samples[0]!).map(([x, y]) => frame.p(x, y)).join(" ")}"${attrs({ fill: FAINT })}/>`);
  for (let b = 0; b < 3; b++) out.push(`<path d="${bodyPathData(o.samples, b, frame, 0.05)}"${attrs({ fill: "none", stroke: bodyColor(b), "stroke-width": 0.5 })}/>`);
  out.push(label(left + CELL / 2, top + CELL + 6, `\\text{${ic.name}}`, { anchor: "middle", size: 5, fill: INK_SOFT }));
});
const rows = Math.ceil(orbits.length / COLS);
await writeFigure(`orbit-sheet${only ? "-" + only.replace(/[^0-9.]+/g, "_") : ""}`, svgDocument(W, rows * (CELL + CAP), out.join("\n")));
await done();
