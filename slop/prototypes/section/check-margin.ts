// Prints escapeMargin (src/sections/brake-342.ts) on fixed pseudo-random states, for comparison with
// escape-engine/src/escape.jl (escape-engine/experiments or the REPL: escape_quantities).
import { escapeMargin } from "./core.ts";
let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * 2 - 1;
for (let n = 0; n < 6; n++) {
  const s = new Float64Array(12).map(() => rnd());
  s[4] = 30 * rnd(); s[5] = 30 * rnd(); // body C far
  for (let k = 0; k < 3; k++) { const e = escapeMargin(s, [3, 4, 2], k); console.log(JSON.stringify({ s: [...s], k: k + 1, bound: e.bound, radial: e.radial, lambda: e.lambda })); }
}
