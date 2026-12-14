// Attitudes of the spacecraft in the studio. Body frame: +Z is the antenna end.
import { Quaternion, Vector3 } from "three";

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), q1 = new Quaternion(), q2 = new Quaternion();
/** Standing on its −Z end; yaw turns it about the vertical (0: the −Y face looks at +z, towards the camera). */
export const upright = (out: Quaternion, yaw = 0) => out.setFromAxisAngle(Y, yaw).multiply(q1.setFromAxisAngle(X, -Math.PI / 2));
/** Lying with +Z to the right of the picture; roll turns it about its own long axis. */
export const lying = (out: Quaternion, roll = 0, yaw = 0) => out.setFromAxisAngle(Y, yaw + Math.PI / 2).multiply(q2.setFromAxisAngle(Z, roll));
