// Our survivors vs Simó's fig. 2 (the main zone of stability), on his exact axes (NOTES.md §4).
// Run: node slop/prototypes/eight-section/compare-simo.ts [run=eight]
// Needs pdftoppm (poppler) and ~/Downloads/Simo_Eight.pdf. Writes output/eight-section/compare-simo.png:
//   left: Simó's fig. 2 (page 212, scanned at 300 dpi) · middle: our starts that survive all
//   30 000 passages, same frame · right: overlay (black both, blue Simó only, orange ours only).
// His frame, measured from the scan's frame lines and ticks: pixels x 562–1730 ↔ ẋ3 0.35–1.45,
// y 343–1145 ↔ ẏ3 1.4–1.0.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { encodePng } from "../../png.ts";

const run = process.argv[2] ?? "eight";
const out = new URL("../../../output/eight-section/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const pgm = `${out}simo-p212-04.pgm`;
if (!existsSync(pgm)) execFileSync("pdftoppm", ["-f", "4", "-l", "4", "-r", "300", "-gray", `${homedir()}/Downloads/Simo_Eight.pdf`, `${out}simo-p212`]);

// The scan.
const b = readFileSync(pgm);
let i = 0;
const head: string[] = [];
while (head.length < 4) { let s = ""; while (b[i] !== 10 && b[i] !== 32) s += String.fromCharCode(b[i++]!); i++; if (s) head.push(s); }
const PW = Number(head[1]), page = b.subarray(i);
const FX0 = 562, FX1 = 1730, FY0 = 343, FY1 = 1145; // frame lines
const X0 = 0.35, X1 = 1.45, Y0 = 1.0, Y1 = 1.4;
const padL = 90, pad = 50, PANEL_W = FX1 - FX0 + 1 + padL + pad, PANEL_H = FY1 - FY0 + 1 + 2 * pad;

// Our results: survive = all passages. Look up by the 0.0025 lattice, falling back to the 0.005 grid.
interface R { x: number; y: number; stopped: string; phase: string }
const res: R[] = readFileSync(`${out}survey/${run}/results.jsonl`, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const key = (x: number, y: number) => `${Math.round(x / 0.0025)},${Math.round(y / 0.0025)}`;
const at = new Map<string, boolean>();
for (const r of res) if (r.phase === "grid" || r.phase === "fine") at.set(key(r.x, r.y), r.stopped === "returns");
const fineDone = res.filter((r) => r.phase === "fine").length;
function ours(x: number, y: number): boolean | null {
  const f = at.get(key(x, y));
  if (f !== undefined) return f;
  return at.get(key(Math.round(x / 0.005) * 0.005, Math.round(y / 0.005) * 0.005)) ?? null;
}

const W = 3 * PANEL_W, H = PANEL_H, rgb = new Uint8Array(W * H * 3).fill(255);
const set = (px: number, py: number, c: number[]) => rgb.set(c, 3 * (py * W + px));
for (let py = 0; py < PANEL_H; py++) for (let px = 0; px < PANEL_W; px++) {
  const sx = FX0 - padL + px, sy = FY0 - pad + py; // scan pixel
  const g = page[sy * PW + sx]!;
  set(px, py, [g, g, g]); // left: the scan itself (frame, ticks, labels)
  const inside = sx > FX0 + 1 && sx < FX1 - 1 && sy > FY0 + 1 && sy < FY1 - 1;
  if (!inside) { const c = g < 128 ? [0, 0, 0] : [255, 255, 255]; set(PANEL_W + px, py, c); set(2 * PANEL_W + px, py, c); continue; }
  const x = X0 + ((sx - FX0) / (FX1 - FX0)) * (X1 - X0), y = Y1 - ((sy - FY0) / (FY1 - FY0)) * (Y1 - Y0);
  const o = ours(x, y), s = g < 128;
  set(PANEL_W + px, py, o === null ? [235, 235, 235] : o ? [0, 0, 0] : [255, 255, 255]);
  set(2 * PANEL_W + px, py, o && s ? [0, 0, 0] : s ? [40, 110, 220] : o ? [240, 140, 20] : o === null ? [235, 235, 235] : [255, 255, 255]);
}
for (const k of [1, 2]) for (let py = 0; py < H; py++) set(k * PANEL_W, py, [150, 150, 150]);
writeFileSync(`${out}compare-simo.png`, encodePng(W, H, rgb));

// Agreement inside the frame, counted on our starts (each start vs the scan pixel at its point).
let both = 0, onlyS = 0, onlyO = 0, neither = 0;
for (const r of res) {
  if ((r.phase !== "grid" && r.phase !== "fine") || r.y < Y0 || r.y > Y1) continue;
  const sx = Math.round(FX0 + ((r.x - X0) / (X1 - X0)) * (FX1 - FX0)), sy = Math.round(FY0 + ((Y1 - r.y) / (Y1 - Y0)) * (FY1 - FY0));
  if (sx <= FX0 + 1 || sx >= FX1 - 1 || sy <= FY0 + 1 || sy >= FY1 - 1) continue;
  const s = page[sy * PW + sx]! < 128, o = r.stopped === "returns";
  if (s && o) both++; else if (s) onlyS++; else if (o) onlyO++; else neither++;
}
console.log(`wrote ${out}compare-simo.png (${W}×${H}); fine phase ${fineDone}/66320 done (grey = not yet computed)`);
console.log(`starts in his frame: both survive ${both}, only Simó ${onlyS}, only ours ${onlyO}, neither ${neither}`);
