// @cubetwin/experience — Keynote, flagship experiment, lessons and shared UI.
export { default as Keynote } from "./keynote/Keynote";
export type { KeynoteProps } from "./keynote/types";
export { SLIDES } from "./keynote/content";
export type { KeynoteLinks } from "./keynote/types";
export { default as Flagship, presetConfig, paramsFor, verdict, firstEclipse } from "./flagship/Flagship";
export { validateImport, configExport, runExport, samplesCsv, capacitySummary, DURATIONS, CONFIG_SCHEMA, RUN_SCHEMA, type FlagshipConfig, type CompareMode } from "./flagship/config";
export { runSimulation, useSimulation, useScenario } from "./useSimulation";
export { LineChart, Tex, V, Badge, Code, FullscreenFrame } from "./ui/primitives";
export { useWebGL, useReducedMotion } from "./ui/capabilities";
export { default as OrientationLesson, type LessonProps } from "./lesson/OrientationLesson";
export { default as CurriculumMap } from "./lesson/CurriculumMap";
export { CURRICULUM } from "./curriculum";
export { default as HardwareExplorer, type HardwareExplorerProps } from "./hardware/HardwareExplorer";
export { hardwareSelection, useHardwareSelection } from "./hardware/model";
