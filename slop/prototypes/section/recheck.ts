// Reproducibility check of a finished survey on this machine and this checkout: rerun a spread of
// its starts with the survey's own code (sectionRun, analyze; same crossings) and compare.
//
//   node slop/prototypes/section/recheck.ts pick <name>               # choose the starts → picks.json
//   node slop/prototypes/section/recheck.ts run <name> --shard=i/n    # rerun every n-th pick (resumable)
//   node slop/prototypes/section/recheck.ts compare <name>            # table and verdict
//
// Picks: the exact H1 and H2 starts, 10 quiet tori (drift ≤ −9), 10 high-drift survivors
// (drift > −5, the resonance zone), 10 escapes (3 short < 200 crossings, 4 middle, 3 long > 3000).
// Output, output/section/recheck-<name>/: picks.json, results.jsonl (one line per rerun start).

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { sectionRun } from "./core.ts";
import { analyze } from "./frequency.ts";

interface Row { id: number; phase: string; x: number; y: number; crossings: number; stopped: string; seconds: number; nuIn: number | null; nuTr: number | null; diffusion: number | null }
const opt = (name: string) => process.argv.find((s) => s.startsWith(`--${name}=`))?.slice(name.length + 3);
const [cmd, name] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!name) { console.log("usage: recheck.ts pick|run|compare <name>"); process.exit(1); }
const src = `output/section/survey/${name}`, out = `output/section/recheck-${name}`;
const lines = (f: string): Row[] => (existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const spread = <T,>(v: T[], k: number): T[] => Array.from({ length: Math.min(k, v.length) }, (_, i) => v[Math.round((i * (v.length - 1)) / Math.max(1, k - 1))]!);

if (cmd === "pick") {
  const old = lines(`${src}/results.jsonl`).sort((a, b) => a.id - b.id);
  const ret = old.filter((r) => r.stopped === "returns"), esc = old.filter((r) => r.stopped === "escape").sort((a, b) => a.crossings - b.crossings || a.id - b.id);
  const byDrift = (v: Row[]) => [...v].sort((a, b) => a.diffusion! - b.diffusion! || a.id - b.id);
  const picks: { kind: string; id: number }[] = [];
  const add = (kind: string, v: Row[]) => { for (const r of v) if (!picks.some((p) => p.id === r.id)) picks.push({ kind, id: r.id }); };
  add("H1", [old.find((r) => r.phase === "ivan-H1")!]);
  add("H2", [old.find((r) => r.phase === "ivan-H2")!]);
  add("torus", spread(ret.filter((r) => r.diffusion! <= -9 && !r.phase.startsWith("ivan")), 10));
  add("resonance", spread(byDrift(ret.filter((r) => r.diffusion! > -5)), 10));
  add("escape-short", spread(esc.filter((r) => r.crossings < 200), 3));
  add("escape-mid", spread(esc.filter((r) => r.crossings >= 200 && r.crossings <= 3000), 4));
  add("escape-long", spread(esc.filter((r) => r.crossings > 3000), 3));
  mkdirSync(out, { recursive: true });
  writeFileSync(`${out}/picks.json`, JSON.stringify(picks));
  console.log(`${picks.length} picks → ${out}/picks.json`);
} else if (cmd === "run") {
  const [i, n] = (opt("shard") ?? "0/1").split("/").map(Number) as [number, number];
  const { crossings } = JSON.parse(readFileSync(`${src}/config.json`, "utf8")) as { crossings: number };
  const old = new Map(lines(`${src}/results.jsonl`).map((r) => [r.id, r]));
  const picks = JSON.parse(readFileSync(`${out}/picks.json`, "utf8")) as { kind: string; id: number }[];
  const done = new Set(lines(`${out}/results.jsonl`).map((r) => r.id));
  for (const [k, p] of picks.entries()) {
    if (k % n !== i || done.has(p.id)) continue;
    const o = old.get(p.id)!;
    const r = sectionRun(o.x, o.y, crossings);
    const s = { id: o.id, phase: o.phase, x: o.x, y: o.y, crossings: r.points.length - 1, stopped: r.stopped, seconds: Math.round(r.seconds * 10) / 10, ...analyze(r.points) };
    appendFileSync(`${out}/results.jsonl`, JSON.stringify(s) + "\n");
  }
} else if (cmd === "compare") {
  const old = new Map(lines(`${src}/results.jsonl`).map((r) => [r.id, r]));
  const now = new Map(lines(`${out}/results.jsonl`).map((r) => [r.id, r]));
  const picks = JSON.parse(readFileSync(`${out}/picks.json`, "utf8")) as { kind: string; id: number }[];
  const e = (v: number | null) => (v === null ? "   —   " : v.toExponential(1).padStart(7));
  const f = (v: number | null) => (v === null ? "   —  " : v.toFixed(2).padStart(6));
  let worstNu = 0, worstDrift = 0, fateChanged = 0, missing = 0;
  console.log("kind          id     x          y          fate old→new        crossings old→new  |ΔνIn|  |ΔνTr|  drift old   new   sec old  new");
  for (const p of picks) {
    const o = old.get(p.id)!, r = now.get(p.id);
    if (!r) { missing++; console.log(`${p.kind.padEnd(13)} ${String(p.id).padStart(5)}  not rerun yet`); continue; }
    const d = (a: number | null, b: number | null) => (a === null || b === null ? (a === b ? null : Infinity) : Math.abs(a - b));
    const dIn = d(o.nuIn, r.nuIn), dTr = d(o.nuTr, r.nuTr), dD = d(o.diffusion, r.diffusion);
    if (o.stopped !== r.stopped) fateChanged++;
    if (o.stopped === "returns") { worstNu = Math.max(worstNu, dIn ?? 0, dTr ?? 0); worstDrift = Math.max(worstDrift, dD ?? 0); }
    console.log(`${p.kind.padEnd(13)} ${String(p.id).padStart(5)}  ${o.x.toFixed(6)}   ${o.y.toFixed(6)}   ${(o.stopped + "→" + r.stopped).padEnd(18)} ${String(o.crossings).padStart(6)}→${String(r.crossings).padEnd(6)}     ${e(dIn)} ${e(dTr)}   ${f(o.diffusion)} ${f(r.diffusion)}   ${String(o.seconds).padStart(5)} ${String(r.seconds).padStart(5)}`);
  }
  console.log(`\nsurvivors: worst |Δν| = ${worstNu.toExponential(2)}, worst |Δdrift| = ${worstDrift.toFixed(2)}; fates changed: ${fateChanged}; not rerun: ${missing}`);
} else { console.log(`unknown command ${cmd}`); process.exit(1); }
