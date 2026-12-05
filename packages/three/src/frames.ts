// The ONE conversion between the physics frame and the three.js scene.
// Physics: ECI, Z towards the north pole (right-handed). three.js: Y up (right-handed).
// Mapping (x, y, z)_ECI -> (x, z, -y)_scene, a proper rotation (det = +1).
// The spacecraft model is authored in BODY coordinates (+Z long axis), so the
// scene orientation of the model is q_map * q_body->ECI.
import { Matrix4, Quaternion, Vector3 } from "three";

export const ECI_TO_SCENE = new Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
export const Q_ECI_TO_SCENE = new Quaternion().setFromRotationMatrix(ECI_TO_SCENE);

export function eciToScene(v: readonly number[], scale = 1, out = new Vector3()): Vector3 {
  return out.set((v[0] ?? 0) * scale, (v[2] ?? 0) * scale, -(v[1] ?? 0) * scale);
}

/** Scene orientation of a body whose attitude is the quaternion [x, y, z, w] (body -> ECI). */
export function bodyQuaternionToScene(q: readonly number[], out = new Quaternion()): Quaternion {
  const qa = new Quaternion(q[0], q[1], q[2], q[3]);
  return out.multiplyQuaternions(Q_ECI_TO_SCENE, qa);
}
