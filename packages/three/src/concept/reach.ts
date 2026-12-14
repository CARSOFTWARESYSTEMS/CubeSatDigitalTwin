// How far the battery's story has come at each moment of its scenes: the picture and the chart over it both follow this.
import { seg } from "../cinema/timeline";
import { cues, durationOf } from "./cues";
import { progress } from "./story";

const ease = (t: number, keys: readonly (readonly [number, number])[]) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1]![0]) i++; const [a, b] = [keys[i]!, keys[i + 1]!]; return a[1] + (b[1] - a[1]) * progress(t, a[0], b[0]); };

const c8 = cues(8), c19 = cues(19), c23 = cues(23), c29 = cues(29), c39 = cues(39), c25 = cues(25), c26 = cues(26), c42 = cues(42), c44 = cues(44), D = durationOf;

/** Orbit reached by each rehearsal at scene time t: [from, to] of the drawing. */
export const REHEARSE = { nominal: (t: number) => 5 * seg(t, c25(1), c25(1) + 2.2), cold: (t: number) => 5 * seg(t, c25(1, 0.27), c25(1, 0.27) + 2.2), panel: (t: number) => 5 * seg(t, c25(1, 0.5), c25(1, 0.5) + 2.2), contact: (t: number) => seg(t, c25(1, 0.76), c25(1, 1)) };
/** Orbit reached by the story's line in each scene. */
export const REACH = {
  19: (t: number) => ease(t, [[c19(2) - 0.3, 0.12], [c19(2, 0.17), 0.317], [c19(2, 1) + 0.6, 0.692], [c19(4), 1.2], [D(19), 1.34]]),
  /** The example of scene 23 follows the same run as scene 26, from above one limit to below the other. */
  23: (t: number) => ease(t, [[0, 5.32], [c23(0), 5.32], [c23(1, 1), 6.72], [D(23), 6.72]]),
  39: (t: number) => ease(t, [[0, 3.70], [c39(1), 3.76], [c39(1, 1), 4.31], [c39(2), 4.34], [c39(2, 0.9), 4.692], [c39(3, 0.1), 4.90], [c39(3, 1), 5.0], [c39(4, 1), 5.3], [D(39), 5.32]]),
  26: (t: number) => ease(t, [[1.2, 0.2], [c26(1), 1], [c26(1, 1), 2.2], [c26(2, 1), 4.2], [c26(3, 1), 7.9], [D(26), 7.9]]),
  42: (t: number) => ease(t, [[0.8, 0], [c42(0, 1) + 0.4, 1], [c42(1, 1), 2.4], [c42(2, 1), 3.4], [D(42), 3.4]]),
  44: (t: number) => ease(t, [[c44(3), 4], [c44(3, 1) + 1.5, 8.5], [D(44), 8.5]]),
} as const;

/** Scene 10: how far the payload's power has been raised, 0–1 over the runs of STORY.payloads. */
const c10 = cues(10);
export const TRADE = (t: number) => (seg(t, c10(2) - 0.1, c10(2, 0.2)) + seg(t, c10(2, 0.36), c10(2, 0.56)) + seg(t, c10(2, 0.7), c10(2, 0.9))) / 3;

/** Scene 8: size of one picture element on the ground, m; 0 while none is drawn. An example, not a camera's data sheet. */
const STEPS = [[c8(2) + 0.5, 80], [c8(2) + 1.3, 40], [c8(2) + 2.0, 20], [c8(2) + 2.7, 10]] as const, SOFT = 0.3;
export const PIXEL = (t: number) => { let m = 0; for (const [at, size] of STEPS) if (t >= at + SOFT / 2) m = size; return m; };
/** The two sizes that share the picture while one gives way to the other, and the share of the second. */
export const PIXELS = (t: number): readonly [number, number, number] => { let a = 10, b = 10, k = 1; for (const [at, size] of STEPS) if (t >= at) { a = b; b = size; k = seg(t, at, at + SOFT); } return [a, b, k]; };
/** Scene 29: when each layer is spoken of. */
export const LAYERS = [c29(1, 0.1), c29(1, 0.28), c29(1, 0.42), c29(1, 0.64), c29(1, 0.86)] as const;

/** Points of the current picture that a label can name (stage units). A scene sets its own with every frame. */
export const MARKS: Record<string, [number, number, number]> = {};
export const mark = (name: string, v: { x: number; y: number; z: number }) => { const m = (MARKS[name] ??= [0, 0, 0]); m[0] = v.x; m[1] = v.y; m[2] = v.z; };

/** Places in the satellite images, km east and south of their middle: open water, and the road that leaves the town over the flooded fields. */
export const WATER = [3.75, -0.3] as const, ROAD = [2.5, 3.7] as const;
