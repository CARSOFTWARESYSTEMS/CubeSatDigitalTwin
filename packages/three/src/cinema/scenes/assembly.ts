// Slide 41. CT-REF-3U goes together in an order that its mechanics allow: lower plate and rods; each board down the four
// rods with its spacers between; the antenna end and its nuts; the harness while the sides are still open; rails, side
// frames and ribs; then the panels and their screws. Every part moves along a free path: nothing passes through anything.
// The lower plate stands on the four posts of a turntable, so the rails' feet hang free beside them.
import { Group } from "three";
import { FACE_AXES, FACE_KEYS } from "@cubetwin/core";
import type { PartKey } from "../craft";
import { upright } from "../pose";
import { assemblyBench } from "../props/test-rigs";
import type { SceneDef } from "../stage";
import { cameraTrack, lerp, seg, settle, type V3 } from "../timeline";

/** Lower face of the lower end plate, m: it rests on the posts. */
const PLATE = -0.16825;
const cam = cameraTrack([
  { t: 0, pos: [0.16, 0.0, 0.40], look: [0, -0.135, 0], fov: 28 },
  { t: 3.0, pos: [0.18, 0.03, 0.44], look: [0, -0.118, 0], fov: 28 },
  { t: 7.2, pos: [0.24, 0.12, 0.58], look: [0, -0.078, 0], fov: 28 },
  { t: 10.0, pos: [0.30, 0.18, 0.84], look: [0, -0.022, 0], fov: 28 },
  { t: 14.0, pos: [0.28, 0.17, 0.92], look: [0, -0.014, 0], fov: 28 },
  { t: 19.0, pos: [0.24, 0.12, 0.80], look: [0, -0.020, 0], fov: 28 },
]);
/** When each level of the stack goes on (s), and which spacers (by level) go on just before it. */
const STACK: readonly [PartKey[], number, number][] = [
  [["payload", "sensor"], 1.9, 0], [["wheels", "torquers"], 2.75, 1], [["adcs"], 3.6, 2], [["obc"], 4.35, 3], [["eps"], 5.1, 4], [["battery", "pack", "extenders"], 5.85, 5], [["radio"], 6.7, 6],
];
const TOP = 7.7, WIRES = 8.5, FRAME = 9.4, RIBS = 10.0, PANELS = 11.0, SCREWS = 12.4;
/** Remaining distance of a part that sets off at `at`; before that it is out of the picture. */
const way = (t: number, at: number, from: number, dur = 1.25) => (t < at ? 1e5 : from * (1 - settle((t - at) / dur)));

export const assembly: SceneDef = {
  id: "assembly", revealS: 18, posterS: 7.4,
  create: (s) => {
    const root = new Group(), bench = assemblyBench(s.craft.mats); root.add(bench.group); bench.group.position.y = PLATE - bench.seatMm / 1000;
    return {
      root,
      update: (t, st) => {
        const c = st.craft.state, rig = st.craft; c.visible = true;
        st.inStudio(); st.studio.centre.set(0, 0.12); cam(t, st.cam); st.keepAspect = lerp(1.34, 0.86, seg(t, 8.6, 12.5));
        const yaw = Math.PI - 0.50 + 0.045 * t + 0.85 * seg(t, 13, 18) + 0.06 * Math.max(0, t - 18); upright(c.quaternion, yaw); bench.turn.rotation.z = yaw;
        c.antenna = 0;
        // Rods, one after the other; spacers just ahead of the board they carry.
        rig.nudgeInstances("structure/stack-rod", (i) => [0, 0, way(t, 0.35 + 0.16 * i, 560, 1.1)]);
        rig.nudgeInstances("structure/spacer", (i) => [0, 0, way(t, STACK[i % 7]![1] - 0.42 + 0.03 * Math.floor(i / 7), 640, 1.0)]);
        for (const [parts, at] of STACK) { const z = way(t, at, 620); for (const p of parts) { c.offset[p] = [0, 0, z]; c.show[p] = t >= at; } }
        const top = way(t, TOP, 420, 1.2), ant = way(t, TOP + 0.45, 420, 1.2);
        rig.nudgeInstances("structure/nut", (i) => [0, 0, i % 2 === 0 ? way(t, 7.15 + 0.04 * i, 600, 0.9) : way(t, TOP - 0.25, 430, 1.0)]);
        rig.openEnds(0, top); c.offset.antenna = c.offset.elements = [0, 0, ant]; c.show.antenna = c.show.elements = t >= TOP + 0.45;
        c.harness = seg(t, WIRES, WIRES + 1.0);
        // Frames from both sides, then the ribs across.
        const py: V3 = [0, way(t, FRAME, 430, 1.2), 0], my: V3 = [0, -way(t, FRAME + 0.15, 430, 1.2), 0];
        for (const id of ["structure/rail-1", "structure/rail-2", "structure/side-frame-py", "structure/deploy-switch-1", "structure/sep-spring-1"]) rig.nudge(id, py);
        for (const id of ["structure/rail-3", "structure/rail-4", "structure/side-frame-my", "structure/deploy-switch-2", "structure/sep-spring-2"]) rig.nudge(id, my);
        for (const [i, s] of [[1, 1], [2, -1], [3, 1], [4, -1]] as const) rig.nudge(`structure/rib-${i}`, [s * way(t, RIBS + 0.08 * i, 430, 1.1), 0, 0]);
        // Panels bring their screws, backed out; the screws go in last.
        FACE_KEYS.forEach((f, i) => { const n = FACE_AXES[f].n, d = way(t, PANELS + 0.28 * i, 420, 1.3); c.offset[`solar-${f}`] = [n[0] * d, n[1] * d, 0]; c.show[`solar-${f}`] = t >= PANELS + 0.28 * i; if (f === "my") rig.nudge("structure/rbf", [0, -d, 0]); });
        c.screws = 13 * (1 - seg(t, SCREWS, SCREWS + 1.3)); rig.endOffset = [-c.screws, t < TOP ? 1e5 : Math.max(0, top)];
        const hero = seg(t, 13, 17); st.light.keyDir.set(lerp(0.35, 0.75, hero), lerp(1, 0.8, hero), lerp(0.75, 1.1, hero)); st.light.key.intensity = lerp(3.3, 4.8, hero); st.light.target.set(0, -0.03, 0); st.light.extent = 0.34;
        st.light.rim.position.set(-0.8, 0.5, -1); st.light.rim.intensity = 1.3; st.light.envIntensity = 1.25; st.grade.bloom = 0.12;
      },
      dispose: () => bench.dispose(),
    };
  },
};
