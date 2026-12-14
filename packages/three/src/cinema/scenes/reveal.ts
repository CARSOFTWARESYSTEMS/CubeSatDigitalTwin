// Slide 2. CT-REF-3U comes out of eclipse: orbital sunrise; then, a quarter of an hour later, the spacecraft over the day
// side. Orbit, attitude, Sun direction and the moment of sunrise are the engine's reference mission; time runs about ten
// times faster than real within each shot.
import { Group } from "three";
import { eclipseEdges, inOrbit, orbitFrame, setGlobe } from "../orbit";
import type { SceneDef } from "../stage";
import { cameraTrack, pulse } from "../timeline";

// Keys are (right, up, backwards) about the spacecraft: behind it, looking at the limb where the Sun comes up; then from
// the sunlit side, looking back over the ground track.
const CUT = 7.0;
const dawn = cameraTrack([
  { t: 0, pos: [0.22, 0.25, 0.98], look: [-0.02, -0.03, 0], fov: 32 },
  { t: CUT + 0.4, pos: [0.44, 0.22, 0.86], look: [0.0, -0.03, 0], fov: 32 },
]);
const day = cameraTrack([
  { t: CUT - 0.4, pos: [0.98, 0.30, -0.36], look: [0.0, -0.04, 0.0], fov: 31 },
  { t: 18, pos: [0.64, 0.35, -0.68], look: [-0.005, -0.055, 0.02], fov: 30 },
]);

export const reveal: SceneDef = {
  id: "reveal", revealS: 16, posterS: 15.5, ground: ["siberia", "india"],
  create: (s) => {
    const res = s.data.nominal, rise = eclipseEdges(res).find((e) => !e.entering)!.t, ref = orbitFrame(res, rise + 985);
    return {
      root: new Group(),
      update: (t, st) => {
        const first = t < CUT, f = orbitFrame(res, first ? rise - 46 + 12 * t : rise + 885 + 11 * (t - CUT));
        setGlobe(st, ref.up, ref.along.clone().negate(), 72, 4); // southbound day pass; the camera looks back towards India
        inOrbit(st, f, first ? 5.4 : 4.2); st.sky.ground = first ? "siberia" : "india";
        const c = st.craft.state;
        c.visible = true; c.quaternion.copy(f.q);
        (first ? dawn : day)(t, st.cam);
        st.frameCam(f.local, c.position);
        st.light.extent = 0.26;
        st.grade.fade = pulse(t, CUT - 0.5, CUT - 0.02, CUT + 0.02, CUT + 0.8);
        if (first) {
          // A faint light from the camera's side: the spacecraft reads as a shape before the Sun is up.
          st.light.rim.position.copy(f.up).multiplyScalar(0.9).addScaledVector(f.right, -0.7).addScaledVector(f.along, -1); st.light.rim.color.set("#a9c6f2"); st.light.rim.intensity = 0.95;
          st.light.envIntensity = Math.max(st.light.envIntensity, 0.10);
          st.sky.stars = 1; st.sky.nightGain = 1.5; st.grade.exposure = 1.7;
        } else { st.light.rim.position.copy(st.cam.pos).addScaledVector(f.up, 0.4); st.light.rim.color.set("#dfeaff"); st.light.rim.intensity = 0.55; st.sky.stars = 0.12; }
      },
    };
  },
};
