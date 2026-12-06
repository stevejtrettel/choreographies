// Cylinder sets for unequal masses (a full page for the paper's §Unequal masses): one row per
// mass ratio, one column per k, on the same disc of triangle shapes as the §Syzygies figure (B13
// at the top, L at the centre, the rim colored by the body in the middle). Pastel map coloring
// with no meaning, as in the cylinder-set figure: in each row the largest part of every set
// keeps its color into the next k.
//
// The bodies are named by mass: 1 the lightest, 3 the second lightest, 2 the heaviest (so blue is
// the lightest, green the second, orange the heaviest, as everywhere in the paper). A point of the
// disc is a triangle with its bodies so named; its word is read from the census (equal masses) or
// from the refinement run at those masses (output/refine/<run>/, not in git), through that run's
// own disc (slop/census-disc.ts).
//
// Every disc is the mass-weighted shape sphere at its row's masses, seen from above L: --proj=ortho
// (orthographic) or --proj=area (Lambert equal-area), turned so B13 is at the top and B12 to its right.
//
//   node --max-old-space-size=12000 figures/mass-cylinders.ts [--proj=ortho|area] [--k=2,4,8] [--runs=disc-1121,disc-112,disc-221,disc-124]

import { readFileSync } from "node:fs";

import { readAll } from "../slop/refine-store.ts";
import { Census } from "./lib/census.ts";
import { done, writeFigure } from "./lib/render.ts";
import { massDisc, namesByMass } from "./lib/mass-disc.ts";
import { censusAtShape, drawDisc, drawDiscWith } from "./lib/shape-disc.ts";
import { FONT, INK, PAPER_NAME, TEXT_WIDTH } from "./lib/style.ts";
import { label, svgDocument } from "./lib/svg.ts";
import { RENAMINGS, type Sample } from "./lib/word-map.ts";

const args = process.argv.slice(2);
const option = (name: string, fallback: string) => args.find((s) => s.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const KS = option("k", "2,4,8").split(",").map(Number);
const PROJ = option("proj", "area");
const RUNS = option("runs", "disc-1121,disc-112,disc-221,disc-124").split(",");
const PASTELS = [[246, 226, 179], [214, 200, 232], [244, 201, 207], [196, 222, 226], [231, 222, 205], [225, 236, 196]] as const;

// Layout, in points.
const LEFT = 14, GAP = 10, TOP = 14, ROW_GAP = 10;
const D = Math.min(92, (TEXT_WIDTH - LEFT - (KS.length - 1) * GAP) / KS.length);
const x0 = LEFT + (TEXT_WIDTH - LEFT - (KS.length * D + (KS.length - 1) * GAP)) / 2;

/** A refinement run as a census: its words on a fine grid of its own disc (u, v), u² + v² < 2. */
function runCensus(run: string): { census: Census; masses: number[] } {
  const c = JSON.parse(readFileSync(new URL(`../output/refine/${run}/config.json`, import.meta.url), "utf8"));
  const hK = c.h0 / 2 ** c.levels, half = c.masses[0] === c.masses[1], R = Math.SQRT2, G = 3000;
  const words: string[] = [], index = new Map<string, number>(), at = new Int32Array(G * G).fill(-1);
  const id = (w: string) => { let k = index.get(w); if (k === undefined) { k = words.length; words.push(w); index.set(w, k); } return k; };
  const swap = (w: string) => [...w].map((ch) => (ch === "1" ? "2" : ch === "2" ? "1" : ch)).join("");
  const cell = (t: number) => Math.min(G - 1, Math.max(0, Math.floor(((t + R) / (2 * R)) * G)));
  const paint = (u: number, v: number, h: number, k: number) => {
    const i0 = cell(u - h / 2), i1 = Math.max(i0, cell(u + h / 2) - 1), j0 = cell(v - h / 2), j1 = Math.max(j0, cell(v + h / 2) - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) at[j * G + i] = k;
  };
  // Coarse levels first, so finer starts paint over them.
  for (const l of readAll(run).sort((a, b) => a.k - b.k)) {
    const u = c.window[0] + l.I * hK, v = c.window[1] + l.J * hK, h = c.h0 / 2 ** l.k;
    paint(u, v, h, id(l.w));
    if (half) paint(u, -v, h, id(swap(l.w)));
  }
  const census = {
    words,
    wordIndex: (u: number, v: number) => (u * u + v * v < 2 ? at[cell(v) * G + cell(u)]! : -1),
  } as unknown as Census;
  return { census, masses: c.masses };
}

/** A run's word at a shape s of its own mass-weighted sphere: its engine disc (U, V), renamed to the paper's bodies. */
const runWord = (masses: number[]) => {
  const renaming = RENAMINGS.indexOf(namesByMass(masses).join("") as (typeof RENAMINGS)[number]);
  return (s: [number, number, number]): Sample => {
    const root = Math.sqrt(1 + Math.abs(s[2])); // the mirror image has the same word
    return { x: (Math.SQRT2 * s[0]) / root, y: (Math.SQRT2 * s[1]) / root, renaming };
  };
};

const census = new Census();
const out: string[] = [];
const rowTop = (r: number) => TOP + r * (D + ROW_GAP);
KS.forEach((K, c) => out.push(label(x0 + c * (D + GAP) + D / 2, TOP - 4, `k = ${K}`, { anchor: "middle", size: FONT.label })));
type Draw = (o: Parameters<typeof drawDisc>[1]) => string[];
const rows: { masses: number[]; draw: Draw; rim: (l: number, t: number, d: number) => string[] }[] = [
  (() => {
    const { sampler, rim } = massDisc([1, 1, 1], [...PAPER_NAME], censusAtShape, PROJ as "ortho" | "area");
    return { masses: [1, 1, 1], draw: (o: Parameters<typeof drawDisc>[1]) => drawDiscWith(census, o, sampler, true), rim };
  })(),
  ...RUNS.map((run) => {
    const { census: rc, masses } = runCensus(run), { sampler, rim } = massDisc(masses, namesByMass(masses), runWord(masses), PROJ as "ortho" | "area");
    return { masses, draw: (o: Parameters<typeof drawDisc>[1]) => drawDiscWith(rc, o, sampler), rim };
  }),
];
rows.forEach(({ masses, draw, rim }, r) => {
  const top = rowTop(r);
  let previous: { depth: number; colors: Map<string, number> } | null = null;
  KS.forEach((K, c) => {
    const left = x0 + c * (D + GAP);
    out.push(...draw({
      left, top, diameter: D, depth: K, fill: () => null,
      mapColors: PASTELS, balanceColors: true,
      inheritWordColors: previous, onWordColors: (colors) => { previous = { depth: K, colors }; },
      labelLetters: K <= 2 ? K : 0, labelSize: FONT.small, labelEvery: true,
      // Borders thin with the letter, and the deeper the picture the thinner they start.
      lineWidth: (j: number) => Math.max(0.08, (K <= 2 ? 0.9 : K <= 4 ? 0.6 : 0.4) * 0.72 ** (j - 1)),
    }));
    out.push(...rim(left, top, D));
  });
  // The masses, lightest to heaviest.
  // The masses, lightest to heaviest, set upright beside the row, reading upward.
  const lx = x0 - 8, ly = top + D / 2;
  out.push(`<g transform="rotate(-90 ${lx} ${ly})">${label(lx, ly, [...masses].sort((a, b) => a - b).join(" : "), { anchor: "middle", size: FONT.small, fill: INK })}</g>`);
});

await writeFigure(`mass-cylinders-${PROJ}`, svgDocument(TEXT_WIDTH, rowTop(rows.length) + 2, out.join("\n")));
await done();
