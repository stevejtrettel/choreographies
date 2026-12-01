// Island size over the mass triangle (NOTES.md §7): every mass triple of the surveys as a dot,
// gray if none of its collinear brake orbits is stable both ways, else colored by the largest island
// score (islands.ts: fraction of starts within 0.02 of the rest point surviving 300 τ). Mirror half
// (m1 ↔ m2) drawn too. Dots from the finer bands are drawn smaller, on top.
//   node slop/prototypes/mass-survey/islandmap.ts      → output/mass-survey/islands.svg

import { readFileSync, writeFileSync } from "node:fs";

type O = { along: number; off: number };
const isl = JSON.parse(readFileSync("output/mass-survey/islands.json", "utf8")) as { masses: number[]; island: number }[];
const key = (m: number[]) => m.map((v) => v.toFixed(4)).join(":");
const best = new Map<string, number>();
for (const o of isl) best.set(key(o.masses), Math.max(best.get(key(o.masses)) ?? 0, o.island));

const W = 900, H = 820, pad = 60, side = W - 2 * pad, base = pad + (side * Math.sqrt(3)) / 2;
const xy = ([m1, m2, m3]: number[]) => [pad + side * (m2! + m3! / 2), base - ((side * Math.sqrt(3)) / 2) * m3!] as const;
const col = (s: number) => `hsl(${280 - 240 * s} 75% ${60 - 15 * s}%)`; // purple (small) → orange-red (big)

let dots = "";
for (const [name, r] of [["h0.02-split", 0.02], ["band22", 0.01], ["band40", 0.01]] as const) {
  const { results } = JSON.parse(readFileSync(`output/mass-survey/survey-${name}.json`, "utf8")) as { results: { masses: number[]; orbits: O[] }[] };
  for (const { masses } of results) {
    const s = best.get(key(masses)), fill = s === undefined ? "#d8d8d4" : col(s), rad = ((side * r) / 2) * (name.startsWith("band") ? 0.9 : 1.05);
    if (name.startsWith("band") && s === undefined) continue; // the coarse grid already shows the gray
    for (const m of [masses, [masses[1]!, masses[0]!, masses[2]!]]) { const [x, y] = xy(m); dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(1)}" fill="${fill}"/>`; }
  }
}
const mark = (m: number[], label: string, dx = 10) => { const t = m.reduce((a, b) => a + b, 0), [x, y] = xy(m.map((v) => v / t)); return `<circle cx="${x}" cy="${y}" r="6" fill="none" stroke="#000" stroke-width="2"/><text x="${x + dx}" y="${y + 4}" font-size="14">${label}</text>`; };
const [A, B, C] = [xy([1, 0, 0]), xy([0, 1, 0]), xy([0, 0, 1])];
let legend = "";
for (let i = 0; i <= 10; i++) legend += `<rect x="${pad + i * 22}" y="${H - 42}" width="22" height="12" fill="${col(i / 10)}"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="system-ui, sans-serif">
<rect width="${W}" height="${H}" fill="#fff"/>
<text x="${pad}" y="28" font-size="17">Islands around stable collinear brake orbits (fraction of starts within 0.02 surviving 300 τ)</text>
<polygon points="${A.join(",")} ${B.join(",")} ${C.join(",")}" fill="none" stroke="#999"/>
${dots}
<text x="${A[0] - 10}" y="${A[1] + 25}" font-size="15">m1 = 1 (A)</text><text x="${B[0] - 70}" y="${B[1] + 25}" font-size="15">m2 = 1 (B)</text><text x="${C[0] + 12}" y="${C[1] + 5}" font-size="15">m3 = 1 (C, middle)</text>
${mark([3, 4, 2], "3:4:2")}${mark([4, 3, 2], "4:3:2", -48)}${mark([1, 1, 1], "equal")}
${legend}<text x="${pad}" y="${H - 48}" font-size="13">island score 0 → 1 (gray: no orbit stable both ways)</text>
</svg>`;
writeFileSync("output/mass-survey/islands.svg", svg);
console.log("output/mass-survey/islands.svg");
