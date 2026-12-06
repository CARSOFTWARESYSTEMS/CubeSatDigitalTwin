// Lesson modules, loaded on demand (one chunk per lesson; no lesson's scene or code loads until
// its page opens). A slug appears here only when its lesson is implemented; curriculum.ts marks
// it "available" only once it has also passed the completion gate (curriculum.test.ts checks both).
import type { ComponentType } from "react";
import type { EarthTextures } from "@cubetwin/three";
import type { LessonInfo } from "./curriculum";

export interface LessonLinks { tutorial: string; experiment: string; platform: string; hardware: string; keynote: string; packageHref?: string }
export interface LessonModuleProps { info: LessonInfo; earth: EarthTextures | null; links: LessonLinks }

export const LESSON_LOADERS: Record<string, () => Promise<{ default: ComponentType<LessonModuleProps> }>> = {
  "what-is-a-digital-twin": () => import("../lessons/L01WhatIsADigitalTwin"),
  "model-simulator-emulator-twin": () => import("../lessons/L02ToolsCompared"),
  "physics-data-hybrid-twins": () => import("../lessons/L03ModellingApproaches"),
  "what-is-a-satellite": () => import("../lessons/L04WhatIsASatellite"),
  "cubesat-anatomy-interfaces": () => import("../lessons/L05AnatomyInterfaces"),
  "requirements-budgets-lifecycle": () => import("../lessons/L06RequirementsBudgets"),
  "structure-hardware-bom": () => import("../lessons/L07StructureBom"),
  "firmware-sensors-interfaces": () => import("../lessons/L08FirmwareSensors"),
  "flight-ground-software-verification": () => import("../lessons/L09FlightGroundSoftware"),
  "orientation-energy-autonomy": () => import("../lessons/L14OrientationEnergy"),
};
