// A row of periodic brake orbits (a candidate for the paper's Fig. 1): each half a period, from the
// brake triangle where the bodies are dropped (shaded, filled dots) to the one where they stop again
// (dashed, open dots). Each body's path is drawn with a width proportional to its mass, the heaviest
// at full width, in the paper's body colors.
//
//   node figures/brake-row.ts ["F1 (1, 1, 1)" "F5 (1, 1, 1)" …]

import { bodyPathData, extent, integrate, loadSet, positions } from "./lib/orbit.ts";
import { done, writeFigure } from "./lib/render.ts";
import { bodyColor, FAINT, FONT, INK_SOFT, PAPER, RULE, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, fitFrame, label, svgDocument } from "./lib/svg.ts";

const names = process.argv.slice(2).filter((s) => !s.startsWith("--"));
const NAMES = names.length ? names : ["F1 (1, 1, 1)", "F15 (1, 1, 1)", "F25 (1, 0.8, 0.4)"];
const set = loadSet("li-liao-2018-free-fall.json");

// Layout, in points.
const GAP = 8, PW = (TEXT_WIDTH - (NAMES.length - 1) * GAP) / NAMES.length, PH = PW, CAP = 12, TOP = 2;
const FULL = 1.1; // the width of the heaviest body's path
const out: string[] = [];
NAMES.forEach((name, i) => {
  const ic = set.orbits.find((o) => o.name === name);
  if (!ic) throw new Error(`no orbit named ${name}`);
  const o = integrate(set, ic, Number(ic.period) / 2);
  const left = i * (PW + GAP), frame = fitFrame(extent(o.samples), { left: left + 3, top: TOP + 3, width: PW - 6, height: PH - 6 });
  const start = positions(o.samples[0]!), end = positions(o.samples.at(-1)!), heaviest = Math.max(...o.masses);
  out.push(`<polygon points="${start.map(([x, y]) => frame.p(x, y)).join(" ")}"${attrs({ fill: FAINT, "fill-opacity": 0.7, stroke: RULE, "stroke-width": STROKE.guide, "stroke-linejoin": "round" })}/>`);
  out.push(`<polygon points="${end.map(([x, y]) => frame.p(x, y)).join(" ")}"${attrs({ fill: "none", stroke: INK_SOFT, "stroke-width": STROKE.hair, "stroke-dasharray": "1.8 1.3", "stroke-linejoin": "round" })}/>`);
  // Lighter bodies on top, so a thin path is not hidden under a thick one.
  const order = [0, 1, 2].sort((a, b) => o.masses[b]! - o.masses[a]!);
  for (const b of order) {
    out.push(`<path d="${bodyPathData(o.samples, b, frame)}"${attrs({ fill: "none", stroke: bodyColor(b), "stroke-width": (FULL * o.masses[b]!) / heaviest, "stroke-linecap": "round", "stroke-linejoin": "round" })}/>`);
  }
  for (const [pts, open] of [[start, false], [end, true]] as const) pts.forEach(([x, y], b) => {
    const r = 0.9 + (1.1 * o.masses[b]!) / heaviest;
    out.push(`<circle${attrs({ cx: frame.x(x), cy: frame.y(y), r, fill: open ? PAPER : bodyColor(b), stroke: bodyColor(b), "stroke-width": 0.7 })}/>`);
  });
  const [, num, masses] = name.match(/^(F\d+) \((.*)\)$/)!;
  out.push(label(left + PW / 2, TOP + PH + 9, `${num}\\ \\ (${masses})`, { anchor: "middle", size: FONT.small, fill: INK_SOFT }));
});

await writeFigure("brake-row", svgDocument(TEXT_WIDTH, TOP + PH + CAP, out.join("\n")));
await done();
