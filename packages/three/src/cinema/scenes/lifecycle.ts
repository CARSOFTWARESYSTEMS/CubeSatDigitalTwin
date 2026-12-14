// Slide 47. A mission from release to re-entry, in time-compressed chapters joined by fades: deployment from a generic
// 3U deployer, antenna release and tumble, stabilisation and solar power, ground communications, payload operations, and
// the end of life: re-entry over the night side just before sunrise. Orbit, Sun and eclipse are the engine's; the
// separation, the tumble and the re-entry are illustrative.
import { Group, Matrix4, Quaternion, Vector3 } from "three";
import { eclipseEdges, inOrbit, orbitFrame, setGlobeAt } from "../orbit";
import { deployer, DOOR_Z, FEET_Z } from "../props/deployer";
import { Trail } from "../props/trail";
import { Waves } from "../props/waves";
import type { SceneDef } from "../stage";
import { cameraTrack, clamp01, lerp, pulse, seg, settle } from "../timeline";
import { craftFlows } from "../wiring";

const B = 5.6, C = 9.2, D = 12.6, E = 15.6;
// Local frame: right, up, backwards (the Sun is high behind the camera).
const cams = {
  a: cameraTrack([{ t: 0, pos: [0.92, 0.36, 0.88], look: [0.02, 0.02, 0.04], fov: 34 }, { t: 2.4, pos: [1.08, 0.30, 0.66], look: [0.18, 0.02, 0.02], fov: 34 }, { t: B, pos: [1.60, 0.26, 0.56], look: [0.62, 0.02, 0.0], fov: 34 }]),
  b: cameraTrack([{ t: B, pos: [0.50, 0.20, 0.66], look: [0, 0, 0], fov: 32 }, { t: C, pos: [0.26, 0.26, 0.74], look: [0, 0, 0], fov: 32 }]),
  c: cameraTrack([{ t: C, pos: [-0.34, 0.62, 1.10], look: [0, -0.10, 0], fov: 36 }, { t: D, pos: [-0.16, 0.66, 1.22], look: [0, -0.12, 0], fov: 36 }]),
  d: cameraTrack([{ t: D, pos: [0.42, 0.30, 0.66], look: [0, -0.01, 0], fov: 32 }, { t: E, pos: [0.26, 0.34, 0.66], look: [0, -0.02, 0], fov: 32 }]),
};
const KM = 1000;

export const lifecycle: SceneDef = {
  id: "lifecycle", revealS: 21, posterS: 3.6, ground: ["steppe", "mongolia"],
  create: (s) => {
    const res = s.data.nominal, T = res.metrics.periodS, root = new Group(), pod = deployer(s.craft.mats), flows = craftFlows(), down = new Waves("#a9dcff"), up = new Waves("#ffd49a");
    root.add(pod.group, flows.group, down.mesh, up.mesh);
    const t0 = s.data.slewStartS + 120, dawn = eclipseEdges(res).find((e) => !e.entering)!.t;
    const tmp = new Vector3(), q0 = new Quaternion(), q1 = new Quaternion(), m = new Matrix4();
    /** Attitude with the body's +Z along d and +X towards x. */
    const point = (out: Quaternion, z: Vector3, x: Vector3) => { const ez = z.clone().normalize(), ex = x.clone().addScaledVector(ez, -x.dot(ez)).normalize(); return out.setFromRotationMatrix(m.makeBasis(ex, new Vector3().crossVectors(ez, ex), ez)); };
    // Re-entry: the paths of the body and of a few pieces, in units of 100 km about the point the camera looks from.
    const eye = orbitFrame(res, dawn - 96), U = 100 * KM;
    const head = (lag: number, side: number) => (u: number, out: Vector3) => { const x = u - lag, th = 0.205 + 0.016 * x, az = -0.62 + 0.30 * x + side * Math.max(0, x - 1.5) ** 2, h = 92 - 9 * x - side * 40 * Math.max(0, x - 1.6) ** 2; out.copy(eye.up).multiplyScalar(Math.cos(th)).addScaledVector(eye.along, Math.sin(th) * Math.cos(az)).addScaledVector(eye.right, Math.sin(th) * Math.sin(az)); return out.multiplyScalar(1 + h / 6378.137).sub(eye.r).multiplyScalar(6378137 / U); };
    const trails = ([[0, 0, 0.036, 1.9], [0.03, 0.020, 0.013, 0.9], [0.05, -0.016, 0.011, 0.75], [0.09, 0.045, 0.008, 0.6], [0.02, -0.040, 0.007, 0.55]] as const).map(([lag, side, width, life], i) => { const x = new Trail(head(lag, side), 0, 4.4, { width, colour: i ? "#ffb46a" : "#ffd9a6", step: 1 / 60 }); root.add(x.mesh); return { x, life, i }; });
    return {
      root,
      update: (t, st) => {
        const c = st.craft.state, last = t >= E; c.visible = !last; c.antenna = 0;
        st.grade.fade = Math.max(...[C, D, E].map((x) => pulse(t, x - 0.35, x, x, x + 0.5)));
        pod.group.visible = t < C; flows.group.visible = t >= B && !last; down.mesh.visible = up.mesh.visible = false; trails.forEach(({ x }) => { x.mesh.visible = false; });
        if (last) {
          // The last orbit: the spacecraft becomes a meteor; then the Sun rises over the limb.
          const u = t - E - 0.7, rise = seg(t, E + 2.2, E + 6.4), f = orbitFrame(res, dawn - 96 + 128 * rise + 3 * Math.max(0, t - E - 6.4));
          st.sky.on = true; st.sky.origin.copy(f.r); st.sky.metresPerUnit = U; st.sky.sun.copy(f.sun); setGlobeAt(st, eye.up, 60); st.sky.stars = lerp(0.95, 0.25, rise); st.sky.nightGain = 1.3;
          const al = lerp(-0.40, -0.35, rise); st.cam.pos.set(0, 0, 0); st.cam.look.copy(f.along).multiplyScalar(Math.cos(al)).addScaledVector(f.up, Math.sin(al)).addScaledVector(f.right, -0.10 * (1 - rise) + 0.02); st.camUp.copy(f.up); st.cam.fov = 40; st.near = 0.05; st.far = 400;
          const shift = tmp.copy(eye.r).sub(f.r).multiplyScalar(6378137 / U); for (const { x, life, i } of trails) { x.mesh.position.copy(shift); x.set((i ? 4.0 * seg(u, 1.5, 1.8) : 6.5) * seg(u, 0, 0.8) * (1 - seg(u, i ? 2.4 : 2.9, i ? 3.2 : 3.9)), u, life); }
          return;
        }
        const f = orbitFrame(res, t0 + 4 * t + (t >= D ? 40 : t >= C ? 230 : 0)), far = t >= C;
        inOrbit(st, f, 5.0); setGlobeAt(st, orbitFrame(res, t0 + 40).up, far ? 76 : 74); st.sky.ground = far && t < D ? "mongolia" : "steppe"; st.light.envIntensity *= 1.3; st.sky.stars = 0.25;
        const R = new Vector3(1, 0, 0).transformDirection(f.local), Uu = f.up, Bk = new Vector3(0, 0, 1).transformDirection(f.local);
        // The deployer looks to the right of the track.
        point(q0, R, Bk);
        if (t < B) {
          const open = settle(seg(t, 0.7, 1.9)), x = Math.max(0, t - 1.9), stroke = (DOOR_Z - FEET_Z - 16) / 1000, v = 0.30, ta = (2 * stroke) / v, travel = x < ta ? 0.5 * (v / ta) * x * x : stroke + v * (x - ta);
          pod.group.quaternion.copy(q0); pod.group.position.copy(R).multiplyScalar(-0.20); pod.set(FEET_Z + 1000 * Math.min(travel, stroke), open);
          c.quaternion.copy(q0); c.position.copy(R).multiplyScalar(-0.20 + (FEET_Z + 170.25 + 2.5) / 1000 + travel);
          st.light.extent = 0.75; cams.a(t, st.cam); st.frameCam(f.local, tmp.set(0, 0, 0));
        } else if (t < C) {
          // Free flight: a slow tumble from the tip-off, the antenna opens, then the controller stops the motion.
          pod.group.quaternion.copy(q0); pod.group.position.copy(R).multiplyScalar(-1.35 - 0.34 * (t - B)); pod.set(DOOR_Z - 16, 1);
          const a = 0.16 + 0.62 * Math.max(0, t - B), w = new Vector3(0.35, 0.5, -0.8).normalize(); q1.setFromAxisAngle(w, 0.9 * a).multiply(q0);
          const k = seg(t, 7.6, C - 0.1); c.quaternion.copy(q1).slerp(f.q, k); c.antenna = settle(seg(t, 5.9, 7.4));
          cams.b(t, st.cam); st.frameCam(f.local, tmp.set(0, 0, 0)); st.light.extent = 0.30;
          flows.follow(c); for (const id of ["panel-px", "battery"]) flows.get(id).set(1.9 * seg(t, 8.3, 8.9), t, 1.05, 0.6);
        } else if (t < D) {
          c.quaternion.copy(f.q); c.antenna = 1; cams.c(t, st.cam); st.frameCam(f.local, tmp.set(0, 0, 0)); st.light.extent = 0.3; flows.follow(c);
          flows.get("panel-px").set(1.2, t, 1.05, 0.3); flows.get("battery").set(1.2, t, 1.05, 0.3);
          // Both directions of a pass, one after the other.
          const u = t - C, tip = new Vector3(0, 0, 0.168).applyQuaternion(f.q), below = tip.clone().addScaledVector(Uu, -3).addScaledVector(Bk, -1.2);
          down.set(0.8 * pulse(u, 0.5, 0.9, 1.7, 2.1), t, tip, below, st.cam.pos, { radius: 2.2, gap: 0.075, speed: 0.22, open: 0.80, front: 1.1 * clamp01((u - 0.5) / 1.1), start: 0.10 });
          up.set(0.8 * pulse(u, 1.9, 2.2, 3.0, 3.4), t, below, tip, st.cam.pos, { radius: 3.25, gap: 0.050, speed: 0.16, open: 0.30, front: 1.1 * clamp01((u - 1.7) / 1.0), start: 0.10 });
        } else {
          // Payload operations: the payload end looks at the Earth; its data go to the computer and its memory.
          point(q1, Uu, f.along); c.quaternion.copy(f.q).slerp(q1, 1); c.antenna = 1; cams.d(t, st.cam); st.frameCam(f.local, tmp.set(0, 0, 0)); st.light.extent = 0.3;
          const open = seg(t, D + 0.4, D + 1.3); c.shell = lerp(1, 0.16, open); c.harness = lerp(1, 0.4, open); flows.follow(c);
          for (const id of ["payload-data", "data-up", "data-down"]) flows.get(id).set(2.2 * open, t, 1.05, 0.6); flows.get("payload-power").set(1.5 * open, t, 1.05, 0.5);
        }
        st.light.rim.position.copy(st.cam.pos).addScaledVector(st.camUp, 0.3); st.light.rim.color.set("#dfeaff"); st.light.rim.intensity = t >= D ? 1.8 : t < B ? 1.7 : 1.0;
      },
      dispose: () => { pod.dispose(); flows.dispose(); down.dispose(); up.dispose(); trails.forEach(({ x }) => x.dispose()); void T; },
    };
  },
};
