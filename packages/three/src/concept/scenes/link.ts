// The command path (scenes 27 to 29): from a station on the dark Earth to the spacecraft. The gates and layers are a
// design concept; they stand for checks, not for hardware.
import { AdditiveBlending, CatmullRomCurve3, Color, DoubleSide, Group, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from "three";
import { eclipseEdges, inOrbit, orbitFrame, setGlobeAt } from "../../cinema/orbit";
import { Flows } from "../../cinema/props/flow";
import { Waves } from "../../cinema/props/waves";
import type { SceneDef } from "../../cinema/stage";
import { cameraTrack, clamp01, lerp, seg, type CamKey } from "../../cinema/timeline";
import { cues } from "../cues";
import { LAYERS, mark } from "../reach";

const Y = new Vector3(0, 1, 0), c27 = cues(27), c28 = cues(28), c29 = cues(29), ICE = "#8fd0ff", WARM = "#ffb45e";
/** The path in the local frame of the orbit (right, up, backwards; m): far below on the left to the antenna end. */
const PATH = new CatmullRomCurve3([new Vector3(-2.15, -1.02, -0.75), new Vector3(-1.52, -0.52, -0.30), new Vector3(-0.85, -0.15, -0.02), new Vector3(-0.20, 0.02, 0.02)]);
export const gateAt = (i: number, n: number) => lerp(0.27, 0.84, n === 1 ? 0.5 : i / (n - 1));

interface Link { id: string; posterS: number; gates: number; cam: readonly CamKey[]; /** Strength of each gate, 0–1, and how open it is (1: ice, 0: closed and warm). */ gate: (t: number, i: number) => readonly [number, number]; /** Commands on their way: position on the path, strength, colour. */ pulses: (t: number) => readonly { s: number; k: number; warm?: boolean }[]; waves: (t: number) => readonly [own: number, stranger: number]; line: (t: number) => number; arrived: (t: number) => number }

const link = (o: Link): SceneDef => ({
  id: o.id, revealS: 24, posterS: o.posterS, ground: ["arabian"],
  create: (s) => {
    const res = s.data.nominal, dusk = eclipseEdges(res).find((e) => e.entering)!.t + 520, root = new Group(), local = new Group(), own = new Waves("#a9dcff"), other = new Waves("#ffb45e"), path = new Flows(), cam = cameraTrack(o.cam);
    root.add(local, own.mesh, other.mesh); local.add(path.group);
    path.add("line", PATH.getPoints(40).map((p) => p.clone().multiplyScalar(1000)), { colour: ICE, radius: 1.5, gap: 60, width: 14, speed: 120, base: 0.35 });
    const ringGeo = new PlaneGeometry(2, 2), rings = Array.from({ length: o.gates }, (_, i) => { const m = new Mesh(ringGeo, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, toneMapped: false, uniforms: { k: { value: 0 }, shut: { value: 0 }, c: { value: new Color(ICE) }, t: { value: 0 } }, vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec2 p; uniform float k, shut; uniform vec3 c; void main() { float r = length(p), w = fwidth(r); if (r > 1.0) discard; float ring = smoothstep(0.035 + w, 0.035, abs(r - 0.94)), inner = smoothstep(0.006 + w, 0.006, abs(r - 0.82)) * 0.55, a = atan(p.y, p.x), tick = step(0.965, r) * 0.0 + smoothstep(0.8, 0.86, r) * smoothstep(0.92, 0.86, r) * step(0.5, fract(a * 24.0 / 6.28318)) * 0.35; gl_FragColor = vec4(c * k * (ring * 1.5 + inner + tick + shut * 0.34 * smoothstep(0.82, 0.2, r) + 0.03), 1.0); }" })), at = gateAt(i, o.gates); PATH.getPointAt(at, m.position); m.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), PATH.getTangentAt(at))); m.scale.setScalar(o.gates > 3 ? 0.115 : 0.135); m.renderOrder = 6; local.add(m); return m; });
    const dotGeo = new PlaneGeometry(2, 2), dots = [0, 1].map(() => { const m = new Mesh(dotGeo, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, uniforms: { k: { value: 0 }, c: { value: new Color(ICE) } }, vertexShader: "varying vec2 p; void main() { p = position.xy; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += p * 0.085; gl_Position = projectionMatrix * m; }", fragmentShader: "varying vec2 p; uniform float k; uniform vec3 c; void main() { float r = dot(p, p); if (r > 1.0) discard; gl_FragColor = vec4((c * 0.6 * exp(-r * 8.0) + vec3(1.0) * 3.0 * exp(-r * 120.0)) * k * (1.0 - r), 1.0); }" })); m.renderOrder = 8; m.frustumCulled = false; local.add(m); return m; });
    const tip = new Vector3(), ground = new Vector3(), from = new Vector3(), shut = new Color(WARM), open = new Color(ICE);
    return {
      root,
      update: (t, st) => {
        const f = orbitFrame(res, dusk + 3 * t), c = st.craft.state; inOrbit(st, f, 0); setGlobeAt(st, orbitFrame(res, dusk).up, 66); st.sky.ground = "arabian"; c.visible = true; c.quaternion.copy(f.q); cam(t, st.cam); st.frameCam(f.local, c.position); st.keepAspect = 1.77;
        local.quaternion.setFromRotationMatrix(f.local); const [a, b] = o.waves(t); tip.copy(PATH.getPointAt(1)).applyMatrix4(f.local); ground.copy(PATH.getPointAt(0)).applyMatrix4(f.local); from.set(0.9, -1.25, -2.2).applyMatrix4(f.local);
        own.set(0.9 * a, t, ground, tip, st.cam.pos, { radius: 3.1, gap: 0.06, speed: 0.16, open: 0.26, front: 1.05 * clamp01(t / 4), start: 0.05 }); other.set(0.8 * b, t, from, tip, st.cam.pos, { radius: 2.9, gap: 0.06, speed: 0.16, open: 0.34, front: 1.05 * clamp01((t - c27(1, 0.5)) / 2.4), start: 0.05 });
        path.get("line").set(o.line(t), t, 1.05, 0.3);
        rings.forEach((m, i) => { const [k, ok] = o.gate(t, i), u = m.material.uniforms; m.visible = k > 0.004; u.k!.value = k; u.shut!.value = 1 - ok; (u.c!.value as Color).copy(shut).lerp(open, ok); });
        [0, 1, 2].forEach((i) => { if (rings[i]) mark(`gate${i}`, from.copy(rings[i]!.position).addScaledVector(Y, 0.13).applyMatrix4(f.local)); }); mark("station", ground); mark("tip", tip);
        const p = o.pulses(t); dots.forEach((m, i) => { const x = p[i]; m.visible = !!x && x.k > 0.004; if (!x) return; PATH.getPointAt(clamp01(x.s), m.position); m.material.uniforms.k!.value = x.k; (m.material.uniforms.c!.value as Color).set(x.warm ? WARM : ICE); });
        const hit = o.arrived(t); st.sky.stars = 0.9; st.sky.nightGain = 0.42; st.light.envIntensity = 0.42 + 0.35 * hit; st.light.extent = 0.27; st.light.rim.position.copy(st.cam.pos).addScaledVector(f.up, 0.7).addScaledVector(f.right, 0.5); st.light.rim.color.set("#c6dafa"); st.light.rim.intensity = 2.3 + 0.8 * hit; st.grade.exposure = 1.15;
      },
      dispose: () => { own.dispose(); other.dispose(); path.dispose(); ringGeo.dispose(); dotGeo.dispose(); [...rings, ...dots].forEach((m) => m.material.dispose()); },
    };
  },
});
const side: readonly CamKey[] = [{ t: 0, pos: [-0.40, 0.36, 1.84], look: [-0.70, -0.16, 0], fov: 34 }, { t: 24, pos: [-0.66, 0.38, 1.80], look: [-0.72, -0.16, 0], fov: 34 }];
const wide: readonly CamKey[] = [{ t: 0, pos: [0.30, 0.42, 1.75], look: [-0.62, -0.10, 0], fov: 33 }, { t: 24, pos: [-0.10, 0.44, 1.72], look: [-0.62, -0.10, 0], fov: 33 }];

/** 27. The link, and a second sender that nobody knows. */
export const stranger = link({ id: "cd-stranger", posterS: c27(1, 0.95), gates: 0, cam: wide, gate: () => [0, 1], pulses: () => [], waves: (t) => [seg(t, 0.5, 2) * (1 - 0.35 * seg(t, c27(1, 0.5), c27(1, 0.8))), seg(t, c27(1, 0.5), c27(1, 0.75)) * (1 - 0.75 * seg(t, c27(2), c27(2, 0.6)))], line: () => 0, arrived: () => 0 });

/** 28. Three questions; a command that answers them all, and one that does not. */
const G = [0, 1, 2].map((i) => gateAt(i, 3)), ASK = [c28(1), c28(1, 0.28), c28(1, 0.60)] as const, T2 = c28(2, 0.05);
const first = (t: number) => { let s = 0; s = lerp(0, G[0]! - 0.035, seg(t, 0.8, ASK[0] + 0.2)); s = lerp(s, G[1]! - 0.035, seg(t, c28(1, 0.17), c28(1, 0.36))); s = lerp(s, G[2]! - 0.035, seg(t, c28(1, 0.44), c28(1, 0.66))); return lerp(s, 1, seg(t, c28(1, 0.92), c28(1, 1) + 0.6)); };
export const gates = link({
  id: "cd-gates", posterS: c28(1, 0.8), gates: 3, cam: side,
  gate: (t, i) => { const pass = seg(t, [c28(1, 0.16), c28(1, 0.43), c28(1, 0.91)][i]!, [c28(1, 0.20), c28(1, 0.48), c28(1, 0.96)][i]!), again = seg(t, T2 - 0.3, T2 + 0.3), refuse = i === 0 ? seg(t, T2 + 1.3, T2 + 1.6) : 0; return [(0.35 + 0.65 * seg(t, ASK[i]! - 0.4, ASK[i]!)) * seg(t, 0.4, 1.4) * (1 - 0.55 * again * (i ? 1 : 0)) + 0.4 * refuse, lerp(0.75 + 0.25 * pass, 0, refuse)]; },
  pulses: (t) => [{ s: first(t), k: seg(t, 0.7, 1.2) * (1 - seg(t, c28(1, 1) + 0.4, c28(1, 1) + 0.8)) }, { s: lerp(0, G[0]! - 0.02, seg(t, T2 - 0.2, T2 + 1.4)), k: seg(t, T2 - 0.2, T2 + 0.1) * (1 - seg(t, T2 + 1.6, T2 + 3.4)), warm: true }],
  waves: () => [0, 0], line: (t) => 0.55 * seg(t, 0.3, 1.3), arrived: (t) => seg(t, c28(1, 1) + 0.3, c28(1, 1) + 0.7) * (1 - seg(t, c28(1, 1) + 1.2, c28(1, 1) + 3)),
});

/** 29. Five layers from the ground to the spacecraft. */
export const layers = link({
  id: "cd-layers", posterS: c29(1, 1), gates: 5, cam: side, gate: (t, i) => [0.18 + 0.9 * seg(t, LAYERS[i]! - 0.2, LAYERS[i]! + 0.4) - 0.2 * seg(t, LAYERS[i]! + 1.4, LAYERS[i]! + 2.4), 1], pulses: (t) => { const k = c29(2); return t < k ? [] : [{ s: ((t - k) * 0.22) % 1.02, k: 1 }]; }, waves: () => [0, 0], line: (t) => 0.5 * seg(t, 0.2, 1.2), arrived: () => 0,
});
