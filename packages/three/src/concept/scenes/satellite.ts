// A real place seen by a real satellite: the flood of May 2022 in the Brahmaputra valley, Assam, India, and the same
// fields in the dry season before it (Copernicus Sentinel-2, 10 m per picture element; scripts/concept-plates/satellite.py).
// Nothing of it was taken by CT-REF-3U, and the film says so. What the mission would add is drawn over the images: the
// strip of one pass, coarser picture elements made from the image itself, and a map of water made from its colours.
// Distances in kilometres from the middle of the picture: x east, z south.
import { ClampToEdgeWrapping, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, Vector4, type IUniform } from "three";
import { cameraTrack, clamp01, lerp, type CamState } from "../../cinema/timeline";
import { picture, type PictureScene } from "../pictures";

/** Width of the picture and of its wider surroundings, km. */
const SIZE = 25.6, WIDE = 61.44;

export interface SatelliteState {
  /** 0: the dry season, 1: the flood. With `wipe` the two share the picture along a line, km east: the flood is west of it. */ date: number; wipe: number | null;
  /** Size of one picture element, m: from, to, how far. As taken: 10. */ pix: readonly [number, number, number]; map: number;
  /** West and east edge and the line reached, km; strength. */ strip: readonly [number, number, number, number];
  /** One image taken: middle (km east, south), half its width and height; how far the rest has given way. */ frame: readonly [number, number, number, number]; framed: number;
  /** Cloud that the camera comes out of or goes into. */ veil: number;
}
const PLAIN: SatelliteState = { date: 1, wipe: null, pix: [10, 10, 1], map: 0, strip: [0, 0, 0, 0], frame: [0, 0, 1, 1], framed: 0, veil: 0 };
export interface SatelliteShot { id: string; posterS: number; revealS: number; cam: (t: number, out: CamState) => unknown; state: (t: number) => Partial<SatelliteState>; /** On a phone held upright: moves the view, km east and south, and nearer. */ portrait?: readonly [number, number, number]; light?: number; /** Also shows the dry season. */ dry?: true }

/** A flight in one piece: time, height (km), the point below (km east, south), how far the view leans north. The height changes by the same share in equal times, as the eye expects, and the speed never jumps. */
export function fly(keys: readonly (readonly [t: number, h: number, x: number, z: number, lean: number])[], fov = 34) {
  const track = cameraTrack(keys.map(([t, h, x, z, lean]) => ({ t, pos: [Math.log(h), x, z], look: [lean, 0, 0], fov })));
  return (t: number, out: CamState) => { track(t, out); const h = Math.exp(out.pos.x), x = out.pos.y, z = out.pos.z, lean = out.look.x; out.pos.set(x, h, z + h * lean); out.look.set(x, 0, z); return out; };
}

const FRAG = /* glsl */ `
  uniform sampler2D flood, dry, mapT, wideT; uniform vec3 uPix, uGo; uniform vec2 uLook; uniform vec4 uFrame; uniform float uFramed, uDate, uWipe, uMap, uVeil, uTime, uLight; uniform vec4 uStrip; uniform vec3 uEye; uniform vec2 uGrid; varying vec3 vP; varying vec4 vC;
  // The file holds the finished tones; the film's tone curve undone.
  vec3 open(vec3 c) {
    c = mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, step(c, vec3(0.04045)));
    const mat3 BI = mat3(0.643038, 0.059269, 0.005962, 0.311187, 0.931436, 0.063929, 0.045775, 0.009295, 0.930118), AI = mat3(1.764741, -0.147028, -0.036337, -0.675778, 1.160252, -0.162436, -0.088963, -0.013224, 1.198773);
    vec3 y = clamp(BI * c, 0.0, 0.975), p = 0.0245786 - 0.4329510 * y, q = 1.0 - 0.983729 * y; return max(AI * ((-p + sqrt(max(p * p + 4.0 * q * (0.000090537 + 0.238081 * y), 0.0))) / (2.0 * q)), 0.0);
  }
  // Smooth between the picture elements when the camera is closer than they are (Catmull-Rom).
  vec3 fine(sampler2D s, vec2 uv) {
    vec2 p = uv * uGrid, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w = w1 + w2; vec2 a = (c - 1.0) / uGrid, b = (c + w2 / w) / uGrid, d = (c + 2.0) / uGrid;
    return max((texture2D(s, vec2(b.x, a.y)).rgb * w.x * w0.y + texture2D(s, vec2(a.x, b.y)).rgb * w0.x * w.y + texture2D(s, b).rgb * w.x * w.y + texture2D(s, vec2(d.x, b.y)).rgb * w3.x * w.y + texture2D(s, vec2(b.x, d.y)).rgb * w.x * w3.y) / (w.x * w0.y + w0.x * w.y + w.x * w.y + w3.x * w.y + w.x * w3.y), 0.0);
  }
  float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  // Larger picture elements: each is one texel of a smaller copy of the image, with an edge as soft as one point of the screen.
  vec3 coarse(vec2 uv, float size, vec2 fw) {
    if (size < 10.5) return fine(flood, uv);
    float n = floor(${(SIZE * 1000).toFixed(1)} / size + 0.5), lod = log2(uGrid.x / n); vec2 p = uv * n, i = floor(p + 0.5), w = max(fw * n, vec2(1e-5)); return textureLod(flood, (i + clamp((p - i) / w, -0.5, 0.5)) / n, lod).rgb;
  }
  vec3 at(vec2 uv, vec2 m, vec2 fw) {
    float k = uWipe < -90.0 ? uDate : step(m.x, uWipe); vec3 a, b; float texel = max(fw.x, fw.y);
    if (max(uPix.x, uPix.y) > 10.5) return mix(coarse(uv, uPix.x, fw), coarse(uv, uPix.y, fw), uPix.z);
    // While the ground moves past, the shutter is open: each point of the screen gathers what crosses it in that time.
    vec2 go = (uGo.xy + (m - uLook) * uGo.z) / ${SIZE}; float steps = length(go / max(fw, vec2(1e-7)));
    if (steps > 0.4) {
      float j = h(gl_FragCoord.xy + 17.0 * mod(uTime * 60.0, 61.0)), lod = max(0.0, log2(texel * uGrid.x)) + 0.35 * smoothstep(0.4, 2.0, steps); vec3 s = vec3(0.0);
      for (int i = 0; i < 8; i++) { vec2 u = uv + go * ((float(i) + j) / 8.0 - 0.5); s += k > 0.5 ? textureLod(flood, u, lod).rgb : textureLod(dry, u, lod).rgb; }
      return s / 8.0;
    }
    a = k > 0.001 ? (texel * uGrid.x < 1.0 ? fine(flood, uv) : texture2D(flood, uv).rgb) : vec3(0.0); b = k < 0.999 ? (texel * uGrid.x < 1.0 ? fine(dry, uv) : texture2D(dry, uv).rgb) : vec3(0.0); return mix(b, a, k);
  }
  void main() {
    vec2 m = vP.xz, uv = m / ${SIZE} + 0.5, e = min(uv, 1.0 - uv), fw = fwidth(uv); float in_ = smoothstep(0.0, 0.035, min(e.x, e.y)), shut = uWipe < -90.0 ? uDate : 1.0;
    vec3 c = texture2D(wideT, m / ${WIDE} + 0.5).rgb; if (in_ > 0.0) c = mix(c, at(clamp(uv, 0.0, 1.0), m, fw), in_);
    // The air between takes contrast and adds blue; a little of it is taken away again, as for every picture of this kind.
    // All that is drawn over the image is mixed in its finished tones; only then is the film's curve undone.
    c = clamp((c - 0.035) * 1.07, 0.0, 1.0) * 0.90; float dim = dot(c, vec3(0.3, 0.6, 0.1));
    if (uMap > 0.0) {
      vec4 k = texture2D(mapT, uv); float flooded = smoothstep(0.35, 0.65, k.r) * in_, line = smoothstep(0.30, 0.75, k.b) * in_, w = fwidth(k.r) + 1e-4, shore = smoothstep(1.5, 0.3, abs(k.r - 0.5) / w) * in_ * smoothstep(1.6, 0.7, max(fw.x, fw.y) * uGrid.x);
      vec3 q = mix(mix(vec3(dim), c, 0.40) * 0.66, vec3(0.085, 0.30, 0.52) * (0.62 + 0.62 * dim), flooded); q = mix(q, vec3(0.62, 0.80, 0.94), shore * 0.40); q = mix(q, vec3(1.0, 0.70, 0.30), line); c = mix(c, q, uMap);
    }
    if (uStrip.w > 0.0) {
      float px = fwidth(m.x) + 1e-5, s = smoothstep(uStrip.x - px, uStrip.x + px, m.x) * smoothstep(uStrip.y + px, uStrip.y - px, m.x), seen = s * smoothstep(uStrip.z + px, uStrip.z - px, m.y), edge = smoothstep(1.8 * px, 0.3 * px, min(abs(m.x - uStrip.x), abs(m.x - uStrip.y))) * step(m.y, uStrip.z), head = smoothstep(2.2 * px, 0.4 * px, abs(m.y - uStrip.z)) * s;
      c = mix(c, mix(mix(vec3(dim), c, 0.15) * vec3(0.40, 0.45, 0.52), c, seen), uStrip.w); c = mix(c, vec3(0.92, 0.96, 1.0), uStrip.w * max(0.50 * edge, 0.9 * head));
    }
    if (uFramed > 0.0) { vec2 q = abs(m - uFrame.xy) - uFrame.zw; float px = fwidth(m.x) + 1e-5, r = max(q.x, q.y); c = mix(c, mix(vec3(dim), c, 0.45) * 0.42, uFramed * smoothstep(-px, px, r)); c = mix(c, vec3(0.95, 0.97, 1.0), 0.85 * uFramed * smoothstep(1.8 * px, 0.4 * px, abs(r))); }
    if (uWipe > -90.0) { float px = fwidth(m.x) + 1e-5; c = mix(c, vec3(0.95, 0.97, 1.0), 0.85 * smoothstep(1.8 * px, 0.3 * px, abs(m.x - uWipe))); }
    // Darker towards the top and at the foot, where the title, the logo and the source of the image stand.
    c *= 1.0 - smoothstep(0.05, 1.0, vC.y / vC.w) * (0.26 + 0.26 * smoothstep(0.5, -0.7, vC.x / vC.w)); c *= 1.0 - 0.42 * smoothstep(-0.45, -0.95, vC.y / vC.w); vec3 o = open(c);
    vec3 ray = normalize(vP - uEye); float far = length(vP - uEye), haze = 1.0 - exp(-0.010 * far * (1.0 + 1.6 * (1.0 - abs(ray.y)))); o = mix(o, vec3(0.30, 0.40, 0.55), 0.55 * haze); o *= uLight;
    if (uVeil > 0.0) { vec2 p = ray.xz / max(0.25, -ray.y) * 2.4 + vec2(0.0, 0.35 * uTime); float a = 0.5 * n(p) + 0.28 * n(p * 2.1 + 3.1) + 0.15 * n(p * 4.3 + 7.7); o = mix(o, vec3(0.42, 0.47, 0.51) * (0.86 + 0.26 * a), smoothstep(0.0, 1.0, uVeil * 1.9 - 0.9 * a)); }
    gl_FragColor = vec4(o, 1.0);
  }`;

export const satellite = (o: SatelliteShot): PictureScene => ({
  id: o.id, revealS: o.revealS, posterS: o.posterS, ground: [], turns: 0.05,
  pictures: (tier) => { const s = tier === "low" ? "-s" : ""; return [`sat-flood${s}`, ...(o.dry ? [`sat-dry${s}`] : []), "sat-map", "sat-wide"]; },
  create: (st) => {
    const root = new Group(), low = st.tier === "low" ? "-s" : "", geo = new PlaneGeometry(400, 400).rotateX(-Math.PI / 2), grid = low ? 1280 : 2560;
    const tex = (n: string) => { const t = picture(n); t.wrapS = t.wrapT = ClampToEdgeWrapping; return { value: t }; };
    const U: Record<string, IUniform> = { flood: tex(`sat-flood${low}`), dry: tex(o.dry ? `sat-dry${low}` : `sat-flood${low}`), mapT: tex("sat-map"), wideT: tex("sat-wide"), uDate: { value: 1 }, uWipe: { value: -100 }, uPix: { value: new Vector3(10, 10, 1) }, uFrame: { value: new Vector4(0, 0, 1, 1) }, uFramed: { value: 0 }, uGo: { value: new Vector3() }, uLook: { value: new Vector2() }, uMap: { value: 0 }, uVeil: { value: 0 }, uTime: { value: 0 }, uLight: { value: 1 }, uStrip: { value: new Vector4() }, uEye: { value: new Vector3() }, uGrid: { value: new Vector2(grid, grid) } };
    const mat = new ShaderMaterial({ vertexShader: "varying vec3 vP; varying vec4 vC; void main() { vP = position; vC = gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }", fragmentShader: FRAG, uniforms: U, toneMapped: false }), mesh = new Mesh(geo, mat); mesh.frustumCulled = false; root.add(mesh);
    const cam = o.cam, [px, pz, near] = o.portrait ?? [0, 0, 1];
    const was = { t: 1e9, x: 0, z: 0, h: 1 };
    return {
      root,
      update: (t, s) => {
        const w = { ...PLAIN, ...o.state(t) }, u = U; cam(t, s.cam);
        // Movement since the frame before, over a shutter of 60 % of it. A picture that stands still is sharp.
        const dt = t - was.t, on = dt > 1e-4 && dt < 0.12 ? 0.6 * Math.min(1, 0.034 / dt) : 0, l = s.cam.look, high = s.cam.pos.y; (u.uGo!.value as Vector3).set(on * (l.x - was.x), on * (l.z - was.z), on * Math.log(high / was.h)); (u.uLook!.value as Vector2).set(l.x + px * s.tall, l.z + pz * s.tall); Object.assign(was, { t, x: l.x, z: l.z, h: high });
        s.cam.pos.x += px * s.tall; s.cam.look.x += px * s.tall; s.cam.pos.z += pz * s.tall; s.cam.look.z += pz * s.tall; s.cam.pos.sub(s.cam.look).multiplyScalar(lerp(1, near, s.tall)).add(s.cam.look);
        s.camUp.set(0, 0, -1); s.near = 0.05; s.far = 500; s.keepAspect = lerp(1.5, 0.75, s.tall); s.craft.state.visible = false; s.light.key.intensity = 0; s.sky.on = false;
        u.uDate!.value = w.date; u.uWipe!.value = w.wipe === null ? -100 : w.wipe; (u.uPix!.value as Vector3).set(...w.pix); (u.uFrame!.value as Vector4).set(...w.frame); u.uFramed!.value = w.framed; u.uMap!.value = w.map; u.uVeil!.value = clamp01(w.veil); u.uTime!.value = t; u.uLight!.value = o.light ?? 1; (u.uStrip!.value as Vector4).set(...w.strip); (u.uEye!.value as Vector3).copy(s.cam.pos);
        s.grade.exposure = 1; s.grade.vignette = 0.28; s.grade.bloom = 0.08; s.grade.saturation = 1;
      },
      dispose: () => { geo.dispose(); mat.dispose(); },
    };
  },
});
