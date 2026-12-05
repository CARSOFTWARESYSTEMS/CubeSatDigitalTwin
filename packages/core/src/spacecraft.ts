// Spacecraft geometry and attitude (L1 kinematic attitude modes).
// Body frame: +Z along the long axis (antenna end), X and Y across it.
// See spec/models/attitude.md and spec/models/solar.md.
import { cross, dot, fromColumns, scale, sub, unit, type Mat3, type Vec3 } from "./vec";

export type FaceId = "+X" | "-X" | "+Y" | "-Y" | "+Z" | "-Z";

export interface Face {
  id: FaceId;
  normalBody: Vec3;
  areaM2: number;
  /** Active solar-cell area on this face, m^2 (0 on the ends). */
  cellAreaM2: number;
}

export const FACE_IDS: readonly FaceId[] = ["+X", "-X", "+Y", "-Y", "+Z", "-Z"];

/** The six faces of a rectangular body, cells on the four long faces only. */
export function boxFaces(dimensionsM: readonly [number, number, number], cellAreaPerLongFace: number): Face[] {
  const [x, y, z] = dimensionsM;
  if (!(x > 0 && y > 0 && z > 0)) throw new Error("Dimensions must be positive.");
  if (cellAreaPerLongFace < 0 || cellAreaPerLongFace > Math.min(x, y) * z)
    throw new Error("Cell area must be between 0 and the face area.");
  return [
    { id: "+X", normalBody: [1, 0, 0], areaM2: y * z, cellAreaM2: cellAreaPerLongFace },
    { id: "-X", normalBody: [-1, 0, 0], areaM2: y * z, cellAreaM2: cellAreaPerLongFace },
    { id: "+Y", normalBody: [0, 1, 0], areaM2: x * z, cellAreaM2: cellAreaPerLongFace },
    { id: "-Y", normalBody: [0, -1, 0], areaM2: x * z, cellAreaM2: cellAreaPerLongFace },
    { id: "+Z", normalBody: [0, 0, 1], areaM2: x * y, cellAreaM2: 0 },
    { id: "-Z", normalBody: [0, 0, -1], areaM2: x * y, cellAreaM2: 0 },
  ];
}

export type AttitudeMode = "sun-face" | "sun-edge" | "nadir" | "inertial" | "tumbling";
export const ATTITUDE_MODES: readonly AttitudeMode[] = ["sun-face", "sun-edge", "nadir", "inertial", "tumbling"];

export interface AttitudeContext {
  r: Vec3;
  v: Vec3;
  sunDir: Vec3;
  orbitNormal: Vec3;
}

/** A unit vector perpendicular to `a`, preferring the component of `hint` perpendicular to it. */
function perpendicular(a: Vec3, hint: Vec3): Vec3 {
  const p = sub(hint, scale(a, dot(hint, a)));
  if (Math.hypot(p[0], p[1], p[2]) > 1e-9) return unit(p);
  const alt: Vec3 = Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  return unit(sub(alt, scale(a, dot(alt, a))));
}

/** Tumbling display rate (rad/s) about a fixed body axis. Display only: the power model uses the orientation average. */
export const TUMBLE_RATE = (2 * Math.PI) / 180;
const TUMBLE_AXIS: Vec3 = unit([1, 2, 3]);

function axisAngle(axis: Vec3, angle: number): Mat3 {
  const [x, y, z] = axis;
  const c = Math.cos(angle), s = Math.sin(angle), C = 1 - c;
  return [
    [c + x * x * C, x * y * C - z * s, x * z * C + y * s],
    [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
    [z * x * C - y * s, z * y * C + x * s, c + z * z * C],
  ];
}

/** Rotation body -> ECI (columns are the body axes expressed in ECI). */
export function attitudeMatrix(mode: AttitudeMode, ctx: AttitudeContext, t: number): Mat3 {
  switch (mode) {
    case "sun-face": {
      const x = ctx.sunDir;
      const z = perpendicular(x, ctx.orbitNormal);
      return fromColumns(x, cross(z, x), z);
    }
    case "sun-edge": {
      const a = ctx.sunDir;
      const z = perpendicular(a, ctx.orbitNormal);
      const b = cross(z, a);
      const k = Math.SQRT1_2;
      return fromColumns(scale(sub(a, b), k), scale([a[0] + b[0], a[1] + b[1], a[2] + b[2]], k), z);
    }
    case "nadir": {
      const x = unit(scale(ctx.r, -1));
      const z = perpendicular(x, ctx.v);
      return fromColumns(x, cross(z, x), z);
    }
    case "inertial":
      return [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ];
    case "tumbling":
      return axisAngle(TUMBLE_AXIS, TUMBLE_RATE * t);
  }
}

/**
 * Illumination factor max(0, n·s) for each face. For "tumbling" the power model
 * uses the orientation average: for any convex body the mean projected area is
 * a quarter of its surface area (Cauchy), so every face gets 1/4.
 */
// #region excerpt:attitude
export function faceIllumination(mode: AttitudeMode, faces: readonly Face[], bodyToEci: Mat3, sunDir: Vec3): number[] {
  if (mode === "tumbling") return faces.map(() => 0.25);
  return faces.map((f) => {
    const n: Vec3 = [
      bodyToEci[0][0] * f.normalBody[0] + bodyToEci[0][1] * f.normalBody[1] + bodyToEci[0][2] * f.normalBody[2],
      bodyToEci[1][0] * f.normalBody[0] + bodyToEci[1][1] * f.normalBody[1] + bodyToEci[1][2] * f.normalBody[2],
      bodyToEci[2][0] * f.normalBody[0] + bodyToEci[2][1] * f.normalBody[1] + bodyToEci[2][2] * f.normalBody[2],
    ];
    return Math.max(0, dot(n, sunDir));
  });
}
// #endregion excerpt:attitude
