// Cinematic exploded presentation of CT-REF-3U (Hardware Explorer "Cinematic", lessons 05 and 07).
/**
 * Cinematic exploded layout (mm at explode = 1, body frame: Z along the long axis). The board stack
 * spreads along the long axis in front of the camera; the frame and the four panels move aside so
 * every board is seen clear of the structure, like a product render. Presentation only: no part
 * changes size, shape or relative order.
 */
// Screen-right for the cinematic camera, in the body frame (the camera looks along CINEMATIC_VIEW).
export const R = [0.66, 0.75] as const;
export const side = (d: number): [number, number, number] => [Math.round(R[0] * d), Math.round(R[1] * d), 0];
export const CINEMATIC_LAYOUT: Record<string, [number, number, number]> = {
  structure: side(-215), "solar-mx": side(-345), "solar-my": side(-465), "solar-px": side(215), "solar-py": side(340),
  "payload-hm": [0, 0, -300], "adcs-reaction-wheels": [0, 0, -205], "adcs-magnetorquers": [0, 0, -205],
  obc: [0, 0, -102], eps: [0, 0, 0], battery: [0, 0, 102], "radio-uhf": [0, 0, 205], "antenna-uhf": [0, 0, 300], harness: [0, 0, 0],
};
/** Scene-frame viewing direction of the cinematic camera (slightly above the stack, three-quarter view). */
export const CINEMATIC_VIEW: [number, number, number] = [0.7, 0.44, 0.58];
