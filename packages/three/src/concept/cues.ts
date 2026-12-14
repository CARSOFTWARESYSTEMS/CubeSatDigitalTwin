// Timing of the film. The narration is the clock of every scene: scripts/build-concept-narration.py measures where each
// sentence begins and ends, and the pictures take their moments from here. Nothing is timed by hand twice.
import narration from "./narration.json";

interface Entry { dur: number; cues: number[][] }
const SPOKEN = (narration as unknown as { scenes: Record<string, Entry> }).scenes;

export const LAST_SCENE = 49;
/** Seconds of picture before the first word and after the last. Reveals, the first signal and the ending breathe. */
const LEAD: Record<number, number> = { 1: 2.6, 2: 5.6, 3: 2.6, 5: 1.6, 12: 1.6, 13: 5.0, 15: 2.2, 16: 3.4, 24: 2.4, 33: 2.0, 34: 1.0, 35: 2.6, 36: 2.4, 38: 2.2, 42: 2.2, 45: 2.2, 47: 2.6 };
const TAIL: Record<number, number> = { 1: 3.4, 2: 2.2, 5: 2.4, 13: 2.8, 16: 5.4, 23: 2.0, 24: 2.2, 26: 2.4, 34: 4.0, 35: 4.4, 36: 2.0, 38: 2.6, 41: 2.0, 42: 2.2, 44: 2.2, 46: 1.8, 47: 8.0 };
/** Length of the scenes without narration. Scene 48 waits for the viewer. */
const SILENT: Record<number, number> = { 48: 10, 49: 14 };

export const leadOf = (n: number) => LEAD[n] ?? 1.3;
export const speechOf = (n: number) => SPOKEN[n]?.dur ?? 0;
export const durationOf = (n: number) => (SPOKEN[n] ? leadOf(n) + SPOKEN[n].dur + (TAIL[n] ?? 1.5) : SILENT[n] ?? 8);
/** Scene time at which sentence `i` begins; with `k` from 0 to 1, a moment within it. */
export const cue = (n: number, i: number, k = 0) => { const c = SPOKEN[n]?.cues[i]; return c ? leadOf(n) + c[0]! + (c[1]! - c[0]!) * k : leadOf(n) + 1.5 * i; };
/** The same for one scene: `const c = cues(16); c(2)` is the start of its third sentence. */
export const cues = (n: number) => (i: number, k = 0) => cue(n, i, k);
/** Caption on screen at scene time t: the sentence's number, or -1. */
export function captionAt(n: number, t: number): number {
  const c = SPOKEN[n]?.cues; if (!c) return -1;
  const s = t - leadOf(n);
  for (let i = c.length - 1; i >= 0; i--) if (s >= c[i]![0]! - 0.08) return s <= c[i]![1]! + 0.55 ? i : -1;
  return -1;
}
export const FILM_S = Array.from({ length: LAST_SCENE }, (_, i) => durationOf(i + 1)).reduce((a, b) => a + b, 0);
