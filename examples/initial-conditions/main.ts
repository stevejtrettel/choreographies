// Integrate an initial condition from data/ics/*.json and draw it. Nothing else.
// Optional URL parameters: ?set=<id>&k=<index>&speed=<time units per second>&tol=<tolerance>

import "../../viz/viz.css";
import "../page.css";
import {
  Dop853, initialState, nBodySystem, runLength, sampleAt,
  type InitialCondition, type InitialConditionSet, type NBodySystem,
} from "../../src/index.ts";
import type { Bounds } from "../../viz/orbit-view.ts";
import { LiveOrbit } from "../../viz/live-orbit.ts";

const params = new URLSearchParams(location.search);
const live = new LiveOrbit(document.getElementById("orbit")!, document.getElementById("overlay")!, {
  speed: Number(params.get("speed") ?? 1),
  tolerance: Number(params.get("tol") ?? 1e-12),
  trailLength: 2000,
});

const files = import.meta.glob<InitialConditionSet>("../../data/ics/*.json", { eager: true, import: "default" });
const sets = Object.values(files).sort((a, b) => a.title.localeCompare(b.title));
const select = document.getElementById("ic-select") as HTMLSelectElement;

/** Integrate ahead (without drawing) to choose a view box. */
function framing(sys: NBodySystem, y0: Float64Array, T: number): Bounds {
  const st = new Dop853(sys.odeSystem(), { rtol: 1e-10, atol: 1e-10 }), s = new Float64Array(y0.length);
  st.reset(0, y0);
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
  for (let f = 0; f <= 800; f++) {
    if (sampleAt(st, (f / 800) * T, s) !== "ok") break;
    for (let i = 0; i < sys.bodies; i++) {
      xmin = Math.min(xmin, s[2 * i]!); xmax = Math.max(xmax, s[2 * i]!);
      ymin = Math.min(ymin, s[2 * i + 1]!); ymax = Math.max(ymax, s[2 * i + 1]!);
    }
  }
  const pad = 0.06 * Math.max(xmax - xmin, ymax - ymin);
  return { xmin: xmin - pad, xmax: xmax + pad, ymin: ymin - pad, ymax: ymax + pad };
}

function start(set: InitialConditionSet, ic: InitialCondition): void {
  const { masses, y0 } = initialState(set, ic);
  const { period, duration } = runLength(ic);
  // With a period, the orbit starts over from y0 every period (no drift).
  live.start(masses, y0, framing(nBodySystem({ masses }), y0, period ?? duration ?? 20), period);
}

// One option per entry; sets with several entries become a group.
for (const set of sets) {
  // Several tables reuse names like "F15", so grouped entries also show the masses.
  const label = (ic: InitialCondition) => set.orbits.length === 1 ? ic.name : `${ic.name} (m = ${set.masses.join(", ")})`;
  const options = set.orbits.map((ic, k) => new Option(label(ic), `${set.id}#${k}`));
  if (options.length === 1) { select.append(options[0]!); continue; }
  const group = document.createElement("optgroup");
  group.label = set.title;
  group.append(...options);
  select.append(group);
}
const choose = (value: string) => {
  const [id, k] = value.split("#") as [string, string];
  const set = sets.find((x) => x.id === id)!;
  start(set, set.orbits[Number(k)]!);
};
select.addEventListener("change", () => choose(select.value));
if (params.has("set")) select.value = `${params.get("set")}#${params.get("k") ?? 0}`;
choose(select.value);
