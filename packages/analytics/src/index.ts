import type { EventName } from "./events";
import type { EventParams } from "./types";
export type { EventName, EventParams };
export const trackEvent = (event: EventName, params?: EventParams) => { try { if (typeof window !== "undefined") window.__ctAnalytics?.track(event, params); } catch { /* Analytics never interrupts the app. */ } };
export const trackPageView = () => { try { if (typeof window !== "undefined") window.__ctAnalytics?.page(); } catch {} };
export const trackFeatureUsage = (feature_name: string) => trackEvent("feature_use", { feature_name });
export const trackFeatureEngagement = (feature_name: string, duration_seconds: number) => trackEvent("feature_close", { feature_name, duration_seconds });
export const trackCTAClick = (cta_id: string) => trackEvent("cta_click", { cta_id });
export const trackSimulationEvent = (event: Extract<EventName, `simulation_${string}`>, params?: EventParams) => trackEvent(event, params);
export const trackExperimentEvent = (event: Extract<EventName, `experiment_${string}`>, params?: EventParams) => trackEvent(event, params);
export const trackHardwareInteraction = (event: Extract<EventName, `model_3d_${string}` | `component_${string}` | `subcomponent_${string}` | `subsystem_${string}`>, params?: EventParams) => trackEvent(event, params);
export const trackDownload = (file_type: "csv" | "json" | "zip" | "pdf", feature_name: string) => trackEvent("file_download", { file_type, feature_name });
export const trackError = (error_code: "runtime_error" | "unhandled_rejection" | "simulation_failed" | "lesson_failed") => trackEvent("app_error", { error_code });
export const setUserId = (id: string) => { try { if (typeof window !== "undefined") window.__ctAnalytics?.setUserId(id); } catch {} };
export const clearUserId = () => { try { if (typeof window !== "undefined") window.__ctAnalytics?.setUserId(null); } catch {} };
/** Hooks at operation boundaries only; never examines inputs, results or exception messages. */
export function trackOperation<T>(operation: () => T, simulation_type: string): T {
  const start = typeof performance !== "undefined" ? performance.now() : Date.now();
  trackSimulationEvent("simulation_start", { simulation_type });
  const done = () => trackSimulationEvent("simulation_complete", { simulation_type, completion_status: "completed", duration_seconds: ((typeof performance !== "undefined" ? performance.now() : Date.now()) - start) / 1000 });
  const fail = () => trackSimulationEvent("simulation_error", { simulation_type, error_code: "simulation_failed" });
  try { const result = operation(); if (result instanceof Promise) void result.then(done, fail); else done(); return result; }
  catch (error) { fail(); throw error; }
}
