// Slide 44. A verification campaign in five places: the bench (functional test, then an injected fault and its recovery),
// the shaker, the thermal-vacuum chamber, the anechoic chamber, and delivery. The equipment is generic and the motion,
// levels and temperatures are illustrative: this is what the tests look like, not a record of tests that were run.
import { Color, Group, Quaternion, Vector3 } from "three";
import { temperatureColor } from "../../thermal";
import { NODE_KEYS, type NodeKey } from "../craftMaterials";
import { lying, upright } from "../pose";
import { anechoic, bench, shaker, transportCase, vacuum } from "../props/test-rigs";
import { Waves } from "../props/waves";
import type { SceneDef } from "../stage";
import { cameraTrack, clamp01, lerp, pulse, seg, type CamKey } from "../timeline";
import { craftFlows } from "../wiring";

/** Start of each place; the picture dips to black between them. */
const B = 5.2, C = 9.0, D = 13.2, E = 16.2;
const key = (t: number, pos: CamKey["pos"], look: CamKey["look"], fov = 30): CamKey => ({ t, pos, look, fov });
const cams = {
  a: cameraTrack([key(0, [0.50, 0.40, 1.02], [0.02, 0.12, 0], 32), key(B, [0.20, 0.30, 0.74], [0.015, 0.115, 0], 32)]),
  b: cameraTrack([key(B, [0.62, 0.36, 1.30], [0, 0.03, 0], 32), key(C, [0.36, 0.32, 0.98], [0, 0.13, 0], 32)]),
  c: cameraTrack([key(C, [0.22, 0.16, 1.95], [0, -0.03, 0], 32), key(C + 1.7, [0.12, 0.10, 0.80], [0, -0.06, 0], 34), key(D, [-0.12, 0.08, 0.62], [0, -0.062, 0], 34)]),
  d: cameraTrack([key(D, [0.10, 0.42, 1.70], [0.02, 0.06, 0], 32), key(E, [-0.12, 0.34, 1.46], [0.04, 0.06, 0], 32)]),
  e: cameraTrack([key(E, [0.34, 0.52, 0.86], [0, 0.10, 0], 30), key(19.4, [0.24, 0.44, 0.74], [0, 0.085, 0], 30)]),
};

export const testing: SceneDef = {
  id: "testing", revealS: 19.2, posterS: 7.4,
  create: (s) => {
    const root = new Group(), M = s.craft.mats, rigs = { a: bench(M), b: shaker(M), c: vacuum(M), d: anechoic(M), e: transportCase(M) }, flows = craftFlows(), waves = new Waves("#a9dcff"), q = new Quaternion();
    root.add(...Object.values(rigs).map((r) => r.group), flows.group, waves.mesh);
    const glow = new Color(), tip = new Vector3(), horn = new Vector3(-0.36, 0, 0);
    return {
      root,
      update: (t, st) => {
        const at = t < B ? "a" : t < C ? "b" : t < D ? "c" : t < E ? "d" : "e", rig = rigs[at], c = st.craft.state;
        (Object.keys(rigs) as (keyof typeof rigs)[]).forEach((k) => { rigs[k].group.visible = k === at; });
        st.grade.fade = Math.max(...[B, C, D, E].map((x) => pulse(t, x - 0.3, x, x, x + 0.45)));
        st.inStudio(); cams[at](t, st.cam); st.keepAspect = { a: 1.72, b: 1.24, c: 1.4, d: 1.5, e: 1.3 }[at];
        c.visible = true; c.position.set(...rig.seat); c.antenna = 0; flows.group.visible = at === "a"; waves.mesh.visible = false;
        st.light.key.intensity = 2.5; st.light.keyDir.set(0.4, 1, 0.7); st.light.extent = 0.5; st.light.target.set(0, 0.1, 0); st.light.rim.position.set(-0.8, 0.5, -1); st.light.rim.intensity = 1;
        if (at === "a") {
          // Functional test through the umbilical; then one bus is cut on purpose and the computer recovers it.
          upright(c.quaternion, Math.PI - 0.30); c.cutSide = [0, 1]; const open = seg(t, 0.5, 1.9); c.cutZ = open > 0 ? lerp(171.5, -182, open) : null;
          flows.follow(c); const on = 1.9 * seg(t, 1.6, 2.4), fault = pulse(t, 3.1, 3.2, 4.1, 4.5);
          for (const id of ["data-up", "data-down", "payload-data"]) flows.get(id).set(on * (id === "payload-data" ? 1 - fault : 1), t, 1.05, 0.6);
          flows.get("payload-power").set(2.4 * fault * (0.55 + 0.45 * Math.sin(t * 16)), t, 1.05, 0.6);
          rigs.a.screen.uniforms.t!.value = t; rigs.a.screen.uniforms.fault!.value = fault;
        } else if (at === "b") {
          // Sine sweep, drawn many times larger than life and far slower.
          const u = t - B, level = pulse(u, 0.7, 1.6, 3.2, 3.7), phase = 2 * Math.PI * (2.2 * u + 0.55 * u * u), z = 2.6 * level * Math.sin(phase);
          upright(c.quaternion, Math.PI * 0.78); rigs.b.table.position.z = z; c.position.y += z / 1000;
          st.light.extent = 0.62; st.light.target.set(0, 0, 0);
        } else if (at === "c") {
          // The door closes behind the camera; lamps heat, then the shroud turns cold. Colours: the Temperature view's scale.
          const u = t - C, shut = seg(u, 0.9, 2.0), hot = pulse(u, 1.5, 2.2, 2.7, 3.2), cold = seg(u, 2.9, 3.8), T = lerp(20, 50, hot) - 40 * cold;
          lying(c.quaternion, -Math.PI / 4 - 0.25); c.heat = 0.62 * seg(u, 1.4, 2.1);
          st.craft.setTemperatures(Object.fromEntries(NODE_KEYS.map((n) => [n, temperatureColor(T + (n === "+X" || n === "-Y" ? 3 * hot - 4 * cold : n === "-X" || n === "+Y" ? -6 * hot + 5 * cold : n === "frame" ? -10 * hot + 9 * cold : -14 * hot + 14 * cold))])) as Partial<Record<NodeKey, string>>);
          rigs.c.lamp.color.set("#ff9a4a").multiplyScalar(0.02 + 5.5 * hot); rigs.c.black.emissive.copy(glow.set("#0d3f86").multiplyScalar(0.10 * cold)).add(new Color("#5a1c04").multiplyScalar(0.14 * hot));
          st.light.keyDir.set(0.25, 0.45, 1); st.light.key.color.set(hot > 0.02 ? glow.set("#fff6ea").lerp(new Color("#ffb070"), hot) : "#fff6ea"); st.light.key.intensity = lerp(2.4, 0.7 + 1.5 * hot, shut); if (shut > 0.5) st.light.keyDir.set(0.2, 1, 0.25);
          st.light.envIntensity = lerp(0.9, 0.40, shut); st.light.target.set(0, -0.06, 0); st.light.extent = 0.6; st.studio.backdrop = 0.5; st.light.rim.intensity = 0.5; st.light.rim.position.set(0.2, 0.5, 1); st.light.rim.color.set(cold > 0.3 ? "#9cc6ff" : "#ffd9b0");
        } else if (at === "d") {
          const u = t - D; c.antenna = 1; lying(c.quaternion, 0, 0).premultiply(q.setFromAxisAngle(UP, 0.35 + 0.5 * u));
          tip.set(0, 0, 0.168).applyQuaternion(c.quaternion).add(c.position);
          waves.set(0.75 * seg(u, 0.5, 1.1), t, tip, horn.set(-0.36, 0, 0), st.cam.pos, { radius: 0.95, gap: 0.085, speed: 0.22, open: 0.85, front: 1.1 * clamp01((u - 0.5) / 1.3), start: 0.12 });
          st.light.extent = 1.0; st.light.target.set(0, 0, 0); st.light.keyDir.set(0.15, 1, 0.55); st.light.envIntensity = 0.55; st.light.key.intensity = 2.8; st.light.rim.intensity = 0.8;
        } else {
          const down = seg(t, E + 0.5, E + 2.2); lying(c.quaternion, Math.PI / 2); c.position.y = rig.seat[1] + 0.24 * (1 - down);
          st.light.target.set(0, 0.06, 0); st.light.extent = 0.5; st.light.key.intensity = 3.2; st.light.keyDir.set(0.3, 1, 0.55);
        }
      },
      dispose: () => { Object.values(rigs).forEach((r) => r.dispose()); flows.dispose(); waves.dispose(); },
    };
  },
};
const UP = new Vector3(0, 1, 0);
