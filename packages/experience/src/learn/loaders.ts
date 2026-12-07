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
  "gravity-kepler-orbital-elements": () => import("../lessons/L10GravityKepler"),
  "frames-and-propagation": () => import("../lessons/L11FramesPropagation"),
  "sunlight-eclipse-perturbations": () => import("../lessons/L12SunlightEclipse"),
  "solar-radiation-photovoltaics": () => import("../lessons/L13SolarPhotovoltaics"),
  "orientation-energy-autonomy": () => import("../lessons/L14OrientationEnergy"),
  "mppt-solar-array-modelling": () => import("../lessons/L15MpptArray"),
  "battery-capacity-energy-soc": () => import("../lessons/L16BatteryEnergy"),
  "equivalent-circuit-state-estimation": () => import("../lessons/L17EcmEstimation"),
  "battery-temperature-ageing-uncertainty": () => import("../lessons/L18BatteryAgeing"),
  "power-generation-to-distribution": () => import("../lessons/L19PowerChain"),
  "loads-modes-electrical-budgets": () => import("../lessons/L20ModesBudgets"),
  "eclipse-survival-load-scheduling": () => import("../lessons/L21EclipseSurvival"),
  "radiation-conduction-optical-properties": () => import("../lessons/L22RadiationOptics"),
  "lumped-thermal-networks": () => import("../lessons/L23LumpedNetworks"),
  "coupled-electrical-thermal": () => import("../lessons/L24CoupledElectricalThermal"),
  "attitude-quaternions-sensors-actuators": () => import("../lessons/L25AttitudeDynamics"),
};
