// Driver for live use: sample a solution at increasing times (e.g. animation
// frames) without shortening any step. See
// docs/decisions/2026-10-30-integrator-interface.md (rule 2).

import type { Stepper } from "./types.ts";

export type SampleStatus = "ok" | "stepTooSmall" | "tooManyRejections" | "tooManySteps";

/**
 * Advance `stepper` until its last step contains time `t`, then write y(t) into
 * `out` using dense output. Steps are never shortened to land on `t`, so
 * sampling doesn't change the integration.
 *
 * Times must not go backwards (relative to the direction of integration):
 * `t` must not lie before the start of the stepper's last step.
 *
 * If a step fails, `out` receives the last good state (at `stepper.t`) and the
 * failure status is returned.
 */
export function sampleAt(stepper: Stepper, t: number, out: Float64Array, maxSteps = 100_000): SampleStatus {
  const dir = Math.sign(stepper.hNext) || 1;
  if ((t - stepper.tPrev) * dir < 0) {
    throw new RangeError(`sampleAt(${t}): before the last step [${stepper.tPrev}, ${stepper.t}]; times must move forward`);
  }
  for (let steps = 0; (t - stepper.t) * dir > 0; steps++) {
    if (steps >= maxSteps) { out.set(stepper.y); return "tooManySteps"; }
    const status = stepper.step();
    if (status === "stepTooSmall" || status === "tooManyRejections") { out.set(stepper.y); return status; }
  }
  stepper.interpolate(t, out);
  return "ok";
}
