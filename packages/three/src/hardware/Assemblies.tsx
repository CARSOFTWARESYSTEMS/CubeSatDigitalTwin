// Solar panels, battery pack, ADCS actuators, antenna elements and the payload sensor head.
// Millimetres, body frame. Every mesh carries its registry ID (userData.hwId / instanceIds).
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BoxGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Group, InstancedMesh, LatheGeometry, Matrix4, Path, PlaneGeometry, Quaternion, Shape, TubeGeometry, Vector2, Vector3,
  type BufferGeometry, type Material,
} from "three";
import { ADCS_MODULE, ANTENNA, BATTERY_CELLS, FACE_AXES, PANEL_PARTS, PAYLOAD_SENSOR, STRUCTURE, hardwareById, type FaceKey } from "@cubetwin/core";
import { bracketGeometry, cellGeometry, unitBox, unitCylinder, unitRounded, wheelHousingGeometry } from "./geometry";
import type { HardwareMaterials } from "./materials";
import { panelTexture } from "./textures";

const G = { box: unitBox(), rounded: unitRounded(), cyl: unitCylinder(28) };

function Instanced({ geo, material, matrices, ids }: { geo: BufferGeometry; material: Material; matrices: Matrix4[]; ids: string[] }) {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(geo, material, matrices.length);
    matrices.forEach((x, i) => m.setMatrixAt(i, x));
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
    m.userData.instanceIds = ids;
    return m;
  }, [geo, material, matrices, ids]);
  useEffect(() => () => mesh.dispose(), [mesh]);
  return <primitive object={mesh} />;
}

const TRS = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rz = 0) =>
  new Matrix4().makeTranslation(x, y, z).multiply(new Matrix4().makeRotationZ(rz)).multiply(new Matrix4().makeScale(sx, sy, sz));

export function panelQuaternion(f: FaceKey) {
  const { n, w } = FACE_AXES[f];
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(...w), new Vector3(0, 0, 1), new Vector3(...n)));
}

const CELL_GEO = cellGeometry();

/** One body-mounted panel: FR-4 substrate, six chamfered cells, interconnects, bypass diodes, PD1, RT1, J1. Local x = across, y = body Z, z = outward. */
export function SolarPanel({ face, mats, shell }: { face: FaceKey; mats: HardwareMaterials; shell: (m: Material) => Material }) {
  const pid = `solar-${face}`;
  const P = STRUCTURE.panel;
  const look = useMemo(() => {
    const t = panelTexture(face, FACE_AXES[face].label);
    const top = mats.cell.clone();
    top.map = t; top.iridescence = 0; top.clearcoat = 0.35; top.clearcoatRoughness = 0.3; top.metalness = 0.05; top.roughness = 0.5;
    if (!t) top.color.set("#16181c");
    return { t, top, mats: [mats.fr4Edge, mats.fr4Edge, mats.fr4Edge, mats.fr4Edge, top, mats.connectorBlack] as Material[] };
  }, [face, mats]);
  useEffect(() => () => { look.t?.dispose(); look.top.dispose(); }, [look]);
  const geo = useMemo(() => new BoxGeometry(P.width, P.length, P.thickness), [P.width, P.length, P.thickness]);
  useEffect(() => () => geo.dispose(), [geo]);
  const inst = useMemo(() => {
    const cells = PANEL_PARTS.cellZ.map((z) => new Matrix4().makeTranslation(0, z, 0.04));
    const cellIds = PANEL_PARTS.cellZ.map((_, i) => `${pid}/cell-${i + 1}`);
    const tabs: Matrix4[] = [], tabIds: string[] = [], diodes: Matrix4[] = [], diodeIds: string[] = [];
    // Interconnect tabs are 0.1 mm thick and rest on the cell's top face (z = 0.42): no shared plane.
    PANEL_PARTS.cellZ.forEach((z, i) => {
      for (const u of [-24, 0, 24]) { tabs.push(TRS(u, z + P.cellWidth / 2 + 0.6, 0.47, 5.6, 3.4, 0.1)); tabIds.push(`${pid}/cell-${i + 1}#interconnect`); }
      diodes.push(TRS(-P.cellLength / 2 + 4.6, z - P.cellWidth / 2 + 4.6, 0.25, 5.2, 2.6, 0.32, Math.PI / 4)); diodeIds.push(`${pid}/cell-${i + 1}#bypass-diode`);
    });
    return { cells, cellIds, tabs, tabIds, diodes, diodeIds };
  }, [pid, P.cellLength, P.cellWidth]);
  const { n } = FACE_AXES[face];
  return (
    <group position={n.map((v) => v * PANEL_PARTS.outerMm) as [number, number, number]} quaternion={panelQuaternion(face)}>
      <mesh geometry={geo} material={look.mats.map((m) => shell(m))} position={[0, 0, -P.thickness / 2]} userData={{ hwId: `${pid}/substrate` }} />
      <Instanced geo={CELL_GEO} material={shell(mats.cell)} matrices={inst.cells} ids={inst.cellIds} />
      <Instanced geo={G.box} material={shell(mats.interconnect)} matrices={inst.tabs} ids={inst.tabIds} />
      <Instanced geo={G.box} material={shell(mats.bypassDiode)} matrices={inst.diodes} ids={inst.diodeIds} />
      <group position={[PANEL_PARTS.PD1.u, PANEL_PARTS.PD1.z, 0]} userData={{ hwId: `${pid}:PD1` }}>
        <mesh geometry={G.rounded} material={shell(mats.photodiode)} position={[0, 0, 0.6]} scale={[5, 4, 1.2]} userData={{ hwId: `${pid}:PD1` }} />
        <mesh geometry={G.box} material={shell(mats.glassDark)} position={[0, 0, 1.22]} scale={[3.1, 2.5, 0.05]} userData={{ hwId: `${pid}:PD1` }} />
      </group>
      <mesh geometry={G.rounded} material={shell(mats.thermistor)} position={[PANEL_PARTS.RT1.u, PANEL_PARTS.RT1.z, 0.4]} scale={[1.6, 0.8, 0.8]} userData={{ hwId: `${pid}:RT1` }} />
      <group position={[PANEL_PARTS.J1.u, PANEL_PARTS.J1.z, -P.thickness]} rotation={[Math.PI, 0, 0]} userData={{ hwId: `${pid}:J1` }}>
        <mesh geometry={G.rounded} material={shell(mats.connectorWhite)} position={[0, 0, 2.12]} scale={[6.75, 4.25, 4.25]} userData={{ hwId: `${pid}:J1` }} />
        <mesh geometry={G.box} material={shell(mats.connectorBlack)} position={[0, 1.9, 2.3]} scale={[5.4, 0.6, 2.3]} userData={{ hwId: `${pid}:J1` }} />
      </group>
    </group>
  );
}

/** 2S1P 18650 pack on the carrier board: cells, cradles, nickel strips, heater film, thermistors. */
export function BatteryPack({ mats, reveal = false }: { mats: HardwareMaterials; reveal?: boolean }) {
  const bc = BATTERY_CELLS;
  const g = useMemo(() => {
    const r = bc.diameter / 2, L = bc.length / 2;
    const prof = [[0, -L], [r - 1.2, -L], [r - 0.2, -L + 0.5], [r, -L + 1.6], [r, L - 1.6], [r - 0.2, L - 0.5], [r - 1.2, L], [0, L]].map(([x, y]) => new Vector2(x!, y!));
    const can = new LatheGeometry(prof, 48);
    can.rotateZ(-Math.PI / 2); // axis along +X
    const holder = (() => {
      const s = new Shape();
      s.moveTo(-22, 0); s.lineTo(22, 0); s.lineTo(22, 12); s.lineTo(-22, 12); s.closePath();
      for (const y of bc.ys) { const h = new Path(); h.absarc(y, bc.axisZ - (-56), r + 0.3, 0, Math.PI * 2, true); s.holes.push(h); }
      const e = new ExtrudeGeometry(s, { depth: 8, bevelEnabled: true, bevelSize: 0.4, bevelThickness: 0.4, bevelSegments: 1, curveSegments: 24 });
      e.translate(0, 0, -4); e.rotateY(Math.PI / 2); e.rotateX(Math.PI / 2); e.rotateY(-Math.PI / 2);
      return e;
    })();
    const heater = new CylinderGeometry(r + 0.25, r + 0.25, 50, 40, 1, true, -Math.PI / 2, Math.PI);
    heater.rotateZ(Math.PI / 2);
    return { can, holder, heater };
  }, [bc]);
  useEffect(() => () => Object.values(g).forEach((x) => x.dispose()), [g]);
  const weld = useMemo(() => {
    const ms: Matrix4[] = [], ids: string[] = [];
    for (const [x, y, id] of [[33.75, 11, "battery/strip-1"], [33.75, -11, "battery/strip-1"], [-33.75, 11, "battery/strip-2"], [-33.75, -11, "battery/strip-3"]] as const)
      for (const [dy, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { const m = new Matrix4().makeTranslation(x + 0.12, y + dy!, bc.axisZ + dz!).multiply(new Matrix4().makeRotationY(Math.PI / 2)).multiply(new Matrix4().makeScale(1.1, 1.1, 0.12)); ms.push(m); ids.push(id); }
    return { ms, ids };
  }, [bc.axisZ]);
  const heaterMat = useMemo(() => { const m = mats.kapton.clone(); m.transparent = true; m.opacity = 0.35; m.depthWrite = false; return m; }, [mats]);
  useEffect(() => () => heaterMat.dispose(), [heaterMat]);
  return (
    <group>
      {bc.ys.map((y, i) => (
        <group key={y} position={[0, y, bc.axisZ]} userData={{ hwId: `battery:B${i + 1}` }}>
          <mesh geometry={g.can} material={mats.cellWrap} userData={{ hwId: `battery:B${i + 1}` }} />
          {/* + terminal: B1 at +X, B2 at −X (series link at +X) */}
          <mesh geometry={G.cyl} material={mats.nickel} position={[(i === 0 ? 1 : -1) * (bc.length / 2 + 0.4), 0, 0]} rotation={[0, Math.PI / 2, 0]} scale={[7, 7, 0.9]} userData={{ hwId: `battery:B${i + 1}#cap` }} />
          <mesh geometry={G.cyl} material={mats.fishPaper} position={[(i === 0 ? 1 : -1) * (bc.length / 2 + 0.05), 0, 0]} rotation={[0, Math.PI / 2, 0]} scale={[17.2, 17.2, 0.2]} userData={{ hwId: `battery:B${i + 1}#cap` }} />
        </group>
      ))}
      {bc.holderX.map((x, i) => <mesh key={x} geometry={g.holder} material={mats.holder} position={[x, 0, -56]} userData={{ hwId: `battery/holder-${i + 1}` }} />)}
      <mesh geometry={G.box} material={mats.nickel} position={[33.6, 0, bc.axisZ]} scale={[0.2, 30, 8]} userData={{ hwId: "battery/strip-1" }} />
      <mesh geometry={G.box} material={mats.nickel} position={[-33.6, 11, bc.axisZ]} scale={[0.2, 12, 8]} userData={{ hwId: "battery/strip-2" }} />
      <mesh geometry={G.box} material={mats.nickel} position={[-33.6, -11, bc.axisZ]} scale={[0.2, 12, 8]} userData={{ hwId: "battery/strip-3" }} />
      <Instanced geo={G.cyl} material={mats.tin} matrices={weld.ms} ids={weld.ids} />
      {bc.ys.map((y) => <mesh key={y} geometry={g.heater} material={reveal ? heaterMat : mats.kapton} position={[0, y, bc.axisZ]} userData={{ hwId: "battery:HTR1" }} />)}
      {bc.ys.map((y, i) => (
        <group key={`rt${y}`} position={[i === 0 ? 12 : -12, y, bc.axisZ + bc.diameter / 2 + 0.45]} userData={{ hwId: `battery:RT${i + 1}` }}>
          <mesh geometry={G.rounded} material={mats.thermistor} scale={[1.8, 1.0, 0.9]} userData={{ hwId: `battery:RT${i + 1}` }} />
          <mesh geometry={G.box} material={mats.kaptonTape} position={[0, 0, 0.5]} scale={[6, 5, 0.08]} userData={{ hwId: `battery:RT${i + 1}` }} />
        </group>
      ))}
    </group>
  );
}

const HOUSING = wheelHousingGeometry();
const AXIS_ROT: Record<string, [number, number, number]> = { "1,0,0": [0, 0, -Math.PI / 2], "0,1,0": [0, 0, 0], "0,0,1": [Math.PI / 2, 0, 0] };

/** Reaction wheels on the bracket; cutaway reveals flywheel, stator and shaft (illustrative rotation). */
export function ReactionWheels({ mats, reveal = false, reducedMotion = false }: { mats: HardwareMaterials; reveal?: boolean; reducedMotion?: boolean }) {
  const m = ADCS_MODULE;
  const bracket = useMemo(() => bracketGeometry(), []);
  useEffect(() => () => bracket.dispose(), [bracket]);
  const ghost = useMemo(() => { const g = mats.anodisedBlack.clone(); g.transparent = true; g.opacity = 0.14; g.depthWrite = false; return g; }, [mats]);
  useEffect(() => () => ghost.dispose(), [ghost]);
  const rotors = useRef<(Group | null)[]>([]);
  useFrame((_, dt) => { if (reveal && !reducedMotion) rotors.current.forEach((r) => { if (r) r.rotation.y += dt * 2.4; }); });
  return (
    <group>
      <mesh geometry={bracket} material={mats.aluminium} position={[0, 0, m.bracketTopZ]} userData={{ hwId: "adcs-reaction-wheels/bracket" }} />
      {m.wheels.map((w, k) => {
        const id = `adcs-reaction-wheels/${w.id}`;
        const rot = AXIS_ROT[w.axis.join(",")]!;
        const side = w.axis[2] === 0;
        return (
          <group key={w.id} position={[...w.c] as [number, number, number]} userData={{ hwId: id }}>
            <group rotation={rot}>
              <mesh geometry={HOUSING} material={reveal ? ghost : mats.anodisedBlack} userData={{ hwId: `${id}#housing` }} />
              <group ref={(r) => { rotors.current[k] = r; }} visible={reveal}>
                <mesh geometry={G.cyl} material={mats.flywheel} rotation={[Math.PI / 2, 0, 0]} position={[0, 1.5, 0]} scale={[21, 21, 4.5]} userData={{ hwId: `${id}#flywheel` }} />
                <mesh geometry={G.cyl} material={mats.magnet} rotation={[Math.PI / 2, 0, 0]} position={[0, -2.5, 0]} scale={[15, 15, 3.5]} userData={{ hwId: `${id}#motor` }} />
                <mesh geometry={G.box} material={mats.flywheel} position={[7.5, 1.5, 0]} scale={[3, 4.6, 1.5]} userData={{ hwId: `${id}#flywheel` }} />
              </group>
              {reveal && <>
                <mesh geometry={G.cyl} material={mats.statorCopper} rotation={[Math.PI / 2, 0, 0]} position={[0, -2.5, 0]} scale={[10, 10, 3.6]} userData={{ hwId: `${id}#motor` }} />
                <mesh geometry={G.cyl} material={mats.stainless} rotation={[Math.PI / 2, 0, 0]} scale={[2.2, 2.2, 13]} userData={{ hwId: `${id}#bearings` }} />
              </>}
            </group>
            {side && <mesh geometry={G.box} material={mats.aluminium} position={[w.axis[0] ? -m.wheelHeight / 2 - 1 : 0, w.axis[1] ? -m.wheelHeight / 2 - 1 : 0, -0.5]} scale={[w.axis[0] ? 2 : 26, w.axis[1] ? 2 : 26, 26]} userData={{ hwId: id }} />}
          </group>
        );
      })}
    </group>
  );
}

/** Two ferrite-core torque rods and the Z air coil, with tape and clamps. */
export function Magnetorquers({ mats }: { mats: HardwareMaterials }) {
  const m = ADCS_MODULE;
  const coil = useMemo(() => {
    const { halfX: a, halfY: b } = m.coil, r = 6;
    const pts: Vector3[] = [];
    const corners: [number, number][] = [[a - r, b - r], [-a + r, b - r], [-a + r, -b + r], [a - r, -b + r]];
    corners.forEach(([cx, cy], i) => { for (let k = 0; k <= 6; k++) { const t = (i * Math.PI) / 2 + (k / 6) * (Math.PI / 2); pts.push(new Vector3(cx + r * Math.cos(t), cy + r * Math.sin(t), 0)); } });
    return new TubeGeometry(new CatmullRomCurve3(pts, true, "centripetal"), 160, 1.6, 10, true);
  }, [m.coil]);
  useEffect(() => () => coil.dispose(), [coil]);
  return (
    <group>
      {m.rods.map((rd) => {
        const id = `adcs-magnetorquers/${rd.id}`;
        const rz = rd.axis[0] ? -Math.PI / 2 : 0;
        return (
          <group key={rd.id} position={[...rd.c] as [number, number, number]} rotation={[0, 0, rz]} userData={{ hwId: id }}>
            <mesh geometry={G.cyl} material={mats.copperWinding} rotation={[Math.PI / 2, 0, 0]} scale={[m.rodDiameter, m.rodDiameter, m.rodLength - 6]} userData={{ hwId: id }} />
            {[-1, 1].map((s) => <mesh key={s} geometry={G.cyl} material={mats.heatShrink} rotation={[Math.PI / 2, 0, 0]} position={[0, s * (m.rodLength / 2 - 2.5), 0]} scale={[m.rodDiameter + 0.5, m.rodDiameter + 0.5, 5]} userData={{ hwId: id }} />)}
            {[-1, 1].map((s) => <mesh key={`c${s}`} geometry={G.cyl} material={mats.ferrite} rotation={[Math.PI / 2, 0, 0]} position={[0, s * (m.rodLength / 2 + 0.4), 0]} scale={[m.coreDiameter, m.coreDiameter, 0.8]} userData={{ hwId: id }} />)}
            {[-1, 1].map((s) => <mesh key={`k${s}`} geometry={G.box} material={mats.aluminium} position={[0, s * 18, -m.rodDiameter / 2 - 1.2]} scale={[11, 4, 6.5]} userData={{ hwId: id }} />)}
          </group>
        );
      })}
      <group position={[0, 0, m.coil.z]} userData={{ hwId: "adcs-magnetorquers/mtq-z" }}>
        <mesh geometry={coil} material={mats.coilWinding} scale={[1, 1, 1.1]} userData={{ hwId: "adcs-magnetorquers/mtq-z" }} />
        {[[m.coil.halfX, 0, 0], [-m.coil.halfX, 0, 0], [0, m.coil.halfY, Math.PI / 2], [0, -m.coil.halfY, Math.PI / 2]].map(([x, y, r], i) => (
          <mesh key={i} geometry={G.box} material={mats.kaptonTape} position={[x!, y!, 0]} rotation={[0, 0, r!]} scale={[4.2, 7, 4.2]} userData={{ hwId: "adcs-magnetorquers/mtq-z" }} />
        ))}
      </group>
    </group>
  );
}

/** Four deployed tape-spring elements with hinge blocks and release-line remnants. */
export function AntennaElements({ mats }: { mats: HardwareMaterials }) {
  const tape = useMemo(() => {
    const g = new PlaneGeometry(ANTENNA.elementLength, ANTENNA.elementWidth, 24, 6);
    const p = g.attributes.position!;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -0.09 * y * y); }
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => tape.dispose(), [tape]);
  return (
    <group>
      {[0, 1, 2, 3].map((k) => (
        <group key={k} rotation={[0, 0, (k * Math.PI) / 2]} userData={{ hwId: `antenna-uhf/element-${k + 1}` }}>
          <mesh geometry={tape} material={mats.tape} position={[ANTENNA.edge + ANTENNA.elementLength / 2, ANTENNA.elementOffset, 168.9]} userData={{ hwId: `antenna-uhf/element-${k + 1}` }} />
          <mesh geometry={G.rounded} material={mats.delrin} position={[ANTENNA.edge - 3.5, ANTENNA.elementOffset, 168.9]} scale={[8, 7, 2.2]} userData={{ hwId: `antenna-uhf/element-${k + 1}` }} />
          <mesh geometry={G.cyl} material={mats.nylonLine} position={[ANTENNA.edge - 6.5, ANTENNA.elementOffset - 6, 168.4]} rotation={[0, Math.PI / 2, 0.6]} scale={[0.35, 0.35, 7]} userData={{ hwId: `antenna-uhf/element-${k + 1}` }} />
        </group>
      ))}
    </group>
  );
}

/** Payload sensor head through the −Z aperture. */
export function SensorHead({ mats }: { mats: HardwareMaterials }) {
  const top = -150 - 1.57, bottom = PAYLOAD_SENSOR.bottomZ, len = top - bottom;
  return (
    <group position={[PAYLOAD_SENSOR.x, PAYLOAD_SENSOR.y, (top + bottom) / 2]} userData={{ hwId: "payload-hm/sensor-head" }}>
      <mesh geometry={G.cyl} material={mats.anodisedBlack} scale={[PAYLOAD_SENSOR.diameter, PAYLOAD_SENSOR.diameter, len]} userData={{ hwId: "payload-hm/sensor-head" }} />
      <mesh geometry={G.cyl} material={mats.anodisedBlack} position={[0, 0, len / 2 - 1.5]} scale={[22, 22, 3]} userData={{ hwId: "payload-hm/sensor-head" }} />
      <mesh geometry={G.cyl} material={mats.glassDark} position={[0, 0, -len / 2 - 0.02]} scale={[12, 12, 0.3]} userData={{ hwId: "payload-hm/sensor-head" }} />
    </group>
  );
}

const HDR_PITCH = 2.54;
/** Long-pin 2 × 26 stack extenders across the battery's double slot (registry geometry). */
export function StackExtenders({ mats }: { mats: HardwareMaterials }) {
  const ex = useMemo(() => [1, 2].map((k) => hardwareById(`stack-bus/extender-${k}`)).filter((r) => r?.geometry.positionMm && r.geometry.dimensionsMm), []);
  const pins = useMemo(() => {
    const ms: Matrix4[] = [], ids: string[] = [];
    for (const r of ex) {
      const [x, y, z] = r!.geometry.positionMm!, [L, , H] = r!.geometry.dimensionsMm!;
      const n = Math.round(L / HDR_PITCH);
      for (let i = 0; i < n; i++) for (const s of [-1.27, 1.27]) {
        ms.push(TRS(x + (i - (n - 1) / 2) * HDR_PITCH, y + s, z + 4.25, 0.64, 0.64, H - 8.5 + 1.6));
        ids.push(r!.id);
      }
    }
    return { ms, ids };
  }, [ex]);
  return (
    <group>
      {ex.map((r) => {
        const [x, y, z] = r!.geometry.positionMm!, [L, W, H] = r!.geometry.dimensionsMm!;
        return <mesh key={r!.id} geometry={G.rounded} material={mats.connectorBlack} position={[x, y, z - H / 2 + 4.25]} scale={[L, W, 8.5]} userData={{ hwId: r!.id }} />;
      })}
      <Instanced geo={G.box} material={mats.gold} matrices={pins.ms} ids={pins.ids} />
    </group>
  );
}
