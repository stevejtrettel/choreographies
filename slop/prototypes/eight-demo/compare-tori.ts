// Our tori of Simó's data 1–5 at his iterate counts, for the comparison PDF (NOTES.md §10).
//   node slop/prototypes/eight-demo/compare-tori.ts
// Writes output/eight-section/survey/demo/compare-data{1..5}.bin: Float32 [ẋ₂, ẏ₂, ẋ₃, ẏ₃] at the
// start and every map iterate (sectionRun, 6 passages per iterate).

import { writeFileSync } from "node:fs";
import { SIMO_DATA, sectionRun } from "../eight-section/core.ts";

const out = new URL("../../../output/eight-section/survey/demo/", import.meta.url).pathname;
SIMO_DATA.forEach((d, i) => {
  const run = sectionRun(d.x, d.y, 6 * d.iterates);
  const f = new Float32Array(4 * run.points.length);
  run.points.forEach((p, k) => f.set(p, 4 * k));
  writeFileSync(`${out}compare-data${i + 1}.bin`, f);
  console.log(`data ${i + 1}: ${run.points.length - 1} iterates, ${run.stopped}, ${run.seconds.toFixed(1)} s`);
});
