// Image-based light for the two settings of the presentation: a dark photographic studio (soft boxes) and low Earth
// orbit (a sunlit Earth filling one side of an otherwise black sky). Both are drawn in a small shader and prefiltered
// once; the key light (with shadows) is a directional light aimed by each scene.
import { BackSide, DirectionalLight, Euler, HemisphereLight, Mesh, PMREMGenerator, Quaternion, Scene, ShaderMaterial, SphereGeometry, Vector3, type Texture, type WebGLRenderer } from "three";

const VERT = /* glsl */ `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */ `
  varying vec3 vP; uniform float uOrbit;
  // Soft box: direction, half-size (tangent units), softness.
  float box(vec3 d, vec3 c, vec3 up, vec2 half_, float soft) {
    vec3 z = normalize(c), x = normalize(cross(up, z)), y = cross(z, x); float k = dot(d, z); if (k <= 0.0) return 0.0;
    vec2 p = abs(vec2(dot(d, x), dot(d, y)) / k) - half_;
    return (1.0 - smoothstep(-soft, soft, p.x)) * (1.0 - smoothstep(-soft, soft, p.y));
  }
  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
  void main() {
    vec3 d = normalize(vP), c;
    if (uOrbit > 0.5) {
      float a = acos(clamp(-d.y, -1.0, 1.0)), edge = 1.178;                         // Earth's angular radius from 500 km: 67.5 degrees
      float cl = smoothstep(0.42, 0.7, noise(d * 9.0) * 0.6 + noise(d * 23.0) * 0.4);
      vec3 earth = mix(vec3(0.05, 0.12, 0.28), vec3(0.75, 0.8, 0.86), cl * 0.75) + vec3(0.10, 0.22, 0.42) * smoothstep(0.6, edge, a);
      c = mix(vec3(0.002), earth * 1.5, 1.0 - smoothstep(edge - 0.03, edge + 0.02, a));
    } else {
      c = mix(vec3(0.010, 0.012, 0.017), vec3(0.035, 0.042, 0.056), smoothstep(-0.2, 1.0, d.y));
      c += vec3(1.0, 0.985, 0.96) * 2.7 * box(d, vec3(0.15, 1.0, 0.18), vec3(0, 0, 1), vec2(0.66, 0.20), 0.26);   // overhead strip
      c += vec3(0.86, 0.93, 1.0) * 3.0 * box(d, vec3(-1.0, 0.25, 0.35), vec3(0, 1, 0), vec2(0.13, 0.85), 0.12);  // left edge
      c += vec3(1.0, 0.97, 0.93) * 2.3 * box(d, vec3(1.0, 0.18, 0.55), vec3(0, 1, 0), vec2(0.20, 0.60), 0.20);   // right soft box
      c += vec3(0.80, 0.90, 1.0) * 3.4 * box(d, vec3(0.2, 0.35, -1.0), vec3(0, 1, 0), vec2(0.70, 0.08), 0.05);   // back rim
      c += vec3(0.80, 0.90, 1.0) * 1.15 * box(d, vec3(-0.55, 0.42, 1.0), vec3(0, 1, 0), vec2(0.34, 0.30), 0.34); // front, graded: gives the coverglass a gradient
      c += vec3(0.9, 0.95, 1.0) * 0.30 * box(d, vec3(0.35, 0.05, 1.0), vec3(0, 1, 0), vec2(0.8, 0.5), 0.4);      // wide, dim front fill
    }
    gl_FragColor = vec4(c, 1.0);
  }`;

export type Setting = "studio" | "orbit";

export class Lighting {
  readonly key = new DirectionalLight(0xffffff, 3);
  readonly rim = new DirectionalLight(0xffffff, 0);
  readonly fill = new HemisphereLight(0xffffff, 0x000000, 0);
  setting: Setting = "studio";
  envIntensity = 1;
  /** Direction towards the key light, the point it is aimed at, and the half-size of the shadowed volume (m). */
  readonly keyDir = new Vector3(0.5, 0.8, 0.4);
  readonly target = new Vector3();
  extent = 0.3;
  readonly nadir = new Vector3(0, -1, 0);
  private readonly maps: Record<Setting, Texture>;
  private readonly q = new Quaternion();
  private readonly e = new Euler();

  constructor(gl: WebGLRenderer, shadowSize: number) {
    const pm = new PMREMGenerator(gl), geo = new SphereGeometry(10, 48, 24);
    const bake = (orbit: number) => {
      const mat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: BackSide, uniforms: { uOrbit: { value: orbit } }, toneMapped: false });
      const s = new Scene(); s.add(new Mesh(geo, mat));
      const t = pm.fromScene(s, orbit ? 0.02 : 0.006).texture; mat.dispose();
      return t;
    };
    this.maps = { studio: bake(0), orbit: bake(1) };
    geo.dispose(); pm.dispose();
    const k = this.key;
    k.castShadow = true;
    k.shadow.mapSize.set(shadowSize, shadowSize);
    k.shadow.radius = 3;
  }

  reset() {
    this.setting = "studio"; this.envIntensity = 1; this.keyDir.set(0.5, 0.8, 0.4); this.target.set(0, 0, 0); this.extent = 0.3; this.nadir.set(0, -1, 0);
    this.key.intensity = 2.4; this.key.color.set("#fff6ea"); this.rim.intensity = 0; this.rim.color.set("#a9c8ff"); this.rim.position.set(-1, 0.5, -1); this.fill.intensity = 0;
  }

  /** Sunlight in orbit: the Sun as key light, Earthshine from below scaled by how much of the Earth there is lit. */
  orbit(sun: Vector3, up: Vector3, lit: number, strength = 3.6) {
    this.setting = "orbit";
    this.keyDir.copy(sun);
    this.nadir.copy(up).multiplyScalar(-1);
    this.key.color.set("#fff7ee");
    this.key.intensity = strength * lit;
    this.envIntensity = 0.02 + 1.15 * Math.max(0, Math.min(1, 0.12 + 1.05 * sun.dot(up)));
  }

  commit(scene: Scene) {
    scene.environment = this.maps[this.setting];
    scene.environmentIntensity = this.envIntensity;
    this.q.setFromUnitVectors(DOWN, this.nadir);
    scene.environmentRotation.copy(this.e.setFromQuaternion(this.q));
    const k = this.key, s = k.shadow, r = this.extent;
    k.position.copy(this.keyDir).normalize().multiplyScalar(r * 4).add(this.target);
    k.target.position.copy(this.target);
    k.target.updateMatrixWorld();
    const c = s.camera;
    if (c.right !== r) { c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = r * 1.5; c.far = r * 7; c.updateProjectionMatrix(); }
    s.bias = -0.00012; s.normalBias = r * 0.0028;
    s.autoUpdate = k.intensity > 0.02; // the light itself keeps casting: switching that would rebuild every material
  }

  add(scene: Scene) { scene.add(this.key, this.key.target, this.rim, this.fill); }
  dispose() { this.maps.studio.dispose(); this.maps.orbit.dispose(); this.key.dispose(); [this.key, this.key.target, this.rim, this.fill].forEach((o) => o.removeFromParent()); }
}
const DOWN = new Vector3(0, -1, 0);
