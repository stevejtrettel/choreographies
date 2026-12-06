// How a syzygy word is read off an orbit (for the paper's "Syzygy type and cylinder sets"): the brake
// orbit F1 of Fig. 1, in frames. First the drop, then the instants of its first three syzygies, each
// with the path so far, the bodies where they are, and the line they lie on; the letter is the body in
// the middle. Last, the whole half-orbit with every syzygy line, and its word.
//
//   node figures/syzygy-row.ts ["F1 (1, 1, 1)"] [--frames=3]

import { bodyPathData, extent, integrate, loadSet, positions, type Sample } from "./lib/orbit.ts";
import { done, writeFigure } from "./lib/render.ts";
import { colorOfName, FAINT, FONT, INK, INK_SOFT, PAPER, PAPER_NAME, RULE, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, fitFrame, label, svgDocument, type Frame } from "./lib/svg.ts";

const args = process.argv.slice(2);
const name = args.find((s) => !s.startsWith("--")) ?? "F1 (1, 1, 1)";
const FRAMES = Number(args.find((s) => s.startsWith("--frames="))?.split("=")[1] ?? "3");
const set = loadSet("li-liao-2018-free-fall.json");
const ic = set.orbits.find((o) => o.name === name);
if (!ic) throw new Error(`no orbit named ${name} in ${set.id}`);
const orbit = integrate(set, ic, Number(ic.period) / 2);
// The paper's names: by place for equal masses; by mass otherwise (1 the lightest, 3 the next, 2 the
// heaviest; ties by place). Paths are as wide as their body is heavy, the heaviest at full width.
const masses = orbit.masses, equal = masses.every((m) => m === masses[0]);
const NAME: number[] = equal ? [...PAPER_NAME] : (() => {
  const order = [0, 1, 2].sort((a, b) => masses[a]! - masses[b]! || a - b), n = [0, 0, 0];
  [1, 3, 2].forEach((c, r) => { n[order[r]!] = c; });
  return n;
})();
const bodyColor = (b: number) => colorOfName(NAME[b]!);
const heaviest = Math.max(...masses), width = (b: number) => (1.0 * masses[b]!) / heaviest;
const word = orbit.syzygies.map((z) => NAME[z.middle]).join("");
console.log(`${name}: word over the half-period ${word}`);

// Layout, in points: FRAMES + 2 panels in a row (the drop, the syzygies, the whole).
const PANELS = FRAMES + 2, GAP = 6, PW = (TEXT_WIDTH - (PANELS - 1) * GAP) / PANELS;
const box = extent(orbit.samples), PH = Math.min(PW * 1.25, PW * ((box.y1 - box.y0) / (box.x1 - box.x0)) + 6);
const TOP = 2, CAPTION = 14, H = TOP + PH + CAPTION + 2;
const ORDINAL = ["first", "second", "third", "fourth", "fifth"];
const out: string[] = [];

/** The samples up to time t (the last one cut at t exactly where a syzygy is). */
const upTo = (t: number, at?: Sample): Sample[] => [...orbit.samples.filter((s) => s.t < t), ...(at ? [at] : [])];

/** The line through three collinear bodies, from the outer two, carried across the whole frame. */
function syzygyLine(y: Float64Array, middle: number, frame: Frame, stroke: string, width: number): string {
  const p = positions({ t: 0, y }), [a, b] = [0, 1, 2].filter((k) => k !== middle).map((k) => p[k]!) as [[number, number], [number, number]];
  const dx = b[0] - a[0], dy = b[1] - a[1], e = 100; // all the way across the frame (it is clipped)
  return `<line${attrs({ x1: frame.x(a[0] - e * dx), y1: frame.y(a[1] - e * dy), x2: frame.x(b[0] + e * dx), y2: frame.y(b[1] + e * dy), stroke, "stroke-width": width, "stroke-linecap": "round" })}/>`;
}

function panel(i: number, samples: Sample[], now: Float64Array | null, lines: { y: Float64Array; middle: number }[], caption: string, strong: boolean) {
  const left = i * (PW + GAP), frame = fitFrame(box, { left: left + 5, top: TOP + 5, width: PW - 10, height: PH - 10 });
  out.push(`<defs><clipPath id="row-${i}"><rect${attrs({ x: left, y: TOP, width: PW, height: PH })}/></clipPath></defs><g clip-path="url(#row-${i})">`);
  // The start triangle, faint, for reference.
  const start = positions(orbit.samples[0]!);
  out.push(`<polygon points="${start.map(([x, y]) => frame.p(x, y)).join(" ")}"${attrs({ fill: FAINT, "fill-opacity": 0.6, stroke: "none" })}/>`);
  for (const l of lines) out.push(syzygyLine(l.y, l.middle, frame, INK_SOFT, strong ? 0.5 : 0.35)); // gray: colored lines read as paths
  if (samples.length > 1) for (let b = 0; b < 3; b++) {
    out.push(`<path d="${bodyPathData(samples, b, frame)}"${attrs({ fill: "none", stroke: bodyColor(b), "stroke-width": width(b), "stroke-linecap": "round", "stroke-linejoin": "round" })}/>`);
  }
  if (now) positions({ t: 0, y: now }).forEach(([x, y], b) => {
    out.push(`<circle${attrs({ cx: frame.x(x), cy: frame.y(y), r: 1.2 + 0.9 * masses[b]! / heaviest, fill: bodyColor(b), stroke: PAPER, "stroke-width": 0.5 })}/>`);
  });
  out.push(`</g><rect${attrs({ x: left, y: TOP, width: PW, height: PH, fill: "none", stroke: RULE, "stroke-width": STROKE.hair })}/>`);
  out.push(label(left + PW / 2, TOP + PH + 10, caption, { anchor: "middle", size: FONT.small, fill: INK }));
}

panel(0, [], orbit.samples[0]!.y, [], "\\text{drop}", true);
for (let k = 0; k < FRAMES; k++) {
  const z = orbit.syzygies[k]!, at = { t: z.t, y: z.y };
  panel(k + 1, upTo(z.t, at), z.y, [{ y: z.y, middle: z.middle }], `\\text{${ORDINAL[k]}: } ${NAME[z.middle]}`, true);
}
panel(PANELS - 1, orbit.samples, null, orbit.syzygies.map((z) => ({ y: z.y, middle: z.middle })), `${word}`, false);
void INK_SOFT;

await writeFigure("syzygy-row", svgDocument(TEXT_WIDTH, H, out.join("\n")));
await done();
