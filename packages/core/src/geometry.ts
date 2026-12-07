// Instantaneous environment and spacecraft geometry at time t: orbit, Sun,
// shadow, attitude, per-face incidence and the absorbed/electrical powers that
// depend only on geometry. Used by the runtime at sub-step ends and RK4 stages.
import { DAY, R_EARTH } from "./constants";
import { inCylindricalShadow, sphereViewFactorToEarth } from "./eclipse";
import type { MissionParameters } from "./mission";
import { circularOrbit, meanMotion, orbitNormal, orbitalPeriod, semiMajorAxis, type CircularOrbitElements } from "./orbit";
import { attitudeMatrix, boxFaces, faceIllumination, type AttitudeMode, type Face } from "./spacecraft";
import { julianDate, sunPosition } from "./sun";
import { AU } from "./constants";
import { cross, dot, norm, quatFromMat, scale, unit, type Mat3, type Vec3 } from "./vec";

export interface GeometryContext {
  params: MissionParameters;
  elements: CircularOrbitElements;
  a: number;
  periodS: number;
  meanMotion: number;
  normal: Vec3;
  /** In-plane basis: P at argument of latitude 0 (ascending node), Q at 90 degrees. */
  P: Vec3;
  Q: Vec3;
  faces: Face[];
  totalAreaM2: number;
  jd0: number;
  fixedSun: Vec3 | null;
  /** Argument of latitude of orbit midnight (used by the artificial override), rad. */
  overrideHalfWidthRad: number | null;
}

export function geometryContext(params: MissionParameters): GeometryContext {
  const elements: CircularOrbitElements = {
    altitudeM: params.orbit.altitude,
    inclinationDeg: params.orbit.inclination,
    raanDeg: params.orbit.raan,
    argumentOfLatitudeDeg: params.orbit.argumentOfLatitudeAtEpoch,
  };
  const a = semiMajorAxis(elements.altitudeM);
  const normal = orbitNormal(elements);
  const O = (elements.raanDeg * Math.PI) / 180;
  const P: Vec3 = [Math.cos(O), Math.sin(O), 0];
  const Q = cross(normal, P);
  const faces = boxFaces(params.structure.dimensions, params.solar.cellAreaPerLongFace);
  let fixedSun: Vec3 | null = null;
  if (params.environment.sunModel === "beta") {
    const b = ((params.environment.betaAngle ?? 0) * Math.PI) / 180;
    fixedSun = unit([
      Math.cos(b) * P[0] + Math.sin(b) * normal[0],
      Math.cos(b) * P[1] + Math.sin(b) * normal[1],
      Math.cos(b) * P[2] + Math.sin(b) * normal[2],
    ]);
  }
  const periodS = orbitalPeriod(a);
  const override = params.simulation.eclipseOverride;
  return {
    params,
    elements,
    a,
    periodS,
    meanMotion: meanMotion(a),
    normal,
    P,
    Q,
    faces,
    totalAreaM2: faces.reduce((s, f) => s + f.areaM2, 0),
    jd0: julianDate(params.epochUtc),
    fixedSun,
    overrideHalfWidthRad: override === null ? null : Math.min(Math.PI, (Math.PI * override) / periodS),
  };
}

export interface SunAt {
  dir: Vec3;
  irradiance: number;
}

export function sunAt(ctx: GeometryContext, t: number): SunAt {
  const S = ctx.params.environment.solarIrradiance;
  if (ctx.fixedSun) return { dir: ctx.fixedSun, irradiance: S };
  const sun = sunPosition(ctx.jd0 + t / DAY);
  const scaleFactor = ctx.params.environment.scaleIrradianceWithDistance ? (AU / sun.distanceM) ** 2 : 1;
  return { dir: sun.direction, irradiance: S * scaleFactor };
}

const wrapPi = (x: number) => {
  const y = ((x + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  return y - Math.PI;
};

/** Shadow state at time t (geometric cylinder, or the labelled artificial override). */
export function shadowAt(ctx: GeometryContext, t: number, r?: Vec3, sun?: SunAt): boolean {
  const pos = r ?? circularOrbit(ctx.elements, t).r;
  const s = sun ?? sunAt(ctx, t);
  if (ctx.overrideHalfWidthRad === null) return inCylindricalShadow(pos, s.dir, R_EARTH);
  // An override of a full period or more means permanent shadow (no sunlit point at orbit noon).
  if (ctx.overrideHalfWidthRad >= Math.PI) return true;
  // Orbit noon = direction of the Sun's projection on the orbit plane.
  const uNoon = Math.atan2(dot(s.dir, ctx.Q), dot(s.dir, ctx.P));
  const u = Math.atan2(dot(pos, ctx.Q), dot(pos, ctx.P));
  return Math.abs(wrapPi(u - (uNoon + Math.PI))) < ctx.overrideHalfWidthRad;
}

export interface GeometryAt {
  t: number;
  r: Vec3;
  v: Vec3;
  /** Argument of latitude in [0, 2pi). */
  u: number;
  sunDir: Vec3;
  irradiance: number;
  betaDeg: number;
  attitude: Mat3;
  quaternion: [number, number, number, number];
  statistical: boolean;
  /** max(0, n_k . s) per face, before shadow (tumbling: 1/4). */
  faceCos: number[];
  /** Incidence angle per face, degrees (NaN for the statistical tumbling case). */
  faceIncidenceDeg: number[];
}

export function geometryAt(ctx: GeometryContext, t: number, mode: AttitudeMode): GeometryAt {
  const { r, v } = circularOrbit(ctx.elements, t);
  const sun = sunAt(ctx, t);
  const attitude = attitudeMatrix(mode, { r, v, sunDir: sun.dir, orbitNormal: ctx.normal }, t);
  const faceCos = faceIllumination(mode, ctx.faces, attitude, sun.dir);
  const statistical = mode === "tumbling";
  const faceIncidenceDeg = ctx.faces.map((f) => {
    if (statistical) return Number.NaN;
    const n: Vec3 = [
      attitude[0][0] * f.normalBody[0] + attitude[0][1] * f.normalBody[1] + attitude[0][2] * f.normalBody[2],
      attitude[1][0] * f.normalBody[0] + attitude[1][1] * f.normalBody[1] + attitude[1][2] * f.normalBody[2],
      attitude[2][0] * f.normalBody[0] + attitude[2][1] * f.normalBody[1] + attitude[2][2] * f.normalBody[2],
    ];
    return (Math.acos(Math.max(-1, Math.min(1, dot(n, sun.dir)))) * 180) / Math.PI;
  });
  let u = Math.atan2(dot(r, ctx.Q), dot(r, ctx.P));
  if (u < 0) u += 2 * Math.PI;
  return {
    t,
    r,
    v,
    u,
    sunDir: sun.dir,
    irradiance: sun.irradiance,
    betaDeg: (Math.asin(Math.max(-1, Math.min(1, dot(ctx.normal, sun.dir)))) * 180) / Math.PI,
    attitude,
    quaternion: quatFromMat(attitude),
    statistical,
    faceCos,
    faceIncidenceDeg,
  };
}

/** Geometry-only power terms at an instant, for a given shadow state (W). */
export interface PowerAt {
  incidentW: number;
  absorbedW: number;
  albedoW: number;
  infraredW: number;
  pvW: number;
  pvPerFaceW: number[];
  busW: number;
}

/** pvFactor (optional, lesson 24): a factor per face on the cells' output, e.g. their temperature's effect. */
export function powerAt(ctx: GeometryContext, g: GeometryAt, shadow: boolean, pvFactor?: readonly number[]): PowerAt {
  const p = ctx.params;
  const lit = shadow ? 0 : 1;
  const S = g.irradiance;
  let incidentW = 0;
  const pvPerFaceW = ctx.faces.map((f, i) => {
    const c = g.faceCos[i] ?? 0;
    incidentW += S * f.areaM2 * c * lit;
    const w = S * f.cellAreaM2 * p.solar.cellEfficiency * c * lit;
    return pvFactor ? w * (pvFactor[i] ?? 1) : w;
  });
  const pvW = pvPerFaceW.reduce((s, x) => s + x, 0);
  const rMag = norm(g.r);
  const F = sphereViewFactorToEarth(rMag, R_EARTH);
  const rHat = scale(g.r, 1 / rMag);
  const albedoW = p.thermal.absorptivity * ctx.totalAreaM2 * F * p.environment.albedo * S * Math.max(0, dot(rHat, g.sunDir)) * lit;
  const infraredW = p.thermal.emissivity * ctx.totalAreaM2 * F * p.environment.earthInfrared;
  return {
    incidentW,
    absorbedW: p.thermal.absorptivity * incidentW,
    albedoW,
    infraredW,
    pvW,
    pvPerFaceW,
    busW: pvW * p.solar.conversionEfficiency,
  };
}
