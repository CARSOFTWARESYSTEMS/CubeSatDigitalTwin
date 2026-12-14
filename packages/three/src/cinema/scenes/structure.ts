// Slide 17. The load path first: rails, frames, rods, spacers and fasteners. Then a representative vibration mode
// (a shape, drawn far larger than life; not a computed response). Then the temperature of each face through a real
// orbit of the engine's eight-node body network, in sunlight and in eclipse.
import { Group } from "three";
import { temperatureColor } from "../../thermal";
import type { NodeKey } from "../craftMaterials";
import { eclipseEdges, inOrbit, orbitFrame, setGlobeAt } from "../orbit";
import { lying } from "../pose";
import type { SceneDef } from "../stage";
import { cameraTrack, lerp, lin, pulse, seg } from "../timeline";

const cam = cameraTrack([
  { t: 0, pos: [-0.24, 0.075, 0.22], look: [-0.135, 0.028, 0.02], fov: 25 },
  { t: 3.6, pos: [0.05, 0.085, 0.25], look: [0.04, 0.018, 0.0], fov: 25 },
  { t: 6, pos: [0.26, 0.17, 0.66], look: [0.0, 0, 0], fov: 26 },
  { t: 11, pos: [0.12, 0.17, 0.70], look: [0.0, 0, 0], fov: 26 },
]);
/** Beside the spacecraft on its sunlit side, the horizon in the lower third (right, up, backwards; unit: distance). */
const side = (z: number, k: number) => [0.80 - 0.10 * k, 0.20 + 0.03 * k, z] as const;
const NODES: [NodeKey, string][] = [["+X", "+X"], ["-X", "-X"], ["+Y", "+Y"], ["-Y", "-Y"], ["+Z", "+Z"], ["-Z", "-Z"], ["frame", "frame"], ["inside", "inside"], ["battery", "inside"]];
const CUT = 10.4, NIGHT = 13.4, DAY = 16.4;

export const structure: SceneDef = {
  id: "structure", revealS: 18, posterS: 9.2, ground: ["steppe", "southern"],
  create: (s) => {
    const root = new Group(), res = s.data.nominal, body = s.data.body, T = res.metrics.periodS;
    const last = eclipseEdges(res).filter((e) => e.entering && e.t + 0.8 * T < body.t.at(-1)!).at(-1)!.t;
    const shade = eclipseEdges(res).find((e) => !e.entering && e.t > last)!.t - last;
    const temp = (id: string, t: number) => { const a = (body.T as Record<string, number[]>)[id]!, d = body.t[1]! - body.t[0]!, x = Math.min(a.length - 1.001, Math.max(0, (t - body.t[0]!) / d)), i = Math.floor(x); return lerp(a[i]!, a[i + 1]!, x - i) - 273.15; };
    return {
      root,
      update: (t, st) => {
        const c = st.craft.state; c.visible = true;
        st.grade.fade = Math.max(pulse(t, CUT - 0.5, CUT, CUT, CUT + 0.7), pulse(t, NIGHT - 0.4, NIGHT, NIGHT, NIGHT + 0.5), pulse(t, DAY - 0.4, DAY, DAY, DAY + 0.6));
        if (t < CUT) {
          st.inStudio(); st.studio.centre.set(0, 0.1); cam(t, st.cam); st.keepAspect = lerp(1.5, 0.9, st.tall); st.cam.roll = -1.3 * st.tall;
          lying(c.quaternion, -Math.PI / 4); c.antenna = 0;
          for (const p of ["solar-px", "solar-mx", "solar-py", "solar-my"] as const) c.show[p] = false;
          c.screws = 0; c.harness = 0;
          const boards = seg(t, 2.2, 3.8);
          for (const p of ["payload", "adcs", "obc", "eps", "battery", "radio"] as const) c.light[p] = lerp(0.10, 1, boards);
          // Vibration: amplitudes in mm on screen, for explanation only.
          const shake = pulse(t, 5.6, 6.8, 9.6, 10.3), w = 2 * Math.PI * 1.15;
          c.modeTint = 0.9 * shake; c.bend = 11 * shake * Math.sin(w * t); c.plate = 8 * shake * Math.sin(w * t + 0.9);
          st.light.keyDir.set(0.25, 1, 0.8); st.light.key.intensity = 3.0; st.light.extent = 0.25; st.light.envIntensity = lerp(1.1, 0.8, shake);
          st.light.rim.position.set(-1, 0.3, -0.7); st.light.rim.intensity = 1.3 * (1 - 0.6 * shake);
        } else {
          // Three moments of one orbit: before dusk, through the eclipse, and after the next sunrise.
          const first = t < NIGHT, night = !first && t < DAY;
          const m = first ? last - 760 + 9 * (t - CUT) : night ? last + 30 + (shade - 60) * lin(t, NIGHT, DAY) : last + shade + 760 + 9 * (t - DAY), f = orbitFrame(res, m);
          inOrbit(st, f, 3.6); setGlobeAt(st, orbitFrame(res, first ? last - 740 : last + shade + 780).up, first ? 73 : 76); st.sky.ground = first ? "steppe" : night ? null : "southern";
          c.quaternion.copy(f.q);
          // In eclipse the camera keeps its place among the stars, so the view of the spacecraft does not change.
          const g = night ? orbitFrame(res, last - 760 + 9 * (NIGHT - CUT)) : f, p = side(t < DAY ? 0.62 : -0.62, seg(t, t < DAY ? CUT : DAY, t < DAY ? DAY : 21));
          st.cam.pos.set(p[0], p[1], p[2]).multiplyScalar(0.94); st.cam.look.set(0, -0.015, 0); st.cam.fov = 30; st.frameCam(g.local, c.position);
          c.heat = 0.96; st.craft.setTemperatures(Object.fromEntries(NODES.map(([n, id]) => [n, temperatureColor(temp(id, m))])));
          st.light.extent = 0.26; st.light.envIntensity = Math.max(0.3, st.light.envIntensity); st.sky.stars = night ? 0.9 : 0.15; st.sky.nightGain = 0;
          st.light.rim.position.copy(st.cam.pos).addScaledVector(st.camUp, 0.5); st.light.rim.color.set("#ffffff"); st.light.rim.intensity = 0.9;
        }
      },
    };
  },
};
