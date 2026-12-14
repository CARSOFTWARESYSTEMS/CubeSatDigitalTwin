"use client";
// The cinema engine's runs (shared with Presentation) and the film's own story, computed in a worker when the browser allows it.
import { useEffect, useMemo, useState } from "react";
import type { SimulationResult } from "@cubetwin/core";
import type { FilmData, Story } from "../../../three/src/concept/story";
import { computeValley, type Valley } from "../../../three/src/concept/valley-field";
import { useCinemaData } from "../presentation/useCinemaData";
import { computeStory } from "./data";

interface Made { story: Story; valley: Valley }
function compute(nominal: SimulationResult): Promise<Made> {
  return new Promise((resolve, reject) => {
    const local = () => { try { resolve({ story: computeStory(nominal), valley: computeValley() }); } catch (e) { reject(e); } };
    let done = false, w: Worker | null = null;
    const finish = (f: () => void) => { if (done) return; done = true; w?.terminate(); f(); };
    try {
      w = new Worker(new URL("./film.worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (e: MessageEvent<Partial<Made>>) => finish(() => (e.data.story && e.data.valley ? resolve({ story: e.data.story, valley: e.data.valley }) : local()));
      w.onerror = () => finish(local);
      w.postMessage(nominal);
      setTimeout(() => finish(local), 15000);
    } catch { finish(local); }
  });
}

export function useFilmData(): FilmData | null {
  const cinema = useCinemaData(), nominal = cinema?.nominal ?? null;
  const [made, setMade] = useState<Made | null>(null);
  useEffect(() => {
    if (!nominal) return;
    let off = false;
    void compute(nominal).then((x) => { if (!off) setMade(x); });
    return () => { off = true; };
  }, [nominal]);
  return useMemo(() => (cinema && made ? { ...cinema, ...made } : null), [cinema, made]);
}
