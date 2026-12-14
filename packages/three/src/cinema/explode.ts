// How CT-REF-3U comes apart, in the order it can really be taken apart: screws, panels along their normals, the two
// frame halves, the end plates off the rods, then the boards apart along the four stack rods that stay in the middle.
// All distances are in the body frame, mm. Nothing passes through anything else.
import { FACE_AXES, FACE_KEYS } from "@cubetwin/core";
import type { CraftRig, PartKey } from "./craft";
import type { V3 } from "./timeline";

export interface Explode { screws: number; panels: number; frame: number; ends: number; stack: number }
/** Travel along the rods at full separation, bottom to top. */
export const STACK_TRAVEL: readonly [PartKey[], number][] = [
  [["payload", "sensor"], 0], [["wheels", "wheels-open", "torquers"], 27], [["adcs"], 50], [["obc"], 82], [["eps"], 110], [["battery", "pack", "pack-open", "extenders"], 140], [["radio"], 166],
];
const PANEL = 168, HALF = 104, RIB = 98, END_MZ = 74, END_PZ = 66, ANT = 108;

export function explode(rig: CraftRig, e: Explode) {
  const c = rig.state;
  c.screws = 15 * e.screws;
  for (const f of FACE_KEYS) { const n = FACE_AXES[f].n; c.offset[`solar-${f}` as PartKey] = [n[0] * PANEL * e.panels, n[1] * PANEL * e.panels, 0]; }
  if (e.panels) rig.nudge("structure/rbf", [0, -PANEL * e.panels, 0]);
  if (e.frame) {
    const up: V3 = [0, HALF * e.frame, 0], down: V3 = [0, -HALF * e.frame, 0];
    for (const id of ["structure/rail-1", "structure/rail-2", "structure/side-frame-py", "structure/deploy-switch-1", "structure/sep-spring-1"]) rig.nudge(id, up);
    for (const id of ["structure/rail-3", "structure/rail-4", "structure/side-frame-my", "structure/deploy-switch-2", "structure/sep-spring-2"]) rig.nudge(id, down);
    for (const [i, s] of [[1, 1], [2, -1], [3, 1], [4, -1]] as const) rig.nudge(`structure/rib-${i}`, [s * RIB * e.frame, 0, 0]);
  }
  if (e.ends) { rig.openEnds(END_MZ * e.ends, END_PZ * e.ends); c.offset.antenna = c.offset.elements = [0, 0, ANT * e.ends]; }
  if (e.stack) {
    for (const [parts, z] of STACK_TRAVEL) for (const p of parts) c.offset[p] = [0, 0, z * e.stack];
    // Each spacer rests on the part below it; the upper nuts follow the radio, the others the +Z plate.
    const below = [0, 0, 27, 50, 82, 110, 140];
    rig.nudgeInstances("structure/spacer", (i) => [0, 0, below[i % 7]! * e.stack]);
  }
  if (e.stack || e.ends) rig.nudgeInstances("structure/nut", (i) => [0, 0, i % 2 === 0 ? 166 * e.stack : END_PZ * e.ends]);
}
