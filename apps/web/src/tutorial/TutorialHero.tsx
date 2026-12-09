// The Research page's opening scene: the live CT-REF-3U (engine trajectory, nominal scenario) with
// component highlights that say which Research Module studies each part. Loaded after hydration only.
import { useEffect, useMemo, useRef, useState } from "react";
import { applyOverrides, orbitalPeriod, scenarioParameters, semiMajorAxis, type SimulationResult } from "@cubetwin/core";
import { SpacecraftStage } from "@cubetwin/three";
import { CalloutLayer, CalloutProjector, FullscreenFrame, Icon, runSimulation, useInView } from "@cubetwin/experience";
import type { Object3D } from "three";
import { EARTH } from "../earth";

export const HIGHLIGHTS: { id: string; label: string; chapter: number; why: string }[] = [
  { id: "solar-px", label: "Solar panels", chapter: 5, why: "Module 05 · Solar Energy: why orientation decides power" },
  { id: "battery", label: "Battery pack", chapter: 6, why: "Module 06 · Battery: capacity, energy and state of charge" },
  { id: "eps", label: "Power system", chapter: 7, why: "Module 07 · EPS: generation to distribution" },
  { id: "obc", label: "Flight computer", chapter: 9, why: "Module 09 · Avionics: scheduling and state machines" },
  { id: "adcs-reaction-wheels", label: "Reaction wheels", chapter: 9, why: "Module 09 · Attitude: sensors and actuators" },
  { id: "radio-uhf", label: "UHF radio", chapter: 9, why: "Module 09 · Communications: links and visibility" },
  { id: "structure", label: "Structure", chapter: 3, why: "Module 03 · Physical CubeSat: structure and BOM" },
];

export default function TutorialHero({ reducedMotion, onChapter }: { reducedMotion: boolean; onChapter: (n: number) => void }) {
  const [run, setRun] = useState<SimulationResult | null>(null);
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(!reducedMotion);
  // × closes the card (and its 3D highlight); choosing a chip or a part opens it again.
  const [closed, setClosed] = useState(false);
  const pick = (k: number) => { setI(k); setAuto(false); setClosed(false); };
  const [anchors, setAnchors] = useState<Map<string, Object3D> | null>(null);
  const [t, setT] = useState(1500);
  const box = useRef<HTMLDivElement>(null);
  const visible = useInView(box, "0px");
  const card = useRef<HTMLDivElement>(null);
  const leader = useRef<SVGLineElement>(null);
  const params = useMemo(() => { const p = scenarioParameters("nominal"); return applyOverrides(p, { simulation: { duration: orbitalPeriod(semiMajorAxis(p.orbit.altitude)) } }); }, []);
  useEffect(() => { let alive = true; runSimulation(params).then((r) => { if (alive) setRun(r); }); return () => { alive = false; }; }, [params]);
  // Highlights advance slowly on their own until the learner picks one.
  useEffect(() => { if (!auto || !visible) return; const id = window.setInterval(() => setI((x) => (x + 1) % HIGHLIGHTS.length), 4200); return () => window.clearInterval(id); }, [auto, visible]);
  // The spacecraft moves along the engine's sunlit arc (replayed slowly; display only).
  useEffect(() => {
    if (reducedMotion || !visible || !run) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => { const dt = Math.min(0.1, (now - last) / 1000); last = now; setT((x) => (x + dt * 6 > 2600 ? 1500 : x + dt * 6)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion, visible, run]);
  const h = HIGHLIGHTS[i]!;
  return (
    <div ref={box} className="tu-hero-3d">
      <FullscreenFrame label="spacecraft" className="tu-fs">
      {run && (
        <SpacecraftStage result={run} t={t} earth={EARTH} quality="high" frameloop={visible ? "always" : "never"} reducedMotion={reducedMotion}
          selected={closed ? null : h.id} onSelect={(id) => { if (!id) return; const k = HIGHLIGHTS.findIndex((x) => x.id === id); if (k >= 0) pick(k); }} onAnchors={setAnchors}
          heroDistance={0.9} subjectOffset={0.04} label={`CT-REF-3U reference CubeSat, ${h.label} highlighted.`}>
          <CalloutProjector anchor={closed ? null : anchors?.get(h.id) ?? null} card={card} leader={leader} />
        </SpacecraftStage>
      )}
      {run && !closed && <CalloutLayer card={card} leader={leader} icon={h.id.startsWith("solar") ? <Icon.Sun /> : h.id === "battery" ? <Icon.Battery /> : h.id === "radio-uhf" ? <Icon.Signal /> : <Icon.Cube />}
        title={h.label} detail={h.why} onClose={() => { setAuto(false); setClosed(true); }}>
        <button data-analytics-id="tutorial-hero-button-1" data-analytics-event="feature_use" type="button" className="tu-callout-go" onClick={() => onChapter(h.chapter)}>Open Module {String(h.chapter).padStart(2, "0")}</button>
      </CalloutLayer>}
      <div className="tu-chips" role="radiogroup" aria-label="Highlight a component">
        {HIGHLIGHTS.map((x, k) => (
          <button data-analytics-id="tutorial-hero-button-2" data-analytics-event="feature_use" key={x.id} type="button" role="radio" aria-checked={!closed && k === i} onClick={() => pick(k)}>{x.label}</button>
        ))}
      </div>
      </FullscreenFrame>
    </div>
  );
}
