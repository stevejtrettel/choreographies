// Import published initial conditions into data/ics/*.json, one file per paper.
//
//   node slop/import-ics.ts <downloads-dir>
//
// <downloads-dir> holds the raw files, fetched by hand from the links in
// docs/plans/data-sources.md (names as below). Numbers are copied as printed
// (strings); nothing is rounded. Where a value is computed by us (a rotation
// angle θ, Alex's Orbit's period) the entry says so in `computed`.
//
// Cross-checks done here: the free-fall tables against the hand-entered A1/A2
// files and against the duplicates in the paper's Table II; Hristov's word file
// against the data file length; Li–Li–Liao's Table 1 against its data file.
//
// Files expected in <downloads-dir>:
//   digits180.txt, db462.html                (Hristov 2022, db2.fmi.uni-sofia.bg/3bodychor462/)
//   nontriv_180.txt, words_nontriv.txt       (Hristov 2024, db2.fmi.uni-sofia.bg/3bodychor164/)
//   simo-initial-conditions.txt              (analyticphysics.com/www/data/)
//   1805.07980.txt                           (Li & Liao free fall, pdftotext -layout)
//   2007.10184.txt, non-hierarchical-3b-supplementary_data.txt   (Li, Li & Liao; github.com/sjtu-liao/three-body)
//   2008.13550.txt                           (Li & Liao BHH satellites)
//   case1_periodic_orbit.dat, case2_periodic_orbit.dat           (Liao, Li & Yang; same GitHub repo, roadmap/Data/)
//   MJankovic_2020_CPC.txt                   (Janković et al., scl.rs/papers/MJankovic_2020_CPC.pdf, pdftotext -layout)

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Dop853, initialState, nBodySystem, runLength, type InitialCondition, type InitialConditionSet } from "../src/index.ts";

const dir = process.argv[2];
if (dir === undefined) throw new Error("usage: node slop/import-ics.ts <downloads-dir>");
const read = (name: string) => readFileSync(join(dir, name), "utf8");
const OUT = new URL("../data/ics/", import.meta.url);
const lines = (name: string) => read(name).split("\n");
const minus = (s: string) => s.replace(/−/g, "-");
function check(ok: boolean, what: string): void {
  if (!ok) throw new Error(`check failed: ${what}`);
}

/** Integrate to T and fit the rotation θ with y(T) ≈ R(θ) y(0); returns θ and the closure after rotating. */
function fitRotation(set: InitialConditionSet, ic: InitialCondition, T: number): { theta: number; closure: number } {
  const { masses, y0 } = initialState(set, ic), sys = nBodySystem({ masses }), n = y0.length;
  const st = new Dop853(sys.odeSystem(), { rtol: 1e-13, atol: 1e-13 });
  st.reset(0, y0);
  while (st.t !== T) if (st.step(T) !== "ok") return { theta: NaN, closure: Infinity };
  const a = new Float64Array(n), b = new Float64Array(n);
  sys.toCenterOfMassFrame(y0, a);
  sys.toCenterOfMassFrame(st.y, b);
  let cross = 0, dot = 0;
  for (let k = 0; k < n; k += 2) {
    cross += a[k]! * b[k + 1]! - a[k + 1]! * b[k]!;
    dot += a[k]! * b[k]! + a[k + 1]! * b[k + 1]!;
  }
  const theta = Math.atan2(cross, dot), r = new Float64Array(n);
  sys.rotateAboutCenterOfMass(a, theta, r);
  let closure = 0;
  for (let k = 0; k < n; k++) closure = Math.max(closure, Math.abs(r[k]! - b[k]!));
  return { theta, closure };
}

function write(set: InitialConditionSet): void {
  writeFileSync(new URL(`${set.id}.json`, OUT), JSON.stringify(set, null, 2) + "\n");
  console.log(`${set.id}.json: ${set.orbits.length} orbits`);
}

// --- Hristov et al. 2022: 462 trivial choreographies, 180 digits ---------------------------
{
  const rows = lines("digits180.txt").filter((l) => l.trim() !== "").map((l) => l.trim().split(/\s+/));
  check(rows.length === 462 && rows.every((r) => r.length === 4), "digits180: 462 rows of 4");
  // Topological power and stability, from the database's index page.
  const cells = read("db462.html").split(/<tr>/i).slice(1).map((tr) => [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1]!.replace(/<[^>]*>/g, "").trim()));
  const info = new Map(cells.filter((c) => /^\d+$/.test(c[0] ?? "")).map((c) => [Number(c[0]), { k: c[3]!, stable: c[4] === "Yes" }]));
  check(info.size === 462, "db462.html: 462 rows");
  write({
    id: "hristov-2022-trivial-choreographies",
    title: "Hristov et al. 2022: trivial choreographies",
    source: "I. Hristov, R. Hristova, V. Dmitrašinović, K. Tanikawa, \"A database of high precision trivial choreographies for the planar three-body problem\", arXiv:2210.00594 (2022). Data file digits180.txt: (vx, vy, T, T*) with 180 correct digits.",
    links: [
      { label: "arXiv:2210.00594", url: "https://arxiv.org/abs/2210.00594" },
      { label: "data", url: "http://db2.fmi.uni-sofia.bg/3bodychor462/" },
    ],
    masses: [1, 1, 1],
    notes: "Equal masses, Šuvakov form: bodies at (−1, 0), (1, 0), (0, 0) with velocities v, v, −2v. \"Trivial\" means a topological power k of the figure-eight (free-group word (abAB)^k); k and linear stability from the database's index page.",
    orbits: rows.map((r, i) => {
      const { k, stable } = info.get(i + 1)!;
      return { name: `#${i + 1}, k = ${k}${stable ? ", stable" : ""}`, kind: "suvakov", vx: r[0]!, vy: r[1]!, period: r[2]! };
    }),
  });
}

// --- Hristov et al. 2024: 164 nontrivial choreographies, 180 digits ------------------------
{
  const rows = lines("nontriv_180.txt").filter((l) => l.trim() !== "").map((l) => l.trim().split(/\s+/));
  const words = lines("words_nontriv.txt").filter((l) => l.trim() !== "").map((l) => l.trim().split(/\s+/)[0]!);
  check(rows.length === 164 && rows.every((r) => r.length === 4) && words.length === 164, "nontriv: 164 rows and words");
  write({
    id: "hristov-2024-nontrivial-choreographies",
    title: "Hristov et al. 2024: nontrivial choreographies",
    source: "I. Hristov, R. Hristova, I. Puzynin, T. Puzynina, Z. Sharipov, Z. Tukhliev, \"Searching for new nontrivial choreographies for the planar three-body problem\", Phys. Part. Nucl. 55 (2024) 495–497. Data file nontriv_180.txt: (vx, vy, T, T*) with 180 correct digits, ordered by T*.",
    links: [
      { label: "doi:10.1134/S1063779624030444", url: "https://doi.org/10.1134/S1063779624030444" },
      { label: "data", url: "http://db2.fmi.uni-sofia.bg/3bodychor164/" },
    ],
    masses: [1, 1, 1],
    notes: "Equal masses, Šuvakov form. \"Nontrivial\": not a topological power of the figure-eight. Free-group words from words_nontriv.txt.",
    orbits: rows.map((r, i) => ({ name: `#${i + 1}`, kind: "suvakov", vx: r[0]!, vy: r[1]!, period: r[2]!, notes: `free-group word ${words[i]}` })),
  });
}

// --- Simó: 345 choreographies, J ≠ 0 ------------------------------------------------------
{
  const rows = lines("simo-initial-conditions.txt").filter((l) => l.trim() !== "").map((l) => l.trim().split(/\s+/));
  check(rows.length === 345 && rows.every((r) => r.length === 5), "simo: 345 rows of 5");
  write({
    id: "simo-choreographies",
    title: "Simó: choreographies",
    source: "C. Simó, \"New families of solutions in N-body problems\", European Congress of Mathematics (Barcelona 2000), Progr. Math. 201, Birkhäuser (2001) 101–115. The 345 initial conditions (c1 … c5) were provided by Simó to P. Masson (analyticphysics.com).",
    links: [
      { label: "doi:10.1007/978-3-0348-8268-2_6", url: "https://doi.org/10.1007/978-3-0348-8268-2_6" },
      { label: "Simó's gallery", url: "http://www.maia.ub.edu/dsg/3body.html" },
      { label: "data", url: "https://analyticphysics.com/www/data/simo-initial-conditions.txt" },
    ],
    masses: ["1/3", "1/3", "1/3"],
    notes: "Masses 1/3, G = 1, E = −1/2. q = (−2c1, 0), (c1, c2), (c1, −c2); v = (0, −2c4), (c3, c4), (−c3, c4); period T = 3 c5. Printed to 16 digits; the orbits themselves are accurate to about 1e-6 (data-sources.md).",
    orbits: rows.map((r, i) => ({ name: `#${i + 1}`, kind: "simo", c: r })),
  });
}

// --- Li & Liao 2018: free fall, Tables A1–A5 -----------------------------------------------
{
  const re = /^\s*F(\d+) \(([\d.]+), ([\d.]+), ([\d.]+)\)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*$/;
  const seen = new Map<string, string[]>(), orbits: InitialCondition[] = [];
  for (const l of lines("1805.07980.txt")) {
    const m = re.exec(l);
    if (m === null) continue;
    const [, f, m1, m2, m3, x, y, T] = m as unknown as string[];
    const key = `F${f} (${m1}, ${m2}, ${m3})`, row = [x!, y!, T!];
    if (seen.has(key)) { check(seen.get(key)!.join() === row.join(), `${key} duplicate agrees`); continue; } // Table II repeats a few
    seen.set(key, row);
    orbits.push({ name: key, masses: [m1!, m2!, m3!].map(Number), kind: "free-fall", x: x!, y: y!, period: T! });
  }
  check(orbits.length === 234, `free fall: 234 orbits, got ${orbits.length}`);
  // The hand-entered tables A1, A2 agree with the extraction (checked 2026-10-31,
  // before they were merged into this file; skipped once they are gone).
  for (const [file, masses] of [["li-liao-free-fall-a1.json", "1, 1, 1"], ["li-liao-free-fall-a2.json", "1, 0.8, 0.8"]] as const) {
    let old: InitialConditionSet;
    try { old = JSON.parse(readFileSync(new URL(file, OUT), "utf8")) as InitialConditionSet; } catch { continue; }
    for (const ic of old.orbits) {
      const row = seen.get(`${ic.name} (${masses})`);
      check(row !== undefined && ic.kind === "free-fall" && row.join() === [ic.x, ic.y, ic.period].join(), `${file} ${ic.name} agrees`);
    }
  }
  write({
    id: "li-liao-2018-free-fall",
    title: "Li & Liao 2018: free-fall orbits",
    source: "X. Li, S. Liao, \"Collisionless periodic orbits in the free-fall three-body problem\", arXiv:1805.07980 (2018), Tables A1–A5. Values as printed (10 significant digits).",
    links: [{ label: "arXiv:1805.07980", url: "https://arxiv.org/abs/1805.07980" }],
    masses: [1, 1, 1],
    notes: "Brake (free-fall) orbits: bodies start at rest at (−1/2, 0), (1/2, 0), (x, y); T is the period. Masses (m1, m2, m3) per orbit. Orbits with close encounters do not close in double precision (data-sources.md).",
    orbits,
  });
}

// --- Li, Li & Liao 2020: unequal masses, J ≠ 0 (a sample) -------------------------------------
{
  const rows = lines("non-hierarchical-3b-supplementary_data.txt").filter((l) => /^\d/.test(l)).map((l) => l.trim().split(/\s+/));
  check(rows.length === 135445, "Li–Li–Liao: 135445 rows");
  const at = (m1: string, m2: string) => rows.find((r) => r[0] === m1 && r[1] === m2);
  const orbit = (r: string[], origin: string): InitialCondition => ({
    name: `m = (${Number(r[0])}, ${Number(r[1])}, ${Number(r[2])})${r[7] === "S" ? ", stable" : ""}`,
    masses: r.slice(0, 3).map(Number), kind: "li-collinear", x1: r[3]!, v1: r[4]!, v2: r[5]!, period: r[6]!, notes: origin,
  });
  // Table 1 (10 digits) and the same orbits in the data file (15 digits) must agree.
  const table1 = [
    ["0.87", "0.8", "1", "-0.1855174644", "2.0221546880", "0.3968976468", "5.9889127121"],
    ["0.9", "0.85", "1", "-0.2227468469", "1.7812769516", "0.4150035570", "6.3508660391"],
    ["0.93", "0.89", "1", "-0.2610366744", "1.5883335319", "0.4304477015", "6.6805531109"],
  ];
  const text = read("2007.10184.txt").replace(/\s+/g, " ");
  for (const t of table1) {
    check(text.includes(t.join(" ").replace(/^(\S+) (\S+) 1 /, "$1 $2 1 ")), `Table 1 row ${t[0]}, ${t[1]} in the paper text`);
    const r = at(Number(t[0]).toFixed(3), Number(t[1]).toFixed(3))!;
    for (let k = 3; k < 7; k++) check(Math.abs(Number(r[k]) - Number(t[k])) < 1e-9, `Table 1 ${t[0]}, ${t[1]} col ${k} matches the data file`);
  }
  // A sample: the stable orbits on a 0.05 mass grid, and unstable ones on a 0.1 grid.
  const onGrid = (r: string[], step: number) => [r[0]!, r[1]!].every((m) => Math.round(Number(m) * 1000) % Math.round(step * 1000) === 0);
  const sample = rows.filter((r) => (r[7] === "S" && onGrid(r, 0.05)) || (r[7] === "U" && onGrid(r, 0.1)));
  write({
    id: "li-li-liao-2020-unequal-masses",
    title: "Li, Li & Liao 2020: unequal masses (sample)",
    source: "X. Li, X. Li, S. Liao, \"One family of 13315 stable periodic orbits of the non-hierarchical unequal-mass triple system\", arXiv:2007.10184 (2020). Equal-mass seed from the text, Table 1 (10 digits), and a sample of the 135,445-orbit data file (15 digits).",
    links: [
      { label: "arXiv:2007.10184", url: "https://arxiv.org/abs/2007.10184" },
      { label: "data", url: "https://github.com/sjtu-liao/three-body" },
    ],
    masses: [1, 1, 1],
    notes: "One family (free-group word bABabaBAba), continued in the masses with m3 = 1. q = (x1, 0), (1, 0), (0, 0); v = (0, v1), (0, v2), (0, −(m1 v1 + m2 v2)/m3). Sample: every stable orbit with m1, m2 multiples of 0.05 and every unstable one with m1, m2 multiples of 0.1.",
    orbits: [
      { name: "equal masses (the seed)", kind: "li-collinear", x1: "-0.372008640907423", v1: "1.21800411067968", v2: "0.4531080538336022", period: "7.53971451331772", notes: "Equal-mass orbit the family starts from (text of the paper)." },
      ...table1.map((t) => ({ name: `Table 1: m = (${t[0]}, ${t[1]}, ${t[2]}), stable`, masses: t.slice(0, 3).map(Number), kind: "li-collinear" as const, x1: t[3]!, v1: t[4]!, v2: t[5]!, period: t[6]!, notes: "Table 1 (10 digits)." })),
      ...sample.map((r) => orbit(r, "Data file (15 digits).")),
    ],
  });
}

// --- Li & Liao 2020: BHH satellites, Table I (relative periodic) ---------------------------------
{
  const re = /^\(([a-f])\)\s+([\d.]+)\s+([\d.]+)\s+(\d+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(\d+)\s*$/;
  const orbits: InitialCondition[] = [];
  for (const l of lines("2008.13550.txt")) {
    const m = re.exec(l.trim());
    if (m === null) continue;
    const [, tag, m1, m2, m3, x1, v1, v2, T, theta, k] = m as unknown as string[];
    orbits.push({ name: `(${tag}) m = (${m1}, ${m2}, ${m3}), k = ${k}`, masses: [m1!, m2!, m3!].map(Number), kind: "li-collinear", x1: x1!, v1: v1!, v2: v2!, period: T!, rotation: theta! });
  }
  check(orbits.length === 6, `Li & Liao Table I: 6 rows, got ${orbits.length}`);
  write({
    id: "li-liao-2020-bhh-satellites",
    title: "Li & Liao 2020: BHH satellites",
    source: "X. Li, S. Liao, \"Satellites of the Broucke-Hadjidemetriou-Hénon family of periodic unequal-mass three-body orbits\", arXiv:2008.13550 (2020), Table I.",
    links: [{ label: "arXiv:2008.13550", url: "https://arxiv.org/abs/2008.13550" }],
    masses: [1, 1, 1],
    notes: "Relative periodic: y(T) = R(θ) y(0). q = (x1, 0), (1, 0), (0, 0); v = (0, v1), (0, v2), (0, −(m1 v1 + m2 v2)/m3). k is the topological power.",
    orbits,
  });
}

// --- Liao, Li & Yang 2022: BHH satellites found with machine learning (a sample) -------------------
{
  const orbits: InitialCondition[] = [];
  const targets: Record<string, [number, number][]> = {
    "case1_periodic_orbit.dat": [[1, 1], [0.5, 0.5], [0.5, 1], [0.2, 0.5], [1, 2], [1, 3], [0.3, 3], [1.1, 1.5]],
    "case2_periodic_orbit.dat": [[1, 1], [0.5, 0.5], [2, 2], [5, 5], [1, 3], [3, 1], [10, 20], [0.3, 0.6]],
  };
  for (const [file, want] of Object.entries(targets)) {
    const rows = lines(file).filter((l) => l.trim() !== "").map((l) => l.trim().split(/\s+/));
    for (const [m1, m2] of want) {
      const r = rows.find((x) => Number(x[0]) === m1 && Number(x[1]) === m2);
      if (r === undefined) { console.log(`  ${file}: no orbit with m = (${m1}, ${m2}, 1)`); continue; }
      orbits.push({
        name: `${file.startsWith("case1") ? "case 1" : "case 2"}: m = (${m1}, ${m2}, ${Number(r[2])})`,
        masses: r.slice(0, 3).map(Number), kind: "li-collinear", x1: r[3]!, v1: r[4]!, v2: r[5]!, period: r[6]!, rotation: r[7]!,
      });
    }
  }
  write({
    id: "liao-li-yang-2022-bhh-satellites",
    title: "Liao, Li & Yang 2022: BHH satellites (sample)",
    source: "S. Liao, X. Li, Y. Yang, \"Three-body problem — from Newton to supercomputer plus machine learning\", arXiv:2106.11010 (2022). A sample of the data files roadmap/Data/case{1,2}_periodic_orbit.dat (16 digits).",
    links: [
      { label: "arXiv:2106.11010", url: "https://arxiv.org/abs/2106.11010" },
      { label: "data", url: "https://github.com/sjtu-liao/three-body" },
    ],
    masses: [1, 1, 1],
    notes: "Relative periodic: y(T) = R(θ) y(0), one θ per family (case 1: θ = 0.3831608876556280, 29,150 orbits; case 2: θ = 0.0105056462558377, 35,895 orbits). Same collinear form as Li & Liao. Sample: a few mass pairs per family.",
    orbits,
  });
}

// --- Janković, Dmitrašinović & Šuvakov 2020: retrograde BHH satellites, Tables 3–6 ----------------
{
  // One table of 99 orbits continued over four pages; on one page it sits beside the body text.
  const re = /(?:^|\s)(\d+)\s+([\d.]+)\s+([\d.]+)\s+(-?[\d.]+)\s+([\d.]+)\s+(\d+)\s+[\d.]+E-?\d+$/;
  const orbits: InitialCondition[] = [], set0 = { id: "jankovic", title: "", source: "", masses: [1, 1, 1] };
  for (const l of lines("MJankovic_2020_CPC.txt")) {
    const m = re.exec(minus(l.trim()));
    if (m === null) continue;
    const [, nr, L, a, c, T, k] = m as unknown as string[];
    const ic: InitialCondition = { name: `#${nr}, L = ${L}, k = ${k}`, kind: "jacobi-collinear", L: L!, a: a!, c: c!, period: T! };
    // The paper gives no rotation angle: fit θ with y(T) ≈ R(θ) y(0).
    const { theta, closure } = fitRotation({ ...set0, orbits: [ic] }, ic, Number(T));
    orbits.push({ ...ic, rotation: theta.toPrecision(10), computed: ["rotation"], notes: `θ fitted by us; closure after rotating ${closure.toExponential(1)} (DOP853, tol 1e-13).` });
  }
  check(orbits.length === 99 && orbits.every((o, i) => o.name.startsWith(`#${i + 1},`)), `Janković Tables 3–6: rows 1…99, got ${orbits.length}`);
  write({
    id: "jankovic-2020-bhh-satellites",
    title: "Janković, Dmitrašinović & Šuvakov 2020: BHH satellites",
    source: "M. R. Janković, V. Dmitrašinović, M. Šuvakov, \"A guide to hunting periodic three-body orbits with non-vanishing angular momentum\", Comput. Phys. Commun. 250 (2020) 107052, Tables 3–6 (99 retrograde BHH satellites, 12 digits).",
    links: [
      { label: "paper (PDF)", url: "https://www.scl.rs/papers/MJankovic_2020_CPC.pdf" },
      { label: "record", url: "https://pub.ipb.ac.rs/handle/123456789/132" },
    ],
    masses: [1, 1, 1],
    notes: "Equal masses. Jacobi vectors ρ = (r1 − r2)/√2 = (a, 0), λ = (r1 + r2 − 2r3)/√6 = (1, 0), ρ̇ = (0, c), λ̇ = (0, d) with d = L − ac. Relative periodic; the paper does not give θ, so θ is fitted by us.",
    orbits,
  });
}

// --- Alex's Orbit: fit the period and rotation ------------------------------------------------
{
  const file = new URL("alexs-orbit.json", OUT), set = JSON.parse(readFileSync(file, "utf8")) as InitialConditionSet;
  const ic = set.orbits[0]!;
  // Golden-section search on the closure (after the best rotation) near T ≈ 10.12656.
  let lo = 10.1260, hi = 10.1270;
  const g = (Math.sqrt(5) - 1) / 2, f = (T: number) => fitRotation(set, ic, T).closure;
  let x1 = hi - g * (hi - lo), x2 = lo + g * (hi - lo), f1 = f(x1), f2 = f(x2);
  for (let it = 0; it < 60; it++) {
    if (f1 < f2) { hi = x2; x2 = x1; f2 = f1; x1 = hi - g * (hi - lo); f1 = f(x1); }
    else { lo = x1; x1 = x2; f1 = f2; x2 = lo + g * (hi - lo); f2 = f(x2); }
  }
  const T = (lo + hi) / 2, { theta, closure } = fitRotation(set, ic, T);
  console.log(`Alex's Orbit: T = ${T}, θ = ${theta} (${(theta * 180 / Math.PI).toFixed(4)}°), closure ${closure.toExponential(2)}`);
  const { period: _p, rotation: _r, computed: _c, ...rest } = ic;
  write({
    ...set,
    orbits: [{ ...rest, period: T.toPrecision(12), rotation: theta.toPrecision(12), computed: ["period", "rotation"],
      notes: `Period and rotation fitted by us: minimize |y(T) − R(θ) y(0)| over T and θ (DOP853 tol 1e-13; closure after rotating ${closure.toExponential(1)}). The orbit starts at a close approach (bodies 0 and 1 are 7.6e-4 apart at speed ~37), so this closure depends strongly on the integrator tolerance.` }],
  });
}

// Sanity: every entry written parses and has a period.
for (const id of ["hristov-2022-trivial-choreographies", "simo-choreographies", "li-liao-2018-free-fall", "li-li-liao-2020-unequal-masses"]) {
  const set = JSON.parse(readFileSync(new URL(`${id}.json`, OUT), "utf8")) as InitialConditionSet;
  for (const ic of set.orbits) { initialState(set, ic); check(runLength(ic).period !== undefined, `${id} / ${ic.name} has a period`); }
}
