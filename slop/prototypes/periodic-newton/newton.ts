// Newton in 2D for a zero of H_k(x, y). See NOTES.md §5.
//
// Each step: H at (x, y); the Jacobian's columns ∂H/∂x, ∂H/∂y by central differences with
// step h (NOTES §2: h = 1e-6); solve the 2×2 system J δ = −H; (x, y) ← (x, y) + δ.
// Plain Newton: no safeguards yet. Stops when |H| < target, or after maxSteps.
// onStep sees every iterate as it is made (so a caller keeps the path even if a run stops).

import { H } from "./h.ts";

export interface Iterate { x: number; y: number; residual: number }
export interface NewtonResult extends Iterate { converged: boolean; iterates: Iterate[] }

const size = (v: number[]) => Math.max(Math.abs(v[0]!), Math.abs(v[1]!));

export function newton(x: number, y: number, k: number, { h = 1e-6, target = 1e-11, maxSteps = 15, onStep }: { h?: number; target?: number; maxSteps?: number; onStep?: (it: Iterate) => void } = {}): NewtonResult {
  let f = H(x, y, k);
  const iterates: Iterate[] = [{ x, y, residual: size(f) }];
  onStep?.(iterates[0]!);
  while (size(f) >= target && iterates.length <= maxSteps) {
    // Jacobian columns.
    const px = H(x + h, y, k), mx = H(x - h, y, k), py = H(x, y + h, k), my = H(x, y - h, k);
    const a = (px[0] - mx[0]) / (2 * h), b = (py[0] - my[0]) / (2 * h); // row 1: ∂ẋ′/∂x, ∂ẋ′/∂y
    const c = (px[1] - mx[1]) / (2 * h), d = (py[1] - my[1]) / (2 * h); // row 2: ∂ẏ′/∂x, ∂ẏ′/∂y
    // Solve [a b; c d] δ = −f.
    const det = a * d - b * c;
    x += (-f[0] * d + b * f[1]) / det;
    y += (-a * f[1] + c * f[0]) / det;
    try { f = H(x, y, k); } catch (err) { onStep?.({ x, y, residual: NaN }); throw err; } // the landing point, where the run stopped
    iterates.push({ x, y, residual: size(f) });
    onStep?.(iterates[iterates.length - 1]!);
  }
  const last = iterates[iterates.length - 1]!;
  return { ...last, converged: last.residual < target, iterates };
}
