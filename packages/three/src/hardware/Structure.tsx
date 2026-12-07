// Primary structure (CDS Rev 14.1): L-section hard-anodised rails with solid feet,
// machined side frames, ribs, end plates, stack rods with hex spacers and nuts,
// panel fasteners, deployment switches, separation springs and the RBF port/pin.
import { useEffect, useMemo } from "react";
import { InstancedMesh, Matrix4, type Material } from "three";
import { BOARDS, PANEL_PARTS, PC104, PC104_HOLES, RBF, STRUCTURE, ADCS_MODULE, FACE_AXES, FACE_KEYS } from "@cubetwin/core";
import { endPlateGeometry, hexPrism, railFootGeometry, railGeometry, sideFrameGeometry, unitBox, unitCylinder } from "./geometry";
import type { HardwareMaterials } from "./materials";

const GEO = { hex: hexPrism(), cyl: unitCylinder(24), box: unitBox() };
/** +Z end plate centre: 2 mm lower than −Z so the antenna deployer board sits on it inside the rail ends. */
export const PZ_PLATE_Z = STRUCTURE.endPlateInnerZ + STRUCTURE.endPlateThickness / 2 - 2;
const ANTENNA_TOP_Z = 167.82;

function Instances({ geo, material, matrices, id }: { geo: keyof typeof GEO; material: Material; matrices: Matrix4[]; id: string | string[] }) {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(GEO[geo], material, matrices.length);
    matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.userData.instanceIds = Array.isArray(id) ? id : matrices.map(() => id);
    return m;
  }, [geo, material, matrices, id]);
  useEffect(() => () => mesh.dispose(), [mesh]);
  return <primitive object={mesh} />;
}

const M = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0) =>
  new Matrix4().makeTranslation(x, y, z).multiply(new Matrix4().makeRotationX(rx)).multiply(new Matrix4().makeRotationY(ry)).multiply(new Matrix4().makeScale(sx, sy, sz));

/** Stack spacer segments (z0, z1) between the boards and the bracket on each rod, mm. */
function spacerSegments(): [number, number][] {
  const t = PC104.thicknessMm;
  const levels = [...BOARDS.filter((b) => b.outline === "pc104").map((b) => b.z), ADCS_MODULE.bracketTopZ].sort((a, b) => a - b);
  const segs: [number, number][] = [[-STRUCTURE.endPlateInnerZ, levels[0]! - t]];
  for (let i = 0; i < levels.length - 1; i++) {
    const lo = levels[i]!, hiBottom = levels[i + 1]! - (levels[i + 1] === ADCS_MODULE.bracketTopZ ? ADCS_MODULE.bracketThickness : t);
    if (hiBottom - lo > 0.5) segs.push([lo, hiBottom]);
  }
  return segs;
}

export interface StructureProps { mats: HardwareMaterials; shell: (m: Material) => Material; groundConfig?: boolean }

export default function Structure({ mats, shell, groundConfig = false }: StructureProps) {
  const g = useMemo(() => ({ rail: railGeometry(), foot: railFootGeometry(), side: sideFrameGeometry(), mz: endPlateGeometry("mz"), pz: endPlateGeometry("pz") }), []);
  useEffect(() => () => Object.values(g).forEach((x) => x.dispose()), [g]);
  const H = STRUCTURE.halfOuter, a = STRUCTURE.railLeg, foot = STRUCTURE.railFootLength, len = STRUCTURE.railLength;
  const corners: [number, number][] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const inst = useMemo(() => {
    const segs = spacerSegments();
    const spacers: Matrix4[] = [], spacerIds: string[] = [];
    PC104_HOLES.forEach(([x, y], i) => segs.forEach(([z0, z1]) => { spacers.push(M(x, y, (z0 + z1) / 2, 5.0, 5.0, z1 - z0)); spacerIds.push(`structure/spacer-${i + 1}`); }));
    const nuts = PC104_HOLES.flatMap(([x, y]) => [M(x, y, -24 + 1.2, 5.5, 5.5, 2.4), M(x, y, PZ_PLATE_Z - STRUCTURE.endPlateThickness / 2 - 1.2, 5.5, 5.5, 2.4)]);
    const nutIds = PC104_HOLES.flatMap((_, i) => [`structure/nut-${i + 1}`, `structure/nut-${i + 1}`]);
    const rodLo = -(STRUCTURE.endPlateInnerZ + STRUCTURE.endPlateThickness), rodHi = PZ_PLATE_Z + STRUCTURE.endPlateThickness / 2;
    const rods = PC104_HOLES.map(([x, y]) => M(x, y, (rodLo + rodHi) / 2, 3, 3, rodHi - rodLo));
    const rodIds = PC104_HOLES.map((_, i) => `structure/stack-rod-${i + 1}`);
    // Panel screws: 8 per panel at the panel ends (outside the cell area); 4 per end plate.
    const heads: Matrix4[] = [], sockets: Matrix4[] = [];
    for (const f of FACE_KEYS) {
      const { n, w } = FACE_AXES[f];
      for (const z of [-158, -128, 128, 158]) for (const u of [-38.5, 38.5]) {
        const out = PANEL_PARTS.outerMm + 0.7;
        const x = n[0] * out + w[0] * u, y = n[1] * out + w[1] * u;
        const rx = n[1] !== 0 ? Math.PI / 2 : 0, ry = n[0] !== 0 ? Math.PI / 2 : 0;
        heads.push(M(x, y, z, 4.4, 4.4, 1.4, rx, ry));
        sockets.push(M(x + n[0] * 0.74, y + n[1] * 0.74, z, 1.8, 1.8, 0.1, rx, ry)); // 0.09 mm proud of the head
      }
    }
    for (const s of [-1, 1]) for (const [x, y] of [[-36, -36], [36, -36], [36, 36], [-36, 36]] as const) {
      const z = s < 0 ? -(STRUCTURE.endPlateInnerZ + STRUCTURE.endPlateThickness + 0.7) : ANTENNA_TOP_Z + 0.7;
      heads.push(M(x, y, z, 4.4, 4.4, 1.4)); sockets.push(M(x, y, z + s * 0.74, 1.8, 1.8, 0.1));
    }
    return { spacers, spacerIds, nuts, nutIds, rods, rodIds, heads, sockets };
  }, []);
  const ribs: [number, number][] = [];
  for (const z of STRUCTURE.ribZ) for (const s of [1, -1]) ribs.push([s, z]);
  const epZ = STRUCTURE.endPlateInnerZ + STRUCTURE.endPlateThickness / 2;
  const endZ = -len / 2;
  return (
    <group>
      {corners.map(([sx, sy], i) => (
        <group key={i} rotation={[0, 0, Math.atan2(sy, sx) - Math.PI / 4]} userData={{ hwId: `structure/rail-${i + 1}` }}>
          <mesh geometry={g.rail} material={shell(mats.railAnodised)} userData={{ hwId: `structure/rail-${i + 1}` }} />
          {[-1, 1].map((s) => <mesh key={s} geometry={g.foot} material={shell(mats.railAnodised)} position={[H - a / 2, H - a / 2, s * (len / 2 - foot / 2)]} userData={{ hwId: `structure/rail-${i + 1}` }} />)}
        </group>
      ))}
      {([[1, "py"], [-1, "my"]] as const).map(([s, k]) => (
        <mesh key={k} geometry={g.side} material={shell(mats.aluminium)} position={[0, s > 0 ? H : -H + STRUCTURE.sideFrameThickness, 0]} userData={{ hwId: `structure/side-frame-${k}` }} />
      ))}
      {ribs.map(([s, z], i) => <mesh key={i} geometry={GEO.box} material={shell(mats.aluminium)} position={[s * (H - 0.75), 0, z]} scale={[1.5, 83, STRUCTURE.ribWidth]} userData={{ hwId: `structure/rib-${i + 1}` }} />)}
      <mesh geometry={g.mz} material={shell(mats.aluminiumDark)} position={[0, 0, -epZ]} userData={{ hwId: "structure/end-plate-mz" }} />
      <mesh geometry={g.pz} material={shell(mats.aluminiumDark)} position={[0, 0, PZ_PLATE_Z]} userData={{ hwId: "structure/end-plate-pz" }} />
      <Instances geo="cyl" material={mats.stainless} matrices={inst.rods} id={inst.rodIds} />
      <Instances geo="hex" material={mats.aluminium} matrices={inst.spacers} id={inst.spacerIds} />
      <Instances geo="hex" material={mats.stainless} matrices={inst.nuts} id={inst.nutIds} />
      <Instances geo="cyl" material={shell(mats.stainless)} matrices={inst.heads} id="structure/fasteners" />
      <Instances geo="hex" material={shell(mats.socket)} matrices={inst.sockets} id="structure/fasteners" />
      {/* Deployment switch plungers (rails 1, 3) and separation spring plungers (rails 2, 4) in the −Z feet, released (on orbit). */}
      {[[1, 1, "structure/deploy-switch-1", 3, 1.5], [-1, -1, "structure/deploy-switch-2", 3, 1.5], [-1, 1, "structure/sep-spring-1", 4, 2.5], [1, -1, "structure/sep-spring-2", 4, 2.5]].map(([sx, sy, id, d, out]) => (
        <group key={id as string} position={[(sx as number) * (H - a / 2), (sy as number) * (H - a / 2), endZ]} userData={{ hwId: id }}>
          <mesh geometry={GEO.cyl} material={mats.stainless} position={[0, 0, -(out as number) / 2]} scale={[d as number, d as number, out as number]} userData={{ hwId: id }} />
          <mesh geometry={GEO.cyl} material={mats.socket} position={[0, 0, -0.06]} scale={[(d as number) + 1.2, (d as number) + 1.2, 0.12]} userData={{ hwId: id }} />
        </group>
      ))}
      {/* RBF access port on the −Y panel; pin and streamer only in the ground configuration. */}
      <group position={[RBF.x, -PANEL_PARTS.outerMm, RBF.z]} userData={{ hwId: "structure/rbf" }}>
        <mesh geometry={GEO.cyl} material={mats.gold} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} scale={[6, 6, 0.1]} userData={{ hwId: "structure/rbf" }} />
        <mesh geometry={GEO.cyl} material={mats.socket} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.16, 0]} scale={[3.4, 3.4, 0.12]} userData={{ hwId: "structure/rbf" }} />
        {groundConfig && (
          <group>
            <mesh geometry={GEO.cyl} material={mats.rbfRed} rotation={[Math.PI / 2, 0, 0]} position={[0, -2.6, 0]} scale={[8, 8, 1.6]} userData={{ hwId: "structure/rbf" }} />
            <mesh geometry={GEO.cyl} material={mats.stainless} rotation={[Math.PI / 2, 0, 0]} position={[0, -1.2, 0]} scale={[3, 3, 3]} userData={{ hwId: "structure/rbf" }} />
            <mesh geometry={GEO.box} material={mats.rbfStreamer} position={[0, -3.6, -38]} rotation={[0, 0, 0]} scale={[16, 0.3, 70]} userData={{ hwId: "structure/rbf" }} />
          </group>
        )}
      </group>
    </group>
  );
}
