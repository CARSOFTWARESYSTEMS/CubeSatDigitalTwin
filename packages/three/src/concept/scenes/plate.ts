// A landscape rendered beforehand (scripts/concept-plates) and brought to life: the picture is cut into slices by distance
// and each is laid over its own distances, so the camera can really move a little. The water is not in the picture. It is
// drawn here, at any level, with what stands around it mirrored in it; so are the rain, the mist and the moving leaves.
// The valley is a place made for the film. Distances in metres: x east, y north, z up, from where the picture was taken.
import { BufferAttribute, BufferGeometry, DoubleSide, Group, LineSegments, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, type IUniform } from "three";
import { clamp01, lerp, type V3 } from "../../cinema/timeline";
import type { Stage } from "../../cinema/stage";
import { picture, type PictureScene } from "../pictures";

/** What the renderer wrote down about a picture (plates/<name>.json). */
export interface PlateInfo { eye: number[]; right: number[]; up: number[]; forward: number[]; tan: number[]; sun: number[] | null; /** Light on level ground. */ light: number[]; /** From and to, m; the farthest first. */ slices: number[][] }
/** Metres per stage unit. */
const M = 100;

export interface PlateWeather {
  /** Height of the water over the river's normal level, m. */ level: number;
  /** Waves: how steep, 0–1. */ waves: number;
  /** Colour of the water's body; how much light it sends back. */ water: V3;
  /** Haze, per km, and its height, m. */ haze: number;
  /** Mist over the ground, per km, and its height, m. */ mist: number; mistTop: number;
  rain: number; wind: number; /** The air's own colour; towards the Sun. */ air: V3; glow: V3;
  /** A map laid over the picture: water, and the road that is dry. */ map: number;
  /** Cloud that closes in. */ veil: number; /** Light of the whole picture. */ light: number;
}
const CALM: PlateWeather = { level: 0, waves: 0.35, water: [0.10, 0.085, 0.055], haze: 0.10, mist: 0, mistTop: 8, rain: 0, wind: 0.35, air: [0.50, 0.58, 0.68], glow: [1.0, 0.72, 0.46], map: 0, veil: 0, light: 1 };
/** The camera's own move from where the picture was taken, m, and its turn, degrees. */
export interface PlateCam { right: number; up: number; ahead: number; yaw: number; pitch: number; fov: number; /** Turn on a phone held upright, where the picture is cut at the sides. */ tallYaw?: number }
export interface PlateShot { id: string; name: string; info: PlateInfo; posterS: number; revealS: number; cam: (t: number) => PlateCam; weather: (t: number) => Partial<PlateWeather> }

const COMMON = /* glsl */ `
  uniform vec3 uR, uU, uF, uEye, uSun, uLight, uAir, uGlow, uWater, uMove; uniform vec2 uTan; uniform float uLevel, uWaves, uHaze, uMist, uMistTop, uWind, uTime, uMap, uVeil, uRain, uGain;
  const float FAR = 60000.0;
  // The film's tone curve, undone: the files hold the finished tones.
  vec3 open(vec3 c) {
    c = mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, step(c, vec3(0.04045)));
    const mat3 BI = mat3(0.643038, 0.059269, 0.005962, 0.311187, 0.931436, 0.063929, 0.045775, 0.009295, 0.930118), AI = mat3(1.764741, -0.147028, -0.036337, -0.675778, 1.160252, -0.162436, -0.088963, -0.013224, 1.198773);
    vec3 y = clamp(BI * c, 0.0, 0.985), p = 0.0245786 - 0.4329510 * y, q = 1.0 - 0.983729 * y;
    return max(AI * ((-p + sqrt(max(p * p + 4.0 * q * (0.000090537 + 0.238081 * y), 0.0))) / (2.0 * q)), 0.0);
  }
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { return 0.5 * noise(p) + 0.27 * noise(p * 2.1 + 3.1) + 0.15 * noise(p * 4.3 + 7.7) + 0.08 * noise(p * 8.7 + 1.3); }
  vec2 spot(vec3 p) { float f = dot(p, uF); return vec2(0.5 + 0.5 * dot(p, uR) / (f * uTan.x), 0.5 - 0.5 * dot(p, uU) / (f * uTan.y)); }
  // Light lost and gained between the eye and a point: a haze that thins with height and a mist that lies on the ground.
  float layer(float density, float top, float z0, float z1, float d) { float a = exp(-max(z0, 0.0) / top), b = exp(-max(z1, 0.0) / top), dz = z1 - z0; return density * 0.001 * d * (abs(dz) < 0.5 ? 0.5 * (a + b) : top * (a - b) / dz); }
  vec3 air(vec3 c, vec3 p, vec3 ray, float d) {
    float z1 = uEye.z + p.z, t = layer(uHaze, 420.0, uEye.z, z1, d);
    if (uMist > 0.0) { vec2 w = (uEye.xy + p.xy * min(1.0, 1400.0 / d)); t += layer(uMist, uMistTop, uEye.z, z1, min(d, 9000.0)) * (0.35 + 1.3 * smoothstep(0.30, 0.72, fbm(w * vec2(0.004, 0.0065) + vec2(0.012, 0.004) * uTime))); }
    float k = uSun.z > -0.5 ? max(dot(ray, uSun), 0.0) : 0.0; vec3 a = mix(uAir, uGlow, clamp(0.75 * pow(k, 7.0) + 0.5 * pow(k, 60.0), 0.0, 1.0));
    return mix(c, a, 1.0 - exp(-t)) + uGlow * (0.10 * pow(k, 24.0) + 0.55 * pow(k, 900.0)) * step(0.01, uMist + uHaze) * step(-0.5, uSun.z);
  }`;

const V = /* glsl */ `${COMMON}
  uniform sampler2D data; uniform vec2 uRange; uniform float uSky; varying vec2 vUv; varying vec3 vP;
  void main() {
    vec2 q = uv * 2.0 - 1.0; vUv = vec2(uv.x, 1.0 - uv.y); vec3 v = uF + q.x * uTan.x * uR + q.y * uTan.y * uU; float z = FAR;
    if (uSky < 0.5) z = uRange.x * pow(uRange.y / uRange.x, texture2D(data, vUv).r);
    vP = v * z; gl_Position = projectionMatrix * viewMatrix * vec4(vec3(vP.x, vP.z, -vP.y) / ${M.toFixed(1)}, 1.0);
  }`;

/** The film's valley has one road; the same curve is in scripts/concept-plates/land.py. */
const ROAD = "abs(w.x - (34.0 + 22.0 * sin(w.y / 190.0 - 0.4) + 10.0 * sin(w.y / 83.0)))";

/** The surface of the water, one piece for each slice of the picture, so that leaves in front of it keep their soft edges. */
const WATER_V = /* glsl */ `${COMMON}
  varying vec3 vP;
  void main() { vP = vec3(position.xy * 45000.0 + uMove.xy, uLevel - uEye.z); gl_Position = projectionMatrix * viewMatrix * vec4(vec3(vP.x, vP.z, -vP.y) / ${M.toFixed(1)}, 1.0); }`;
const WATER = /* glsl */ `
  uniform sampler2D all, allData; uniform float uFrame;
  vec3 skyAt(vec3 r) { vec2 u = spot(r); u.x += uDrift; return open(texture2D(skyMap, clamp(u, 0.004, 0.996)).rgb); }
  // Drops on the water: rings that widen and fade, a few in every square metre.
  vec2 rings(vec2 w) {
    vec2 o = vec2(0.0);
    for (int k = 0; k < 3; k++) { vec2 s = w * (1.3 + 0.8 * float(k)) + 13.7 * float(k), c = floor(s); float h = hash(c + 3.3), t = fract(uTime * (0.9 + 0.5 * h) + h * 7.0); vec2 e = c + 0.3 + 0.4 * vec2(hash(c + 1.7), hash(c + 9.1)) - s; float r = length(e), a = (r - 0.42 * t) * 26.0; o += e / max(r, 1e-3) * sin(a) * exp(-a * a * 0.22) * (1.0 - t) * (1.0 - t); }
    return o;
  }
  vec2 slope(vec2 w, float d) {
    vec2 g = vec2(0.0), wind = vec2(0.83, 0.55); float a = 1.0, f = 0.55, e = 0.05;
    for (int k = 0; k < 4; k++) { float fade = 1.0 / (1.0 + pow(d * f * 0.020, 2.0)); vec2 p = w * f + wind * uTime * (0.22 + 0.16 * float(k)) + 4.7 * float(k); float n0 = noise(p); g += a * fade * vec2(noise(p + vec2(e, 0.0)) - n0, noise(p + vec2(0.0, e)) - n0) / e; a *= 0.62; f *= 2.3; wind = mat2(0.8, 0.6, -0.6, 0.8) * wind; }
    float gust = 0.35 + 1.1 * smoothstep(0.25, 0.75, fbm(w * 0.013 + 0.03 * uTime)); return g * 0.10 * uWaves * gust;
  }
  vec3 waterAt(vec3 p, vec3 ray, float d) {
    vec2 w = uEye.xy + p.xy, s = slope(w, d); if (uRain > 0.0) s += rings(w) * 0.055 * uRain * smoothstep(30.0, 5.0, d);
    // Waves too small to be drawn one by one: each frame takes one of them, and the film's accumulation makes the blur.
    vec2 q0 = gl_FragCoord.xy + 37.0 * mod(uFrame, 64.0); s += (vec2(hash(q0), hash(q0.yx + 71.3)) - 0.5) * 0.085 * uWaves * smoothstep(6.0, 90.0, d);
    vec3 n = normalize(vec3(-s, 1.0)), r = reflect(ray, n); r.z = abs(r.z) + 0.004; r = normalize(r);
    // What is mirrored: the picture itself, searched along the mirrored ray.
    vec3 m = skyAt(r); vec2 far = spot(r); float step_ = 1.2, lod = clamp(log2(1.0 + 260.0 * uWaves / (12.0 + d)), 0.0, 3.0) + 1.6 * uRain;
    #ifndef HIGH
    if (dot(r, uF) > 0.0 && far.x > 0.0 && far.x < 1.0 && far.y > 0.0 && far.y < 1.0 && exp(texture2D(allData, far).r * log(FAR)) > 2.2 * d) m = open(texture2D(all, far, lod).rgb);
    float last = 0.0;
    for (int i = 0; i < REACH; i++) {
      vec3 q = p + r * step_; float f = dot(q, uF); vec2 u = spot(q); if (f < 1.0 || u.x < 0.0 || u.x > 1.0 || u.y < 0.0) break;
      float seen = exp(texture2D(allData, u).r * log(FAR));
      if (f > seen && f < seen * GROW + 2.0) {
        // Between the last two steps the ray went behind something: the place is found by halving.
        float near_ = last, behind = step_; vec2 hit = u;
        for (int k = 0; k < 4; k++) { float mid = 0.5 * (near_ + behind); vec3 h = p + r * mid; vec2 v = spot(h); if (dot(h, uF) > exp(texture2D(allData, v).r * log(FAR))) { behind = mid; hit = v; } else near_ = mid; }
        m = open(texture2D(all, vec2(hit.x, min(hit.y, 0.995)), lod).rgb); break;
      }
      last = step_; step_ *= GROW;
    }
    #endif
    float c = max(dot(-ray, n), 0.0), fres = 0.02 + 0.98 * pow(1.0 - max(c, 0.035 + 0.22 * uWaves * smoothstep(400.0, 10.0, d)), 5.0);
    float silt = 0.82 + 0.36 * fbm(w * vec2(0.05, 0.02) + vec2(0.01, 0.05) * uTime); vec3 body = uWater * uLight * silt;
    vec3 o = mix(body, m, clamp(fres, 0.0, 0.94));
    if (uSun.z > -0.5) { float g = max(dot(r, uSun), 0.0); o += uGlow * (0.8 * pow(g, 40.0) + 9.0 * pow(g, 700.0)) * fres; }
    return o;
  }
`;
const WATER_F = /* glsl */ `${COMMON}
  uniform sampler2D skyMap; uniform float uDrift; uniform vec2 uRange; varying vec3 vP;
${WATER}
  void main() {
    float f = dot(vP, uF); if (f < uRange.x || f >= uRange.y) discard;
    vec3 at = vP - uMove; float d = length(at); vec3 ray = at / d, o = waterAt(vP, ray, d);
    if (uMap > 0.0) { float dim = dot(o, vec3(0.3, 0.6, 0.1)); o = mix(o, vec3(0.045, 0.19, 0.40) * (0.65 + 1.2 * dim), uMap * 0.62); }
    o = air(o, vP, ray, d) * uGain; gl_FragColor = vec4(mix(o, uAir * 1.15 * uGain, uVeil), 1.0);
  }`;

const F = /* glsl */ `${COMMON}
  uniform sampler2D map, data, skyMap; uniform float uSky, uDrift; varying vec2 vUv; varying vec3 vP;
  #ifdef HIGH
${WATER}
  #endif
  void main() {
    vec3 at = vP - uMove; float d = length(at); vec3 ray = at / d;
    if (uSky > 0.5) { vec3 c = open(texture2D(skyMap, clamp(vUv + vec2(uDrift, 0.0), 0.002, 0.998)).rgb); c *= 1.0 - 0.42 * smoothstep(0.42, 0.02, vUv.y); // deeper overhead, where the title stands
      c = air(c, ray * FAR, ray, FAR) * uGain; gl_FragColor = vec4(mix(c, uAir * 1.15 * uGain, uVeil), 1.0); return; }
    if (texture2D(map, vUv, 3.0).a < 0.004) discard; // nothing of this slice near here: most of the screen, for most slices
    vec4 k = texture2D(data, vUv); vec2 u = vUv;
    if (k.b > 0.02 && uWind > 0.0) { vec2 w = uEye.xy + vP.xy; float h = clamp((k.g * 16.0 - 4.0 - 2.0) / 5.0, 0.0, 1.0); vec2 b = vec2(noise(w * 0.21 + vec2(1.3, 0.4) * uTime) - 0.5, noise(w * 0.33 + vec2(0.9, 1.5) * uTime + 5.0) - 0.5); u += b * k.b * (0.25 + h) * uWind * vec2(0.16, 0.07) / (max(d, 9.0) * uTan.x); }
    vec4 c = texture2D(map, u); if (c.a < 0.02) discard; vec3 o = open(c.rgb); vec2 w = uEye.xy + vP.xy; float height = k.g * 16.0 - 4.0 + (fbm(w * 0.11) - 0.5) * 0.5 * step(k.g, 0.6) * step(1.0, uLevel), road = ${ROAD};
    #ifdef HIGH
      // Seen from high above the water lies in the picture itself: there the ground is too far away for a surface of its own.
      if (height < uLevel) {
        float far = (uLevel - uEye.z - uMove.z) / min(ray.z, -0.01); vec3 q = uMove + ray * far; o = waterAt(q, ray, far);
        if (uMap > 0.0) { float dim = dot(o, vec3(0.3, 0.6, 0.1)); o = mix(o, vec3(0.045, 0.19, 0.40) * (0.65 + 1.2 * dim), uMap * 0.62); o = mix(o, vec3(0.55, 0.75, 0.95), smoothstep(0.25, 0.04, uLevel - height) * uMap * 0.25); }
        o = air(o, q, ray, far) * uGain; gl_FragColor = vec4(mix(o, uAir * 1.15 * uGain, uVeil), c.a); return;
      }
    #else
      if (height < uLevel - 0.18) discard; // under water
    #endif
    // A darker, wet band where the water has just been.
    o *= 1.0 - 0.45 * smoothstep(0.35, 0.0, height - uLevel) * step(0.5, uLevel) * step(height, 11.0);
    if (uMap > 0.0) {
      float edge = smoothstep(0.30, 0.04, abs(height - uLevel)) * step(height, 11.0), line = smoothstep(3.1, 2.4, road) * step(abs(height - 3.75), 0.55), dim = dot(o, vec3(0.3, 0.6, 0.1));
      o = mix(o, mix(vec3(dim), o, 0.45), uMap * 0.6); o = mix(o, vec3(0.55, 0.75, 0.95), edge * uMap * 0.35); o = mix(o, vec3(1.0, 0.62, 0.26) * 0.85, line * uMap * 0.8);
    }
    o = air(o, vP, ray, d) * uGain; gl_FragColor = vec4(mix(o, uAir * 1.15 * uGain, uVeil), c.a);
  }`;

const RAIN = /* glsl */ `attribute vec4 drop; uniform float uTime, uRain; uniform vec3 uVel; varying float vA; const float B = 0.36;
  void main() { vec3 p = drop.xyz * B + uVel * uTime * (0.85 + 0.3 * drop.w); p = mod(p - cameraPosition + 0.5 * B, B) - 0.5 * B + cameraPosition; float d = length(p - cameraPosition); p += uVel * 0.011 * position.y; vA = 0.30 * uRain * smoothstep(0.012, 0.05, d) * smoothstep(0.5 * B, 0.25 * B, d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;

const toWorld = (v: ArrayLike<number>, out: Vector3) => out.set(v[0]!, v[2]!, -v[1]!);

export const plate = (o: PlateShot): PictureScene => ({
  id: o.id, revealS: o.revealS, posterS: o.posterS, ground: [],
  pictures: (tier) => [`${o.name}-sky`, `${o.name}-all`, `${o.name}-all-d`, ...o.info.slices.flatMap((_, i, a) => [`${o.name}-${a.length - 1 - i}${tier === "low" ? "-s" : ""}`, `${o.name}-${a.length - 1 - i}-d`])],
  create: (s) => {
    const root = new Group(), low = s.tier === "low", P = o.info, vec = (a: number[]) => new Vector3(a[0], a[1], a[2]), R = vec(P.right), Up = vec(P.up), Fw = vec(P.forward);
    const U: Record<string, IUniform> = {
      uR: { value: R }, uU: { value: Up }, uF: { value: Fw }, uEye: { value: vec(P.eye) }, uTan: { value: new Vector2(P.tan[0], P.tan[1]) }, uSun: { value: P.sun ? vec(P.sun) : new Vector3(0, 0, -1) }, uLight: { value: vec(P.light).multiplyScalar(1 / Math.PI) }, uMove: { value: new Vector3() },
      uAir: { value: new Vector3() }, uGlow: { value: new Vector3() }, uWater: { value: new Vector3() }, uLevel: { value: 0 }, uWaves: { value: 0 }, uHaze: { value: 0 }, uMist: { value: 0 }, uMistTop: { value: 8 }, uWind: { value: 0 }, uTime: { value: 0 }, uMap: { value: 0 }, uVeil: { value: 0 }, uRain: { value: 0 }, uGain: { value: 1 }, uDrift: { value: 0 }, uFrame: { value: 0 },
      all: { value: picture(`${o.name}-all`) }, allData: { value: picture(`${o.name}-all-d`) }, skyMap: { value: picture(`${o.name}-sky`) }, uVel: { value: new Vector3(-0.012, -0.085, 0.006) },
    };
    /** A picture in one piece is one from high above. */
    const high = P.slices.length === 1, mats: ShaderMaterial[] = [], geo = new PlaneGeometry(1, 1, low ? 160 : 300, low ? 110 : 210), uv = geo.attributes.uv as BufferAttribute;
    // A little beyond the edge of the picture: nothing opens there when the camera turns.
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.12 - 0.06, uv.getY(i) * 1.12 - 0.06);
    const layer = (own: Record<string, IUniform>, order: number, sky = false) => {
      const m = new ShaderMaterial({ vertexShader: V, fragmentShader: F, uniforms: { ...U, uSky: { value: sky ? 1 : 0 }, uRange: { value: new Vector2(1, 2) }, map: { value: null }, data: { value: null }, ...own }, defines: high && !sky ? { HIGH: 1 } : {}, transparent: !sky, toneMapped: false }), mesh = new Mesh(geo, m);
      mesh.frustumCulled = false; mesh.renderOrder = order; mats.push(m); root.add(mesh);
    };
    layer({}, 0, true);
    const flat = new PlaneGeometry(2, 2);
    const water = (range: Vector2, order: number) => { const m = new ShaderMaterial({ vertexShader: WATER_V, fragmentShader: WATER_F, uniforms: { ...U, uRange: { value: range } }, defines: { REACH: low ? 9 : 12, GROW: low ? "1.9" : "1.62" }, transparent: true, side: DoubleSide, toneMapped: false }), mesh = new Mesh(flat, m); mesh.frustumCulled = false; mesh.renderOrder = order; mats.push(m); root.add(mesh); };
    P.slices.forEach((r, i, a) => { const k = a.length - 1 - i; if (!high) water(new Vector2(i === a.length - 1 ? 0 : a[i + 1]![1], i === 0 ? 1e6 : r[1]), i + 0.5); layer({ uRange: { value: new Vector2(r[0], r[1]) }, map: { value: picture(`${o.name}-${k}${low ? "-s" : ""}`) }, data: { value: picture(`${o.name}-${k}-d`) } }, i + 1); });
    const drops = low ? 900 : 2600, rg = new BufferGeometry(), rp = new Float32Array(drops * 6), rd = new Float32Array(drops * 8); let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < drops; i++) { rp[i * 6 + 4] = 1; const d = [rnd(), rnd(), rnd(), rnd()]; rd.set(d, i * 8); rd.set(d, i * 8 + 4); }
    rg.setAttribute("position", new BufferAttribute(rp, 3)); rg.setAttribute("drop", new BufferAttribute(rd, 4));
    const rainMat = new ShaderMaterial({ vertexShader: RAIN, fragmentShader: "varying float vA; void main() { gl_FragColor = vec4(vec3(0.62, 0.68, 0.74), vA); }", uniforms: U, transparent: true, depthWrite: false, toneMapped: false }), rain = new LineSegments(rg, rainMat); rain.frustumCulled = false; rain.renderOrder = 950; root.add(rain); mats.push(rainMat);
    const move = new Vector3(), dir = new Vector3(), side = new Vector3();
    return {
      root,
      update: (t: number, st: Stage) => {
        const w = { ...CALM, ...o.weather(t) }, c = o.cam(t), tall = st.tall, u = U;
        move.set(0, 0, 0).addScaledVector(R, c.right).addScaledVector(Up, c.up).addScaledVector(Fw, c.ahead); (u.uMove!.value as Vector3).copy(move);
        const yaw = ((c.yaw + (c.tallYaw ?? 0) * tall) * Math.PI) / 180, pitch = (c.pitch * Math.PI) / 180;
        dir.copy(Fw).multiplyScalar(Math.cos(yaw)).addScaledVector(side.copy(R), Math.sin(yaw)).addScaledVector(Up, Math.tan(pitch)).normalize();
        toWorld([move.x / M, move.y / M, move.z / M], st.cam.pos); toWorld([dir.x, dir.y, dir.z], st.cam.look).multiplyScalar(0.02).add(st.cam.pos);
        // As wide as the picture allows on a screen of any shape.
        const b = Math.min(Math.tan((c.fov * Math.PI) / 360), (0.93 * P.tan[0]!) / Math.max(1.2, st.aspect)); st.cam.fov = (Math.atan(b) * 360) / Math.PI; st.keepAspect = Math.min(1.6, (0.93 * P.tan[1]! * st.aspect) / b); st.near = 0.004; st.far = 900;
        st.craft.state.visible = false; st.light.key.intensity = 0; st.sky.on = false;
        for (const [k, v] of [["uAir", w.air], ["uGlow", w.glow], ["uWater", w.water]] as const) (u[k]!.value as Vector3).set(v[0], v[1], v[2]);
        u.uLevel!.value = w.level; u.uWaves!.value = w.waves; u.uHaze!.value = w.haze; u.uMist!.value = w.mist; u.uMistTop!.value = w.mistTop; u.uWind!.value = w.wind; u.uTime!.value = t; u.uMap!.value = w.map; u.uVeil!.value = clamp01(w.veil); u.uRain!.value = w.rain; u.uGain!.value = w.light; u.uDrift!.value = 0.0006 * t; (u.uFrame!.value as number) += 1;
        rain.visible = w.rain > 0.01;
        st.grade.exposure = 1; st.grade.vignette = lerp(0.30, 0.15, tall); st.grade.bloom = 0.14; st.grade.saturation = 1;
      },
      dispose: () => { geo.dispose(); flat.dispose(); rg.dispose(); mats.forEach((m) => m.dispose()); },
    };
  },
});
