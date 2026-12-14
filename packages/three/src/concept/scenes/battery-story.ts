// The battery's story as flights: the rehearsals (25), the extra load (26), the same line in telemetry (42), the search
// for its cause (43) and the recovery (44).
import { seg } from "../../cinema/timeline";
import { cues, durationOf } from "../cues";
import { REACH } from "../reach";
import { flight } from "./flight";

const c26 = cues(26), c42 = cues(42), c43 = cues(43), c44 = cues(44), D = durationOf;

export const rehearse = flight({
  id: "cd-rehearse", posterS: D(25) - 1.5, revealS: D(25), phase: [[0, 0.02], [D(25), 0.24]], lon: 74, ground: "arabian",
  cam: [{ t: 0, pos: [0.62, 0.22, 0.72], look: [0, -0.098, 0], fov: 30 }, { t: D(25), pos: [0.80, 0.26, 0.50], look: [0, -0.098, 0], fov: 30 }],
  run: (s, t) => ({ trace: s.expected, x: 1 + 0.2 * (t / D(25)) }), model: () => 1, open: () => 0.55,
});
export const drain = flight({
  id: "cd-drain", posterS: c26(3, 1), revealS: D(26), phase: [[0, 0.285], [c26(1), 0.312], [D(26), 0.60]], lon: 74,
  cam: [{ t: 0, pos: [0.66, 0.24, 0.62], look: [0, -0.098, 0], fov: 30 }, { t: c26(2), pos: [0.50, 0.24, 0.52], look: [-0.005, -0.098, 0], fov: 30 }, { t: D(26), pos: [0.44, 0.25, 0.55], look: [-0.005, -0.098, 0], fov: 30 }],
  run: (s, t) => ({ trace: s.drain, x: REACH[26](t) }), model: () => 1, open: (t) => seg(t, c26(1) + 0.4, c26(1, 0.7)), fault: (t) => seg(t, c26(1, 0.45), c26(1, 0.9)),
});
export const differs = flight({
  id: "cd-differs", posterS: c42(2, 1), revealS: D(42), phase: [[0, 0.285], [c42(1), 0.32], [D(42), 0.52]], lon: 74,
  cam: [{ t: 0, pos: [0.66, 0.24, 0.62], look: [0, -0.098, 0], fov: 30 }, { t: D(42), pos: [0.58, 0.25, 0.62], look: [0, -0.098, 0], fov: 30 }],
  run: (s, t) => ({ trace: s.drain, x: REACH[42](t) }), open: () => 0, link: (t) => ({ up: 0, down: seg(t, 1, 2.5), front: 1 }),
});
export const suspects = flight({
  id: "cd-suspects", posterS: c43(3, 1), revealS: D(43), phase: [[0, 0.40], [D(43), 0.62]], lon: 74,
  cam: [{ t: 0, pos: [0.50, 0.26, 0.60], look: [0, -0.098, 0], fov: 30 }, { t: D(43), pos: [0.62, 0.25, 0.46], look: [0, -0.098, 0], fov: 30 }],
  run: (s) => ({ trace: s.drain, x: 2.5 }), model: (t) => seg(t, c43(1), c43(1, 0.6)), open: (t) => seg(t, c43(1), c43(1, 0.8)), fault: (t) => seg(t, c43(2, 0.8), c43(2, 1)),
});
export const recover = flight({
  id: "cd-recover", posterS: c44(3, 1) + 1.4, revealS: D(44), phase: [[0, 0.60], [c44(2), 0.665], [c44(3), 0.70], [c44(3, 0.8), 0.76], [D(44), 0.98]], lon: 74, ground: "india",
  cam: [{ t: 0, pos: [0.52, 0.25, 0.56], look: [0, -0.098, 0], fov: 30 }, { t: c44(2), pos: [0.50, 0.24, 0.66], look: [0.01, -0.098, 0], fov: 31 }, { t: D(44), pos: [0.74, 0.27, 0.42], look: [0, -0.098, 0], fov: 31 }],
  run: (s, t) => (t < c44(3) ? { trace: s.drain, x: 3.6 } : { trace: s.options.find((o) => o.id === "reduce")!.trace, x: REACH[44](t) }),
  model: (t) => 1 - seg(t, c44(1, 0.8), c44(2)), open: (t) => 1 - 0.6 * seg(t, c44(4), c44(4, 1)), fault: (t) => 1 - seg(t, c44(3), c44(3, 0.35)),
  link: (t) => ({ up: seg(t, c44(2, 0.3), c44(2, 0.8)) * (1 - seg(t, c44(3, 0.2), c44(3, 0.5))), down: seg(t, c44(3, 0.5), c44(3, 0.9)), front: seg(t, c44(2, 0.3), c44(3)) }),
});
