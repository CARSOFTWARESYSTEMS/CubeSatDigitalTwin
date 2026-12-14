// Temporal supersampling. Every frame is drawn at a sub-pixel offset; this pass puts the new samples into a picture of
// the full output size that is carried from frame to frame, following the motion of the camera, the spacecraft and the
// ground. Fine hardware detail stays steady and sharp, and the size of the drawn picture can change without being seen.
// Old samples are limited to the colours around the pixel in the new frame, so nothing leaves a ghost.
import { GLSL3, HalfFloatType, LinearFilter, Matrix3, Matrix4, RGBAFormat, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget, type Texture } from "three";
import { R_EARTH } from "@cubetwin/core";

/** Where everything was in one frame: what the next frame needs to find its pixels again. */
export class ViewState {
  /** World → clip, without the sub-pixel offset. */
  readonly vp = new Matrix4();
  readonly camera = new Matrix4();
  readonly body = new Matrix4();
  readonly bodyInv = new Matrix4();
  readonly origin = new Vector3();
  /** Camera, Earth radii from the Earth's centre. */
  readonly eye = new Vector3();
  readonly toEarth = new Matrix3();
  /** Extent of the spacecraft with its parts moved apart, body mm: half-width, half-width at the antenna, z from, z to. */
  readonly reach = new Vector4();
  metres = 1; sky = false; earth = false; near = 0.02; far = 60; p00 = 1; p11 = 1; p02 = 0; p12 = 0; distance = 1; t = -1; id = "";
  copy(o: ViewState) {
    this.vp.copy(o.vp); this.camera.copy(o.camera); this.body.copy(o.body); this.bodyInv.copy(o.bodyInv); this.origin.copy(o.origin); this.eye.copy(o.eye); this.toEarth.copy(o.toEarth); this.reach.copy(o.reach);
    this.metres = o.metres; this.sky = o.sky; this.earth = o.earth; this.near = o.near; this.far = o.far; this.p00 = o.p00; this.p11 = o.p11; this.p02 = o.p02; this.p12 = o.p12; this.distance = o.distance; this.t = o.t; this.id = o.id;
    return this;
  }
  /** A new shot: nothing of the previous frame can be reused. */
  cutFrom(o: ViewState): boolean {
    if (this.id !== o.id || this.sky !== o.sky || this.t < o.t || this.t - o.t > 0.25) return true;
    const a = this.camera.elements, b = o.camera.elements, move = Math.hypot(a[12]! - b[12]!, a[13]! - b[13]!, a[14]! - b[14]!), turn = a[8]! * b[8]! + a[9]! * b[9]! + a[10]! * b[10]!;
    return move > 0.3 * this.distance || turn < 0.95 || Math.abs(Math.log(this.metres / o.metres)) > 0.7;
  }
}

const FRAG = /* glsl */ `
  precision highp float; precision highp sampler2D;
  in vec2 vUv; out vec4 o;
  uniform sampler2D src, depthMap, hist;
  uniform vec2 inSize, outSize, shift; uniform float reset, exposure;
  uniform vec4 uProj, uPrevProjNF, uStatic, uReach; uniform mat4 uCam, uPrevVP, uBodyInv, uBodyMove; uniform mat3 uPrevView, uGlobe;
  uniform vec3 uEye, uPrevEye; uniform vec2 uPlanes; uniform float uEarth, uNear1; uniform mat4 uPrevProj;

  vec3 enc(vec3 c) { c = min(c, vec3(48.0)) * exposure; c /= 1.0 + max(c.r, max(c.g, c.b)); float t = c.r + c.b, y = 0.25 * t + 0.5 * c.g; return vec3(y, 0.5 * (c.r - c.b), 0.5 * c.g - 0.25 * t); }
  vec3 dec(vec3 y) { float t = y.x - y.z; vec3 c = max(vec3(t + y.y, y.x + y.z, t - y.y), 0.0); return c / (max(1.0 - max(c.r, max(c.g, c.b)), 1.0 / 400.0) * exposure); }

  // Lanczos (2 lobes) as a polynomial of the squared distance: keeps the contrast of single pixels.
  float lanczos(float q) { float a = 0.4 * q - 1.0, b = 0.25 * q - 1.0; return (1.5625 * a * a - 0.5625) * b * b; }

  // The same point in the previous frame, as a position in the picture.
  vec2 before(float z) {
    vec2 ndc = vUv * 2.0 - 1.0; vec3 v = vec3((ndc.x + uProj.z) / uProj.x, (ndc.y + uProj.w) / uProj.y, -1.0); vec4 c;
    if (z < 1.0) {
      float vz = uPlanes.x * uPlanes.y / ((uPlanes.y - uPlanes.x) * z - uPlanes.y);
      vec3 p = (uCam * vec4(v * -vz, 1.0)).xyz, b = (uBodyInv * vec4(p, 1.0)).xyz;
      float w = b.z > 160.0 && b.z < 182.0 ? uReach.y : uReach.x;
      bool craft = uNear1 > 0.5 || (max(abs(b.x), abs(b.y)) < w && b.z > uReach.z && b.z < uReach.w);
      p = craft ? (uBodyMove * vec4(p, 1.0)).xyz : p * uStatic.w + uStatic.xyz;
      c = uPrevVP * vec4(p, 1.0);
    } else {
      vec3 d = normalize(mat3(uCam) * v), q = d;
      if (uEarth > 0.5) {
        float b = dot(uEye, d); vec3 m = uEye - b * d; float h2 = dot(m, m);
        if (b < 0.0 && h2 < 1.06) { vec3 g = uEye + d * (h2 < 1.0 ? -b - sqrt(1.0 - h2) : -b); q = uGlobe * g - uPrevEye; }
      }
      c = uPrevProj * vec4(uPrevView * q, 1.0);
    }
    return c.w <= 0.0 ? vec2(-1.0) : c.xy / c.w * 0.5 + 0.5;
  }
  // Catmull-Rom filter in five reads.
  vec4 past(vec2 uv) {
    vec2 p = uv * outSize, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
    vec2 t0 = (c - 1.0) / outSize, t3 = (c + 2.0) / outSize, t12 = (c + w2 / w12) / outSize;
    vec4 a = texture(hist, vec2(t12.x, t0.y)), b = texture(hist, vec2(t0.x, t12.y)), m = texture(hist, t12), e = texture(hist, vec2(t3.x, t12.y)), g = texture(hist, vec2(t12.x, t3.y));
    float wa = w12.x * w0.y, wb = w0.x * w12.y, wm = w12.x * w12.y, we = w3.x * w12.y, wg = w12.x * w3.y;
    return vec4(max((a.rgb * wa + b.rgb * wb + m.rgb * wm + e.rgb * we + g.rgb * wg) / (wa + wb + wm + we + wg), 0.0), m.a);
  }

  void main() {
    vec2 pi = vUv * inSize, ratio = outSize / inSize; ivec2 ic = ivec2(pi), top = ivec2(inSize) - 1;
    vec3 sum = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), lo = vec3(1e5), hi = vec3(-1e5); float ws = 0.0, best = 0.0, z = 1.0;
    vec2 off = vec2(ic) + 0.5 - shift - pi, narrow = mix(vec2(1.0), ratio, 0.85);
    #define TAP(X, Y) { vec3 c = enc(texelFetch(src, clamp(ic + ivec2(X, Y), ivec2(0), top), 0).rgb); vec2 d = (off + vec2(X, Y)) * narrow; float q = min(dot(d, d), 4.0), w = lanczos(q); sum += c * w; ws += w; best = max(best, exp(-2.29 * q)); m1 += c; m2 += c * c; lo = min(lo, c); hi = max(hi, c); }
    TAP(-1, -1) TAP(0, -1) TAP(1, -1) TAP(-1, 0) TAP(0, 0) TAP(1, 0) TAP(-1, 1) TAP(0, 1) TAP(1, 1)
    #define NEAR(X, Y) z = min(z, texelFetch(depthMap, clamp(ic + ivec2(X, Y), ivec2(0), top), 0).r);
    NEAR(0, 0) NEAR(-1, -1) NEAR(1, -1) NEAR(-1, 1) NEAR(1, 1)
    vec3 now = clamp(sum / max(ws, 0.05), lo, hi);
    vec2 uv = before(z);
    float n = 0.0; vec3 c = now;
    if (reset < 0.5 && uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
      vec4 h = past(uv); vec3 old = enc(h.rgb); n = h.a;
      float move = length((uv - vUv) * outSize);
      vec3 mean = m1 / 9.0, dev = sqrt(max(m2 / 9.0 - mean * mean, 0.0)), room = (hi - lo) * 0.06 + 0.002, r = dev * mix(2.6, 1.25, smoothstep(0.05, 2.0, move)) + 0.002;
      vec3 a = max(lo - room, mean - r), b = min(hi + room, mean + r);
      // Pull the old colour towards the mean until it is inside the box.
      vec3 d = old - mean, e = max(abs(d) / max(max(b - mean, 1e-4) * step(0.0, d) + max(mean - a, 1e-4) * (1.0 - step(0.0, d)), 1e-4), 1.0); float s = max(e.x, max(e.y, e.z));
      old = mean + d / s;
      n = min(n, clamp((z < 1.0 ? 5.0 : 3.0) * ratio.x * ratio.x, z < 1.0 ? 6.0 : 3.5, 16.0) + 34.0 * exp(-22.0 * move)) * mix(1.0, 0.55, clamp(s - 1.0, 0.0, 1.0));
      float w = clamp(best, 0.02, 1.0);
      c = mix(old, now, w / (n + w)); n += w;
    } else n = best;
    o = vec4(dec(c), n);
  }`;

const VERT = /* glsl */ `out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Halton (2, 3), centred: the sub-pixel offsets of successive frames. */
export function offsetOf(i: number, out: Vector2, count = 24): Vector2 {
  const h = (n: number, b: number) => { let f = 1, r = 0; while (n > 0) { f /= b; r += f * (n % b); n = Math.floor(n / b); } return r; };
  const k = (i % count) + 1;
  return out.set(h(k, 2) - 0.5, h(k, 3) - 0.5);
}

export class Temporal {
  private a: WebGLRenderTarget | null = null;
  private b: WebGLRenderTarget | null = null;
  private readonly m4 = new Matrix4(); private readonly m3 = new Matrix3();
  readonly mat = new ShaderMaterial({
    glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: {
      src: { value: null }, depthMap: { value: null }, hist: { value: null }, inSize: { value: new Vector2() }, outSize: { value: new Vector2() }, shift: { value: new Vector2() }, reset: { value: 1 }, exposure: { value: 1 },
      uProj: { value: new Vector4() }, uStatic: { value: new Vector4() }, uReach: { value: new Vector4() }, uCam: { value: new Matrix4() }, uPrevVP: { value: new Matrix4() }, uPrevProj: { value: new Matrix4() }, uBodyInv: { value: new Matrix4() }, uBodyMove: { value: new Matrix4() },
      uPrevView: { value: new Matrix3() }, uGlobe: { value: new Matrix3() }, uEye: { value: new Vector3() }, uPrevEye: { value: new Vector3() }, uPlanes: { value: new Vector2() }, uEarth: { value: 0 }, uNear1: { value: 0 },
    },
  });

  resize(w: number, h: number) {
    if (this.a?.width === w && this.a.height === h) return;
    this.release();
    const rt = () => new WebGLRenderTarget(w, h, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    this.a = rt(); this.b = rt();
    this.mat.uniforms.reset!.value = 1; this.fresh = true;
  }
  private fresh = true;

  /** Sets the pass up for one frame and gives the target to draw into; `result` is its texture. */
  prepare(src: Texture, depth: Texture, inW: number, inH: number, shift: Vector2, exposure: number, cur: ViewState, prev: ViewState, cut: boolean): WebGLRenderTarget {
    const u = this.mat.uniforms, t = this.a!; this.a = this.b; this.b = t; // a: this frame, b: the last one
    u.src!.value = src; u.depthMap!.value = depth; u.hist!.value = this.b.texture;
    (u.inSize!.value as Vector2).set(inW, inH); (u.outSize!.value as Vector2).set(this.a!.width, this.a!.height); (u.shift!.value as Vector2).copy(shift);
    u.reset!.value = cut || this.fresh ? 1 : 0; u.exposure!.value = exposure; this.fresh = false;
    (u.uProj!.value as Vector4).set(cur.p00, cur.p11, cur.p02, cur.p12); (u.uPlanes!.value as Vector2).set(cur.near, cur.far);
    (u.uCam!.value as Matrix4).copy(cur.camera); (u.uPrevVP!.value as Matrix4).copy(prev.vp);
    const view = this.m4.copy(prev.camera).invert(); (u.uPrevView!.value as Matrix3).setFromMatrix4(view);
    (u.uPrevProj!.value as Matrix4).set(prev.p00, 0, prev.p02, 0, 0, prev.p11, prev.p12, 0, 0, 0, -1, -0.02, 0, 0, -1, 0);
    (u.uBodyInv!.value as Matrix4).copy(cur.bodyInv); (u.uBodyMove!.value as Matrix4).multiplyMatrices(prev.body, cur.bodyInv); (u.uReach!.value as Vector4).copy(cur.reach);
    (u.uEye!.value as Vector3).copy(cur.eye); (u.uPrevEye!.value as Vector3).copy(prev.eye); u.uEarth!.value = cur.sky && cur.earth ? 1 : 0;
    (u.uGlobe!.value as Matrix3).copy(prev.toEarth).transpose().multiply(this.m3.copy(cur.toEarth));
    // In orbit at true scale everything near the camera belongs to the spacecraft; from far away the rest is fixed to the Earth.
    const far = cur.sky && cur.metres > 1.001, k = R_EARTH / prev.metres;
    u.uNear1!.value = cur.sky && !far ? 1 : 0;
    const s = u.uStatic!.value as Vector4;
    if (far) s.set((cur.origin.x - prev.origin.x) * k, (cur.origin.y - prev.origin.y) * k, (cur.origin.z - prev.origin.z) * k, cur.metres / prev.metres); else s.set(0, 0, 0, 1);
    return this.a!;
  }
  get result(): Texture { return this.a!.texture; }
  private release() { this.a?.dispose(); this.b?.dispose(); this.a = this.b = null; this.fresh = true; }
  dispose() { this.release(); this.mat.dispose(); }
}
