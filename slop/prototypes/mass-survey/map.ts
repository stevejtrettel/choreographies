// The mass triangle (NOTES.md §5): one dot per mass triple of a survey, colored by the best
// stability of its collinear brake orbits. Corners: m1 = 1 (left), m2 = 1 (right), m3 = 1 (top,
// the middle body C). The survey has m1 ≤ m2; the other half is its mirror (x → −x).
//   node slop/prototypes/mass-survey/map.ts [survey file]     → the same name, .svg
//   colors: green = stable both ways (darker = more margin), blue = along the line only,
//   orange = off the line only, gray = neither, white = no collinear brake orbit found.

import { readFileSync, writeFileSync } from "node:fs";

const file = process.argv[2] ?? "output/mass-survey/survey-h0.02-split.json";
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
for (const { masses, orbits } of results) {
  const c = color(orbits);
  for (const m of [masses, [masses[1]!, masses[0]!, masses[2]!]]) { const [x, y] = xy(m); dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${c}"/>`; }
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
<text x="${pad}" y="28" font-size="17">Collinear brake orbits: linear stability over the mass triangle (grid ${h})</text>
</svg>`;
const out = file.replace(/\.json$/, ".svg");
writeFileSync(out, svg);
console.log(out);
