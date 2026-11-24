// Tori around one of Ivan's periodic orbits, seen stroboscopically (NOTES.md §5). Run:
//   node slop/prototypes/section/around.ts --orbit=H2 [--deltas=1e-4,3e-4,1e-3,3e-3] [--periods=400]
// Starts: at rest near the orbit's start (x_H, y_H), offset along x and along y by each delta.
// For a period of n crossings (H1: 14, H2: 16), only every n-th crossing is kept: those come back
// near (x_H, y_H) if the start is on a torus around the orbit, and trace that torus's slice.
// Panels, centered on the orbit's start point (black): (x′, y′) the shape (the rest plane is
// this plane at ẋ′ = ẏ′ = 0); (x′, ẋ′); (y′, ẏ′).
// Writes output/section/around-<orbit>.{json,png}.

import { mkdirSync, writeFileSync } from "node:fs";
import { encodePng } from "../../png.ts";
import { IVAN, PALETTE, Panels, rotation, sectionRun, type SectionPoint } from "./core.ts";

const opt = (name: string) => process.argv.find((s) => s.startsWith(`--${name}=`))?.slice(name.length + 3);
const which = (opt("orbit") ?? "H2") as keyof typeof IVAN;
const H = IVAN[which], n = H.crossings;
const deltas = (opt("deltas") ?? "1e-4,3e-4,1e-3,3e-3").split(",").map(Number);
const periods = Number(opt("periods") ?? 400);

const starts: { label: string; x: number; y: number }[] = [];
for (const d of deltas) starts.push({ label: `x+${d}`, x: H.x + d, y: H.y }, { label: `y+${d}`, x: H.x, y: H.y + d });

const runs: { label: string; strobe: SectionPoint[]; returns: number; stopped: string }[] = [];
console.log(`${which}: start (${H.x}, ${H.y}), ${n} crossings per period; ${periods} periods per start`);
for (const s of starts) {
  const r = sectionRun(s.x, s.y, periods * n);
  const strobe = r.points.filter((_, i) => i % n === 0);
  runs.push({ label: s.label, strobe, returns: r.points.length - 1, stopped: r.stopped });
  const dev = Math.max(...strobe.map((p) => Math.hypot(p[0] - H.x, p[1] - H.y)));
  const rot = strobe.length > 20
    ? `rotation per period: (x′, ẋ′) ${rotation(strobe.map((p) => [p[0], p[2]]), H.x).toFixed(4)}, (y′, ẏ′) ${rotation(strobe.map((p) => [p[1], p[3]]), H.y).toFixed(4)}`
    : "";
  console.log(`  ${s.label.padEnd(10)} ${r.points.length - 1} crossings (${r.stopped}, ${r.seconds.toFixed(1)} s); stays within ${dev.toExponential(1)} of the orbit's start (shape); ${rot}`);
}

const outDir = new URL("../../../output/section/", import.meta.url);
mkdirSync(outDir, { recursive: true });
writeFileSync(new URL(`around-${which}.json`, outDir), JSON.stringify({ orbit: which, start: H, periods, runs }));

// Panels, framed on the starts that survive.
const kept = runs.filter((r) => r.stopped === "returns");
const P = new Panels(3);
const views: [number, number, number, number][] = [[0, 1, H.x, H.y], [0, 2, H.x, 0], [1, 3, H.y, 0]];
views.forEach(([ia, ib, a0, b0], k) => {
  const pts = kept.flatMap((r) => r.strobe);
  const ra = 1.15 * Math.max(1e-9, ...pts.map((p) => Math.abs(p[ia]! - a0))), rb = 1.15 * Math.max(1e-9, ...pts.map((p) => Math.abs(p[ib]! - b0)));
  const plot = P.frame(k, a0, b0, ra, rb);
  runs.forEach((r, i) => { for (const p of r.strobe) plot(p[ia]!, p[ib]!, PALETTE[i % PALETTE.length]!, 1); });
  plot(a0, b0, [0, 0, 0], 4, false);
  console.log(`panel ${k + 1}: ${["x′", "y′", "ẋ′", "ẏ′"][ia]} = ${a0.toFixed(6)} ± ${ra.toExponential(1)}, ${["x′", "y′", "ẋ′", "ẏ′"][ib]} = ${b0.toFixed(6)} ± ${rb.toExponential(1)}`);
});
writeFileSync(new URL(`around-${which}.png`, outDir), encodePng(P.W, P.H, P.rgb));
console.log(`wrote output/section/around-${which}.{json,png}`);
