// The film's own views from orbit: the limb before sunrise, the pass over the region and the station, the tumble on the
// night side, the launch from above, the objects that share these orbits, and a close approach. Orbits, attitudes, the
// Sun and eclipses are the engine's reference mission wherever the spacecraft itself is shown.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3 } from "three";
import { R_EARTH } from "@cubetwin/core";
import { bodyQuaternionToScene } from "../../frames";
import { between, dayPassAt, eclipseEdges, inOrbit, orbitFrame, orbitPoints, setGlobeAt, zoomed } from "../../cinema/orbit";
import { occluder, Track } from "../../cinema/props/track";
import { Trail } from "../../cinema/props/trail";
import { Waves } from "../../cinema/props/waves";
import { globeUnder as globe } from "../../cinema/sky";
import type { SceneDef } from "../../cinema/stage";
import { cameraTrack, clamp01, lerp, seg, seeded, type CamKey } from "../../cinema/timeline";
import { craftFlows } from "../../cinema/wiring";
import { cues, durationOf } from "../cues";
import { mark, REACH } from "../reach";

const D = durationOf, c7 = cues(7), c45 = cues(45), c46 = cues(46);

/** The Earth's limb on the night side, `before` seconds ahead of the engine's sunrise. The opening, the demo and the end. */
export const limb = (id: string, before: number, rate: number, o: { exposure?: number; height?: number } = {}): SceneDef => ({
  id, revealS: 14, posterS: 5, ground: ["siberia"],
  create: (s) => {
    const res = s.data.nominal, rise = eclipseEdges(res).find((e) => !e.entering)!.t, ref = orbitFrame(res, rise - before), d = new Vector3();
    return { root: new Group(), update: (t, st) => {
      const f = orbitFrame(res, rise - before + rate * t); inOrbit(st, f, 0); setGlobeAt(st, ref.up, 72); st.sky.ground = "siberia"; st.craft.state.visible = false;
      d.copy(f.sun).addScaledVector(f.up, -f.sun.dot(f.up)).normalize(); const a = lerp(-0.215, -0.195, seg(t, 0, 14)) + (o.height ?? 0);
      st.cam.pos.set(0, 0, 0); st.cam.look.copy(d).multiplyScalar(Math.cos(a)).addScaledVector(f.up, Math.sin(a)); st.camUp.copy(f.up).addScaledVector(f.right, 0.10); st.cam.fov = 38; st.keepAspect = 0.9; if (st.tall) st.cam.look.addScaledVector(f.up, 0.07 * st.tall);
      st.sky.stars = 1.1; st.sky.nightGain = 1.2; st.grade.exposure = o.exposure ?? 2.1; st.grade.bloom = 0.3; st.grade.fade = 1 - seg(t, -0.2, 1.6);
    } };
  },
});

/** A soft point of light that always faces the camera. */
class Spark {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  constructor(colour: string) { this.mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, uniforms: { k: { value: 1 }, c: { value: new Color(colour) } }, vertexShader: "varying vec2 p; void main() { p = position.xy; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * m; }", fragmentShader: "varying vec2 p; uniform float k; uniform vec3 c; void main() { float r = dot(p, p); if (r > 1.0) discard; gl_FragColor = vec4(c * k * (exp(-r * 60.0) * 4.0 + exp(-r * 9.0) * 0.35) * (1.0 - r), 1.0); }" })); this.mesh.renderOrder = 9; this.mesh.frustumCulled = false; }
  set(k: number, at: Vector3, size: number) { this.mesh.visible = k > 0.004; this.mesh.material.uniforms.k!.value = k; this.mesh.position.copy(at); this.mesh.scale.setScalar(size); }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** 7, first shot: the payload looks down; a frame is taken and goes to the computer. */
export const observe: SceneDef = {
  id: "cd-observe", revealS: 11, posterS: 8.5, ground: ["india"],
  create: (s) => {
    const res = s.data.nadir, t0 = dayPassAt(res, 14, 4000), root = new Group(), flows = craftFlows(), L = 2.6, geo = new ConeGeometry(0.30 * Math.SQRT2, L, 4, 1, true).rotateY(Math.PI / 4).translate(0, -L / 2, 0).rotateX(Math.PI / 2); // apex at the window, opening along −Z
    const view = new Mesh(geo, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, toneMapped: false, uniforms: { k: { value: 0 }, flash: { value: 0 } }, vertexShader: "varying float z; varying vec2 q; void main() { z = -position.z; q = position.xy / max(0.001, z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: `varying float z; varying vec2 q; uniform float k, flash; void main() { float edge = smoothstep(0.004, 0.0, abs(abs(q.x) - abs(q.y)) * 0.5), run = exp(-pow((z - flash * ${L.toFixed(1)}) / 0.12, 2.0)); gl_FragColor = vec4(vec3(0.45, 0.78, 1.0) * k * (0.05 + 0.5 * edge + 0.5 * run) * smoothstep(${L.toFixed(1)}, 0.5, z), 1.0); }` }));
    view.frustumCulled = false; view.renderOrder = 6; root.add(view, flows.group);
    const cam = cameraTrack([{ t: 0, pos: [0.62, 0.42, 0.98], look: [0, -0.06, 0], fov: 34 }, { t: 11, pos: [0.98, 0.62, 0.86], look: [0, -0.17, 0], fov: 36 }]), start = orbitFrame(res, t0), w = new Vector3(), ex = new Vector3();
    return { root, update: (t, st) => {
      const f = orbitFrame(res, t0 - 20 + 4 * t), c = st.craft.state; inOrbit(st, f, 4.4); ex.copy(f.sun).addScaledVector(f.up, -f.sun.dot(f.up)).normalize(); setGlobeAt(st, start.up, 77); st.sky.ground = "india"; st.sky.stars = 0.2; c.visible = true; c.quaternion.setFromRotationMatrix(M4.makeBasis(ex, w.crossVectors(f.up, ex), f.up)); cam(t, st.cam); st.frameCam(f.local, c.position);
      w.set(0, 0, -0.172).applyQuaternion(c.quaternion); view.position.copy(w); view.quaternion.copy(c.quaternion); view.material.uniforms.k!.value = 0.5 * seg(t, 2.4, 4); const go = clamp01((t - c7(1, 0.4)) / 1.1); view.material.uniforms.flash!.value = go > 0 && go < 1 ? 1 - go : 9;
      c.shell = lerp(1, 0.2, seg(t, c7(1, 0.5), c7(1, 0.85))); flows.follow(c); flows.get("payload-data").set(2.2 * seg(t, c7(1, 0.65), c7(1, 0.95)), t, 1.05, 0.6);
      st.light.rim.position.copy(st.cam.pos).addScaledVector(f.up, 0.5); st.light.rim.color.set("#dfeaff"); st.light.rim.intensity = 1.4; st.light.envIntensity *= 1.4;
    }, dispose: () => { geo.dispose(); view.material.dispose(); flows.dispose(); } };
  },
};

/** 7, second shot: from the region to the station, seen from far above. */
export const passing: SceneDef = {
  id: "cd-passing", revealS: 5, posterS: 3.4, ground: ["india"],
  create: (s) => {
    const res = s.data.nadir, T = res.metrics.periodS, t0 = dayPassAt(res, 14, 4000), root = new Group(), space = new Group(), region = orbitFrame(res, t0).up, home = orbitFrame(res, t0 + 0.15 * T).up.clone().applyAxisAngle(orbitFrame(res, t0 + 0.15 * T).along, 0.06), a = 0.05, b = 0.235;
    const path = orbitPoints(res, t0 - a * T, t0 + b * T, 240).map((x) => x.p), track = new Track(path, () => "#9cc9ea", 2.6), rest = new Track(path, () => "#4d7199", 1.6), ring = (c: Vector3, r: number) => { const x = new Vector3(0, 1, 0).addScaledVector(c, -c.y).normalize(), y = new Vector3().crossVectors(c, x); return Array.from({ length: 65 }, (_, i) => { const p = (i / 64) * 2 * Math.PI; return c.clone().multiplyScalar(Math.cos(r)).addScaledVector(x, Math.sin(r) * Math.cos(p)).addScaledVector(y, Math.sin(r) * Math.sin(p)).multiplyScalar(1.0015); }); };
    const here = new Track(ring(region, 0.022), () => "#ffc776", 3), there = new Track(ring(home, 0.016), () => "#eaf4ff", 3), mask = occluder(0.999), spark = new Spark("#eaf6ff"), down = new Waves("#a9dcff"); space.add(mask, track.line, rest.line, here.line, there.line); root.add(space, spark.mesh, down.mesh);
    const mid = region.clone().add(home).normalize(), side = new Vector3().crossVectors(region, home).normalize(), p = new Vector3(), q = new Vector3();
    return { root, update: (t, st) => {
      const x = lerp(a * 0.6, a + b, seg(t, -0.6, 4.6)) / (a + b), m = t0 + (x * (a + b) - a) * T, f = orbitFrame(res, m), metres = 1e6, K = R_EARTH / metres; zoomed(st, f, metres, space, 4.4); setGlobeAt(st, region, 77); st.sky.ground = "india"; st.craft.state.visible = false;
      st.cam.pos.copy(mid).multiplyScalar(2.55).addScaledVector(side, -0.95 - 0.03 * t).sub(f.r).multiplyScalar(K); st.cam.look.copy(mid).multiplyScalar(0.80).sub(f.r).multiplyScalar(K); st.camUp.copy(side).negate().lerp(mid, 0.3).normalize(); st.cam.fov = 34; st.near = 0.05; st.far = 200; st.keepAspect = 1.25; st.sky.stars = 0.2;
      rest.set(0.7, 1); track.set(1, x); here.set(1, 1); const meet = seg(t, 2.6, 3.4); there.set(0.5 + 0.5 * meet, 1); spark.set(1.6, p.set(0, 0, 0), 0.42);
      q.copy(home).multiplyScalar(1.001).sub(f.r).multiplyScalar(K); down.set(1.3 * meet, t, p, q, st.cam.pos, { radius: q.length() * 1.05, gap: 0.11, speed: 0.35, open: 0.5, front: clamp01((t - 2.8) / 0.8) * 1.1, start: 0.05 });
    }, dispose: () => { [track, rest, here, there].forEach((x) => x.dispose()); mask.geometry.dispose(); spark.dispose(); down.dispose(); } };
  },
};

/** 36. The engine's tip-off tumble above the dark ocean; the camera stays behind. */
export const tumble: SceneDef = {
  id: "cd-tumble", revealS: 12, posterS: 4.4,
  create: (s) => {
    const { nominal: res, drawQ } = s.data, dusk = eclipseEdges(res).find((e) => e.entering)!.t + 600, a = new Quaternion(), b = new Quaternion(), away = new Vector3();
    return { root: new Group(), update: (t, st) => {
      const f = orbitFrame(res, dusk + 6 * t), c = st.craft.state; inOrbit(st, f, 0); setGlobeAt(st, f.up, -150); c.visible = true; c.antenna = 0; const x = (t / 46) * (drawQ.length - 1), i = Math.min(drawQ.length - 2, Math.floor(x)); bodyQuaternionToScene(drawQ[i]!, a); bodyQuaternionToScene(drawQ[i + 1]!, b); c.quaternion.slerpQuaternions(a, b, x - i);
      const d = Math.exp(lerp(Math.log(0.80), Math.log(5.2), seg(t, 1.5, D(36) + 2))); st.cam.pos.set(0.42 * d, 0.20 * d, 0.88 * d); st.cam.look.set(0, -0.05 * d, 0); st.cam.fov = 32; st.frameCam(f.local, away.set(0, 0, 0));
      st.sky.stars = 1.25; st.sky.nightGain = 0; st.grade.exposure = 1.5; st.light.envIntensity = 0.22; st.light.rim.position.copy(f.up).multiplyScalar(1.4).addScaledVector(f.right, 1.1); st.light.rim.color.set("#b9cdea"); st.light.rim.intensity = 3.4;
    } };
  },
};

/** 34. A launch at dusk from above: the cloud lights up, a point of fire climbs, turns over the sea and fades. Shape and timing are illustrative. */
export const launch: SceneDef = {
  id: "cd-launch", revealS: 24, posterS: 14, ground: ["india"],
  create: () => {
    const root = new Group(), U = 1e5, up = new Vector3(0, 1, 0), north = new Vector3(0, 0, -1), sun = new Vector3(-0.93, -0.085, 0.30).normalize();
    // Height and distance along the ground, in units of 100 km, over the 20 s in which the climb is drawn.
    const at = (u: number, out: Vector3) => { const x = clamp01(u / 20), h = 2.3 * (1 - (1 - x) ** 1.9) * (0.25 + 0.75 * seg(x, -0.2, 0.7)), s = 9.4 * x ** 2.35, th = s / 63.78, r = 63.78 + h; return out.set(Math.sin(th) * r * 0.93 - 0.4, Math.cos(th) * r - 63.78, -3.4 - Math.sin(th) * r * 0.37); };
    const plume = new Trail(at, 0, 20, { width: 0.052, colour: "#b7cff0", step: 1 / 60 }), smoke = new Trail(at, 0, 20, { width: 0.020, colour: "#ffd3a0", step: 1 / 60 }), core = new Trail(at, 0, 20, { width: 0.010, colour: "#ffb061", step: 1 / 60 }); root.add(plume.mesh, smoke.mesh, core.mesh);
    const fire = new Spark("#ffd9a4"), pad = new Spark("#ff9d55"); root.add(fire.mesh, pad.mesh); const p = new Vector3(), q = new Vector3();
    const cam = cameraTrack([{ t: 0, pos: [0, 1.15, 0.8], look: [-0.35, 0.10, -3.4], fov: 40 }, { t: 6, pos: [0.1, 1.45, 1.1], look: [-0.1, 0.65, -3.5], fov: 42 }, { t: 14, pos: [0.4, 1.9, 1.9], look: [1.7, 1.2, -4.2], fov: 44 }, { t: 24, pos: [0.9, 2.2, 2.2], look: [4.6, 1.15, -5.6], fov: 42 }]);
    return { root, update: (t, st) => {
      const u = t - 1.4; st.sky.on = true; st.sky.metresPerUnit = U; st.sky.origin.copy(up); st.sky.sun.copy(sun); st.sky.toEarth.copy(globe(up, north, 80.5, 13.5)); st.sky.ground = "india"; st.sky.stars = 0.75; st.sky.nightGain = 0.7; st.craft.state.visible = false;
      cam(t, st.cam); st.near = 0.02; st.far = 200; st.keepAspect = 1.3; st.grade.exposure = 1.7; st.grade.bloom = 0.34;
      at(Math.max(0, u), p); const on = seg(u, 0, 0.5), out = 1 - seg(u, 16.5, 20), flick = 1 + 0.06 * Math.sin(t * 31) * Math.sin(t * 17.3);
      mark("rocket", p); fire.set(2.6 * on * out * flick, p, 0.30); pad.set(1.6 * on * (1 - seg(u, 0.8, 4.5)), at(0.2, q), 0.55);
      plume.set(0.34 * on * (1 - 0.5 * seg(u, 17, 21)), u, 13); smoke.set(0.55 * on, u, 5.5); core.set(2.4 * on * out, u, 1.1);
    }, dispose: () => { [plume, smoke, core].forEach((x) => x.dispose()); fire.dispose(); pad.dispose(); } };
  },
};
/** Points on orbits, moved on the GPU: radius (Earth radii), inclination, node, phase. */
function swarm(list: readonly (readonly [number, number, number, number])[], px: number, colour: string) {
  const g = new InstancedBufferGeometry(); g.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute("el", new InstancedBufferAttribute(Float32Array.from(list.flat()), 4)); g.instanceCount = list.length;
  const m = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, uniforms: { k: { value: 0 }, t: { value: 0 }, part: { value: 1 }, px: { value: px }, asp: { value: 1 }, c: { value: new Color(colour) } },
    vertexShader: `attribute vec4 el; uniform float t, part, px, asp; varying vec2 q; varying float v; void main() { q = position.xy; float id = fract(el.w * 57.31 + el.z * 13.7); v = smoothstep(id, id + 0.04, part * 1.04);
      float u = el.w + t * pow(el.x, -1.5), ci = cos(el.y), si = sin(el.y), co = cos(el.z), so = sin(el.z); vec3 a = vec3(cos(u), sin(u) * si, sin(u) * ci); vec3 p = el.x * vec3(a.x * co - a.z * so, a.y, a.x * so + a.z * co);
      vec4 w = projectionMatrix * modelViewMatrix * vec4(p, 1.0); w.xy += q * px * 0.0023 * w.w * vec2(1.0 / asp, 1.0); gl_Position = w; }`,
    fragmentShader: "varying vec2 q; varying float v; uniform float k; uniform vec3 c; void main() { float r = dot(q, q); if (r > 1.0) discard; gl_FragColor = vec4(c * k * v * exp(-3.0 * r), 1.0); }" });
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; return mesh;
}
/** A spread of orbits like the one in use: most objects in low orbits and near a few inclinations, navigation satellites, the geostationary ring. Not a catalogue. */
function representative(n: number) {
  const r = seeded(21), g = () => Math.sqrt(-2 * Math.log(1 - r() * 0.9999)) * Math.cos(6.2832 * r()), R = 6371, rad = Math.PI / 180, low: [number, number, number, number][] = [], high: [number, number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const w = r(), node = r() * 6.2832, u = r() * 6.2832; let h: number, inc: number;
    if (w < 0.38) { h = 548 + 9 * g(); inc = r() < 0.62 ? 53.1 : r() < 0.5 ? 43 : 97.6; } else if (w < 0.62) { h = 800 + 90 * g(); inc = r() < 0.6 ? 98.6 + g() : r() < 0.5 ? 71 + 3 * g() : 82.6 + g(); } else if (w < 0.74) { h = 1430 + 60 * g(); inc = r() < 0.5 ? 74 + g() : 100 + g(); } else if (w < 0.95) { h = 420 + 1100 * r() ** 1.5; inc = 30 + 70 * r(); } else if (w < 0.968) { high.push([(R + 20200 + 200 * g()) / R, (r() < 0.6 ? 55 : 64.8) * rad, node, u]); continue; } else { high.push([(R + 35786) / R, Math.abs(g()) * 2.2 * rad, node, u]); continue; }
    low.push([(R + Math.max(250, h)) / R, inc * rad, node, u]);
  }
  return { low, high };
}

/** 45. First nothing but the spacecraft; then everything that is tracked around it. */
export const traffic: SceneDef = {
  id: "cd-traffic", revealS: D(45), posterS: c45(2, 0.8), ground: ["arabian"],
  create: (s) => {
    const res = s.data.nominal, T0 = eclipseEdges(res).find((e) => !e.entering)!.t + 1300, root = new Group(), space = new Group(), { low, high } = representative(s.tier === "low" ? 4200 : 11000), A = swarm(low, 1.25, "#bfe3ff"), B = swarm(high, 1.6, "#ffd9a0"), mask = occluder(0.999), f0 = orbitFrame(res, T0);
    const belt = (r: number, w: number, colour: string) => { const m = new Mesh(new TorusGeometry(r, w, 40, 160).rotateX(Math.PI / 2), new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false, uniforms: { k: { value: 0 }, c: { value: new Color(colour) } }, vertexShader: "varying vec3 n, v; void main() { n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); v = -normalize(p.xyz); gl_Position = projectionMatrix * p; }", fragmentShader: "varying vec3 n, v; uniform float k; uniform vec3 c; void main() { float f = pow(abs(dot(normalize(n), normalize(v))), 1.6); gl_FragColor = vec4(c * k * f, 1.0); }" })); m.renderOrder = 3; return m; };
    const inner = belt(1.75, 0.42, "#2a6f9f"), outer = belt(4.1, 1.5, "#1d4f80"); space.add(mask, A, B, inner, outer); root.add(space); const near = new Vector3(), far = new Vector3();
    return { root, update: (t, st) => {
      const f = orbitFrame(res, T0 + 2 * t), out = seg(t, c45(0, 0.9), c45(2, 0.35)), c = st.craft.state; near.set(0.62, 0.30, 0.66).applyMatrix4(f.local);
      far.copy(f0.up).multiplyScalar(0.72).addScaledVector(f0.sun, 0.62).addScaledVector(f0.right, 0.3).normalize().multiplyScalar(lerp(4.4, 5.8, seg(t, c45(2, 0.5), D(45))) * R_EARTH).addScaledVector(f.r, -R_EARTH);
      const p = between(near, far, out), metres = out === 0 ? 1 : p.length() / lerp(near.length(), 3, out); zoomed(st, f, metres, space, 4.4); setGlobeAt(st, f0.up, 64); st.sky.ground = "arabian"; st.cam.pos.copy(p).divideScalar(metres); st.cam.look.set(0, 0, 0).lerp(f.r.clone().multiplyScalar(-R_EARTH / metres), seg(out, 0.5, 0.95)); st.camUp.copy(f.up).lerp(UP, seg(out, 0.4, 1)).normalize(); st.cam.fov = 32; st.far = 120; st.keepAspect = 1.2;
      c.visible = out < 0.7; c.quaternion.copy(f.q); st.light.extent = 0.3; st.light.rim.position.copy(st.cam.pos).addScaledVector(f.up, 0.5); st.light.rim.intensity = 0.9; st.light.rim.color.set("#dfeaff"); st.sky.stars = 0.3;
      space.visible = out > 0.3; const asp = st.aspect, k = seg(t, c45(1) - 0.5, c45(2, 0.3)); for (const [m, g] of [[A, 1.5], [B, 1.9]] as const) { const u = (m.material as ShaderMaterial).uniforms; u.k!.value = g * seg(out, 0.4, 0.8); u.t!.value = 0.012 * t; u.part!.value = k; u.asp!.value = asp; }
      const b = seg(t, c45(3, 0.15), c45(3, 0.5)); for (const m of [inner, outer]) { m.visible = b > 0.004; m.material.uniforms.k!.value = 0.17 * b; }
    }, dispose: () => { for (const m of [A, B, inner, outer]) { m.geometry.dispose(); (m.material as ShaderMaterial).dispose(); } mask.geometry.dispose(); } };
  },
};

/** 41. A few satellites in two planes pass messages between remote sensors and a station. */
export const relay: SceneDef = {
  id: "cd-relay", revealS: 9, posterS: 5, ground: ["india"],
  create: (s) => {
    const res = s.data.nominal, T0 = eclipseEdges(res).find((e) => !e.entering)!.t + 1300, f0 = orbitFrame(res, T0), root = new Group(), space = new Group(), list = Array.from({ length: 12 }, (_, i) => [1.085, (53 * Math.PI) / 180, i % 2 ? 0.5 : 1.15, (Math.floor(i / 2) / 6) * 6.2832 + (i % 2) * 0.5] as const), dots = swarm(list, 4.6, "#eaf6ff"), mask = occluder(0.999);
    const path = (node: number) => Array.from({ length: 181 }, (_, i) => { const u = (i / 180) * 6.2832, ci = Math.cos((53 * Math.PI) / 180), si = Math.sin((53 * Math.PI) / 180), a = [Math.cos(u), Math.sin(u) * si, Math.sin(u) * ci] as const; return new Vector3(1.085 * (a[0] * Math.cos(node) - a[2] * Math.sin(node)), 1.085 * a[1], 1.085 * (a[0] * Math.sin(node) + a[2] * Math.cos(node))); }), tracks = [0.5, 1.15].map((n) => new Track(path(n), () => "#4d7199", 1.8));
    space.add(mask, dots, ...tracks.map((x) => x.line)); root.add(space); const view = new Vector3(Math.cos(2.4), 0.5, Math.sin(2.4)).normalize(), sun = view.clone().add(new Vector3(0.5, 0.4, -0.2)).normalize();
    return { root, update: (t, st) => {
      const f = { ...f0, r: f0.r.clone(), sun, lit: 1 }; zoomed(st, f, 1e6, space, 4); setGlobeAt(st, view, 70); st.sky.ground = null; const K = R_EARTH / 1e6; st.craft.state.visible = false; st.sky.stars = 0.3; st.near = 0.1; st.far = 200; st.keepAspect = 1.2; st.cam.fov = 34;
      st.cam.pos.copy(view).applyAxisAngle(UP, 0.02 * t).multiplyScalar(lerp(3.3, 3.0, seg(t, 0, 9))).sub(f.r).multiplyScalar(K); st.cam.look.copy(f.r).multiplyScalar(-K); const u = dots.material as ShaderMaterial; u.uniforms.k!.value = 2.4 * seg(t, 0.2, 1.2); u.uniforms.t!.value = 0.10 * t; u.uniforms.asp!.value = st.aspect; tracks.forEach((x) => x.set(0.9 * seg(t, 0, 1), seg(t, 0, 2)));
    }, dispose: () => { dots.geometry.dispose(); (dots.material as ShaderMaterial).dispose(); mask.geometry.dispose(); tracks.forEach((x) => x.dispose()); } };
  },
};

/** 46. Two predicted paths, each with its ellipsoid of uncertainty. One unit is 1 km; the bodies are enlarged. */
export const approach: SceneDef = {
  id: "cd-approach", revealS: D(46), posterS: c46(1, 0.75), ground: ["southern"],
  create: (s) => {
    const res = s.data.nominal, T0 = eclipseEdges(res).find((e) => !e.entering)!.t + 1700, root = new Group(), f0 = orbitFrame(res, T0), along = f0.along.clone(), cross = f0.along.clone().applyAxisAngle(f0.up, 1.2), miss = f0.up.clone().multiplyScalar(0.62);
    const line = (d: Vector3, o: Vector3, colour: string) => new Track(Array.from({ length: 121 }, (_, i) => d.clone().multiplyScalar((i / 120 - 0.5) * 90).add(o)), () => colour, 2.2), a = line(along, new Vector3(), "#9cc9ea"), b = line(cross, miss, "#ffc776"), gap = new Track([new Vector3(), miss.clone().multiplyScalar(0.5), miss], () => "#f6f9fd", 2);
    const shell = (colour: string) => { const m = new Mesh(new SphereGeometry(1, 64, 40), new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, toneMapped: false, uniforms: { k: { value: 0 }, c: { value: new Color(colour) } }, vertexShader: "varying vec3 n, v, o; void main() { o = position; n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); v = -normalize(p.xyz); gl_Position = projectionMatrix * p; }", fragmentShader: "varying vec3 n, v, o; uniform float k; uniform vec3 c; float g(float x) { float w = fwidth(x); return 1.0 - smoothstep(0.0, 1.6 * w, abs(fract(x - 0.5) - 0.5)); } void main() { float f = pow(1.0 - abs(dot(normalize(n), normalize(v))), 2.2), q = max(g(atan(o.y, o.z) * 12.0 / 6.28318), g(o.x * 5.0)); gl_FragColor = vec4(mix(c, vec3(dot(c, vec3(0.3333))), 0.35) * k * (0.035 + 0.42 * f + 0.05 * q), 1.0); }" })); m.renderOrder = 6; return m; };
    const ea = shell("#5fb0ea"), eb = shell("#f0a860"), basis = (m: Mesh, d: Vector3) => { const y = f0.up, z = new Vector3().crossVectors(d, y).normalize(); m.quaternion.setFromRotationMatrix(M4.makeBasis(d, new Vector3().crossVectors(z, d), z)); }; basis(ea, along); basis(eb, cross);
    // A torn piece of structure: bent sheets, a strut and a bracket. No particular object.
    const other = new Group(), metal = new MeshStandardMaterial({ color: "#a7abb0", metalness: 0.9, roughness: 0.38, side: DoubleSide }), dark = new MeshStandardMaterial({ color: "#2a2c30", metalness: 0.4, roughness: 0.6 }), rnd = seeded(4), torn: BufferGeometry[] = [];
    const sheet = (w: number, h: number, bend: number) => { const g = new PlaneGeometry(w, h, 24, 14), q = g.attributes.position as BufferAttribute; for (let i = 0; i < q.count; i++) { const x = q.getX(i) / w, y = q.getY(i) / h, ragged = x > 0.40 ? 0.09 * rnd() : 0; q.setXYZ(i, (x - ragged) * w, y * h * (1 - 0.25 * x), bend * (x * x + 0.35 * Math.sin(5 * y + 3 * x) * (x + 0.5) * 0.4) * w); } g.computeVertexNormals(); torn.push(g); return g; };
    for (const [w, h, bend, rx, ry, m] of [[0.34, 0.17, 0.55, 0.2, 0.1, metal], [0.26, 0.15, -0.7, 1.3, 0.5, metal], [0.19, 0.12, 0.4, 2.2, -0.6, dark]] as const) { const q = new Mesh(sheet(w, h, bend), m); q.rotation.set(rx, ry, 0.3 * rx); other.add(q); }
    for (const [l, r, x, y, z] of [[0.40, 0.008, 0.02, 0.4, 1.2], [0.22, 0.012, -0.04, 1.4, 0.3]] as const) { const g = new CylinderGeometry(r, r, l, 12); torn.push(g); const q = new Mesh(g, metal); q.position.set(x, 0, 0.02); q.rotation.set(0, y, z); other.add(q); }
    root.add(a.line, b.line, gap.line, ea, eb, other);
    const cam = cameraTrack([{ t: 0, pos: [-3.4, 2.1, 5.2], look: [0.2, 0.1, 0], fov: 32 }, { t: c46(1), pos: [-2.6, 1.9, 4.6], look: [0.1, 0.15, 0], fov: 32 }, { t: c46(2), pos: [-1.0, 1.35, 3.1], look: [0.0, 0.16, 0], fov: 32 }, { t: c46(3), pos: [-0.5, 0.85, 2.15], look: [0.02, 0.19, 0], fov: 32 }, { t: D(46), pos: [0.9, 1.5, 3.6], look: [0.05, 0.12, 0], fov: 32 }] satisfies CamKey[]), turn = new Quaternion(), spin = new Quaternion();
    return { root, update: (t, st) => {
      const f = orbitFrame(res, T0 + 1.2 * t), c = st.craft.state; inOrbit(st, f, 4.6); st.sky.metresPerUnit = 1000; setGlobeAt(st, f0.up, 71); st.sky.ground = "southern"; st.sky.stars = 0.25; cam(t, st.cam); st.frameCam(f0.local, ZERO); st.near = 0.05; st.far = 200; st.keepAspect = lerp(1.45, 1.0, st.tall);
      // Both positions are shown at the predicted time of closest approach; towards the end the bodies pass it.
      const go = t - c46(4, 0.2), x = go > 0 ? 1.6 * go * go * 0.5 : 0; c.visible = true; c.scale = 0.95; c.position.copy(along).multiplyScalar(-lerp(7, 0, seg(t, 0.2, c46(1, 0.2))) + x);
      const k = seg(t, c46(3, 0.50), c46(3, 0.72)); turn.setFromAxisAngle(f0.up, 0.9 * k); c.quaternion.copy(turn).multiply(f.q); other.position.copy(miss).addScaledVector(cross, -lerp(9, 0, seg(t, 0.2, c46(1, 0.2))) + 1.15 * x); spin.setFromAxisAngle(AX, 0.5 * t); other.quaternion.copy(spin);
      const show = seg(t, c46(1, 0.1), c46(1, 0.35)) * (1 - seg(t, c46(4, 0.3), c46(4, 0.9))), small = seg(t, c46(1, 0.55), c46(1, 1)), w = lerp(1, 0.36, small) * (1 - 0.35 * seg(t, c46(3), c46(3, 0.3))); ea.position.copy(c.position); eb.position.copy(other.position); mark("craft", c.position); mark("other", other.position); ea.scale.set(1.05 * w, 0.27 * w, 0.30 * w); eb.scale.set(1.35 * w, 0.31 * w, 0.36 * w); ea.visible = eb.visible = show > 0.004; ea.material.uniforms.k!.value = eb.material.uniforms.k!.value = 0.9 * show;
      a.set(0.9 * seg(t, 0, 1), 1); b.set(0.9 * seg(t, 0.4, 1.4), 1); gap.set(0.9 * seg(t, c46(1, 0.8), c46(1, 1)) * (1 - seg(t, c46(2, 0.4), c46(2, 1))), 1);
      st.light.extent = 1.6; st.light.rim.position.copy(st.cam.pos).addScaledVector(f.up, 1.2); st.light.rim.color.set("#dfeaff"); st.light.rim.intensity = 1.4; st.light.envIntensity *= 1.3;
    }, dispose: () => { [a, b, gap].forEach((x) => x.dispose()); [ea, eb].forEach((m) => { m.geometry.dispose(); m.material.dispose(); }); torn.forEach((g) => g.dispose()); metal.dispose(); dark.dispose(); } };
  },
};
const M4 = new Matrix4(), UP = new Vector3(0, 1, 0), ZERO = new Vector3(), AX = new Vector3(0.3, 0.8, 0.52).normalize();

/** 39. One orbit on the engine's clock: the story's normal run, so that the chart over it shows this very orbit. */
export const round: SceneDef = {
  id: "cd-round", revealS: D(39), posterS: 10, ground: ["arabian"],
  create: (s) => {
    const res = s.data.nominal, T = res.metrics.periodS, root = new Group(), space = new Group(), pts = orbitPoints(res, 8 * T, 9 * T, 480), track = new Track(pts.map((x) => x.p), (i) => (pts[i]!.shadow ? "#3f6a96" : "#e2f1ff"), 3), mask = occluder(0.999), down = new Waves("#a9dcff"); space.add(track.line, mask); root.add(space, down.mesh);
    const at = (t: number) => (4 + REACH[39](t)) * T, f0 = orbitFrame(res, at(0)), n = new Vector3().crossVectors(f0.r, f0.along).normalize(), view = n.clone().multiplyScalar(0.80).addScaledVector(f0.sun, 0.50).add(new Vector3(0, 0.22, 0)).normalize(), home = orbitFrame(res, 8.94 * T).up, q = new Vector3(), o = new Vector3(), pass = cues(39);
    return { root, update: (t, st) => {
      const f = orbitFrame(res, at(t)), out = seg(t, 0.6, pass(1) + 0.4), a = q.set(0.62, 0.34, 0.72).applyMatrix4(f.local).clone(), b = view.clone().applyAxisAngle(n, 0.008 * t).multiplyScalar(6.4 * R_EARTH).addScaledVector(f.r, -R_EARTH), p = between(a, b, out), metres = out === 0 ? 1 : p.length() / lerp(a.length(), 6.4, out), k = R_EARTH / metres, big = seg(out, 0.88, 1);
      zoomed(st, f, metres, space, 4.4); setGlobeAt(st, f0.up, 71); st.sky.ground = "arabian"; st.cam.pos.copy(p).divideScalar(metres); st.cam.look.set(0, 0, 0).lerp(q.copy(f.r).multiplyScalar(-k).addScaledVector(UP, lerp(-0.62, -0.55, st.tall) * k), seg(out, 0.78, 1)); st.camUp.copy(f.up).lerp(UP, out).normalize(); st.cam.fov = 30; st.keepAspect = lerp(1.3, 1.05, st.tall);
      const c = st.craft.state; c.visible = true; c.quaternion.copy(f.q); c.scale = 1 / metres + 2.0 * k * big; st.light.envIntensity += 1.5 * big; st.light.key.intensity *= 1 + 0.8 * big; st.light.rim.position.copy(st.cam.pos); st.light.rim.color.set("#dfeaff"); st.light.rim.intensity = 1.6 * big; st.light.extent = Math.max(0.28, 0.18 * c.scale); st.sky.stars = lerp(0.2, 0.5, out); track.set(0.95 * seg(out, 0.6, 1), 1); space.visible = out > 0.35;
      const on = seg(t, pass(3) - 0.2, pass(3, 0.2)) * (1 - seg(t, pass(3, 0.95), pass(4, 0.2))); o.copy(home).sub(f.r).multiplyScalar(k); down.set(1.2 * on, t, ZERO, o, st.cam.pos, { radius: Math.max(0.05, o.length() * 1.04), gap: 0.07, speed: 0.22, open: 0.6, front: 1.05 * clamp01((t - pass(3)) / 1.2), start: 0.12 });
    }, dispose: () => { track.dispose(); mask.geometry.dispose(); down.dispose(); } };
  },
};
