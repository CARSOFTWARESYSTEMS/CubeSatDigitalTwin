// Earth with day/night terminator, clouds and an atmospheric rim, lit by the
// engine's Sun direction. Textures: NASA Blue Marble / Black Marble (public
// domain, see THIRD_PARTY_NOTICES.md). Surface orientation is illustrative:
// the L1 model has no Earth rotation (no ECEF), so the globe does not spin.
import { useEffect, useMemo } from "react";
import { AdditiveBlending, BackSide, Color, ShaderMaterial, SphereGeometry, SRGBColorSpace, TextureLoader, Vector3, type Texture } from "three";

export interface EarthTextures { day: string; night: string; clouds?: string }

// The logdepthbuf chunks keep these shaders consistent with the logarithmic depth
// buffer the true-scale stage uses (otherwise Earth and its shell z-fight).
const vert = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vNormalW; varying vec2 vUv; varying vec3 vPosW;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vPosW = w.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
    #include <logdepthbuf_vertex>
  }`;

const frag = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform sampler2D dayMap; uniform sampler2D nightMap; uniform sampler2D cloudMap;
  uniform vec3 sunDir; uniform float hasClouds; uniform float hasTex; uniform float exposure;
  varying vec3 vNormalW; varying vec2 vUv; varying vec3 vPosW;
  void main() {
    #include <logdepthbuf_fragment>
    vec3 n = normalize(vNormalW);
    float d = dot(n, normalize(sunDir));
    float dayMix = smoothstep(-0.12, 0.18, d);
    vec3 day = hasTex > 0.5 ? texture2D(dayMap, vUv).rgb : mix(vec3(0.05,0.18,0.42), vec3(0.18,0.35,0.16), step(0.55, fract(vUv.x*7.0+vUv.y*3.0)));
    vec3 night = hasTex > 0.5 ? texture2D(nightMap, vUv).rgb * vec3(1.0, 0.82, 0.55) * 1.6 : vec3(0.0);
    float cloud = hasClouds > 0.5 ? texture2D(cloudMap, vUv).r : 0.0;
    vec3 lit = day * (0.06 + 1.05 * max(d, 0.0));
    lit = mix(lit, vec3(1.0) * (0.08 + 1.1 * max(d, 0.0)), cloud * 0.85);
    vec3 col = mix(night * (1.0 - cloud), lit, dayMix);
    vec3 viewDir = normalize(cameraPosition - vPosW);
    float rim = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);
    col += vec3(0.35, 0.6, 1.0) * rim * (0.25 + 0.9 * smoothstep(-0.3, 0.4, d));
    gl_FragColor = vec4(col * exposure, 1.0);
  }`;

const atmVert = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vN; varying vec3 vP;
  void main() { vec4 w = modelMatrix * vec4(position,1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w;
    #include <logdepthbuf_vertex>
  }`;
const atmFrag = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec3 sunDir; varying vec3 vN; varying vec3 vP;
  void main() {
    #include <logdepthbuf_fragment>
    vec3 v = normalize(cameraPosition - vP);
    float f = pow(1.0 - abs(dot(v, normalize(vN))), 2.2);
    float lit = smoothstep(-0.35, 0.35, dot(normalize(vN), normalize(sunDir)));
    vec3 c = mix(vec3(0.15, 0.25, 0.6), vec3(0.45, 0.72, 1.0), lit);
    gl_FragColor = vec4(c, f * (0.25 + 0.75 * lit) * 0.9);
  }`;

export default function Earth({ radius, sunDir, textures, segments = 128, clouds = true }: { radius: number; sunDir: Vector3; textures: EarthTextures | null; segments?: number; clouds?: boolean }) {
  const maps = useMemo(() => {
    if (!textures || typeof document === "undefined") return null;
    const loader = new TextureLoader();
    const load = (url: string) => { const t = loader.load(url); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; };
    return { day: load(textures.day), night: load(textures.night), clouds: textures.clouds && clouds ? load(textures.clouds) : null } as { day: Texture; night: Texture; clouds: Texture | null };
  }, [textures, clouds]);
  const mat = useMemo(() => new ShaderMaterial({
    vertexShader: vert, fragmentShader: frag,
    uniforms: {
      dayMap: { value: maps?.day ?? null }, nightMap: { value: maps?.night ?? null }, cloudMap: { value: maps?.clouds ?? null },
      sunDir: { value: new Vector3(1, 0, 0) }, hasClouds: { value: maps?.clouds ? 1 : 0 }, hasTex: { value: maps ? 1 : 0 }, exposure: { value: 1 },
    },
  }), [maps]);
  const atm = useMemo(() => new ShaderMaterial({ vertexShader: atmVert, fragmentShader: atmFrag, uniforms: { sunDir: { value: new Vector3(1, 0, 0) } }, transparent: true, blending: AdditiveBlending, side: BackSide, depthWrite: false }), []);
  const geo = useMemo(() => new SphereGeometry(radius, segments, segments / 2), [radius, segments]);
  const atmGeo = useMemo(() => new SphereGeometry(radius * 1.025, segments, segments / 2), [radius, segments]);
  // Uniform updates are method calls on the uniform's Vector3 (allowed by the React Compiler lint).
  mat.uniforms.sunDir!.value.copy(sunDir);
  atm.uniforms.sunDir!.value.copy(sunDir);
  useEffect(() => () => { mat.dispose(); atm.dispose(); geo.dispose(); atmGeo.dispose(); if (maps) { maps.day.dispose(); maps.night.dispose(); maps.clouds?.dispose(); } }, [mat, atm, geo, atmGeo, maps]);
  return (
    <group>
      <mesh geometry={geo} material={mat} />
      <mesh geometry={atmGeo} material={atm} />
    </group>
  );
}

export const EARTH_SPACE_COLOR = new Color("#02040a");
