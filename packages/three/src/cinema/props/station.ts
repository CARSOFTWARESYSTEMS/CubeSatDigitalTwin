// A generic amateur-class UHF ground station: two crossed Yagi arrays on an azimuth–elevation rotator, a mast and its
// cabinet. Element lengths and spacings follow the usual fractions of the wavelength for a Yagi at the reference
// mission's 437 MHz (λ = 0.69 m); it is representative, not a product and not a real site.
import { AdditiveBlending, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, ShaderMaterial, Vector3, type Material } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DATA, POWER } from "./flow";

export const WAVELENGTH_M = 299792458 / 437e6;
const L = WAVELENGTH_M;
/** Distance along the boom and length of each element: reflector, driven element, directors. */
const ELEMENTS: readonly [number, number][] = [[0, 0.495 * L], [0.2 * L, 0.473 * L], ...Array.from({ length: 10 }, (_, i) => [0.2 * L + (0.075 + 0.32 * i + 0.1) * L, (0.448 - 0.004 * i) * L] as [number, number])];
const BOOM = ELEMENTS.at(-1)![0] + 0.12;
export const HUB_M = 2.55;

export class GroundStation {
  readonly group = new Group();
  private readonly az = new Group();
  private readonly el = new Group();
  private readonly glow: ShaderMaterial;
  private readonly own: (BufferGeometry | Material)[] = [];
  constructor() {
    const keep = <T extends BufferGeometry | Material>(x: T) => { this.own.push(x); return x; };
    const metal = keep(new MeshStandardMaterial({ color: "#aab3bd", metalness: 0.95, roughness: 0.34 })), dark = keep(new MeshStandardMaterial({ color: "#20262e", metalness: 0.25, roughness: 0.55 })), pad = keep(new MeshStandardMaterial({ color: "#3d434a", metalness: 0, roughness: 0.95 })), white = keep(new MeshStandardMaterial({ color: "#c9d1d8", metalness: 0.1, roughness: 0.5 }));
    const cyl = keep(new CylinderGeometry(0.5, 0.5, 1, 20));
    const mesh = (g: BufferGeometry, m: Material, p: [number, number, number], s: [number, number, number] = [1, 1, 1], to: Group = this.group) => { const o = new Mesh(g, m); o.position.set(...p); o.scale.set(...s); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    const box = (w: number, h: number, d: number, r = 0.012) => keep(new RoundedBoxGeometry(w, h, d, 3, r));
    // Ground: a wide dark field that fades into the planet, and a concrete pad.
    const field = keep(new MeshStandardMaterial({ color: "#1a2118", roughness: 1, metalness: 0, transparent: true }));
    field.onBeforeCompile = (s) => {
      s.vertexShader = `varying vec2 vG;\n${s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vG = position.xy;")}`;
      s.fragmentShader = `varying vec2 vG; float gh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(gh(i), gh(i+vec2(1,0)), f.x), mix(gh(i+vec2(0,1)), gh(i+vec2(1,1)), f.x), f.y); }\n${s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n { float r = length(vG); float n = gn(vG * 0.35) * 0.5 + gn(vG * 2.2) * 0.3 + gn(vG * 11.0) * 0.2 * exp(-r * 0.05); diffuseColor.rgb *= 0.55 + 0.9 * n; diffuseColor.a *= 1.0 - smoothstep(90.0, 300.0, r); }")}`;
    };
    const ground = mesh(keep(new CircleGeometry(320, 96)), field, [0, 0, 0]); ground.rotation.x = -Math.PI / 2; ground.castShadow = false;
    mesh(box(1.9, 0.16, 1.9, 0.02), pad, [0, 0.06, 0]);
    // Mast, guy-free base plate with bolts, rotator.
    mesh(box(0.42, 0.03, 0.42), metal, [0, 0.155, 0]);
    mesh(cyl, metal, [0, 1.25, 0], [0.115, 2.2, 0.115]);
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * (Math.PI / 2); mesh(cyl, dark, [0.17 * Math.cos(a), 0.185, 0.17 * Math.sin(a)], [0.035, 0.05, 0.035]); const g = mesh(box(0.012, 0.26, 0.10, 0.004), metal, [0.10 * Math.cos(a), 0.29, 0.10 * Math.sin(a)]); g.rotation.y = -a + Math.PI / 2; }
    mesh(box(0.24, 0.30, 0.22), dark, [0, 2.28, 0]);
    this.az.position.y = HUB_M; this.group.add(this.az); this.az.add(this.el);
    mesh(box(0.20, 0.18, 0.26), dark, [0, 0, 0], [1, 1, 1], this.az);
    const cross = mesh(cyl, metal, [0, 0, 0], [0.055, 2.1, 0.055], this.el); cross.rotation.z = Math.PI / 2;
    // Cabinet and cable.
    mesh(box(0.62, 0.95, 0.42, 0.03), white, [-1.35, 0.50, -0.35]); mesh(box(0.54, 0.82, 0.012, 0.004), dark, [-1.35, 0.50, -0.135]);
    const run = mesh(cyl, dark, [-0.62, 0.15, -0.16], [0.028, 1.15, 0.028]); run.rotation.z = Math.PI / 2;
    // The two arrays; the elements are crossed (circular polarisation).
    const ms: Matrix4[] = [], along: number[] = [], m = new Matrix4(), q = new Quaternion(), Z = new Vector3(0, 0, 1), X = new Vector3(1, 0, 0);
    for (const x of [-0.92, 0.92]) {
      const boom = mesh(cyl, metal, [x, 0, BOOM / 2 - 0.55], [0.03, BOOM + 0.1, 0.03], this.el); boom.rotation.x = Math.PI / 2;
      mesh(box(0.07, 0.07, 0.10, 0.008), dark, [x, 0, 0], [1, 1, 1], this.el);
      for (const [z, len] of ELEMENTS) for (const turn of [Math.PI / 4, -Math.PI / 4]) {
        q.setFromAxisAngle(Z, turn); m.compose(new Vector3(x, 0, z - 0.55 + (turn > 0 ? 0 : 0.03)), q, new Vector3(0.009, len, 0.009)); ms.push(m.clone()); along.push(z);
      }
      mesh(box(0.05, 0.05, 0.07, 0.006), dark, [x, 0, ELEMENTS[1]![0] - 0.55], [1, 1, 1], this.el);
    }
    const el = new InstancedMesh(cyl, metal, ms.length); ms.forEach((x, i) => el.setMatrixAt(i, x)); el.castShadow = true; el.frustumCulled = false; this.el.add(el);
    // Current on the elements as the wave runs along the array (half-wave distribution on each element).
    const sleeve = keep(new CylinderGeometry(0.5, 0.5, 1, 12, 24, true)); sleeve.setAttribute("along", new InstancedBufferAttribute(new Float32Array(along), 1));
    this.glow = keep(new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false,
      uniforms: { k: { value: 0 }, s: { value: 0 }, c: { value: new Color(DATA) }, lambda: { value: L } },
      vertexShader: "attribute float along; varying float y; varying float a; void main() { y = position.y; a = along; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying float y; varying float a; uniform float k, s, lambda; uniform vec3 c; void main() { float w = 0.5 + 0.5 * cos(6.2831853 * (a - s) / (lambda * 2.0)); gl_FragColor = vec4(c * k * cos(3.14159 * y) * (0.10 + 1.5 * w * w * w), 1.0); }",
    }));
    const gm = new InstancedMesh(sleeve, this.glow, ms.length), p = new Vector3(), sc = new Vector3(); ms.forEach((x, i) => { x.decompose(p, q, sc); gm.setMatrixAt(i, m.compose(p, q, sc.set(0.022, sc.y * 1.01, 0.022))); }); gm.frustumCulled = false; gm.renderOrder = 5; this.el.add(gm);
    void X;
  }
  /** Points the arrays along a direction given in the local frame (x east, y up, z south). */
  aim(d: Vector3) { this.az.rotation.y = Math.atan2(d.x, d.z); this.el.rotation.x = -Math.asin(Math.max(-1, Math.min(1, d.y / d.length()))); }
  /** k: brightness; t: time; receive: the wave arrives from the far end, otherwise it leaves. */
  wave(k: number, t: number, receive: boolean) { const u = this.glow.uniforms; u.k!.value = k; u.s!.value = (receive ? -1 : 1) * t * 1.5; (u.c!.value as Color).set(receive ? DATA : POWER); }
  dispose() { this.own.forEach((x) => x.dispose()); }
}
