// Harness generated from the interface table: every harness interface (IF-*) becomes
// a cable between its two connector endpoints, routed through the ±Y cable channels
// (between the board edges and the side frames). No hand-drawn conductors.
import { useEffect, useMemo } from "react";
import { CatmullRomCurve3, InstancedMesh, Matrix4, Quaternion, TubeGeometry, Vector3, type Material, type MeshBasicMaterial } from "three";
import { HARDWARE, hardwareById, type InterfaceRecord } from "@cubetwin/core";
import { unitCylinder } from "./geometry";
import type { HardwareMaterials } from "./materials";

const CH_Y = 46.8, CH_X = 39.5, HEADER_BAND: [number, number] = [-42.5, -28.5];

/** Endpoint position (mm): connector top (board parts), panel connector, switch or actuator. */
function endpoint(id: string): Vector3 {
  const r = hardwareById(id);
  if (!r?.geometry.positionMm) return new Vector3();
  const [x, y, z] = r.geometry.positionMm;
  const h = r.geometry.dimensionsMm?.[2] ?? 0;
  if (r.geometry.side === "top") return new Vector3(x, y, z + h / 2);
  if (r.geometry.side === "bottom") return new Vector3(x, y, z - h / 2);
  if (r.kind === "deploy-switch" || r.kind === "sep-spring") return new Vector3(x * 0.98, y * 0.98, z + 5);
  if (r.kind === "rbf") return new Vector3(x, y + 6, z);
  return new Vector3(x, y, z);
}

/** Physical cable endpoints when they differ from the logical interface (power carried in another cable). */
const VIA: Record<string, [string, string]> = { "IF-PWR-008": ["obc:J2", "payload-hm:J1"] };

function crossesHeaders(x: number, y0: number, y1: number) {
  return Math.abs(x) < 34.5 && Math.max(y0, y1) > HEADER_BAND[0] && Math.min(y0, y1) < HEADER_BAND[1];
}

/** Route points (mm) for one harness interface. */
export function harnessRoute(i: InterfaceRecord): Vector3[] {
  const [fa, fb] = VIA[i.id] ?? [i.from.component, i.to.component];
  const A = endpoint(fa), B = endpoint(fb);
  const ra = hardwareById(fa), rb = hardwareById(fb);
  // Wheel and torquer cables stay local to the ADCS module.
  if (rb?.parent === "adcs-reaction-wheels" || rb?.parent === "adcs-magnetorquers") {
    const mid = new Vector3((A.x + B.x) / 2, (A.y + B.y) / 2, A.z - 6);
    return [A, new Vector3(A.x, A.y, A.z - 4), mid, new Vector3(B.x, B.y, B.z + 8), B];
  }
  const cy = (A.y + B.y) / 2 >= -6 && !(A.y < -30 && B.y < 0) ? CH_Y : -CH_Y;
  const clampX = (x: number) => Math.max(-CH_X, Math.min(CH_X, x));
  const destTop = B.z, destBoard = rb?.geometry.side === "bottom";
  let zc = destBoard ? B.z - 2.5 : destTop + 2.4;
  if (!destBoard && crossesHeaders(B.x, cy, B.y)) zc = (rb?.geometry.positionMm?.[2] ?? 0) - (rb?.geometry.dimensionsMm?.[2] ?? 0) / 2 + 10.9;
  const out = (p: Vector3) => (ra?.geometry.side === "bottom" ? p.z - 2 : p.z + 2);
  const pts = [A, new Vector3(A.x, A.y, out(A))];
  if (Math.abs(A.y - cy) > 3) pts.push(new Vector3(clampX(A.x), cy, out(A)));
  pts.push(new Vector3(clampX(A.x), cy, zc), new Vector3(clampX(B.x), cy, zc), new Vector3(B.x, B.y, zc), B);
  return dedupe(pts);
}

function dedupe(p: Vector3[]) {
  return p.filter((v, i) => i === 0 || v.distanceTo(p[i - 1]!) > 0.5);
}

/** Smooth a polyline with fillets so CatmullRom keeps the cable on its path. */
function filleted(p: Vector3[], r = 4) {
  const out: Vector3[] = [p[0]!];
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1]!, b = p[i]!, c = p[i + 1]!;
    const ra = Math.min(r, a.distanceTo(b) / 2.5), rc = Math.min(r, c.distanceTo(b) / 2.5);
    out.push(b.clone().add(a.clone().sub(b).normalize().multiplyScalar(ra)), b.clone(), b.clone().add(c.clone().sub(b).normalize().multiplyScalar(rc)));
  }
  out.push(p[p.length - 1]!);
  return out;
}

export const HARNESS_IFS = HARDWARE.interfaces.filter((i) => i.route === "harness");

/** Conductors of one physical bundle (panel cables carry power, thermistor and photodiode). */
function bundleOffset(i: InterfaceRecord): number {
  if (/^IF-SIG-00[1-4]$/.test(i.id)) return 1.4;
  if (/^IF-SIG-00[5-8]$/.test(i.id)) return -1.4;
  if (i.id === "IF-PWR-008") return 1.4;
  return 0;
}

export interface FlowOverlay { id: string; points: Vector3[]; radius: number }

export function flowOverlays(): FlowOverlay[] {
  const out: FlowOverlay[] = [];
  for (const k of [1, 2, 3, 4]) {
    const i = HARNESS_IFS.find((x) => x.id === `IF-PWR-00${k}`);
    if (i) out.push({ id: `array-${["px", "mx", "py", "my"][k - 1]}`, points: filleted(harnessRoute(i)), radius: 1.5 });
  }
  out.push({ id: "battery-link", points: [new Vector3(-35.2, -35.7, -72), new Vector3(-35.2, -35.7, -64), new Vector3(-35.2, -35.7, -56)], radius: 1.6 });
  out.push({ id: "load-bus", points: [new Vector3(35.2, -35.7, -104), new Vector3(35.2, -35.7, -72), new Vector3(35.2, -35.7, -40), new Vector3(35.2, -35.7, -24)], radius: 1.4 });
  const rf = HARNESS_IFS.find((x) => x.id === "IF-RF-001");
  if (rf) out.push({ id: "coax", points: filleted(harnessRoute(rf)), radius: 1.2 });
  return out;
}

export interface HarnessProps {
  mats: HardwareMaterials;
  flowMaterial?: (id: string) => ((m: MeshBasicMaterial | null) => void) | null;
  dash?: boolean;
}

export default function Harness({ mats, flowMaterial, dash = true }: HarnessProps) {
  const cables = useMemo(() => HARNESS_IFS.map((i) => {
    const pts = filleted(harnessRoute(i));
    const off = bundleOffset(i);
    const shifted = off ? pts.map((p, k) => (k === 0 || k === pts.length - 1 ? p : new Vector3(p.x + off, p.y, p.z))) : pts;
    const curve = new CatmullRomCurve3(shifted, false, "centripetal");
    const radius = i.kind === "RF" ? 0.9 : i.kind === "PWR" ? 0.75 : 0.55;
    const len = curve.getLength();
    const geo = new TubeGeometry(curve, Math.max(24, Math.round(len / 2.5)), radius, 8, false);
    return { i, geo, curve, len };
  }), []);
  useEffect(() => () => cables.forEach((c) => c.geo.dispose()), [cables]);
  const mat = (i: InterfaceRecord): Material => (i.kind === "RF" ? mats.coax : i.kind === "PWR" ? mats.jacketPwr : i.kind === "DATA" ? mats.jacketData : mats.jacketSig);
  // Cable lacing every 32 mm on the long cables.
  const lacing = useMemo(() => {
    const ms: Matrix4[] = [], ids: string[] = [];
    const up = new Vector3(0, 0, 1);
    for (const c of cables) {
      if (c.len < 80) continue;
      for (let d = 24; d < c.len - 16; d += 32) {
        const t = d / c.len, p = c.curve.getPointAt(t), tan = c.curve.getTangentAt(t);
        ms.push(new Matrix4().compose(p, new Quaternion().setFromUnitVectors(up, tan), new Vector3(2.6, 2.6, 1.1)));
        ids.push(`harness/${c.i.id}`);
      }
    }
    const m = new InstancedMesh(unitCylinder(12), mats.lacing, ms.length);
    ms.forEach((x, k) => m.setMatrixAt(k, x));
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
    m.userData.instanceIds = ids;
    return m;
  }, [cables, mats]);
  useEffect(() => () => { lacing.geometry.dispose(); lacing.dispose(); }, [lacing]);
  const overlays = useMemo(() => flowOverlays().map((o) => ({ o, geo: new TubeGeometry(new CatmullRomCurve3(o.points, false, "centripetal"), 64, o.radius, 8, false) })), []);
  useEffect(() => () => overlays.forEach((x) => x.geo.dispose()), [overlays]);
  return (
    <group>
      {cables.map(({ i, geo, len }) => {
        const m = mat(i) as Material & { map?: { repeat: { set: (a: number, b: number) => void } } | null };
        void len; void m;
        return <mesh key={i.id} geometry={geo} material={mat(i)} userData={{ hwId: `harness/${i.id}` }} />;
      })}
      <primitive object={lacing} />
      {dash && flowMaterial && overlays.map(({ o, geo }) => {
        const ref = flowMaterial(o.id);
        return ref ? (
          <mesh key={o.id} geometry={geo} renderOrder={5} userData={{ keepMaterial: true, flow: o.id }} raycast={() => null}>
            <meshBasicMaterial ref={ref} transparent opacity={0} depthWrite={false} toneMapped={false} />
          </mesh>
        ) : null;
      })}
    </group>
  );
}
