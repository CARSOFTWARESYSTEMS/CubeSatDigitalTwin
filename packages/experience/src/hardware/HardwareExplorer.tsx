import { useAnalyticsToggle } from "../../../analytics/src/react";
// Hardware Explorer: the CT-REF-3U registry as an interactive 3D model. Hierarchy on the
// left, studio stage in the middle, the Component Engineering Inspector on the right.
// One selection bus keeps the three in step; the URL hash holds the selected ID.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { COMPONENTS, HARDWARE, hardwareById, scenarioParameters } from "@cubetwin/core";
import { HardwareStage, assemblyOf, flowsAt } from "@cubetwin/three";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame } from "../ui/primitives";
import { useScenario } from "../useSimulation";
import HardwareTree from "./HardwareTree";
import Inspector, { TABS, type Tab } from "./Inspector";
import { ROOT_ID, hardwareSelection, useHardwareSelection } from "./model";
import { CINEMATIC_LAYOUT, CINEMATIC_VIEW } from "./cinematic";

export interface HardwareExplorerProps {
  links?: { home: string; platform: string; docs?: string };
  /** The host's shared site navigation; replaces the built-in links when given (standalone app). */
  nav?: ReactNode;
}

const MAX_STEP = Math.max(...COMPONENTS.map((c) => c.assemblyStep));

/** Assemblies inside the panels (reachable only with the stack opened). */
const STACK = new Set(["eps", "obc", "battery", "bms", "thermal-heater-battery", "radio-uhf", "adcs-reaction-wheels", "adcs-magnetorquers", "payload-hm", "harness"]);
const PART_COUNT = HARDWARE.records.filter((r) => r.level >= 3 && !r.id.startsWith("phen:")).length;

function Toggle({ on, set, children, disabled, title }: { on: boolean; set: (v: boolean) => void; children: string; disabled?: boolean; title?: string }) {
  return <button data-analytics-id="hardware-explorer-button-1" data-analytics-event="feature_use" type="button" className="ctk-hw-pill" aria-pressed={on} disabled={disabled} title={title} onClick={() => set(!on)}>{children}</button>;
}

export default function HardwareExplorer({ links = { home: "/", platform: "/platform", docs: "/docs" }, nav }: HardwareExplorerProps) {
  const { selected, hovered } = useHardwareSelection();
  const reducedMotion = useReducedMotion();
  const webgl = useWebGL();
  const [tab, setTab] = useState<Tab>("Overview");
  const [explode, setExplode] = useState(0);
  const [lift, setLift] = useState(0);
  const [xray, setXray] = useState(false);
  useAnalyticsToggle(explode > 0, "exploded_view_enable", "exploded_view_disable");
  useAnalyticsToggle(xray, "view_mode_change", "view_mode_change");
  const [cutaway, setCutaway] = useState(false);
  useAnalyticsToggle(cutaway, "cutaway_view_enable", "cutaway_view_disable");
  const [reveal, setReveal] = useState(false);
  const [isolate, setIsolate] = useState(false);
  const [harness, setHarness] = useState(true);
  const [flow, setFlow] = useState(true);
  const [ground, setGround] = useState(false);
  const [spin, setSpin] = useState(false);
  // Cinematic: the stack spread along the long axis like a product render, warm key and cool rim light.
  const [cinematic, setCinematic] = useState(false);
  const [step, setStep] = useState<number | null>(null);
  const [focusNonce, setFocusNonce] = useState(0);
  const [panel, setPanel] = useState<"tree" | "inspector">("inspector");
  const [t, setT] = useState(1500);
  const [playing, setPlaying] = useState(false);
  useAnalyticsToggle(playing, "animation_play", "animation_pause");
  useAnalyticsToggle(spin, "animation_play", "animation_pause");
  // Overlays on the stage: frame the model in the band between the HUD and the toolbar.
  const hudRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [insets, setInsets] = useState({ top: 0, bottom: 0 });
  useEffect(() => {
    const hud = hudRef.current, bar = toolbarRef.current, stage = bar?.parentElement;
    if (!hud || !bar || !stage || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const s = stage.getBoundingClientRect(), b = bar.getBoundingClientRect(), u = hud.getBoundingClientRect();
      const next = { top: Math.max(0, Math.round(u.bottom - s.top)), bottom: Math.max(0, Math.round(s.bottom - b.top)) };
      setInsets((p) => (p.top === next.top && p.bottom === next.bottom ? p : next));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(stage); ro.observe(bar); ro.observe(hud);
    measure();
    return () => ro.disconnect();
  }, []);

  const result = useScenario("nominal");
  const params = useMemo(() => scenarioParameters("nominal"), []);
  const end = result?.samples.at(-1)?.t ?? 0;

  // Deep link: #<registry id> selects on load and follows the selection.
  useEffect(() => {
    const read = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (id && hardwareById(id)) hardwareSelection.select(id);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  useEffect(() => {
    const want = selected && selected !== ROOT_ID ? `#${encodeURIComponent(selected)}` : "";
    if (window.location.hash !== want) window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${want}`);
  }, [selected]);

  // Mission clock for live power flow and ENGINE telemetry: 1 s on screen = 2 simulated minutes.
  // The clock runs every frame, but the page state changes only when the engine sample changes (one
  // sample per simulation step): power flow and telemetry are per-sample values, so re-rendering the
  // tree, stage and inspector 60 times a second showed nothing new and cost frame time.
  const tNow = useRef(t);
  useEffect(() => { tNow.current = t; }, [t]);
  const sampleStep = result?.params.simulation.step ?? 10;
  useEffect(() => {
    if (!playing || !end) return;
    let raf = 0, last = performance.now(), sim = tNow.current;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now; // a background tab never jumps
      const prev = sim;
      sim = sim + dt * 120 > end ? 0 : sim + dt * 120;
      if (Math.floor(sim / sampleStep) !== Math.floor(prev / sampleStep)) setT(sim);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, end, sampleStep]);

  // Guided assembly: one step every 1.1 s, then the full spacecraft.
  useEffect(() => {
    if (step === null) return;
    const id = setTimeout(() => setStep((s) => (s === null || s >= MAX_STEP ? null : s + 1)), reducedMotion ? 600 : 1100);
    return () => clearTimeout(id);
  }, [step, reducedMotion]);

  // Parts inside the board stack are enclosed by the panels and neighbouring boards: open the
  // spacecraft (animated explode) when one is selected, so the camera can reach it.
  // What the explorer opened by itself is closed again when the selection leaves the stack;
  // anything the user set by hand stays as it is.
  const auto = useRef({ explode: false, cut: false });
  useEffect(() => {
    const r = selected ? hardwareById(selected) : null;
    const a = r && r.level >= 2 ? assemblyOf(r.id) : null;
    if (a && STACK.has(a)) {
      setExplode((e) => { if (e < 0.75) { auto.current.explode = true; return 0.75; } return e; });
      setCutaway((c) => { if (!c) auto.current.cut = true; return true; });
    } else {
      if (auto.current.explode) { auto.current.explode = false; setExplode(0); }
      if (auto.current.cut) { auto.current.cut = false; setCutaway(false); }
    }
  }, [selected]);
  const userExplode = (v: number) => { auto.current.explode = false; setExplode(v); };
  const userCutaway = (v: boolean) => { auto.current.cut = false; setCutaway(v); };

  const select = useCallback((id: string | null) => { hardwareSelection.select(id); if (id) setPanel("inspector"); }, []);
  const hover = useCallback((id: string | null) => hardwareSelection.hover(id), []);
  const focusTarget = selected && selected !== ROOT_ID ? selected : null;
  const isolateTarget = isolate && focusTarget ? focusTarget : null;
  const selectedRecord = selected ? hardwareById(selected) : null;
  const flows = flow && result ? flowsAt(result, t) : null;

  const actions = {
    focus: () => setFocusNonce((n) => n + 1),
    isolate: () => setIsolate((v) => !v), isolated: isolate,
    reveal: () => setReveal((v) => !v), revealed: reveal,
    cutaway: () => userCutaway(!cutaway), cut: cutaway,
  };

  const stageLabel = `CT-REF-3U hardware model${selectedRecord ? `, ${selectedRecord.name} selected` : ""}${explode > 0.05 ? ", exploded" : ""}${cutaway ? ", cut away" : ""}${xray ? ", x-ray" : ""}.`;

  return (
    <div className="ctk-hw" data-panel={panel}>
      {nav ? (
        <header className="ctk-hw-top with-site-nav">
          {nav}
          <p className="ctk-hw-honest">Educational reference design · {PART_COUNT} modelled parts · not flight hardware · CERN-OHL-P-2.0</p>
        </header>
      ) : (
        <header className="ctk-hw-top">
          <a className="ctk-hw-brand" href={links.home}><b>CubeTwin</b><span>Hardware Explorer · CT-REF-3U HW-A</span></a>
          <nav className="ctk-hw-nav" aria-label="CubeTwin">
            <a href={links.platform}>Platform</a>
            {links.docs && <a href={links.docs}>Documentation</a>}
          </nav>
          <p className="ctk-hw-honest">Educational reference design · {PART_COUNT} modelled parts · not flight hardware · CERN-OHL-P-2.0</p>
        </header>
      )}

      <aside className="ctk-hw-tree" aria-label="Hardware hierarchy">
        <HardwareTree selected={selected} hovered={hovered} onSelect={select} onHover={hover} />
      </aside>

      <section data-analytics-section="hardware-explorer-section-1" className="ctk-hw-stage" aria-label="3D hardware model">
        {/* Full screen keeps the model, its hover read-out and the whole toolbar together. */}
        <FullscreenFrame label="hardware model" className="ctk-hw-fs">
        {webgl === false ? (
          <div className="ctk-fallback"><p>3D needs WebGL, which this browser has turned off. The hierarchy and the inspector still work.</p></div>
        ) : (
          <HardwareStage
            label={stageLabel}
            className="ctk-hw-canvas"
            focus={focusTarget}
            focusNonce={focusNonce}
            explode={explode}
            explodeLayout={cinematic ? CINEMATIC_LAYOUT : undefined}
            look={cinematic ? "cinematic" : "studio"}
            homeDistance={cinematic ? 1.5 : undefined}
            homeDirection={cinematic ? CINEMATIC_VIEW : undefined}
            localExplode={lift}
            xray={xray}
            cutaway={cutaway}
            revealInternals={reveal}
            isolate={isolateTarget}
            groundConfig={ground}
            showHarness={harness}
            flows={flows}
            assemblyStep={step}
            reducedMotion={reducedMotion}
            autoRotate={spin}
            insets={insets}
            selected={null}
            selectedPart={focusTarget}
            hoveredPart={hovered && hovered !== selected ? hovered : null}
            onSelectPart={(id) => select(id)}
            onHoverPart={hover}
          />
        )}
        <div className="ctk-hw-hud" aria-live="polite" ref={hudRef}>
          {hovered && hovered !== selected ? <span><b>{hardwareById(hovered)?.name ?? hovered}</b> <span className="ctk-muted">{assemblyOf(hovered) ?? ""}</span></span>
            : step !== null ? <span>Assembly step {step} of {MAX_STEP}: <b>{COMPONENTS.filter((c) => c.assemblyStep === step).map((c) => c.name).join(", ")}</b></span>
            : <span className="ctk-muted">Click any part. Drag to orbit, scroll or pinch to zoom.</span>}
        </div>
        {/* The same controls as before, in four labelled groups: layout, inspection, overlays, motion. */}
        <div className="ctk-hw-toolbar" role="toolbar" aria-label="3D view" ref={toolbarRef}>
          <div className="ctk-hw-tgroup" role="group" aria-label="Layout">
            <span className="ctk-hw-tlabel" aria-hidden="true">Layout</span>
            <span className="ctk-hw-tctl">
              <label className="ctk-hw-slider">Explode<input data-analytics-id="hardware-explorer-input-1" data-analytics-event="parameter_change" type="range" min={0} max={1} step={0.01} value={explode} onChange={(e) => userExplode(+e.target.value)} /></label>
              <label className="ctk-hw-slider" title="Lift the parts off the selected assembly's boards (all boards when nothing is selected)">Lift parts<input data-analytics-id="hardware-explorer-input-2" data-analytics-event="parameter_change" type="range" min={0} max={1} step={0.01} value={lift} onChange={(e) => setLift(+e.target.value)} /></label>
              <button data-analytics-id="hardware-explorer-button-2" data-analytics-event="feature_use" type="button" className="ctk-hw-pill" aria-pressed={step !== null} onClick={() => { userExplode(0); setStep((s) => (s === null ? 1 : null)); }}>{step === null ? "Assemble" : "Stop"}</button>
              <Toggle on={cinematic} title="Spread the stack along the long axis, product-render lighting"
                set={(v) => { setCinematic(v); select(null); setIsolate(false); userCutaway(false); setStep(null); userExplode(v ? 1 : 0); setSpin(false); setFocusNonce((n) => n + 1); }}>Cinematic</Toggle>
            </span>
          </div>
          <div className="ctk-hw-tgroup" role="group" aria-label="Inspect">
            <span className="ctk-hw-tlabel" aria-hidden="true">Inspect</span>
            <span className="ctk-hw-tctl">
              <Toggle on={cutaway} set={userCutaway} title="Cut away the shell quadrant facing you">Cutaway</Toggle>
              <Toggle on={xray} set={setXray}>X-ray</Toggle>
              <Toggle on={reveal} set={setReveal} title="Wheel rotors, cells under the heater film, parts under the RF shield">Internals</Toggle>
              <Toggle on={isolate} set={setIsolate} disabled={!focusTarget} title="Ghost everything except the selection">Isolate</Toggle>
            </span>
          </div>
          <div className="ctk-hw-tgroup" role="group" aria-label="Show">
            <span className="ctk-hw-tlabel" aria-hidden="true">Show</span>
            <span className="ctk-hw-tctl">
              <Toggle on={harness} set={setHarness}>Harness</Toggle>
              <Toggle on={flow} set={setFlow} title="Power flow from the L1 engine (nominal scenario)">Power flow</Toggle>
              <Toggle on={ground} set={setGround} title="RBF pin fitted, antenna elements stowed">Ground config</Toggle>
            </span>
          </div>
          <div className="ctk-hw-tgroup" role="group" aria-label="Motion">
            <span className="ctk-hw-tlabel" aria-hidden="true">Motion</span>
            <span className="ctk-hw-tctl">
              <button data-analytics-id="hardware-explorer-button-3" data-analytics-event="feature_use" type="button" className="ctk-hw-pill" aria-pressed={playing} onClick={() => setPlaying((p) => !p)} disabled={!result}>{playing ? "Pause orbit" : "Play orbit"}</button>
              <Toggle on={spin} set={setSpin}>Turntable</Toggle>
              <span className="ctk-hw-clock ctk-mono" title="Mission time of the L1 engine run (nominal scenario)">t = {Math.round(t / 60)} min</span>
            </span>
          </div>
          <button data-analytics-id="hardware-explorer-button-4" data-analytics-event="feature_use" type="button" className="ctk-hw-pill" onClick={() => { select(null); setIsolate(false); userExplode(0); setLift(0); userCutaway(false); setXray(false); setCinematic(false); setSpin(false); setFocusNonce((n) => n + 1); }}>Reset</button>
        </div>
        </FullscreenFrame>
      </section>

      <div className="ctk-hw-switch" role="tablist" aria-label="Panel">
        <button data-analytics-id="hardware-explorer-button-5" data-analytics-event="tab_select" type="button" role="tab" aria-selected={panel === "tree"} onClick={() => setPanel("tree")}>Parts</button>
        <button data-analytics-id="hardware-explorer-button-6" data-analytics-event="tab_select" type="button" role="tab" aria-selected={panel === "inspector"} onClick={() => setPanel("inspector")}>Inspector</button>
      </div>

      <aside className="ctk-hw-inspector" aria-label="Component Engineering Inspector">
        <Inspector id={selected} tab={tab} onTab={setTab} onSelect={select} onHover={hover} result={result} params={params} t={t} actions={actions} />
      </aside>
    </div>
  );
}

export { TABS };
