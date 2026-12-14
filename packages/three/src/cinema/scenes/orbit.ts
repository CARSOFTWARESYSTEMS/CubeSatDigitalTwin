// Slide 11. From the spacecraft out to its whole orbit: 95 minutes of the engine's L1 run in a few seconds. The track is
// bright in sunlight and dim where the engine's shadow flag is set; the attitude is the run's own (Earth-pointing).
// The spacecraft is drawn far larger than life once the whole orbit is in view.
import { Group, Vector3 } from "three";
import { R_EARTH } from "@cubetwin/core";
import { between, dayPassAt, eclipseEdges, orbitFrame, orbitPoints, setGlobeAt, zoomed } from "../orbit";
import { occluder, Track } from "../props/track";
import type { SceneDef } from "../stage";
import { cameraTrack, lerp, seg } from "../timeline";

const near = cameraTrack([{ t: 0, pos: [0.74, 0.30, -0.44], look: [0, -0.02, 0], fov: 30 }, { t: 5, pos: [0.58, 0.36, -0.64], look: [0, -0.02, 0], fov: 30 }]);

export const orbit: SceneDef = {
  id: "orbit", revealS: 19, posterS: 15.2, ground: ["arabian"],
  create: (s) => {
    const res = s.data.nadir, T = res.metrics.periodS, rise = eclipseEdges(res).find((e) => !e.entering)!.t, t0 = dayPassAt(res, 9, rise);
    const root = new Group(), space = new Group(); root.add(space);
    const pts = orbitPoints(res, rise, rise + T, 480);
    const track = new Track(pts.map((x) => x.p), (i) => (pts[i]!.shadow ? "#33587f" : "#e2f1ff"), 3.2);
    const mask = occluder(0.999); space.add(track.line, mask);
    // Sun, nadir and velocity directions at the spacecraft.
    const arrows = ["#ffc776", "#79c7f2", "#eef4fb"].map((c) => { const a = new Track([new Vector3(), new Vector3(0, 0, 1)], () => c, 2.6); root.add(a.line); return a; });
    // Eight times real speed beside the spacecraft; one whole orbit once the Earth is small.
    const mission = (t: number) => t0 + 7 * t + T * (0.5 * seg(t, 9.0, 19.4) + 0.5 * Math.max(0, Math.min(1, (t - 9.6) / 9.6)) ** 1.3) + (t > 19 ? 14 * (t - 19) : 0);
    const start = orbitFrame(res, t0 + 40), n = new Vector3().crossVectors(start.r, start.along).normalize();
    const farDir = n.clone().multiplyScalar(0.46).addScaledVector(start.sun, 0.66).add(new Vector3(0, 0.20, 0)).normalize();
    return {
      root,
      update: (t, st) => {
        const f = orbitFrame(res, mission(t)), out = seg(t, 3.2, 9.6);
        setGlobeAt(st, start.up, 71); st.sky.ground = "arabian";
        near(t, st.cam); st.frameCam(f.local, st.craft.state.position);
        const a = st.cam.pos.clone(), b = farDir.clone().applyAxisAngle(n, 0.01 * t).multiplyScalar(5.0 * R_EARTH).addScaledVector(f.r, -R_EARTH);
        const p = between(a, b, out), metres = out === 0 ? 1 : p.length() / lerp(a.length(), 5, out);
        zoomed(st, f, metres, space, 4.4);
        st.cam.pos.copy(p).divideScalar(metres);
        st.cam.look.multiplyScalar(1 / metres).lerp(f.r.clone().multiplyScalar(-R_EARTH / metres), seg(out, 0.82, 1));
        st.camUp.lerp(UP, out).normalize(); st.cam.fov = lerp(30, 29, out);
        const c = st.craft.state, big = seg(out, 0.90, 1), k = R_EARTH / metres;
        c.visible = true; c.quaternion.copy(f.q); c.scale = 1 / metres + 1.3 * k * big;
        st.light.envIntensity += 0.9 * big; st.light.key.intensity *= 1 + 0.9 * big; // the enlarged spacecraft is lit to read at this size
        st.light.extent = Math.max(0.28, 0.5 * c.scale * 0.36);
        st.sky.stars = lerp(0.12, 0.5, out);
        track.set(0.95 * seg(t, 7, 9), 1);
        space.visible = out > 0.35;
        const dirs = [f.sun, f.up.clone().multiplyScalar(-1), f.along], show = seg(t, 8.6, 9.8);
        arrows.forEach((x, i) => { x.set(show * (i === 0 ? f.lit : 1) * 0.95); x.line.quaternion.setFromUnitVectors(FWD, dirs[i]!); x.line.scale.setScalar(0.30 * k); x.line.position.copy(dirs[i]!).multiplyScalar(0.03 * k); });
        st.grade.vignette = 0.35;
      },
      dispose: () => { track.dispose(); arrows.forEach((x) => x.dispose()); mask.geometry.dispose(); },
    };
  },
};
const UP = new Vector3(0, 1, 0), FWD = new Vector3(0, 0, 1);
