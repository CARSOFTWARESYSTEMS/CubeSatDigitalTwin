// The valley at six moments of the film: before, during and above the flood, measured, mapped, and afterwards.
import { lerp, seg, type CamKey } from "../../cinema/timeline";
import { cues, durationOf } from "../cues";
import { PIXEL } from "../reach";
import { VILLAGE } from "../valley-field";
import { ascent } from "./ascent";
import { M, valley } from "./valley";

const D = durationOf, c4 = cues(4), c8 = cues(8), V = [VILLAGE[0] / M, VILLAGE[1] / M] as const;
export const FLOOD = 4.35;
const hill = (t: number, x: number, up: number, z: number, look: CamKey["look"], fov = 34): CamKey => ({ t, pos: [x, up, z], look, fov });

/** Morning, from the hillside above the village. */
export const morning = valley({
  id: "cd-morning", posterS: 9, revealS: D(3), onGround: true,
  cam: [hill(0, -15.5, 1.15, 17.5, [-7.5, 0.6, -12], 38), hill(D(3), -13.4, 0.95, 14.4, [-5.4, 0.5, -12], 38)],
  weather: () => ({ fog: 0.30 }),
});
/** Rain; the river comes over its banks. Close to the ground there is only the next stretch of water. */
export const flood = valley({
  id: "cd-flood", posterS: c4(2, 0.5), revealS: D(4), onGround: true,
  cam: [hill(0, V[0] - 0.9, 0.105, V[1] + 4.6, [V[0] - 2.6, 0.02, V[1] - 5], 42), hill(D(4), V[0] - 1.0, 0.080, V[1] + 3.7, [V[0] - 2.4, 0.03, V[1] - 5], 42)],
  weather: (t) => ({ storm: 1, rain: 1, fog: lerp(0.8, 1.7, seg(t, c4(1), c4(3))), mud: 1, level: lerp(1.6, FLOOD, seg(t, 0.4, c4(1, 0.8))) }),
});
/** Straight up from the village until the cloud closes. */
export const climb = valley({
  id: "cd-climb", posterS: 3.4, revealS: 7, onGround: false,
  cam: [{ t: 0, pos: [V[0] - 0.6, 0.18, V[1] + 4.2], look: [V[0] - 2.6, 0.02, V[1] - 5], fov: 42 }, { t: 2.0, pos: [V[0] - 0.2, 2.6, V[1] + 7], look: [V[0] - 4.5, 0, V[1] - 6], fov: 46 }, { t: 5.8, pos: [V[0] + 1.0, 17, V[1] + 17], look: [V[0] - 7, 0, V[1] - 6], fov: 48 }],
  weather: (t) => ({ storm: 1, rain: 1 - seg(t, 2.4, 4.4), fog: lerp(1.5, 0.10, seg(t, 0.2, 2.6)), mud: 1, level: FLOOD, veil: seg(t, 4.3, 5.8) }),
});
const top = (t: number, x: number, h: number, z: number, lz: number, fov = 34): CamKey => ({ t, pos: [x, h, z], look: [x * 0.9, 0, lz], fov });
/** Clear sky, from above: the strip, the size of a picture element, the time. */
export const measured = valley({
  id: "cd-measured", posterS: c8(2, 0.6), revealS: D(8), keepAspect: 1.5,
  cam: [top(0, 3, 62, 34, 1), top(c8(2) - 0.2, 3, 60, 31, 0), top(c8(2, 1), 4.5, 24, 13, 2.2), top(c8(3), 4.5, 25, 13.5, 2.2), top(D(8), 3.4, 56, 31, 0)],
  weather: (t) => ({ day: 1, fog: 0.05, level: 3.1, mud: 0.8, strip: [-1500, 1900, lerp(-5200, 5200, seg(t, c8(1) - 0.3, c8(1, 1) + 0.3)), seg(t, c8(0, 0.9), c8(1)) * (1 - 0.75 * seg(t, c8(3), c8(3, 1)))], pix: PIXEL(t), map: 0.9 * seg(t, c8(3, 0.2), c8(3, 1)) }),
});
/** Above the cloud: the same climb goes on until the Earth shows its curve. Real imagery of the Earth, not the valley. */
export const above = ascent({ id: "cd-above", posterS: 8, revealS: 15 });
/** The image becomes a map. */
export const mapped = valley({
  id: "cd-mapped", posterS: 5.5, revealS: 14, keepAspect: 1.5,
  cam: [top(0, 4, 60, 36, 0), top(14, 5.5, 42, 26, 1.2)],
  weather: (t) => ({ day: 1, fog: 0.05, level: FLOOD, mud: 1, map: seg(t, 0.8, 3.2) }),
});
/** Some days later: the water falls, the map is in use. */
export const after = valley({
  id: "cd-after", posterS: 7, revealS: 20, onGround: true,
  cam: [hill(0, 16.5, 1.9, 13.5, [3.5, 0, -7], 36), hill(20, 13.8, 1.35, 11.4, [2.2, 0.05, -8], 35)],
  weather: (t) => ({ fog: 0.24, mud: 0.9, level: lerp(3.5, 2.6, seg(t, 0, 18)), map: 0.85 * seg(t, 2, 4.4) * (1 - seg(t, 8.5, 11)) }),
});
/** Fields that return week after week (scene 41). */
export const fields = valley({
  id: "cd-fields", posterS: 3, revealS: 9, keepAspect: 1.5,
  cam: [top(0, 2, 34, 22, 1.5), top(9, 5, 31, 18, -1)],
  weather: () => ({ day: 1, fog: 0.05, level: 0 }),
});
