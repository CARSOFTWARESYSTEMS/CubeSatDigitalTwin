// Colour scale for the L1 thermal view. The L1 model has ONE thermal node, so the
// whole spacecraft gets one colour: the scene shows the node temperature, never a
// temperature field. The temperature itself comes from the engine's trajectory.

/** Colour-scale range in °C (a display choice, not a model limit). */
export const THERMAL_RANGE_C: readonly [number, number] = [-40, 60];

const STOPS: readonly [number, [number, number, number]][] = [
  [0, [49, 54, 149]],
  [0.25, [69, 117, 180]],
  [0.45, [116, 173, 209]],
  [0.6, [254, 224, 144]],
  [0.8, [244, 109, 67]],
  [1, [165, 0, 38]],
];

/** Hex colour for a temperature in °C on the THERMAL_RANGE_C scale (clamped). */
export function temperatureColor(tempC: number): string {
  const [lo, hi] = THERMAL_RANGE_C;
  const x = Math.min(1, Math.max(0, (tempC - lo) / (hi - lo)));
  let i = 0;
  while (i < STOPS.length - 2 && x > STOPS[i + 1]![0]) i++;
  const [x0, c0] = STOPS[i]!, [x1, c1] = STOPS[i + 1]!;
  const f = (x - x0) / (x1 - x0 || 1);
  const ch = (k: number) => Math.round(c0[k]! + (c1[k]! - c0[k]!) * f).toString(16).padStart(2, "0");
  return `#${ch(0)}${ch(1)}${ch(2)}`;
}

/** CSS gradient matching the colour scale, for legends. */
export const THERMAL_GRADIENT_CSS = `linear-gradient(90deg, ${STOPS.map(([x, c]) => `rgb(${c.join(",")}) ${x * 100}%`).join(", ")})`;
