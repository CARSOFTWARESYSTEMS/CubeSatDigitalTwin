// 33. The finished spacecraft goes into a generic deployer: rails, a pusher on its spring, a door. No provider's hardware.
import { Group, Quaternion, Vector3 } from "three";
import { lying } from "../../cinema/pose";
import { deployer, DOOR_Z, FEET_Z } from "../../cinema/props/deployer";
import type { SceneDef } from "../../cinema/stage";
import { cameraTrack, lerp, seg } from "../../cinema/timeline";
import { cues, durationOf } from "../cues";
import { mark } from "../reach";

const c = cues(33), cam = cameraTrack([{ t: 0, pos: [0.75, 0.34, 1.02], look: [0.10, -0.01, 0], fov: 28 }, { t: c(0, 1), pos: [0.52, 0.30, 0.98], look: [0.02, -0.01, 0], fov: 28 }, { t: durationOf(33), pos: [0.70, 0.26, 0.78], look: [0.06, -0.005, 0], fov: 28 }]);
const V = new Vector3(), NAMES = [["rail", [46, -46, 250]], ["spring", [0, 30, 60]], ["door", [0, 50, DOOR_Z + 40]]] as const;
export const integrate: SceneDef = {
  id: "cd-integrate", revealS: durationOf(33), posterS: c(0, 0.45),
  create: (s) => {
    const root = new Group(), pod = deployer(s.craft.mats), q = new Quaternion(), x = new Vector3(1, 0, 0); root.add(pod.group); lying(q, -Math.PI / 2);
    for (const o of pod.group.children) if (o.position.x === 120 && o.position.y === 210) o.visible = false; // the upper stage behind it is not in this picture
    const HOME = -0.20, SEAT = (FEET_Z + 170.25 + 2.5) / 1000;
    return { root, update: (t, st) => {
      st.inStudio(-0.094, 3); st.studio.centre.set(0.05, 0.1); cam(t, st.cam); st.keepAspect = lerp(1.5, 1.05, st.tall); if (st.tall) st.cam.look.x += 0.04 * st.tall;
      const out = 0.47 * (1 - seg(t, 1.2, c(0, 0.95))), door = 1 - seg(t, c(1, 0.12), c(1, 0.5)), k = st.craft.state; pod.group.quaternion.copy(q); pod.group.position.copy(x).multiplyScalar(HOME); pod.set(Math.min(DOOR_Z - 16, FEET_Z + out * 1000), door);
      pod.group.updateMatrixWorld(); for (const [name, p] of NAMES) mark(name, V.set(p[0], p[1], p[2]).applyMatrix4(pod.group.matrixWorld));
      k.visible = true; k.antenna = 0; k.quaternion.copy(q); k.position.copy(x).multiplyScalar(HOME + SEAT + out); st.light.keyDir.set(0.5, 1, 0.8); st.light.key.intensity = 3.2; st.light.extent = 0.62; st.light.target.set(0.1, 0, 0); st.light.rim.position.set(-1, 0.5, -0.8); st.light.rim.intensity = 1.2; st.light.envIntensity = 1.05;
    }, dispose: () => pod.dispose() };
  },
};
