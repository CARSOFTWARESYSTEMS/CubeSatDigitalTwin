// Slide 38. CubeTwin as one picture in three steps: the reference hardware and its connections; the same spacecraft as a
// set of models, running through one orbit of the engine; and the tools around it. The names, with the status of each
// and the source file behind it, are in packages/experience/src/presentation/architecture-data.ts and are drawn as text over
// the canvas (Architecture.tsx). This file draws the spacecraft, the orbit clock and the outer ring.
import { CircleGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import type { SimulationResult } from "@cubetwin/core";
import { eclipseEdges, sampleAt } from "../orbit";
import { upright } from "../pose";
import { Track } from "../props/track";
import type { SceneDef, Stage } from "../stage";
import { cameraTrack, lerp, pulse, seg } from "../timeline";
import { craftFlows } from "../wiring";

/** When each step's names are on the screen, s. */
export const STEPS = [[1.6, 6.6], [8.6, 14.6], [16.2, 1e9]] as const;
const SWEEP0 = 6.7, SWEEP1 = 9.1, RUN = 8.6, ORBIT_S = 6.4, OUT = 14.8;
/** Radii of the orbit clock and of the ring of tools, m. */
export const CLOCK_R = 0.262, TOOLS_R = 0.345;
/** Height of the rings' centre. */
const CY = 0;

const cam = cameraTrack([
  { t: 0, pos: [0.10, 0.10, 0.80], look: [0, 0.015, 0], fov: 28 },
  { t: 4.0, pos: [0.0, 0.08, 1.02], look: [0, 0.0, 0], fov: 28 },
  { t: 7.4, pos: [-0.06, 0.08, 1.08], look: [0, 0.0, 0], fov: 28 },
  { t: 10.0, pos: [-0.06, 0.07, 1.30], look: [0, 0, 0], fov: 28 },
  { t: 14.4, pos: [0.0, 0.06, 1.34], look: [0, 0, 0], fov: 28 },
  { t: 17.4, pos: [0.04, 0.06, 1.70], look: [0, 0, 0], fov: 28 },
]);

/** The moment of the engine's reference mission that the clock shows: it starts at a sunrise and runs through one orbit. */
export function clockAt(res: SimulationResult, t: number) {
  const T = res.metrics.periodS, dawn = eclipseEdges(res).filter((e) => !e.entering && e.t + 3 * T < res.samples.at(-1)!.t)[1]!.t;
  const turns = Math.max(0, t - RUN) / ORBIT_S, k = turns < 1 ? turns : 1 + (turns - 1) * 0.35, m = dawn + T * k;
  return { dawn, periodS: T, orbit: k % 1, missionS: m - dawn, sample: sampleAt(res, dawn + T * (k % 1)) };
}

/** A point of a ring that faces the camera; 0° is to the right, 90° up. */
export function ringPoint(st: Stage, deg: number, radius: number, out = new Vector3()) {
  const a = (deg * Math.PI) / 180, e = st.camera.matrixWorld.elements;
  return out.set(e[0]! * Math.cos(a) + e[4]! * Math.sin(a), e[1]! * Math.cos(a) + e[5]! * Math.sin(a), e[2]! * Math.cos(a) + e[6]! * Math.sin(a)).multiplyScalar(radius).add(CENTRE);
}
const CENTRE = new Vector3(0, CY, 0);

export const cubetwin: SceneDef = {
  id: "cubetwin", revealS: 18.6, posterS: 18.6,
  create: (s) => {
    const res = s.data.nominal, root = new Group(), rings = new Group(), flows = craftFlows(); root.add(flows.group, rings);
    const { dawn, periodS: T } = clockAt(res, 0), peak = Math.max(...res.samples.map((x) => x.pvW));
    const circle = (r: number, n = 360) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI / 2 - (i / n) * 2 * Math.PI; return new Vector3(r * Math.cos(a), r * Math.sin(a), 0); });
    // One turn is one orbit, clockwise from sunrise at the top: bright in sunlight, dim in the engine's eclipse.
    const clock = new Track(circle(CLOCK_R), (i) => (sampleAt(res, dawn + (i / 360) * T).shadow ? "#2f567e" : "#dcecfb"), 2.6), tools = new Track(circle(TOOLS_R), () => "#42678f", 1.6);
    const hand = new Mesh(new CircleGeometry(0.0046, 32), new MeshBasicMaterial({ color: "#ffd08a", transparent: true, depthWrite: false, toneMapped: false })); hand.renderOrder = 6;
    rings.add(clock.line, tools.line, hand); rings.position.copy(CENTRE);
    const m4 = new Matrix4(), up = new Vector3(0, 1, 0), q = new Quaternion();
    return {
      root,
      update: (t, st) => {
        st.inStudio(); st.studio.centre.set(0, 0.06); cam(t, st.cam);
        st.cam.pos.x += 0.002 * Math.max(0, t - 17.4);
        // On a tall screen the names stand below the picture: the spacecraft moves up and the rings fill the width.
        const tall = st.tall, outer = seg(t, OUT, OUT + 2.6); st.keepAspect = lerp(1.34, (lerp(0.80, 0.88, seg(t, SWEEP1 - 1.5, 10)) + 0.04 * outer) * (1 + 2.8 * Math.max(0, st.aspect - 0.462)), tall);
        const drop = -lerp(0.098, 0.135, seg(t, SWEEP1 - 1.5, 10)) * Math.min(1, 1.7 * tall) * (st.cam.pos.z / 1.1); st.cam.look.y += drop; st.cam.pos.y += drop;
        const c = st.craft.state; c.visible = true; upright(c.quaternion, -0.5 + 0.10 * seg(t, 0, 5) - 0.016 * t); c.antenna = seg(t, 0.2, 2.4);
        const open = seg(t, 0.8, 3.0); c.cutSide = [1, -1]; c.cutZ = open > 0 ? lerp(171, -182, open) : null;
        // From hardware to model: the section plane runs down the spacecraft, and later returns to its middle.
        const there = seg(t, SWEEP0, SWEEP1), back = seg(t, OUT + 0.4, OUT + 3.0);
        c.model = { mix: t > SWEEP0 ? 1 : 0, z: lerp(lerp(200, -200, there), 2, back), band: 7, side: 1 };
        c.harness = 1;

        const now = clockAt(res, t), x = now.sample, run = seg(t, RUN, RUN + 0.8), first = pulse(t, 2.8, 3.8, SWEEP0, SWEEP0 + 0.8);
        const w = (p: number) => Math.min(1.2, 0.3 + p / 5), pv = x.pvW / peak;
        flows.follow(c);
        flows.get("panel-px").set(1.3 * first + 2.0 * pv * run, t);
        flows.get("battery").set(x.chargeW > 0.02 ? 1.6 * w(x.chargeW) * run : 0, t);
        flows.get("battery-out").set(1.2 * first + (x.dischargeW > 0.02 ? 1.9 * w(x.dischargeW) * run : 0), t);
        const load = 1.2 * first + 1.5 * w(x.servedW) * run;
        for (const k of ["bus-up", "bus-down"]) flows.get(k).set(load, t);
        for (const k of ["data-up", "data-down", "payload-data"]) flows.get(k).set(1.3 * first + 1.5 * run, t);

        // The rings face the camera; the spacecraft stands in front of their far half and hides it where it must.
        m4.lookAt(st.cam.pos, st.cam.look, up); rings.quaternion.copy(q.setFromRotationMatrix(m4));
        // Fully opaque and dimmed by colour: transparent segments would show a bead at every joint.
        clock.set(1, seg(t, RUN - 0.9, RUN + 0.7)); clock.mat.color.setScalar(lerp(0.9, 0.32, outer) * seg(t, RUN - 0.9, RUN));
        tools.set(1, seg(t, OUT + 0.6, OUT + 2.6)); tools.mat.color.setScalar(0.9 * seg(t, OUT + 0.6, OUT + 1.2));
        const a = Math.PI / 2 - now.orbit * 2 * Math.PI; hand.position.set(CLOCK_R * Math.cos(a), CLOCK_R * Math.sin(a), 0.0005);
        hand.visible = run > 0.01; hand.material.opacity = run; hand.material.color.set(x.shadow ? "#7fb4e4" : "#ffd08a"); hand.scale.setScalar(lerp(1, 1.25, outer));

        const model = there * (1 - 0.5 * back);
        st.light.keyDir.set(0.5, 0.9, 0.85); st.light.key.intensity = lerp(3.0, 2.2, model); st.light.envIntensity = lerp(1.05, 0.8, model); st.light.extent = 0.27;
        st.light.rim.position.set(-0.9, 0.5, -0.9); st.light.rim.intensity = 1.3; st.grade.vignette = 0.4;
      },
      dispose: () => { flows.dispose(); clock.dispose(); tools.dispose(); hand.geometry.dispose(); hand.material.dispose(); },
    };
  },
};
