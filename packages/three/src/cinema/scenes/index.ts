// The scene registry: one entry per animated slide, in slide order.
import type { SceneDef } from "../stage";
import { assembly } from "./assembly";
import { attitude } from "./attitude";
import { battery } from "./battery";
import { communication } from "./communication";
import { computer } from "./computer";
import { exploded } from "./exploded";
import { formFactors } from "./form-factors";
import { lifecycle } from "./lifecycle";
import { mission } from "./mission";
import { orbit } from "./orbit";
import { payload } from "./payload";
import { power } from "./power";
import { reveal } from "./reveal";
import { structure } from "./structure";
import { testing } from "./testing";

export const SCENE_IDS = ["reveal", "form-factors", "mission", "orbit", "exploded", "structure", "power", "battery", "attitude", "communication", "computer", "payload", "cubetwin", "assembly", "testing", "lifecycle"] as const;
export type SceneId = (typeof SCENE_IDS)[number];
export const SCENES = { reveal, "form-factors": formFactors, mission, orbit, exploded, structure, power, battery, attitude, communication, computer, payload, assembly, testing, lifecycle, ...Object.fromEntries(["cubetwin"].map((k) => [k, reveal])) } as unknown as Record<SceneId, SceneDef>;
