// Research service client: availability, disconnection and error handling without fabricated results (B1).
import { describe, expect, it } from "vitest";
import { probeResearchService, researchServiceUrl, runResearchExperiment } from "./research-client";

const reply = (status: number, body: unknown) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const req = { model: "spm" as const, parameterSet: "Chen2020", initialSoc: 1, steps: [{ kind: "discharge" as const, cRate: 1, untilV: 2.5 }] };

describe("research service client", () => {
  it("is never contacted from the hosted https site or a non-loopback host", () => {
    expect(researchServiceUrl({ protocol: "https:", hostname: "cubetwin.ev.engineer" })).toBeNull();
    expect(researchServiceUrl({ protocol: "https:", hostname: "localhost" })).toBeNull();
    expect(researchServiceUrl({ protocol: "http:", hostname: "192.168.1.5" })).toBeNull();
    expect(researchServiceUrl({ protocol: "http:", hostname: "127.0.0.1" })).toBe("http://127.0.0.1:8765");
  });
  it("reports unavailable or not connected instead of results", async () => {
    expect((await probeResearchService(null)).state).toBe("unavailable");
    const down = await probeResearchService("http://127.0.0.1:8765", async () => { throw new TypeError("fetch failed"); });
    expect(down.state).toBe("not-connected");
    const out = await runResearchExperiment("http://127.0.0.1:8765", req, async () => { throw new TypeError("fetch failed"); });
    expect(out).toEqual({ ok: false, kind: "not-connected", message: "The research service did not answer." });
  });
  it("keeps the kind of each service error", async () => {
    expect(await runResearchExperiment("u", req, reply(422, { error: "SPM is not offered with ECM_Example." }))).toEqual({ ok: false, kind: "unsupported", message: "SPM is not offered with ECM_Example." });
    expect((await runResearchExperiment("u", req, reply(500, { error: "solver failed" }))).ok).toBe(false);
    expect(((await runResearchExperiment("u", req, reply(500, { error: "x" }))) as { kind: string }).kind).toBe("solver-failure");
    expect(((await runResearchExperiment("u", req, reply(400, { error: "x" }))) as { kind: string }).kind).toBe("invalid");
  });
  it("connects when health and capabilities answer", async () => {
    const caps = { service: "cubetwin-battery-research", api: "v1", version: "1.0.0", versions: {}, models: [], parameterSets: [], limits: { maxSimulatedSeconds: 1, timeoutSeconds: 1 }, tolerances: { rtol: 1e-6, atol: 1e-8 }, disabledOptions: [] };
    const s = await probeResearchService("http://127.0.0.1:8765", reply(200, caps));
    expect(s.state).toBe("connected");
  });
});
