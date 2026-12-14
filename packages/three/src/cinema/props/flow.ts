// Energy or data moving along a real conductor: a sleeve just outside the cable, with soft pulses travelling from its
// first point to its last. The path is always the hardware registry's own route; a path that is not connected has no sleeve.
import { AdditiveBlending, CatmullRomCurve3, Color, CurvePath, LineCurve3, Group, Mesh, type Quaternion, ShaderMaterial, TubeGeometry, Vector3, type ColorRepresentation } from "three";

const V = `varying float u; varying vec3 n; varying vec3 v; void main() { u = uv.x; n = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); v = -p.xyz; gl_Position = projectionMatrix * p; }`;
const F = `varying float u; varying vec3 n; varying vec3 v; uniform vec3 c; uniform float k, s, len, gap, width, base, head;
  void main() {
    float x = u * len, ph = mod(x - s, gap); ph = min(ph, gap - ph);
    float q = exp(-ph * ph / (width * width));
    float e = 0.45 + 0.55 * pow(abs(dot(normalize(n), normalize(v))), 1.5);
    float on = smoothstep(head + 0.001, head - 0.04, u) * smoothstep(0.0, 0.02, u) * smoothstep(1.0, 0.98, u);
    gl_FragColor = vec4(c * (base + q) * e * k * on, 1.0);
  }`;

export interface FlowOptions { radius?: number; colour?: ColorRepresentation; gap?: number; width?: number; base?: number; speed?: number; /** Straight from point to point (light rays) instead of a smooth cable run. */ straight?: boolean }
/** Colours: warm for electrical power, ice blue for data, white for radio. */
export const POWER = "#ffb45e", DATA = "#7cc8f5", HEAT = "#ff7a45";

export class Flow {
  readonly mesh: Mesh<TubeGeometry, ShaderMaterial>;
  /** The same path, faint, through whatever stands in front of it. */
  private readonly through: Mesh<TubeGeometry, ShaderMaterial>;
  readonly length: number;
  speed: number;
  constructor(points: Vector3[], o: FlowOptions = {}) {
    const curve = o.straight ? new CurvePath<Vector3>() : new CatmullRomCurve3(points, false, "centripetal");
    if (curve instanceof CurvePath) for (let i = 1; i < points.length; i++) curve.add(new LineCurve3(points[i - 1]!, points[i]!));
    this.length = curve.getLength(); this.speed = o.speed ?? 60;
    const geo = new TubeGeometry(curve, Math.max(16, Math.min(400, Math.round(this.length / 1.2))), o.radius ?? 1.3, 10, false);
    this.mesh = new Mesh(geo, new ShaderMaterial({
      vertexShader: V, fragmentShader: F, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
      uniforms: { c: { value: new Color(o.colour ?? DATA) }, k: { value: 0 }, s: { value: 0 }, len: { value: this.length }, gap: { value: o.gap ?? 34 }, width: { value: o.width ?? 7 }, base: { value: o.base ?? 0.16 }, head: { value: 1.05 } },
    }));
    const faint = this.mesh.material.clone(); faint.depthTest = false; faint.uniforms = { ...this.mesh.material.uniforms, k: { value: 0 } };
    this.through = new Mesh(geo, faint); this.through.renderOrder = 6;
    this.mesh.add(this.through);
    this.mesh.renderOrder = 5; this.mesh.visible = false;
  }
  /** k: brightness (0 hides it); t: time; head: how much of the path has been reached, 0–1. `speed` may be negative. */
  set(k: number, t: number, head = 1.05, through = 0.16) {
    const u = this.mesh.material.uniforms;
    this.through.material.uniforms.k!.value = k * through; this.through.visible = through > 0;
    this.mesh.visible = k > 0.004 && head > 0.001; u.k!.value = k; u.s!.value = t * this.speed; u.head!.value = head;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.through.material.dispose(); }
}
/** Flows in the spacecraft's body frame (mm), following the craft. */
export class Flows {
  readonly group = new Group();
  readonly all = new Map<string, Flow>();
  add(id: string, points: Vector3[], o?: FlowOptions) { const f = new Flow(points, o); this.all.set(id, f); this.group.add(f.mesh); return f; }
  get(id: string) { return this.all.get(id)!; }
  /** Puts the flows on the spacecraft (its state for this frame, mm → m). */
  follow(c: { position: Vector3; quaternion: Quaternion; scale: number }) { this.group.position.copy(c.position); this.group.quaternion.copy(c.quaternion); this.group.scale.setScalar(0.001 * c.scale); }
  dispose() { this.all.forEach((f) => f.dispose()); }
}
