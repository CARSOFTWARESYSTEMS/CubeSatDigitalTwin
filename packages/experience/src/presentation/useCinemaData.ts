"use client";
// Loads the two reference runs (shared cache and workers of useSimulation) and the presentation's own runs, off the main
// thread when the browser allows it.
import { useEffect, useMemo, useState } from "react";
import type { SimulationResult } from "@cubetwin/core";
import type { CinemaData, CinemaRuns } from "../../../three/src/cinema/stage";
import { useScenario } from "../useSimulation";
import { computeRuns } from "./data";

function runs(nominal: SimulationResult): Promise<CinemaRuns> {
  return new Promise((resolve, reject) => {
    const local = () => { try { resolve(computeRuns(nominal)); } catch (e) { reject(e); } };
    let done = false, w: Worker | null = null;
    const finish = (f: () => void) => { if (done) return; done = true; w?.terminate(); f(); };
    try {
      w = new Worker(new URL("./presentation.worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (e: MessageEvent<{ runs?: CinemaRuns }>) => finish(() => (e.data.runs ? resolve(e.data.runs) : local()));
      w.onerror = () => finish(local);
      w.postMessage(nominal);
      setTimeout(() => finish(local), 12000); // a worker that never answers (e.g. blocked by a policy)
    } catch { finish(local); }
  });
}

export function useCinemaData(): CinemaData | null {
  const nominal = useScenario("nominal"), nadir = useScenario("nadir-science");
  const [r, setR] = useState<CinemaRuns | null>(null);
  useEffect(() => {
    if (!nominal) return;
    let off = false;
    void runs(nominal).then((x) => { if (!off) setR(x); });
    return () => { off = true; };
  }, [nominal]);
  return useMemo(() => (nominal && nadir && r ? { ...r, nominal, nadir } : null), [nominal, nadir, r]);
}
