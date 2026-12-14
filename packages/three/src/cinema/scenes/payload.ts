// Slide 35. First, examples of what may ride in a CubeSat: an imager (its rays are drawn to the focus of its lenses), a
// radio payload and an optional propulsion module. They are representative and are not fitted to the reference craft.
// Then CT-REF-3U's own payload goes in, and one measurement travels through the real path: sensor, payload processor,
// SPI harness, onboard computer and its memory, UART, radio, coax, antenna.
import { Group, Quaternion, Vector3 } from "three";
import { upright } from "../pose";
import { DATA, Flows } from "../props/flow";
import { turned } from "../props/kit";
import { imager, propulsion, receiver } from "../props/payloads";
import { Waves } from "../props/waves";
import type { SceneDef } from "../stage";
import { cameraTrack, clamp01, lerp, pulse, seg } from "../timeline";
import { boardZ, coax, payloadSpi } from "../wiring";

const CUT = 7.0;
const line = cameraTrack([
  { t: 0, pos: [-0.27, 0.13, 0.36], look: [-0.20, 0.052, 0], fov: 27 },
  { t: 2.6, pos: [-0.14, 0.115, 0.36], look: [-0.17, 0.052, 0], fov: 27 },
  { t: 4.8, pos: [0.06, 0.15, 0.46], look: [0.02, 0.048, 0], fov: 28 },
  { t: 7.0, pos: [0.03, 0.18, 0.70], look: [0.0, 0.045, 0], fov: 28 },
]);
const craftCam = cameraTrack([
  { t: CUT, pos: [0.30, 0.02, 0.62], look: [0, -0.125, 0], fov: 26 },
  { t: 9.6, pos: [0.17, -0.055, 0.36], look: [0, -0.135, 0], fov: 26 },
  { t: 11.0, pos: [0.10, -0.080, 0.25], look: [0, -0.140, 0], fov: 26 },
  { t: 13.0, pos: [0.085, -0.025, 0.25], look: [0, -0.095, 0], fov: 26 },
  { t: 14.8, pos: [0.13, 0.045, 0.31], look: [0, -0.025, 0], fov: 26 },
  { t: 18.8, pos: [0.30, 0.17, 0.86], look: [0, 0.030, 0], fov: 28 },
]);
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

export const payload: SceneDef = {
  id: "payload", revealS: 18.8, posterS: 3,
  create: (s) => {
    const root = new Group(), table = new Group(), M = s.craft.mats; root.add(table);
    const cam = imager(M), rf = receiver(M), prop = propulsion(M); table.add(cam.group, rf.group, prop.group);
    // The imager lies in its cradle position with the opened side to the viewer; the others stand.
    cam.group.quaternion.copy(turned("y", -Math.PI / 2)).multiply(turned("z", 0)); cam.group.position.set(-0.155, 0.046, 0);
    rf.group.quaternion.copy(turned("x", -Math.PI / 2)).premultiply(turned("y", 0.5)); rf.group.position.set(0.055, 0.003, 0);
    prop.group.quaternion.copy(turned("x", -Math.PI / 2)).premultiply(turned("y", -0.35)); prop.group.position.set(0.215, 0.0165, -0.01);
    // One measurement's way through the spacecraft, in eight legs; each begins when the one before ends.
    const q = upright(new Quaternion(), Math.PI), p = boardZ("payload-hm") + 1.3, o = boardZ("obc") + 1.3, r = boardZ("radio-uhf") + 1.3, d = { colour: DATA, radius: 0.5, gap: 11, width: 2.4, speed: 40, base: 0.2 };
    const flows = new Flows(), hb = -42.4;
    const legs: [string, Vector3[], number, number, object?][] = [
      ["sensor", [V(0, 0, p - 18), V(0, 0, p - 4), V(0, 0, p), V(-7, 6, p), V(-13, 11, p)], 10.2, 10.9], ["adc", [V(-12.6, 14, p), V(-7, 15, p), V(-3, 14, p)], 10.9, 11.3], ["proc", [V(3, 14, p), V(9, 12.4, p), V(18, 14, p), V(28, 24, p)], 11.3, 11.8],
      ["spi", payloadSpi().reverse(), 11.8, 12.6, { radius: 1.1, gap: 18, width: 4, speed: 60 }], ["obc", [V(31.5, 12, o), V(22, 8.4, o), V(12, 7.4, o), V(2.6, 9.4, o)], 12.6, 13.0], ["store", [V(2.6, 17, o), V(8, 18.6, o), V(11, 22.5, o), V(14.4, 24, o)], 13.0, 13.4],
      ["uart", [V(-9, 3.6, o), V(-9.5, -6, o), V(-12.5, -14, o), V(-12.5, -33, o), V(-12.5, hb, o + 3), V(-12.5, hb, (o + r) / 2), V(-12.5, hb, r + 2), V(-12.5, -33, r), V(-14, -4, r), V(-16, 14, r)], 13.4, 14.2, { radius: 0.8 }],
      ["rf", [V(-12, 18, r), V(-2, 19, r), V(14, 19, r), V(33, 20, r)], 14.2, 14.6], ["coax", coax(), 14.6, 15.4, { radius: 1.2, gap: 26, width: 6, speed: 80, colour: "#dfeaff" }],
    ];
    for (const [id, pts, , , x] of legs) flows.add(id, pts, { ...d, ...x });
    const waves = new Waves("#a9dcff"); root.add(flows.group, waves.mesh);
    const tip = V(0, 0.168, 0), up = V(0, 1, 0);
    return {
      root,
      update: (t, st) => {
        st.grade.fade = pulse(t, CUT - 0.35, CUT, CUT, CUT + 0.6); const c = st.craft.state, first = t < CUT;
        table.visible = first; flows.group.visible = !first; waves.mesh.visible = false;
        if (first) {
          st.inStudio(0, 1.5); st.studio.centre.set(-0.1, 0.1); line(t, st.cam); st.keepAspect = 1.7;
          cam.group.position.y = 0.046; const on = seg(t, 0.5, 1.4);
          cam.rays.all.forEach((f) => f.set(0.95 * on * (1 - seg(t, 4.0, 5.0)), t, 1.06 * seg(t, 0.5, 1.9), 0.35));
          cam.dim.value = 1; rf.dim.value = lerp(0.12, 1, seg(t, 2.4, 3.8)); prop.dim.value = lerp(0.12, 1, seg(t, 3.4, 4.8));
          st.light.keyDir.set(0.25, 1, 0.7); st.light.key.intensity = 2.6; st.light.extent = 0.34; st.light.target.set(0.02, 0.03, 0); st.light.envIntensity = 1.0; st.light.rim.position.set(-0.8, 0.5, -1); st.light.rim.intensity = 1.2;
          return;
        }
        st.inStudio(); st.studio.centre.set(0, 0.05); craftCam(t, st.cam);
        c.visible = true; c.quaternion.copy(q); c.cutSide = [0, 1]; c.cutZ = -182;
        // Integration: up along the four rods, then the end plate and its screws close below.
        const inp = seg(t, 7.5, 9.0), close = seg(t, 8.7, 9.7);
        c.offset.payload = c.offset.sensor = [0, 0, -120 * (1 - inp)]; if (close < 1) st.craft.openEnds(170 * (1 - close), 0); c.screws = 0;
        c.harness = seg(t, 9.2, 10.0);
        // The light follows the data.
        const reach = (a: number) => lerp(0.22, 1, seg(t, a - 0.3, a + 0.4)), all = seg(t, 16, 17.4), dark = seg(t, 9.6, 10.6), own = (a: number) => Math.max(lerp(1, reach(a), dark), all);
        c.light.payload = 1; c.light.obc = own(12.6); c.light.radio = own(14.1); c.light.antenna = own(15.3);
        for (const x of ["adcs", "eps", "battery"] as const) c.light[x] = Math.max(1 - 0.78 * dark, all);
        c.light.structure = Math.max(1 - 0.55 * dark, all);
        flows.follow(c); const calm = lerp(1, 0.55, all);
        for (const [id, , a, b] of legs) flows.get(id).set(2.3 * calm * seg(t, a - 0.05, a + 0.1), t, 1.06 * clamp01((t - a) / (b - a)), id === "uart" || id === "coax" || id === "spi" ? 0.6 : 0.25);
        waves.set(0.8 * seg(t, 15.2, 15.8), t, tip, up.set(0, 1.168, 0), st.cam.pos, { radius: 0.5, gap: 0.13, speed: 0.24, open: 1.25, front: 1.1 * clamp01((t - 15.2) / 1.6), start: 0.22 });
        st.light.keyDir.set(0.45, 0.95, 0.6); st.light.key.intensity = 2.5; st.light.rim.position.set(0.6, 0.35, -1); st.light.rim.intensity = 1; st.light.extent = 0.30; st.light.target.set(0, -0.02, 0);
      },
      dispose: () => { cam.dispose(); rf.dispose(); prop.dispose(); flows.dispose(); waves.dispose(); },
    };
  },
};
