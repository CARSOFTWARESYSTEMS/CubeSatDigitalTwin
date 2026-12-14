// What a scene can use: the one spacecraft, the sky, the lights, the camera and the engine's results. A scene writes the
// whole picture for its time t; the stage applies it. Nothing here computes physics.
import { Group, Matrix4, PerspectiveCamera, Quaternion, Scene, Vector2, Vector3 } from "three";
import { R_EARTH, type SimulationResult, type TwinRun } from "@cubetwin/core";
import type { AttitudeRun, Quat } from "../../../core/src/attitude-dynamics";
import type { ScheduleRun } from "../../../core/src/obc";
import type { BodyRun } from "../../../core/src/thermal-3u";
import type { CraftRig } from "./craft";
import type { Lighting } from "./light";
import type { Grade } from "./pipeline";
import type { GroundId, Sky } from "./sky";
import { Studio } from "./props/studio";
import { ViewState } from "./temporal";
import { camState, clamp01, type CamState, type V3 } from "./timeline";

export type Tier = "high" | "medium" | "low";

/** Engine runs behind the scenes, computed by packages/experience/src/presentation/data.ts. */
export interface CinemaRuns {
  /** L2 attitude: B-dot detumbling from the tip-off rates until the rate stays below 0.5 °/s. */
  detumble: AttitudeRun;
  detumbledS: number;
  /** The attitude drawn while detumbling (the engine's rate at that moment, at a fixed multiple) and its mission time. */
  drawQ: Quat[];
  drawMissionS: number[];
  /** L2 attitude: reaction-wheel slews of +X to the Sun and then of the payload end to the Earth, from `slewStartS` of the orbit. */
  toSun: AttitudeRun;
  toEarth: AttitudeRun;
  slewStartS: number;
  /** L2 thermal network of the body over the reference mission. */
  body: BodyRun;
  /** L2 pack model (the Operate workspace's solver) through one orbit, from the eclipse entry at `packStartS`. */
  pack: TwinRun;
  packStartS: number;
  /** Onboard-computer schedule with a priority-inversion fault (watchdog reset) and with priority inheritance. */
  fault: ScheduleRun;
  healthy: ScheduleRun;
}
export interface CinemaData extends CinemaRuns { nominal: SimulationResult; nadir: SimulationResult }

export interface SceneInstance { root: Group; update: (t: number, s: Stage) => void; dispose?: () => void }
export interface SceneDef {
  id: string;
  /** Length of the reveal, s; the scene then drifts gently and stays complete. */
  revealS: number;
  /** Time shown as a still: reduced motion, and the first frame while the rest loads. */
  posterS: number;
  /** Close-ups of the ground the scene shows. */
  ground?: readonly GroundId[];
  create: (s: Stage) => SceneInstance;
}

export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(30, 16 / 9, 0.02, 60);
  craft!: CraftRig;
  aspect = 16 / 9;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly up = new Vector3(0, 1, 0);
  readonly studio = new Studio();
  readonly cam: CamState = camState();
  /** Up direction of the camera (scene axes). */
  readonly camUp = new Vector3(0, 1, 0);
  near = 0.02; far = 60;
  /** This frame's view and the last one shown (temporal.ts). */
  readonly view = new ViewState();
  readonly last = new ViewState();
  /** Horizontal field kept on narrow screens: below this aspect ratio the view widens vertically instead of cropping the sides. */
  keepAspect = 1.34;
  /** 1 on a phone held upright, 0 on a wide screen. */
  get tall() { return clamp01((0.95 - this.aspect) / 0.35); }

  constructor(readonly sky: Sky, readonly light: Lighting, readonly grade: Grade, readonly data: CinemaData, readonly tier: Tier, private readonly defaults: Grade) {
    sky.add(this.scene as unknown as Group);
    light.add(this.scene); this.studio.add(this.scene);
    this.scene.add(this.camera);
  }

  begin() {
    this.craft.reset(); this.sky.reset(); this.light.reset(); this.studio.reset();
    Object.assign(this.grade, this.defaults);
    this.cam.fov = 30; this.cam.roll = 0; this.camUp.set(0, 1, 0); this.near = 0.02; this.far = 60; this.keepAspect = 1.34;
  }

  /** Applies the scene's state. `px`: drawn pixels per CSS pixel; `shift`: the frame's sub-pixel offset, as a fraction of the picture. */
  commit(px: number, shift?: Vector2) {
    const c = this.camera, s = this.cam;
    c.position.copy(s.pos);
    this.m.lookAt(s.pos, s.look, this.camUp);
    c.quaternion.setFromRotationMatrix(this.m);
    if (s.roll) c.quaternion.multiply(this.q.setFromAxisAngle(Z, s.roll));
    const tan = Math.tan((s.fov * Math.PI) / 360) * Math.max(1, this.keepAspect / this.aspect);
    c.fov = (2 * Math.atan(tan) * 180) / Math.PI; c.aspect = this.aspect; c.near = this.near; c.far = this.far;
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.craft.commit();
    const v = this.view, p = c.projectionMatrix.elements, b = this.craft.root.matrixWorld;
    v.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); v.camera.copy(c.matrixWorld); v.p00 = p[0]!; v.p11 = p[5]!; v.p02 = p[8]!; v.p12 = p[9]!; v.near = c.near; v.far = c.far; v.distance = s.pos.distanceTo(s.look);
    if (this.craft.state.visible) { v.body.copy(b); v.bodyInv.copy(b).invert(); this.craft.reach(v.reach); } else v.reach.set(0, 0, 0, 0);
    v.sky = this.sky.on; v.earth = this.sky.earthOn; v.metres = this.sky.metresPerUnit; v.origin.copy(this.sky.origin); v.toEarth.copy(this.sky.toEarth); v.eye.copy(c.position).multiplyScalar(v.metres / R_EARTH).add(v.origin);
    if (shift) { p[8]! -= 2 * shift.x; p[9]! -= 2 * shift.y; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); }
    this.light.commit(this.scene); this.sky.commit(c, px, this.last.id === v.id && !v.cutFrom(this.last) ? this.last : null); this.studio.commit(this.aspect);
  }

  /** The product-photography setting: backdrop, floor and soft boxes. `floorY` null: no floor. */
  inStudio(floorY: number | null = null, size = 4) {
    this.light.setting = "studio"; this.studio.backdrop = 1;
    if (floorY !== null) { this.studio.floor = 1; this.studio.floorY = floorY; this.studio.floorSize = size; }
  }

  /** Places the camera from a track whose keys are in a local frame (right, up, forward) about `at`. */
  frameCam(frame: Matrix4, at: Vector3) { this.cam.pos.applyMatrix4(frame).add(at); this.cam.look.applyMatrix4(frame).add(at); this.camUp.copy(this.up).transformDirection(frame); }
}
const Z = new Vector3(0, 0, 1);

export const v3 = (p: V3) => new Vector3(p[0], p[1], p[2]);
