// Earth, atmosphere, Sun and stars for the presentation. The globe is ray-traced per pixel on one full-screen
// triangle (no tessellation, no depth buffer), so the limb stays smooth at any size and the spacecraft keeps a tight
// near/far range of its own. Earth's size, its distance and the Sun's direction come from the engine; the surface is
// NASA imagery (VIIRS, Black Marble; see THIRD_PARTY_NOTICES.md). The atmosphere is a single-scattering integral
// (Rayleigh, Mie, ozone) with a Chapman-function approximation for the light path. Its coefficients are the usual
// sea-level values; it is a picture, not a radiometric model. The orientation of the globe is illustrative.
import {
  BufferAttribute, BufferGeometry, CustomBlending, Data3DTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix3, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, Points, Quaternion, RedFormat, RepeatWrapping, ShaderMaterial, SRGBColorSpace, WebGLRenderTarget,
  TextureLoader, Vector3, Vector4, AdditiveBlending, Texture, type Group, type PerspectiveCamera, type WebGLRenderer,
} from "three";
import { R_EARTH } from "@cubetwin/core";
import type { ViewState } from "./temporal";
import { seeded } from "./timeline";

/** `ground`: address of a close-up from GROUND. */
export interface CinemaEarth { day: string; night: string; region: string; regionNight: string; ground: (id: GroundId) => string }
/** Extent of the detailed region image: west, south, degrees across (scripts/build-presentation-earth.py). */
const REGION = [50, -5, 45] as const;
/** Close-ups of the ground below each orbital shot, about 0.45 km per pixel: west, south, east, north (the same script). */
export const GROUND = {
  siberia: [66, 50, 90, 69], steppe: [61, 43, 94, 60], mongolia: [92, 43, 106, 56], india: [63, 1, 83, 20],
  arabian: [57, 2, 70, 15], southern: [55, -52, 77, -33], mediterranean: [9, 33, 35, 50], atlantic: [-49, 32, -33, 43],
} as const;
export type GroundId = keyof typeof GROUND;

/** Exposure of the moving ground, in frames, once it crosses many pixels per frame. Slower ground is drawn sharp. */
const SHUTTER = 0.14;

const VERT = /* glsl */ `
  uniform mat4 uProj; uniform mat3 uRot;
  varying vec3 vDir; varying vec2 vP;
  void main() {
    vec2 p = position.xy; vP = p;
    vDir = uRot * vec3((p.x + uProj[2][0]) / uProj[0][0], (p.y + uProj[2][1]) / uProj[1][1], -1.0);
    gl_Position = vec4(p, 1.0, 1.0);                        // at the far plane
  }`;

/** The air: Rayleigh and Mie scattering and ozone, at the usual sea-level values. */
const AIR = /* glsl */ `
  const float RT = 1.0149;                                  // top of the atmosphere, 95 km
  const float HR = 0.0012557, HM = 0.00018835;              // scale heights 8.0 and 1.2 km, Earth radii
  const vec3 BR = vec3(36.96, 86.38, 210.9);                // Rayleigh, 1/Earth radius
  const float BM = 25.46, BMX = 28.3;                       // Mie scattering and extinction
  const vec3 BO = vec3(4.14, 11.98, 0.54);                  // ozone absorption
  const vec2 SUN_A = vec2(255.0 / 256.0, 47.0 / 48.0), SUN_B = vec2(0.5 / 256.0, 0.5 / 48.0);`;

/** Fills the table of sunlight against height (up) and Sun elevation (across, finest at the horizon). */
const SUN_FRAG = /* glsl */ `
  varying vec2 vP; uniform vec3 uSun;
${AIR}
  // Schueler's approximation of the Chapman grazing-incidence function: optical depth to space over the scale height.
  float chapman(float r, float H, float mu) {
    float X = 1.0 / H, h = (r - 1.0) / H, c = sqrt(X + h);
    if (mu >= 0.0) return c / (c * mu + 1.0) * exp(-h);
    float x0 = sqrt(max(0.0, 1.0 - mu * mu)) * (X + h);
    if (x0 < X) return 1e4;                                 // the path enters the Earth: shadow
    return 2.0 * sqrt(x0) * exp(X - x0) - c / (1.0 - c * mu) * exp(-h);
  }
  vec3 sunlight(float r, float mu) {
    float edge = r * sqrt(max(0.0, 1.0 - mu * mu));
    float vis = mu >= 0.0 ? 1.0 : smoothstep(0.9985, 1.0015, edge);
    if (vis <= 0.0) return vec3(0.0);
    r = max(r, 1.0);
    float cr = min(chapman(r, HR, mu), 400.0), cm = min(chapman(r, HM, mu), 400.0);
    vec3 tau = BR * HR * cr + BMX * HM * cm + BO * 0.0024 * min(6.0, 1.0 / max(0.12, abs(mu) + 0.06)) * smoothstep(1.006, 1.0, r - 0.002);
    return vis * exp(-tau);
  }
  void main() {
    vec2 g = ((vP * 0.5 + 0.5) - SUN_B) / SUN_A; float r = 1.0 + 0.0149 * g.y * g.y, u = g.x;
    float x = u < 0.125 ? -0.07 * pow(1.0 - u / 0.125, 2.0) : 1.2 * pow((u - 0.125) / 0.875, 2.0);
    gl_FragColor = vec4(sunlight(r, clamp(x - sqrt(max(0.0, 1.0 - 1.0 / (r * r))), -1.0, 1.0)), 1.0);
  }`;

const FRAG = /* glsl */ `
  #define PI 3.14159265359
  uniform sampler2D dayMap, nightMap, regMap, regNight, sunMap, closeMap; uniform highp sampler3D grain;
  uniform vec3 uCam, uSun; uniform mat3 uToEarth; uniform vec3 uRegion; uniform vec4 uClose; uniform float uCloseOn;
  uniform float uHas, uSunDisc, uEarthOn, uLight, uNight, uSkyFill, uShutter, uTick, uFine;
  uniform vec3 uCam0; uniform mat3 uRot0; uniform vec4 uRay0; varying vec2 vP;                  // the previous frame's camera
  varying vec3 vDir;

${AIR}
  vec2 sphere(vec3 o, vec3 d, float r) {
    float b = dot(o, d); vec3 q = o - b * d; float h = r * r - dot(q, q);
    if (h < 0.0) return vec2(1e9, -1e9);
    h = sqrt(h); return vec2(-b - h, -b + h);
  }
  // Sunlight that reaches a height and Sun elevation, from the table filled once by SUN_FRAG.
  vec3 sunlight(vec3 p) {
    float r = length(p), mu = dot(p, uSun) / r, x = mu + sqrt(max(0.0, 1.0 - 1.0 / max(1.0, r * r)));
    return texture2D(sunMap, vec2(x < 0.0 ? 0.125 * (1.0 - sqrt(min(1.0, -x / 0.07))) : 0.125 + 0.875 * sqrt(min(1.0, x / 1.2)), sqrt(clamp((r - 1.0) / 0.0149, 0.0, 1.0))) * SUN_A + SUN_B).rgb;
  }
  float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

  float noise3(vec3 p) { vec3 i = floor(p), f = fract(p); return texture(grain, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 32.0).r; }
  float fbm(vec3 p) { return 0.64 * noise3(p) + 0.36 * noise3(p * 2.03 + 7.1); }

  vec2 uvOf(vec3 e) { return vec2(atan(e.y, e.x) / (2.0 * PI) + 0.5, asin(clamp(e.z, -1.0, 1.0)) / PI + 0.5); }
  // The footprint of a pixel on the map, with the distance the ground travels while the shutter is open: the two axes of
  // the ellipse that covers both. Fast ground is blurred along its path instead of flickering.
  void sweep(inout vec2 dx, inout vec2 dy, vec2 m) {
    float a = dx.x * dx.x + dy.x * dy.x + m.x * m.x, b = dx.x * dx.y + dy.x * dy.y + m.x * m.y, c = dx.y * dx.y + dy.y * dy.y + m.y * m.y;
    float h = 0.5 * (a + c), q = sqrt(max(0.25 * (a - c) * (a - c) + b * b, 0.0)), l1 = h + q, l2 = max(h - q, 0.0);
    vec2 v = abs(b) > 1e-20 ? normalize(vec2(b, l1 - a)) : (a >= c ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
    dx = v * sqrt(l1); dy = vec2(-v.y, v.x) * sqrt(l2);
  }

  void surface(vec3 e, vec2 uv, vec2 dx, vec2 dy, vec3 n0, out vec3 day, out vec3 night, out float relief) {
    float lon = (uv.x - 0.5) * 2.0 * PI, lat = (uv.y - 0.5) * PI;
    dx.x = fract(dx.x + 0.5) - 0.5; dy.x = fract(dy.x + 0.5) - 0.5;
    dx = clamp(dx, -0.05, 0.05); dy = clamp(dy, -0.05, 0.05);
    vec2 mv = uvOf(uToEarth * n0) - uv; mv.x = fract(mv.x + 0.5) - 0.5; mv *= uShutter * smoothstep(5.0, 16.0, length(mv * vec2(2.0, 1.0)) / max(1e-7, min(length(dx * vec2(2.0, 1.0)), length(dy * vec2(2.0, 1.0))))); mv = clamp(mv, -0.03, 0.03);
    dx *= uFine; dy *= uFine; sweep(dx, dy, mv);
    // Three images of the same Earth, each inside the last: the globe, the region, the close-up below the spacecraft.
    vec2 deg = vec2(lon, lat) * 180.0 / PI, r = (deg - uRegion.xy) / uRegion.z, c = (deg - uClose.xy) / uClose.zw, re = min(r, 1.0 - r), ce = min(c, 1.0 - c);
    float inR = smoothstep(0.0, 0.07, min(re.x, re.y)), inC = uCloseOn * smoothstep(0.0, 0.09, min(ce.x, ce.y));
    // Closer than the imagery resolves, small-scale structure breaks up its pixels: the lookup is moved by about one
    // pixel of the image along a noise field. It adds no features, only edges.
    vec2 texel = 1.0 / vec2(textureSize(dayMap, 0)); texel = mix(texel, uRegion.z / (vec2(360.0, 180.0) * vec2(textureSize(regMap, 0))), inR); texel = mix(texel, uClose.zw / (vec2(360.0, 180.0) * vec2(textureSize(closeMap, 0))), inC);
    float px = max(length(dx / texel), length(dy / texel)), close_ = 1.0 - smoothstep(0.12, 0.9, px), fine = 0.5;
    if (close_ > 0.0) {
      vec3 q = e * (inC > 0.5 ? 20000.0 : inR > 0.5 ? 9000.0 : 1500.0); float a = fbm(q), b = fbm(q + 19.3); fine = 0.5 * (a + b);
      uv += (vec2(a, b) - 0.5) * close_ * texel * 1.5;
      lon = (uv.x - 0.5) * 2.0 * PI; lat = (uv.y - 0.5) * PI; deg = vec2(lon, lat) * 180.0 / PI; r = (deg - uRegion.xy) / uRegion.z; c = (deg - uClose.xy) / uClose.zw;
    }
    // Sun direction on the ground, in degrees east and north, for relief on clouds and mountains.
    vec3 se = uToEarth * uSun; vec3 east = normalize(vec3(-e.y, e.x, 1e-5)); vec3 north = cross(e, east);
    vec2 s2 = vec2(dot(se, east) / max(0.2, cos(lat)), dot(se, north)); s2 /= max(length(s2), 1e-3);
    vec2 k2 = vec2(360.0, 180.0) / uRegion.z, k3 = vec2(360.0, 180.0) / uClose.zw;
    day = vec3(0.0); relief = 0.0; night = textureGrad(nightMap, uv, dx, dy).rgb;
    if (inR > 0.0) night = mix(night, textureGrad(regNight, r, dx * k2, dy * k2).rgb, inR);
    if (inC < 1.0) {
      if (inR < 1.0) { day = textureGrad(dayMap, uv, dx, dy).rgb; relief = lum(day) - lum(textureGrad(dayMap, uv + s2 * vec2(0.00035, 0.0007), dx, dy).rgb); }
      if (inR > 0.0) { vec3 rd = textureGrad(regMap, r, dx * k2, dy * k2).rgb; relief = mix(relief, lum(rd) - lum(textureGrad(regMap, r + s2 * 0.0011, dx * k2, dy * k2).rgb), inR); day = mix(day, rd, inR); }
    }
    if (inC > 0.0) { // stored from north to south
      vec2 f = vec2(1.0, -1.0), cf = vec2(c.x, 1.0 - c.y); vec3 cd = textureGrad(closeMap, cf, dx * k3 * f, dy * k3 * f).rgb;
      relief = mix(relief, lum(cd) - lum(textureGrad(closeMap, cf + s2 * f * 0.03 / uClose.zw, dx * k3 * f, dy * k3 * f).rgb), inC); day = mix(day, cd, inC);
    }
    day *= 1.0 + close_ * (fine - 0.48) * mix(0.15, 0.5, smoothstep(0.05, 0.35, lum(day)));
    night *= 1.0 - 0.7 * close_;
  }

  void main() {
    vec3 d = normalize(vDir), L = vec3(0.0), T = vec3(1.0);
    float ground = 0.0;
    if (uEarthOn > 0.5) {
      vec2 a = sphere(uCam, d, RT), g = sphere(uCam, d, 1.0);
      ground = g.x > 0.0 && g.x < 1e8 ? 1.0 : 0.0;
      float t0 = max(a.x, 0.0), t1 = ground > 0.5 ? g.x : a.y;
      vec3 col = vec3(0.0);
      // Derivatives must be defined in uniform control flow; the images are only read where there is ground.
      vec3 n = normalize(uCam + d * (ground > 0.5 ? g.x : max(0.0, -dot(uCam, d)))), e = uToEarth * n;
      vec2 uv = uvOf(e), dx = dFdx(uv), dy = dFdy(uv);
      if (ground > 0.5) {
        vec3 day, night, n0 = n; float relief;
        if (uShutter > 0.0) { vec3 d0 = normalize(uRot0 * vec3((vP.x + uRay0.z) / uRay0.x, (vP.y + uRay0.w) / uRay0.y, -1.0)); vec2 g0 = sphere(uCam0, d0, 1.0); if (g0.x > 0.0 && g0.x < 1e8) n0 = normalize(uCam0 + d0 * g0.x); }
        surface(e, uv, dx, dy, n0, day, night, relief);
        if (uHas < 0.5) { day = vec3(0.02, 0.05, 0.12); night = vec3(0.0); relief = 0.0; }
        float mu = dot(n, uSun), whiteness = min(day.r, min(day.g, day.b)), cloud = smoothstep(0.10, 0.55, whiteness);
        vec3 S = sunlight(n * 1.0002);
        float lit = max(mu, 0.0);
        float bump = clamp(1.0 + relief * mix(1.6, 5.0, 1.0 - smoothstep(0.0, 0.6, mu)), 0.35, 1.9);
        vec3 amb = vec3(0.20, 0.34, 0.62) * 0.085 * smoothstep(-0.11, 0.25, mu);
        col = day * (S * lit * bump * 1.75 + amb);
        float sea = (1.0 - cloud) * smoothstep(1.15, 1.7, (day.b + 0.004) / (day.r + 0.004)) * (1.0 - smoothstep(0.05, 0.16, lum(day)));
        vec3 h = normalize(uSun - d); float nh = max(dot(n, h), 0.0), a2 = 0.0064;
        float dd = nh * nh * (a2 - 1.0) + 1.0, F = 0.02 + 0.98 * pow(1.0 - max(dot(-d, h), 0.0), 5.0);
        col += S * sea * F * a2 / (PI * dd * dd) * 0.22 * step(0.0, mu);
        vec3 lights = max(night - vec3(0.020, 0.020, 0.034), 0.0);
        float lm = lum(lights);
        col += vec3(1.0, 0.70, 0.40) * (lm * 2.6 + lm * lm * 9.0) * uNight * (1.0 - smoothstep(-0.16, -0.02, mu)) * (1.0 - 0.55 * cloud);
      }
      if (t1 > t0) {
        const int N = STEPS; float inv = 1.0 / float(N), od = 0.0; vec3 tr = vec3(0.0); float tm = 0.0; vec3 to = vec3(0.0);
        vec3 sr = vec3(0.0), sm = vec3(0.0); float len = t1 - t0, prev = 0.0;
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uTick * 5.588238, vec2(0.06711056, 0.00583715))));
        for (int i = 0; i < N; i++) {
          float u1 = (float(i) + 1.0) * inv, um = (float(i) + mix(0.35, 0.65, j)) * inv;
          if (ground > 0.5) { u1 = 1.0 - (1.0 - u1) * (1.0 - u1); um = 1.0 - (1.0 - um) * (1.0 - um); }
          float ds = (u1 - prev) * len; prev = u1;
          vec3 p = uCam + d * (t0 + um * len);
          float h = max(0.0, length(p) - 1.0), dr = exp(-h / HR), dm = exp(-h / HM), dz = max(0.0, 1.0 - abs(h - 0.00392) / 0.00235);
          vec3 half_ = BR * dr + BMX * dm + BO * dz;
          vec3 att = exp(-(tr + half_ * ds * 0.5)) * sunlight(p);
          tr += half_ * ds;
          sr += att * dr * ds; sm += att * dm * ds;
          if (uSkyFill > 0.0) sr += exp(-tr) * dr * ds * vec3(0.26, 0.46, 1.0) * uSkyFill * smoothstep(-0.16, 0.22, dot(normalize(p), uSun)); // light scattered more than once, seen from the ground at dusk
        }
        float c = dot(d, uSun), pr = 3.0 / (16.0 * PI) * (1.0 + c * c), gg = 0.76;
        float pm = 3.0 / (8.0 * PI) * (1.0 - gg * gg) * (1.0 + c * c) / ((2.0 + gg * gg) * pow(1.0 + gg * gg - 2.0 * gg * c, 1.5));
        T = exp(-tr);
        L = (sr * BR * pr + sm * BM * pm) * 6.2;
      }
      L += col * T;
    }
    if (ground < 0.5 && uSunDisc > 0.0) {
      float c = dot(d, uSun), ang = acos(clamp(c, -1.0, 1.0));
      float disc = 1.0 - smoothstep(0.0042, 0.0054, ang);
      float glare = 0.10 * exp(-ang * 34.0) + 0.9 * exp(-ang * 190.0);
      L += T * vec3(1.0, 0.955, 0.88) * (disc * 60.0 + glare * 2.4) * uSunDisc;
    }
    float alpha = ground > 0.5 ? 1.0 : 1.0 - (T.r + T.g + T.b) / 3.0;
    gl_FragColor = vec4(L * uLight, alpha);
  }`;

const STAR_VERT = /* glsl */ `
  attribute float mag; attribute vec3 tint; uniform mat4 uProj; uniform mat3 uRot; uniform float uPx, uStars; varying vec3 vC;
  void main() {
    vec3 v = position * uRot;                               // world -> view (uRot is a rotation)
    gl_Position = v.z < -1e-4 ? (uProj * vec4(v, 1.0)).xyww : vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = uPx * (1.9 + 1.5 * mag);
    vC = tint * uStars * (0.05 + 1.5 * mag * mag);
  }`;
const STAR_FRAG = /* glsl */ `varying vec3 vC; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float k = exp(-3.6 * dot(p, p)) * smoothstep(1.0, 0.6, length(p)); gl_FragColor = vec4(vC * k, 1.0); }`;

/** Rotation Earth-fixed ← scene that puts (lonDeg, latDeg) under the scene direction `up`, north towards `north`. */
export function globeUnder(up: Vector3, north: Vector3, lonDeg: number, latDeg: number): Matrix3 {
  const D = Math.PI / 180, cl = Math.cos(latDeg * D), sl = Math.sin(latDeg * D), co = Math.cos(lonDeg * D), so = Math.sin(lonDeg * D);
  const u = up.clone().normalize(), nn = north.clone().addScaledVector(u, -north.dot(u)).normalize(), e = new Vector3().crossVectors(nn, u);
  const S = new Matrix4().makeBasis(e, nn, u).transpose(); // scene → (east, north, up)
  const E = new Matrix4().makeBasis(new Vector3(-so, co, 0), new Vector3(-sl * co, -sl * so, cl), new Vector3(cl * co, cl * so, sl));
  return new Matrix3().setFromMatrix4(E.multiply(S));
}

export class Sky {
  readonly objects: (Mesh | Points)[];
  /** Position of the main scene's origin, in Earth radii, scene axes; and how many metres one scene unit stands for. */
  readonly origin = new Vector3(0, 1.0785, 0);
  metresPerUnit = 1;
  readonly sun = new Vector3(1, 0, 0);
  readonly toEarth = new Matrix3();
  on = false; earthOn = true; stars = 1; sunDisc = 1; light = 1; nightGain = 1;
  /** Multiply scattered skylight; only used for views from the ground. */
  skyFill = 0;
  /** Size of the drawn picture over the one it is built into: the imagery is read that much finer. */
  fine = 1;
  /** The close-up that lies below this shot. */
  ground: GroundId | null = null;
  private readonly close = new Map<GroundId, Texture>();
  private groundUrl: (id: GroundId) => string = () => "";
  private anisotropy = 1;
  private readonly mat: ShaderMaterial;
  private readonly starMat: ShaderMaterial;
  private readonly rot = new Matrix3();
  private readonly maps: Texture[] = [];
  private readonly table = new WebGLRenderTarget(256, 48, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
  private readonly grain = grainVolume();
  ready = false;
  private left = 0;

  constructor(steps: number, starCount: number, private readonly onLoad: () => void) {
    const shared = { uProj: { value: new Matrix4() }, uRot: { value: this.rot } };
    this.mat = new ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, defines: { STEPS: steps },
      uniforms: {
        ...shared, uCam: { value: new Vector3() }, uSun: { value: this.sun }, uToEarth: { value: this.toEarth }, uRegion: { value: new Vector3(...REGION) }, uClose: { value: new Vector4(0, 0, 1, 1) }, uCloseOn: { value: 0 }, closeMap: { value: null },
        dayMap: { value: null }, nightMap: { value: null }, regMap: { value: null }, regNight: { value: null },
        uHas: { value: 0 }, uSunDisc: { value: 1 }, uSkyFill: { value: 0 }, uEarthOn: { value: 1 }, uShutter: { value: 0 }, uTick: { value: 0 }, uFine: { value: 1 }, sunMap: { value: null }, grain: { value: null }, uCam0: { value: new Vector3() }, uRot0: { value: new Matrix3() }, uRay0: { value: new Vector4(1, 1, 0, 0) }, uLight: { value: 1 }, uNight: { value: 1 },
      },
      depthTest: false, depthWrite: false, transparent: false /* opaque pass: drawn before the hardware */, toneMapped: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
    });
    this.mat.uniforms.grain!.value = this.grain;
    const tri = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const quad = new Mesh(tri, this.mat);
    this.starMat = new ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms: { ...shared, uPx: { value: 1 }, uStars: { value: 1 } }, depthTest: false, depthWrite: false, transparent: false, toneMapped: false, blending: AdditiveBlending });
    const points = new Points(starField(starCount), this.starMat);
    points.renderOrder = -1001; quad.renderOrder = -1000;
    this.objects = [points, quad];
    for (const o of this.objects) { o.frustumCulled = false; o.visible = false; o.userData.keepMaterial = true; }
  }

  /** Loads the close-ups that the given scenes use, decoded away from the main thread, and lets go of the others. */
  async grounds(ids: readonly GroundId[]): Promise<void> {
    this.close.forEach((t, id) => { if (!ids.includes(id)) { t.dispose(); (t.image as ImageBitmap).close(); this.close.delete(id); } });
    await Promise.all(ids.filter((id) => !this.close.has(id)).map(async (id) => {
      try {
        const answer = await fetch(this.groundUrl(id)); if (!answer.ok) return;
        const image = await createImageBitmap(await answer.blob()); if (this.close.has(id)) { image.close(); return; }
        const t = new Texture(image); t.flipY = false; t.colorSpace = SRGBColorSpace; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = this.anisotropy; t.needsUpdate = true;
        this.close.set(id, t);
      } catch { /* the region and the globe remain */ }
    }));
  }

  load(urls: CinemaEarth, anisotropy: number) {
    this.groundUrl = urls.ground; this.anisotropy = anisotropy;
    const loader = new TextureLoader(), u = this.mat.uniforms;
    const slot: [string, string][] = [["dayMap", urls.day], ["nightMap", urls.night], ["regMap", urls.region], ["regNight", urls.regionNight]];
    this.left = slot.length;
    for (const [name, url] of slot) {
      const done = () => { if (--this.left === 0) { this.ready = true; this.onLoad(); } };
      const t = loader.load(url, () => { u[name]!.value = t; if (name === "dayMap") u.uHas!.value = 1; done(); }, undefined, done);
      t.colorSpace = SRGBColorSpace; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = anisotropy;
      this.maps.push(t);
    }
  }

  /** Uploads the imagery and fills the sunlight table before the first use, so the first Earth shot does not stall. */
  upload(gl: WebGLRenderer) {
    const u = this.mat.uniforms;
    if (!u.sunMap!.value) {
      const m = new ShaderMaterial({ vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: SUN_FRAG, uniforms: { uSun: { value: new Vector3() } }, depthTest: false, depthWrite: false, toneMapped: false });
      const q = new Mesh(this.objects[1]!.geometry, m), keep = gl.getRenderTarget(); q.frustumCulled = false;
      gl.setRenderTarget(this.table); gl.render(q, new OrthographicCamera(-1, 1, 1, -1, 0, 1)); gl.setRenderTarget(keep); m.dispose();
      u.sunMap!.value = this.table.texture;
    } for (const t of [...this.maps, ...this.close.values()]) if (t.image) gl.initTexture(t); }

  reset() { this.on = false; this.earthOn = true; this.stars = 1; this.sunDisc = 1; this.light = 1; this.nightGain = 1; this.skyFill = 0; this.metresPerUnit = 1; this.ground = null; }

  /** `px`: drawn pixels per CSS pixel; `before`: the last frame's view, for the motion of the ground; null after a cut. */
  commit(camera: PerspectiveCamera, px: number, before: ViewState | null = null) {
    for (const o of this.objects) o.visible = this.on;
    this.objects[0]!.visible = this.on && this.stars > 0;
    if (!this.on) return;
    // Beside the spacecraft the sky is drawn last, only where nothing stands in front of it; from far away it comes first.
    const near = this.metresPerUnit <= 1.001;
    this.objects[0]!.renderOrder = near ? 1000 : -1001; this.objects[1]!.renderOrder = near ? 1001 : -1000;
    this.mat.depthTest = this.starMat.depthTest = near;
    const u = this.mat.uniforms;
    (u.uProj!.value as Matrix4).copy(camera.projectionMatrix);
    this.rot.setFromMatrix4(camera.matrixWorld);
    (u.uCam!.value as Vector3).copy(camera.position).multiplyScalar(this.metresPerUnit / R_EARTH).add(this.origin);
    u.uShutter!.value = before ? SHUTTER : 0; u.uTick!.value = (u.uTick!.value as number + 1) % 64; u.uFine!.value = this.fine;
    if (before) { (u.uCam0!.value as Vector3).copy(before.eye); (u.uRot0!.value as Matrix3).setFromMatrix4(before.camera); (u.uRay0!.value as Vector4).set(before.p00, before.p11, before.p02, before.p12); }
    const image = this.ground && this.close.get(this.ground); u.uCloseOn!.value = image ? 1 : 0; u.closeMap!.value = image ?? u.dayMap!.value;
    if (image) { const [w, so, e, n] = GROUND[this.ground!]; (u.uClose!.value as Vector4).set(w, so, e - w, n - so); }
    this.sun.normalize();
    u.uSunDisc!.value = this.sunDisc; u.uEarthOn!.value = this.earthOn ? 1 : 0; u.uLight!.value = this.light; u.uNight!.value = this.nightGain; u.uSkyFill!.value = this.skyFill;
    this.starMat.uniforms.uPx!.value = px; this.starMat.uniforms.uStars!.value = this.stars;
  }

  add(to: { add: (...o: (Mesh | Points)[]) => unknown } | Group) { to.add(...this.objects); }

  dispose() {
    for (const o of this.objects) { o.geometry.dispose(); o.removeFromParent(); }
    this.mat.dispose(); this.starMat.dispose(); this.maps.forEach((t) => t.dispose()); void this.grounds([]); this.table.dispose(); this.grain.dispose();
  }
}

/** 32³ random values, repeated: the small-scale structure of the ground seen closer than the imagery resolves. */
function grainVolume() {
  const rnd = seeded(7), t = new Data3DTexture(Uint8Array.from({ length: 32 ** 3 }, () => Math.floor(rnd() * 256)), 32, 32, 32);
  t.format = RedFormat; t.minFilter = t.magFilter = LinearFilter; t.wrapS = t.wrapT = t.wrapR = RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

/** Deterministic star field with a natural-looking brightness distribution (not a catalogue; see the scene notes). */
function starField(count: number) {
  const rnd = seeded(42), pos = new Float32Array(count * 3), mag = new Float32Array(count), tint = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const z = 2 * rnd() - 1, phi = 2 * Math.PI * rnd(), s = Math.sqrt(1 - z * z);
    pos.set([s * Math.cos(phi), z, s * Math.sin(phi)], i * 3);
    mag[i] = rnd() ** 7;
    const w = rnd();
    tint.set(w < 0.2 ? [1, 0.86, 0.7] : w > 0.7 ? [0.76, 0.86, 1] : [0.95, 0.96, 1], i * 3);
  }
  return new BufferGeometry().setAttribute("position", new BufferAttribute(pos, 3)).setAttribute("mag", new BufferAttribute(mag, 1)).setAttribute("tint", new BufferAttribute(tint, 3));
}

export const quatFromTo = (a: Vector3, b: Vector3) => new Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
