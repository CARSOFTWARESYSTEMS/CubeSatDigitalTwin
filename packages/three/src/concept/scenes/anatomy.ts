// The spacecraft in the studio, told by the narration: which skin is clear, which parts are lit, which lines carry
// something, how far it is drawn as a model. Every path is a connection of the hardware registry (wiring.ts).
import { Group, Vector3 } from "three";
import type { CraftRig, CraftState, PartKey } from "../../cinema/craft";
import { lying, upright } from "../../cinema/pose";
import { DATA } from "../../cinema/props/flow";
import type { SceneDef, Stage } from "../../cinema/stage";
import { cameraTrack, lerp, type CamKey } from "../../cinema/timeline";
import { craftFlows } from "../../cinema/wiring";

export type FlowId = "panel-px" | "panel-mx" | "panel-py" | "panel-my" | "battery" | "battery-out" | "bus-up" | "bus-down" | "payload-power" | "data-up" | "data-down" | "payload-data" | "coax";
export interface Anatomy {
  id: string; posterS: number; revealS: number; cam: readonly CamKey[];
  pose: "upright" | "lying";
  /** Turn about the vertical, and about the long axis when lying, rad. */
  yaw?: (t: number) => number; roll?: (t: number) => number;
  set: (t: number, c: CraftState, rig: CraftRig, s: Stage) => void;
  flows?: (t: number) => Partial<Record<FlowId, number>>;
  /** Paths of this scene only (body frame, mm), and how bright and how far along each is. */
  paths?: readonly { id: string; points: readonly (readonly [number, number, number])[]; colour?: string; radius?: number }[]; on?: (t: number) => Record<string, readonly [number, number]>;
  /** Horizontal field kept on narrow screens, wide and tall; on a tall screen a lying spacecraft is turned upright. */
  aspect?: readonly [number, number]; turn?: number; key?: number; extent?: number; backdrop?: number;
}
export const STACK_PARTS = ["payload", "sensor", "adcs", "wheels", "torquers", "obc", "eps", "battery", "pack", "extenders", "radio", "antenna", "elements"] as const satisfies readonly PartKey[];
/** Dims every assembly to `rest` except the named ones. */
export function spotlight(c: CraftState, on: Partial<Record<PartKey, number>>, rest: number) { for (const p of ["structure", "solar-px", "solar-mx", "solar-py", "solar-my", "payload", "adcs", "obc", "eps", "battery", "radio", "antenna"] as const) c.light[p] = lerp(rest, 1.35, Math.min(1, on[p] ?? 0)); }

export const anatomy = (o: Anatomy): SceneDef => ({
  id: o.id, revealS: o.revealS, posterS: o.posterS,
  create: () => {
    const root = new Group(), flows = craftFlows(), cam = cameraTrack(o.cam); root.add(flows.group); for (const p of o.paths ?? []) flows.add(p.id, p.points.map((v) => new Vector3(...v)), { colour: p.colour ?? DATA, radius: p.radius ?? 0.9, gap: 16, width: 5, speed: 34 });
    const ids: readonly FlowId[] = ["panel-px", "panel-mx", "panel-py", "panel-my", "battery", "battery-out", "bus-up", "bus-down", "payload-power", "data-up", "data-down", "payload-data", "coax"];
    return {
      root,
      update: (t, st) => {
        st.inStudio(); st.studio.centre.set(0, 0.06); st.studio.backdrop = o.backdrop ?? 1; cam(t, st.cam); const [wide, tall] = o.aspect ?? [1.5, 0.95]; st.keepAspect = lerp(wide, tall, st.tall);
        const c = st.craft.state; c.visible = true; if (o.pose === "lying") { lying(c.quaternion, o.roll?.(t) ?? -Math.PI / 4, o.yaw?.(t) ?? 0); st.cam.roll = (o.turn ?? -1.22) * st.tall; } else upright(c.quaternion, o.yaw?.(t) ?? 0);
        st.light.keyDir.set(0.4, 1, 0.75); st.light.key.intensity = o.key ?? 3; st.light.extent = o.extent ?? 0.27; st.light.envIntensity = 1; st.light.rim.position.set(-1, 0.4, -0.8); st.light.rim.intensity = 1.2;
        o.set(t, c, st.craft, st);
        const f = o.flows?.(t) ?? {}; flows.follow(c); for (const id of ids) flows.get(id).set(f[id] ?? 0, t, 1.05, 0.55); const own = o.on?.(t); if (own) for (const id of Object.keys(own)) flows.get(id).set(own[id]![0], t, own[id]![1] * 1.06, 0.75);
      },
      dispose: () => flows.dispose(),
    };
  },
});
