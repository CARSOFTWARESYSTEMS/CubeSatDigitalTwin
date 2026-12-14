// Slide 14. The assembled spacecraft, a cutaway that sweeps along it, and the exploded view. All parts, positions and
// the order of separation come from the Hardware Explorer's registry geometry.
import { Group } from "three";
import { explode } from "../explode";
import { lying } from "../pose";
import { craftFlows } from "../wiring";
import type { SceneDef } from "../stage";
import { cameraTrack, lerp, pulse, seg } from "../timeline";

const cam = cameraTrack([
  { t: 0, pos: [0.46, 0.16, 0.74], look: [0.03, 0, 0], fov: 26 },
  { t: 3.4, pos: [0.30, 0.16, 0.68], look: [0.0, 0, 0], fov: 26 },
  { t: 7.2, pos: [0.04, 0.17, 0.56], look: [-0.065, -0.005, 0], fov: 26 },
  { t: 9.2, pos: [0.16, 0.20, 0.86], look: [0, 0, 0], fov: 27 },
  { t: 14.5, pos: [0.66, 0.26, 0.92], look: [0.016, 0.004, 0], fov: 26 },
  { t: 24, pos: [0.84, 0.22, 0.80], look: [0.016, 0.004, 0], fov: 26 },
]);

export const exploded: SceneDef = {
  id: "exploded", revealS: 16, posterS: 16,
  create: () => {
    const root = new Group(), flows = craftFlows(); root.add(flows.group);
    return {
      root,
      update: (t, st) => {
        st.inStudio(); st.studio.centre.set(0.05, 0.15);
        cam(t, st.cam);
        // On a tall screen the spacecraft stands upright in the picture, antenna end up, and fills its height.
        st.keepAspect = lerp(1.5, 0.92 + 0.26 * pulse(t, 2.6, 6, 7.4, 9.2) + 0.12 * seg(t, 10, 14), st.tall); st.cam.roll = -1.22 * st.tall;
        const c = st.craft.state; c.visible = true;
        lying(c.quaternion, -Math.PI / 4 + lerp(-0.55, 0, seg(t, 0, 3.6)));
        c.antenna = 1 - seg(t, 7.6, 9.2);
        // Cutaway: the quadrant towards the camera opens from the antenna end, then closes again before anything moves.
        const open = seg(t, 2.4, 4.6) - seg(t, 7.2, 9);
        c.cutSide = [-1, -1]; c.cutZ = open > 0 ? lerp(171.5, -182, open) : null;
        const p = pulse(t, 4.4, 5.2, 6.8, 7.4); flows.follow(c);
        for (const k of ["panel-my", "panel-mx", "battery", "bus-up", "bus-down", "data-up", "data-down"]) flows.get(k).set(1.6 * p, t);
        c.harness = 1 - seg(t, 8.8, 9.6);
        explode(st.craft, { screws: seg(t, 8.8, 9.8), panels: seg(t, 9.5, 12.2), frame: seg(t, 10.2, 12.9), ends: seg(t, 10.9, 13.4), stack: seg(t, 11.6, 14.8) });
        st.light.keyDir.set(0.35, 1, 0.65); st.light.key.intensity = 3.1; st.light.extent = lerp(0.24, 0.42, seg(t, 9.5, 13));
        st.light.rim.position.set(-1, 0.4, -0.8); st.light.rim.intensity = 1.2; st.light.envIntensity = 1.05;
      },
      dispose: () => flows.dispose(),
    };
  },
};
