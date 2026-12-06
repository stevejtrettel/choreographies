// Reading a refined census's saved files (output/refine/<name>/; layout in
// slop/refine-census.ts). Used by the driver and by the page (slop/refine-map.ts).

import { existsSync, readdirSync, readFileSync } from "node:fs";

export interface Config {
  window: [number, number, number, number];
  h0: number; levels: number; letters: number; exclude: number;
  workers: number; jobSize: number; roundStarts: number; maxSeconds: number; dilateLevels: number;
  energy: number; tMax: number; regularize: boolean;
  /** The doubtful rule (census-core.ts); runs from before it existed used "position". */
  trust?: "position" | "gap";
  /** Level-0 grid: columns and rows. */
  cols0: number; rows0: number;
  created: string;
  /**
   * Where the lattice lives. "anosova" (default): (x, y) of the free-fall region, equal masses.
   * "disc": (u, v) of the escape engine's disk (slop/census-disc.ts), any masses, its start domain.
   */
  chart?: "anosova" | "disc";
  /** With chart "disc": the masses as given (scaled to total 3 when the starts are made). */
  masses?: [number, number, number];
  /** Changes made to a running survey, in words. */
  changes?: string[];
}
export interface Line { I: number; J: number; k: number; w: string; r: number; t: number; v?: [number, number]; e?: string }
export type Point = [number, number, number]; // I, J, level
export interface Job { id: number; points: Point[] }
export interface Plan { cells: Point[]; jobs: Job[]; priorities?: [number, number] }

export const ROOT = new URL("../output/refine/", import.meta.url);
export const dirOf = (name: string) => new URL(`${name}/`, ROOT);
export const roundDir = (name: string, n: number) => new URL(`rounds/${n}/`, dirOf(name));
/** Round numbers with a plan, in order. */
export function rounds(name: string): number[] {
  const dir = new URL("rounds/", dirOf(name));
  if (!existsSync(dir)) return [];
  return readdirSync(dir).map(Number).filter((n) => Number.isInteger(n) && existsSync(new URL("plan.json", roundDir(name, n)))).sort((a, b) => a - b);
}
export const readPlan = (name: string, n: number) => JSON.parse(readFileSync(new URL("plan.json", roundDir(name, n)), "utf8")) as Plan;

/** A job file listed in `dir`. A running job may finish between the listing and
 *  the read, renaming x.jsonl.part to x.jsonl: then read the finished file. */
export function readJobFile(dir: URL, f: string): string {
  try { return readFileSync(new URL(f, dir), "utf8"); } catch (e) {
    if (f.endsWith(".part") && (e as NodeJS.ErrnoException).code === "ENOENT") return readFileSync(new URL(f.slice(0, -5), dir), "utf8");
    throw e;
  }
}

/** All saved lines of a round (finished and partial jobs). */
export function readRound(name: string, n: number): Line[] {
  const dir = roundDir(name, n), out: Line[] = [];
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".jsonl") && !f.endsWith(".jsonl.part")) continue;
    for (const l of readJobFile(dir, f).split("\n")) {
      if (l.trim() === "") continue;
      try { out.push(JSON.parse(l) as Line); } catch { /* cut off by a crash */ }
    }
  }
  return out;
}

/** Every saved start of a run, coarsest level first. */
export function readAll(name: string): Line[] {
  return rounds(name).flatMap((n) => readRound(name, n)).sort((a, b) => a.k - b.k);
}

