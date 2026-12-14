// Presenter notes and scientific details per chapter. Equations use CubeTwin's own symbols and constants.
export interface Equation { label: string; tex: string; note?: string }
export interface ChapterNotes {
  say: { title: string; points: string };
  physics: readonly string[];
  equations: readonly Equation[];
  hardware: readonly string[];
  interfaces: readonly string[];
  design: readonly string[];
  practice: readonly string[];
  validation: readonly string[];
  limitations: readonly string[];
  /** Model registry IDs behind the chapter (packages/core/src/registry.ts). */
  models: readonly string[];
  /** Reference IDs (references.ts). */
  refs: readonly string[];
}
export const NOTES: Record<string, ChapterNotes> = {};
export const GENERAL_NOTES: Record<"opening" | "demo" | "thanks", string> = {
  opening: "Open on the title. Say what the talk does: one spacecraft, fifteen chapters, from first principles to orbit. The next slide plays by itself.",
  demo: "Each link opens the working platform over this slide. Escape or “Return to presentation” brings you back here, and the next slide is the last.",
  thanks: "Leave this slide up during questions.",
};
