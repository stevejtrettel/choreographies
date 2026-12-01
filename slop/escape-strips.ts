// Escape strips, pilot: the syzygy sequence of every equal-mass wedge start on the 512 grid, up to its escape.
//
// Question: are the early-escape strips seen on the escape-time maps exactly the sets of starts with the same
// syzygy word (sequence of middle bodies) before the escape? Each start is rerun with stage 1's integration
// (slop/escape-sphere.ts classifyShape: switching Levi-Civita at 1e-13 and 1e-14, compared every CHECK_DT,
// same start state), with a syzygy detector on both runs. A run stops when both name the same escaping body,
// when they diverge (> DIVERGE × size), or at T_MAX / MAX_SECONDS. Every syzygy of the 1e-13 run is kept with
// its time and closeness (how near the middle body was to an end); `agree` counts the leading letters on
// which the two runs agree. Labels (which part of the word defines a strip) are chosen afterwards from this.
//
//   node --experimental-strip-types slop/escape-strips.ts [--workers=2] [--step=2]   (step 2: the 512 grid)
//   node --experimental-strip-types slop/escape-strips.ts --zoom=name:c0:r0:size:n [--workers=16]   (see main)
//
// Writes output/escape-strips/pilot-<1024/step>.jsonl (resumable) and pilot.log.

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import { ThreeBodyShape } from "../src/coords/shape.ts";
import { SyzygyDetector, type Syzygy } from "../src/coords/syzygy.ts";
import { brakeState } from "../src/ics/brake.ts";
import { NBodySystem } from "../src/model/nbody.ts";
import { RegularizedStepper } from "../src/regularize/switching.ts";
import { escapedBody, lambertToShape } from "./escape-sphere.ts";
import { inWedge, wedgeNodes, wedgeUV } from "./escape-wedge.ts";

const CHECK_DT = 0.05, DIVERGE = 1e-3, T_MAX = 1000, MAX_STEPS = 2e6, MAX_SECONDS = 30, ENERGY = -1;
const M = [1, 1, 1];

const dist = (q: Float64Array, i: number, j: number) => Math.hypot(q[2 * i]! - q[2 * j]!, q[2 * i + 1]! - q[2 * j + 1]!);
const size = (q: Float64Array) => Math.max(dist(q, 0, 1), dist(q, 0, 2), dist(q, 1, 2));
const outerR = (y: Float64Array, k: number) => {
  const i = (k + 1) % 3, j = (k + 2) % 3;
  return Math.hypot(y[2 * k]! - (y[2 * i]! + y[2 * j]!) / 2, y[2 * k + 1]! - (y[2 * i + 1]! + y[2 * j + 1]!) / 2);
};

export interface StripRec {
  k: number; l: number;
  code: number;            // 0..2 escaping body (both runs agree, before divergence); 3 diverged; 4 disagree; 5 failed; 6 no escape by T_MAX
  t: number; tDiv: number | null; tLast: number | null;
  syz: [number, number, number][];   // 1e-13 run: [t, middle body 1..3, closeness], up to the stop
  agree: number;           // leading letters the two runs share
  ms: number;
}

export function runStart(k: number, l: number): StripRec {
  const [u, v] = wedgeUV(k, l);
  const system = new NBodySystem({ masses: M }), shape = new ThreeBodyShape(M);
  const y0 = new Float64Array(12);
  brakeState(system, shape, lambertToShape(u, v), ENERGY, y0);
  system.toCenterOfMassFrame(y0, y0);
  const L0 = size(y0), t0 = performance.now(), deadline = t0 + 1000 * MAX_SECONDS;
  const runs = [1e-13, 1e-14].map((tol) => {
    const st = new RegularizedStepper(system, { rtol: tol, atol: tol });
    st.reset(0, y0);
    const det = new SyzygyDetector(); det.begin(0, y0);
    return { st, det, syz: [] as Syzygy[], out: new Float64Array(12), body: -1, steps: 0, lastClose: [0, 0, 0] };
  });
  let tDiv: number | null = null, code = 6, t = 0;
  outer: for (t = CHECK_DT; t <= T_MAX + 1e-9; t += CHECK_DT) {
    for (const r of runs) {
      while (r.st.t < t) {
        if (r.st.step() !== "ok" || ++r.steps > MAX_STEPS || ((r.steps & 255) === 0 && performance.now() > deadline)) { code = 5; break outer; }
        r.syz.push(...r.det.scan(r.st));
      }
      r.st.interpolate(t, r.out);
      for (let b = 0; b < 3; b++) if (outerR(r.out, b) < 2 * L0) r.lastClose[b] = t;
      if (r.body < 0) r.body = escapedBody(r.out, M, L0);
    }
    const a = runs[0]!, b = runs[1]!;
    let e = 0;
    for (let i = 0; i < 6; i++) e = Math.max(e, Math.abs(a.out[i]! - b.out[i]!));
    if (e > DIVERGE * size(b.out)) { tDiv = t; code = 3; break; }
    if (a.body >= 0 && b.body >= 0) { code = a.body === b.body ? a.body : 4; break; }
  }
  const P = runs[0]!, Q = runs[1]!;
  let agree = 0;
  while (agree < P.syz.length && agree < Q.syz.length && P.syz[agree]!.middle === Q.syz[agree]!.middle) agree++;
  return {
    k, l, code, t: Math.round(t * 100) / 100, tDiv,
    tLast: code < 3 ? Math.round(P.lastClose[code]! * 100) / 100 : null,
    syz: P.syz.map((z) => [Math.round(z.t * 1000) / 1000, z.middle + 1, Number(z.closeness.toPrecision(3))]),
    agree, ms: Math.round(performance.now() - t0),
  };
}

if (!isMainThread && workerData === "escape-strips") {
  parentPort!.on("message", (nodes: [number, number][] | null) => {
    if (nodes === null) process.exit(0);
    parentPort!.postMessage(nodes.map(([k, l]) => {
      try { return runStart(k, l); }
      catch (err) { console.error(`node ${k},${l}: ${err}`); return { k, l, code: 5, t: 0, tDiv: null, tLast: null, syz: [], agree: 0, ms: 0 }; }
    }));
  });
  parentPort!.postMessage("ready");
}

async function main() {
  const args = process.argv.slice(2), get = (n: string) => args.find((a) => a.startsWith(`--${n}=`))?.split("=")[1];
  const step = Number(get("step") ?? 2), workers = Number(get("workers") ?? 2), BATCH = 25;
  const root = new URL("../output/escape-strips/", import.meta.url);
  mkdirSync(root, { recursive: true });
  // --zoom=name:c0:r0:size:n  an n × n grid over the square of the 1024 map with top-left pixel (c0, r0) (column
  // c = k − 513, row r = 511 − l, as in the escape-time maps) and side `size` pixels; nodes at cell centres.
  const zoom = get("zoom")?.split(":");
  const file = new URL(zoom ? `zoom-${zoom[0]}.jsonl` : `pilot-${1024 / step}.jsonl`, root);
  const log = (msg: string) => { const line = `${new Date().toISOString()}  ${msg}`; console.log(line); appendFileSync(new URL("pilot.log", root), line + "\n"); };
  const done = new Set<string>();
  if (existsSync(file)) for (const line of readFileSync(file, "utf8").split("\n")) { if (!line) continue; try { const r = JSON.parse(line); done.add(`${r.k},${r.l}`); } catch { /* cut line */ } }
  const off = step === 1 ? 0 : 1;
  let nodes = wedgeNodes().filter(([k, l]) => step === 1 || ((k - off) % step === 0 && (l - off) % step === 0));
  if (zoom) {
    const [c0, r0, side, n] = zoom.slice(1).map(Number) as [number, number, number, number];
    nodes = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = 513 + c0 + ((i + 0.5) * side) / n, l = 511 - (r0 + ((j + 0.5) * side) / n);
      if (inWedge(k, l)) nodes.push([k, l]);
    }
  }
  const todo = nodes.filter(([k, l]) => !done.has(`${k},${l}`))
    .map((n, i) => ({ n, key: (i * 2654435761) % 4294967296 })).sort((a, b) => a.key - b.key).map((x) => x.n);
  log(`${zoom ? "zoom " + zoom.join(":") : "grid " + 1024 / step}: ${nodes.length} wedge nodes, ${todo.length} to run on ${workers} workers`);
  let next = 0, n = 0, last = performance.now();
  const t0 = performance.now(), counts = [0, 0, 0, 0, 0, 0, 0];
  await Promise.all(Array.from({ length: workers }, () => new Promise<void>((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: "escape-strips" });
    const feed = () => { if (next >= todo.length) { w.postMessage(null); resolve(); return; } w.postMessage(todo.slice(next, next += BATCH)); };
    w.on("message", (msg: "ready" | StripRec[]) => {
      if (msg !== "ready") {
        appendFileSync(file, msg.map((r) => JSON.stringify(r)).join("\n") + "\n");
        n += msg.length; for (const r of msg) counts[r.code]!++;
        if (performance.now() - last > 300000) {
          last = performance.now(); const rate = n / ((last - t0) / 1000);
          log(`${n}/${todo.length}, ${rate.toFixed(1)}/s, ETA ${((todo.length - n) / rate / 60).toFixed(0)} min; escapes ${counts[0]! + counts[1]! + counts[2]!}, diverged ${counts[3]}`);
        }
      }
      feed();
    });
    w.on("error", reject);
  })));
  log(`done: ${n} starts in ${((performance.now() - t0) / 60000).toFixed(1)} min; escapes ${counts[0]! + counts[1]! + counts[2]!}, diverged ${counts[3]}, disagree ${counts[4]}, failed ${counts[5]}, no escape ${counts[6]}`);
}

if (isMainThread && process.argv[1]?.endsWith("escape-strips.ts")) await main();
