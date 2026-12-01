// Report on the integrator benchmark (slop/julia/bench.jl; docs/plans/escape-wedge.md §6).
//   node slop/bench-report.cjs
const fs = require("fs");
const dir = "output/escape-bench/";
const sample = JSON.parse(fs.readFileSync(dir + "sample.json", "utf8"));
const res = fs.existsSync(dir + "results.jsonl") ? fs.readFileSync(dir + "results.jsonl", "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
const key = (p) => `${p.i},${p.j}`;
const pts = new Map(sample.map((p) => [key(p), p]));
const methods = ["I1", "I2dd", "I3dd", "I2qd", "I3qd"];
const by = {};
for (const r of res) (by[r.method] ??= new Map()).set(key(r), r);
const q = (a, f) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(f * s.length))] : NaN; };
const fmt = (x, d = 1) => Number.isFinite(x) ? x.toFixed(d) : "–";

console.log("method  done  sec/point: median  mean   total CPU-min  ms per time unit (median)  trusted  of old-black (100) rescued  diverged at t (median)  stops");
for (const m of methods) {
  const rs = [...(by[m]?.values() ?? [])];
  if (!rs.length) { console.log(m.padEnd(7), "0"); continue; }
  const sec = rs.map((r) => r.sec), tr = rs.filter((r) => r.code < 3);
  const black = rs.filter((r) => pts.get(key(r)).stratum !== "trusted");
  const resc = black.filter((r) => r.code < 3).length;
  const stops = {}; for (const r of rs) stops[r.stop] = (stops[r.stop] ?? 0) + 1;
  console.log(m.padEnd(7), String(rs.length).padStart(4), fmt(q(sec, 0.5)).padStart(10), fmt(sec.reduce((a, b) => a + b, 0) / rs.length).padStart(7),
    fmt(sec.reduce((a, b) => a + b, 0) / 60).padStart(12), fmt(q(rs.map((r) => r.msPerT), 0.5)).padStart(16),
    String(tr.length).padStart(15), `${resc}/${black.length}`.padStart(16), fmt(q(rs.filter((r) => r.tDiv != null).map((r) => r.tDiv), 0.5)).padStart(22), "  ", JSON.stringify(stops));
}

// By stratum (the old double-double verdict).
console.log("\ntrusted per stratum (old double-double verdict → this method)");
for (const s of ["trusted", "diverged", "failed", "noescape"]) {
  const line = [s.padEnd(9)];
  for (const m of methods) { const rs = [...(by[m]?.values() ?? [])].filter((r) => pts.get(key(r)).stratum === s); line.push(`${m} ${rs.filter((r) => r.code < 3).length}/${rs.length}`); }
  console.log(line.join("   "));
}

// Agreement: every pair of trusted verdicts on the same point, and against the old double-double verdict.
console.log("\nagreement of trusted verdicts (escaping body)");
let bad = 0;
for (const [k, p] of pts) {
  const v = [];
  if (p.dd.code < 3) v.push(["old-dd", p.dd.code]);
  for (const m of methods) { const r = by[m]?.get(k); if (r && r.code < 3) v.push([m, r.code]); }
  const bodies = new Set(v.map((x) => x[1]));
  if (bodies.size > 1) { bad++; console.log(`  DISAGREE at (${k}): ${v.map((x) => x.join("=")).join(", ")}`); }
}
console.log(bad ? `  ${bad} points disagree` : "  all trusted verdicts agree");

// Cost of settling (D3): from escape detection to the end, for trusted runs.
console.log("\ntrusted runs: time from detection to settled (would be saved by stopping at detection)");
for (const m of methods) {
  const rs = [...(by[m]?.values() ?? [])].filter((r) => r.code < 3 && r.tDetect != null);
  if (rs.length) console.log(`  ${m.padEnd(5)} median ${fmt(q(rs.map((r) => r.tEnd - r.tDetect), 0.5))} of median run length ${fmt(q(rs.map((r) => r.tEnd), 0.5))}; returns seen: ${rs.reduce((a, r) => a + r.returns, 0)}`);
}

// Closeness: rescue rate by closest approach, double-double Cartesian vs sides.
console.log("\nold-black points trusted, by closest approach (B run)");
for (const [a, b] of [[0, 1e-7], [1e-7, 1e-5], [1e-5, 1]]) {
  const line = [`rmin ${a.toExponential(0)}–${b.toExponential(0)}`.padEnd(16)];
  for (const m of methods) {
    const rs = [...(by[m]?.values() ?? [])].filter((r) => pts.get(key(r)).stratum !== "trusted" && r.rmin >= a && r.rmin < b);
    line.push(`${m} ${rs.filter((r) => r.code < 3).length}/${rs.length}`);
  }
  console.log(line.join("   "));
}
