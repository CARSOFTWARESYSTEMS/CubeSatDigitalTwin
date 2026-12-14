// Slide 23. The spacecraft's real pack: two 18650 cells in series on their carrier board. The current follows the
// reference circuit (B1 → nickel link → B2 → fuse → stack header; return → protection FETs → shunt → B1). It leaves the
// pack in eclipse and returns in sunlight; the level on the cells is the Operate workspace's pack model over one orbit.
// The last shot shows several of these packs side by side: the virtual bench, not the reference spacecraft.
import { AdditiveBlending, CylinderGeometry, Group, Mesh, ShaderMaterial, Color, Vector3, Quaternion } from "three";
import { BATTERY_CELLS } from "@cubetwin/core";
import { upright } from "../pose";
import { DATA, Flows, POWER } from "../props/flow";
import type { SceneDef } from "../stage";
import { cameraTrack, clamp01, lerp, pulse, seg } from "../timeline";

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const BOARD = -54.7, CELL = BATTERY_CELLS.axisZ, PITCH = 112;
// Metres; the pack's board top is at y = −0.056, the component row faces the camera.
const cam = cameraTrack([
  { t: 0, pos: [0.36, 0.14, 0.86], look: [0, 0.0, 0], fov: 26 },
  { t: 3.4, pos: [0.17, 0.065, 0.36], look: [0, -0.040, 0], fov: 26 },
  { t: 5.4, pos: [0.085, 0.038, 0.205], look: [0, -0.044, 0.006], fov: 26 },
  { t: 7.4, pos: [0.058, 0.006, 0.128], look: [0.013, -0.046, 0.016], fov: 26 },
  { t: 9.2, pos: [0.006, 0.010, 0.136], look: [-0.002, -0.044, 0.014], fov: 26 },
  { t: 11.0, pos: [-0.050, 0.014, 0.134], look: [-0.010, -0.044, 0.012], fov: 26 },
  { t: 13.0, pos: [-0.094, 0.046, 0.170], look: [0, -0.045, 0.002], fov: 26 },
  { t: 16.6, pos: [-0.040, 0.070, 0.190], look: [0, -0.046, 0], fov: 26 },
  { t: 19.6, pos: [0.04, 0.180, 0.555], look: [0, -0.060, 0], fov: 26 },
]);
const SLEEVE_F = `varying float x; varying vec3 n; varying vec3 v; uniform float soc, k, t, dir; uniform vec3 c;
  void main() {
    float f = pow(1.0 - abs(dot(normalize(n), normalize(v))), 1.4);
    float on = smoothstep(soc + 0.004, soc - 0.004, x), edge = exp(-pow((x - soc) / 0.010, 2.0));
    float w = 0.5 + 0.5 * sin(6.2831 * (x * 3.0 - t * dir));
    gl_FragColor = vec4(c * k * (on * (0.05 + 0.34 * f + 0.07 * w * abs(dir)) + 1.1 * edge), 1.0);
  }`;

export const battery: SceneDef = {
  id: "battery", revealS: 19.6, posterS: 13.6,
  create: (s) => {
    const root = new Group(), q = upright(new Quaternion(), Math.PI), flows = new Flows(), sense = { colour: DATA, radius: 0.34, gap: 13, width: 2.0, speed: 30, base: 0.10 };
    const wire = { colour: POWER, radius: 0.62, gap: 15, width: 3.2, speed: 26, base: 0.2 };
    // Conventional current while discharging; charging runs the same paths backwards.
    const x = 33.6, yb = 11;
    flows.add("positive", [V(-x, -yb, CELL), V(-x - 0.6, -yb, BOARD + 1), V(-39, -8, BOARD), V(-39.5, 12, BOARD), V(-38, 25.2, BOARD), V(-20, 25.6, BOARD), V(-2, 25.6, BOARD), V(0.2, 28, BOARD), V(0.4, 31, BOARD + 0.9), V(3.6, 31, BOARD + 0.9), V(5.0, 33.5, BOARD), V(6.5, 37.6, BOARD), V(30, 38.4, BOARD), V(41.5, 34, BOARD), V(42, 0, BOARD), V(41.5, -30, BOARD), V(35.2, -35.4, BOARD)], wire);
    flows.add("return", [V(-35.2, -35.4, BOARD), V(-42.4, -28, BOARD), V(-43, 10, BOARD), V(-42, 35, BOARD), V(-34, 37.4, BOARD), V(-9, 37.2, BOARD), V(-5.4, 34.5, BOARD), V(-5.5, 31, BOARD + 1.0), V(-10, 31, BOARD + 1.0), V(-11.5, 28.2, BOARD), V(-4, 23.6, BOARD), V(4, 23.4, BOARD), V(6.6, 27, BOARD), V(7.0, 31, BOARD + 0.7), V(13, 31, BOARD + 0.7), V(14.4, 27, BOARD), V(12, 22.6, BOARD), V(-30, 22.4, BOARD), V(-36, 18, BOARD), V(-x - 0.6, yb, BOARD + 1), V(-x, yb, CELL)], wire);
    flows.add("link", [V(x + 0.9, yb, CELL), V(x + 0.9, 0, CELL), V(x + 0.9, -yb, CELL)], { ...wire, gap: 9, width: 2.2, speed: 16 });
    // What the monitor measures: both cell voltages, the shunt and the two thermistors.
    const bms = V(-22, 31, BOARD + 1.2);
    flows.add("s-shunt", [V(10, 33.4, BOARD), V(6, 35.2, BOARD), V(-14, 35.4, BOARD), V(-19, 33.6, BOARD), bms], sense);
    flows.add("s-cell", [V(x + 0.4, 4, CELL - 4), V(x, 8, BOARD + 0.6), V(34, 20, BOARD), V(28, 24.4, BOARD), V(-14, 24.6, BOARD), V(-20, 27.4, BOARD), bms], sense);
    flows.add("s-t1", [V(12, 11, CELL + 10.4), V(12, 17.4, CELL + 8.2), V(12, 21.2, CELL + 1), V(11, 22.2, BOARD + 1), V(2, 24.2, BOARD), V(-18, 24.4, BOARD), bms], sense);
    flows.add("s-t2", [V(-12, -11, CELL + 10.4), V(-12, -2, CELL + 5.4), V(-12, 2, CELL + 5.4), V(-12, 11, CELL + 10.6), V(-14, 18.2, CELL + 7.6), V(-16, 21.2, CELL + 1), V(-18, 23.4, BOARD + 1), bms], sense);
    // State of charge on each cell, from its negative end to its positive end.
    const geo = new CylinderGeometry(BATTERY_CELLS.diameter / 2 + 0.42, BATTERY_CELLS.diameter / 2 + 0.42, BATTERY_CELLS.length - 1, 64, 1, true); geo.rotateZ(Math.PI / 2);
    const sleeve = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fragmentShader: SLEEVE_F,
      vertexShader: "varying float x; varying vec3 n; varying vec3 v; uniform float sgn; void main() { x = 0.5 + sgn * position.x / 64.0; n = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); v = -p.xyz; gl_Position = projectionMatrix * p; }",
      uniforms: { soc: { value: 1 }, k: { value: 0 }, t: { value: 0 }, dir: { value: 1 }, sgn: { value: 1 }, c: { value: new Color(POWER) } },
    });
    const mats = BATTERY_CELLS.ys.map((y, i) => { const m = sleeve.clone(); m.uniforms.sgn!.value = i === 0 ? 1 : -1; const o = new Mesh(geo, m); o.position.set(0, y, CELL); o.renderOrder = 4; flows.group.add(o); return m; });
    sleeve.dispose();
    root.add(flows.group);
    // More packs of the same design.
    const bench = [-1.5, -0.5, 0.5, 1.5].map((k) => {
      const g = new Group();
      for (const p of ["battery", "pack-open"] as const) { const o = s.craft.groups.get(p)!.clone(true); o.visible = true; o.position.set(0, 0, 0); g.add(o); }
      g.quaternion.copy(q); g.scale.setScalar(0.001); g.visible = false; root.add(g);
      return { g, k };
    });
    const run = s.data.pack.samples, end = run.at(-1)!.tS, at = (t: number) => run[Math.min(run.length - 1, Math.round((t / end) * (run.length - 1)))]!;
    return {
      root,
      update: (t, st) => {
        const c = st.craft.state; c.visible = true; c.quaternion.copy(q);
        st.inStudio(); st.studio.centre.set(0, 0.05); cam(t, st.cam); st.cam.fov = 26;
        // The rest of the spacecraft steps back into the dark; the stack opens along its rods around the pack.
        const away = seg(t, 2.0, 4.6), dark = 1 - seg(t, 1.6, 3.6), gone = t > 4.6;
        c.cutSide = [0, 1]; c.cutZ = -182;
        for (const p of ["payload", "adcs", "obc", "eps", "radio", "antenna", "structure", "solar-px", "solar-mx", "solar-py", "solar-my"] as const) { c.light[p] = dark; if (gone) c.show[p] = false; }
        for (const p of ["sensor", "wheels", "torquers", "elements", "extenders"] as const) if (gone) c.show[p] = false;
        c.offset.radio = c.offset.antenna = c.offset.elements = [0, 0, 190 * away];
        for (const p of ["eps", "obc", "adcs", "payload", "sensor", "wheels", "torquers"] as const) c.offset[p] = [0, 0, -120 * away];
        c.harness = 1 - seg(t, 0.8, 2.0); c.shell = 1 - seg(t, 2.6, 4.2); if (c.shell < 0.02) c.show.structure = false;
        // The film heater turns translucent: both cells are visible under it.
        c.show["pack-open"] = t > 4.6; c.show.pack = !c.show["pack-open"];

        // One orbit: the model starts at the eclipse entry.
        // Eclipse until about 0.38 of it; the pack is full again at about 0.54.
        const orbit = t < 13 ? lerp(0.12, 0.37, clamp01((t - 5) / 8)) : lerp(0.37, 0.53, clamp01((t - 13) / 3.8)), x = at(orbit * end);
        const charging = x.iA < 0, share = Math.min(1, Math.abs(x.iA) / 0.6), sun = seg(orbit, 0.366, 0.392);
        const multi = seg(t, 16.6, 19), on = seg(t, 5.0, 6.4) * (1 - seg(t, 16.0, 17.0)), dir = charging ? -1 : 1;
        flows.follow(c);
        const amp = (0.75 + 1.5 * share) * on * Math.min(1, share * 8);
        for (const id of ["positive", "return", "link"]) flows.get(id).set(amp, dir * t, 1.05, 0);
        const measure = pulse(t, 6.0, 7.2, 15.6, 16.6);
        for (const id of ["s-shunt", "s-cell", "s-t1", "s-t2"]) flows.get(id).set(1.5 * measure, t, 1.05, 0);
        mats.forEach((m, i) => { const u = m.uniforms; u.soc!.value = x.soc[i] ?? x.socPack; u.k!.value = on * lerp(0.75, 1.25, seg(t, 11, 13)); u.t!.value = t * 0.5; u.dir!.value = dir; });

        const night = 1 - sun, studio = 1 - seg(t, 10.8, 12.4) * (1 - multi);
        st.light.keyDir.set(lerp(-0.75, 0.45, studio), 0.95, lerp(0.35, 0.7, studio)); st.light.key.color.set("#fff0dc");
        st.light.key.intensity = lerp(5.4 * sun, 2.3, studio); st.light.envIntensity = lerp(lerp(0.50, 0.16, night), 0.95, studio);
        st.light.rim.position.set(0.5, 0.4, -1); st.light.rim.color.set("#a9c8ff"); st.light.rim.intensity = lerp(0.9, 1.1, studio);
        st.light.target.set(0, -0.05, 0); st.light.extent = lerp(lerp(0.26, 0.085, seg(t, 4.4, 5.2)), 0.30, seg(t, 16.4, 16.8)); st.studio.backdrop = lerp(0.35 + 0.35 * sun, 1, studio);

        // Four packs on the virtual bench: this one moves to its place, the others arrive beside it.
        const home = 0.5 * PITCH * multi;
        for (const p of ["battery", "pack", "pack-open"] as const) c.offset[p] = [home, 0, 0];
        bench.forEach(({ g, k }) => { const x2 = -k * PITCH, mine = k === -0.5, r = seg(t, 16.7 + 0.35 * Math.abs(k + 0.5), 18.5 + 0.35 * Math.abs(k + 0.5)); g.visible = !mine && r > 0.001; g.position.set((-(x2 + Math.sign(x2) * 420 * (1 - r))) / 1000, 0, 0); });
        st.keepAspect = lerp(lerp(0.96, 1.34, seg(t, 1.6, 4)), 1.95, multi);
      },
      dispose: () => { flows.dispose(); geo.dispose(); mats.forEach((m) => m.dispose()); },
    };
  },
};
