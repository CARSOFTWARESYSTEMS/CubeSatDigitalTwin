// The presentation's image pipeline: the scene is drawn once into a multisampled HDR target, the temporal pass builds the
// full-size picture from it (temporal.ts), bright highlights bloom through a short mip chain, and one pass applies a light
// sharpening, exposure, the ACES fit, vignette, the fade between slides and a half-step dither (no banding in the dark
// gradients). The canvas keeps one size for the whole presentation; only the size of the drawn picture adapts.
import { BufferAttribute, BufferGeometry, DepthTexture, HalfFloatType, LinearFilter, Mesh, OrthographicCamera, RGBAFormat, ShaderMaterial, UnsignedIntType, Vector2, WebGLRenderTarget, type PerspectiveCamera, type Scene, type Texture, type WebGLRenderer } from "three";
import { Temporal, type ViewState } from "./temporal";

const V = /* glsl */ `varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const DOWN = /* glsl */ `
  varying vec2 vUv; uniform sampler2D src; uniform vec2 px; uniform float uFirst;
  vec3 s(vec2 o) { vec3 c = min(texture2D(src, vUv + o * px).rgb, vec3(60.0)); return c; }
  float k(vec3 c) { return 1.0 / (1.0 + max(c.r, max(c.g, c.b))); }
  void main() {
    if (uFirst > 0.5) { // 4 x 4 pixels in four reads; single bright pixels count less, so the glow does not flicker
      vec3 a = s(vec2(-1, 1)), b = s(vec2(1, 1)), c = s(vec2(-1, -1)), d = s(vec2(1, -1)); float ka = k(a), kb = k(b), kc = k(c), kd = k(d); vec3 o = (a * ka + b * kb + c * kc + d * kd) / (ka + kb + kc + kd);
      gl_FragColor = vec4(o * smoothstep(0.9, 2.2, max(o.r, max(o.g, o.b))), 1.0); return;
    }
    vec3 a = s(vec2(-2, 2)), b = s(vec2(0, 2)), c = s(vec2(2, 2)), d = s(vec2(-2, 0)), e = s(vec2(0)), f = s(vec2(2, 0)), g = s(vec2(-2, -2)), h = s(vec2(0, -2)), i = s(vec2(2, -2));
    vec3 j = s(vec2(-1, 1)), l = s(vec2(1, 1)), m = s(vec2(-1, -1)), n = s(vec2(1, -1));
    vec3 g0 = (j + l + m + n) * 0.25, g1 = (a + b + d + e) * 0.25, g2 = (b + c + e + f) * 0.25, g3 = (d + e + g + h) * 0.25, g4 = (e + f + h + i) * 0.25;
    gl_FragColor = vec4(g0 * 0.5 + (g1 + g2 + g3 + g4) * 0.125, 1.0);
  }`;
const UP = /* glsl */ `
  varying vec2 vUv; uniform sampler2D src, low; uniform vec2 px; uniform float spread;
  void main() {
    vec2 p = px * 1.0; vec3 o = vec3(0.0);
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) o += texture2D(low, vUv + vec2(float(x), float(y)) * p).rgb * float((2 - abs(x)) * (2 - abs(y)));
    gl_FragColor = vec4(texture2D(src, vUv).rgb + o / 16.0 * spread, 1.0);
  }`;
const GRADE = /* glsl */ `
  varying vec2 vUv; uniform sampler2D src, glow; uniform float exposure, bloom, vignette, fade, saturation, sharpen; uniform vec2 size, full;
  vec3 aces(vec3 c) {
    const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
    const mat3 B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
    c = A * c; c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081); return clamp(B * c, 0.0, 1.0);
  }
  float n(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  vec3 soft(vec3 c) { c = max(c, 0.0) * exposure; return c / (1.0 + max(c.r, max(c.g, c.b))); }
  // Catmull-Rom filter in five reads: the built picture at the pixels of the screen. a: how much has been added up there.
  vec4 fine(vec2 uv) {
    vec2 p = uv * full, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
    vec2 t0 = (c - 1.0) / full, t3 = (c + 2.0) / full, t12 = (c + w2 / w12) / full; vec4 m = texture2D(src, t12);
    float wa = w12.x * w0.y, wb = w0.x * w12.y, wm = w12.x * w12.y, we = w3.x * w12.y, wg = w12.x * w3.y;
    return vec4((soft(texture2D(src, vec2(t12.x, t0.y)).rgb) * wa + soft(texture2D(src, vec2(t0.x, t12.y)).rgb) * wb + soft(m.rgb) * wm + soft(texture2D(src, vec2(t3.x, t12.y)).rgb) * we + soft(texture2D(src, vec2(t12.x, t3.y)).rgb) * wg) / (wa + wb + wm + we + wg), m.a);
  }
  // Contrast-adaptive sharpening against the four neighbours; it never goes beyond their range. A picture in motion has
  // fewer frames added up and is a little softer: it gets more.
  vec3 crisp() {
    vec2 p = 1.0 / full; vec4 x; if (full == size) { x = texture2D(src, vUv); x.rgb = soft(x.rgb); } else x = fine(vUv); vec3 m = x.rgb, a = soft(texture2D(src, vUv + vec2(p.x, 0.0)).rgb), b = soft(texture2D(src, vUv - vec2(p.x, 0.0)).rgb), c = soft(texture2D(src, vUv + vec2(0.0, p.y)).rgb), d = soft(texture2D(src, vUv - vec2(0.0, p.y)).rgb);
    vec3 lo = min(m, min(min(a, b), min(c, d))), hi = max(m, max(max(a, b), max(c, d)));
    // In motion an edge has few frames to become smooth: it is evened out along its own direction, never across it.
    vec3 gx = a - b, gy = c - d; vec2 g = vec2(dot(gx, vec3(0.3, 0.6, 0.1)), dot(gy, vec3(0.3, 0.6, 0.1))); float q = length(g), even = smoothstep(0.05, 0.22, q) * (1.0 - smoothstep(6.0, 18.0, x.a));
    if (even > 0.0) { vec2 t = vec2(-g.y, g.x) / q * p; m = mix(m, 0.3 * m + 0.21 * (soft(texture2D(src, vUv + t * 0.9).rgb) + soft(texture2D(src, vUv - t * 0.9).rgb)) + 0.14 * (soft(texture2D(src, vUv + t * 2.1).rgb) + soft(texture2D(src, vUv - t * 2.1).rgb)), 0.85 * even); }
    float k = sharpen * mix(1.6, 1.0, smoothstep(8.0, 30.0, x.a)) * (1.0 - smoothstep(0.10, 0.75, max(hi.r, max(hi.g, hi.b)) - min(lo.r, min(lo.g, lo.b))));
    m = clamp(m + (m - 0.25 * (a + b + c + d)) * k, lo, hi);
    return m / (max(1.0 - max(m.r, max(m.g, m.b)), 1.0 / 400.0) * exposure);
  }
  void main() {
    vec3 c = crisp() + texture2D(glow, vUv).rgb * bloom;
    vec2 q = (vUv - 0.5) * vec2(min(1.6, size.x / size.y), max(1.0, 0.9 * size.y / size.x)) / 1.6;
    c *= mix(1.0, smoothstep(0.95, 0.25, length(q)), vignette);
    c = aces(c * exposure);
    c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, saturation);
    c *= 1.0 - fade;
    c = mix(1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, c * 12.92, step(c, vec3(0.0031308)));
    float a = n(gl_FragCoord.xy), b = n(gl_FragCoord.yx + 17.0);
    gl_FragColor = vec4(c + (a + b - 1.0) / 255.0, 1.0);
  }`;

export interface Grade { exposure: number; bloom: number; vignette: number; fade: number; saturation: number }
export const DEFAULT_GRADE: Grade = { exposure: 1, bloom: 0.22, vignette: 0.45, fade: 0, saturation: 1.06 };

/** Steps of the glow: from a quarter of the picture's width down to a sixty-fourth. */
const LEVELS = 5;

export class Pipeline {
  readonly grade: Grade = { ...DEFAULT_GRADE };
  private main: WebGLRenderTarget | null = null;
  private down: WebGLRenderTarget[] = [];
  private up: WebGLRenderTarget[] = [];
  private readonly size = new Vector2();
  private readonly cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly tri = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  private readonly mat = {
    down: new ShaderMaterial({ vertexShader: V, fragmentShader: DOWN, uniforms: { src: { value: null }, px: { value: new Vector2() }, uFirst: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false }),
    up: new ShaderMaterial({ vertexShader: V, fragmentShader: UP, uniforms: { src: { value: null }, low: { value: null }, px: { value: new Vector2() }, spread: { value: 0.85 } }, depthTest: false, depthWrite: false, toneMapped: false }),
    grade: new ShaderMaterial({ vertexShader: V, fragmentShader: GRADE, uniforms: { src: { value: null }, glow: { value: null }, exposure: { value: 1 }, bloom: { value: 0 }, vignette: { value: 0 }, fade: { value: 0 }, saturation: { value: 1 }, sharpen: { value: 0.9 }, size: { value: new Vector2(1, 1) }, full: { value: new Vector2(1, 1) } }, depthTest: false, depthWrite: false, toneMapped: false }),
  };
  private readonly quad = new Mesh(this.tri, this.mat.down);

  private readonly temporal = new Temporal();
  /** Size of the picture that is built up from frame to frame, as a fraction of the canvas, and of the one drawn in each frame, as a fraction of that. */
  mid = 1;
  scale = 1;

  constructor(private readonly samples: number) { this.quad.frustumCulled = false; }

  private resize(cw: number, ch: number) {
    const w = Math.round(cw * this.mid), h = Math.round(ch * this.mid);
    if (this.size.x === w && this.size.y === h && this.down.length) return;
    this.release();
    this.size.set(w, h);
    this.temporal.resize(w, h);
    let x = w >> 1, y = h >> 1;
    for (let i = 0; i < LEVELS; i++) {
      x = Math.max(2, x >> 1); y = Math.max(2, y >> 1);
      const rt = () => new WebGLRenderTarget(x, y, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
      this.down.push(rt());
      if (i < LEVELS - 1) this.up.push(rt());
    }
  }

  /** The target of the scene for a canvas of w × h, at the current scale. */
  target(w: number, h: number): WebGLRenderTarget {
    const x = Math.max(16, Math.round(w * this.mid * this.scale)), y = Math.max(16, Math.round(h * this.mid * this.scale));
    if (this.main?.width === x && this.main.height === y) return this.main;
    this.main?.dispose();
    const depthTexture = new DepthTexture(x, y, UnsignedIntType);
    this.main = new WebGLRenderTarget(x, y, { type: HalfFloatType, format: RGBAFormat, samples: this.samples, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: true, stencilBuffer: false, depthTexture });
    this.main.texture.generateMipmaps = false;
    return this.main;
  }

  private pass(gl: WebGLRenderer, m: ShaderMaterial, to: WebGLRenderTarget | null) {
    this.quad.material = m;
    gl.setRenderTarget(to);
    gl.render(this.quad, this.cam);
  }

  /** Draws the scene only, without showing it: uploads geometry, textures and shaders ahead of use. */
  warm(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    const s = gl.getDrawingBufferSize(new Vector2()), keep = gl.getRenderTarget();
    gl.setRenderTarget(this.target(s.x, s.y)); gl.setClearColor(0x000000, 1); gl.render(scene, camera); gl.setRenderTarget(keep);
  }

  /** `shift`: the frame's sub-pixel offset in pixels of the drawn picture; cur and prev: this view and the last one shown. */
  render(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, shift: Vector2, cur: ViewState, prev: ViewState, cut: boolean, show = true) {
    const s = gl.getDrawingBufferSize(new Vector2());
    this.resize(s.x, s.y);
    const main = this.target(s.x, s.y), { down, up, grade } = this.mat, auto = gl.autoClear;
    gl.autoClear = true;
    gl.setRenderTarget(main);
    gl.setClearColor(0x000000, 1);
    gl.render(scene, camera);
    gl.autoClear = false;
    const full = this.temporal.prepare(main.texture, main.depthTexture!, main.width, main.height, shift, this.grade.exposure, cur, prev, cut);
    this.pass(gl, this.temporal.mat, full);
    if (this.grade.bloom > 0) {
      let src: Texture = full.texture, w = full.width, h = full.height;
      this.down.forEach((rt, i) => {
        down.uniforms.src!.value = src; (down.uniforms.px!.value as Vector2).set(1 / w, 1 / h); down.uniforms.uFirst!.value = i === 0 ? 1 : 0;
        this.pass(gl, down, rt);
        src = rt.texture; w = rt.width; h = rt.height;
      });
      for (let i = LEVELS - 2; i >= 0; i--) {
        const low = i === LEVELS - 2 ? this.down[LEVELS - 1]! : this.up[i + 1]!;
        up.uniforms.src!.value = this.down[i]!.texture; up.uniforms.low!.value = low.texture; (up.uniforms.px!.value as Vector2).set(1 / low.width, 1 / low.height);
        this.pass(gl, up, this.up[i]!);
      }
    }
    const u = grade.uniforms;
    u.src!.value = full.texture; u.glow!.value = this.up[0]!.texture; (u.size!.value as Vector2).copy(s); (u.full!.value as Vector2).set(full.width, full.height);
    for (const k of ["exposure", "bloom", "vignette", "fade", "saturation"] as const) u[k]!.value = this.grade[k];
    if (show) this.pass(gl, grade, null);
    gl.autoClear = auto;
  }

  /** Time of the temporal pass over the whole canvas, ms: the best of a few runs on an empty picture. */
  outputCost(gl: WebGLRenderer, view: ViewState): number {
    const out = gl.getDrawingBufferSize(new Vector2()), mid = this.mid; this.scale = 0.25; this.mid = 1; this.resize(out.x, out.y);
    const main = this.target(out.x, out.y); let best = 1e9;
    for (let i = 0; i < 6; i++) {
      const t0 = performance.now(), t = this.temporal.prepare(main.texture, main.depthTexture!, main.width, main.height, new Vector2(), 1, view, view, false);
      this.pass(gl, this.temporal.mat, t); gl.readRenderTargetPixels(t, 0, 0, 1, 1, this.px);
      if (i) best = Math.min(best, performance.now() - t0);
    }
    this.mid = mid; gl.setRenderTarget(null); this.quad.material = this.mat.grade; gl.compile(this.quad, this.cam); // the last pass is first needed on screen
    return best;
  }

  /** Waits until the GPU has finished everything drawn so far: the smallest bloom level depends on all of it. */
  finish(gl: WebGLRenderer) { const d = this.down[LEVELS - 1]; if (d) gl.readRenderTargetPixels(d, 0, 0, 1, 1, this.px); }
  private readonly px = new Uint16Array(4);

  private release() { [...this.down, ...this.up].forEach((r) => r.dispose()); this.down = []; this.up = []; }
  dispose() { this.release(); this.main?.dispose(); this.main = null; this.temporal.dispose(); this.tri.dispose(); Object.values(this.mat).forEach((m) => m.dispose()); }
}
