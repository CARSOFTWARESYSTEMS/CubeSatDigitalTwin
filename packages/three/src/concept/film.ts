// The 49 scenes as shots. Existing scene definitions of the cinema engine are used as they are, paced by the narration
// through the keys; the film's own definitions are in ./scenes. `c(i)` is the start of sentence i of the scene.
import { assembly } from "../cinema/scenes/assembly";
import { attitude } from "../cinema/scenes/attitude";
import { battery } from "../cinema/scenes/battery";
import { communication } from "../cinema/scenes/communication";
import { computer } from "../cinema/scenes/computer";
import { cubetwin } from "../cinema/scenes/cubetwin";
import { exploded } from "../cinema/scenes/exploded";
import { formFactors } from "../cinema/scenes/form-factors";
import { lifecycle } from "../cinema/scenes/lifecycle";
import { mission } from "../cinema/scenes/mission";
import { orbit } from "../cinema/scenes/orbit";
import { payload } from "../cinema/scenes/payload";
import { power } from "../cinema/scenes/power";
import { reveal } from "../cinema/scenes/reveal";
import { structure } from "../cinema/scenes/structure";
import { testing } from "../cinema/scenes/testing";
import { cues, durationOf } from "./cues";
import { differs, drain, recover, rehearse, suspects } from "./scenes/battery-story";
import { connected, digital, evidence, loop, machine, portrait, thread, trade, wonder } from "./scenes/craft-shots";
import { integrate } from "./scenes/integrate";
import { listening } from "./scenes/listening";
import { gates, layers, stranger } from "./scenes/link";
import { approach, launch, limb, observe, passing, relay, round, traffic, tumble } from "./scenes/space";
import { above, after, climb, fields, flood, mapped, measured, morning, region, taken } from "./scenes/valley-shots";
import type { FilmScene, Shot } from "./shots";

const D = durationOf;
const opening = limb("cd-limb", 46, 2.4, { exposure: 2.6 }), closing = limb("cd-limb-end", 70, 0.6, { exposure: 2.2, height: 0.02 });
/** The sunrise that the opening waits for. */
const sunrise = limb("cd-sunrise", 14, 5.5, { exposure: 1.7 });
const scene = (n: number, posterS: number, shots: Shot[], enter?: FilmScene["enter"]): FilmScene => ({ n, shots, posterS, ...(enter ? { enter } : {}) });

export const FILM: readonly FilmScene[] = Array.from({ length: 49 }, (_, i) => {
  const n = i + 1, c = cues(n), end = D(n);
  switch (n) {
    case 1: return scene(n, 8, [{ def: opening, at: 0 }]);
    case 2: return scene(n, 12, [{ def: reveal, at: 0, keys: [[0, 0], [7.4, 7], [end, 18]] }]);
    case 3: return scene(n, 9, [{ def: morning, at: 0 }]);
    case 4: return scene(n, c(2, 0.5), [{ def: flood, at: 0 }]);
    case 5: return scene(n, 13, [{ def: climb, at: 0 }, { def: region, at: 5.1, cut: true, keys: [[5.1, 0], [11.6, 6.4]] }, { def: above, at: 11.2, keys: [[11.2, 2.3], [end, 12.5]] }]);
    case 7: return scene(n, c(1, 0.9), [{ def: observe, at: 0 }, { def: taken, at: c(1, 0.32), keys: [[c(1, 0.32), 0], [c(2) - 0.2, c(2) - 0.2 - c(1, 0.32)]] }, { def: passing, at: c(2) - 0.2, keys: [[c(2) - 0.2, 0], [c(3), 4.4]] }, { def: mapped, at: c(3) - 0.2, keys: [[c(3) - 0.2, 0.4], [end, 6.5]] }]);
    case 8: return scene(n, c(2, 0.6), [{ def: measured, at: 0 }]);
    case 6: return scene(n, 12, [{ def: mission, at: 0, keys: [[0, 0], [end - 1, 5]], frame: { up: -0.24, wide: 1.08 } }]);
    case 9: return scene(n, end - 1, [{ def: mission, at: 0, keys: [[0, 7.7], [c(0, 1), 9.3], [c(1, 1), 11.6], [c(2, 1), 15.4], [end - 0.5, 19]] }]);
    case 10: return scene(n, c(2, 0.9), [{ def: trade, at: 0 }]);
    case 11: return scene(n, c(2, 0.95), [{ def: thread, at: 0, keys: [[0, 0], [c(3), c(3)]] }, { def: fields, at: c(3) - 0.2, keys: [[c(3) - 0.2, 0], [c(4) - 0.3, 6]] }, { def: wonder, at: c(4) - 0.4, keys: [[c(4) - 0.4, 0], [end, 5.4]] }]);
    case 12: return scene(n, c(1, 0.95), [{ def: digital, at: 0, frame: { right: 0.13, up: -0.05, wide: 1.06 } }]);
    case 15: return scene(n, c(1, 0.3), [{ def: portrait, at: 0 }]);
    case 17: return scene(n, c(3, 0.9), [{ def: connected, at: 0 }]);
    case 18: return scene(n, c(2, 0.9), [{ def: machine, at: 0 }]);
    case 22: return scene(n, c(4, 0.6), [{ def: loop, at: 0 }]);
    case 27: return scene(n, c(1, 0.95), [{ def: stranger, at: 0 }]);
    case 28: return scene(n, c(1, 0.8), [{ def: gates, at: 0 }]);
    case 29: return scene(n, c(1, 1), [{ def: layers, at: 0 }]);
    case 33: return scene(n, c(0, 0.45), [{ def: integrate, at: 0 }]);
    case 34: return scene(n, 14, [{ def: launch, at: 0 }]);
    case 36: return scene(n, 4.4, [{ def: tumble, at: 0 }]);
    case 45: return scene(n, c(2, 0.8), [{ def: traffic, at: 0, frame: { right: 0.04, up: -0.09, wide: 1.16 } }]);
    case 46: return scene(n, c(1, 0.75), [{ def: approach, at: 0, frame: { right: 0.13, up: -0.11, wide: 1.06 } }]);
    case 48: case 49: return scene(n, 5, [{ def: closing, at: 0 }]);
    case 30: return scene(n, c(1, 0.7), [{ def: evidence, at: 0 }]);
    case 13: return scene(n, end - 2, [{ def: cubetwin, at: 0, keys: [[0, 0], [c(0), 3], [c(2), 6.6], [c(3), 12.6], [end, 18.6]] }]);
    case 14: return scene(n, 4, [
      { def: orbit, at: 0, keys: [[0, 9.8], [c(1), 14]] }, { def: power, at: c(1) - 0.2, keys: [[c(1) - 0.2, 2.6], [c(2), 6]] }, { def: battery, at: c(2) - 0.2, keys: [[c(2) - 0.2, 8], [c(3), 11]] },
      { def: structure, at: c(3) - 0.2, keys: [[c(3) - 0.2, 10.9], [c(4), 13]], frame: { right: 0.08 } }, { def: attitude, at: c(4) - 0.2, keys: [[c(4) - 0.2, 9.4], [end, 17.6]], frame: { right: 0.17, up: 0.04 } }]);
    case 16: return scene(n, end - 2, [{ def: exploded, at: 0, keys: [[0, 0], [c(0), 1.8], [c(1), 4.7], [c(4), 6.5], [c(4, 0.8), 7.2], [c(5, 0.9), 13.8], [end - 1, 16]] }]);
    case 19: return scene(n, 9, [{ def: battery, at: 0, keys: [[0, 0], [c(1), 4], [c(1, 1), 12]] }, { def: power, at: c(2) - 0.3, keys: [[c(2) - 0.3, 6.6], [c(2, 1), 13.6], [c(3), 14.6], [c(4), 18], [end, 20]], frame: { right: 0.06, up: 0.12, wide: 1.1 } }]);
    case 20: return scene(n, 4, [{ def: battery, at: 0, keys: [[0, 16.7], [c(1), 19.6]] }, { def: assembly, at: c(1) - 0.2, keys: [[c(1) - 0.2, 3], [c(2), 12]], frame: { right: 0.10 } }, { def: testing, at: c(2), keys: [[c(2), 0.4], [end, 4.8]], frame: { right: 0.05, up: -0.15, wide: 1.28 } }]);
    case 21: return scene(n, end - 2, [{ def: computer, at: 0, keys: [[0, 0], [end - 1, 5.4]], frame: { right: 0.17, till: [1.5, 4.2] } }]);
    case 23: return scene(n, 10, [{ def: power, at: 0, keys: [[0, 8.3], [c(1, 1), 12.6]], frame: { right: 0.12, up: 0.08 } }, { def: computer, at: c(2) - 0.3, keys: [[c(2) - 0.3, 5.6], [end, 14.8]] }]);
    case 24: return scene(n, 6, [{ def: orbit, at: 0, keys: [[0, 0.5], [end, 9.6]], frame: { right: 0.17 } }]);
    case 25: return scene(n, end - 1.5, [{ def: rehearse, at: 0, frame: { right: 0.15 } }]);
    case 26: return scene(n, c(3, 1), [{ def: drain, at: 0 }]);
    case 31: return scene(n, 12, [{ def: assembly, at: 0, keys: [[0, 5], [c(1), 14]] }, { def: testing, at: c(1) - 0.2, keys: [[c(1) - 0.2, 5.6], [c(2), 8.8], [c(2) + 0.3, 9.4], [c(3), 13], [c(3) + 0.3, 13.5], [c(4), 15.8]] }, { def: testing, at: c(4), keys: [[c(4), 0.2], [end, 3]] }]);
    case 32: return scene(n, end - 2, [{ def: testing, at: 0, keys: [[0, 16.4], [end - 2, 19.4]] }]);
    case 35: return scene(n, 9, [{ def: lifecycle, at: 0, keys: [[0, 0], [c(0), 0.7], [c(1), 2.4], [end, 8.6]] }]);
    case 37: return scene(n, 12, [{ def: attitude, at: 0, keys: [[0, 2.6], [end - 1, 12.6]] }]);
    case 38: return scene(n, 14, [{ def: listening, at: 0 }, { def: communication, at: c(2) - 0.3, keys: [[c(2) - 0.3, 14.9], [end, 18]] }]);
    case 39: return scene(n, 10, [{ def: round, at: 0 }]);
    case 40: return scene(n, c(2, 0.95), [{ def: payload, at: 0, keys: [[0, 7.2], [c(1), 9.3], [c(1, 1), 14.2], [c(2, 0.36), 16.6]] }, { def: mapped, at: c(2, 0.36), keys: [[c(2, 0.36), 0.2], [c(2, 0.72), 3.4], [end, 13]] }]);
    case 41: return scene(n, c(1, 0.6), [{ def: formFactors, at: 0, keys: [[0, 1.6], [c(1), 5.2]] }, { def: relay, at: c(1) - 0.1, keys: [[c(1) - 0.1, 0], [c(2), 9]] }, { def: payload, at: c(2) - 0.2, keys: [[c(2) - 0.2, 1.6], [c(3), 5.4]] }, { def: fields, at: c(3) - 0.2, keys: [[c(3) - 0.2, 0], [c(4, 1), 7.4]] }, { def: orbit, at: c(5) - 0.5, keys: [[c(5) - 0.5, 0.2], [end, 5]] }]);
    case 42: return scene(n, c(2, 1), [{ def: differs, at: 0 }]);
    case 43: return scene(n, c(3, 1), [{ def: suspects, at: 0, frame: { right: 0.14 } }]);
    case 44: return scene(n, c(3, 1) + 1.4, [{ def: recover, at: 0, frame: { right: 0.18, up: -0.02 } }]);
    case 47: return scene(n, 7, [
      { def: after, at: 0, keys: [[0, 0], [c(2) - 0.2, 12]] }, { def: lifecycle, at: c(2) - 0.2, keys: [[c(2) - 0.2, 15.8], [c(3) - 0.3, 20.6]] },
      // The whole film in four pictures, one for each part of the sentence.
      { def: flood, at: c(3) - 0.3, keys: [[c(3) - 0.3, 8], [c(3, 0.27), 9.8]] }, { def: observe, at: c(3, 0.27), cut: true, keys: [[c(3, 0.27), 5.2], [c(3, 0.48), 6.8]] }, { def: connected, at: c(3, 0.48), cut: true, keys: [[c(3, 0.48), 0.2], [c(3, 0.66), 2.4]] }, { def: digital, at: c(3, 0.66), cut: true, keys: [[c(3, 0.66), 8.2], [c(4) - 0.3, 11]] },
      { def: after, at: c(4) - 0.3, keys: [[c(4) - 0.3, 13], [c(5) - 0.8, 16]] }, { def: sunrise, at: c(5) - 0.8, keys: [[c(5) - 0.8, 0], [end, end - c(5) + 0.8]] }]);
    default: return scene(n, 1, [{ def: orbit, at: 0, keys: [[0, 0], [end, 3]] }]);
  }
});
