"use client";
// LabId → component. Each stage's labs are one lazily loaded chunk, so a lesson downloads only its own stage's
// experiments (and the 3D stage only when a hardware lab scrolls into view).
import { Component, lazy, Suspense, type ComponentType, type ErrorInfo, type LazyExoticComponent, type ReactNode } from "react";
import type { LabId } from "../curriculum";

/** One failing experiment shows its error in place; the lesson, its navigation and the other steps keep working. */
class LabErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  override componentDidCatch(error: Error, info: ErrorInfo) { console.error("Battery guide experiment failed:", error, info.componentStack); }
  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="bg-lab bg-lab-error" role="alert">
        <p className="bg-p"><b>This experiment stopped working.</b> The rest of the lesson is unaffected.</p>
        <p className="bg-p ct-mono bg-small">{this.state.error.message}</p>
        <button data-analytics-id="battery-guide-index-button-1" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => this.setState({ error: null })}>Try again</button>
      </div>
    );
  }
}

type P = { preset?: string };
type Mod = Record<string, unknown>;
const pick = (load: () => Promise<Mod>, name: string): LazyExoticComponent<ComponentType<P>> =>
  lazy(() => load().then((m) => ({ default: m[name] as ComponentType<P> })));

const understand = () => import("./understand") as Promise<Mod>;
const hardware = () => import("./hardware") as Promise<Mod>;
const bench = () => import("./bench") as Promise<Mod>;
const model = () => import("./model") as Promise<Mod>;
const build = () => import("./build") as Promise<Mod>;
const experiment = () => import("./experiment") as Promise<Mod>;
const validate = () => import("./validate") as Promise<Mod>;

export const LABS: Record<LabId, LazyExoticComponent<ComponentType<P>>> = {
  "twin-maturity": pick(understand, "TwinMaturityLab"), "orbit-energy": pick(understand, "OrbitEnergyLab"), fundamentals: pick(understand, "FundamentalsLab"),
  "cell-section": pick(understand, "CellSectionLab"), sizing: pick(understand, "SizingLab"),
  hardware: pick(hardware, "HardwareLab"), circuit: pick(hardware, "CircuitLab"), bench: pick(bench, "BenchLab"),
  characterization: pick(model, "CharacterizationLab"), coulomb: pick(model, "CoulombLab"), ecm: pick(model, "EcmLab"), estimation: pick(model, "EstimationLab"),
  heat: pick(model, "HeatLab"), pybamm: pick(model, "PybammLab"), ageing: pick(model, "AgeingLab"),
  architecture: pick(build, "ArchitectureLab"), "engine-walk": pick(build, "EngineWalkLab"), "bms-logic": pick(build, "BmsLogicLab"), adc: pick(build, "AdcLab"),
  telemetry: pick(build, "TelemetryLab"), replay: pick(build, "ReplayLab"), "app-map": pick(build, "AppMapLab"),
  experiment: pick(experiment, "ExperimentLab"), eclipse: pick(experiment, "EclipseLab"), "orbit-cycling": pick(experiment, "OrbitCyclingLab"), assessment: pick(experiment, "AssessmentLab"),
  verification: pick(validate, "VerificationLab"), validation: pick(validate, "ValidationLab"), calibration: pick(validate, "CalibrationLab"),
  qualification: pick(validate, "QualificationLab"), extend: pick(validate, "ExtendLab"),
};

/** Extra components a lesson body may embed next to its main lab. */
export const NetworkSolveLab = pick(bench, "NetworkSolveLab");

/** A lab with its loading state and an error boundary (a failing experiment never takes the lesson down). */
export function Lab({ id, preset }: { id: LabId; preset?: string }) {
  const C = LABS[id];
  return (
    <LabErrorBoundary>
      <Suspense fallback={<div className="bg-lab bg-lab-wait" role="status">Loading the experiment…</div>}>
        <C preset={preset} />
      </Suspense>
    </LabErrorBoundary>
  );
}

/** Any lazily loaded lab component, with the same loading state and error boundary. */
export function LazyLab({ C, preset }: { C: LazyExoticComponent<ComponentType<P>>; preset?: string }) {
  return (
    <LabErrorBoundary>
      <Suspense fallback={<div className="bg-lab bg-lab-wait" role="status">Loading the experiment…</div>}>
        <C preset={preset} />
      </Suspense>
    </LabErrorBoundary>
  );
}
