// Out of the cloud and up to the height of an orbit: the Earth's real imagery under the cinema engine's atmosphere. The
// height is drawn on a logarithmic scale, from 70 km to the reference orbit's 500 km.
import { BackSide, Color, Group, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from "three";
import { R_EARTH } from "@cubetwin/core";
import { setGlobe } from "../../cinema/orbit";
import type { SceneDef } from "../../cinema/stage";
import { lerp, seg } from "../../cinema/timeline";

export const ascent = (o: { id: string; posterS: number; revealS: number }): SceneDef => ({
  ...o, ground: ["india"],
  create: () => {
    const root = new Group(), geo = new SphereGeometry(1, 24, 16), m = new ShaderMaterial({ side: BackSide, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { k: { value: 0 }, r: { value: 0 }, c: { value: new Color("#aab4bd") } },
      vertexShader: "varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = vec4(p.xy, -0.999 * p.w, p.w); }",
      fragmentShader: `varying vec3 d; uniform float k, r; uniform vec3 c; float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() { vec3 e = normalize(d); vec2 p = e.xz * 3.2 / (abs(e.y) + 0.42) + vec2(0.0, r); float a = 0.5 * n(p) + 0.28 * n(p * 2.1 + 3.1) + 0.15 * n(p * 4.3 + 7.7); gl_FragColor = vec4(c * (0.86 + 0.26 * a), smoothstep(0.0, 1.0, k * 1.9 - 0.9 * a)); }` }), veil = new Mesh(geo, m);
    veil.frustumCulled = false; veil.renderOrder = 1100; root.add(veil);
    const up = new Vector3(0, 1, 0), north = new Vector3(0, 0, -1);
    return {
      root,
      update: (t, st) => {
        const k = seg(t, -1.5, 9), h = 70000 * Math.exp(Math.log(500000 / 70000) * k), a = (lerp(-46, -17, k) * Math.PI) / 180;
        st.sky.on = true; st.sky.metresPerUnit = 1000; st.sky.origin.copy(up).multiplyScalar(1 + h / R_EARTH); setGlobe(st, up, north, 76.5, 11.5 - 0.10 * t); st.sky.ground = "india"; st.sky.sun.set(-0.42, 0.62, 0.40); st.sky.stars = 0.10 * k; st.sky.sunDisc = 0;
        st.cam.pos.set(0, 0, 0); st.cam.look.set(0.12, Math.sin(a), -Math.cos(a)); st.cam.fov = lerp(48, 40, k); st.near = 0.05; st.far = 100; st.keepAspect = 1.2; st.craft.state.visible = false;
        m.uniforms.k!.value = 1 - seg(t, 0.1, 2.2); m.uniforms.r!.value = -0.5 * t; veil.visible = t < 2.3; st.light.key.intensity = 0;
      },
      dispose: () => { geo.dispose(); m.dispose(); },
    };
  },
});
