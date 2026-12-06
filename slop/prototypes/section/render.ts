// The render passes' lattice (survey.ts --pass, docs/plans/handoff-island-render.md): shared by the
// survey and its progress server.

export interface Start { id: number; phase: string; x: number; y: number; i?: number; j?: number; save?: boolean }
/** box = [x0, x1, y0, y1]; h = pass 1's spacing. */
export interface Render { box: [number, number, number, number]; h: number; pass: number }

/**
 * A render pass's starts: x = x0 + i·h_p, y = y0 + j·h_p (i ≥ 0, j ≥ 1), h_p = h / 2^(p−1), without
 * the points of earlier passes (i, j both even, for p > 1). Pass 1 saves the orbits of i, j ≡ 0 (mod 8).
 */
export function makeRenderStarts({ box: [x0, x1, y0, y1], h, pass }: Render): Start[] {
  const hp = h / 2 ** (pass - 1), ni = Math.round((x1 - x0) / hp), nj = Math.round((y1 - y0) / hp);
  const out: Start[] = [];
  for (let j = 1; j <= nj; j++) for (let i = 0; i <= ni; i++) {
    if (pass > 1 && i % 2 === 0 && j % 2 === 0) continue;
    out.push({ id: out.length, phase: `pass${pass}`, x: Number((x0 + i * hp).toFixed(9)), y: Number((y0 + j * hp).toFixed(9)), i, j, save: pass === 1 && i % 8 === 0 && j % 8 === 0 });
  }
  return out;
}
