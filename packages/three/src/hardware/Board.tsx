// A CT-REF-3U board generated from its layout table: laminate with the layout's own
// copper/mask/silkscreen artwork, and every part as an instanced package model with
// its leads. Instances carry their registry IDs (userData.instanceIds) for picking.
import { useEffect, useMemo } from "react";
import { Color, InstancedMesh, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, type BufferGeometry, type Material } from "three";
import { PACKAGES, PC104, type BoardDef, type PlacedPart } from "@cubetwin/core";
import { boardGeometries, gullLeadGeometry, unitBox, unitCylinder, unitRounded } from "./geometry";
import type { HardwareMaterials } from "./materials";
import { MASK, boardTextures } from "./textures";

const GEO = { box: unitBox(), rounded: unitRounded(), gull: gullLeadGeometry(), cyl: unitCylinder(20) };
type GeoKey = keyof typeof GEO;
type MatKey = keyof HardwareMaterials;

const STYLE_MAT: Record<string, MatKey> = {
  epoxy: "epoxy", ceramic: "ceramic", resistor: "resistor", thermistor: "thermistor", inductor: "inductor", "metal-lid": "metalLid", tantalum: "tantalum",
  "connector-white": "connectorWhite", "connector-black": "connectorBlack", photodiode: "photodiode", "rf-gold": "rfGold",
};

interface Batch { geo: GeoKey; mat: MatKey; matrices: Matrix4[]; ids: string[] }

const T = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
const RZ = (deg: number) => new Matrix4().makeRotationZ((deg * Math.PI) / 180);
const S = (x: number, y: number, z: number) => new Matrix4().makeScale(x, y, z);
const FLIP = new Matrix4().makeRotationX(Math.PI);

/** Instances of one board's parts, grouped by geometry and material (one draw call per group). */
export function boardBatches(b: BoardDef, side: "top" | "bottom") {
  const batches = new Map<string, Batch>();
  const push = (geo: GeoKey, mat: MatKey, m: Matrix4, id: string) => {
    const k = `${geo}|${mat}`;
    const bt = batches.get(k) ?? { geo, mat, matrices: [], ids: [] };
    bt.matrices.push(m); bt.ids.push(id); batches.set(k, bt);
  };
  for (const p of b.parts) {
    if ((p.side ?? "top") !== side || p.pkg.startsWith("HDR") || p.pkg.startsWith("SHIELD")) continue;
    const id = `${b.id}:${p.ref}`;
    const pkg = PACKAGES[p.pkg]!;
    const [L, W, H] = pkg.body;
    const base = T(p.x, p.y, side === "top" ? 0 : -PC104.thicknessMm).multiply(side === "top" ? new Matrix4() : FLIP).multiply(RZ(p.rot ?? 0));
    const at = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rz = 0) => base.clone().multiply(T(x, y, z)).multiply(RZ(rz)).multiply(S(sx, sy, sz));
    const mat = STYLE_MAT[pkg.style] ?? "epoxy";
    if (pkg.style === "rf-gold") {
      push("box", "rfGold", at(0, 0, 0.6, L, W, 1.2), id);
      push("cyl", "rfGold", at(0, 0, 1.2 + (H - 1.2) / 2, 3.6, 3.6, H - 1.2), id);
      continue;
    }
    const l = pkg.leads;
    // No two surfaces of a part share a plane (they would z-fight): the body of a chip part stops
    // where its tin terminations begin, and a metal lid sits inset on its ceramic base.
    const cap = l.kind === "end-cap" ? Math.min(L * 0.24, 0.6) : 0;
    if (pkg.style === "metal-lid") {
      const hb = Math.min(0.3, H * 0.35);
      push("box", "ceramic", at(0, 0, hb / 2, L, W, hb), id);
      push("rounded", mat, at(0, 0, hb + (H - hb) / 2, L * 0.92, W * 0.92, H - hb), id);
    } else push("rounded", mat, at(0, 0, H / 2, L - 2 * cap, W, H), id);
    if (l.kind === "end-cap") {
      for (const s of [-1, 1]) push("rounded", "tin", at(s * (L / 2 - cap / 2), 0, H * 0.51, cap, W * 1.04, H * 1.02), id);
    } else if (l.kind === "gull" && l.perSide && l.pitch && l.span) {
      const len = (l.span - W) / 2 + 0.05, wid = Math.min(l.pitch * 0.5, 0.45);
      const off = (i: number, n: number) => (i - (n - 1) / 2) * l.pitch!;
      const sides: [number, number][] = l.sides === 4 ? [[0, 1], [180, 1], [90, 0], [270, 0]] : [[90, 1], [270, 1]];
      for (const [deg] of sides) {
        const n = p.pkg === "SOT23" ? (deg === 90 ? 1 : 2) : l.perSide;
        const along = deg === 0 || deg === 180 ? W : L;
        void along;
        for (let i = 0; i < n; i++) {
          const o = off(i, n);
          const rad = (deg * Math.PI) / 180;
          const edge = deg === 0 || deg === 180 ? L / 2 : W / 2;
          const x = Math.cos(rad) * edge - Math.sin(rad) * o, y = Math.sin(rad) * edge + Math.cos(rad) * o;
          push("gull", "tin", at(x, y, 0, len, wid, H * 0.62, deg), id);
        }
      }
    } else if (l.kind === "flat") {
      if (pkg.style === "inductor") for (const s of [-1, 1]) push("box", "tin", at(s * (L / 2 - 0.55), 0, 0.14, 1.2, W * 0.62, 0.28), id);
      else if (l.span) for (const s of [-1, 1]) push("box", "tin", at(s * (L / 2 + (l.span - L) / 4), 0, 0.08, (l.span - L) / 2 + 0.3, 0.95, 0.16), id);
      else {
        const n = l.perSide ?? 1, pitch = l.pitch ?? 0.5;
        for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
          const o = (i - (n - 1) / 2) * pitch;
          push("box", "tin", at(o, s * (W / 2 - 0.12), 0.09, pitch * 0.5, 0.3, 0.2), id);
          if (l.sides === 4) push("box", "tin", at(s * (L / 2 - 0.12), o, 0.09, 0.3, pitch * 0.5, 0.2), id);
        }
      }
    } else if (l.kind === "pins" && l.perSide && l.pitch) {
      const n = l.perSide;
      if (pkg.style === "connector-white") {
        push("box", "connectorBlack", at(0, W / 2 - 0.25, H * 0.55, L * 0.8, 0.55, H * 0.55), id);
        for (let i = 0; i < n; i++) push("box", "tin", at((i - (n - 1) / 2) * l.pitch, -W / 2 - 0.55, 0.12, 0.32, 1.3, 0.16), id);
        for (const s of [-1, 1]) push("box", "tin", at(s * (L / 2 + 0.25), W / 2 - 1.4, 0.4, 0.5, 2.2, 0.8), id);
      } else for (let i = 0; i < n; i++) for (const s of [-1, 1]) push("box", "gold", at((i - (n - 1) / 2) * l.pitch, s * 0.635, H + 0.1, 0.4, 0.4, 0.2), id);
    }
    if (pkg.pin1) {
      const d = Math.min(0.7, L * 0.16);
      push("cyl", "marking", at(-L / 2 + Math.max(d, L * 0.16), W / 2 - Math.max(d, W * 0.16), H + 0.015, d, d, 0.03), id);
    }
    if (pkg.style === "photodiode") push("box", "glassDark", at(0, 0, H + 0.02, L * 0.62, W * 0.62, 0.05), id);
  }
  return [...batches.values()];
}

function Batched({ batch, mats }: { batch: Batch; mats: HardwareMaterials }) {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(GEO[batch.geo] as BufferGeometry, mats[batch.mat] as Material, batch.matrices.length);
    batch.matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.userData.instanceIds = batch.ids;
    m.castShadow = m.receiveShadow = false;
    return m;
  }, [batch, mats]);
  useEffect(() => () => mesh.dispose(), [mesh]);
  return <primitive object={mesh} />;
}

const HEADER_PIN_OFFSETS = Array.from({ length: 26 }, (_, i) => (i - 12.5) * 2.54);

export interface BoardProps {
  board: BoardDef;
  mats: HardwareMaterials;
  /** Local explode: lifts the parts off the board (mm). */
  lift?: number;
  /** Make the RF shield transparent (to show what is under it). */
  revealShielded?: boolean;
  quality?: "high" | "low";
}

export default function Board({ board: b, mats, lift = 0, revealShielded = false, quality = "high" }: BoardProps) {
  const geos = useMemo(() => boardGeometries(b.outline), [b.outline]);
  useEffect(() => () => { geos.body.dispose(); geos.top.dispose(); }, [geos]);
  const look = useMemo(() => {
    const t = boardTextures(b, quality === "low" ? 6 : 10.5);
    const L = b.outline === "pc104" ? PC104.lengthMm : 83, W = b.outline === "pc104" ? PC104.widthMm : 83;
    for (const x of t ? [t.map, t.orm] : []) { x.repeat.set(1 / L, 1 / W); x.offset.set(0.5, 0.5); }
    const art = new MeshPhysicalMaterial({
      color: new Color("#ffffff"), map: t?.map ?? null, roughnessMap: t?.orm ?? null, metalnessMap: t?.orm ?? null, roughness: t ? 1 : 0.45, metalness: t ? 1 : 0.05,
      clearcoat: 0.45, clearcoatRoughness: 0.28, ...(t ? {} : { color: new Color(MASK[b.mask].copper) }),
    });
    const plain = new MeshStandardMaterial({ color: new Color(MASK[b.mask].base), roughness: 0.5, metalness: 0.05 });
    const shieldGhost = mats.shield.clone();
    shieldGhost.transparent = true; shieldGhost.opacity = 0.16; shieldGhost.depthWrite = false;
    return { t, art, plain, shieldGhost };
  }, [b, mats, quality]);
  useEffect(() => () => { look.t?.map.dispose(); look.t?.orm.dispose(); look.art.dispose(); look.plain.dispose(); look.shieldGhost.dispose(); }, [look]);
  const top = useMemo(() => boardBatches(b, "top"), [b]);
  const bottom = useMemo(() => boardBatches(b, "bottom"), [b]);
  const headers = b.parts.filter((p) => p.pkg.startsWith("HDR"));
  const shields = b.parts.filter((p) => p.pkg.startsWith("SHIELD"));
  const headerMats = useMemo(() => [mats.connectorBlack, mats.connectorBlack, mats.connectorBlack, mats.connectorBlack, mats.headerBody, mats.connectorBlack], [mats]);
  const pinBatch = useMemo<Batch>(() => {
    const matrices: Matrix4[] = [], ids: string[] = [];
    for (const h of b.parts.filter((p) => p.pkg.startsWith("HDR"))) for (const x of HEADER_PIN_OFFSETS) for (const s of [-1.27, 1.27]) {
      matrices.push(T(h.x + x, h.y + s, -PC104.thicknessMm - 3.2).multiply(S(0.64, 0.64, 6.4)));
      ids.push(`${b.id}:${h.ref}`);
    }
    return { geo: "box", mat: "gold", matrices, ids };
  }, [b]);
  return (
    <group name={b.id} position={[0, 0, b.z]}>
      <mesh geometry={geos.body} material={[look.plain, mats.fr4Edge]} userData={{ hwId: b.id }} />
      <mesh geometry={geos.top} material={look.art} userData={{ hwId: b.id }} />
      <group position={[0, 0, lift]}>
        {top.map((bt) => <Batched key={`${bt.geo}|${bt.mat}`} batch={bt} mats={mats} />)}
        {shields.map((s) => {
          const [L, W, H] = PACKAGES[s.pkg]!.body;
          return <mesh key={s.ref} geometry={GEO.rounded} material={revealShielded ? look.shieldGhost : mats.shield} position={[s.x, s.y, H / 2]} scale={[L, W, H]} userData={{ hwId: `${b.id}:${s.ref}` }} />;
        })}
      </group>
      <group position={[0, 0, -lift * 0.5]}>{bottom.map((bt) => <Batched key={`${bt.geo}|${bt.mat}`} batch={bt} mats={mats} />)}</group>
      {headers.map((h) => (
        <mesh key={h.ref} geometry={GEO.box} material={headerMats} position={[h.x, h.y, 4.25]} scale={[66.04, 5.08, 8.5]} userData={{ hwId: `${b.id}:${h.ref}` }} />
      ))}
      {headers.length > 0 && <Batched batch={pinBatch} mats={mats} />}
    </group>
  );
}

