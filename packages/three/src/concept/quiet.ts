// Drawn signals, kept quiet. The engine's wavefronts and cable flows are made for a lecture slide, where they must be seen
// from the last row; in a film of real things they would look like neon. Here they are thin, pale and without glow.
import { ShaderMaterial, type Mesh, type Object3D } from "three";

const PALE = "vec3 cq = mix(c, vec3(dot(c, vec3(0.3333))), 0.45);";
const RULES: readonly (readonly [has: readonly string[], from: string, to: string])[] = [
  [["gap", "open", "reach"], "gl_FragColor = vec4(c * k * line * shape * fade, 1.0);", `${PALE} gl_FragColor = vec4(cq * k * 0.30 * line * shape * fade, 1.0);`],
  [["gap", "len", "head"], "gl_FragColor = vec4(c * (base + q) * e * k * on, 1.0);", `${PALE} gl_FragColor = vec4(cq * (base + q) * e * k * 0.42 * on, 1.0);`],
];
export function quiet(root: Object3D) {
  root.traverse((o) => {
    const m = (o as Mesh).material; if (!(m instanceof ShaderMaterial)) return;
    for (const [has, from, to] of RULES) if (has.every((k) => k in m.uniforms) && m.fragmentShader.includes(from)) { m.fragmentShader = m.fragmentShader.replace(from, to); m.needsUpdate = true; }
  });
}
