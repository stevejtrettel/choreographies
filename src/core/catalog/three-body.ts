// Known periodic orbits of the planar equal-mass three-body problem (G = 1),
// as data. Every entry is checked to close after one period by
// test/catalog.test.ts. See docs/plans/literature.md §2 and §5.

export interface PlanarOrbit {
  readonly id: string;
  readonly name: string;
  readonly masses: readonly number[];
  /** Initial positions, body-major [x0, y0, x1, y1, …]. */
  readonly q0: readonly number[];
  /** Initial velocities, same layout. */
  readonly v0: readonly number[];
  readonly period: number;
  /** Coordinates in the Šuvakov–Dmitrašinović initial-condition plane, if the orbit lies in it. */
  readonly plane?: { readonly vx: number; readonly vy: number };
  readonly source: string;
}

/**
 * The Šuvakov–Dmitrašinović family of initial conditions: bodies at (−1, 0),
 * (1, 0), (0, 0); bodies 0 and 1 move with velocity (vx, vy), body 2 with
 * −2(vx, vy). Zero momentum, zero angular momentum, and energy
 * E = −5/2 + 3(vx² + vy²), so bound orbits have vx² + vy² < 5/6.
 */
export function suvakovState(vx: number, vy: number): { q0: number[]; v0: number[] } {
  return { q0: [-1, 0, 1, 0, 0, 0], v0: [vx, vy, vx, vy, -2 * vx, -2 * vy] };
}

export function suvakovEnergy(vx: number, vy: number): number {
  return -2.5 + 3 * (vx * vx + vy * vy);
}

const LI_LIAO = "Li & Liao 2017, arXiv:1705.00527 (supplementary tables); 10-digit values";

function inPlane(id: string, name: string, vx: number, vy: number, period: number, source = LI_LIAO): PlanarOrbit {
  return { id, name, masses: [1, 1, 1], ...suvakovState(vx, vy), period, plane: { vx, vy }, source };
}

// Rotating Eights §4.4: bodies 0, 1 at ±q, body 2 at the origin with velocity v,
// bodies 0, 1 with −v/2. Period 2π. Closes to ~2e-13.
const E8_Q = [0.965631465375792, 0.241991664955778];
const E8_V = [-0.934516204162903, 0.866687230530148];

export const threeBodyOrbits: readonly PlanarOrbit[] = [
  {
    id: "figure-eight",
    name: "figure-eight",
    masses: [1, 1, 1],
    q0: [E8_Q[0]!, E8_Q[1]!, -E8_Q[0]!, -E8_Q[1]!, 0, 0],
    v0: [-E8_V[0]! / 2, -E8_V[1]! / 2, -E8_V[0]! / 2, -E8_V[1]! / 2, E8_V[0]!, E8_V[1]!],
    period: 2 * Math.PI,
    source: "Chenciner, Féjoz, Montgomery, Rotating Eights I, §4.4 (15 digits)",
  },
  inPlane("figure-eight-ll", "figure-eight (Šuvakov plane)", 0.3471168881, 0.5327249454, 6.3259139829),
  inPlane("butterfly-1", "butterfly I", 0.3068934205, 0.1255065670, 6.2346748391),
  inPlane("moth-1", "moth I", 0.4644451728, 0.3960600146, 14.8943051743),
  inPlane("yin-yang-1", "yin-yang I", 0.2827020949, 0.3272089716, 10.9633031497),
  inPlane("butterfly-3", "butterfly III", 0.4059155671, 0.2301631260, 13.8671234361),
  inPlane("goggles", "goggles", 0.0833000718, 0.1278892555, 10.4648495256),
  inPlane("dragonfly", "dragonfly", 0.0805842255, 0.5888360898, 21.2723373956),
  inPlane("moth-2", "moth II", 0.4391659182, 0.4529676431, 28.6692709402),
  inPlane("moth-3", "moth III", 0.3834435199, 0.3773636946, 25.8392363356),
  inPlane("bumblebee", "bumblebee", 0.1842784887, 0.5871881740, 63.5343529785),
];
