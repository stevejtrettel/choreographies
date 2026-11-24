// The island scene's P, H1, H2 tori, precomputed so the buttons load at once (NOTES.md §10).
//   node slop/prototypes/section-demo/pack-presets.ts
// Writes output/section/survey/demo/preset-{P,H1,H2}.bin: Float32 (x′, y′, ẋ′, ẏ′) per return,
// RETURNS returns (the survey's count), served at /section/demo/.
import { writeFileSync } from "node:fs";
import { IVAN, X0, sectionRun } from "../section/core.ts";

const RETURNS = 10000;
const out = new URL("../../../output/section/survey/demo/", import.meta.url).pathname;
for (const [name, x, y] of [["P", X0, 0], ["H1", IVAN.H1.x, IVAN.H1.y], ["H2", IVAN.H2.x, IVAN.H2.y]] as const) {
  const r = sectionRun(x, y, RETURNS), a = new Float32Array(4 * r.points.length);
  r.points.forEach((p, k) => a.set(p, 4 * k));
  writeFileSync(`${out}preset-${name}.bin`, a);
  console.log(name, r.stopped, r.points.length - 1, "returns");
}
