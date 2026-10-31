// Initial conditions as data, entered in the form a paper prints them.
// Each data file (data/ics/*.json) is an InitialConditionSet; each entry has a
// `kind` that says how to turn it into the state [q | v] (docs/plans/plan.md).
// Numbers may be strings, so long published digits are kept verbatim.

type Num = number | string;

interface Common {
  readonly name: string;
  /** Period, if the source gives one (or a candidate period). */
  readonly period?: Num;
  /** Suggested run length when there is no period. */
  readonly duration?: Num;
  readonly notes?: string;
}

export type InitialCondition = Common & (
  | { readonly kind: "cartesian"; readonly q: readonly Num[]; readonly v: readonly Num[] }
  /** All bodies on the x-axis with vertical velocities: q_i = (x_i, 0), v_i = (0, ẏ_i). */
  | { readonly kind: "collinear-vertical"; readonly x: readonly Num[]; readonly ydot: readonly Num[] }
  /** Šuvakov–Dmitrašinović: bodies at (−1,0), (1,0), (0,0); velocities v, v, −2v with v = (vx, vy). */
  | { readonly kind: "suvakov"; readonly vx: Num; readonly vy: Num }
  /** Li–Liao free fall (brake orbits): bodies at rest at (−1/2, 0), (1/2, 0), (x, y). */
  | { readonly kind: "free-fall"; readonly x: Num; readonly y: Num }
);

export interface InitialConditionSet {
  readonly id: string;
  readonly title: string;
  /** Where the numbers come from (paper, table, date received). */
  readonly source: string;
  readonly masses: readonly Num[];
  readonly notes?: string;
  readonly orbits: readonly InitialCondition[];
}

const num = (x: Num, what: string): number => {
  const v = typeof x === "number" ? x : Number(x.replace(/\s+/g, ""));
  if (!Number.isFinite(v)) throw new RangeError(`${what}: not a number: ${String(x)}`);
  return v;
};

/** Masses and the state [q | v] (length 4N) of one entry of a set. */
export function initialState(set: InitialConditionSet, ic: InitialCondition): { masses: number[]; y0: Float64Array } {
  const masses = set.masses.map((m, i) => num(m, `${set.id} mass ${i}`));
  const N = masses.length, y0 = new Float64Array(4 * N), where = `${set.id} / ${ic.name}`;
  const expect = (arr: readonly Num[], len: number, what: string) => {
    if (arr.length !== len) throw new RangeError(`${where}: ${what} has length ${arr.length}, expected ${len}`);
  };
  switch (ic.kind) {
    case "cartesian":
      expect(ic.q, 2 * N, "q"); expect(ic.v, 2 * N, "v");
      ic.q.forEach((x, k) => { y0[k] = num(x, `${where} q[${k}]`); });
      ic.v.forEach((x, k) => { y0[2 * N + k] = num(x, `${where} v[${k}]`); });
      break;
    case "collinear-vertical":
      expect(ic.x, N, "x"); expect(ic.ydot, N, "ydot");
      for (let i = 0; i < N; i++) {
        y0[2 * i] = num(ic.x[i]!, `${where} x[${i}]`);
        y0[2 * N + 2 * i + 1] = num(ic.ydot[i]!, `${where} ydot[${i}]`);
      }
      break;
    case "suvakov": {
      if (N !== 3) throw new RangeError(`${where}: the Šuvakov form is for three bodies`);
      const vx = num(ic.vx, `${where} vx`), vy = num(ic.vy, `${where} vy`);
      y0.set([-1, 0, 1, 0, 0, 0, vx, vy, vx, vy, -2 * vx, -2 * vy]);
      break;
    }
    case "free-fall": {
      if (N !== 3) throw new RangeError(`${where}: the free-fall form is for three bodies`);
      y0.set([-0.5, 0, 0.5, 0, num(ic.x, `${where} x`), num(ic.y, `${where} y`)]); // velocities stay 0
      break;
    }
  }
  return { masses, y0 };
}

/** Period or suggested duration of an entry, as a number (undefined if neither is given). */
export function runLength(ic: InitialCondition): { period?: number; duration?: number } {
  return {
    ...(ic.period !== undefined ? { period: num(ic.period, `${ic.name} period`) } : {}),
    ...(ic.duration !== undefined ? { duration: num(ic.duration, `${ic.name} duration`) } : {}),
  };
}
