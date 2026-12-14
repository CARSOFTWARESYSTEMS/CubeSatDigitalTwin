// A scene of the film is one or more shots. A shot is a scene definition (this folder's, or one of the cinema engine's,
// used as it is) and a map from the film's time to the time of that definition, so that an existing animation can be
// paced by the narration without being changed.
import type { SceneDef, SceneInstance, Stage } from "../cinema/stage";
import { clamp01 } from "../cinema/timeline";

export interface Shot {
  def: SceneDef;
  /** Scene time at which the shot begins. */
  at: number;
  /** [scene time, time of the definition]; without it both are the same. Before the first and after the last key it rests. */
  keys?: readonly (readonly [number, number])[];
  /** Joined to the shot before without a dip to black. */
  cut?: boolean;
}
export interface FilmScene { n: number; shots: readonly Shot[]; /** The moment shown as a still and under reduced motion. */ posterS: number; /** Follows the scene before without a fade. */ enter?: "fade" | "cut" }

/** Time map through keys: continuous speed, never running backwards. */
export function warp(keys: readonly (readonly [number, number])[]): (t: number) => number {
  const n = keys.length; if (n === 1) return () => keys[0]![1];
  const slope = (i: number) => (keys[i + 1]![1] - keys[i]![1]) / Math.max(1e-6, keys[i + 1]![0] - keys[i]![0]);
  const tan = keys.map((_, i) => { const a = i === 0 ? slope(0) : slope(i - 1), b = i === n - 1 ? slope(n - 2) : slope(i); if (i === n - 1) return 0; if (i === 0) return b; return a * b <= 0 ? 0 : Math.min((a + b) / 2, 3 * Math.min(Math.abs(a), Math.abs(b)) * Math.sign(a)); });
  return (t) => {
    if (t <= keys[0]![0]) return keys[0]![1]; if (t >= keys[n - 1]![0]) return keys[n - 1]![1];
    let i = 0; while (i < n - 2 && t > keys[i + 1]![0]) i++;
    const h = keys[i + 1]![0] - keys[i]![0], s = (t - keys[i]![0]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * keys[i]![1] + (s3 - 2 * s2 + s) * h * tan[i]! + (-2 * s3 + 3 * s2) * keys[i + 1]![1] + (s3 - s2) * h * tan[i + 1]!;
  };
}

const DIP_OUT = 0.45, DIP_IN = 0.7;
const cache = new WeakMap<Shot, (t: number) => number>();
/** The shot on screen at scene time t, the time of its definition, how long it has rested after its last key, and the dip between shots. */
export function shotAt(s: FilmScene, t: number): { shot: Shot; index: number; time: number; rest: number; dip: number } {
  let i = 0; while (i < s.shots.length - 1 && t >= s.shots[i + 1]!.at) i++;
  const shot = s.shots[i]!, next = s.shots[i + 1];
  let map = cache.get(shot); if (!map) { map = shot.keys ? warp(shot.keys) : (x) => x; cache.set(shot, map); }
  const ease = (x: number) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
  let dip = 0;
  if (next && !next.cut) dip = ease((t - next.at + DIP_OUT) / DIP_OUT);
  if (i > 0 && !shot.cut) dip = Math.max(dip, 1 - ease((t - shot.at) / DIP_IN));
  return { shot, index: i, time: map(t), rest: shot.keys ? Math.max(0, t - shot.keys.at(-1)![0]) : 0, dip };
}

/**
 * Sets the stage for one moment. A shared camera move ends on a rounding error at some instants, which leaves no usable
 * position; the instant right after it is good and looks the same.
 */
export function place(st: Pick<Stage, "begin" | "cam" | "craft">, inst: Pick<SceneInstance, "update">, time: number) {
  for (let i = 0; i < 8; i++) {
    st.begin(); inst.update(time + 0.0007 * i, st as Stage);
    const p = st.cam.pos, c = st.craft.state; if (Number.isFinite(p.x + p.y + p.z + c.scale + c.position.x + c.position.y + c.position.z)) return;
  }
}
