// Slide 32. The onboard computer at work. Every line is a net of the reference design between the parts it really joins.
// Which line is busy, and when, comes from the engine's fixed-priority scheduler: first a run with a priority-inversion
// fault (the attitude task waits for a lock, misses its deadline and the supervisor resets the computer), then the
// same tasks with priority inheritance. Time runs about four times slower than the schedule.
import { AdditiveBlending, Color, Group, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from "three";
import type { ScheduleRun } from "../../../../core/src/obc";
import { upright } from "../pose";
import { DATA, Flows, POWER } from "../props/flow";
import type { SceneDef } from "../stage";
import { cameraTrack, clamp01, lerp, pulse, seg } from "../timeline";
import { craftFlows } from "../wiring";

const Z = -86.7, V = (x: number, y: number, z = Z) => new Vector3(x, y, z);
const cam = cameraTrack([
  { t: 0, pos: [0.36, 0.14, 0.86], look: [0, 0.0, 0], fov: 26 },
  { t: 3.4, pos: [0.16, 0.06, 0.36], look: [0, -0.080, 0], fov: 26 },
  { t: 5.4, pos: [0.07, 0.065, 0.185], look: [-0.001, -0.086, 0.000], fov: 26 },
  { t: 7.6, pos: [0.034, 0.020, 0.122], look: [0.001, -0.086, 0.002], fov: 26 },
  { t: 9.8, pos: [-0.016, 0.016, 0.122], look: [-0.009, -0.086, 0.003], fov: 26 },
  { t: 12.0, pos: [-0.040, 0.026, 0.126], look: [-0.006, -0.086, 0.002], fov: 26 },
  { t: 14.6, pos: [-0.050, 0.055, 0.160], look: [0, -0.086, 0], fov: 26 },
  { t: 18.8, pos: [0.25, 0.085, 0.600], look: [0, -0.048, 0], fov: 26 },
]);
const FAULT0 = 5.6, SLOW = 4.2;

export const computer: SceneDef = {
  id: "computer", revealS: 18.8, posterS: 14.2,
  create: (s) => {
    const root = new Group(), q = upright(new Quaternion(), Math.PI), { fault, healthy } = s.data, nets = new Flows(), stack = craftFlows();
    const line = { colour: DATA, radius: 0.34, gap: 9, width: 1.7, speed: 34, base: 0.14 };
    /** Parallel conductors of one bus; alternate lines run the other way. */
    const bus = (id: string, pts: [number, number][], n: number, o = {}) => { for (let i = 0; i < n; i++) { const d = (i - (n - 1) / 2) * 1.25; const f = nets.add(`${id}${i}`, pts.map(([x, y], j) => V(x + d * (j === 0 ? 0.8 : 1), y + (id === "mem" || id === "pay" ? d : 0))), { ...line, ...o }); if (i % 2) f.speed *= -1; } return n; };
    const count: Record<string, number> = {
      adcs: bus("adcs", [[-3.5, 3.6], [-3.5, -5], [-1.5, -12], [-1.5, -29.5]], 4),
      radio: bus("radio", [[-9, 3.6], [-9.5, -6], [-12.5, -14], [-12.5, -29.5]], 2),
      hk: bus("hk", [[-14.6, 8], [-21, 5], [-24.5, -2], [-24.5, -29.5]], 2),
      mem: bus("mem", [[2.6, 17], [8, 18.6], [11, 22.5], [14.4, 24]], 3),
      fram: bus("fram", [[2.6, 13], [8, 12.4], [14.4, 12]], 3),
      pay: bus("pay", [[2.6, 9.4], [12, 7.4], [24, 8.4], [31.5, 12]], 4),
      kick: bus("kick", [[0.5, 3.6], [4, -2], [18, -1.5], [28, 1.4]], 1, { colour: "#dfeaff" }),
      clock: bus("clock", [[4.6, 6], [2.4, 6]], 2, { gap: 1.8, width: 0.5, speed: 6 }),
    };
    nets.add("reset", [V(28.6, 2.8), V(20, 2.6), V(9, 1.6), V(3.4, 1.2), V(1.4, 3.4)], { ...line, colour: POWER, radius: 0.46, gap: 8, speed: 30 });
    root.add(nets.group, stack.group);
    // Activity of the processor: a soft light over the package, as bright as the share of time it is busy.
    const die = new Mesh(new PlaneGeometry(26, 26), new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, uniforms: { k: { value: 0 }, c: { value: new Color(DATA) } },
      vertexShader: "varying vec2 p; void main() { p = position.xy / 13.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec2 p; uniform float k; uniform vec3 c; void main() { vec2 q = max(abs(p) - 0.46, 0.0); float o = exp(-dot(q, q) * 30.0), e = smoothstep(0.09, 0.0, abs(max(abs(p.x), abs(p.y)) - 0.535)); float f = smoothstep(1.0, 0.8, max(abs(p.x), abs(p.y))); gl_FragColor = vec4(c * k * f * (0.20 * o + 0.55 * e), 1.0); }" }));
    die.position.set(-6, 12, Z + 1.9); die.renderOrder = 6; nets.group.add(die);
    // Share of a short window in which each task runs or waits, so that the light follows the schedule without flicker.
    const within = (list: readonly { task: string; startUs: number; endUs: number }[], at: number, half = 22000) => { const out: Record<string, number> = {}; for (const x of list) { const a = Math.max(x.startUs, at - half), b = Math.min(x.endUs, at + half); if (b > a) out[x.task] = (out[x.task] ?? 0) + (b - a) / (2 * half); } return out; };
    const resetAt = fault.resets[0]!, RESET = FAULT0 + (resetAt.atUs / 1e6) * SLOW, BOOT = RESET + ((resetAt.bootUntilUs - resetAt.atUs) / 1e6) * 3.4;
    return {
      root,
      update: (t, st) => {
        const c = st.craft.state; c.visible = true; c.quaternion.copy(q);
        st.inStudio(); st.studio.centre.set(0, 0.05); cam(t, st.cam); st.keepAspect = lerp(0.96, 1.34, pulse(t, 1.6, 4, 15, 18));
        const away = seg(t, 1.8, 4.4) * (1 - seg(t, 14.8, 17.4)), dark = 1 - seg(t, 1.4, 3.4) * (1 - seg(t, 15.2, 17.6)), gone = t > 4.4 && t < 14.8;
        c.cutSide = [0, 1]; c.cutZ = -182;
        c.light.structure = t < 8 ? dark : 0.55 * dark; for (const p of ["payload", "adcs", "eps", "battery", "radio", "antenna", "solar-px", "solar-mx", "solar-py", "solar-my"] as const) c.light[p] = dark;
        for (const p of ["payload", "sensor", "adcs", "wheels", "torquers", "eps", "battery", "pack", "extenders", "radio", "antenna", "elements", "structure", "solar-px", "solar-mx", "solar-py", "solar-my"] as const) c.show[p] = !gone;
        for (const p of ["eps", "battery", "pack", "extenders", "radio", "antenna", "elements"] as const) c.offset[p] = [0, 0, 190 * away];
        for (const p of ["adcs", "payload", "sensor", "wheels", "torquers"] as const) c.offset[p] = [0, 0, -120 * away];
        c.harness = 1 - seg(t, 0.8, 1.8) * (1 - seg(t, 16.6, 18)); c.shell = t < 8 ? 1 - seg(t, 2.4, 4.0) : seg(t, 15.6, 17.6); if (c.shell < 0.02) c.show.structure = false;

        // Which schedule, and where in it.
        const second = t >= BOOT, run: ScheduleRun = second ? healthy : fault, down = t >= RESET && t < BOOT;
        const at = (second ? ((t - BOOT) / SLOW) % 4 : (t - FAULT0) / SLOW) * 1e6, on = seg(t, 5.0, 6.0) * (down ? 0 : 1) * (t < FAULT0 ? 0.6 : 1);
        const busy = t < FAULT0 || down ? {} : within(run.segments, at), waits = t < FAULT0 || down ? {} : within(run.waits, at);
        const fade = 1 - seg(t, 16, 17.6), glow = (x?: number) => Math.min(1, (x ?? 0) * 1.6);
        nets.follow(c);
        const set = (id: string, k: number, kind = DATA) => { for (let i = 0; i < count[id]!; i++) { const f = nets.get(`${id}${i}`); f.set(k * on * fade, t, 1.05, 0); if (id === "adcs") (f.mesh.material.uniforms.c!.value as Color).set(kind); } };
        const idle = 0.22, blocked = glow(waits.adcs);
        set("adcs", idle + 2.3 * glow(busy.adcs) + 1.1 * blocked, blocked > 0.02 && !glow(busy.adcs) ? POWER : DATA);
        set("radio", idle + 2.3 * glow(busy.radio)); set("hk", idle + 2.0 * glow(busy.hk)); set("fram", idle + 1.6 * glow(busy.hk));
        set("pay", idle + 1.9 * glow(busy.payload)); set("mem", idle + 1.7 * glow(busy.payload)); set("kick", idle + 2.4 * glow((busy.kick ?? 0) * 30)); set("clock", 0.9);
        // Recovery: the supervisor pulls the reset line; the processor is dark until it has booted.
        nets.get("reset").set(down ? 2.6 * pulse(t, RESET, RESET + 0.15, BOOT - 0.7, BOOT - 0.1) : 0, t, seg(t, RESET - 0.05, RESET + 0.5) * 1.06, 0);
        const total = Object.values(busy).reduce((a, b) => a + b, 0), u = die.material.uniforms;
        u.k!.value = fade * (down ? 0.5 * pulse(t, RESET + 0.35, RESET + 0.6, BOOT - 0.6, BOOT) : on * (0.25 + 1.15 * clamp01(total))); (u.c!.value as Color).set(down ? POWER : DATA);
        stack.follow(c); const all = 1.9 * seg(t, 17.2, 18.6); for (const id of ["data-up", "data-down", "payload-data"]) stack.get(id).set(all, t, 1.05, 0.6);

        const macro = pulse(t, 4.4, 5.4, 14.8, 16.4), dim = down ? lerp(1, 0.55, pulse(t, RESET, RESET + 0.15, BOOT - 0.3, BOOT + 0.3)) : 1;
        st.light.keyDir.set(0.45, 0.95, 0.6); st.light.key.intensity = lerp(2.6, 1.5, macro) * dim; st.light.envIntensity = lerp(1, 0.62, macro) * dim; st.studio.backdrop = lerp(1, 0.6, macro);
        st.light.rim.position.set(0.6, 0.35, -1); st.light.rim.color.set("#a9c8ff"); st.light.rim.intensity = 1.0 * dim;
        st.light.target.set(0, -0.085, 0); st.light.extent = t > 4.4 && t < 14.8 ? 0.075 : 0.28;
      },
      dispose: () => { nets.dispose(); stack.dispose(); die.geometry.dispose(); die.material.dispose(); },
    };
  },
};
