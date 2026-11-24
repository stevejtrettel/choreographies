// The surveys the section viewer can show. A scene says where the data is, how to place each start
// on the map of starts, what to color by, what the four section coordinates are, and which known
// orbits to mark. The data files are written by each survey's `pack` command.

/** One finished start, as in the survey's results.jsonl (fields vary by survey). */
export type Result = { id: number; phase: string; x: number; y: number; stopped: string } & Record<string, unknown>;
export type Index = { name: string; results: Result[]; overview: { id: number; offset: number; count: number }[]; keep: number } & Record<string, unknown>;

export interface Quantity { key: string; label: string; legend: string; get: (r: Result) => number | null; isCount?: boolean }
export interface Landmark { name: string; x: number; y: number; dot?: boolean }

export interface Scene {
  key: string;
  route: string; // where the survey folders are served
  defaultRun: string;
  title: string; mapTitle: string; mapHint: string; sectionTitle: string; sectionHint: string;
  world: { x0: number; x1: number; y0: number; y1: number }; // the map's initial region
  ticks: { x: number[]; y: number[]; digits: number };
  drawOrder: string[]; // phases, back to front
  /** Where a start is drawn on the map (center) and its cell size. */
  place: (r: Result, index: Index) => { x: number; y: number; w: number; h: number };
  count: (r: Result) => number; maxCount: (index: Index) => number; countName: string;
  /** Whether the orbit's points were saved (orbits/<id>.bin), so it can be drawn when selected. */
  saved: (r: Result) => boolean;
  quantities: Quantity[];
  coords: [string, string, string, string];
  views: { proj: [number, number]; label: string }[];
  /** An optional slice of the 4D section: |p[i]| < eps and p[j] > 0. */
  slice: { i: number; j: number; label: string } | null;
  landmarks: (index: Index) => Landmark[];
  describe: (r: Result) => string; // hover text (HTML)
  brief: (r: Result) => string; // one line in the selection list
  center: (index: Index) => [number, number]; // section view center before any fit
}

const num = (v: unknown) => (typeof v === "number" ? v : null);
const fmt = (v: unknown, d = 5) => (typeof v === "number" ? v.toFixed(d) : "—");
const range = (a: number, b: number, h: number) => Array.from({ length: Math.round((b - a) / h) + 1 }, (_, i) => a + i * h);

// --- the 3:4:2 island, İ = 0 section (slop/prototypes/section/survey.ts) ------------------------

const island: Scene = {
  key: "island",
  route: "/section",
  defaultRun: "island",
  title: "The İ = 0 section near the 3–4–2 progenitor",
  mapTitle: "Starts at rest (the Hill boundary): Ivan's map",
  mapHint: "Click a start to show its torus (shift-click adds). Shift-drag selects a box. Scroll zooms, drag pans, double-click resets. Grey: escaped (darker = later).",
  sectionTitle: "The section: every crossing of İ = 0",
  sectionHint: "Scroll to zoom, drag to pan, click a point to select its orbit. Selected orbits are drawn with all their crossings.",
  world: { x0: 0.044, x1: 0.106, y0: -0.0016, y1: 0.0465 },
  ticks: { x: range(0.05, 0.1, 0.01), y: range(0.01, 0.04, 0.01), digits: 2 },
  drawOrder: ["grid", "fine", "line", "ivan-H1", "ivan-H2"],
  place: (r, index) => {
    const sp = index.spacing as number;
    if (r.phase === "line") return { x: r.x, y: -0.0008, w: sp / 4, h: 0.0012 }; // the line y = 0: its own strip below the axis
    const h = r.phase === "fine" ? sp / 2 : r.phase.startsWith("ivan") ? sp / 8 : sp;
    return { x: r.x, y: r.y, w: h, h };
  },
  count: (r) => r.crossings as number,
  maxCount: (index) => index.crossings as number,
  countName: "crossings",
  saved: (r) => (r.crossings as number) >= 50,
  quantities: [
    { key: "nuTr", label: "transverse frequency ν_tr", legend: "transverse ν_tr (turns / crossing)", get: (r) => (num(r.ampTr) !== null && (r.ampTr as number) > 1e-7 ? num(r.nuTr) : null) },
    { key: "nuIn", label: "in-line frequency ν_in", legend: "in-line ν_in (turns / crossing)", get: (r) => num(r.nuIn) },
    { key: "diffusion", label: "chaos: log₁₀ frequency drift", legend: "log₁₀ |Δν| (first vs second half)", get: (r) => num(r.diffusion) },
    { key: "crossings", label: "crossings survived", legend: "crossings survived", get: (r) => num(r.crossings), isCount: true },
  ],
  coords: ["x′", "y′", "ẋ′", "ẏ′"],
  views: [
    { proj: [0, 2], label: "in-line (x′, ẋ′)" }, { proj: [1, 3], label: "transverse (y′, ẏ′)" }, { proj: [0, 1], label: "shape (x′, y′)" },
    { proj: [2, 3], label: "rates (ẋ′, ẏ′)" }, { proj: [0, 3], label: "(x′, ẏ′)" }, { proj: [1, 2], label: "(y′, ẋ′)" },
  ],
  slice: { i: 1, j: 3, label: "slice: ẏ′ > 0, |y′| <" },
  landmarks: (index) => [
    ...Object.entries(index.ivan as Record<string, { x: number; y: number }>).map(([name, H]) => ({ name, x: H.x, y: H.y })),
    { name: "progenitor", x: index.x0 as number, y: 0, dot: true },
  ],
  describe: (r) =>
    `<b>${r.phase}</b> start (${r.x.toFixed(5)}, ${r.y.toFixed(5)}) · ${r.stopped === "returns" ? `survived ${r.crossings}` : `escaped after ${r.crossings}`} crossings<br>` +
    `ν_in ${fmt(r.nuIn)} · ν_tr ${fmt(r.nuTr)} · drift 10^${fmt(r.diffusion, 1)} · amplitudes ${fmt(r.ampIn, 4)}, ${fmt(r.ampTr, 4)}<br>` +
    `closest to rest again: |ż| = ${typeof r.minSpeed === "number" ? r.minSpeed.toExponential(1) : "—"} at crossing ${r.minSpeedAt ?? "—"}`,
  brief: (r) => `(${r.x.toFixed(5)}, ${r.y.toFixed(5)}) ν ${fmt(r.nuIn, 4)}, ${fmt(r.nuTr, 4)}`,
  center: (index) => [index.x0 as number, 0],
};

// --- the figure eight, Simó's section (slop/prototypes/eight-section/survey.ts) -----------------

const eight: Scene = {
  key: "eight",
  route: "/eight-section",
  defaultRun: "eight",
  title: "Simó's section around the figure eight",
  mapTitle: "Starts on Simó's 𝒞₂ (v₁ = v₂ = −½v₃), by v₃ = (ẋ₃, ẏ₃): his fig. 2",
  mapHint: "Click a start to show its torus (shift-click adds). Shift-drag selects a box. Scroll zooms, drag pans, double-click resets. Grey: escaped or collided (darker = later). E = the eight.",
  sectionTitle: "The section 𝒞: every 6th collinear passage (the Poincaré map)",
  sectionHint: "Scroll to zoom, drag to pan, click a point to select its orbit. Selected orbits are drawn with all their map iterates (up to 5000).",
  world: { x0: 0.33, x1: 1.47, y0: 0.93, y1: 1.47 },
  ticks: { x: range(0.4, 1.4, 0.2), y: range(1.0, 1.4, 0.1), digits: 1 },
  drawOrder: ["wide", "grid", "fine", "simo"],
  place: (r) => {
    const h = r.phase === "wide" ? 0.01 : r.phase === "grid" ? 0.005 : r.phase === "fine" ? 0.0025 : 0.0015;
    return { x: r.x, y: r.y, w: h, h };
  },
  count: (r) => r.iterates as number,
  maxCount: (index) => (index.passages as number) / (index.perMap as number),
  countName: "map iterates",
  saved: (r) => (r.iterates as number) >= 50,
  quantities: [
    { key: "diffusion", label: "chaos: log₁₀ frequency drift", legend: "log₁₀ |Δν| (first vs second half)", get: (r) => num(r.diffusion) },
    { key: "nuB", label: "frequency of body 3's velocity", legend: "ν from (ẋ₃, ẏ₃) (turns / map iterate)", get: (r) => num(r.nuB) },
    { key: "nuA", label: "frequency of body 2's velocity", legend: "ν from (ẋ₂, ẏ₂) (turns / map iterate)", get: (r) => num(r.nuA) },
    { key: "size", label: "torus size (log₁₀)", legend: "log₁₀ of the largest coordinate range", get: (r) => (num(r.spread) ? Math.log10(r.spread as number) : null) },
    { key: "iterates", label: "map iterates survived", legend: "map iterates survived", get: (r) => num(r.iterates), isCount: true },
  ],
  coords: ["ẋ₂", "ẏ₂", "ẋ₃", "ẏ₃"],
  views: [
    { proj: [2, 3], label: "body 3 (ẋ₃, ẏ₃): Simó fig. 5 right" }, { proj: [0, 1], label: "body 2 (ẋ₂, ẏ₂): Simó fig. 5 left" },
    { proj: [0, 2], label: "(ẋ₂, ẋ₃)" }, { proj: [1, 3], label: "(ẏ₂, ẏ₃)" }, { proj: [0, 3], label: "(ẋ₂, ẏ₃)" }, { proj: [1, 2], label: "(ẏ₂, ẋ₃)" },
  ],
  slice: null,
  landmarks: (index) => {
    const S = index.simo as Record<string, { x: number; y: number }>, D = index.simoData as { x: number; y: number }[];
    return [{ name: "E", x: S.E!.x, y: S.E!.y, dot: true }, { name: "H3", x: S.H3!.x, y: S.H3!.y }, ...D.map((d, i) => ({ name: String(i + 1), x: d.x, y: d.y }))];
  },
  describe: (r) =>
    `<b>${r.phase}</b> v₃ = (${r.x.toFixed(4)}, ${r.y.toFixed(4)}) · ${r.stopped === "returns" ? "survived all" : r.stopped === "collision" ? "collision (< 1e-6) after" : r.stopped === "escape" ? "escaped (> 10) after" : `stopped (${r.stopped}) after`} ${r.passages} passages<br>` +
    `ν (body 2) ${fmt(r.nuA)} · ν (body 3) ${fmt(r.nuB)} · drift 10^${fmt(r.diffusion, 1)} · size ${typeof r.spread === "number" ? r.spread.toExponential(1) : "—"} · closest ${fmt(r.closest, 3)}`,
  brief: (r) => `(${r.x.toFixed(4)}, ${r.y.toFixed(4)}) ν ${fmt(r.nuA, 4)}, ${fmt(r.nuB, 4)}`,
  center: (index) => { const E = (index.simo as Record<string, { x: number; y: number }>).E!; return [-E.x / 2, -E.y / 2]; },
};

export const SCENES: Record<string, Scene> = { island, eight };
