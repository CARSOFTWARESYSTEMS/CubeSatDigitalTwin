// 38. A ground station at dusk, before the first signal. The land and the sky are a rendered picture (plate.ts); the
// station in front of it is the cinema engine's own, and its antennas turn. Height and course of the moving star come from
// the engine's orbit, with the Sun a few degrees below the horizon: the ground is dark, the spacecraft still in sunlight.
// The pass is shown about thirty times faster than it is. The compass direction is chosen for the picture.
import { AdditiveBlending, BufferAttribute, BufferGeometry, CircleGeometry, DataTexture, EquirectangularReflectionMapping, FloatType, LinearFilter, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Points, RGBAFormat, ShaderMaterial, Vector3 } from "three";
import { orbitFrame } from "../../cinema/orbit";
import { GroundStation } from "../../cinema/props/station";
import { clamp01, lerp, lin, seg } from "../../cinema/timeline";
import { cues } from "../cues";
import type { PictureScene } from "../pictures";
import info from "../plates/station.json";
import { plate } from "./plate";

const M = 100, c38 = cues(38), SEEN = c38(1) - 0.5, END = c38(2) + 0.4;
const land = plate({
  id: "cd-listening", name: "station", info, posterS: c38(1, 0.9), revealS: END,
  cam: (t) => { const k = lin(t, 0, END); return { right: lerp(-0.5, 0.35, k), up: lerp(-0.1, 0.05, k), ahead: lerp(-0.3, 0.5, k), yaw: lerp(-1.2, 1.2, k), pitch: lerp(-0.5, 1.5, k), fov: 44, tallYaw: 9 }; },
  weather: () => ({ level: 0, waves: 0.12, water: [0.05, 0.06, 0.07], haze: 0.02, mist: 0.05, mistTop: 7, air: [0.46, 0.33, 0.25], glow: [0.6, 0.3, 0.12], wind: 0.3 }),
});

/** Light of the same evening for the metal: orange along the horizon where the Sun went down, blue above, dark below. */
function evening(az: number): DataTexture {
  const W = 64, H = 32, d = new Float32Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const el = ((j + 0.5) / H - 0.5) * Math.PI, a = ((i + 0.5) / W - 0.5) * 2 * Math.PI, near = Math.pow(0.5 + 0.5 * Math.cos(a - az), 3), low = Math.exp(-Math.max(0, el) * 7), k = el < 0 ? 0.05 : 1, o = (j * W + i) * 4;
    d[o] = k * (0.10 + low * (0.16 + 1.5 * near)); d[o + 1] = k * (0.15 + low * (0.13 + 0.62 * near)); d[o + 2] = k * (0.27 + low * (0.10 + 0.14 * near)); d[o + 3] = 1;
  }
  const t = new DataTexture(d, W, H, RGBAFormat, FloatType); t.mapping = EquirectangularReflectionMapping; t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t;
}

const DOT_V = "attribute float size; varying float b; uniform float uPx; void main() { b = size; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uPx * 2.2; }";
const DOT_F = "varying float b; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.85, 0.92, 1.0) * b * exp(-r * r * 3.0), 1.0); }";

export const listening: PictureScene = {
  ...land,
  create: (s) => {
    const base = land.create(s), root = base.root, res = s.data.nominal, T = res.metrics.periodS;
    let tc = T; while (orbitFrame(res, tc).up.dot(orbitFrame(res, tc).sun) > -0.034 && tc < 1.5 * T) tc += 4;
    const over = orbitFrame(res, tc), home = over.up.clone().applyAxisAngle(over.along, 0.034).normalize(), east = new Vector3(0, 1, 0).cross(home).normalize(), north = new Vector3().crossVectors(home, east);
    /** Azimuth (clockwise from north) and elevation of the spacecraft. */
    const where = (t: number) => { const v = orbitFrame(res, tc + lerp(-226, -96, lin(t, SEEN, END + 0.6))).r.clone().sub(home); return { az: Math.atan2(v.dot(east), v.dot(north)), el: Math.asin(v.dot(home) / v.length()) }; };
    const F = info.forward, view = Math.atan2(F[0]!, F[1]!), turn = view - 0.36 - where(END).az, way = (az: number, el: number, out: Vector3) => out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    const station = new GroundStation(), g = station.group, sky = evening(Math.atan2(-F[1]!, F[0]!) - 0.42); g.position.set((info.stand[0]! - info.eye[0]! + 1.9 * info.right[0]!) / M, -1.5 / M, -(info.stand[1]! - info.eye[1]! + 1.9 * info.right[1]!) / M); g.scale.setScalar(1 / M); root.add(g);
    g.traverse((o) => { const m = o as Mesh; if (!m.isMesh) return; if (m.geometry instanceof CircleGeometry) m.visible = false; if (m.material instanceof MeshStandardMaterial) { m.material.envMap = sky; m.material.envMapIntensity = 1.5; } });
    const star = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, uniforms: { k: { value: 0 } }, vertexShader: "varying vec2 p; void main() { p = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec2 p; uniform float k; void main() { float r = length(p); if (r > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 0.96, 0.88) * k * (exp(-r * r * 170.0) * 2.4 + 0.035 * exp(-r * 6.0) * (1.0 - r)), 1.0); }" }));
    star.renderOrder = 900; root.add(star);
    // The few stars that show before the sky is dark.
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, n = 46, at = new Float32Array(n * 3), size = new Float32Array(n), v = new Vector3();
    for (let i = 0; i < n; i++) { const el = 0.22 + 0.75 * rnd(); way(view + (rnd() - 0.5) * 2, el, v).multiplyScalar(400).toArray(at, i * 3); size[i] = (0.05 + 0.35 * rnd() ** 4) * clamp01((el - 0.1) * 2); }
    const pg = new BufferGeometry(); pg.setAttribute("position", new BufferAttribute(at, 3)); pg.setAttribute("size", new BufferAttribute(size, 1));
    const pm = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, uniforms: { uPx: { value: 1 } }, vertexShader: DOT_V, fragmentShader: DOT_F }), dots = new Points(pg, pm); dots.frustumCulled = false; dots.renderOrder = 890; root.add(dots);
    dots.onBeforeRender = (r) => { const to = r.getRenderTarget(); pm.uniforms.uPx!.value = (to ? to.height : r.domElement.height) / Math.max(1, r.domElement.clientHeight); };
    const dir = new Vector3(), aim = new Vector3(), look = new Matrix4();
    return {
      root,
      update: (t, st) => {
        base.update(t, st);
        const p = where(t), first = where(SEEN), on = seg(t, 0.4, SEEN + 0.2); way(p.az + turn, p.el, dir);
        // The station knows from the prediction where the spacecraft will rise; it turns there and waits.
        way(lerp(first.az + turn + 1.5, p.az + turn, on), lerp(0.05, p.el, on), aim); station.aim(aim); station.wave(0, t, true);
        star.position.copy(dir).multiplyScalar(300).add(st.cam.pos); star.quaternion.setFromRotationMatrix(look.lookAt(st.cam.pos, star.position, st.camUp)); star.scale.setScalar(300 * 0.055); star.material.uniforms.k!.value = 1.5 * seg(t, SEEN, SEEN + 1.4);
        // What is left of the evening light, from the left behind the station.
        st.light.keyDir.copy(way(view - 0.42, 0.10, dir)); st.light.key.color.set("#ff9a5c"); st.light.key.intensity = 0.9; st.light.target.copy(g.position); st.light.extent = 0.05; st.light.rim.intensity = 0;
      },
      dispose: () => { base.dispose?.(); station.dispose(); sky.dispose(); star.geometry.dispose(); star.material.dispose(); pg.dispose(); pm.dispose(); },
    };
  },
};
