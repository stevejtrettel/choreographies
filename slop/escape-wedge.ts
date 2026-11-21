// Escape map of the equal-mass fundamental domain at 1024 (docs/plans/escape-wedge.md).
// Stage 1: the cheap double-precision pass (escape-sphere.ts's classifyShape, unchanged).
//
// Grid: node (k, l), k, l = 1 … 1023, at u = √2 (k/512 − 1), v = √2 (l/512 − 1) on the
// Lambert equal-area disk of radius √2. Odd (k, l) are exactly the old 512 grid nodes
// (i, j) = ((k − 1)/2, (l − 1)/2) of escape-sphere.ts, whose stage-1 records are reused.
// Wedge: azimuth θ = atan2(v, u) in [−60°, 0°] (Lagrange point at the centre, collision
// at −60° on the rim, Euler point at 0°), strictly inside the disk, row l = 512 (v = 0,
// a mirror line) dropped.
//
//   node --experimental-strip-types slop/escape-wedge.ts [--workers=12]     resumable
//   node --experimental-strip-types slop/escape-wedge.ts --count
//
// Writes output/escape-wedge/stage1.jsonl: one record per wedge node, {k, l, src: "old"|"new", ...Record1}.

import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import { classifyShape, FAILED, lambertToShape, type Record1 } from "./escape-sphere.ts";

export const NW = 1024;
export const wedgeUV = (k: number, l: number): [number, number] => [Math.SQRT2 * (k / (NW / 2) - 1), Math.SQRT2 * (l / (NW / 2) - 1)];
export function inWedge(k: number, l: number): boolean {
  if (l === NW / 2) return false;
  const [u, v] = wedgeUV(k, l);
  if (u * u + v * v >= 2 * (1 - 1e-9)) return false;
  return v < 0 && u > 0 && -v <= Math.sqrt(3) * u;
}
export function wedgeNodes(): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 1; k < NW; k++) for (let l = 1; l < NW / 2; l++) if (inWedge(k, l)) out.push([k, l]);
  return out;
}

type Rec = Record1 & { k: number; l: number; src: "old" | "new" };

if (!isMainThread && workerData === "escape-wedge") {
  parentPort!.on("message", (nodes: [number, number][] | null) => {
    if (nodes === null) process.exit(0);
    const out: Rec[] = [];
    for (const [k, l] of nodes) {
      const [u, v] = wedgeUV(k, l);
      let r: Record1;
      try { r = classifyShape([1, 1, 1], lambertToShape(u, v), k, l); }
      catch (err) { r = { i: k, j: l, code: FAILED, t: 0, tDiv: null, bodyP: -1, rmin: NaN, steps: 0, ms: 0, dH: NaN }; console.error(`node ${k},${l}: ${err}`); }
      const { i: _i, j: _j, ...rest } = r;
      out.push({ k, l, src: "new", ...rest } as Rec);
    }
    parentPort!.postMessage(out);
  });
  parentPort!.postMessage("ready");
}

async function main() {
  const args = process.argv.slice(2), get = (n: string) => args.find((a) => a.startsWith(`--${n}=`))?.split("=")[1];
  const nodes = wedgeNodes();
  const old = nodes.filter(([k, l]) => k % 2 === 1 && l % 2 === 1);
  if (args.includes("--count")) { console.log(`wedge nodes ${nodes.length}: old ${old.length}, new ${nodes.length - old.length}`); return; }
  const root = new URL("../output/escape-wedge/", import.meta.url);
  mkdirSync(root, { recursive: true });
  const file = new URL("stage1.jsonl", root);
  const log = (msg: string) => { const line = `${new Date().toISOString()}  ${msg}`; console.log(line); appendFileSync(new URL("stage1.log", root), line + "\n"); };
  const done = new Set<string>();
  if (existsSync(file)) for (const line of readFileSync(file, "utf8").split("\n")) { if (!line) continue; try { const r = JSON.parse(line); done.add(`${r.k},${r.l}`); } catch { /* cut line */ } }

  // Old 512 nodes: copy their stage-1 records (all levels of output/escape-maps/1-1-1/stage1).
  const oldDir = new URL("../output/escape-maps/1-1-1/stage1/", import.meta.url);
  const oldRec = new Map<string, Record1>();
  for (const f of readdirSync(oldDir)) for (const line of readFileSync(new URL(f, oldDir), "utf8").split("\n")) {
    if (!line) continue; try { const r = JSON.parse(line) as Record1; oldRec.set(`${r.i},${r.j}`, r); } catch { /* skip */ }
  }
  const copied: string[] = []; let missing = 0;
  for (const [k, l] of old) {
    if (done.has(`${k},${l}`)) continue;
    const r = oldRec.get(`${(k - 1) / 2},${(l - 1) / 2}`);
    if (!r) { missing++; continue; }
    const { i: _i, j: _j, ...rest } = r;
    copied.push(JSON.stringify({ k, l, src: "old", ...rest })); done.add(`${k},${l}`);
  }
  if (copied.length) appendFileSync(file, copied.join("\n") + "\n");
  log(`old 512 nodes in the wedge: ${old.length}, copied now ${copied.length}, missing ${missing}`);

  // New nodes, interleaved so progress is spread over the wedge.
  const todo = nodes.filter(([k, l]) => !done.has(`${k},${l}`))
    .map((n, i) => ({ n, key: (i * 2654435761) % 4294967296 })).sort((a, b) => a.key - b.key).map((x) => x.n);
  const workers = Number(get("workers") ?? 12), BATCH = 50;
  log(`new nodes to run: ${todo.length} on ${workers} workers`);
  let next = 0, n = 0, last = performance.now();
  const t0 = performance.now(), counts = [0, 0, 0, 0, 0, 0, 0];
  await Promise.all(Array.from({ length: workers }, () => new Promise<void>((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: "escape-wedge" });
    const feed = () => { if (next >= todo.length) { w.postMessage(null); resolve(); return; } w.postMessage(todo.slice(next, next += BATCH)); };
    w.on("message", (msg: "ready" | Rec[]) => {
      if (msg !== "ready") {
        appendFileSync(file, msg.map((r) => JSON.stringify(r)).join("\n") + "\n");
        n += msg.length; for (const r of msg) counts[r.code]!++;
        if (performance.now() - last > 60000) {
          last = performance.now(); const rate = n / ((last - t0) / 1000);
          log(`${n}/${todo.length}, ${rate.toFixed(0)}/s, ETA ${((todo.length - n) / rate / 60).toFixed(0)} min; trusted ${counts[0]! + counts[1]! + counts[2]!}, diverged ${counts[3]}, disagree ${counts[4]}, failed ${counts[5]}, no escape ${counts[6]}`);
        }
      }
      feed();
    });
    w.on("error", reject);
  })));
  log(`done: ${n} new nodes in ${((performance.now() - t0) / 60000).toFixed(1)} min; trusted ${counts[0]! + counts[1]! + counts[2]!}, diverged ${counts[3]}, disagree ${counts[4]}, failed ${counts[5]}, no escape ${counts[6]}`);
}

if (isMainThread && process.argv[1]?.endsWith("escape-wedge.ts")) await main();
