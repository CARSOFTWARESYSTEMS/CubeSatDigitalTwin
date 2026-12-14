// Shadow edges without noise. three.js turns its few shadow samples by a different angle at every pixel; on moving
// hardware that grain crawls. The same disk with more samples at a fixed angle is smooth and still.
import { ShaderChunk } from "three";

const steady = (taps: number) => {
  const src = ShaderChunk.shadowmap_pars_fragment, a = src.indexOf("float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;"), b = src.indexOf("return mix( 1.0, shadow, shadowIntensity );", a);
  if (a < 0 || b < 0) return src; // another three.js version: its own filter
  const end = src.lastIndexOf("}", b);
  return `${src.slice(0, a)}shadow = 0.0;\n for ( int i = 0; i < ${taps}; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, ${taps}, 0.7 ) * radius, shadowCoord.z ) );\n shadow /= ${taps}.0;\n ${src.slice(end)}`;
};
const CHUNK = steady(12);
export const steadyShadows = (fragmentShader: string) => fragmentShader.replace("#include <shadowmap_pars_fragment>", CHUNK);
