// PBR material library for CT-REF-3U hardware (H0-3D-ASSET-PIPELINE §5): one shared
// instance per material class, created once per model and disposed with it.
import { Color, DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial, type Material, type Texture } from "three";
import { cellTexture, cellWrapTexture, headerTopTexture, heaterTexture, jacketTexture, machinedRoughness, rbfTexture, windingTexture } from "./textures";

/** Thin-film interference strength of the cell coverglass AR coating (dropped in economy shading). */
export const CELL_IRIDESCENCE = 0.55;

const std = (color: string, metalness: number, roughness: number, extra: Partial<MeshStandardMaterial> = {}) =>
  Object.assign(new MeshStandardMaterial({ color: new Color(color), metalness, roughness }), extra);
const phys = (color: string, metalness: number, roughness: number, extra: Record<string, unknown> = {}) =>
  new MeshPhysicalMaterial({ color: new Color(color), metalness, roughness, ...extra });

export function createHardwareMaterials() {
  const rough = machinedRoughness() ?? undefined;
  const cellMap = cellTexture() ?? undefined;
  if (cellMap) { cellMap.repeat.set(1 / 80, 1 / 40); cellMap.offset.set(0.5, 0.5); }
  const wrap = cellWrapTexture() ?? undefined;
  const winding = windingTexture() ?? undefined;
  if (winding) winding.repeat.set(10, 1);
  const coilWinding = windingTexture() ?? undefined;
  if (coilWinding) coilWinding.repeat.set(60, 1);
  const jackets = {
    pwr: jacketTexture("#b3261e", "#16161a"), sig: jacketTexture("#e8e6e0", "#2a6fb3"), data: jacketTexture("#e8e6e0", "#2f8a4f"),
  };
  return {
    // Structure
    railAnodised: phys("#4a4f57", 0.75, 0.42, { clearcoat: 0.15, clearcoatRoughness: 0.5, envMapIntensity: 1.0 }),
    aluminium: phys("#c9ced6", 1, 0.3, { roughnessMap: rough, anisotropy: 0.6, envMapIntensity: 1.15 }),
    aluminiumDark: phys("#9aa1ab", 1, 0.38, { roughnessMap: rough, envMapIntensity: 1.0 }),
    anodisedBlack: phys("#1d1f23", 0.6, 0.45, { clearcoat: 0.2, clearcoatRoughness: 0.4 }),
    stainless: phys("#d5d8dc", 1, 0.22, { envMapIntensity: 1.2 }),
    socket: std("#0b0c0e", 0.4, 0.6),
    // Solar
    cell: phys("#ffffff", 0.35, 0.22, { map: cellMap, clearcoat: 1, clearcoatRoughness: 0.035, iridescence: CELL_IRIDESCENCE, iridescenceIOR: 1.38, iridescenceThicknessRange: [220, 480], envMapIntensity: 1.45, ...(cellMap ? {} : { color: new Color("#16204a") }) }),
    interconnect: phys("#e7e9ec", 1, 0.18),
    bypassDiode: std("#2b3a63", 0.4, 0.3),
    // Electronics
    epoxy: std("#141518", 0.05, 0.62),
    marking: std("#5d6066", 0.05, 0.5),
    ceramic: std("#a98a62", 0.05, 0.55),
    resistor: std("#16171a", 0.05, 0.5),
    thermistor: std("#3a3a3c", 0.05, 0.5),
    tin: phys("#dfe2e6", 1, 0.25),
    gold: phys("#e2b65a", 1, 0.2),
    inductor: std("#2c2d30", 0.25, 0.55),
    metalLid: phys("#cfd3d8", 1, 0.28),
    tantalum: std("#2a2016", 0.05, 0.5),
    connectorWhite: std("#e9e1cf", 0, 0.65),
    connectorBlack: std("#1a1a1c", 0, 0.55),
    headerBody: std("#ffffff", 0, 0.55, { map: headerTopTexture() ?? undefined }),
    shield: phys("#c7ccd2", 1, 0.32, { envMapIntensity: 1.15 }),
    photodiode: std("#efeae0", 0, 0.5),
    glassDark: phys("#07090d", 0, 0.04, { clearcoat: 1, envMapIntensity: 1.6 }),
    rfGold: phys("#d9ae55", 1, 0.22),
    fr4Edge: std("#b3a66a", 0, 0.7),
    // Power and ADCS
    cellWrap: phys("#ffffff", 0.05, 0.32, { map: wrap, clearcoat: 0.7, clearcoatRoughness: 0.15, ...(wrap ? {} : { color: new Color("#137897") }) }),
    nickel: phys("#d9dbde", 1, 0.3),
    fishPaper: std("#e6e1d4", 0, 0.8),
    holder: std("#151517", 0, 0.7),
    kapton: phys("#ffffff", 0, 0.28, { map: heaterTexture() ?? undefined, clearcoat: 0.8, clearcoatRoughness: 0.15, transparent: true, opacity: 0.94, side: DoubleSide }),
    kaptonTape: phys("#d0841a", 0, 0.3, { transparent: true, opacity: 0.9, clearcoat: 0.8 }),
    copperWinding: phys("#ffffff", 1, 0.32, { map: winding, anisotropy: 0.7 }),
    coilWinding: phys("#ffffff", 1, 0.32, { map: coilWinding, anisotropy: 0.7 }),
    ferrite: std("#2c2c2e", 0.3, 0.6),
    heatShrink: std("#111214", 0, 0.5),
    flywheel: phys("#d9dde2", 1, 0.18),
    statorCopper: phys("#c27a45", 1, 0.3),
    magnet: std("#3d3f44", 0.6, 0.35),
    // Comms
    tape: phys("#e5e8ec", 1, 0.16, { side: DoubleSide, envMapIntensity: 1.3 }),
    delrin: std("#121214", 0, 0.5),
    nylonLine: std("#f2efe6", 0, 0.6),
    // Harness
    jacketPwr: std("#ffffff", 0, 0.5, { map: jackets.pwr ?? undefined }),
    jacketSig: std("#ffffff", 0, 0.5, { map: jackets.sig ?? undefined }),
    jacketData: std("#ffffff", 0, 0.5, { map: jackets.data ?? undefined }),
    coax: phys("#6b4a2b", 0, 0.35, { clearcoat: 0.5 }),
    lacing: std("#121214", 0, 0.6),
    // Ground configuration
    rbfRed: phys("#c8102e", 0.6, 0.35, { clearcoat: 0.6 }),
    rbfStreamer: std("#ffffff", 0, 0.7, { map: rbfTexture() ?? undefined, side: DoubleSide }),
  };
}

export type HardwareMaterials = ReturnType<typeof createHardwareMaterials>;

export function disposeHardwareMaterials(m: HardwareMaterials) {
  const seen = new Set<Texture>();
  for (const mat of Object.values(m) as Material[]) {
    for (const k of ["map", "roughnessMap", "metalnessMap"] as const) {
      const t = (mat as MeshStandardMaterial)[k];
      if (t && !seen.has(t)) { seen.add(t); t.dispose(); }
    }
    mat.dispose();
  }
}

/** Transparent variant for x-ray and ghosting. */
export function ghostVariant(m: Material, opacity = 0.12): Material {
  const c = m.clone();
  c.transparent = true;
  c.opacity = opacity;
  c.depthWrite = false;
  c.needsUpdate = true;
  return c;
}
