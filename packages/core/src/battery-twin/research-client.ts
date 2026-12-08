// Client of the local PyBaMM research service (python/battery_service, decision D28 BD-01). The service runs
// only on the researcher's machine, bound to 127.0.0.1. The hosted HTTPS site never contacts it (mixed content
// and local-network permission prompts would follow); a page served locally over http (dev server, serve-dist,
// the Mac app) may. When the service is absent, nothing is shown in place of its results.

export const RESEARCH_SERVICE_PORT = 8765;
export const RESEARCH_API = "v1";

export interface ResearchParameterSet { id: string; nominalCapacityAh: number | null; lowerCutoffV: number | null; upperCutoffV: number | null; class: "reference"; relationToHardware: string; citation: string }
export interface ResearchModel { id: "ecm" | "spm" | "spme" | "dfn"; label: string; parameterSets: string[]; variables: string[] }
export interface ResearchCapabilities {
  service: string; api: string; version: string;
  versions: Record<string, string | null>;
  models: ResearchModel[];
  parameterSets: ResearchParameterSet[];
  limits: { maxSimulatedSeconds: number; timeoutSeconds: number };
  tolerances: { rtol: number; atol: number };
  disabledOptions: { option: string; reason: string }[];
}
export type ServiceStatus =
  | { state: "unavailable"; reason: string }
  | { state: "not-connected"; url: string; reason: string }
  | { state: "connected"; url: string; capabilities: ResearchCapabilities };

export interface ResearchStep { kind: "discharge" | "charge" | "rest"; cRate?: number; untilV?: number; durationS?: number }
export interface ResearchRequest { model: ResearchModel["id"]; parameterSet: string; initialSoc: number; steps: ResearchStep[] }
export interface ResearchResult {
  record: Record<string, unknown> & { runId: string; status: string; termination: string; runtimeS: number; provenance: "SIMULATED"; class: "pybamm-reference-cell" };
  series: { time_s: number[]; voltage_V: number[]; current_A: number[] };
  variables: Record<string, { unit: string; values: number[] }>;
}
export type ResearchOutcome =
  | { ok: true; result: ResearchResult }
  | { ok: false; kind: "not-connected" | "invalid" | "unsupported" | "solver-failure" | "timeout" | "error"; message: string };

type Fetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** The service URL a page may use, or null (hosted site, https, any non-loopback host). */
export function researchServiceUrl(location: { protocol: string; hostname: string }): string | null {
  const loopback = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  return loopback && location.protocol === "http:" ? `http://127.0.0.1:${RESEARCH_SERVICE_PORT}` : null;
}

async function call(fetchImpl: Fetch, url: string, init: Parameters<Fetch>[1], timeoutMs: number) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try { return await fetchImpl(url, { ...init, signal: ctl.signal }); } finally { clearTimeout(timer); }
}

/** Health check, then capability discovery. Any failure is "not connected", never an invented result. */
export async function probeResearchService(url: string | null, fetchImpl: Fetch = fetch as unknown as Fetch, timeoutMs = 2500): Promise<ServiceStatus> {
  if (!url) return { state: "unavailable", reason: "The research service runs only next to a locally served page (see documentation/B1-PYBAMM-RESEARCH-SERVICE.md)." };
  try {
    const health = await call(fetchImpl, `${url}/${RESEARCH_API}/health`, {}, timeoutMs);
    if (!health.ok) return { state: "not-connected", url, reason: `Health check answered ${health.status}.` };
    const caps = await call(fetchImpl, `${url}/${RESEARCH_API}/capabilities`, {}, timeoutMs);
    if (!caps.ok) return { state: "not-connected", url, reason: `Capability discovery answered ${caps.status}.` };
    return { state: "connected", url, capabilities: (await caps.json()) as ResearchCapabilities };
  } catch (e) {
    return { state: "not-connected", url, reason: e instanceof Error && e.name === "AbortError" ? "No answer within the timeout." : "No research service is running on this machine." };
  }
}

/** Runs one reference-cell experiment. Errors keep their kind; no fallback result is produced. */
export async function runResearchExperiment(url: string, req: ResearchRequest, fetchImpl: Fetch = fetch as unknown as Fetch, timeoutMs = 180_000): Promise<ResearchOutcome> {
  try {
    const r = await call(fetchImpl, `${url}/${RESEARCH_API}/runs`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req) }, timeoutMs);
    const body = (await r.json().catch(() => ({}))) as { error?: string; result?: ResearchResult } & Partial<ResearchResult>;
    if (r.ok) return { ok: true, result: (body.result ?? body) as ResearchResult };
    const kind = r.status === 400 ? "invalid" : r.status === 422 ? "unsupported" : r.status === 504 ? "timeout" : r.status === 500 ? "solver-failure" : "error";
    return { ok: false, kind, message: body.error ?? `The service answered ${r.status}.` };
  } catch (e) {
    return { ok: false, kind: e instanceof Error && e.name === "AbortError" ? "timeout" : "not-connected", message: "The research service did not answer." };
  }
}
