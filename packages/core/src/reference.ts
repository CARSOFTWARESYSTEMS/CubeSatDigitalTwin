// The CT-REF-3U reference mission and its scenarios, loaded from the single
// source of truth in spec/parameters. Relative paths are preserved by the sync
// script, so the vendored copy in AutonomousEV resolves the same files.
import parameterFile from "../../../spec/parameters/reference-3u.json";
import scenarioFile from "../../../spec/parameters/reference-3u.scenarios.json";
import { applyOverrides, loadParameters, type MissionParameters, type ParameterFile } from "./mission";

export interface ScenarioDefinition {
  id: string;
  name: string;
  question: string;
  overrides: Record<string, Record<string, unknown>>;
}

export const REFERENCE_PARAMETER_FILE = parameterFile as unknown as ParameterFile;
export const REFERENCE_SCENARIOS = (scenarioFile as unknown as { scenarios: ScenarioDefinition[] }).scenarios;

export function referenceMission(): MissionParameters {
  return loadParameters(REFERENCE_PARAMETER_FILE);
}

export function scenarioParameters(id: string, extra: Record<string, Record<string, unknown>> = {}): MissionParameters {
  const scenario = REFERENCE_SCENARIOS.find((s) => s.id === id);
  if (!scenario) throw new Error(`Unknown scenario "${id}".`);
  return applyOverrides(applyOverrides(referenceMission(), scenario.overrides), extra);
}

/** The annotation (unit, source, note) of a parameter, for inspectors and provenance panels. */
export function parameterAnnotation(section: string, key: string) {
  const s = (REFERENCE_PARAMETER_FILE as unknown as Record<string, Record<string, unknown>>)[section];
  return (s?.[key] ?? null) as { value: unknown; unit: string; source: string; ref?: string; note?: string } | null;
}
