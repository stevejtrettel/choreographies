// Live progress of the island survey's runs, on one machine (the Mac), for runs on any machine.
//
//   node slop/prototypes/section/progress.ts [--port=8765]
//
// Then open http://localhost:8765/ here, and give each run `--report=http://<this machine>:8765`
// (the addresses are printed at start). The page shows, per survey and per machine, how far it is,
// its speed and the time left, and draws the island as it fills in, colored by drift like the figure
// (figures/kam-island.ts --drift), finer passes painted over the coarser ones of the same box.
//
// Where the data comes from:
//   - reports: POST /report from survey.ts runs (see `reporter` there), and
//   - this machine's own render folders, output/section/survey/*/ (read again every 30 s), so runs
//     here need no --report, and a folder copied here from another machine shows up too.
// Reports are kept in output/section/progress/<name>.jsonl and read back when the server restarts.
// That is a copy for display only: each machine's results.jsonl is the record, and merge builds the
// final data. The server listens on the local network (so the other machines can report) and
// accepts nothing but reports; it has no login.

import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { networkInterfaces } from "node:os";
import { DRIFT_RAMP, DRIFT_RANGE, ESCAPED } from "../../../figures/lib/style.ts";
import { makeRenderStarts, type Render } from "./render.ts";

const opt = (name: string) => process.argv.find((s) => s.startsWith(`--${name}=`))?.slice(name.length + 3);
const PORT = Number(opt("port") ?? 8765);
const SURVEYS = new URL("../../../output/section/survey/", import.meta.url).pathname;
const LOG = new URL("../../../output/section/progress/", import.meta.url).pathname;
const PAGE = new URL("./progress.html", import.meta.url).pathname;

interface Machine { host: string; shard: string; shardTotal: number; shardDone: number; workers: number; running: boolean; last: number; history: [number, number][] }
interface Survey {
  name: string; render: Render | null; total: number;
  i: Int32Array; j: Int32Array; // lattice indices by id (render surveys)
  outcome: Uint8Array; drift: Float32Array; // by id: 0 not yet, 1 bound, 2 escape, 3 other; NaN if none
  order: number[]; // ids in the order they arrived, for the page's incremental reads
  machines: Map<string, Machine>;
}
const surveys = new Map<string, Survey>();

function survey(name: string, render: Render | null, total: number): Survey {
  let s = surveys.get(name);
  if (s) {
    if (JSON.stringify(s.render) !== JSON.stringify(render) || s.total !== total) throw new Error(`${name}: not the same survey as before (render or size differ)`);
    return s;
  }
  const starts = render ? makeRenderStarts(render) : [];
  if (render && starts.length !== total) throw new Error(`${name}: ${total} starts reported, the render has ${starts.length}`);
  s = {
    name, render, total, i: Int32Array.from(starts, (t) => t.i!), j: Int32Array.from(starts, (t) => t.j!),
    outcome: new Uint8Array(total), drift: new Float32Array(total).fill(NaN), order: [], machines: new Map(),
  };
  surveys.set(name, s);
  return s;
}

function add(s: Survey, id: number, drift: number | null, outcome: number): void {
  if (!(Number.isInteger(id) && id >= 0 && id < s.total) || s.outcome[id]) return;
  s.outcome[id] = outcome === 1 || outcome === 2 ? outcome : 3;
  s.drift[id] = drift ?? NaN;
  s.order.push(id);
}

interface Report { name: string; host: string; render: Render | null; total: number; shard: string; shardTotal: number; shardDone: number; workers: number; running: boolean; points: [number, number | null, number][] }

function apply(r: Report, at: number): void {
  const s = survey(r.name, r.render, r.total);
  for (const [id, d, o] of r.points) add(s, id, d, o);
  const m = s.machines.get(r.host) ?? { host: r.host, shard: r.shard, shardTotal: r.shardTotal, shardDone: 0, workers: r.workers, running: true, last: 0, history: [] };
  Object.assign(m, { shard: r.shard, shardTotal: r.shardTotal, shardDone: r.shardDone, workers: r.workers, running: r.running, last: at });
  m.history.push([at, r.shardDone]);
  while (m.history.length > 2 && m.history[0]![0] < at - 30 * 60e3) m.history.shift();
  s.machines.set(r.host, m);
}

/** Starts per second over the last ~15 minutes of reports. */
function rate(m: Machine): number | null {
  const h = m.history, last = h[h.length - 1];
  const first = h.find(([t]) => t >= last![0] - 15 * 60e3) ?? h[0];
  if (!last || !first || last[0] - first[0] < 20e3) return null;
  return (last[1] - first[1]) / ((last[0] - first[0]) / 1000);
}

// ---- this machine's render folders (read again every 30 s, from where the last read stopped)
const seen = new Map<string, { ino: number; offset: number; rest: string }>();
function scanFolders(): void {
  if (!existsSync(SURVEYS)) return;
  for (const name of readdirSync(SURVEYS)) {
    const dir = `${SURVEYS}${name}`, file = `${dir}/results.jsonl`;
    if (!existsSync(`${dir}/config.json`) || !existsSync(file)) continue;
    try {
      const config = JSON.parse(readFileSync(`${dir}/config.json`, "utf8")) as { render?: Render };
      if (!config.render) continue;
      const s = survey(name, config.render, makeRenderStarts(config.render).length);
      const st = statSync(file);
      let f = seen.get(file);
      if (!f || f.ino !== st.ino || st.size < f.offset) f = { ino: st.ino, offset: 0, rest: "" }; // new, or rewritten by merge
      if (st.size > f.offset) {
        const buf = Buffer.alloc(st.size - f.offset), fd = openSync(file, "r");
        readSync(fd, buf, 0, buf.length, f.offset);
        closeSync(fd);
        const lines = (f.rest + buf.toString("utf8")).split("\n");
        f.rest = lines.pop()!;
        for (const l of lines) if (l) {
          const r = JSON.parse(l) as { id: number; diffusion: number | null; stopped: string };
          add(s, r.id, r.diffusion, r.stopped === "returns" ? 1 : r.stopped === "escape" ? 2 : 3);
        }
        f.offset = st.size;
      }
      seen.set(file, f);
    } catch (e) { console.log(`${name}: skipped (${(e as Error).message})`); }
  }
}

// ---- the copy of the reports
mkdirSync(LOG, { recursive: true });
for (const f of readdirSync(LOG).filter((f) => f.endsWith(".jsonl"))) {
  let n = 0;
  for (const l of readFileSync(`${LOG}${f}`, "utf8").split("\n")) if (l) { try { const { at, ...r } = JSON.parse(l); apply(r as Report, at); n++; } catch { /* a torn last line */ } }
  console.log(`read back ${n} reports from ${f}`);
}
scanFolders();
setInterval(scanFolders, 30e3);

// ---- the server
const json = (res: ServerResponse, code: number, body: unknown) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };

async function body(req: IncomingMessage): Promise<string> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) { size += (c as Buffer).length; if (size > 50e6) throw new Error("too large"); chunks.push(c as Buffer); }
  return Buffer.concat(chunks).toString("utf8");
}

function valid(r: Report): boolean {
  const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
  return typeof r.name === "string" && /^[\w.-]{1,80}$/.test(r.name) && typeof r.host === "string" && r.host.length <= 100 && typeof r.shard === "string" && r.shard.length <= 100
    && num(r.total) && num(r.shardTotal) && num(r.shardDone) && num(r.workers) && typeof r.running === "boolean" && Array.isArray(r.points)
    && r.points.every((p) => Array.isArray(p) && num(p[0]) && (p[1] === null || num(p[1])) && num(p[2]))
    && (r.render === null || (typeof r.render === "object" && Array.isArray(r.render.box) && r.render.box.length === 4 && r.render.box.every(num) && num(r.render.h) && num(r.render.pass) && r.render.pass >= 1 && r.render.pass <= 6));
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://x");
    if (req.method === "POST" && url.pathname === "/report") {
      let r: Report;
      try { r = JSON.parse(await body(req)) as Report; } catch { return json(res, 400, { error: "not JSON" }); }
      if (!valid(r)) return json(res, 400, { error: "not a report" });
      const at = Date.now();
      try { apply(r, at); } catch (e) { return json(res, 409, { error: (e as Error).message }); }
      appendFileSync(`${LOG}${r.name}.jsonl`, JSON.stringify({ at, ...r }) + "\n");
      return json(res, 200, { ok: true });
    }
    if (req.method !== "GET") return json(res, 405, { error: "GET or POST /report" });
    if (url.pathname === "/") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(readFileSync(PAGE)); }
    if (url.pathname === "/state") {
      const now = Date.now();
      return json(res, 200, {
        now, ramp: DRIFT_RAMP, range: DRIFT_RANGE, escaped: ESCAPED,
        surveys: [...surveys.values()].map((s) => ({
          name: s.name, render: s.render, total: s.total, done: s.order.length,
          machines: [...s.machines.values()].map((m) => ({ host: m.host, shard: m.shard, shardTotal: m.shardTotal, shardDone: m.shardDone, workers: m.workers, running: m.running, ago: now - m.last, rate: rate(m) })),
        })),
      });
    }
    if (url.pathname === "/points") {
      const s = surveys.get(url.searchParams.get("name") ?? "");
      if (!s) return json(res, 404, { error: "no such survey" });
      const since = Math.max(0, Number(url.searchParams.get("since") ?? 0)), ids = s.order.slice(since, since + 200000);
      // flat: i, j, outcome, drift×100 (rounded; null if none) per point
      const p: (number | null)[] = [];
      for (const id of ids) { const d = s.drift[id]!; p.push(s.i[id]!, s.j[id]!, s.outcome[id]!, Number.isNaN(d) ? null : Math.round(d * 100)); }
      return json(res, 200, { next: since + ids.length, p });
    }
    json(res, 404, { error: "not found" });
  } catch (e) { json(res, 500, { error: (e as Error).message }); }
}).listen(PORT, "0.0.0.0", () => {
  const lan = Object.values(networkInterfaces()).flat().filter((a) => a && a.family === "IPv4" && !a.internal).map((a) => a!.address);
  console.log(`progress page: http://localhost:${PORT}/`);
  console.log(`runs on other machines: --report=${lan.map((a) => `http://${a}:${PORT}`).join(" or ") || `http://<this machine>:${PORT}`}`);
});
