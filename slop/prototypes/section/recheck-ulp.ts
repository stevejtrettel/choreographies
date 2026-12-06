// Sensitivity to rounding: rerun one survey start with x moved by k units in the last place.
//   node slop/prototypes/section/recheck-ulp.ts <name> <id> <k>   → appends to output/section/recheck-<name>/ulp.jsonl
import { appendFileSync, readFileSync } from "node:fs";
import { sectionRun } from "./core.ts";
import { analyze } from "./frequency.ts";
const [name, id, k] = process.argv.slice(2);
const o = readFileSync(`output/section/survey/${name}/results.jsonl`, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).find((r) => r.id === Number(id));
const { crossings } = JSON.parse(readFileSync(`output/section/survey/${name}/config.json`, "utf8"));
const f = new Float64Array([o.x]), u = new BigInt64Array(f.buffer); u[0]! += BigInt(k!);
const r = sectionRun(f[0]!, o.y, crossings);
appendFileSync(`output/section/recheck-${name}/ulp.jsonl`, JSON.stringify({ id: o.id, ulps: Number(k), x: f[0], y: o.y, crossings: r.points.length - 1, stopped: r.stopped, seconds: Math.round(r.seconds * 10) / 10, ...analyze(r.points) }) + "\n");
