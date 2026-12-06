// The linearly stable periodic brake orbit for masses 2, 3, 4 (Hristov's, the paper's §Stable brake
// orbits; H1 in src/sections/brake-342.ts): half a period, from the brake triangle where the bodies
// are dropped (shaded, filled dots) to the one where they stop again (dashed, open dots). As in the
// paper's Fig. 1, each path's width is proportional to its body's mass. Colors by mass, as for all
// unequal masses: blue the lightest (2, dropped at (x, y)), green the next (3, at (−1/2, 0)),
// orange the heaviest (4, at (1/2, 0)).
//
//   node figures/stable-234.ts

import { bodyPathData, extent, freeFall, integrate, positions, type Sample } from "./lib/orbit.ts";
import type { InitialCondition } from "../src/index.ts";
import { done, writeFigure } from "./lib/render.ts";
import { colorOfName, FAINT, FONT, INK_SOFT, PAPER, RULE, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, fitFrame, label, svgDocument } from "./lib/svg.ts";

const X = 0.0773074666120350770548, Y = 0.0142902206712152829553, HALF = 4.0300643398624584304;
const MASSES = [3, 4, 2]; // at (−1/2, 0), (1/2, 0), (x, y)
const NAME = [3, 2, 1]; //    their paper names, by mass
const color = (b: number) => colorOfName(NAME[b]!);

const { set, ic } = freeFall(X, Y);
const o = integrate({ ...set, masses: MASSES }, ic, HALF, 1e-13, 2e-4);
console.log(`end speed / top speed ${o.endSpeed.toExponential(2)}, closest approach ${o.closest.toExponential(2)}, ${o.syzygies.length} syzygies`);

// A window on the strip where blue nearly collides with green (a), and a much smaller window inside
// it on one near-collision (a′), where the gap between the bodies shows. The near-collisions are far
// finer than the strip's samples, so a′ is drawn from short stretches integrated again, finely,
// about each close approach that falls in its window.
type Box = [number, number, number, number];
const A: Box = [-0.183, -0.003, -0.103, 0.037], A2: Box = [-0.1455, 0.0096, -0.1415, 0.0116];
const W = TEXT_WIDTH, box = extent(o.samples), H = (W * (box.y1 - box.y0)) / (box.x1 - box.x0) + 12, GAP = 10, ZW = (W - GAP) / 2, ZH = ZW / 2, ZTOP = H + 8;
const heaviest = Math.max(...o.masses), FULL = 1.1, start = positions(o.samples[0]!), end = positions(o.samples.at(-1)!);
const out: string[] = [];
type Frame = ReturnType<typeof fitFrame>;

/** The paths of the bodies through some samples, lighter on top. */
const paths = (samples: Sample[], frame: Frame) => [0, 1, 2].sort((a, c) => o.masses[c]! - o.masses[a]!).map((b) =>
  `<path d="${bodyPathData(samples, b, frame)}"${attrs({ fill: "none", stroke: color(b), "stroke-width": (FULL * o.masses[b]!) / heaviest, "stroke-linecap": "round", "stroke-linejoin": "round" })}/>`);

/** The whole orbit in a frame: brake triangles, paths, the bodies at the two brake instants. */
function orbit(frame: Frame): string[] {
  const o2: string[] = [];
  o2.push(`<polygon points="${start.map(([x, y]) => frame.p(x, y)).join(" ")}"${attrs({ fill: FAINT, "fill-opacity": 0.7, stroke: RULE, "stroke-width": STROKE.guide, "stroke-linejoin": "round" })}/>`);
  o2.push(`<polygon points="${end.map(([x, y]) => frame.p(x, y)).join(" ")}"${attrs({ fill: "none", stroke: INK_SOFT, "stroke-width": STROKE.hair, "stroke-dasharray": "1.8 1.3", "stroke-linejoin": "round" })}/>`);
  o2.push(...paths(o.samples, frame));
  for (const [pts, open] of [[start, false], [end, true]] as const) pts.forEach(([x, y], b) => {
    o2.push(`<circle${attrs({ cx: frame.x(x), cy: frame.y(y), r: 0.9 + (1.1 * o.masses[b]!) / heaviest, fill: open ? PAPER : color(b), stroke: color(b), "stroke-width": 0.7 })}/>`);
  });
  return o2;
}

/** Short stretches of the orbit, finely sampled, about each close approach of blue and green inside `win`. */
function closeApproaches([x0, y0, x1, y1]: Box): Sample[][] {
  const S = o.samples, d = (y: Float64Array) => Math.hypot(y[4]! - y[0]!, y[5]! - y[1]!), pieces: Sample[][] = [];
  for (let k = 1; k < S.length - 1; k++) {
    const y = S[k]!.y, mx = (y[0]! + y[4]!) / 2, my = (y[1]! + y[5]!) / 2;
    if (!(d(y) < d(S[k - 1]!.y) && d(y) < d(S[k + 1]!.y)) || mx < x0 || mx > x1 || my < y0 || my > y1) continue;
    let j = k; while (j > 0 && S[j]!.t > S[k]!.t - 0.012) j--;
    const q = [...S[j]!.y.slice(0, 6)], v = [...S[j]!.y.slice(6, 12)];
    const piece: InitialCondition = { name: `near t = ${S[k]!.t.toFixed(3)}`, kind: "cartesian", q, v };
    pieces.push(integrate({ ...set, masses: MASSES }, piece, 0.024, 1e-13, 1e-6).samples);
  }
  return pieces;
}

const main = fitFrame(box, { left: 4, top: 4, width: W - 8, height: H - 8 });
out.push(...orbit(main));
/** A window's box drawn on a frame, named. */
const mark = (frame: Frame, [x0, y0, x1, y1]: Box, name: string) => {
  const bx = frame.x(x0), by = frame.y(y1), bw = frame.x(x1) - bx, bh = frame.y(y0) - by;
  return [`<rect${attrs({ x: bx, y: by, width: bw, height: bh, fill: "none", stroke: INK_SOFT, "stroke-width": 0.5 })}/>`,
    label(bx + bw / 2, by - 2.5, name, { anchor: "middle", size: FONT.small, fill: INK_SOFT, halo: true })];
};
/** A panel showing a window, with its magnification against the strip. */
const panel = (i: number, [x0, y0, x1, y1]: Box, name: string, draw: (f: Frame) => string[]) => {
  const left = i * (ZW + GAP), id = `zoom-${i}`, frame = fitFrame({ x0, y0, x1, y1 }, { left, top: ZTOP, width: ZW, height: ZH });
  out.push(`<defs><clipPath id="${id}"><rect${attrs({ x: left, y: ZTOP, width: ZW, height: ZH })}/></clipPath></defs><g clip-path="url(#${id})">`, ...draw(frame), `</g>`);
  out.push(`<rect${attrs({ x: left, y: ZTOP, width: ZW, height: ZH, fill: "none", stroke: INK_SOFT, "stroke-width": 0.5 })}/>`);
  const times = Math.round((frame.x(1) - frame.x(0)) / (main.x(1) - main.x(0)));
  out.push(label(left + 4, ZTOP + 9, `${name}\\ \\ ×${times}`, { size: FONT.small, fill: INK_SOFT, halo: true }));
  return frame;
};
out.push(...mark(main, A, "a"));
const fa = panel(0, A, "a", orbit);
out.push(...mark(fa, A2, "a'"));
const fine = closeApproaches(A2);
console.log(`a′: ${fine.length} close approaches`);
panel(1, A2, "a'", (f) => fine.flatMap((s) => paths(s, f)));
await writeFigure("stable-234", svgDocument(W, ZTOP + ZH + 2, out.join("\n")));
await done();
