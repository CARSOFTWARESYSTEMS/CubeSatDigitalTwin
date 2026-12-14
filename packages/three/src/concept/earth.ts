// The Earth as a camera in orbit sees it. The engine's imagery is corrected for the air, which leaves bare land redder than
// any photograph from orbit; with the blue of the air over it, it turned purple. In the film the land is calmer and the
// blue of the air a little nearer to cyan. Only the film's own sky is changed, not the engine's.
import type { ShaderMaterial } from "three";
import type { Sky } from "../cinema/sky";

const RULES = [
  ["if (uHas < 0.5) {", "{ float dl = lum(day); float wh = smoothstep(0.08, 0.42, min(day.r, min(day.g, day.b))); day = mix(mix(vec3(dl), day, 0.66) * vec3(0.94, 1.04, 0.84), day, wh); }\n        if (uHas < 0.5) {"],
  ["L = (sr * BR * pr + sm * BM * pm) * 6.2;", "L = (sr * BR * pr * vec3(0.84, 1.16, 0.86) + sm * BM * pm) * 6.2;"],
] as const;
export function asPhotographed(sky: Sky) {
  const m = (sky as unknown as { mat: ShaderMaterial }).mat;
  for (const [from, to] of RULES) if (m.fragmentShader.includes(from) && !m.fragmentShader.includes(to)) m.fragmentShader = m.fragmentShader.replace(from, to);
  m.needsUpdate = true; return sky;
}
