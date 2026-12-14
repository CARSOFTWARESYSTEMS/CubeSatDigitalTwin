// The valley of the film (valley-field.ts): terrain, river, village, weather, and the measures and the map that the
// mission lays over it. A fictional place. The sky is the cinema engine's atmosphere seen from the ground, under cloud a
// dome of its own. One unit is 100 m.
import { BackSide, BoxGeometry, BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Color, ConeGeometry, DataTexture, DynamicDrawUsage, Group, HalfFloatType, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, LinearFilter, LineSegments, Matrix3, Matrix4, Mesh, PlaneGeometry, Quaternion, RGBAFormat, ShaderMaterial, SphereGeometry, Vector3, Vector4, type IUniform } from "three";
import { R_EARTH } from "@cubetwin/core";
import { globeUnder } from "../../cinema/sky";
import type { SceneDef, Stage } from "../../cinema/stage";
import { cameraTrack, lerp, seeded, type CamKey } from "../../cinema/timeline";
import type { FilmData } from "../story";
import { BRIDGE_Z, CELLS, heightAt, riverX, SIZE, SUN } from "../valley-field";

export const M = 100;
const COMMON = /* glsl */ `
  uniform sampler2D field; uniform vec3 uSun, uSunC, uSkyC, uHaze, uGlow; uniform float uFog, uFogH, uTime, uLevel, uPix, uMap, uGrey, uDay; uniform vec4 uStrip;
  const float SIZE = ${SIZE.toFixed(1)}, BRIDGE = ${BRIDGE_Z.toFixed(1)}, CELL = ${(SIZE / CELLS).toFixed(3)};
  float rx(float z) { return 460.0 * sin(z / 1180.0 + 0.5) + 170.0 * sin(z / 540.0 + 2.2); }
  // Distance to the next road; the grid is too coarse for a lane (the same lines as valley-field.ts).
  float road(vec2 m) {
    float a = rx(m.y * 0.97) * 0.86 + 560.0 + 50.0 * sin(m.y / 610.0), a2 = rx((m.y + 5.0) * 0.97) * 0.86 + 560.0 + 50.0 * sin((m.y + 5.0) / 610.0), b = rx(m.y) * 0.7 + 1180.0 + 110.0 * sin(m.y / 830.0 + 1.0), b2 = rx(m.y + 5.0) * 0.7 + 1180.0 + 110.0 * sin((m.y + 5.0) / 830.0 + 1.0);
    float d = min(abs(m.x - a) / sqrt(1.0 + (a2 - a) * (a2 - a) * 0.04), abs(m.x - b) / sqrt(1.0 + (b2 - b) * (b2 - b) * 0.04)), x0 = rx(BRIDGE);
    return m.x > x0 - 1500.0 && m.x < x0 * 0.7 + 1180.0 + 110.0 * sin(BRIDGE / 830.0 + 1.0) ? min(d, abs(m.y - BRIDGE)) : d;
  }
  vec4 F(vec2 m) { return texture2D(field, m / SIZE + 0.5); }
  float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
  float fb(vec2 p) { return 0.5 * ns(p) + 0.28 * ns(p * 2.1 + 3.1) + 0.15 * ns(p * 4.3 + 7.7) + 0.07 * ns(p * 8.9 + 1.3); }
  // Haze that lies in the valley: exponential with height, brighter towards the Sun.
  vec3 air(vec3 c, vec3 w) {
    vec3 v = w - cameraPosition; float d = length(v) * 0.1, dy = v.y / uFogH, k = abs(dy) < 1e-3 ? 1.0 : (1.0 - exp(-dy)) / dy; // km
    float f = 1.0 - exp(-uFog * d * exp(-cameraPosition.y / uFogH) * k - 0.035 * d); vec3 n = v / max(1e-5, length(v)); float g = max(dot(n, uSun), 0.0);
    return mix(c, mix(uHaze, uGlow, 0.35 * g * g + 0.65 * pow(g, 14.0)), f);
  }
  // The strip that one pass covers: x from uStrip.x to uStrip.y, scanned down to z = uStrip.z.
  float strip(vec2 m) { return smoothstep(uStrip.x - 14.0, uStrip.x + 14.0, m.x) * smoothstep(uStrip.y + 14.0, uStrip.y - 14.0, m.x) * smoothstep(uStrip.z + 14.0, uStrip.z - 14.0, m.y); }
  vec3 measured(vec3 c, vec2 m) {
    if (uStrip.w <= 0.0) return c;
    float s = strip(m), g = dot(c, vec3(0.3, 0.6, 0.1)), head = exp(-pow((m.y - uStrip.z) / 26.0, 2.0)) * step(uStrip.x, m.x) * step(m.x, uStrip.y);
    return mix(c, mix(vec3(g) * vec3(0.16, 0.21, 0.28), c * 1.06, s) + vec3(0.35, 0.75, 1.0) * head * 0.9, uStrip.w);
  }`;
const LAND_V = /* glsl */ `${COMMON} varying vec3 vW; void main() { vec2 m = position.xz * ${M.toFixed(1)}; vW = vec3(position.x, F(m).r / ${M.toFixed(1)}, position.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`;
const LAND_F = /* glsl */ `${COMMON} varying vec3 vW;
  vec3 ground(vec2 m, vec4 f, float steep, float px) {
    // Fields: districts with their own direction and plot size, each plot with its own crop; hedges between some of them.
    vec2 wm = m + 60.0 * (vec2(ns(m / 420.0), ns(m / 380.0 + 5.0)) - 0.5), dis = floor(wm / vec2(760.0, 640.0) + 0.37 * vec2(sin(wm.y / 900.0), cos(wm.x / 800.0))); float dr = h1(dis + 11.0), an = (dr - 0.5) * 1.1 + 0.25, ca = cos(an), sa = sin(an);
    vec2 plot = vec2(mix(95.0, 230.0, h1(dis + 5.0)), mix(46.0, 110.0, h1(dis + 8.0))), q = mat2(ca, sa, -sa, ca) * wm / plot; float row = floor(q.y), wide = 0.65 + 0.9 * h1(vec2(row, dr * 97.0)); q.x = q.x / wide + 0.61 * row; vec2 id = vec2(floor(q.x), row) + dis * 37.0, e = min(fract(q), 1.0 - fract(q)) * plot * vec2(wide, 1.0);
    float r = h1(id + 3.0), r2 = h1(id + 41.0); vec3 c = mix(vec3(0.078, 0.112, 0.036), vec3(0.128, 0.142, 0.058), r2); c = mix(c, vec3(0.205, 0.172, 0.080), smoothstep(0.66, 0.72, r)); c = mix(c, vec3(0.118, 0.088, 0.062), smoothstep(0.88, 0.91, r));
    float rows = sin((r2 > 0.5 ? m.x * ca + m.y * sa : -m.x * sa + m.y * ca) * 1.35); c *= 1.0 + 0.16 * rows * (1.0 - smoothstep(0.5, 1.8, px)); c *= 0.74 + 0.52 * fb(m / 34.0);
    float hedge = 1.0 - smoothstep(2.0, 3.0 + px, min(e.x, e.y)); c = mix(c, vec3(0.034, 0.052, 0.022), hedge * 0.75 * step(0.35, h1(id + 90.0)));
    vec3 grass = mix(vec3(0.080, 0.120, 0.034), vec3(0.150, 0.150, 0.062), fb(m / 160.0)) * (0.7 + 0.6 * fb(m / 12.0));
    c = mix(c, grass, smoothstep(7.0, 22.0, f.r + 5.0 * (ns(m / 130.0) - 0.5)));
    c = mix(c, vec3(0.145, 0.130, 0.110) * (0.7 + 0.6 * fb(m / 9.0)), smoothstep(0.42, 0.75, steep + 0.22 * (fb(m / 60.0) - 0.5)) * smoothstep(40.0, 140.0, f.r));
    float wood = smoothstep(0.18, 0.55, f.b + 0.35 * (fb(m / 22.0) - 0.45)); c = mix(c, mix(vec3(0.020, 0.040, 0.014), vec3(0.052, 0.076, 0.026), fb(m / 13.0)), wood);
    float bank = smoothstep(2.0, 0.3, f.r); c = mix(c, vec3(0.200, 0.170, 0.125) * (0.75 + 0.5 * fb(m / 15.0)), bank);
    float lane = 1.0 - smoothstep(3.4, 4.4 + px, f.g); c = mix(c, vec3(0.155, 0.148, 0.140), lane * (1.0 - 0.6 * smoothstep(1.0, 12.0, px)));
    return c;
  }
  void main() {
    vec2 m = vW.xz * ${M.toFixed(1)}, o = m; float px = max(length(dFdx(m)), length(dFdy(m)));
    if (uPix > 0.5) { o = (floor(m / uPix) + 0.5) * uPix; px = uPix * 0.5; }
    vec4 f = F(o); f.g = road(o); f.a = mix(f.a, 1.0, uDay); vec2 s = vec2(CELL * 0.75, 0.0); vec2 g = vec2(F(o + s.xy).r - F(o - s.xy).r, F(o + s.yx).r - F(o - s.yx).r) / (2.0 * s.x);
    float rough = smoothstep(12.0, 60.0, f.r) * (1.0 - smoothstep(4.0, 22.0, px)); g += rough * 0.35 * (vec2(fb(o / 26.0 + 0.6), fb(o / 26.0 + 9.0)) - 0.5);
    vec3 n = normalize(vec3(-g.x, 1.0, -g.y)); float steep = length(g), sun = max(dot(n, uSun), 0.0) * f.a;
    vec3 a = ground(o, f, steep, px); float wet = smoothstep(uLevel + 0.6, uLevel - 0.1, f.r); a *= 1.0 - 0.45 * wet;
    vec3 c = a * (uSunC * sun * 2.2 + uSkyC * (0.55 + 0.45 * n.y));
    c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), uGrey);
    if (uMap > 0.0) { // the delivered map: ground as a quiet relief, roads that can be used in warm white
      float relief = 0.30 + 1.1 * max(dot(n, normalize(vec3(-0.5, 0.7, -0.5))), 0.0); vec3 q = vec3(0.030, 0.044, 0.062) * relief * (0.8 + 0.4 * smoothstep(0.2, 0.6, 1.0 - f.b));
      float w = max(6.0, px * 1.3), lane = 1.0 - smoothstep(w, w + max(2.0, px), f.g); q = mix(q, vec3(1.0, 0.66, 0.26) * 1.05, lane * smoothstep(uLevel - 0.02, uLevel + 0.12, f.r)); c = mix(c, q, uMap);
    }
    c = measured(c, m); gl_FragColor = vec4(air(c, vW), 1.0);
  }`;
const WATER_V = /* glsl */ `${COMMON} varying vec3 vW; void main() { vW = vec3(position.x, uLevel / ${M.toFixed(1)}, position.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`;
const WATER_F = /* glsl */ `${COMMON} varying vec3 vW; uniform float uMud, uRough; uniform vec3 uZen, uHor;
  void main() {
    vec2 m = vW.xz * ${M.toFixed(1)}, o = uPix > 0.5 ? (floor(m / uPix) + 0.5) * uPix : m; vec4 f = F(o); f.g = road(o); f.a = mix(f.a, 1.0, uDay); float depth = uLevel - f.r; if (depth < 0.0) discard;
    vec3 v = normalize(vW - cameraPosition); float px = max(length(dFdx(m)), length(dFdy(m))), soft = 1.0 / (1.0 + px * 0.6);
    vec2 w = m / 9.0 + vec2(0.05, 0.35) * uTime; vec2 d = (vec2(fb(w), fb(w * 1.1 + 31.0)) - 0.47) * soft + 0.35 * (vec2(fb(m / 46.0 + 0.06 * uTime), fb(m / 52.0 - 0.05 * uTime + 8.0)) - 0.47);
    vec3 n = normalize(vec3(d.x * uRough, 1.0, d.y * uRough)), r = reflect(v, n); r.y = abs(r.y);
    float fr = 0.02 + 0.98 * pow(1.0 - max(dot(-v, n), 0.0), 5.0), s = max(dot(r, uSun), 0.0);
    vec3 sky = mix(uHor, uZen, pow(clamp(r.y, 0.0, 1.0), 0.45)); sky = mix(sky, uGlow, 0.5 * pow(s, 6.0));
    vec3 body = mix(vec3(0.016, 0.046, 0.050), vec3(0.170, 0.128, 0.082) * (0.85 + 0.3 * fb(m / 70.0 + 0.02 * uTime)), uMud) * (uSkyC * 1.0 + uSunC * 1.1 * max(uSun.y, 0.0) * f.a);
    vec3 c = mix(body, sky, fr) + uSunC * f.a * (pow(s, 420.0) * 16.0 + pow(s, 60.0) * 0.30);
    c = mix(body * 1.15, c, smoothstep(0.0, 0.25, depth)); c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), uGrey);
    if (uMap > 0.0) { float edge = smoothstep(0.35, 0.0, depth); vec3 q = vec3(0.050, 0.30, 0.62) * (0.92 + 0.10 * ns(m / 40.0)) + vec3(0.25, 0.55, 0.85) * edge * 0.7; float w2 = max(6.0, px * 1.3), lane = 1.0 - smoothstep(w2, w2 + max(2.0, px), f.g); q = mix(q, vec3(0.30, 0.62, 0.95), 0.75 * lane * step(0.45, fract((m.x + m.y) / 44.0)) * step(f.r, uLevel) * step(0.0, f.r)); c = mix(c, q, uMap); }
    c = measured(c, m); gl_FragColor = vec4(air(c, vW), 1.0);
  }`;
const THING_V = /* glsl */ `${COMMON} attribute vec4 tone; varying vec3 vW, vN; varying vec4 vC; void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vC = tone; gl_Position = projectionMatrix * viewMatrix * w; }`;
const THING_F = /* glsl */ `${COMMON} varying vec3 vW, vN; varying vec4 vC; uniform float uTree;
  void main() {
    vec2 m = vW.xz * ${M.toFixed(1)}; float s = mix(F(m).a, 1.0, uDay); vec3 n = normalize(vN), c = vC.rgb; if (uTree > 0.5) {
      vec3 e = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW), leaf = ns(vW.xz * 95.0 + vW.y * 61.0) * 0.6 + ns(vW.xy * 210.0 + vW.z * 130.0) * 0.4, close_ = 1.0 - smoothstep(3.0, 12.0, dist);
      if (close_ > 0.0 && abs(dot(n, e)) < 0.42 * close_ * leaf) discard; if (uMap > 0.02 && h1(floor(vW.xz * 12.0)) < uMap * 1.1) discard;
      n = normalize(n + close_ * 0.9 * (vec3(leaf, ns(vW.zy * 120.0), ns(vW.xy * 110.0)) - 0.5)); c *= (0.45 + 1.0 * leaf) * (0.62 + 0.38 * smoothstep(-0.6, 0.6, vN.y));
    }
    float d = dot(n, uSun), wrap = uTree > 0.5 ? max(0.0, (d + 0.35) / 1.35) : max(0.0, d); vec3 q = c * (uSunC * wrap * s * 2.2 + uSkyC * (0.5 + 0.5 * n.y));
    if (uTree > 0.5) q += c * uSunC * s * 0.55 * pow(max(dot(normalize(vW - cameraPosition), uSun), 0.0), 8.0); // light through the leaves
    q = mix(q, vec3(dot(q, vec3(0.3, 0.6, 0.1))), uGrey); q = mix(q, uTree > 0.5 ? vec3(0.022, 0.036, 0.048) : vec3(0.62, 0.70, 0.80), uMap); gl_FragColor = vec4(air(measured(q, m), vW), 1.0);
  }`;
const DOME_F = /* glsl */ `${COMMON} varying vec3 vD; uniform float uCover; uniform vec3 uCloud;
  void main() { vec3 d = normalize(vD); float y = max(d.y, 0.0); vec2 p = d.xz / (y + 0.16) * 0.85; float a = fb(p + 0.006 * uTime), b = fb(p * 2.7 + a * 1.6 + 0.011 * uTime); vec3 c = uCloud * (0.50 + 0.75 * smoothstep(0.25, 0.75, a * 0.6 + b * 0.4)); c = mix(uHaze, c, smoothstep(0.0, 0.34, y)); gl_FragColor = vec4(c, uCover); }`;
const VEIL_F = /* glsl */ `${COMMON} varying vec3 vD; uniform float uVeil; uniform vec3 uVeilC; uniform float uRise; void main() { vec3 d = normalize(vD); float n = fb(d.xz * 3.2 / (abs(d.y) + 0.42) + vec2(0.0, uRise)), k = smoothstep(0.0, 1.0, uVeil * 1.9 - 0.9 * n); gl_FragColor = vec4(uVeilC * (0.86 + 0.26 * n), k); }`;
const RAIN_V = /* glsl */ `attribute vec4 drop; uniform float uTime, uRain; uniform vec3 uVel; varying float vA; const float B = 0.36;
  void main() { vec3 p = drop.xyz * B + uVel * uTime * (0.85 + 0.3 * drop.w); p = mod(p - cameraPosition + 0.5 * B, B) - 0.5 * B + cameraPosition; float d = length(p - cameraPosition); p += uVel * 0.011 * position.y; vA = uRain * smoothstep(0.012, 0.05, d) * smoothstep(0.5 * B, 0.25 * B, d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;

/** Places from which trees are seen close by (x, z, radius; units). */
const STANDS = [[-14, 16, 5.5], [15, 12.5, 4.5], [8.6, 7.5, 3]] as const;
/** A crown of a few rounded masses, uneven on the surface. */
function crownOf(masses: number, detail: number): BufferGeometry {
  const rnd = seeded(3), parts: number[] = [], v = new Vector3();
  for (let k = 0; k < masses; k++) {
    const g = new IcosahedronGeometry(1, detail), a = g.attributes.position as BufferAttribute, r = k ? 0.50 + 0.16 * rnd() : masses > 1 ? 0.78 : 1, t = (k / Math.max(1, masses - 1)) * 6.28, at = k ? [0.52 * Math.cos(t), -0.18 + 0.62 * rnd(), 0.52 * Math.sin(t)] : [0, 0.1, 0];
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const w = r * (0.84 + 0.30 * Math.abs(Math.sin(v.x * 6.1 + v.y * 4.3 + k) * Math.cos(v.z * 5.7 + v.y * 3.1 - k))); parts.push(v.x * w + at[0]!, v.y * w + at[1]!, v.z * w + at[2]!); }
    g.dispose();
  }
  const out = new BufferGeometry().setAttribute("position", new BufferAttribute(Float32Array.from(parts), 3)), n = new Float32Array(parts.length);
  // Round normals: a canopy has no flat faces.
  for (let i = 0; i < parts.length; i += 3) { v.set(parts[i]!, parts[i + 1]! + 0.25, parts[i + 2]!).normalize(); n.set([v.x, v.y, v.z], i); }
  return out.setAttribute("normal", new BufferAttribute(n, 3));
}
/** Everything that depends on the weather and on what is laid over the valley. */
export interface Weather { level: number; storm: number; mud: number; fog: number; rain: number; veil: number; map: number; pix: number; /** West, east, how far it has been scanned (z), strength. */ strip: readonly [number, number, number, number]; day: number }
const CALM: Weather = { level: 0, storm: 0, mud: 0, fog: 0.34, rain: 0, veil: 0, map: 0, pix: 0, strip: [0, 0, 0, 0], day: 0 };
export interface ValleyShot { id: string; posterS: number; revealS: number; cam: readonly CamKey[]; weather: (t: number) => Partial<Weather>; /** Camera keys are over the ground at that place instead of over the river's level. */ onGround?: boolean; keepAspect?: number; portrait?: (st: Stage, t: number) => void }

const mix = (a: string, b: string, k: number, out: Color) => out.set(a).lerp(T.set(b), k), T = new Color();
/** Where the fictional valley stands on the globe (the sky only needs a place). */
const toEarth = new Matrix3();

export const valley = (o: ValleyShot): SceneDef => ({
  id: o.id, revealS: o.revealS, posterS: o.posterS, ground: [],
  create: (s) => {
    const data = (s.data as FilmData).valley, root = new Group(), low = s.tier === "low", n = low ? 224 : 384, S = SIZE / M;
    const tex = new DataTexture(data.field, CELLS, CELLS, RGBAFormat, HalfFloatType); tex.minFilter = tex.magFilter = LinearFilter; tex.wrapS = tex.wrapT = ClampToEdgeWrapping; tex.needsUpdate = true;
    const U: Record<string, IUniform> = {
      field: { value: tex }, uSun: { value: new Vector3(...SUN) }, uSunC: { value: new Color() }, uSkyC: { value: new Color() }, uHaze: { value: new Color() }, uGlow: { value: new Color() }, uFog: { value: 0.3 }, uFogH: { value: 1.6 }, uTime: { value: 0 }, uLevel: { value: 0 }, uPix: { value: 0 }, uMap: { value: 0 }, uGrey: { value: 0 }, uDay: { value: 0 }, uStrip: { value: new Vector4() },
      uMud: { value: 0 }, uRough: { value: 0.12 }, uZen: { value: new Color() }, uHor: { value: new Color() }, uCover: { value: 0 }, uCloud: { value: new Color() }, uVeil: { value: 0 }, uVeilC: { value: new Color("#aab4bd") }, uRise: { value: 0 }, uRain: { value: 0 }, uVel: { value: new Vector3(-0.012, -0.085, 0.006) },
    };
    const mats: ShaderMaterial[] = [], mat = (vertexShader: string, fragmentShader: string, p: object = {}, own: Record<string, IUniform> = {}) => { const m = new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...U, ...own }, toneMapped: false, ...p }); mats.push(m); return m; };
    const plane = new PlaneGeometry(S, S, n, n).rotateX(-Math.PI / 2), flat = new PlaneGeometry(S, S, 1, 1).rotateX(-Math.PI / 2);
    const add = <T extends Mesh | LineSegments>(m: T, order = 0) => { m.frustumCulled = false; m.renderOrder = order; root.add(m); return m; };
    add(new Mesh(plane, mat(LAND_V, LAND_F))); add(new Mesh(flat, mat(WATER_V, WATER_F)));
    const things = (g: BufferGeometry, count: number, tree: number) => { const m = new InstancedMesh(g, mat(THING_V, THING_F, {}, { uTree: { value: tree } }), count); m.instanceMatrix.setUsage(DynamicDrawUsage); return add(m); };
    const tone = (g: BufferGeometry, count: number) => { const a = new Float32Array(count * 4); g.setAttribute("tone", new InstancedBufferAttribute(a, 4)); return a; };
    // Trees: a rounded crown, taller than wide, sunk a little into the ground.
    const rnd = seeded(5), m4 = new Matrix4(), q = new Quaternion(), p = new Vector3(), v = new Vector3(), Y = new Vector3(0, 1, 0), c = new Color(), all = data.trees.length / 4, near: number[] = [], rest: number[] = [];
    for (let i = 0; i < all; i++) { const x = data.trees[i * 4]! / M, z = data.trees[i * 4 + 2]! / M; if (STANDS.some(([a, b, r]) => Math.hypot(x - a, z - b) < r)) near.push(i); else if (!low || i % 3 === 0) rest.push(i); }
    const plant = (g: BufferGeometry, list: number[]) => {
      const a = tone(g, list.length), m = things(g, list.length, 1);
      list.forEach((k, i) => { const r = data.trees[k * 4 + 3]! / M; p.set(data.trees[k * 4]! / M, data.trees[k * 4 + 1]! / M + r * 0.40, data.trees[k * 4 + 2]! / M); m.setMatrixAt(i, m4.compose(p, q.setFromAxisAngle(Y, rnd() * 6.3), v.set(r * 0.46, r * (0.50 + 0.18 * rnd()), r * 0.46))); const w = rnd(); c.setRGB(lerp(0.026, 0.070, w), lerp(0.046, 0.082, w), lerp(0.018, 0.028, w)); a.set([c.r, c.g, c.b, 1], i * 4); });
      return m;
    };
    const near3 = crownOf(5, 2), far3 = crownOf(1, 1), groves = [plant(near3, near), plant(far3, rest)];
    // Houses: walls and a gabled roof.
    const H = data.houses.length / 6, walls = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), roof = new ConeGeometry(0.76, 0.5, 4, 1).rotateY(Math.PI / 4).translate(0, 0.25, 0), wc = tone(walls, H + 9), rc = tone(roof, H), A = things(walls, H + 9, 0), R = things(roof, H, 0);
    for (let i = 0; i < H; i++) { const [x, y, z, a, k, w] = data.houses.subarray(i * 6, i * 6 + 6) as unknown as [number, number, number, number, number, number], L = (0.115 * k), W = 0.080 * k, h = 0.046 * (0.8 + 0.5 * w); q.setFromAxisAngle(Y, a); p.set(x / M, y / M - 0.004, z / M); A.setMatrixAt(i, m4.compose(p, q, v.set(W, h, L))); p.y += h; R.setMatrixAt(i, m4.compose(p, q, v.set(W * 1.05, 0.066 * k, L * 1.03))); const g = 0.42 + 0.3 * w; wc.set([g, g * 0.94, g * 0.84, 1], i * 4); rc.set(w > 0.45 ? [0.26 + 0.08 * w, 0.105, 0.062, 1] : [0.19, 0.195, 0.20, 1], i * 4); }
    // The bridge: a deck on four piers.
    const bx = riverX(BRIDGE_Z) / M, deck = Math.max(heightAt(riverX(BRIDGE_Z) - 95, BRIDGE_Z), heightAt(riverX(BRIDGE_Z) + 95, BRIDGE_Z)) / M + 0.028; q.identity();
    ([[bx, deck, BRIDGE_Z / M, 2.0, 0.012, 0.085], [bx, deck + 0.012, BRIDGE_Z / M - 0.041, 2.0, 0.010, 0.004], [bx, deck + 0.012, BRIDGE_Z / M + 0.041, 2.0, 0.010, 0.004], ...[-0.62, -0.31, 0, 0.31, 0.62, 0.93].map((d) => [bx + d, -0.07, BRIDGE_Z / M, 0.022, deck + 0.07, 0.06])] as number[][]).forEach(([x, y, z, sx, sy, sz], i) => { A.setMatrixAt(H + i, m4.compose(p.set(x!, y!, z!), q, v.set(sx!, sy!, sz!))); wc.set([0.40, 0.39, 0.37, 1], (H + i) * 4); });
    const DV = "varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }";
    const ball = new SphereGeometry(1, 32, 20), dome = add(new Mesh(ball, mat(DV, DOME_F, { side: BackSide, transparent: true, depthWrite: false })), 900), veil = add(new Mesh(ball, mat(DV.replace("p.xyww", "vec4(p.xy, -0.999 * p.w, p.w)"), VEIL_F, { side: BackSide, transparent: true, depthTest: false, depthWrite: false })), 1100);
    const drops = low ? 900 : 2600, rg = new BufferGeometry(), rp = new Float32Array(drops * 6), rd = new Float32Array(drops * 8); for (let i = 0; i < drops; i++) { rp[i * 6 + 4] = 1; const d = [rnd(), rnd(), rnd(), rnd()]; rd.set(d, i * 8); rd.set(d, i * 8 + 4); } rg.setAttribute("position", new BufferAttribute(rp, 3)); rg.setAttribute("drop", new BufferAttribute(rd, 4));
    const rain = add(new LineSegments(rg, mat(RAIN_V, "varying float vA; void main() { gl_FragColor = vec4(vec3(0.62, 0.68, 0.74), vA); }", { transparent: true, depthWrite: false })), 950);
    const cam = cameraTrack(o.cam), up = new Vector3(0, 1, 0), geos = [plane, flat, near3, far3, walls, roof, ball, rg];
    toEarth.copy(globeUnder(up, new Vector3(0, 0, -1), 78, 17));
    return {
      root,
      update: (t, st) => {
        const w = { ...CALM, ...o.weather(t) }, g = w.storm, u = U; cam(t, st.cam);
        if (o.onGround) { const h = heightAt(st.cam.pos.x * M, st.cam.pos.z * M) / M; st.cam.pos.y += h; }
        st.near = 0.02; st.far = 260; st.keepAspect = lerp(o.keepAspect ?? 1.5, 0.7, st.tall); o.portrait?.(st, t);
        // The engine's atmosphere, seen from the ground with the low Sun of the valley; `day` raises it.
        st.sky.on = true; st.sky.origin.copy(up).multiplyScalar(1 + 4 / R_EARTH); st.sky.metresPerUnit = M; (u.uSun!.value as Vector3).set(SUN[0], SUN[1] + 0.75 * w.day, SUN[2]).normalize(); st.sky.sun.copy(u.uSun!.value as Vector3); st.sky.toEarth.copy(toEarth); st.sky.stars = 0; st.sky.skyFill = 0.5; st.sky.light = 1.7; st.sky.sunDisc = 1 - g;
        (u.uSunC!.value as Color).setRGB(1.0, lerp(0.64, 0.92, w.day), lerp(0.34, 0.80, w.day)).multiplyScalar((1 - g) * lerp(2.7, 1.35, w.day)); mix("#6f8fc0", "#7c8791", g, u.uSkyC!.value as Color).multiplyScalar(lerp(lerp(1.15, 1.2, w.day), 2.3, g));
        mix(w.day > 0.5 ? "#8fa9c6" : "#93a6bd", "#77828b", g, u.uHaze!.value as Color).multiplyScalar(lerp(0.70, 0.95, g)); mix("#ffc98a", "#77828b", g, u.uGlow!.value as Color).multiplyScalar(lerp(1.5, 0.95, g));
        mix("#3f6ba8", "#6d7780", g, u.uZen!.value as Color).multiplyScalar(lerp(0.8, 1.3, g)); mix("#e2b78e", "#77828b", g, u.uHor!.value as Color).multiplyScalar(lerp(0.95, 1.0, g)); (u.uCloud!.value as Color).set("#76828d").multiplyScalar(1.35); u.uCover!.value = g; dome.visible = g > 0.004;
        u.uFog!.value = w.fog; u.uFogH!.value = lerp(1.1, 4.5, g); u.uTime!.value = t; u.uLevel!.value = w.level; u.uMud!.value = w.mud; u.uRough!.value = lerp(0.14, 0.3, g); u.uMap!.value = w.map; u.uPix!.value = w.pix; u.uGrey!.value = 0.25 * g; u.uDay!.value = Math.max(w.day, g); (u.uStrip!.value as Vector4).set(...w.strip);
        u.uRain!.value = 0.34 * w.rain; rain.visible = w.rain > 0.01; u.uVeil!.value = w.veil; u.uRise!.value = -0.5 * t; veil.visible = w.veil > 0.002;
        st.grade.vignette = 0.4; st.grade.bloom = 0.16; st.grade.saturation = lerp(1.04, 0.9, g);
      },
      dispose: () => { geos.forEach((x) => x.dispose()); mats.forEach((x) => x.dispose()); tex.dispose(); A.dispose(); R.dispose(); groves.forEach((x) => x.dispose()); },
    };
  },
});
