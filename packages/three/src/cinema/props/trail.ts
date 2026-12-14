// The path traced by one end of the spacecraft's long axis: a narrow ribbon that fades behind the moving end. It is
// built once from the same attitude function the spacecraft is drawn with.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, Vector3, type ColorRepresentation } from "three";

export class Trail {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  constructor(at: (t: number, out: Vector3) => Vector3, from: number, to: number, o: { width?: number; colour?: ColorRepresentation; step?: number } = {}) {
    const step = o.step ?? 1 / 90, n = Math.round((to - from) / step) + 1, pos = new Float32Array(n * 6), time = new Float32Array(n * 2), side = new Float32Array(n * 2), idx: number[] = [];
    const a = new Vector3(), b = new Vector3(), d = new Vector3(), last = new Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const t = from + i * step; at(t, a); at(Math.min(to, t + step), b);
      d.copy(b).sub(a).cross(a); if (d.lengthSq() > 1e-14) last.copy(d).normalize();
      for (const k of [0, 1]) { const s = k ? 1 : -1, j = i * 2 + k; pos.set([a.x + (last.x * s * (o.width ?? 0.0012)), a.y + (last.y * s * (o.width ?? 0.0012)), a.z + (last.z * s * (o.width ?? 0.0012))], j * 3); time[j] = t; side[j] = s; }
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(pos, 3)); g.setAttribute("time", new BufferAttribute(time, 1)); g.setAttribute("side", new BufferAttribute(side, 1)); g.setIndex(idx);
    this.mesh = new Mesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false,
      uniforms: { now: { value: 0 }, life: { value: 2.4 }, k: { value: 0 }, c: { value: new Color(o.colour ?? "#9fd6ff") } },
      vertexShader: "attribute float time; attribute float side; varying float a; varying float s; void main() { a = time; s = side; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying float a; varying float s; uniform float now, life, k; uniform vec3 c; void main() { float age = (now - a) / life; if (age < 0.0 || age > 1.0) discard; float w = 1.0 - s * s; gl_FragColor = vec4(c * k * w * (1.0 - age) * (1.0 - age), 1.0); }",
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  set(k: number, now: number, life = 2.4) { const u = this.mesh.material.uniforms; this.mesh.visible = k > 0.004; u.k!.value = k; u.now!.value = now; u.life!.value = life; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
