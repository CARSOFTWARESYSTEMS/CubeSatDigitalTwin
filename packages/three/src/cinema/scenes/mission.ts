// Slide 8. Why each subsystem exists: the area to serve on the ground, the orbit that reaches it, the payload that does
// the work, and then every subsystem the payload needs, in the order the needs arise, each joined by its real conductor.
import { Group, Vector3 } from "three";
import { R_EARTH } from "@cubetwin/core";
import { coverage } from "../../../../core/src/coverage";
import { between, dayPassAt, orbitFrame, orbitPoints, setGlobeAt, zoomed } from "../orbit";
import { occluder, Track } from "../props/track";
import type { PartKey } from "../craft";
import type { SceneDef } from "../stage";
import { cameraTrack, lerp, seg, settle, type V3 } from "../timeline";
import { craftFlows } from "../wiring";

/** Camera offsets are about a point on the long axis (body z, m) that follows the growing stack. */
const near = cameraTrack([
  { t: 7.6, pos: [0.30, 0.13, -0.30], look: [0, 0, -0.145], fov: 27 },
  { t: 10.5, pos: [0.32, 0.14, -0.33], look: [0, 0, -0.115], fov: 27 },
  { t: 14, pos: [0.44, 0.18, -0.42], look: [0, 0, -0.075], fov: 28 },
  { t: 17, pos: [0.66, 0.27, -0.54], look: [0, 0, 0.0], fov: 29 },
  { t: 21, pos: [0.70, 0.30, -0.58], look: [0, 0, 0.0], fov: 29 },
]);
/** Arrival time of each assembly, and the direction it comes from (body axes). */
const ARRIVE: [PartKey[], number, V3][] = [
  [["adcs", "wheels", "torquers"], 9.4, [0, 0, 1]], [["obc"], 10.5, [0, 0, 1]], [["eps"], 11.6, [0, 0, 1]], [["battery", "pack", "extenders"], 12.2, [0, 0, 1]],
  [["radio"], 13.4, [0, 0, 1]], [["antenna", "elements"], 13.9, [0, 0, 1]],
];
const PANELS: [PartKey, number, V3][] = [["solar-my", 15.6, [0, -1, 0]], ["solar-px", 15.9, [1, 0, 0]], ["solar-py", 16.2, [0, 1, 0]], ["solar-mx", 16.5, [-1, 0, 0]]];

export const mission: SceneDef = {
  id: "mission", revealS: 19, posterS: 18.6, ground: ["india"],
  create: (s) => {
    const res = s.data.nadir, T = res.metrics.periodS, t0 = dayPassAt(res, 14, 4000), root = new Group(), space = new Group(); root.add(space);
    const start = orbitFrame(res, t0), target = orbitFrame(res, t0 + 95).up;
    // Area served: where the spacecraft stands at least 10° above the horizon (engine's coverage geometry).
    const lam = (coverage(res.params.orbit.altitude, 10).centralAngleDeg * Math.PI) / 180, e1 = new Vector3(0, 1, 0).addScaledVector(target, -target.y).normalize(), e2 = new Vector3().crossVectors(target, e1);
    const ring = (a: number) => Array.from({ length: 129 }, (_, i) => { const p = (i / 128) * 2 * Math.PI; return target.clone().multiplyScalar(Math.cos(a)).addScaledVector(e1, Math.sin(a) * Math.cos(p)).addScaledVector(e2, Math.sin(a) * Math.sin(p)).multiplyScalar(1.0015); });
    const area = new Track(ring(lam), () => "#eaf4ff", 3), core = new Track(ring(lam * 0.06), () => "#ffc776", 3.4);
    // The chosen orbit is the engine's; the others are candidates of a trade study, drawn at other inclinations and heights.
    const base = orbitPoints(res, t0 - 0.5 * T, t0 + 0.5 * T, 300).map((x) => x.p), chosen = new Track(base, () => "#e2f1ff", 3.2);
    const other = ([[-0.55, 1.05], [-1.0, 1.0], [0.42, 1.10]] as const).map(([tilt, h]) => new Track(base.map((p) => p.clone().applyAxisAngle(target, tilt).multiplyScalar(h)), () => "#4d7199", 1.8));
    const mask = occluder(0.999); space.add(mask, area.line, core.line, chosen.line, ...other.map((o) => o.line));
    const flows = craftFlows(); root.add(flows.group);
    return {
      root,
      update: (t, st) => {
        const f = orbitFrame(res, t0 + 3 * t - 30), inwards = seg(t, 4.0, 9.2);
        setGlobeAt(st, start.up, 77); st.sky.ground = "india";
        near(Math.max(7.6, t), st.cam); const axis = new Vector3(0, 0, st.cam.look.z).applyQuaternion(f.q); st.cam.look.set(0, -0.012, 0); st.frameCam(f.local, axis);
        const a = st.cam.pos.clone();
        const dir = target.clone().multiplyScalar(1).addScaledVector(e1, -0.20).addScaledVector(e2, 0.16 - 0.02 * t).normalize();
        const b = dir.multiplyScalar(lerp(3.5, 3.15, seg(t, 0, 5)) * R_EARTH).addScaledVector(f.r, -R_EARTH);
        const p = between(a, b, 1 - inwards), metres = inwards === 1 ? 1 : p.length() / lerp(3, a.length(), inwards);
        zoomed(st, f, metres, space, 4.4);
        st.cam.pos.copy(p).divideScalar(metres);
        st.cam.look.multiplyScalar(1 / metres).lerp(f.r.clone().multiplyScalar(-R_EARTH / metres), seg(1 - inwards, 0.82, 1));
        st.camUp.lerp(UP, 1 - inwards).normalize();
        st.sky.stars = 0.25;
        const c = st.craft.state; c.visible = t > 5.4; c.quaternion.copy(f.q); st.light.extent = 0.3;
        st.light.rim.position.copy(st.cam.pos).addScaledVector(f.up, 0.5); st.light.rim.color.set("#dfeaff"); st.light.rim.intensity = 2.1 * seg(t, 7, 8.4) * (1 - 0.6 * seg(t, 16.5, 18.5)); st.light.envIntensity *= 1.5; // a camera light, so the boards read while they are in the open
        space.visible = inwards < 0.62;
        core.set(seg(t, 0.5, 1.2) * (1 - seg(t, 5, 5.8)), seg(t, 0.3, 1.4)); area.set(0.9 * seg(t, 1.0, 1.5) * (1 - seg(t, 5.2, 6)), seg(t, 1.0, 2.4));
        other.forEach((o, i) => o.set(0.85 * seg(t, 2.1 + 0.25 * i, 2.8 + 0.25 * i) * (1 - seg(t, 3.9, 4.6)), seg(t, 2.1 + 0.25 * i, 3.4 + 0.25 * i)));
        chosen.set(seg(t, 2.9, 3.6) * (1 - seg(t, 5.4, 6.2)), seg(t, 2.9, 4.2));
        // The spacecraft forms around the payload.
        for (const [parts, at, d] of ARRIVE) {
          const k = 1 - settle((t - at) / 1.5), far = parts[0] === "antenna" ? 300 : 560;
          for (const x of parts) { c.show[x] = t > at; c.offset[x] = [d[0] * k * far, d[1] * k * far, d[2] * k * far]; }
        }
        const frame = 1 - settle((t - 14.5) / 1.6);
        c.show.structure = t > 14.5; c.offset.structure = [0, 0, 620 * frame];
        for (const [x, at, n] of PANELS) { const k = 1 - settle((t - at) / 1.4); c.show[x] = t > at; const d = t > at ? 420 * k : 1e5; c.offset[x] = [n[0] * d, n[1] * d, 0]; } // a panel carries its screws
        c.harness = seg(t, 15.4, 16.2); c.antenna = seg(t, 17.2, 18.8);
        flows.follow(c); flows.group.visible = t > 9 && t < 17.5;
        const on = (at: number) => 2.0 * seg(t, at, at + 0.6) * (1 - seg(t, 15.6, 17));
        flows.get("data-down").set(on(11.4), t);
        flows.get("bus-down").set(on(12.6), t); flows.get("battery").set(on(13.2), t); flows.get("bus-up").set(on(14.2), t); flows.get("data-up").set(on(14.4), t);
      },
      dispose: () => { [area, core, chosen, ...other].forEach((x) => x.dispose()); mask.geometry.dispose(); flows.dispose(); },
    };
  },
};
const UP = new Vector3(0, 1, 0);
