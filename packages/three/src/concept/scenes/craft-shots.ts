// Studio scenes of the digital spacecraft, paced by the narration.
import { temperatureColor } from "../../thermal";
import { explode } from "../../cinema/explode";
import type { PartKey } from "../../cinema/craft";
import { lerp, pulse, seg } from "../../cinema/timeline";
import { POWER } from "../../cinema/props/flow";
import { cues, durationOf } from "../cues";
import { TRADE } from "../reach";
import { anatomy, spotlight, STACK_PARTS } from "./anatomy";

const D = durationOf, c10 = cues(10), c11 = cues(11), c12 = cues(12), c15 = cues(15), c17 = cues(17), c18 = cues(18), c22 = cues(22), c30 = cues(30);
const WAVES = { wheels: 5 } as const;

/** 10. Limits of the orbit, and a payload that asks for more: the lines that feed it and the battery grow brighter. */
export const trade = anatomy({
  id: "cd-trade", posterS: c10(2, 0.9), revealS: D(10), pose: "upright", yaw: (t) => Math.PI + 0.55 + 0.018 * t, aspect: [1.5, 1.1],
  cam: [{ t: 0, pos: [0.06, 0.13, 1.02], look: [-0.12, 0, 0], fov: 25 }, { t: c10(2), pos: [0.04, 0.09, 0.94], look: [-0.11, -0.005, 0], fov: 25 }, { t: D(10), pos: [0.02, 0.07, 0.88], look: [-0.10, -0.01, 0], fov: 25 }],
  set: (t, c, _r, st) => { const k = seg(t, 0.8, 3); c.shell = lerp(1, 0.14, k); c.harness = lerp(1, 0.5, k); const more = TRADE(t); spotlight(c, { payload: 0.4 + 0.6 * more, battery: more, eps: 0.6 * more, "solar-px": 1, "solar-py": 1, "solar-mx": 1, "solar-my": 1, structure: 1 }, lerp(1, 0.6, k)); if (st.tall) { st.cam.look.x += 0.12 * st.tall; st.cam.look.y -= 0.07 * st.tall; } },
  flows: (t) => { const k = seg(t, 2, 4), m = TRADE(t); return { "panel-px": 1.5 * k, "panel-py": 0.9 * k, battery: 1.1 * k, "payload-power": (0.5 + 2.4 * m) * k, "bus-down": (0.6 + 1.2 * m) * k }; },
});

/** 11. One need leads to the next part, and to the next. */
export const thread = anatomy({
  id: "cd-thread", posterS: c11(2, 0.95), revealS: 10, pose: "lying", yaw: (t) => 0.42 - 0.02 * t, aspect: [1.5, 0.95],
  cam: [{ t: 0, pos: [-0.10, 0.17, 0.72], look: [-0.045, 0, 0], fov: 26 }, { t: 10, pos: [0.10, 0.19, 0.80], look: [0.0, 0, 0], fov: 26 }],
  set: (t, c) => {
    const k = seg(t, 0.2, 1.8), a = seg(t, c11(0) - 0.2, c11(0, 0.4)), b = seg(t, c11(1, 0.2), c11(1, 0.8)), p = seg(t, c11(2, 0.1), c11(2, 0.5)), f = seg(t, c11(2, 0.7), c11(2, 1));
    c.shell = lerp(1, 0.12 + 0.5 * f, k); c.harness = lerp(1, 0.4, k); spotlight(c, { payload: a, adcs: b, eps: p, battery: p, obc: p, structure: f }, lerp(1, 0.28, k));
  },
  flows: (t) => ({ "payload-data": 1.6 * seg(t, c11(0, 0.5), c11(1)), "data-down": 1.8 * seg(t, c11(1, 0.4), c11(2)), "bus-down": 1.8 * seg(t, c11(2, 0.1), c11(2, 0.5)), "payload-power": 1.4 * seg(t, c11(2, 0.2), c11(2, 0.6)), battery: 1.4 * seg(t, c11(2, 0.3), c11(2, 0.7)) }),
});
/** 11, last shot: the question that opens the next act. */
export const wonder = anatomy({
  id: "cd-wonder", posterS: 4, revealS: 6, pose: "lying", yaw: (t) => 0.5 - 0.03 * t, key: 0.9, backdrop: 0.7,
  cam: [{ t: 0, pos: [0.16, 0.16, 0.98], look: [0, 0, 0], fov: 26 }, { t: 6, pos: [0.22, 0.18, 1.12], look: [0, 0, 0], fov: 26 }],
  set: (t, c, _r, st) => { st.light.envIntensity = 0.34; st.light.rim.intensity = 2.2; const k = seg(t, 1.2, 4.4); c.model = { mix: k > 0 ? 0.75 : 0, z: lerp(190, -190, k), band: 10, side: 1 }; },
});

/** 12. Shape, then connections, then behaviour (temperatures of the engine's body model). */
export const digital = anatomy({
  id: "cd-digital", posterS: c12(1, 0.95), revealS: D(12), pose: "lying", yaw: (t) => 0.35 - 0.022 * t,
  extent: 0.4,
  cam: [{ t: 0, pos: [0.66, 0.34, 1.06], look: [0.016, 0.045, 0], fov: 27 }, { t: c12(1), pos: [0.16, 0.20, 0.90], look: [0, -0.015, 0], fov: 26 }, { t: D(12), pos: [0.06, 0.19, 0.80], look: [0, -0.015, 0], fov: 26 }],
  set: (t, c, rig, st) => {
    const build = seg(t, 0.2, c12(0, 0.95)), k = 1 - build, part = (a: number, b: number) => seg(k, a, b); explode(rig, { screws: part(0, 0.2), panels: part(0.1, 0.6), frame: part(0.25, 0.75), ends: part(0.4, 0.85), stack: part(0.5, 1) }); c.antenna = seg(t, c12(0, 0.85), c12(1)); const wire = seg(t, c12(1, 0.28), c12(1, 0.6)), act = seg(t, c12(1, 0.7), c12(1, 1));
    c.model = { mix: lerp(1, 0.35, act), z: -1e5, band: 6, side: 1 }; c.shell = lerp(lerp(0.95, 0.55, build), 0.16, wire); c.harness = wire; st.light.key.intensity = lerp(1.6, 3, build); st.light.envIntensity = lerp(0.4, 1, build);
    const body = st.data.body, i = Math.min(body.t.length - 1, Math.floor((0.35 + 0.16 * act) * body.t.length)), T = body.T as Record<string, number[]>, col = (id: string) => temperatureColor(T[id]![i]! - 273.15);
    c.heat = 0.75 * act; rig.setTemperatures({ "+X": col("+X"), "-X": col("-X"), "+Y": col("+Y"), "-Y": col("-Y"), "+Z": col("+Z"), "-Z": col("-Z"), frame: col("frame"), inside: col("inside"), battery: col("inside") });
  },
  flows: (t) => { const k = seg(t, c12(1, 0.3), c12(1, 0.62)); return { "panel-px": 1.6 * k, "panel-mx": 1.0 * k, "panel-py": 1.3 * k, "panel-my": 1.3 * k, battery: 1.4 * k, "bus-up": 1.4 * k, "bus-down": 1.4 * k, "data-up": 1.6 * k, "data-down": 1.6 * k, "payload-data": 1.6 * k }; },
});

/** 15. The whole spacecraft, closed, in the light. */
export const portrait = anatomy({
  id: "cd-portrait", posterS: c15(1, 0.3), revealS: D(15), pose: "lying", roll: () => -0.95, yaw: (t) => lerp(-0.62, 0.92, seg(t, -2, c15(1, 0.72))) - 0.5 * seg(t, c15(1, 0.78), D(15) + 1.5), aspect: [1.62, 1.0], extent: 0.34, turn: -1.15,
  cam: [{ t: 0, pos: [0.10, 0.19, 0.92], look: [0, 0, 0], fov: 26 }, { t: c15(1), pos: [0.05, 0.22, 0.94], look: [0, 0, 0], fov: 26 }, { t: D(15), pos: [0.0, 0.26, 0.96], look: [0.01, 0, 0], fov: 26 }],
  set: (t, _c, _r, st) => { const k = seg(t, 0, 2.6); st.light.key.intensity = lerp(0.4, 3.2, k); st.light.envIntensity = lerp(0.35, 1.1, k); },
});

/** 17. Back together; then what runs through it. */
export const connected = anatomy({
  id: "cd-connected", posterS: c17(3, 0.9), revealS: D(17), pose: "lying", yaw: (t) => 0.30 - 0.012 * t, aspect: [1.5, 0.95], extent: 0.36,
  cam: [{ t: 0, pos: [0.66, 0.26, 0.92], look: [0.016, 0, 0], fov: 26 }, { t: c17(1), pos: [0.10, 0.20, 0.72], look: [-0.01, -0.005, 0], fov: 26 }, { t: c17(3), pos: [-0.08, 0.18, 0.66], look: [-0.02, -0.005, 0], fov: 26 }, { t: D(17), pos: [0.12, 0.20, 0.78], look: [0, 0, 0], fov: 26 }],
  set: (t, c, rig) => {
    const k = 1 - seg(t, 0, 3.8), part = (a: number, b: number) => seg(k, a, b); explode(rig, { screws: part(0, 0.2), panels: part(0.1, 0.6), frame: part(0.25, 0.75), ends: part(0.4, 0.85), stack: part(0.5, 1) });
    const clear = seg(t, 4.0, c17(1, 0.4)); c.antenna = seg(t, 3.4, 4.8); c.shell = lerp(1, 0.12, clear); c.harness = k > 0 ? 0 : lerp(0, 0.45, clear); spotlight(c, { structure: 1 }, lerp(1, 0.62, clear));
  },
  flows: (t) => { const p = seg(t, c17(1), c17(1, 0.5)), b = seg(t, c17(1, 0.45), c17(1, 0.9)), d = seg(t, c17(2), c17(2, 0.4)), y = seg(t, c17(3), c17(3, 0.5)), q = 1 - 0.55 * pulse(t, c17(2), c17(2) + 0.6, c17(4) - 0.4, c17(4) + 0.6);
    return { "panel-px": 1.9 * p * q, "panel-mx": 1.1 * p * q, "panel-py": 1.5 * p * q, "panel-my": 1.5 * p * q, battery: 2.0 * b * q, "bus-up": 1.9 * b * q, "bus-down": 1.9 * b * q, "payload-power": 1.2 * b * q, "data-down": 2.3 * d, "payload-data": 2.4 * y, "data-up": 2.4 * y, coax: 2.2 * seg(t, c17(3, 0.4), c17(3, 0.8)) }; },
});

/** 18. One board: a shape, a circuit, a part among its neighbours. */
const OTHERS = [...STACK_PARTS.filter((p) => p !== "obc"), "structure", "solar-px", "solar-mx", "solar-py", "solar-my"] as const;
export const machine = anatomy({
  id: "cd-machine", posterS: c18(2, 0.9), revealS: D(18), pose: "upright", yaw: (t) => 0.5 + 0.03 * t, aspect: [1.4, 0.95], extent: 0.3,
  cam: [{ t: 0, pos: [0.10, 0.145, 0.205], look: [0, -0.090, 0], fov: 26 }, { t: c18(2, 1), pos: [0.03, 0.125, 0.215], look: [0, -0.089, 0], fov: 26 }, { t: c18(3, 0.9), pos: [0.30, 0.06, 0.66], look: [0, -0.088, 0], fov: 26 }, { t: c18(4, 0.6), pos: [0.46, 0.12, 1.06], look: [0, 0.02, 0], fov: 26 }, { t: D(18), pos: [0.40, 0.12, 1.12], look: [0, 0.02, 0], fov: 26 }],
  set: (t, c, _r, st) => {
    const real = seg(t, c18(2, 0.2), c18(2, 0.75)), join = seg(t, c18(3) - 0.1, c18(3, 0.95)), skin = seg(t, c18(4, 0.2), c18(4, 0.7)); c.model = { mix: 1 - real, z: -1e5, band: 6, side: 1 }; c.harness = 0; c.antenna = seg(t, c18(4, 0.6), c18(4, 1));
    for (const p of OTHERS) c.show[p] = join > 0.002; for (const p of ["structure", "solar-px", "solar-mx", "solar-py", "solar-my"] as const) c.show[p] = skin > 0.002; c.shell = skin;
    for (const p of ["adcs", "wheels", "torquers", "payload", "sensor"] as const) c.offset[p] = [0, 0, -150 * (1 - join)]; for (const p of ["eps", "battery", "pack", "extenders", "radio", "antenna", "elements"] as const) c.offset[p] = [0, 0, 210 * (1 - join)];
    for (const [p, n] of [["solar-px", [1, 0]], ["solar-mx", [-1, 0]], ["solar-py", [0, 1]], ["solar-my", [0, -1]]] as const) c.offset[p as PartKey] = [n[0] * 90 * (1 - skin), n[1] * 90 * (1 - skin), 0];
    st.light.target.set(0, lerp(-0.085, 0, join), 0); st.light.extent = lerp(0.09, 0.3, join); st.light.key.intensity = lerp(1.8, 3, real); st.cam.look.y += 0.004 * st.tall;
  },
});

/** 22. The loop: sensor, computer, wheel, sensor. */
export const loop = anatomy({
  id: "cd-loop", posterS: c22(4, 0.6), revealS: D(22), pose: "upright", yaw: (t) => Math.PI - 0.45 + 0.022 * t, aspect: [1.45, 1.0],
  cam: [{ t: 0, pos: [0.02, 0.045, 0.45], look: [0, -0.113, 0], fov: 26 }, { t: c22(3), pos: [0.05, 0.03, 0.41], look: [0, -0.109, 0], fov: 26 }, { t: D(22), pos: [-0.03, 0.045, 0.44], look: [0, -0.113, 0], fov: 26 }],
  set: (t, c) => {
    const s = seg(t, c22(1) - 0.2, c22(1, 0.2)) * (1 - 0.6 * seg(t, c22(2), c22(2) + 1)), o = seg(t, c22(2), c22(2, 0.3)), w = seg(t, c22(4) - 0.2, c22(4, 0.2));
    for (const p of ["structure", "solar-px", "solar-mx", "solar-py", "solar-my", "battery", "pack", "extenders", "radio", "antenna", "elements", "eps", "payload", "sensor"] as const) c.show[p] = false; c.harness = 0; c.show.wheels = false; c.show["wheels-open"] = true;
    for (const p of ["adcs"] as const) c.offset[p] = [0, 0, 6]; c.offset.obc = [0, 0, 34]; 
    spotlight(c, { adcs: Math.max(s, w), obc: o }, 0.62); const a = WAVES.wheels * Math.max(0, t - c22(4)) ** 2 * (t < c22(4) + 1.4 ? 1 : 0) + (t >= c22(4) + 1.4 ? WAVES.wheels * (1.96 + 2.8 * (t - c22(4) - 1.4)) : 0); c.spin = [0.4 * t, a, 0.3 * t];
  },
  paths: [
    { id: "measure", points: [[20, 18, -96], [24, -6, -96], [16, -30, -96], [12, -42.4, -94]] }, { id: "wire", points: [[12, -42.4, -94], [12, -42.4, -74], [12, -42.4, -53]] },
    { id: "read", points: [[12, -42.4, -52], [8, -30, -52], [-2, -14, -52], [-5, 3, -52]] },
    { id: "command", points: [[-8, 3, -52], [-14, -14, -52], [-20, -30, -52], [-20, -42.4, -53]], colour: POWER }, { id: "down", points: [[-20, -42.4, -54], [-20, -42.4, -74], [-20, -42.4, -94], [-20, -42.4, -118]], colour: POWER }, { id: "turn", points: [[-20, -42.4, -118], [-20, -34, -122], [-18, -22, -126]], colour: POWER },
  ],
  on: (t) => {
    const run = (a: number, b: number, off: number, k = 2.6) => [k * seg(t, a, a + 0.3) * (1 - 0.8 * seg(t, off, off + 0.8)), seg(t, a, b)] as const, z = c22(4, 0.55), again = t > z;
    return { measure: again ? run(z, z + 0.7, 99) : run(c22(1, 0.35), c22(1, 0.6), c22(2)), wire: again ? run(z + 0.6, z + 1.3, 99) : run(c22(1, 0.6), c22(1, 1), c22(2, 0.5)), read: again ? run(z + 1.2, z + 1.8, 99) : run(c22(2), c22(2, 0.4), c22(3, 0.5)), command: run(c22(3, 0.55), c22(3, 0.8), c22(4, 0.7)), down: run(c22(3, 0.75), c22(3, 1), c22(4, 0.7)), turn: run(c22(3, 1), c22(4, 0.1), c22(4, 0.7)) };
  },
});

/** 30. The border between what is predicted and what is measured. */
export const evidence = anatomy({
  id: "cd-evidence", posterS: c30(1, 0.7), revealS: D(30), pose: "lying", roll: () => -0.95, turn: -1.15, yaw: (t) => 0.22 - 0.014 * t, aspect: [1.5, 0.95],
  cam: [{ t: 0, pos: [0.10, 0.19, 0.94], look: [0, -0.008, 0], fov: 26 }, { t: D(30), pos: [-0.06, 0.19, 0.86], look: [0, -0.008, 0], fov: 26 }],
  set: (t, c) => { const z = lerp(lerp(lerp(-210, 10, seg(t, c30(0), c30(1))), 60, seg(t, c30(1, 0.4), c30(1, 1))), -70, seg(t, c30(2), c30(2, 0.9))); c.model = { mix: 1, z, band: 8, side: 1 }; },
});
