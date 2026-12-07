// Fixed-step integrators for the two-body problem (lesson 11), to compare accuracy and long-term
// behaviour: explicit Euler (order 1), symplectic Euler (order 1, symplectic), velocity Verlet
// (order 2, symplectic, time-reversible) and classical RK4 (order 4; the engine's rk4TwoBody).
// Symplectic methods keep the energy error bounded over long times; non-symplectic ones drift.
import { MU_EARTH } from "./constants";
import { rk4TwoBody, specificEnergy, type OrbitState } from "./orbit";
import { add, norm, scale, type Vec3 } from "./vec";

export type Integrator = "euler" | "symplectic-euler" | "verlet" | "rk4";
export const INTEGRATORS: readonly { id: Integrator; label: string; order: number; symplectic: boolean }[] = [
  { id: "euler", label: "Explicit Euler", order: 1, symplectic: false },
  { id: "symplectic-euler", label: "Symplectic Euler", order: 1, symplectic: true },
  { id: "verlet", label: "Velocity Verlet", order: 2, symplectic: true },
  { id: "rk4", label: "Runge–Kutta 4", order: 4, symplectic: false },
];

const accel = (r: Vec3, mu: number): Vec3 => scale(r, -mu / norm(r) ** 3);

// #region excerpt:integrators
export function step(method: Integrator, s: OrbitState, h: number, mu = MU_EARTH): OrbitState {
  switch (method) {
    case "euler": return { r: add(s.r, scale(s.v, h)), v: add(s.v, scale(accel(s.r, mu), h)) };
    case "symplectic-euler": { const v = add(s.v, scale(accel(s.r, mu), h)); return { r: add(s.r, scale(v, h)), v }; }
    case "verlet": {
      const a0 = accel(s.r, mu);
      const r = add(add(s.r, scale(s.v, h)), scale(a0, (h * h) / 2));
      return { r, v: add(s.v, scale(add(a0, accel(r, mu)), h / 2)) };
    }
    case "rk4": return rk4TwoBody(s, h);
  }
}
// #endregion excerpt:integrators

export interface IntegrationRun { t: number[]; states: OrbitState[]; energyError: number[]; evaluations: number }

/** Propagates for `duration` seconds, keeping about `keep` samples (always the first and the last). */
export function integrate(method: Integrator, s0: OrbitState, duration: number, h: number, keep = 400, mu = MU_EARTH): IntegrationRun {
  if (!(h > 0)) throw new Error("Step must be positive.");
  const n = Math.ceil(duration / h - 1e-9), every = Math.max(1, Math.floor(n / keep));
  const e0 = specificEnergy(s0);
  const out: IntegrationRun = { t: [0], states: [s0], energyError: [0], evaluations: 0 };
  const perStep = { euler: 1, "symplectic-euler": 1, verlet: 1, rk4: 4 }[method];
  let s = s0, t = 0;
  for (let k = 1; k <= n; k++) {
    const hk = Math.min(h, duration - t);
    s = step(method, s, hk, mu);
    t += hk;
    out.evaluations += perStep;
    if (k % every === 0 || k === n) { out.t.push(t); out.states.push(s); out.energyError.push(Math.abs((specificEnergy(s) - e0) / e0)); }
  }
  return out;
}
