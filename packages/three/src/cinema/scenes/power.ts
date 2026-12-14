// Slide 20. One orbit of the energy budget, from the engine's reference mission. Only the +X panel faces the Sun in this
// attitude, so only its cable carries current; the pack charges in sunlight and carries the loads in eclipse. Brightness
// follows the engine's power in each branch; every path is a registry connection.
import { Group } from "three";
import { bodyCam, eclipseEdges, inOrbit, orbitFrame, sampleAt, setGlobeAt } from "../orbit";
import type { SceneDef } from "../stage";
import { cameraTrack, camState, lerp, pulse, seg } from "../timeline";
import { craftFlows } from "../wiring";

// Three moments of one orbit, each with its own camera. In sunlight the camera stands on the Sun's side, in the local frame
// (right, up, backwards; m), with the horizon behind the spacecraft: the +X panel is lit and the open side faces the camera.
const NIGHT = 8.0, DAY = 14.2;
const sunlit = cameraTrack([
  { t: 0, pos: [0.52, 0.17, -0.66], look: [-0.015, -0.03, 0], fov: 30 },
  { t: 3.2, pos: [0.40, 0.25, -0.56], look: [0.01, -0.02, 0], fov: 30 },
  { t: 6.2, pos: [0.19, 0.27, -0.33], look: [0.072, 0.030, 0.02], fov: 30 },
  { t: 8.4, pos: [0.21, 0.26, -0.31], look: [0.074, 0.031, 0.02], fov: 30 },
]);
// In eclipse it is fixed to the spacecraft. pos: azimuth°, elevation°, distance (m); look.x: aim point on the long axis (m).
const eclipse = cameraTrack([{ t: NIGHT - 0.4, pos: [143, 18, 0.50], look: [-0.062, 0, 0], fov: 28 }, { t: DAY + 0.4, pos: [160, 15, 0.43], look: [-0.066, 0, 0], fov: 28 }]);
// After sunrise: right, up, backwards (m), the horizon in the lower third.
const morning = cameraTrack([{ t: DAY - 0.4, pos: [0.56, 0.30, -0.44], look: [0.015, -0.012, 0], fov: 30 }, { t: 20, pos: [0.64, 0.29, -0.40], look: [0.005, -0.014, 0], fov: 30 }]);

export const power: SceneDef = {
  id: "power", revealS: 18, posterS: 7.2, ground: ["southern"],
  create: (s) => {
    const root = new Group(), flows = craftFlows(); root.add(flows.group);
    const res = s.data.nominal, edges = eclipseEdges(res), dawn = edges.find((e) => !e.entering)!.t, dusk = edges.find((e) => e.entering && e.t > dawn)!.t, next = edges.find((e) => !e.entering && e.t > dusk)!.t;
    const peak = Math.max(...res.samples.map((x) => x.pvW)), k = camState();
    const mission = (t: number) => (t < NIGHT ? dawn + 620 + 8 * t : t < DAY ? dusk + 240 + 120 * (t - NIGHT) : next + 760 + 8 * (t - DAY));
    return {
      root,
      update: (t, st) => {
        const m = mission(t), f = orbitFrame(res, m), x = sampleAt(res, m), day1 = t < NIGHT, night0 = !day1 && t < DAY;
        st.grade.fade = Math.max(pulse(t, NIGHT - 0.45, NIGHT, NIGHT, NIGHT + 0.6), pulse(t, DAY - 0.45, DAY, DAY, DAY + 0.6));
        inOrbit(st, f, 4.4); setGlobeAt(st, orbitFrame(res, day1 ? dawn + 640 : next + 780).up, 74); st.sky.ground = night0 ? null : "southern";
        const c = st.craft.state; c.visible = true; c.quaternion.copy(f.q);
        if (night0) { eclipse(t, k); st.cam.fov = k.fov; bodyCam(st, f.q, k.pos.x, k.pos.y, k.pos.z, k.look.x); } else { (day1 ? sunlit : morning)(t, st.cam); st.frameCam(f.local, c.position); }
        const open = day1 ? seg(t, 3.0, 5.2) : 1;
        c.cutSide = [0, -1]; c.cutZ = open > 0 ? lerp(171.5, -182, open) : null;
        const on = day1 ? seg(t, 4.4, 5.6) : 1, pv = (x.pvW / peak) * (f.lit > 0 ? 1 : 0), w = (p: number) => Math.min(1.25, 0.28 + p / 4.5);
        flows.follow(c);
        flows.get("panel-px").set(2.4 * pv * on, t, day1 ? seg(t, 4.2, 5.8) * 1.06 : 1.06);
        flows.get("battery").set(x.chargeW > 0.02 ? 1.9 * w(x.chargeW) * (day1 ? seg(t, 5.4, 6.2) : 1) : 0, t);
        flows.get("battery-out").set(x.dischargeW > 0.02 ? 2.2 * w(x.dischargeW) * on : 0, t);
        const load = 1.8 * w(x.servedW) * (day1 ? seg(t, 6.0, 7.0) : 1);
        flows.get("bus-up").set(load, t); flows.get("bus-down").set(load, t); flows.get("payload-power").set(x.payloadActive ? 1.6 * (day1 ? seg(t, 6.2, 7.0) : 1) : 0, t);
        const inside = day1 ? seg(t, 3.4, 5.6) : 1;
        st.light.extent = 0.25; st.light.envIntensity = Math.max(st.light.envIntensity * 1.3, night0 ? 0.75 : 0.6); st.sky.nightGain = 0;
        st.light.rim.position.copy(st.cam.pos).addScaledVector(st.camUp, 0.35); st.light.rim.color.set("#d6e4f6"); st.light.rim.intensity = night0 ? 2.6 : lerp(0.7, day1 ? 2.4 : 1.3, inside);
        st.sky.stars = night0 ? 0.9 : 0.2;
      },
      dispose: () => flows.dispose(),
    };
  },
};
