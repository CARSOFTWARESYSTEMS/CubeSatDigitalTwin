// Parametric geometry for CT-REF-3U, in millimetres (the hardware root group scales by 0.001).
import { BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, Path, Shape, ShapeGeometry, Vector2 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { ADCS_MODULE, PC104, PC104_HOLES, STRUCTURE } from "@cubetwin/core";

export function roundedRect(s: Shape | Path, x0: number, y0: number, x1: number, y1: number, r: number) {
  s.moveTo(x0 + r, y0);
  s.lineTo(x1 - r, y0); s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x1, y1 - r); s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  s.lineTo(x0 + r, y1); s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + r); s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

const hole = (x: number, y: number, r: number) => { const p = new Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); return p; };

/** PC/104 outline (95.89 × 90.17 mm) with 2 × 2 mm corner reliefs and the four Ø3.18 mm holes. */
export function pc104Shape(withHoles = true, lightening = false) {
  const L = PC104.lengthMm / 2, W = PC104.widthMm / 2, c = PC104.cornerReliefMm;
  const s = new Shape();
  s.moveTo(-L + c, -W); s.lineTo(L - c, -W); s.lineTo(L - c, -W + c); s.lineTo(L, -W + c); s.lineTo(L, W - c); s.lineTo(L - c, W - c); s.lineTo(L - c, W);
  s.lineTo(-L + c, W); s.lineTo(-L + c, W - c); s.lineTo(-L, W - c); s.lineTo(-L, -W + c); s.lineTo(-L + c, -W + c); s.closePath();
  if (withHoles) for (const [x, y] of PC104_HOLES) s.holes.push(hole(x, y, PC104.holeDiameterMm / 2));
  if (lightening) {
    for (const [x0, y0, x1, y1] of [[-36, -30, -4, -2], [4, -30, 36, -2], [-36, 6, -4, 28], [4, 6, 36, 28]] as const) s.holes.push(roundedRect(new Path(), x0, y0, x1, y1, 4) as Path);
  }
  return s;
}

export function square83Shape() {
  const s = roundedRect(new Shape(), -41.5, -41.5, 41.5, 41.5, 1.5) as Shape;
  for (const [x, y] of [[-36, -36], [36, -36], [36, 36], [-36, 36]]) s.holes.push(hole(x!, y!, 1.4));
  return s;
}

/**
 * Removes the lid triangles (material group 0) that lie in the plane z = zLid from a non-indexed
 * ExtrudeGeometry. Used where a separate surface replaces that lid: two coplanar surfaces cannot
 * be ordered by the depth buffer and flicker (z-fighting) as the camera moves.
 */
export function withoutLid(g: BufferGeometry, zLid: number, eps = 1e-6): BufferGeometry {
  const pos = g.getAttribute("position"), nrm = g.getAttribute("normal"), uv = g.getAttribute("uv");
  const groupOf = (v: number) => g.groups.find((x) => v >= x.start && v < x.start + x.count)?.materialIndex ?? 0;
  const keep: number[][] = [[], []];
  for (let v = 0; v < pos.count; v += 3) {
    const mi = groupOf(v);
    const lid = mi === 0 && [0, 1, 2].every((k) => Math.abs(pos.getZ(v + k) - zLid) < eps);
    if (!lid) (keep[mi] ?? (keep[mi] = [])).push(v);
  }
  const order = keep.flat(), out = new BufferGeometry();
  const copy = (a: typeof pos, n: number) => {
    const arr = new Float32Array(order.length * 3 * n);
    order.forEach((v, i) => { for (let k = 0; k < 3; k++) for (let c = 0; c < n; c++) arr[(i * 3 + k) * n + c] = a.getComponent(v + k, c); });
    return new Float32BufferAttribute(arr, n);
  };
  out.setAttribute("position", copy(pos, 3));
  if (nrm) out.setAttribute("normal", copy(nrm, 3));
  if (uv) out.setAttribute("uv", copy(uv, 2));
  let start = 0;
  keep.forEach((tris, mi) => { if (tris.length) out.addGroup(start, tris.length * 3, mi); start += tris.length * 3; });
  g.dispose();
  return out;
}

/** Board laminate (top copper at z = 0) and the separate top surface for the artwork. The laminate
 *  has no top lid: the artwork surface is the board's only top face (no coplanar duplicate). */
export function boardGeometries(outline: "pc104" | "square83") {
  const shape = outline === "pc104" ? pc104Shape() : square83Shape();
  const extruded = new ExtrudeGeometry(shape, { depth: PC104.thicknessMm, bevelEnabled: false, curveSegments: 18 });
  extruded.translate(0, 0, -PC104.thicknessMm);
  const body = withoutLid(extruded, 0);
  const top = new ShapeGeometry(shape, 18);
  return { body, top };
}

/** L-section rail with a 1 mm outer edge radius, for the +X+Y corner (rotate for the others). */
export function railGeometry() {
  const H = STRUCTURE.halfOuter, a = STRUCTURE.railLeg, t = STRUCTURE.railWall, r = 1.0;
  const s = new Shape();
  s.moveTo(H - a, H);
  s.lineTo(H - r, H); s.absarc(H - r, H - r, r, Math.PI / 2, 0, true);
  s.lineTo(H, H - a);
  s.lineTo(H - t, H - a);
  s.lineTo(H - t, H - t);
  s.lineTo(H - a, H - t);
  s.closePath();
  const len = STRUCTURE.railLength - 2 * STRUCTURE.railFootLength;
  const g = new ExtrudeGeometry(s, { depth: len, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.25, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -len / 2);
  return g;
}

export function railFootGeometry() {
  const a = STRUCTURE.railLeg;
  return new RoundedBoxGeometry(a, a, STRUCTURE.railFootLength, 2, 0.9);
}

/** Side frame (±Y) with three lightening windows; extruded along −Y after rotation. */
export function sideFrameGeometry() {
  const z0 = STRUCTURE.endPlateInnerZ;
  const s = roundedRect(new Shape(), -41.5, -z0, 41.5, z0, 0.5) as Shape;
  for (const zc of [-113.5, 0, 113.5]) s.holes.push(roundedRect(new Path(), -31.5, zc - 45, 31.5, zc + 45, 5) as Path);
  const g = new ExtrudeGeometry(s, { depth: STRUCTURE.sideFrameThickness, bevelEnabled: false, curveSegments: 10 });
  g.rotateX(Math.PI / 2); // shape y → z, extrusion → −y
  return g;
}

/** End plate: between the rails, widened along X to carry the four stack rods (x = ±42.9 mm). */
export function endPlateGeometry(kind: "mz" | "pz") {
  const s = roundedRect(new Shape(), -47.5, -41.5, 47.5, 41.5, 2) as Shape;
  if (kind === "mz") {
    s.holes.push(hole(0, 0, 9));
    for (const [x0, y0] of [[-34, -34], [16, -34], [16, 16], [-34, 16]] as const) s.holes.push(roundedRect(new Path(), x0, y0, x0 + 18, y0 + 18, 3) as Path);
  } else s.holes.push(roundedRect(new Path(), -31.5, -31.5, 31.5, 31.5, 4) as Path);
  for (const [x, y] of PC104_HOLES) s.holes.push(hole(x, y, 1.7));
  const g = new ExtrudeGeometry(s, { depth: STRUCTURE.endPlateThickness, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.3, bevelSegments: 1, curveSegments: 16 });
  g.translate(0, 0, -STRUCTURE.endPlateThickness / 2);
  return g;
}

/** Chamfered 80 × 40 mm cell (two chamfers on one long edge, sized to the published 30.18 cm²). */
export function cellShape() {
  const L = STRUCTURE.panel.cellLength / 2, W = STRUCTURE.panel.cellWidth / 2, c = STRUCTURE.panel.cellChamferMm;
  const s = new Shape();
  s.moveTo(-L, -W + c); s.lineTo(-L + c, -W); s.lineTo(L - c, -W); s.lineTo(L, -W + c); s.lineTo(L, W); s.lineTo(-L, W); s.closePath();
  return s;
}

export function cellGeometry() {
  const g = new ExtrudeGeometry(cellShape(), { depth: 0.32, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1, curveSegments: 1 });
  return g;
}

/** Unit gull-wing lead: x outward (0..1), z up (0..1), width along y (−0.5..0.5). */
export function gullLeadGeometry() {
  const s = new Shape([new Vector2(0, 0.62), new Vector2(0.36, 0.62), new Vector2(0.6, 0.14), new Vector2(1, 0.14), new Vector2(1, 0), new Vector2(0.54, 0), new Vector2(0.3, 0.48), new Vector2(0, 0.48)]);
  const g = new ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.rotateX(Math.PI / 2);
  g.translate(0, 0.5, 0);
  return g;
}

export const unitBox = () => new BoxGeometry(1, 1, 1);
export const unitRounded = () => new RoundedBoxGeometry(1, 1, 1, 2, 0.09);
export const unitCylinder = (segments = 24) => { const g = new CylinderGeometry(0.5, 0.5, 1, segments); g.rotateX(Math.PI / 2); return g; };
export const hexPrism = () => { const g = new CylinderGeometry(0.5, 0.5, 1, 6); g.rotateX(Math.PI / 2); return g; };

/** Reaction-wheel housing (revolved): flange, can, chamfered lid. Axis along +Y before orientation. */
export function wheelHousingGeometry(): BufferGeometry {
  const R = ADCS_MODULE.wheelDiameter / 2, h = ADCS_MODULE.wheelHeight, F = ADCS_MODULE.flange / 2;
  const pts = [[0, 0], [F, 0], [F, 1.6], [R, 1.6], [R, h - 1.2], [R - 1.2, h], [3.2, h], [3.2, h + 0.6], [0, h + 0.6]].map(([x, y]) => new Vector2(x!, y!));
  const g = new LatheGeometry(pts, 48);
  g.translate(0, -h / 2, 0);
  return g;
}

/** Bracket plate: PC/104 outline with lightening windows. */
export function bracketGeometry() {
  const g = new ExtrudeGeometry(pc104Shape(true, true), { depth: ADCS_MODULE.bracketThickness, bevelEnabled: true, bevelSize: 0.2, bevelThickness: 0.2, bevelSegments: 1, curveSegments: 10 });
  g.translate(0, 0, -ADCS_MODULE.bracketThickness);
  return g;
}
