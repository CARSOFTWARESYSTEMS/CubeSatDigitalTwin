// Solar array, L1 (spec/models/solar.md):
//   P_face,k = S * A_cell,k * eta_cell * max(0, n_k . s) * (1 - shadow)
//   P_bus    = eta_conv * sum_k P_face,k
import type { Face } from "./spacecraft";

export interface SolarParams {
  irradianceWm2: number;
  cellEfficiency: number;
  conversionEfficiency: number;
}

export interface SolarOutput {
  /** Electrical power at the cells, per face, W. */
  perFaceW: number[];
  /** Sum at the cells, W. */
  rawW: number;
  /** Power delivered to the bus after conversion, W. */
  busW: number;
}

// #region excerpt:solar
export function solarArray(faces: readonly Face[], illumination: readonly number[], inShadow: boolean, p: SolarParams): SolarOutput {
  if (illumination.length !== faces.length) throw new Error("One illumination factor per face is required.");
  const perFaceW = faces.map((f, i) => {
    const c = illumination[i] ?? 0;
    if (c < 0 || c > 1 + 1e-12) throw new Error("Illumination factors must lie in [0, 1].");
    return inShadow ? 0 : p.irradianceWm2 * f.cellAreaM2 * p.cellEfficiency * c;
  });
  const rawW = perFaceW.reduce((s, x) => s + x, 0);
  return { perFaceW, rawW, busW: rawW * p.conversionEfficiency };
}
// #endregion excerpt:solar
