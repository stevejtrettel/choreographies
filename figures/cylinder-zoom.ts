// The cylinder sets on the Anosova domain in two rows (k = 3, 4, 6 | 9, 12, 15), each row ending in a
// square zoom at k = 17 of a region marked on the k = 15 panel, with lines back to it. Pastel map
// coloring with no meaning: big regions keep their color from panel to panel, the pieces that break
// off take new ones (lib/shape-disc.ts, regionColoring).
//
//   node --max-old-space-size=12000 figures/cylinder-zoom.ts

import { Census } from "./lib/census.ts";
import { done, writeFigure } from "./lib/render.ts";
import { drawDomain, drawWindow, type RegionColors } from "./lib/shape-disc.ts";
import { FONT, INK, INK_SOFT, PAPER_NAME, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, svgDocument } from "./lib/svg.ts";
import { zoomFor } from "./lib/word-map.ts";
import { DOMAIN_HEIGHT as S3, domainBoundary } from "../src/index.ts";

const ROWS = [[3, 4, 6], [9, 12, 15]];
const ZOOM_K = 17;
const LINES = !process.argv.includes("--no-lines"); // the zoom lines from the boxes to the zooms
const NAMED = 4; // words written in up to this k
const RIM_NAMED = 6; // on this k, the sets too small for their word are named outside, where they reach the rim
// The zoom windows [x0, y0, x1, y1] (square): the thin arcs and nested U shapes along the left edge; just below where the arcs fan in at the rim.
const WINDOWS: [number, number, number, number][] = [
  [0, 0.29, 0.07, 0.36],
  [0.36, 0.335, 0.41, 0.385],
];
const PASTELS = [[246, 226, 179], [214, 200, 232], [244, 201, 207], [196, 222, 226], [231, 222, 205], [225, 236, 196]] as const;

// Layout, in points.
const RIM = 10, TITLE = 11, GAP = 8, ZGAP = 18, ROWGAP = 6;
const d = (TEXT_WIDTH - 3 * 2 * RIM - 2 * GAP - ZGAP) / (3 + 1.386), Z = 1.386 * d, dh = d * 2 * S3;
const rowH = TITLE + dh + 2 * RIM;
const zx = TEXT_WIDTH - Z;
const lineWidth = (j: number) => Math.max(0.14, 0.95 * 0.66 ** (j - 3));

const census = new Census();
const out: string[] = [], under: string[] = [];
let previous: RegionColors | null = null;
const panelAt = (r: number, c: number) => ({ left: c * (d + 2 * RIM + GAP) + RIM, top: r * (rowH + ROWGAP) + TITLE + RIM });

const unnamed: { word: string; points: [number, number][] }[] = [];

/**
 * The parts whose word does not fit inside, named outside the domain where they touch its edge:
 * those on the rim in a column to the right, those on the left wall in a column to the left, each
 * with a leader to where it touches. (Parts touching neither are counted and left unnamed.)
 */
function outsideNames(left: number, top: number): string[] {
  const X = (x: number) => left + (x / 0.5) * d, Y = (y: number) => top + (1 - y / S3) * dh;
  const toDomain = ([px, py]: [number, number]) => [((px - left) / d) * 0.5, (1 - (py - top) / dh) * S3] as const;
  const inner: { word: string; ax: number; ay: number }[] = [];
  const rim: { word: string; px: number; py: number; y: number }[] = [], wall: typeof rim = [], bottom: typeof rim = [], none: string[] = [];
  const touch = 0.012;
  for (const { word, points } of unnamed) {
    const dom = points.map(toDomain);
    let best = { r: -1, x: 0, y: 0 }, minX = { x: 9, y: 0 }, minY = { x: 0, y: 9 };
    for (const [x, y] of dom) {
      const r = Math.hypot(x + 0.5, y);
      if (r > best.r) best = { r, x, y };
      if (x < minX.x) minX = { x, y };
      if (y < minY.y) minY = { x, y };
    }
    if (best.r > 1 - touch) {
      const a = Math.atan2(best.y, best.x + 0.5), px = X(-0.5 + Math.cos(a)), py = Y(Math.sin(a));
      rim.push({ word, px, py, y: py });
    } else if (minX.x < touch) {
      // On the wall: the highest point where the set meets it (a set running down the wall in a
      // thin sliver is named where it first arrives, not at the bottom of the sliver).
      const top_ = Math.max(...dom.filter(([x]) => x < touch).map(([, y]) => y));
      wall.push({ word, px: X(0), py: Y(top_), y: Y(top_) });
    }
    else if (minY.y < touch) bottom.push({ word, px: X(minY.x), py: Y(0), y: 0 });
    else {
      none.push(word);
      // A set touching no edge: its word in the picture, small and haloed like k = 4's 1312, with a
      // leader from the middle of the set, out into the room beside it (up and left, toward the sand).
      // (The anchor two thirds of the way down the panel, where the sand beside it is free.)
      const want = top + 0.68 * dh, [ax, ay] = points.reduce((p, q) => (Math.abs(q[1] - want) < Math.abs(p[1] - want) ? q : p));
      inner.push({ word, ax, ay });
    }
  }
  console.log(`  k = 6 outside: ${rim.length} on the rim, ${wall.length} on the wall; ${bottom.length} on the bottom; not placed (inside): ${none.join(" ")}`);
  const OUT = 0.72 * FONT.tiny, LINE = OUT * 1.1, o: string[] = []; // outside names as small as the interior one
  for (const { word, ax, ay } of inner) {
    const s = 0.72 * FONT.tiny, lx = ax - 12, ly = ay - 3;
    o.push(`<line${attrs({ x1: ax, y1: ay, x2: lx + 0.29 * s * 6 + 0.6, y2: ly, stroke: INK_SOFT, "stroke-width": 0.3 })}/>`);
    o.push(`<circle${attrs({ cx: ax, cy: ay, r: 0.55, fill: INK })}/>`, label(lx, ly + 0.34 * s, word, { anchor: "middle", size: s, halo: true }));
  }
  const spread = (list: typeof rim, lowest = -Infinity) => {
    list.sort((p, q) => p.py - q.py);
    if (list.length) list[0]!.y = Math.max(list[0]!.y, lowest);
    for (let i = 1; i < list.length; i++) list[i]!.y = Math.max(list[i]!.y, list[i - 1]!.y + LINE);
    const over = list.length ? list.at(-1)!.y - (top + dh) : 0;
    if (over > 0) list.forEach((p) => { p.y -= over; });
    for (let i = list.length - 2; i >= 0; i--) list[i]!.y = Math.min(list[i]!.y, list[i + 1]!.y - LINE);
  };
  spread(rim); spread(wall, Y(S3) + 1.6 * LINE); // the wall's names below the corner L
  const leader = (x1: number, y1: number, x2: number, y2: number) =>
    `<polyline points="${x1.toFixed(2)},${y1.toFixed(2)} ${x2.toFixed(2)},${y2.toFixed(2)}"${attrs({ fill: "none", stroke: INK_SOFT, "stroke-width": STROKE.hair })}/>` +
    `<circle${attrs({ cx: x1, cy: y1, r: 0.45, fill: INK })}/>`;
  // On the rim: each name just outside where its set meets the rim, at the height it was spread to.
  const rimX = (py: number) => { const y = Math.min(S3, Math.max(0, (1 - (py - top) / dh) * S3)); return X(Math.sqrt(1 - y * y) - 0.5); };
  for (const p of rim) {
    const lx = Math.max(p.px, rimX(p.y), rimX(p.y - 0.7 * OUT)) + 3;
    o.push(leader(p.px, p.py, lx - 0.8, p.y), label(lx, p.y + 0.34 * OUT, p.word, { size: OUT, fill: INK }));
  }
  // On the bottom edge: each name right under where its set meets the edge; names that would
  // overlap go a row lower.
  const WIDE = 0.56 * OUT * 6 + 2, rows: number[][] = [];
  for (const p of bottom.sort((p, q) => p.px - q.px)) {
    let row = rows.findIndex((r) => r.every((x) => Math.abs(x - p.px) > WIDE));
    if (row < 0) { rows.push([]); row = rows.length - 1; }
    rows[row]!.push(p.px);
    const ly = Y(0) + 5.5 + row * LINE;
    o.push(`<line${attrs({ x1: p.px, y1: p.py, x2: p.px, y2: ly - 0.75 * OUT, stroke: INK_SOFT, "stroke-width": STROKE.hair })}/>`);
    o.push(`<circle${attrs({ cx: p.px, cy: p.py, r: 0.45, fill: INK })}/>`, label(p.px, ly, p.word, { size: OUT, fill: INK, anchor: "middle" }));
  }
  for (const p of wall) {
    const lx = X(0) - 4;
    o.push(leader(p.px, p.py, lx + 1.2, p.y), label(lx, p.y + 0.34 * OUT, p.word, { size: OUT, fill: INK, anchor: "end" }));
  }
  return o;
}

ROWS.forEach((ks, r) => ks.forEach((k, c) => {
  const { left, top } = panelAt(r, c);
  out.push(...drawDomain(census, {
    left, top, diameter: d, depth: k, fill: () => null,
    mapColors: PASTELS, balanceColors: true,
    inheritColors: previous, onColors: (colors) => { previous = colors; },
    // Words written in: every part on the first two panels; on k = 6 the parts with room, and the
    // others that reach the rim named outside it (below).
    labelLetters: k <= NAMED || k === RIM_NAMED ? k : 0, labelSize: k === 3 ? FONT.small : FONT.tiny, labelEvery: true,
    ...(k === RIM_NAMED ? { labelScales: [1, 0.85, 0.72, 0.62], maxTilt: 45, onUnnamed: (word: string, points: [number, number][]) => unnamed.push({ word, points }) } : {}),
    thinnest: 0.2, lineWidth,
  }));
  if (k === RIM_NAMED) out.push(...outsideNames(left, top));
  out.push(label(left + d / 2, top - RIM - 1.5, `k = ${k}`, { anchor: "middle", size: FONT.label }));
}));

// The zooms, and their regions marked on the k = 15 panel.
const last = panelAt(1, 2), X = (x: number) => last.left + (x / 0.5) * d, Y = (y: number) => last.top + (1 - y / S3) * dh;
WINDOWS.forEach((win, r) => {
  const [x0, y0, x1, y1] = win, top = r * (rowH + ROWGAP) + TITLE + RIM + (dh - Z) / 2;
  const px = Math.round(Z / (72 / 600));
  out.push(...drawWindow(census, {
    left: zx, top, diameter: Z, depth: ZOOM_K, fill: () => null,
    mapColors: PASTELS, balanceColors: true, labelLetters: 0, thinnest: 0.1,
    lineWidth: (j) => Math.max(0.1, 0.95 * 0.7 ** (j - 3)),
    censusZoom: zoomFor((x1 - x0) / px),
  }, win));
  // The domain's edge where it crosses the window.
  const wx = (x: number) => zx + ((x - x0) / (x1 - x0)) * Z, wy = (y: number) => top + (1 - (y - y0) / (y1 - y0)) * Z;
  const edge = [...domainBoundary(2000), [0, S3] as [number, number], [0, 0] as [number, number]];
  out.push(`<defs><clipPath id="zc${r}"><rect${attrs({ x: zx, y: top, width: Z, height: Z })}/></clipPath></defs>`);
  out.push(`<polyline points="${edge.map(([x, y]) => `${wx(x).toFixed(2)},${wy(y).toFixed(2)}`).join(" ")}"${attrs({ fill: "none", stroke: INK, "stroke-width": 0.7, "clip-path": `url(#zc${r})` })}/>`);
  const tag = "ab"[r]!;
  out.push(label(zx + Z / 2, top - 4, `(\\text{${tag}})\\ \\ k = ${ZOOM_K}`, { anchor: "middle", size: FONT.label }));
  // The marked square and the lines from its corners to the zoom's.
  const a = [X(x0), Y(y1)], b = [X(x1), Y(y0)];
  out.push(`<rect${attrs({ x: a[0], y: a[1], width: b[0] - a[0], height: b[1] - a[1], fill: "none", stroke: INK, "stroke-width": 0.6 })}/>`);
  // The box's letter: inside the domain, just past the box's top-right corner (a white edge keeps it readable).
  out.push(r === 0
    ? label(a[0] - 2.5, (a[1] + b[1]) / 2 + 0.34 * FONT.small, `\\text{${tag}}`, { size: FONT.small, fill: INK, anchor: "end" })
    : label(b[0] + 1.5, a[1] - 1.2, `\\text{${tag}}`, { size: FONT.small, fill: INK, halo: true }));
  const line = (p: number[], q: number[]) => `<line${attrs({ x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: INK_SOFT, "stroke-width": STROKE.hair })}/>`;
  // Lines under everything (they pass beneath the panels in their way): the top zoom from the box's
  // top corners to the zoom's bottom ones, below the k = 6 panel; the bottom one from the box's right
  // corners to the zoom's left ones.
  under.push(...(r === 0 ? [line(a, [zx, top + Z]), line([b[0], a[1]], [zx + Z, top + Z])] : [line([b[0], a[1]], [zx, top]), line([b[0], b[1]], [zx, top + Z])]));
});
void INK;

await writeFigure("cylinder-zoom", svgDocument(TEXT_WIDTH, 2 * rowH + ROWGAP, [...(LINES ? under : []), ...out].join("\n")));
await done();
