// From one shot to the next: the last picture of the shot before stays and gives way. No blink to black, which on bright
// pictures would be seen as a flicker.
import { FramebufferTexture, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, type WebGLRenderer } from "three";

const SIZE = new Vector2();
export class Dissolve {
  private tex: FramebufferTexture | null = null;
  /** Which shot the kept picture belongs to. */
  private of = "";
  private readonly scene = new Scene();
  private readonly cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mat = new ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { map: { value: null }, k: { value: 0 } }, vertexShader: "varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: "varying vec2 u; uniform sampler2D map; uniform float k; void main() { gl_FragColor = vec4(texture2D(map, u).rgb, k); }" });
  private readonly quad = new Mesh(new PlaneGeometry(2, 2), this.mat);
  constructor() { this.quad.frustumCulled = false; this.scene.add(this.quad); }
  /** Keeps what is on the screen now. */
  keep(gl: WebGLRenderer, of: string) {
    gl.getDrawingBufferSize(SIZE); if (this.tex && (this.tex.image.width !== SIZE.x || this.tex.image.height !== SIZE.y)) { this.tex.dispose(); this.tex = null; }
    if (!this.tex) { this.tex = new FramebufferTexture(SIZE.x, SIZE.y); this.tex.minFilter = this.tex.magFilter = LinearFilter; this.tex.generateMipmaps = false; this.mat.uniforms.map!.value = this.tex; }
    gl.setRenderTarget(null); gl.copyFramebufferToTexture(this.tex); this.of = of;
  }
  /** Lays the kept picture over the new one; k: how much of it is left. */
  lay(gl: WebGLRenderer, of: string, k: number) {
    if (k <= 0 || this.of !== of || !this.tex) return;
    const auto = gl.autoClear; gl.autoClear = false; gl.setRenderTarget(null); this.mat.uniforms.k!.value = k; gl.render(this.scene, this.cam); gl.autoClear = auto;
  }
  drop() { this.of = ""; }
  dispose() { this.tex?.dispose(); this.mat.dispose(); this.quad.geometry.dispose(); }
}
