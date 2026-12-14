// The hardware material library with the presentation's extra controls, added to three's own PBR shaders through
// uniforms: a temperature tint per thermal node, an exaggerated vibration mode, a section plane behind which the part is
// drawn as a computational model, and x-ray / cutaway shells. The base library (hardware/materials.ts) is unchanged.
import { Color, DoubleSide, Matrix4, Plane, ShaderChunk, Vector3, Vector4, type Material, type MeshPhysicalMaterial, type MeshStandardMaterial } from "three";
import type { ThermalNodeKey } from "../CubeSat";
import { steadyShadows } from "./shadow";
import { createHardwareMaterials, disposeHardwareMaterials, type HardwareMaterials } from "../hardware/materials";

export type NodeKey = ThermalNodeKey | "battery";
export const NODE_KEYS: readonly NodeKey[] = ["+X", "-X", "+Y", "-Y", "+Z", "-Z", "frame", "inside", "battery"];

export const BANDS = 7;

export interface SharedUniforms {
  uBody: { value: Matrix4 };
  uBodyInv: { value: Matrix4 };
  /** Temperature tint strength, 0–1. */
  uHeat: { value: number };
  /** Vibration: bending amplitude (mm), board amplitude (mm), tint strength, sign of the phase. */
  uMode: { value: Vector4 };
  /** Computational-model look: mix, section plane z (mm), band half-width (mm), side (+1: above the plane). */
  uModel: { value: Vector4 };
  /** Level-of-detail offset of the images: the drawn picture is smaller than the one it is built into (temporal.ts). */
  uLod: { value: number };
  /** Light on the stack's assemblies: body z from, body z to, brightness. Outside every band: 1. */
  uBands: { value: Vector4[] };
}
export const sharedUniforms = (): SharedUniforms => ({
  uBody: { value: new Matrix4() }, uBodyInv: { value: new Matrix4() }, uHeat: { value: 0 }, uMode: { value: new Vector4() }, uModel: { value: new Vector4(0, -1e6, 6, 1) }, uLod: { value: 0 },
  uBands: { value: Array.from({ length: BANDS }, () => new Vector4(0, 0, 1, 0)) },
});

/** Bodies of the patched chunks. The mode shape is the first bending mode of a beam held at both ends, cos(πz/L),
 *  and the first mode of a plate held at its corners for the boards: shapes only, never a computed response. */
const VERT_DECL = /* glsl */ `uniform mat4 uBody, uBodyInv; uniform vec4 uMode; varying vec3 vBodyMm; varying float vModeA;\n`;
const VERT_PROJECT = /* glsl */ `
  vec4 mvPosition = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
  #endif
  vec4 ctWorld = modelMatrix * mvPosition;
  vBodyMm = ( uBodyInv * ctWorld ).xyz;
  {
    float bend = cos( 3.14159265 * clamp( vBodyMm.z / 340.5, -0.5, 0.5 ) );
    float plate = cos( 3.14159265 * clamp( vBodyMm.x / 100.0, -0.5, 0.5 ) ) * cos( 3.14159265 * clamp( vBodyMm.y / 100.0, -0.5, 0.5 ) );
    vModeA = clamp( abs( uMode.x ) > 0.0 ? bend * 0.8 : 0.0, 0.0, 1.0 ) + ( abs( uMode.y ) > 0.0 ? plate * 0.9 : 0.0 );
    if ( uMode.x != 0.0 || uMode.y != 0.0 ) ctWorld.xyz += mat3( uBody ) * vec3( uMode.x * bend * 0.6, uMode.x * bend * 0.8, uMode.y * plate );
  }
  mvPosition = viewMatrix * ctWorld;
  gl_Position = projectionMatrix * mvPosition;`;
const FRAG_DECL = /* glsl */ `uniform vec3 uTint; uniform float uHeat, uDim, uLod; uniform vec4 uBands[${BANDS}]; uniform vec4 uMode, uModel; varying vec3 vBodyMm; varying float vModeA;
  vec3 ctModeColour( float a ) { a = clamp( a, 0.0, 1.0 ); return a < 0.5 ? mix( vec3( 0.03, 0.10, 0.28 ), vec3( 0.22, 0.62, 0.86 ), a * 2.0 ) : mix( vec3( 0.22, 0.62, 0.86 ), vec3( 1.0, 0.62, 0.22 ), a * 2.0 - 1.0 ); }\n`;
const FRAG_COLOUR = /* glsl */ `#include <color_fragment>
  diffuseColor.rgb = mix( diffuseColor.rgb, uTint, uHeat * 0.88 );
  diffuseColor.rgb = mix( diffuseColor.rgb, ctModeColour( vModeA ), uMode.z * 0.85 );`;
const FRAG_METAL = /* glsl */ `#include <metalnessmap_fragment>
  metalnessFactor *= 1.0 - 0.9 * max( uHeat, uMode.z );`;
const FRAG_EMIT = /* glsl */ `#include <emissivemap_fragment>
  totalEmissiveRadiance += uTint * uHeat * 0.22 + ctModeColour( vModeA ) * uMode.z * 0.16;`;
const FRAG_OUT = /* glsl */ `#include <opaque_fragment>
  {
    float ctL = uDim;
    if ( uDim < 0.0 ) { ctL = 1.0; for ( int i = 0; i < ${BANDS}; i ++ ) if ( vBodyMm.z >= uBands[ i ].x && vBodyMm.z < uBands[ i ].y ) ctL = uBands[ i ].z; }
    gl_FragColor.rgb *= ctL;
  }
  if ( uModel.x > 0.0 ) {
    float ctD = ( vBodyMm.z - uModel.y ) * uModel.w;
    float ctK = uModel.x * smoothstep( 0.0, uModel.z, ctD );
    float ctF = pow( 1.0 - abs( dot( normalize( normal ), normalize( vViewPosition ) ) ), 2.2 );
    vec3 ctLook = vec3( 0.10, 0.30, 0.52 ) * ( 0.10 + 1.5 * ctF ) + 0.16 * gl_FragColor.rgb;
    float ctEdge = uModel.x * exp( - abs( ctD ) / ( uModel.z * 0.35 ) );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, ctLook, ctK ) + vec3( 0.30, 0.72, 1.0 ) * ctEdge * 1.3;
  }`;

/** `dim`: brightness of a shell; without it the material is lit by the band it lies in. */
export function patch(m: Material, shared: SharedUniforms, tint: { value: Color }, dim: { value: number } = { value: -1 }) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uTint: tint, uDim: dim });
    s.vertexShader = VERT_DECL + s.vertexShader.replace("#include <project_vertex>", VERT_PROJECT);
    s.fragmentShader = FRAG_DECL + s.fragmentShader
      .replace("#include <color_fragment>", FRAG_COLOUR).replace("#include <metalnessmap_fragment>", FRAG_METAL)
      .replace("#include <emissivemap_fragment>", FRAG_EMIT).replace("#include <opaque_fragment>", FRAG_OUT);
    s.fragmentShader = steadyShadows(s.fragmentShader);
    // Fine, regular detail (the cells' grid fingers) is filtered a little softer, so that it does not shimmer in motion.
    s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", ShaderChunk.map_fragment.replace("texture2D( map, vMapUv )", `texture2D( map, vMapUv, uLod${m.userData.ctSoft ? " + 0.7" : ""} )`));
  };
  m.customProgramCacheKey = () => (m.userData.ctSoft ? "ct-cinema-4s" : "ct-cinema-4");
  m.userData.ctCinema = true;
  return m;
}

const ON = { value: 1 };

/** Which thermal node a directly used (not shell) material belongs to: the pack's own materials, else "inside". */
const PACK = new Set(["cellWrap", "kapton", "fishPaper", "holder", "nickel"]);
/** Materials used by the harness only, so the harness can fade as one. */
export const HARNESS_MATS = ["jacketPwr", "jacketSig", "jacketData", "coax", "lacing"] as const;

export class CraftMaterials {
  readonly base: HardwareMaterials;
  readonly shared = sharedUniforms();
  readonly tint = Object.fromEntries(NODE_KEYS.map((k) => [k, { value: new Color("#888") }])) as Record<NodeKey, { value: Color }>;
  /** Brightness of each shell node. */
  readonly dim = Object.fromEntries(NODE_KEYS.map((k) => [k, { value: 1 }])) as Record<NodeKey, { value: number }>;
  /** World clipping planes of the cutaway: the region behind all three is removed. */
  readonly clip = [new Plane(new Vector3(-1, 0, 0), 1e3), new Plane(new Vector3(0, -1, 0), 1e3), new Plane(new Vector3(0, 0, -1), 1e3)];
  private readonly shells = new Map<string, Material>();
  readonly shellList: Material[] = [];

  constructor() {
    this.base = createHardwareMaterials();
    this.base.cell.userData.ctSoft = true;
    for (const [k, m] of Object.entries(this.base) as [string, MeshStandardMaterial][]) patch(m, this.shared, this.tint[PACK.has(k) ? "battery" : "inside"]);
    this.base.cell.iridescence = 0.35;
    // A plain shrink-wrap: the label's texture is stretched along the can, which shows in close-ups.
    { const w = this.base.cellWrap as MeshPhysicalMaterial; w.map?.dispose(); w.map = null; w.color.set("#0f6a88"); }
    // Machined plates are bead-blasted here: no mirror-like flashes under the key light.
    for (const k of ["aluminium", "aluminiumDark"] as const) { const m = this.base[k] as MeshPhysicalMaterial; m.roughness = 0.62; m.anisotropy = 0; m.color.multiplyScalar(0.62); }
  }

  /** Shell variant of a material for one thermal node: cut by the section planes and able to turn translucent. */
  shell = (node: NodeKey) => (m: Material): Material => {
    const key = `${node}|${m.uuid}`;
    let v = this.shells.get(key);
    if (!v) {
      v = patch(m.clone(), this.shared, this.tint[node], this.dim[node]);
      v.clippingPlanes = this.clip; v.clipIntersection = true; v.clipShadows = true; v.side = DoubleSide;
      v.transparent = true; v.forceSinglePass = true;
      this.shells.set(key, v); this.shellList.push(v);
    }
    return v;
  };

  /** A material of the library for other hardware in a scene, with its own brightness. Disposed with the library. */
  plain(key: keyof HardwareMaterials, dim: { value: number } = ON): Material {
    const m = patch(this.base[key].clone(), this.own, this.tint.inside, dim);
    this.extra.push(m);
    return m;
  }
  private readonly own = sharedUniforms();
  private readonly extra: Material[] = [];

  setShellOpacity(o: number) {
    // Solid shells are drawn as solid: nearest first, hiding what is behind them, with no sorting that could change from one
    // frame to the next.
    const clear = o < 0.999;
    for (const m of this.shellList) { m.opacity = o; m.transparent = clear; m.depthWrite = !clear; }
  }

  dispose() { this.shells.forEach((m) => m.dispose()); this.extra.forEach((m) => m.dispose()); disposeHardwareMaterials(this.base); }
}
