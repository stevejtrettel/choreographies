// The symmetries of equal-mass free fall (docs/plans/plane-coloring.md). Bodies at rest
// at (−1/2, 0), (1/2, 0) and z = (x, y): every z is the shape of a labeled triangle,
// and relabeling the bodies (6 permutations) or mirroring (y ↦ −y) gives the same
// motion relabeled or mirrored. The census triangle
//   x ≥ 0, y ≥ 0, (x + 1/2)² + y² ≤ 1,   i.e. r23 ≤ r13 ≤ r12 and y ≥ 0,
// is one of the 12 pieces the plane is cut into. foldFreeFall takes any z to its
// piece's image in the triangle, and says how the bodies were relabeled: the syzygy
// word at z is the word at the folded point with each letter k (a body) replaced by
// perm[k − 1] + 1 (mirroring leaves words alone).

export interface Fold {
  /** The folded point, in the census triangle. */
  x: number;
  y: number;
  /** Body k (0-based) of the folded start is body perm[k] of the original. */
  readonly perm: [number, number, number];
  /** Whether the fold mirrored (y ↦ −y). */
  mirrored: boolean;
}

/** Fold (x, y) into the census triangle. Writes into `out` if given (no allocation, for per-pixel use). */
export function foldFreeFall(x: number, y: number, out?: Fold): Fold {
  const f = out ?? { x: 0, y: 0, perm: [0, 1, 2], mirrored: false };
  const px = [-0.5, 0.5, x], py = [0, 0, y];
  // The side opposite each body: body 0 ↔ r12 (bodies 1, 2), body 1 ↔ r02, body 2 ↔ r01.
  const opp0 = Math.hypot(x - 0.5, y), opp1 = Math.hypot(x + 0.5, y), opp2 = 1;
  // New labels a, b, c: the bodies opposite the shortest, middle and longest sides
  // (so r_bc ≤ r_ac ≤ r_ab).
  let a = 0, b = 1, c = 2, oa = opp0, ob = opp1, oc = opp2, t: number;
  if (ob < oa) { t = a; a = b; b = t; t = oa; oa = ob; ob = t; }
  if (oc < ob) { t = b; b = c; c = t; t = ob; ob = oc; oc = t; }
  if (ob < oa) { t = a; a = b; b = t; t = oa; oa = ob; ob = t; }
  // The similarity taking body a to (−1/2, 0) and body b to (1/2, 0), at body c:
  // z' = −1/2 + (q_c − q_a) / (q_b − q_a).
  const ux = px[b]! - px[a]!, uy = py[b]! - py[a]!, vx = px[c]! - px[a]!, vy = py[c]! - py[a]!, n = ux * ux + uy * uy;
  f.x = -0.5 + (vx * ux + vy * uy) / n;
  f.y = (vy * ux - vx * uy) / n;
  f.mirrored = f.y < 0;
  if (f.mirrored) f.y = -f.y;
  f.perm[0] = a; f.perm[1] = b; f.perm[2] = c;
  return f;
}

/** The 12 copies: a relabeling (body k of the folded start is body perm[k] of the original) and whether mirrored. */
export const COPIES: readonly { readonly perm: readonly [number, number, number]; readonly mirrored: boolean }[] =
  ([[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as const).flatMap((perm) => [false, true].map((mirrored) => ({ perm, mirrored })));

/**
 * The inverse of folding: the point z of the plane whose fold is (x, y) in the triangle,
 * with relabeling perm and mirroring as given. Writes into out if given.
 */
export function unfoldFreeFall(x: number, y: number, perm: readonly number[], mirrored: boolean, out: [number, number] = [0, 0]): [number, number] {
  // The folded start has bodies a' = (−1/2, 0), b' = (1/2, 0), c' = w (w = x ± iy). Its body k
  // is the original body perm[k]: so the original bodies 0, 1, 2 sit at the folded start's
  // bodies inv[0], inv[1], inv[2]; the original start is that triangle moved so its
  // bodies 0 and 1 are at (∓1/2, 0), and z is where its body 2 lands.
  const wy = mirrored ? -y : y;
  const qx = [-0.5, 0.5, x], qy = [0, 0, wy];
  const inv = [0, 0, 0];
  for (let k = 0; k < 3; k++) inv[perm[k]!] = k;
  const ax = qx[inv[0]!]!, ay = qy[inv[0]!]!, bx = qx[inv[1]!]!, by = qy[inv[1]!]!, cx = qx[inv[2]!]!, cy = qy[inv[2]!]!;
  const ux = bx - ax, uy = by - ay, vx = cx - ax, vy = cy - ay, n = ux * ux + uy * uy;
  out[0] = -0.5 + (vx * ux + vy * uy) / n;
  out[1] = (vy * ux - vx * uy) / n;
  return out;
}

/** A word of the folded start, in the original labels. */
export function unfoldWord(word: string, perm: readonly [number, number, number]): string {
  let out = "";
  for (const ch of word) out += String(perm[Number(ch) - 1]! + 1);
  return out;
}
