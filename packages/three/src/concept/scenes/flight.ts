// The spacecraft in flight beside the battery's story (scenes 25, 26, 42, 43 and 44). The orbit, the Sun and the Earth's
// shadow are the engine's reference mission; the light inside the open spacecraft follows the power of the run that is
// told (story.ts). The picture shows one moment of one orbit while the chart over it runs through several.
import { Group, Vector3 } from "three";
import { inOrbit, orbitFrame, setGlobeAt } from "../../cinema/orbit";
import type { GroundId } from "../../cinema/sky";
import type { SceneDef } from "../../cinema/stage";
import { cameraTrack, clamp01, lerp, type CamKey } from "../../cinema/timeline";
import { Waves } from "../../cinema/props/waves";
import { craftFlows } from "../../cinema/wiring";
import { warp } from "../shots";
import { valueAt, type FilmData, type Story, type Trace } from "../story";

export interface Flight {
  id: string; posterS: number; revealS: number;
  /** [scene time, orbit of the story]: where the spacecraft is. Eclipse runs from 0.31 to 0.69 of an orbit. */
  phase: readonly (readonly [number, number])[];
  cam: readonly CamKey[];
  /** The run that is told, and how far it has come. */
  run: (s: Story, t: number) => { trace: Trace; x: number };
  /** 1: drawn as a model. */
  model?: (t: number) => number;
  /** How far the skin has cleared. */
  open: (t: number) => number;
  /** Brightness of a command on its way up and of telemetry on its way down, and the way of its first wave. */
  link?: (t: number) => { up: number; down: number; front: number };
  ground?: GroundId | null; lon?: number;
  /** Extra load drawn in the lower boards, 0–1. */
  fault?: (t: number) => number;
}

export const flight = (o: Flight): SceneDef => ({
  id: o.id, revealS: o.revealS, posterS: o.posterS, ground: o.ground ? [o.ground] : [],
  create: (s) => {
    const { nominal: res, story } = s.data as FilmData, T = res.metrics.periodS, phase = warp(o.phase), cam = cameraTrack(o.cam), root = new Group(), flows = craftFlows(), up = new Waves("#ffd49a"), down = new Waves("#a9dcff");
    root.add(flows.group, up.mesh, down.mesh);
    const ref = orbitFrame(res, story.startS + phase(o.posterS) * T), peak = Math.max(...story.expected.pvW), tip = new Vector3(), far = new Vector3();
    return {
      root,
      update: (t, st) => {
        const m = story.startS + phase(t) * T + 2 * t, f = orbitFrame(res, m), c = st.craft.state, { trace, x } = o.run(story, t);
        inOrbit(st, f, 4.6); setGlobeAt(st, ref.up, o.lon ?? 74); st.sky.ground = o.ground ?? null; st.sky.nightGain = 1.5; st.sky.stars = lerp(0.85, 0.2, f.lit);
        c.visible = true; c.quaternion.copy(f.q); cam(t, st.cam); st.frameCam(f.local, c.position); st.keepAspect = lerp(1.5, 0.98, st.tall); 
        const open = o.open(t), model = o.model?.(t) ?? 0, dark = 1 - f.lit;
        c.shell = lerp(1, 0.13, open); c.harness = lerp(1, 0.5, open); c.model = { mix: 0.55 * model, z: -1e5, band: 6, side: 1 };
        const w = (p: number) => Math.min(1.3, 0.25 + p / 5), load = valueAt(trace, "loadW", x), pv = (valueAt(trace, "pvW", x) / peak) * f.lit, bad = o.fault?.(t) ?? 0;
        flows.follow(c);
        flows.get("panel-px").set(2.2 * pv * open, t, 1.05, 0.5); flows.get("battery").set(1.8 * pv * open, t, 1.05, 0.5); flows.get("battery-out").set(2.6 * w(load) * dark * open, t, 1.05, 0.6);
        flows.get("bus-up").set(1.5 * w(load) * open, t, 1.05, 0.5); flows.get("bus-down").set((1.4 * w(load) + 1.9 * bad) * open, t, 1.05, 0.6); flows.get("payload-power").set(valueAt(trace, "payload", x) > 0.5 ? 1.3 * open : 0, t, 1.05, 0.4);
        for (const p of ["payload", "radio", "obc"] as const) c.light[p] = lerp(1, 0.6, open); c.light.battery = lerp(1, 1.5, open); c.light.eps = lerp(1, 1.3, open);
        const l = o.link?.(t); up.mesh.visible = down.mesh.visible = false;
        if (l) {
          tip.set(0, 0, 0.168).applyQuaternion(f.q); far.copy(tip).addScaledVector(f.up, -3).addScaledVector(f.along, 1.4).addScaledVector(f.right, -0.5);
          up.set(0.95 * l.up, t, far, tip, st.cam.pos, { radius: 3.5, gap: 0.05, speed: 0.17, open: 0.3, front: 1.05 * clamp01(l.front), start: 0.1 });
          down.set(0.8 * l.down, t, tip, far, st.cam.pos, { radius: 2.3, gap: 0.075, speed: 0.2, open: 0.8, front: 1.1 * clamp01(l.front), start: 0.1 });
        }
        st.light.extent = 0.27; st.light.envIntensity = Math.max(st.light.envIntensity * 1.3, lerp(0.5, 0.42, dark));
        st.light.rim.position.copy(st.cam.pos).addScaledVector(st.camUp, 0.35).addScaledVector(f.right, 0.3); st.light.rim.color.set("#cfe0f8"); st.light.rim.intensity = lerp(0.9, 2.3, Math.max(open, dark));
        st.grade.exposure = lerp(1, 1.12, dark);
      },
      dispose: () => { flows.dispose(); up.dispose(); down.dispose(); },
    };
  },
});
