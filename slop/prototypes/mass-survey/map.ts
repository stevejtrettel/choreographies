// The mass triangle (NOTES.md §5): one dot per mass triple of a survey, colored by the best
// stability of its collinear brake orbits. Corners: m1 = 1 (left), m2 = 1 (right), m3 = 1 (top,
// the middle body C). The survey has m1 ≤ m2; the other half is its mirror (x → −x).
//   node slop/prototypes/mass-survey/map.ts [survey file]     → the same name, .svg
//   --footprint=<footprint-*.json> (footprint.ts): color the scored triples by island size instead
//     (best score over their stable orbits and rest points, 0 … 50: pale yellow → dark blue), the rest faint
//   --zoom: frame just the surveyed triples (a band survey); --mirror also draws and frames the m1 > m2 half
//   colors: green = stable both ways (darker = more margin), blue = along the line only,
//   orange = off the line only, gray = neither, white = no collinear brake orbit found.

import { readFileSync, writeFileSync } from "node:fs";

const file = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "output/mass-survey/survey-h0.02-split.json";
const FP = process.argv.find((a) => a.startsWith("--footprint="))?.slice(12);
const SCORE = new Map<string, number>();
if (FP) for (const r of (JSON.parse(readFileSync(FP, "utf8")) as { results: { masses: number[]; boundA: number; boundB: number | null }[] }).results) {
  const k = r.masses.join(), v = Math.max(r.boundA, r.boundB ?? 0);
  SCORE.set(k, Math.max(SCORE.get(k) ?? 0, v));
}
const FRAMP = [[255, 237, 160], [120, 198, 121], [44, 127, 184], [37, 52, 148]];
const fcolor = (t: number) => { const u = Math.min(1, Math.max(0, t)) * 3, i = Math.min(2, Math.floor(u)), f = u - i; return `rgb(${[0, 1, 2].map((c) => Math.round(FRAMP[i]![c]! * (1 - f) + FRAMP[i + 1]![c]! * f)).join(",")})`; };
const ZOOM = process.argv.includes("--zoom"), MIRROR = !ZOOM || process.argv.includes("--mirror");
type O = { a: number; b: number; period: number; along: number; off: number };
const { h, results } = JSON.parse(readFileSync(file, "utf8")) as { h: number; results: { masses: number[]; orbits: O[] }[] };

const W = 900, H = 800, pad = 60, side = W - 2 * pad, top = pad, base = top + (side * Math.sqrt(3)) / 2;
/** Barycentric (m1, m2, m3) → page: m1 at bottom left, m2 at bottom right, m3 at the top. */
const xy = ([m1, m2, m3]: number[]) => [pad + side * (m2! + m3! / 2), base - ((side * Math.sqrt(3)) / 2) * m3!] as const;
const ok = (T: number) => Math.abs(T) < 2;
const margin = (o: O) => 2 - Math.max(Math.abs(o.along), Math.abs(o.off));

function color(orbits: O[]): string {
  const both = orbits.filter((o) => ok(o.along) && ok(o.off));
  if (both.length) { const m = Math.max(...both.map(margin)), l = 70 - 45 * Math.min(1, m / 1.2); return `hsl(140 60% ${l}%)`; }
  if (orbits.some((o) => ok(o.along))) return "#8fb8e8";
  if (orbits.some((o) => ok(o.off))) return "#f0c088";
  return orbits.length ? "#d0d0cc" : "#ffffff";
}

const r = ((side * h) / 2) * 1.05;
let dots = "";
const box = [Infinity, Infinity, -Infinity, -Infinity];
const ordered = FP ? [...results].sort((p, q) => (SCORE.has(p.masses.join()) ? 1 : 0) - (SCORE.has(q.masses.join()) ? 1 : 0)) : results;
for (const { masses, orbits } of ordered) {
  const sc = SCORE.get(masses.join());
  const c = !FP ? color(orbits) : sc != null ? fcolor(sc / 50) : "#eeeeea";
  for (const m of MIRROR ? [masses, [masses[1]!, masses[0]!, masses[2]!]] : [masses]) {
    const [x, y] = xy(m);
    box[0] = Math.min(box[0]!, x); box[1] = Math.min(box[1]!, y); box[2] = Math.max(box[2]!, x); box[3] = Math.max(box[3]!, y);
    const rr = FP && sc != null ? r * 1.8 : r;
    dots += `<circle cx="${x.toFixed(ZOOM ? 3 : 1)}" cy="${y.toFixed(ZOOM ? 3 : 1)}" r="${rr.toFixed(ZOOM ? 3 : 1)}" fill="${c}"/>`;
  }
}
if (ZOOM) {
  // Frame the dots; mark the named mass ratios that fall inside; label the frame with m1 and m3.
  const [x0, y0, x1, y1] = [box[0]! - 2 * r, box[1]! - 2 * r, box[2]! + 2 * r, box[3]! + 2 * r], u = (x1 - x0) / 900;
  const inv = (x: number, y: number) => { const m3 = (base - y) / ((side * Math.sqrt(3)) / 2), m2 = (x - pad) / side - m3 / 2; return [1 - m2 - m3, m2, m3]; };
  const zmark = (m: number[], label: string) => { const s = m.reduce((a, b) => a + b, 0), [x, y] = xy(m.map((v) => v / s)); return x < x0 || x > x1 || y < y0 || y > y1 ? "" : `<circle cx="${x}" cy="${y}" r="${5 * u}" fill="none" stroke="#000" stroke-width="${2 * u}"/><text x="${x + 8 * u}" y="${y - 6 * u}" font-size="${14 * u}" paint-order="stroke" stroke="#fff" stroke-width="${3 * u}">${label}</text>`; };
  const [bl, tr] = [inv(x0, y1), inv(x1, y0)];
  const f = (v: number) => v.toFixed(3);
  const hpx = 900 * (y1 - y0) / (x1 - x0) + 60;
  const svgZ = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${hpx.toFixed(0)}" viewBox="0 0 900 ${hpx.toFixed(0)}" font-family="system-ui, sans-serif"><g transform="scale(${1 / u}) translate(${-x0} ${-y0})">
<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0 + 60 * u}" fill="#fff"/>
${dots}
${zmark([3, 4, 2], "3:4:2")}${zmark([4, 3, 2], "4:3:2")}${zmark([8, 8, 9], "8:8:9")}${zmark([1, 1, 1], "equal")}
<text x="${x0 + 4 * u}" y="${y1 + 22 * u}" font-size="${13 * u}">bottom left: m1 ${f(bl[0]!)}, m3 ${f(bl[2]!)} · top right: m1 ${f(tr[0]!)}, m3 ${f(tr[2]!)} · grid ${h}</text><text x="${x0 + 4 * u}" y="${y1 + 42 * u}" font-size="${13 * u}">${FP ? "island size (bound starts of 50 near the rest point): pale yellow 0 → dark blue 50; faint: not scored" : "green: stable"}${FP ? "" : ` both ways (darker: more margin) · blue: along only · orange: off only · gray: neither`}</text>
</g></svg>`;
  const outZ = file.replace(/\.json$/, FP ? "-footprint.svg" : ".svg");
  writeFileSync(outZ, svgZ);
  console.log(outZ);
  process.exit(0);
}
const mark = (m: number[], label: string, dx = 10) => { const s = m.reduce((a, b) => a + b, 0), [x, y] = xy(m.map((v) => v / s)); return `<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="#000" stroke-width="2"/><text x="${x + dx}" y="${y + 4}" font-size="14">${label}</text>`; };
const [A, B, C] = [xy([1, 0, 0]), xy([0, 1, 0]), xy([0, 0, 1])];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="system-ui, sans-serif">
<rect width="${W}" height="${H}" fill="#fff"/>
<polygon points="${A.join(",")} ${B.join(",")} ${C.join(",")}" fill="none" stroke="#999"/>
${dots}
<text x="${A[0] - 10}" y="${A[1] + 25}" font-size="15">m1 = 1 (A, left)</text>
<text x="${B[0] - 110}" y="${B[1] + 25}" font-size="15">m2 = 1 (B, right)</text>
<text x="${C[0] + 12}" y="${C[1] + 5}" font-size="15">m3 = 1 (C, middle)</text>
${mark([3, 4, 2], "3:4:2")}${mark([4, 3, 2], "4:3:2", -48)}${mark([1, 1, 1], "equal")}
<g font-size="13" transform="translate(${pad}, ${H - 30})">
<circle cx="0" cy="0" r="6" fill="hsl(140 60% 30%)"/><text x="10" y="4">stable both ways (darker: more margin)</text>
<circle cx="290" cy="0" r="6" fill="#8fb8e8"/><text x="300" y="4">along the line only</text>
<circle cx="440" cy="0" r="6" fill="#f0c088"/><text x="450" y="4">off the line only</text>
<circle cx="580" cy="0" r="6" fill="#d0d0cc"/><text x="590" y="4">neither</text>
</g>
<text x="${pad}" y="28" font-size="17">${FP ? `Island size near each stable collinear brake orbit (grid ${h}; pale yellow 0 → dark blue 50 bound of 50)` : `Collinear brake orbits: linear stability over the mass triangle (grid ${h})`}</text>
</svg>`;
const out = file.replace(/\.json$/, FP ? "-footprint.svg" : ".svg");
writeFileSync(out, svg);
console.log(out);
