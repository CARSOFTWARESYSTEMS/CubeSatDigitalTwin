// Slide 29. From the antenna's release to a pass over a ground station. The orbit, the Sun, the pass geometry and the
// direction the station's antennas turn to are computed from the engine's trajectory; the station is a representative
// one at an illustrative place, under a dusk pass (the ground is already dark, the spacecraft still in sunlight).
// Arcs and glowing elements show the radio wave passing, in both directions; spacing and speed are for the eye.
import { AdditiveBlending, Group, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from "three";
import { R_EARTH } from "@cubetwin/core";
import { coverage } from "../../../../core/src/coverage";
import { bodyCam, inOrbit, orbitFrame, orbitPoints, setGlobeAt } from "../orbit";
import { GroundStation, HUB_M } from "../props/station";
import { occluder, Track } from "../props/track";
import { Waves } from "../props/waves";
import type { SceneDef } from "../stage";
import { cameraTrack, camState, clamp01, lerp, pulse, seg, settle } from "../timeline";
import { craftFlows } from "../wiring";

const CUT = 6.6, RISE = 11.2, TOP = 15.6;
// Azimuth, elevation, distance about the body; look.x: aim point on the long axis.
const craftCam = cameraTrack([
  { t: 0, pos: [66, 30, 0.50], look: [0.15, 0, 0], fov: 30 },
  { t: 3.0, pos: [50, 30, 0.62], look: [0.12, 0, 0], fov: 30 },
  { t: 5.2, pos: [38, 30, 0.72], look: [0.07, 0, 0], fov: 30 },
  { t: 6.8, pos: [34, 32, 1.10], look: [0.10, 0, 0], fov: 30 },
]);
// Metres: east, up, south of the mast.
const groundCam = cameraTrack([
  { t: CUT, pos: [5.6, 1.05, 2.3], look: [-0.6, 3.05, -0.3], fov: 38 },
  { t: RISE, pos: [4.6, 1.25, 3.4], look: [-0.5, 3.35, -0.2], fov: 38 },
]);

export const communication: SceneDef = {
  id: "communication", revealS: 18, posterS: 18, ground: ["atlantic"],
  create: (s) => {
    const res = s.data.nominal, T = res.metrics.periodS, root = new Group(), space = new Group(), field = new Group(); root.add(space, field);
    // Dusk: the moment the sub-satellite point has the Sun a few degrees below its horizon.
    let tc = T; while (orbitFrame(res, tc).up.dot(orbitFrame(res, tc).sun) > -0.034 && tc < 1.5 * T) tc += 4;
    const over = orbitFrame(res, tc), home = over.up.clone().applyAxisAngle(over.along, 0.034).normalize(); // 3.9° of arc to the left of the track
    const east = new Vector3(0, 1, 0).cross(home).normalize(), south = new Vector3().crossVectors(east, home), local = new Matrix4().makeBasis(east, home, south);
    const station = new GroundStation(); field.add(station.group);
    const flows = craftFlows({ data: { gap: 18, width: 4, speed: 60 } }); root.add(flows.group);
    const down = new Waves("#a9dcff"), up = new Waves("#ffd49a"); root.add(down.mesh, up.mesh);
    // Around the station: where the spacecraft stands at least 10° above the horizon; and the track of this pass.
    const lam = (coverage(res.params.orbit.altitude, 10).centralAngleDeg * Math.PI) / 180, ring = (a: number) => Array.from({ length: 129 }, (_, i) => { const p = (i / 128) * 2 * Math.PI; return home.clone().multiplyScalar(Math.cos(a)).addScaledVector(east, Math.sin(a) * Math.cos(p)).addScaledVector(south, Math.sin(a) * Math.sin(p)).multiplyScalar(1.0015); });
    const horizon = new Track(ring(lam), () => "#cfe6fb", 2.4), dot = new Track(ring(0.006), () => "#ffd9a0", 4.5);
    const path = orbitPoints(res, tc - 620, tc + 620, 200), min = (10 * Math.PI) / 180;
    const pass = new Track(path.map((x) => x.p), (i) => { const d = path[i]!.p.clone().sub(home); return Math.asin(d.normalize().dot(home)) > min ? "#e9f4ff" : "#35577c"; }, 3);
    const mask = occluder(0.999); space.add(mask, horizon.line, dot.line, pass.line);
    // The spacecraft as the station sees it: a moving star.
    const star = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, toneMapped: false, uniforms: { k: { value: 0 } }, vertexShader: "varying vec2 p; void main() { p = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec2 p; uniform float k; void main() { float r = length(p); if (r > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 0.97, 0.9) * k * (exp(-r * r * 260.0) * 3.0 + 0.05 * exp(-r * 7.0)), 1.0); }" }));
    star.renderOrder = -5; root.add(star);
    const k = camState(), dir = new Vector3(), tip = new Vector3(), a = new Vector3(), b = new Vector3();
    const mission = (t: number) => tc + (t < RISE ? lerp(-215, -70, clamp01((t - CUT) / (RISE - CUT))) : -70 + 31.5 * (t - RISE) * (1 - 0.55 * seg(t, RISE, TOP)));
    const final = new Vector3(1.0, 0.74, 0.42).normalize(), gaze = new Vector3(-1.0, -0.50, -0.36).normalize();
    return {
      root,
      update: (t, st) => {
        const c = st.craft.state; c.visible = true;
        st.grade.fade = pulse(t, CUT - 0.35, CUT, CUT, CUT + 0.8);
        const close = t < CUT; flows.group.visible = close;
        space.visible = field.visible = star.visible = !close; down.mesh.visible = up.mesh.visible = false;
        if (close) {
          const f = orbitFrame(res, tc - 640 + 3 * t); inOrbit(st, f, 4.6); setGlobeAt(st, over.up, 8); st.sky.ground = "atlantic";
          c.quaternion.copy(f.q); c.antenna = settle(seg(t, 0.9, 3.4) * 1.0) * seg(t, 0.9, 3.4);
          craftCam(t, k); st.cam.fov = k.fov; bodyCam(st, f.q, k.pos.x, k.pos.y, k.pos.z, k.look.x);
          const open = seg(t, 2.4, 4.2); c.cutSide = [0, 1]; c.cutZ = open > 0 ? lerp(171.5, -44, open) : null;
          for (const p of ["payload", "adcs", "obc", "eps", "battery"] as const) c.light[p] = lerp(1, 0.35, open);
          flows.follow(c); const on = 2.2 * seg(t, 3.7, 4.6);
          flows.get("data-up").set(0.7 * on, t); flows.get("coax").set(on, t, seg(t, 3.9, 5.0) * 1.06);
          st.craft.root.updateMatrixWorld();
          tip.set(0, 0, 0.169).applyQuaternion(f.q); dir.copy(tip).multiplyScalar(2);
          down.set(0.55 * seg(t, 4.7, 5.6), t, tip, dir, st.cam.pos, { radius: 1.15, gap: 0.085, speed: 0.2, open: 1.2, front: 1.15 * clamp01((t - 4.7) / 2.2), start: 0.16 });
          st.light.envIntensity *= 1.3; st.light.rim.position.copy(st.cam.pos).addScaledVector(st.camUp, 0.4); st.light.rim.color.set("#dfeaff"); st.light.rim.intensity = 1.3; st.sky.stars = 0.35;
          return;
        }
        // From here the scene is centred on the station; one unit stands for `metres`.
        const f = orbitFrame(res, mission(t)), rise = seg(t, RISE, TOP), ground = 1 - seg(rise, 0.0, 0.5);
        st.sky.on = true; st.sky.sun.copy(f.sun); setGlobeAt(st, over.up, 8);
        groundCam(t, k); a.copy(k.pos); b.copy(final).multiplyScalar((0.50 + 0.0012 * (t - TOP)) * R_EARTH);
        const la = a.length(), lb = b.length(), d = a.clone().normalize().lerp(b.clone().normalize(), seg(rise, 0.0, 0.55)).normalize(), dist = Math.exp(lerp(Math.log(la), Math.log(lb), rise));
        const metres = Math.max(1, dist / lerp(la, 2.6, seg(rise, 0, 0.3)));
        st.sky.origin.copy(home).multiplyScalar(1 + 6 / R_EARTH); st.sky.metresPerUnit = metres;
        const K = R_EARTH / metres; space.scale.setScalar(K); space.position.copy(home).multiplyScalar(-K);
        field.quaternion.setFromRotationMatrix(local); field.scale.setScalar(1 / metres); field.visible = dist < 4e4;
        // The camera climbs looking into the dusk in the west; the horizon stays in the picture, from its lower edge to its middle.
        const p = d.clone().multiplyScalar(dist / R_EARTH), from = k.look.clone().sub(k.pos).normalize(), alt = Math.hypot(p.x, 1 + p.y, p.z) - 1, dip = Math.acos(1 / (1 + Math.max(0, alt))), tilt = Math.atan2(Math.hypot(p.x, p.z), 1 + p.y);
        const el = lerp(Math.asin(from.y), -(dip - tilt) + lerp(0.05, -0.035, rise), seg(rise, 0, 0.5)), az = lerp(Math.atan2(from.z, -from.x), Math.atan2(gaze.z, -gaze.x), seg(rise, 0, 0.8));
        st.cam.pos.copy(d).multiplyScalar(dist / metres); st.cam.look.copy(st.cam.pos).add(b.set(-Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)));
        st.cam.fov = lerp(k.fov, 36, rise); st.frameCam(local, new Vector3());
        // The spacecraft: a star while the camera is on the ground, the enlarged spacecraft once the pass is in view.
        const at = f.r.clone().sub(home).multiplyScalar(K), big = seg(rise, 0.82, 1);
        c.position.copy(at); c.quaternion.copy(f.q); c.scale = 0.25 * K * big; c.visible = big > 0.02;
        dir.copy(f.r).sub(home).normalize(); const li = new Vector3(dir.dot(east), dir.dot(home), dir.dot(south)); station.aim(li);
        star.visible = rise < 0.9; const R = 46; star.position.copy(dir).multiplyScalar(R).add(st.cam.pos); star.quaternion.setFromUnitVectors(FWD, dir.clone().negate()); star.scale.setScalar(R * 0.085); star.material.uniforms.k!.value = 1.5 * f.lit * (1 - seg(rise, 0.5, 0.85)) * seg(t, CUT + 0.1, CUT + 0.9);
        const tx = t > 9.4 && t < RISE + 0.9, swap = 1 - pulse(t, 9.1, 9.35, 9.45, 9.7);
        station.wave(1.35 * seg(t, CUT + 0.8, CUT + 1.6) * swap * ground, t, !tx);
        // Light: the afterglow in the west on the ground, the low Sun on the spacecraft.
        st.light.setting = rise < 0.6 ? "studio" : "orbit"; st.light.nadir.copy(home).negate();
        st.light.keyDir.copy(rise < 0.6 ? f.sun.clone().addScaledVector(home, 0.22) : f.sun); st.light.key.color.set(rise < 0.6 ? "#ff9d63" : "#fff0dc"); st.light.key.intensity = rise < 0.6 ? 1.15 * (1 - seg(rise, 0.3, 0.6)) : 5.5 * big;
        st.light.envIntensity = rise < 0.6 ? 0.34 : 0.7; st.light.target.copy(rise < 0.6 ? new Vector3().addScaledVector(home, 2 / metres) : at); st.light.extent = rise < 0.6 ? 3.6 / metres : 0.6 * c.scale * 0.36 + 0.05;
        if (rise >= 0.6) { st.light.rim.position.copy(st.cam.pos).sub(at); st.light.rim.color.set("#dfeaff"); st.light.rim.intensity = 2.2 * big; } else { st.light.rim.position.copy(east).addScaledVector(home, 0.8).addScaledVector(south, 0.9); st.light.rim.color.set("#8fb4e6"); st.light.rim.intensity = 0.7; }
        st.sky.skyFill = 0.22 * (1 - seg(rise, 0.3, 0.7)); st.sky.stars = lerp(0.75, 0.35, rise); st.sky.nightGain = lerp(0.5, 1.5, rise); st.sky.light = lerp(3.4, 1, seg(rise, 0.15, 0.8));
        space.visible = rise > 0.55;
        const show = seg(rise, 0.86, 1); horizon.set(0.75 * show, seg(t, TOP - 0.9, TOP + 0.7)); dot.set(show, 1); pass.set(0.9 * show, 1);
        // Both directions of the link, taking turns (one radio, one frequency: half duplex).
        const hub = new Vector3().addScaledVector(home, HUB_M / metres), turnS = (t - TOP) % 4.4, link = show * seg(t, TOP - 0.2, TOP + 0.4), sp = at.length(), eye = new Vector3().copy(st.cam.pos);
        down.set(0.9 * link * pulse(turnS, 0, 0.4, 2.1, 2.7), t, at, hub, eye, { radius: sp * 1.02, gap: 0.085, speed: 0.22, open: 0.62, front: clamp01(turnS / 1.5) * 1.1, start: 0.10 });
        up.set(0.9 * link * pulse(turnS, 2.0, 2.5, 4.0, 4.4), t, hub, at, eye, { radius: sp * 1.02, gap: 0.085, speed: 0.22, open: 0.34, front: clamp01((turnS - 2.0) / 1.5) * 1.1, start: 0.02 });
      },
      dispose: () => { station.dispose(); flows.dispose(); down.dispose(); up.dispose(); [horizon, dot, pass].forEach((x) => x.dispose()); star.geometry.dispose(); star.material.dispose(); mask.geometry.dispose(); },
    };
  },
};
const FWD = new Vector3(0, 0, 1);
