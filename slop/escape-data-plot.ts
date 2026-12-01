// Plot every escape result we have on the free-fall region: the JS horizon test
// (output/escape-horizon/500-1.json) and the Julia double-double checks
// (output/julia-check/results-*.csv). Writes output/plots/escape-data.html.
//
//   node --experimental-strip-types slop/escape-data-plot.ts

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";

const root = new URL("../output/", import.meta.url);

interface Pt { x: number; y: number; src: "js" | "dd"; body: number; trusted: boolean; t: number | null; note: string }
const pts: Pt[] = [];

// JS: switching LC 1e-13 (P) vs Lemaître (Q). Trusted when the escape that settled was detected before P and Q diverged.
const js = JSON.parse(readFileSync(new URL("escape-horizon/500-1.json", root), "utf8")).results as any[];
for (const r of js) {
  const last = r.P.escapes[r.P.escapes.length - 1];
  if (r.P.status === "settled") {
    const trusted = r.tDivPQ === null || last.t < r.tDivPQ;
    pts.push({ x: r.x, y: r.y, src: "js", body: r.P.body, trusted, t: last.t, note: trusted ? "trusted (before the runs diverged)" : `runs diverged at t = ${r.tDivPQ.toFixed(1)}` });
  } else pts.push({ x: r.x, y: r.y, src: "js", body: -1, trusted: false, t: null, note: r.P.status === "failed" ? "failed" : "no settled escape by t = 2000" });
}

// Julia double-double: B (Feagin14 1e-28) vs C (1e-25). Bodies are 1-based there.
for (const file of ["results-starts.csv", "results-close-starts.csv"]) {
  const path = new URL(`julia-check/${file}`, root);
  if (!existsSync(path)) continue;
  const [head, ...lines] = readFileSync(path, "utf8").trim().split("\n");
  const h = head!.split(",");
  for (const l of lines) {
    const r = Object.fromEntries(l.split(",").map((v, i) => [h[i], v]));
    const settled = r.B_status === "settled";
    const trusted = settled && r.C_status === "settled" && r.B_body === r.C_body && (r.tDivBC === "" || +r.B_tDetect < +r.tDivBC);
    pts.push({
      x: +r.x, y: +r.y, src: "dd", body: settled ? +r.B_body - 1 : -1, trusted, t: settled ? +r.B_tDetect : null,
      note: `${r.group}; ` + (trusted ? "trusted" : settled ? (r.tDivBC ? `double-double runs diverged at t = ${r.tDivBC}` : "the two runs disagree") : "no escape by t = 2000"),
    });
  }
}
console.log(`${pts.filter((p) => p.src === "js").length} JS points, ${pts.filter((p) => p.src === "dd").length} double-double points`);

const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Escape data so far</title>
<style>
  :root { --bg: #fcfcfb; --ink: #0b0b0b; --ink2: #52514e; --muted: #898781; --line: #d4d2cb; --gray: #b5b3ad; --m1: #2a78d6; --m2: #eb6834; --m3: #1baf7a; }
  @media (prefers-color-scheme: dark) { :root { --bg: #161615; --ink: #f2f1ee; --ink2: #b9b7b1; --muted: #898781; --line: #3a3936; --gray: #5f5e5a; --m1: #4a90e8; --m2: #f07d4f; --m3: #2fc08b; } }
  body { margin: 0; padding: 24px 16px; background: var(--bg); color: var(--ink); font: 14px/1.45 system-ui, sans-serif; }
  .wrap { max-width: 1100px; margin: 0 auto; display: flex; flex-wrap: wrap; gap: 28px; align-items: flex-start; }
  h1 { font-size: 20px; margin: 0 0 6px; } p { color: var(--ink2); margin: 0 0 12px; max-width: 34em; }
  svg { width: min(560px, 100%); height: auto; display: block; }
  .axis text { fill: var(--muted); font-size: 11px; } .axis line { stroke: var(--line); }
  ul { list-style: none; padding: 0; margin: 8px 0 16px; } li { display: flex; align-items: center; gap: 8px; margin: 5px 0; }
  .ctl label { display: block; margin: 4px 0; color: var(--ink2); }
  #tip { position: fixed; pointer-events: none; background: var(--bg); border: 1px solid var(--line); border-radius: 6px; padding: 6px 8px; font-size: 12px; color: var(--ink); display: none; box-shadow: 0 2px 8px rgba(0,0,0,.15); }
  .n { color: var(--muted); }
</style>
<div class="wrap">
  <svg id="plot" viewBox="0 0 560 900" role="img" aria-label="Free-fall region with start points colored by escaping mass"></svg>
  <div>
    <h1>Escape data so far</h1>
    <p>Each mark is a start (x, y) of mass 3, with mass 1 at (−½, 0) and mass 2 at (½, 0), all at rest. Color = the mass that escapes for good.</p>
    <ul>
      <li><svg width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="5" fill="var(--m1)"/></svg>mass 1 escapes (starts at (−½, 0))</li>
      <li><svg width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="5" fill="var(--m2)"/></svg>mass 2 escapes (starts at (½, 0))</li>
      <li><svg width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="5" fill="var(--m3)"/></svg>mass 3 escapes (starts at (x, y))</li>
      <li><svg width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="4" fill="var(--gray)"/></svg>not trusted (gray)</li>
      <li><svg width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="4" fill="var(--gray)"/></svg><span class="n">filled dot: JS, double precision</span></li>
      <li><svg width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--ink2)" stroke-width="2"/></svg><span class="n">ring: Julia, double-double</span></li>
    </ul>
    <div class="ctl">
      <label><input type="checkbox" id="showJs" checked> JS double precision (<span id="nJs"></span>)</label>
      <label><input type="checkbox" id="showDd" checked> Julia double-double (<span id="nDd"></span>)</label>
      <label><input type="checkbox" id="showGray" checked> show untrusted (gray) points</label>
    </div>
    <p id="stats" class="n"></p>
  </div>
</div>
<div id="tip"></div>
<script>
const PTS = ${JSON.stringify(pts)};
const svg = document.getElementById("plot"), NS = "http://www.w3.org/2000/svg";
const ML = 44, MT = 12, S = 1000, W = 0.5 * S, H = Math.sqrt(3) / 2 * S; // 1 unit = 1000 px in viewBox
svg.setAttribute("viewBox", \`0 0 \${ML + W + 12} \${MT + H + 40}\`);
const X = (x) => ML + x * S, Y = (y) => MT + H - y * S;
const el = (tag, attrs, parent = svg) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.appendChild(e); return e; };
const BODY = ["var(--m1)", "var(--m2)", "var(--m3)"];
// region boundary: x = 0, y = 0, and the arc (x + 1/2)^2 + y^2 = 1
let d = \`M \${X(0)} \${Y(0)} L \${X(0.5)} \${Y(0)}\`;
for (let k = 0; k <= 60; k++) { const a = (k / 60) * (Math.PI / 3); d += \` L \${X(Math.cos(a) - 0.5)} \${Y(Math.sin(a))}\`; }
el("path", { d: d + " Z", fill: "none", stroke: "var(--line)", "stroke-width": 1.5 });
el("circle", { cx: X(0.5), cy: Y(0), r: 0.05 * S, fill: "none", stroke: "var(--line)", "stroke-dasharray": "4 4" });
const ax = el("g", { class: "axis" });
for (let k = 0; k <= 5; k++) { el("line", { x1: X(k / 10), x2: X(k / 10), y1: Y(0), y2: Y(0) + 5 }, ax); el("text", { x: X(k / 10), y: Y(0) + 18, "text-anchor": "middle" }, ax).textContent = (k / 10).toFixed(1); }
for (let k = 0; k <= 8; k++) { el("line", { x1: X(0) - 5, x2: X(0), y1: Y(k / 10), y2: Y(k / 10) }, ax); el("text", { x: X(0) - 8, y: Y(k / 10) + 4, "text-anchor": "end" }, ax).textContent = (k / 10).toFixed(1); }
const gJs = el("g", {}), gDd = el("g", {}), tip = document.getElementById("tip");
for (const p of PTS) {
  const color = p.trusted ? BODY[p.body] : "var(--gray)";
  const m = p.src === "js"
    ? el("circle", { cx: X(p.x), cy: Y(p.y), r: p.trusted ? 5 : 4, fill: color, stroke: "var(--bg)", "stroke-width": 1.5 }, gJs)
    : el("circle", { cx: X(p.x), cy: Y(p.y), r: 8, fill: "none", stroke: color, "stroke-width": 2.5 }, gDd);
  m.dataset.gray = p.trusted ? "0" : "1";
  m.addEventListener("pointerenter", () => {
    tip.style.display = "block";
    tip.innerHTML = \`<b>\${p.src === "js" ? "JS, double" : "Julia, double-double"}</b><br>(x, y) = (\${p.x.toFixed(4)}, \${p.y.toFixed(4)})<br>\` +
      (p.body >= 0 ? \`mass \${p.body + 1} escapes\${p.t !== null ? \`, detected at t = \${p.t.toFixed(1)}\` : ""}<br>\` : "") + p.note;
  });
  m.addEventListener("pointermove", (e) => { tip.style.left = e.clientX + 14 + "px"; tip.style.top = e.clientY + 14 + "px"; });
  m.addEventListener("pointerleave", () => { tip.style.display = "none"; });
}
const js = PTS.filter((p) => p.src === "js"), dd = PTS.filter((p) => p.src === "dd");
document.getElementById("nJs").textContent = js.length + " starts, " + js.filter((p) => p.trusted).length + " trusted";
document.getElementById("nDd").textContent = dd.length + " starts, " + dd.filter((p) => p.trusted).length + " trusted";
document.getElementById("stats").textContent = "The Julia starts were chosen on purpose (grey JS starts, controls, and the closest encounters), so they are not a uniform sample. The dashed circle is the disk around the binary collision at (½, 0) that the syzygy census leaves out.";
const update = () => {
  gJs.style.display = document.getElementById("showJs").checked ? "" : "none";
  gDd.style.display = document.getElementById("showDd").checked ? "" : "none";
  const g = document.getElementById("showGray").checked;
  for (const m of svg.querySelectorAll("[data-gray='1']")) m.style.display = g ? "" : "none";
};
for (const id of ["showJs", "showDd", "showGray"]) document.getElementById(id).addEventListener("change", update);
</script></html>`;
mkdirSync(new URL("plots/", root), { recursive: true });
writeFileSync(new URL("plots/escape-data.html", root), html);
console.log("wrote output/plots/escape-data.html");
