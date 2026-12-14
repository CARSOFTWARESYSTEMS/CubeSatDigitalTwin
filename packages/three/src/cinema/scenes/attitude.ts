// Slide 26. Attitude control from the engine's closed loop: after a tip-off the B-dot controller damps the tumble with
// the magnetorquers, then the reaction wheels turn the long faces to the Sun and the payload end to the Earth.
// Time is compressed (a minute of slewing in a few seconds; more than an hour of damping in nine, with the spin drawn at
// a fixed multiple of the engine's rate at that moment). The traces are the paths of the two ends of the long axis.
import { CatmullRomCurve3, Group, Quaternion, Vector3 } from "three";
import { ADCS_MODULE } from "@cubetwin/core";
import { bodyQuaternionToScene } from "../../frames";
import { inOrbit, orbitFrame, setGlobeAt } from "../orbit";
import { Flows, POWER } from "../props/flow";
import { Trail } from "../props/trail";
import type { SceneDef } from "../stage";
import { cameraTrack, clamp01, lerp, pulse, seg } from "../timeline";

const DRAW = 9, SUN0 = 9.3, SUN1 = 12.6, EARTH0 = 13.6, EARTH1 = 17.4, SUN_S = 62, EARTH_S = 74;
// Local frame: right of track, up, backwards (the Sun is high behind the camera).
const cam = cameraTrack([
  { t: 0, pos: [0.30, 0.16, 0.94], look: [0, 0.01, 0], fov: 30 },
  { t: 2.6, pos: [0.22, 0.15, 0.70], look: [0, 0, 0], fov: 30 },
  { t: 4.6, pos: [0.10, 0.15, 0.40], look: [0, 0, 0], fov: 30 },
  { t: 7.6, pos: [-0.06, 0.17, 0.42], look: [0, 0, 0], fov: 30 },
  { t: 10.2, pos: [-0.22, 0.22, 0.74], look: [0, 0, 0], fov: 30 },
  { t: 14.0, pos: [-0.34, 0.24, 0.76], look: [0, -0.01, 0], fov: 30 },
  { t: 18.2, pos: [-0.38, 0.27, 0.80], look: [0, -0.015, 0], fov: 32 },
]);
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

export const attitude: SceneDef = {
  id: "attitude", revealS: 18.2, posterS: 18.2, ground: ["mediterranean"],
  create: (s) => {
    const { nominal: res, drawQ, drawMissionS, toSun, toEarth, detumble, slewStartS: T } = s.data, root = new Group();
    const qa = new Quaternion(), qb = new Quaternion();
    const mix = (a: readonly (readonly number[])[], x: number, out: Quaternion) => { const i = Math.max(0, Math.min(a.length - 2, Math.floor(x))); bodyQuaternionToScene(a[i]!, qa); bodyQuaternionToScene(a[i + 1]!, qb); return out.slerpQuaternions(qa, qb, clamp01(x - i)); };
    // Constant-speed time maps with soft ends.
    const sunS = (t: number) => SUN_S * seg(t, SUN0, SUN1), earthS = (t: number) => EARTH_S * seg(t, EARTH0, EARTH1) + Math.min(80, 2.2 * Math.max(0, t - EARTH1));
    const attitudeAt = (t: number, out: Quaternion) => (t < DRAW ? mix(drawQ, (t / DRAW) * (drawQ.length - 1), out) : t < EARTH0 ? mix(toSun.q, sunS(t) / 0.5, out) : mix(toEarth.q, earthS(t) / 0.5, out));
    const missionOf = (t: number) => T + (t < SUN0 ? -9 * (SUN0 - t) : t < EARTH0 ? sunS(t) * (1 - seg(t, EARTH0 - 1, EARTH0)) : earthS(t));
    // Wheel angles drawn: proportional to the integral of the engine's wheel momentum.
    const angles = (run: typeof toSun, from: readonly number[]) => { const out = [[...from]]; for (let i = 1; i < run.h.length; i++) out.push(out[i - 1]!.map((a, k) => a + run.h[i]![k]! * 2600)); return out; };
    const a1 = angles(toSun, [0, 0, 0]), a2 = angles(toEarth, a1[Math.round(SUN_S / 0.5)]!);
    const spinAt = (t: number) => { const a = t < EARTH0 ? a1 : a2, x = Math.min(a.length - 2, (t < EARTH0 ? sunS(t) : earthS(t)) / 0.5), i = Math.floor(x); return [0, 1, 2].map((k) => lerp(a[i]![k]!, a[i + 1]![k]!, x - i)) as [number, number, number]; };
    const speed = detumble.w.map((w) => Math.hypot(...w));
    // Current in the magnetorquers: a sleeve on each rod and on the air coil.
    const m = ADCS_MODULE, flows = new Flows(), o = { colour: POWER, gap: 14, width: 4.5, speed: 34, base: 0.35 };
    m.rods.forEach((r) => { const L = m.rodLength / 2 - 4, d = r.axis, c = r.c; flows.add(r.id, [V(c[0] - d[0] * L, c[1] - d[1] * L, c[2]), V(c[0], c[1], c[2]), V(c[0] + d[0] * L, c[1] + d[1] * L, c[2])], { ...o, radius: m.rodDiameter / 2 + 0.5 }); });
    { const a = m.coil.halfX, b = m.coil.halfY, r = 6, z = m.coil.z, p: Vector3[] = []; for (const [cx, cy, q] of [[a - r, b - r, 0], [-a + r, b - r, 1], [-a + r, -b + r, 2], [a - r, -b + r, 3]] as const) for (let i = 0; i <= 4; i++) { const t = ((q + i / 4) * Math.PI) / 2; p.push(V(cx + r * Math.cos(t), cy + r * Math.sin(t), z)); } flows.add("coil", new CatmullRomCurve3([...p, p[0]!.clone().add(V(0, -0.01, 0))], false, "centripetal").getPoints(120), { ...o, radius: 2.3 }); }
    root.add(flows.group);
    const tip = (z: number) => { const q = new Quaternion(); return (t: number, out: Vector3) => out.set(0, 0, z).applyQuaternion(attitudeAt(t, q)); };
    const up = new Trail(tip(0.196), 0, EARTH1 + 0.4), down = new Trail(tip(-0.196), 0, EARTH1 + 0.4, { colour: "#ffcf96" });
    root.add(up.mesh, down.mesh);
    const ref = orbitFrame(res, T - 100), at = new Vector3();
    return {
      root,
      update: (t, st) => {
        const f = orbitFrame(res, missionOf(t)), c = st.craft.state; c.visible = true;
        inOrbit(st, f, 5.4); setGlobeAt(st, ref.up, 8); st.sky.ground = "mediterranean";
        attitudeAt(t, c.quaternion);
        cam(t, st.cam); st.frameCam(f.local, at.set(0, 0, -0.128 * pulse(t, 2.6, 4.6, 7.6, 10)).applyQuaternion(c.quaternion));
        // The shell clears to show the actuators at work, and closes for the final attitude.
        const open = pulse(t, 2.4, 4.0, 15.4, 17.0);
        c.shell = lerp(1, 0.13, open); c.harness = 1 - open;
        c.show["wheels-open"] = open > 0.02; c.show.wheels = !c.show["wheels-open"]; c.spin = spinAt(t);
        for (const p of ["payload", "obc", "eps", "battery", "radio"] as const) c.light[p] = lerp(1, 0.55, open);
        const rate = t < DRAW ? speed[Math.min(speed.length - 1, Math.round(drawMissionS[Math.round((t / DRAW) * (drawMissionS.length - 1))]! / 20))]! / speed[0]! : 0;
        const coil = 2.0 * Math.sqrt(rate) * open * (1 - seg(t, 8.2, 9));
        flows.follow(c);
        for (const id of ["mtq-x", "mtq-y", "coil"]) flows.get(id).set(coil, t, 1.05, 0.5);
        const trail = seg(t, 0.2, 1.2) * (1 - seg(t, EARTH1 - 0.2, EARTH1 + 0.4));
        up.set(1.5 * trail, t, 2.2); down.set(1.2 * trail, t, 2.2);
        st.light.extent = 0.27; st.light.envIntensity *= 1.35; st.sky.stars = 0.25;
        st.light.rim.position.copy(st.cam.pos).addScaledVector(st.camUp, 0.3); st.light.rim.color.set("#dfeaff"); st.light.rim.intensity = lerp(0.9, 2.2, open);
      },
      dispose: () => { flows.dispose(); up.dispose(); down.dispose(); },
    };
  },
};
