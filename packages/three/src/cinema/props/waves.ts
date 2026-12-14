// Radio wavefronts in section: arcs that leave a source at a constant speed and weaken with distance, drawn in the plane
// of the link. Spacing and speed are for the eye (the real ones are 0.69 m and the speed of light); the opening angle
// stands for the antenna's pattern. There is no beam: the energy spreads.
import { AdditiveBlending, Color, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type ColorRepresentation } from "three";

export class Waves {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly x = new Vector3(); private readonly y = new Vector3(); private readonly n = new Vector3();
  constructor(colour: ColorRepresentation) {
    this.mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false,
      uniforms: { k: { value: 0 }, s: { value: 0 }, gap: { value: 0.1 }, open: { value: 0.5 }, reach: { value: 1 }, start: { value: 0 }, c: { value: new Color(colour) } },
      vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec2 p; uniform float k, s, gap, open, reach, start; uniform vec3 c;
        void main() {
          float r = length(p); if (r > 1.0 || r < 1e-4) discard;
          float a = acos(clamp(p.y / r, -1.0, 1.0)), px = fwidth(r);
          float ph = mod(r - s, gap); ph = min(ph, gap - ph);
          float w = max(gap * 0.035, px * 1.1), line = exp(-ph * ph / (w * w)) * min(1.0, gap / (6.0 * px));
          float shape = exp(-pow(a / open, 4.0)), fade = smoothstep(start, start + 0.06, r) * pow(1.0 - r, 0.65) * smoothstep(reach, reach - 0.10, r);
          gl_FragColor = vec4(c * k * line * shape * fade, 1.0);
        }`,
    }));
    this.mesh.renderOrder = 7; this.mesh.frustumCulled = false;
  }
  /**
   * From `from` towards `to`, in the plane that turns most towards the camera. `radius`: how far the arcs reach;
   * `gap` and `open` (radians) as fractions of it; `front`: how far the first wavefront has come, 0–1.
   */
  set(k: number, t: number, from: Vector3, to: Vector3, eye: Vector3, o: { radius: number; gap: number; speed: number; open: number; front?: number; start?: number }) {
    const m = this.mesh, u = m.material.uniforms; m.visible = k > 0.004 && (o.front ?? 2) > 0;
    if (!m.visible) return;
    this.y.copy(to).sub(from).normalize(); this.n.copy(eye).sub(from); this.n.addScaledVector(this.y, -this.n.dot(this.y)).normalize(); this.x.crossVectors(this.y, this.n);
    m.matrixAutoUpdate = false; m.matrix.makeBasis(this.x, this.y, this.n).scale(this.n.setScalar(o.radius)).setPosition(from);
    u.k!.value = k; u.s!.value = t * o.speed; u.gap!.value = o.gap; u.open!.value = o.open; u.reach!.value = o.front ?? 2; u.start!.value = o.start ?? 0;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
