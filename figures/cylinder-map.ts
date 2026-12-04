// The cylinder sets of the Anosova domain as one map (for the paper's Figs. 5, 6).
//
// Every free-fall start has a syzygy word. A line is drawn wherever the words
// of neighboring starts differ, heavy if they first differ at an early letter
// and fine if at a late one: so the heaviest lines cut the domain into the
// 3-cylinder sets, the next into the 4-cylinder sets, and so on down, like the
// borders of countries, provinces and districts. Two windows are enlarged.
//
//   node figures/cylinder-map.ts [ink | color] [--depth=14] [--fill=8]
//
//   ink     lines only
//   color   the lines over a wash: the color of the body in the middle at the
//           syzygy number --fill
//
// Data: data/census/ (see its README). The census left out a disc about the
// binary collision B, and has no trusted word in thin strips beside it: drawn gray.

import { Census, S } from "./lib/census.ts";
import { coarsen, connectedParts, dataUrl, roomiestSpots } from "./lib/raster.ts";
import { done, writeFigure } from "./lib/render.ts";
import { colorOfName, FONT, INK, INK_SOFT, PAPER, PAPER_NAME, rgb, TEXT_WIDTH, tint } from "./lib/style.ts";
import { attrs, domainPath, label, n, svgDocument } from "./lib/svg.ts";
import { anosovaWindow, wordMap, zoomFor, type WordMap } from "./lib/word-map.ts";

const args = process.argv.slice(2);
const option = (name: string, fallback: number): number => {
  const a = args.find((s) => s.startsWith(`--${name}=`));
  return a ? Number(a.split("=")[1]) : fallback;
};
const STYLE = args.includes("ink") ? "ink" : "color";
const DEPTH = option("depth", 14), FILL_AT = option("fill", 8);

type Box = readonly [x0: number, y0: number, x1: number, y1: number];
/** The enlarged windows. */
const WINDOWS: readonly Box[] = [[0.3, 0.4, 0.44, 0.54], [0.16, 0.14, 0.3, 0.28]];
/** The census left out the disc of radius 0.05 about B = (1/2, 0); its edge there is ragged. */
const HOLE = 0.052;
/** The color of starts with no trusted word: that disc, and thin strips beside it. */
const BLANK = [236, 235, 230] as const;

// ---- The look of the lines. Widths are in points on paper.
const DOT = 72 / 600; //                 one dot of the 600 dpi raster, in points
const lineWidth = (j: number): number => Math.max(0.07, 0.8 * 0.7 ** (Math.max(j, 3) - 3));
const lineInk = (j: number): number => Math.max(0.42, 1 - 0.05 * (j - 3));

const census = new Census();
const WASH = [1, 2, 3].map((letter) => rgb(tint(colorOfName(PAPER_NAME[letter - 1]!), 0.52)));

/** The words in the paper's body names: the census calls the free body 3, the paper calls it 1. */
const paperWord = (w: string): string => [...w].map((c) => PAPER_NAME[Number(c) - 1]!).join("");

/** The raster of a window of the domain, `width` points wide. */
function draw(window: Box, width: number): WordMap {
  const w = Math.round(width / DOT), h = Math.round((w * (window[3] - window[1])) / (window[2] - window[0]));
  return wordMap(census, {
    sampler: anosovaWindow(window), width: w, height: h, supersample: 2, zoom: zoomFor((window[2] - window[0]) / (2 * w)),
    depth: DEPTH,
    lineRadius: (j) => lineWidth(j) / 2 / DOT,
    lineInk,
    fill: (word) => (STYLE === "ink" ? [255, 255, 255] : word.length < FILL_AT ? null : WASH[Number(word[FILL_AT - 1]) - 1]!),
    ink: rgb(INK), blank: BLANK,
    omit: (x, y) => Math.hypot(x - 0.5, y) < HOLE,
  });
}

const out: string[] = [];
const MAIN_W = 204, MAIN_H = MAIN_W * (S / 0.5), TOP = 9, LEFT = 8;
const ZOOM_W = 132, ZOOM_LEFT = TEXT_WIDTH - ZOOM_W - 1, ZOOM_GAP = 14;
const W = TEXT_WIDTH, H = TOP + MAIN_H + 11;

// ---------------------------------------------------------------- the whole domain
{
  const X = (x: number) => LEFT + (x / 0.5) * MAIN_W, Y = (y: number) => TOP + (1 - y / S) * MAIN_H;
  const map = draw([0, 0, 0.5, S], MAIN_W);
  out.push(`<defs><clipPath id="domain" clipPathUnits="objectBoundingBox"><path d="M0,1 L1,1 A2,${n(1 / S, 4)} 0 0 0 0,0 Z"/></clipPath></defs>`);
  out.push(`<image${attrs({ x: LEFT, y: TOP, width: MAIN_W, height: MAIN_H, preserveAspectRatio: "none", "clip-path": "url(#domain)" })} href="${dataUrl(map.image)}"/>`);

  // The outline: two straight sides and the arc of the unit circle about (−1/2, 0).
  out.push(`<path d="${domainPath(X, Y, MAIN_W / 0.5)}"${attrs({ fill: "none", stroke: INK, "stroke-width": 0.7, "stroke-linejoin": "round" })}/>`);

  // The 4-letter words, on every connected part of a 4-cylinder set with room for one.
  const K = 4, mw = map.image.width, mh = map.image.height;
  const id = new Float64Array(mw * mh), inside = new Uint8Array(mw * mh);
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const word = map.wordAt(x, y);
    inside[y * mw + x] = word.length >= K ? 1 : 0;
    id[y * mw + x] = word.length >= K ? Number(word.slice(0, K)) : 0;
  }
  const { parts } = connectedParts(coarsen({ width: mw, height: mh, id, inside }, 2));
  const perSample = MAIN_W / parts.width;
  for (const spot of roomiestSpots(parts).values()) {
    if (spot.room * perSample < 7) continue;
    const text = paperWord(map.wordAt(spot.x * 2, spot.y * 2).slice(0, K));
    out.push(label(LEFT + (spot.x + 0.5) * perSample, TOP + (spot.y + 0.5) * perSample + 0.34 * FONT.label, text, { anchor: "middle", halo: STYLE === "ink" }));
  }

  // The windows, and the corners' names.
  WINDOWS.forEach(([x0, y0, x1, y1], k) => {
    out.push(`<rect${attrs({ x: X(x0), y: Y(y1), width: X(x1) - X(x0), height: Y(y0) - Y(y1), fill: "none", stroke: INK, "stroke-width": 0.5 })}/>`);
    out.push(label(X(x1) + 2.5, Y(y1) + 5.5, `\\text{${"ab"[k]}}`, { size: FONT.small }));
  });
  // The corners, as in Fig. 2.
  for (const [x, y] of [[0, 0], [0.5, 0], [0, S]] as const) out.push(`<circle${attrs({ cx: X(x), cy: Y(y), r: 1.4, fill: INK, stroke: PAPER, "stroke-width": 0.5 })}/>`);
  out.push(label(X(0) + 3, Y(S) - 1, "L", { size: FONT.small, fill: INK_SOFT }));
  out.push(label(X(0) - 1, Y(0) + 8, "E", { anchor: "middle", size: FONT.small, fill: INK_SOFT }));
  out.push(label(X(0.5) + 1, Y(0) + 8, "B", { anchor: "middle", size: FONT.small, fill: INK_SOFT }));
}

// ---------------------------------------------------------------- the enlarged windows
WINDOWS.forEach((window, k) => {
  const [x0, y0, x1, y1] = window;
  const height = (ZOOM_W * (y1 - y0)) / (x1 - x0), top = TOP + k * (height + ZOOM_GAP), scale = ZOOM_W / (x1 - x0);
  const X = (x: number) => ZOOM_LEFT + (x - x0) * scale, Y = (y: number) => top + (y1 - y) * scale;
  const map = draw(window, ZOOM_W);
  // Clip to the window and to the domain: inside the unit circle about (−1/2, 0).
  out.push(`<defs><clipPath id="window${k}"><rect${attrs({ x: ZOOM_LEFT, y: top, width: ZOOM_W, height })}/></clipPath>` +
    `<clipPath id="disc${k}"><circle${attrs({ cx: X(-0.5), cy: Y(0), r: scale })}/></clipPath></defs>`);
  out.push(`<g clip-path="url(#window${k})">` +
    `<image${attrs({ x: ZOOM_LEFT, y: top, width: ZOOM_W, height, preserveAspectRatio: "none", "clip-path": `url(#disc${k})` })} href="${dataUrl(map.image)}"/>` +
    `<circle${attrs({ cx: X(-0.5), cy: Y(0), r: scale, fill: "none", stroke: INK, "stroke-width": 0.7 })}/></g>`);
  out.push(`<rect${attrs({ x: ZOOM_LEFT, y: top, width: ZOOM_W, height, fill: "none", stroke: INK, "stroke-width": 0.5 })}/>`);
  out.push(label(ZOOM_LEFT + ZOOM_W - 3, top + 8.5, `\\text{${"ab"[k]}}`, { anchor: "end", size: FONT.label }));
  // The window's corner coordinates, small, under its lower edge.
  out.push(label(ZOOM_LEFT, top + height + 7, `x = ${x0}`, { size: FONT.tiny, fill: INK_SOFT }));
  out.push(label(ZOOM_LEFT + ZOOM_W, top + height + 7, `${x1}`, { anchor: "end", size: FONT.tiny, fill: INK_SOFT }));
  out.push(label(ZOOM_LEFT - 3, top + height, `${y0}`, { anchor: "end", size: FONT.tiny, fill: INK_SOFT }));
  out.push(label(ZOOM_LEFT - 3, top + 5, `y = ${y1}`, { anchor: "end", size: FONT.tiny, fill: INK_SOFT }));
});

// ---------------------------------------------------------------- the key
{
  const zoomH = (k: number) => (ZOOM_W * (WINDOWS[k]![3] - WINDOWS[k]![1])) / (WINDOWS[k]![2] - WINDOWS[k]![0]);
  let y = TOP + zoomH(0) + zoomH(1) + 2 * ZOOM_GAP + 14;
  const x = ZOOM_LEFT;
  out.push(label(x, y, "\\text{words first differ at letter}", { size: FONT.small, fill: INK_SOFT }));
  y += 11;
  const shown = [3, 4, 5, 6, 8, 10, DEPTH], step = ZOOM_W / shown.length;
  shown.forEach((j, i) => {
    const cx = x + (i + 0.5) * step;
    const shade = Math.round(255 - (255 - 26) * lineInk(j));
    out.push(`<line${attrs({ x1: cx - 6, y1: y, x2: cx + 6, y2: y, stroke: `rgb(${shade},${shade},${shade})`, "stroke-width": lineWidth(j), "stroke-linecap": "round" })}/>`);
    out.push(label(cx, y + 9, `${j}`, { anchor: "middle", size: FONT.small, fill: INK_SOFT }));
  });
  if (STYLE === "color") {
    y += 24;
    out.push(label(x, y, `\\text{body in the middle at syzygy ${FILL_AT}}`, { size: FONT.small, fill: INK_SOFT }));
    y += 6;
    [1, 2, 3].forEach((name, i) => {
      const sx = x + i * 30;
      out.push(`<rect${attrs({ x: sx, y, width: 9, height: 9, rx: 1.5, fill: tint(colorOfName(name), 0.52), stroke: PAPER, "stroke-width": 0.3 })}/>`);
      out.push(label(sx + 13, y + 7.3, `${name}`, { size: FONT.small, fill: INK_SOFT }));
    });
  }
}

await writeFigure(`cylinder-map-${STYLE}`, svgDocument(W, H, out.join("\n")));
await done();
