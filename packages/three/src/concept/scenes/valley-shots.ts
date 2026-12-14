// The flood at ground level and from above. The valley on the ground is a place made for the film (plate.ts); what is seen
// from the height of a satellite is a real one: the flood of May 2022 in Assam, India (satellite.ts).
import { lerp, lin, seg, type V3 } from "../../cinema/timeline";
import { cues, durationOf } from "../cues";
import { PIXELS } from "../reach";
import afterInfo from "../plates/after.json";
import aerialInfo from "../plates/aerial.json";
import floodInfo from "../plates/flood.json";
import morningInfo from "../plates/morning.json";
import { ascent } from "./ascent";
import { plate } from "./plate";
import { fly, satellite } from "./satellite";

const D = durationOf, c4 = cues(4), c8 = cues(8);
export const FLOOD = 4.25;
const RAINY: V3 = [0.42, 0.46, 0.49], SILT: V3 = [0.16, 0.12, 0.072];

/** Morning, from the hillside above the village. */
export const morning = plate({
  id: "cd-morning", name: "morning", info: morningInfo, posterS: 9, revealS: D(3),
  cam: (t) => { const k = lin(t, 0, D(3) + 2); return { right: lerp(-1.6, 1.4, k), up: lerp(0.5, 0, k), ahead: lerp(0, 3.4, k), yaw: lerp(1.4, -1.2, k), pitch: lerp(-1.4, -2.2, k), fov: 40, tallYaw: 9 }; },
  weather: () => ({ level: 0, waves: 0.22, water: [0.085, 0.085, 0.07], haze: 0.16, mist: 0.55, mistTop: 9, air: [0.60, 0.66, 0.76], glow: [1.55, 0.98, 0.58], wind: 0.45 }),
});
/** Rain; the river comes over its banks, the fields and the road. Close to the ground there is only the next stretch of water. */
export const flood = plate({
  id: "cd-flood", name: "flood", info: floodInfo, posterS: c4(2, 0.5), revealS: D(4),
  cam: (t) => ({ right: lerp(-0.2, 1, lin(t, 0, D(4) + 2)), up: 0.1 * Math.sin(t * 0.5), ahead: lerp(0, 1.6, lin(t, 0, D(4) + 2)), yaw: lerp(0.2, -1.2, lin(t, 0, D(4) + 2)), pitch: 1.2, fov: 45, tallYaw: 11 }),
  weather: (t) => ({ level: lerp(1.7, FLOOD, seg(t, 0.2, c4(1, 0.8))), waves: 0.75, water: SILT, haze: lerp(0.25, 0.8, seg(t, c4(1), c4(3))), rain: lerp(0.7, 1, seg(t, 0, 3)), wind: 1, air: RAINY, glow: RAINY }),
});
/** Up from the village until the cloud closes. More than about 3 m above the place the picture was made from, its trees would stretch. */
export const climb = plate({
  id: "cd-climb", name: "aerial", info: aerialInfo, posterS: 2.6, revealS: 6,
  cam: (t) => { const k = seg(t, -1, 6.5); return { right: lerp(-1.2, 0.8, k), up: lerp(-2.2, 3, k), ahead: lerp(2.4, -1, k), yaw: lerp(0.8, -0.6, k), pitch: lerp(0.4, -2.4, k), fov: lerp(43, 48, k), tallYaw: 4 }; },
  weather: (t) => ({ level: FLOOD, waves: 0.5, water: SILT, haze: lerp(0.5, 0.9, seg(t, 2, 5)), rain: 1 - seg(t, 2.0, 4.0), wind: 0.7, air: RAINY, glow: RAINY, veil: seg(t, 3.5, 5.1) }),
});
/** Out of the cloud: the same water, over a whole region, and the country around it. */
export const region = satellite({
  id: "cd-region", posterS: 3.6, revealS: 6.4, portrait: [-0.6, 0, 0.9],
  cam: fly([[-1.5, 9, 2.6, 1.8, 0.34], [2.5, 19, 1.2, 0.8, 0.30], [9, 52, -1.8, -1.0, 0.18]]),
  state: (t) => ({ veil: 1 - seg(t, 0.1, 1.9) }),
});
/** Higher still, until the Earth shows its curve. */
export const above = ascent({ id: "cd-above", posterS: 8, revealS: 15 });
/** From above: the strip of one pass, the size of a picture element, the time. */
export const measured = satellite({
  id: "cd-measured", posterS: c8(2, 0.6), revealS: D(8), portrait: [0, 0, 0.9],
  cam: fly([[-3, 27, -3.4, 4.4, 0.28], [c8(1) - 0.6, 21, 0.2, 1.6, 0.22], [c8(2) + 0.9, 4.9, 2.70, 2.85, 0.06], [c8(2) + 2.9, 4.2, 2.80, 3.00, 0.05], [c8(3, 1) + 3.2, 13, 2.2, 1.9, 0.09], [D(8) + 3, 19, 1.4, 0.6, 0.14]]),
  state: (t) => ({ strip: [1.0, 4.4, lerp(-9, 11, seg(t, c8(0, 1) - 0.1, c8(1, 1) + 0.2)), seg(t, c8(0, 0.95), c8(1)) * (1 - seg(t, c8(1, 1) - 0.1, c8(2) + 0.1))], pix: PIXELS(t), map: seg(t, c8(2) + 3.0, c8(3, 1) + 0.6) }),
});
/** What the spacecraft's camera would see: the ground moves past, and one image is taken. */
export const taken = satellite({
  id: "cd-taken", posterS: 2.6, revealS: 4, portrait: [0, 0, 0.8],
  cam: fly([[-3, 21, -1.4, 2.2, 0.10], [7, 20, 3.0, -0.9, 0.08]]),
  state: (t) => ({ frame: [1.1, 0.4, 5.6, 3.7], framed: seg(t, 1.5, 2.1) }),
});
/** The image becomes a map. */
export const mapped = satellite({
  id: "cd-mapped", posterS: 5.5, revealS: 14, portrait: [0, 0, 0.82],
  cam: fly([[-3, 21, 1.8, 1.0, 0.16], [17, 12.4, 2.8, 2.1, 0.07]]),
  state: (t) => ({ map: seg(t, 0.8, 3.2) }),
});
/** Some days later: the water falls, the map is in use. */
export const after = plate({
  id: "cd-after", name: "after", info: afterInfo, posterS: 7, revealS: 20,
  cam: (t) => { const k = lin(t, 0, 18); return { right: lerp(1.6, -1.8, k), up: lerp(1.2, -0.9, k), ahead: lerp(-2, 6, k), yaw: lerp(-1.4, 1.5, k), pitch: lerp(-1.2, -2.4, k), fov: 40, tallYaw: 3 }; },
  weather: (t) => ({ level: lerp(3.35, 2.5, seg(t, 0, 18)), waves: 0.28, water: [0.15, 0.115, 0.07], haze: 0.14, wind: 0.5, air: [0.50, 0.60, 0.74], glow: [0.75, 0.74, 0.70], map: 0.9 * seg(t, 2, 4.4) * (1 - seg(t, 8.5, 11)) }),
});
/** The same fields on two dates: February, and the flood in May. */
export const fields = satellite({
  id: "cd-fields", dry: true, posterS: 4.6, revealS: 9, portrait: [0, 0, 0.85],
  cam: fly([[-3, 18.5, -0.9, 1.9, 0.12], [12, 14, 0.9, 2.7, 0.08]]),
  state: (t) => ({ wipe: lerp(-9, 14, seg(t, 1.6, 6.4)) }),
});
