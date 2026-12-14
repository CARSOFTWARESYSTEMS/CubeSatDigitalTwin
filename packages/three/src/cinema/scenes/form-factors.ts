// Slide 5. Four standard sizes side by side at the same scale; three step back into the dark and CT-REF-3U opens, one
// engineering discipline at a time: structure, power wiring, boards, and the software's traffic on the stack bus.
import { Group } from "three";
import { upright } from "../pose";
import { cubesat } from "../props/cubesats";
import { craftFlows } from "../wiring";
import type { SceneDef } from "../stage";
import { cameraTrack, lerp, pulse, seg } from "../timeline";

const HALF = 0.17025, X3 = -0.235;
const cam = cameraTrack([
  { t: 0, pos: [-1.02, 0.20, 1.12], look: [-0.34, 0.15, 0], fov: 27 },
  { t: 5.4, pos: [0.10, 0.36, 1.82], look: [0.035, 0.165, 0], fov: 27 },
  { t: 9.4, pos: [0.12, 0.36, 1.02], look: [X3, 0.176, 0], fov: 25 },
  { t: 12.6, pos: [0.06, 0.26, 0.58], look: [X3, 0.100, 0], fov: 25 },
  { t: 15.2, pos: [-0.02, 0.22, 0.60], look: [X3, 0.094, 0], fov: 25 },
  { t: 18.5, pos: [0.06, 0.34, 1.00], look: [X3, 0.170, 0], fov: 25 },
]);

export const formFactors: SceneDef = {
  id: "form-factors", revealS: 18, posterS: 17,
  create: (s) => {
    const root = new Group(), dim = { value: 1 };
    const kits = [["1U", -0.46], ["6U", 0.055], ["12U", 0.45]] as const;
    const models = kits.map(([k, x]) => { const c = cubesat(k, s.craft.mats, dim); c.group.position.set(x, k === "1U" ? 0.05675 : HALF, 0); c.group.rotation.x = -Math.PI / 2; root.add(c.group); return c; });
    const flows = craftFlows(); root.add(flows.group);
    return {
      root,
      update: (t, st) => {
        st.inStudio(0, 3.2);
        cam(t, st.cam); st.keepAspect = lerp(1.8, lerp(0.84, 1.2, pulse(t, 9.4, 12.2, 15.4, 18.4)), seg(t, 5.6, 10));
        const c = st.craft.state, focus = seg(t, 5.2, 8.6), open = seg(t, 7.6, 11);
        dim.value = 1 - 0.985 * focus;
        models.forEach((m) => { m.group.position.z = -0.5 * focus; m.group.visible = focus < 0.999; });
        c.visible = true; c.position.set(X3, HALF + 0.0005, 0); upright(c.quaternion, lerp(0, -0.5, seg(t, 5.2, 9.4)) - 0.012 * Math.max(0, t - 9.4));
        c.antenna = 0;
        c.cutSide = [1, -1]; c.cutZ = open > 0 ? lerp(171, -182, open) : null;
        const on = (a: number) => lerp(0.06, 1, seg(t, a, a + 1.4));
        const dark = 1 - seg(t, 7.2, 8.6), lit = (a: number) => Math.max(dark, on(a));
        c.harness = Math.max(dark, lerp(0.0, 1, seg(t, 10.2, 11.4)));
        for (const k of ["eps", "battery"] as const) c.light[k] = lit(10.6);
        for (const k of ["obc", "radio", "adcs", "payload"] as const) c.light[k] = lit(12.4);
        const p = seg(t, 10.8, 12), d = seg(t, 14, 15.2);
        flows.group.visible = t > 10;
        for (const k of ["panel-my", "panel-px", "battery", "bus-up", "bus-down", "payload-power"]) flows.get(k).set(1.5 * p, t);
        for (const k of ["data-up", "data-down", "payload-data"]) flows.get(k).set(2.2 * d, t);
        st.light.keyDir.set(lerp(-0.55, 0.5, seg(t, 0, 9)), 1.0, 0.75); st.light.target.set(lerp(0, X3, focus), 0.14, 0);
        flows.follow(c);
        st.light.extent = lerp(0.85, 0.34, seg(t, 5.2, 8.8)); st.light.key.intensity = 3.2; st.light.rim.position.set(0.9, 0.7, -1); st.light.rim.intensity = 1.1;
        st.light.envIntensity = lerp(1.25, 0.95, focus) * seg(t, -0.6, 2.2) + 0.12 * pulse(t, 14, 15, 16, 17);
      },
      dispose: () => { models.forEach((m) => m.dispose()); flows.dispose(); },
    };
  },
};
