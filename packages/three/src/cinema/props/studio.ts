// The studio: a midnight-blue backdrop and a dark floor that takes the key light's shadow. Both fade, so a scene can
// move between the studio and space.
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial, CircleGeometry, ShaderMaterial, Vector2, type Scene } from "three";
import { steadyShadows } from "../shadow";

export class Studio {
  /** 0: black. */
  backdrop = 0;
  /** Screen position (−1…1) of the brighter area. */
  readonly centre = new Vector2(0, 0.1);
  floor = 0;
  floorY = 0;
  floorSize = 4;
  private readonly back: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly ground: Mesh<CircleGeometry, MeshLambertMaterial>;
  private readonly fade = { value: 0 };

  constructor() {
    const tri = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.back = new Mesh(tri, new ShaderMaterial({
      uniforms: { k: { value: 0 }, c: { value: this.centre }, aspect: { value: 1.78 } }, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `varying vec2 p; uniform float k, aspect; uniform vec2 c;
        void main() { vec2 d = (p - c) * vec2(max(1.0, aspect), max(1.0, 1.0 / aspect)) * vec2(0.62, 1.0); float r = length(d);
          vec3 col = mix(vec3(0.0195, 0.0345, 0.0660), vec3(0.0016, 0.0026, 0.0052), smoothstep(0.0, 1.35, r)); gl_FragColor = vec4(col * k, 1.0); }`,
    }));
    this.back.renderOrder = -1002; this.back.frustumCulled = false;
    const m = new MeshLambertMaterial({ color: new Color("#1b2738"), transparent: true });
    m.onBeforeCompile = (s) => {
      s.uniforms.uFade = this.fade;
      s.vertexShader = `varying vec2 vR;\n${s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vR = position.xy;")}`;
      s.fragmentShader = `varying vec2 vR; uniform float uFade;\n${steadyShadows(s.fragmentShader).replace("#include <opaque_fragment>", "#include <opaque_fragment>\n { float r = length(vR); gl_FragColor.a *= uFade * (1.0 - smoothstep(0.08, 0.95, r)); }")}`;
    };
    this.ground = new Mesh(new CircleGeometry(1, 96), m);
    this.ground.rotation.x = -Math.PI / 2; this.ground.receiveShadow = true; this.ground.renderOrder = -10; m.depthWrite = false;
  }
  reset() { this.backdrop = 0; this.centre.set(0, 0.1); this.floor = 0; this.floorY = 0; this.floorSize = 4; }
  commit(aspect: number) {
    this.back.visible = this.backdrop > 0.001; this.back.material.uniforms.k!.value = this.backdrop; this.back.material.uniforms.aspect!.value = aspect;
    this.ground.visible = this.floor > 0.001; this.fade.value = this.floor; this.ground.position.y = this.floorY; this.ground.scale.setScalar(this.floorSize);
  }
  add(scene: Scene) { scene.add(this.back, this.ground); }
  dispose() { for (const m of [this.back, this.ground]) { m.geometry.dispose(); (m.material as ShaderMaterial).dispose(); m.removeFromParent(); } }
}
