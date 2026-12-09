"use client";
import { trackEvent, trackOperation } from "../../../analytics/src";
// Flagship experiment: "Will the spacecraft survive its next eclipse — and the next fifty?"
// Every number is computed by the engine (Web Worker) for the current controls; this
// file only selects, formats and plots engine output.
import { createContext, memo, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import {
  ATTITUDE_MODES, FACE_IDS, J_PER_WH, MATURITY_STATEMENT, referenceMission, REFERENCE_SCENARIOS, sampleIndexAt,
  type AttitudeMode, type SimulationResult,
} from "@cubetwin/core";
import { OrbitStage, SPACECRAFT_ENLARGEMENT, SpacecraftStage, type EarthTextures } from "@cubetwin/three";
import { runSimulation } from "../useSimulation";
import type { RunResult } from "../decimate";
import { LineChart, V, Badge, FullscreenButton, FullscreenFrame, useElementWidth, useFullscreen } from "../ui/primitives";
import { useMedia, useReducedMotion, useWebGL } from "../ui/capabilities";
import { Gauge, OrbitTracker } from "../design/widgets";
import { Icon } from "../design/icons";
import { ClockTimeline, eclipseBands, useClockTime, useInView, usePlaybackClock, type Clock } from "../learn/lab";
import {
  capacitySummary, COMPARE_ATTITUDES, COMPARE_SCENARIOS, compareMode, configExport, DURATIONS, paramsFor, presetConfig, RANGES, runExport,
  samplesCsv, validateImport, type CompareMode, type FlagshipConfig,
} from "./config";

export { presetConfig, paramsFor, type FlagshipConfig } from "./config";

const ATT_COLORS: Record<AttitudeMode, string> = { "sun-face": "#22d3ee", "sun-edge": "#a78bfa", nadir: "#fbbf24", tumbling: "#f472b6", inertial: "#94a3b8" };
const ATT_LABEL: Record<AttitudeMode, string> = { "sun-face": "Sun-pointing face", "sun-edge": "Sun-pointing edge", nadir: "Nadir-pointing", tumbling: "Tumbling (orientation average)", inertial: "Inertial" };
const SCEN_COLORS: Record<string, string> = { nominal: "#22d3ee", "degraded-battery": "#f87171", "nadir-science": "#fbbf24", "reduced-load": "#34d399" };
const MODE_COLORS: Record<string, string> = { nominal: "#0e7490", payload: "#7c3aed", downlink: "#059669", safe: "#dc2626" };

/**
 * Chart colours. The lessons keep the original set; the experiment page (layout "workstation") uses the
 * design system's meanings (solar, power, charge, warning, fault) and, for the four compared runs, a
 * categorical set validated for colour-vision deficiency on the dark panel surface (adjacent pairs:
 * worst ΔE 15.1 deutan, 19.4 normal vision), with a dash pattern per run as a second encoding.
 */
interface Palette {
  /** The experiment page's set (units in tooltips, dash patterns); false for the lessons' original set. */
  page: boolean;
  att: Record<AttitudeMode, string>; scen: Record<string, string>; mode: Record<string, string>; dash: (string | undefined)[];
  socOne: (a: AttitudeMode) => string; reserve: string; safe: string; pv: string; bus: string; load: string; batt: string; surplus: string; deficit: string; temp: string;
}
const LEGACY: Palette = {
  page: false, att: ATT_COLORS, scen: SCEN_COLORS, mode: MODE_COLORS, dash: [], socOne: (a) => ATT_COLORS[a],
  reserve: "#fbbf24", safe: "#f87171", pv: "#fbbf24", bus: "#22d3ee", load: "#e2e8f0", batt: "#34d399", surplus: "#34d399", deficit: "#f87171", temp: "#fb923c",
};
const CAT = ["#338ced", "#00a888", "#9887ef", "#e24d8b"] as const;
const WORK: Palette = {
  page: true,
  att: { "sun-face": CAT[0], "sun-edge": CAT[1], nadir: CAT[2], tumbling: CAT[3], inertial: "#8a919c" },
  scen: { nominal: CAT[0], "degraded-battery": CAT[1], "nadir-science": CAT[2], "reduced-load": CAT[3] },
  mode: { nominal: "#4b5668", payload: "#338ced", downlink: "#9887ef", safe: "#ff5468" },
  dash: [undefined, "7 4", "2 3", "10 3 2 3"], socOne: () => "#7cc8ff",
  reserve: "#ffc53d", safe: "#ff5468", pv: "#ffb27a", bus: "#ff8a3d", load: "#ffd166", batt: "#45e0a8", surplus: "#45e0a8", deficit: "#ff5468", temp: "#d7dbe2",
};
const Pal = createContext<Palette>(LEGACY);

/**
 * Index of the engine sample shown at the clock's time, re-rendering the caller at most `hz` times per
 * second (and only when the index changes): panels and charts follow the replay without re-rendering
 * the page on every frame. While `active` is false (the panel is off screen) it does not follow the clock;
 * it catches up as soon as it is active again.
 */
function useSampleIndex(clock: Clock, r: SimulationResult, hz: number, active = true): number {
  const subscribe = useCallback((cb: () => void) => {
    if (!active) return () => {};
    let last = 0, timer = 0;
    const fire = () => { last = performance.now(); timer = 0; cb(); };
    const off = clock.subscribe(() => {
      const wait = 1000 / hz - (performance.now() - last);
      if (wait <= 0) fire(); else if (!timer) timer = window.setTimeout(fire, wait);
    });
    return () => { off(); window.clearTimeout(timer); };
  }, [clock, hz, active]);
  const get = useCallback(() => sampleIndexAt(r.samples, clock.get()), [clock, r]);
  return useSyncExternalStore(subscribe, get, get);
}
const scenarioName = (id: string) => REFERENCE_SCENARIOS.find((s) => s.id === id)?.name ?? id;
const hhmm = (t: number) => `${Math.floor(t / 3600)} h ${String(Math.floor((t % 3600) / 60)).padStart(2, "0")} min`;

export function verdict(r: SimulationResult) {
  const m = r.metrics, p = r.params;
  const effWh = capacitySummary(p).effectiveWh;
  if (m.unmetWh > 1e-9) return { tone: "bad" as const, text: `Demand unmet: ${m.unmetWh.toFixed(2)} Wh could not be supplied.` };
  const safe = r.events.find((e) => e.kind === "safe-entry");
  if (safe) return { tone: "bad" as const, text: `Safe mode at T+${(safe.t / 3600).toFixed(1)} h (orbit ${Math.floor(safe.t / m.periodS) + 1}): the plan is not sustainable.` };
  if (Number.isFinite(m.meanOrbitBalanceWh) && m.meanOrbitBalanceWh < 0) {
    const orbitsLeft = ((m.finalSoc - p.operations.reserveSoc) * effWh) / -m.meanOrbitBalanceWh;
    return { tone: "warn" as const, text: `Energy-negative: ${m.meanOrbitBalanceWh.toFixed(3)} Wh per orbit. At this rate the reserve is reached in about ${Math.max(0, orbitsLeft).toFixed(0)} more orbits.` };
  }
  return { tone: "good" as const, text: `Energy-positive in this model: +${m.meanOrbitBalanceWh.toFixed(3)} Wh per orbit; SOC never fell below ${(m.minSoc * 100).toFixed(1)} %.` };
}

/** The first contiguous eclipse in the run: timing, SOC drop (from engine stored-energy flows) and unmet energy. */
export function firstEclipse(r: SimulationResult) {
  let start: number | null = null, end: number | null = null, socStart = 0, minSoc = 1, drawJ = 0, unmetJ = 0;
  for (const s of r.samples) {
    if (s.shadow) {
      if (start === null) { start = s.t; socStart = s.soc; }
      minSoc = Math.min(minSoc, s.soc);
      drawJ += -Math.min(0, s.storedW) * s.dt;
      unmetJ += s.unmetW * s.dt;
    } else if (start !== null) { end = s.t; minSoc = Math.min(minSoc, s.soc); break; }
  }
  if (start === null) return null;
  const capJ = capacitySummary(r.params).effectiveWh * J_PER_WH;
  return { start, end: end ?? r.samples.at(-1)!.t, socStart, minSoc, dod: drawJ / capJ, unmetWh: unmetJ / J_PER_WH };
}

export default function Flagship({ preset, onInteract, compact, earth = null, stage, layout, header }: {
  preset?: Partial<FlagshipConfig> & { scenario?: string }; onInteract?: () => void; compact?: boolean; earth?: EarthTextures | null;
  /** Keynote stage: only the live state-of-charge chart, optionally with the attitude and battery-health controls. */
  stage?: { controls: boolean; height: number; fluid: boolean };
  /**
   * "workstation": the experiment page's own layout (spacecraft view first, set-up and engine state beside
   * it, results below). Same runs, values and exports as the default layout, which the lessons keep.
   */
  layout?: "workstation";
  /** Page title block shown above the set-up panel (workstation layout). */
  header?: ReactNode;
}) {
  const pal = layout === "workstation" ? WORK : LEGACY;
  const [touched, setTouched] = useState(false);
  const [c, setC] = useState<FlagshipConfig>(() => ({ ...presetConfig(preset?.scenario ?? "nominal"), ...preset }));
  const presetKey = JSON.stringify(preset ?? {});
  useEffect(() => {
    if (touched || !preset) return;
    setC({ ...presetConfig(preset.scenario ?? "nominal", preset.orbits ?? 15), ...preset });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetKey]);
  const set = (patch: Partial<FlagshipConfig>) => { setTouched(true); onInteract?.(); setC((x) => ({ ...x, ...patch })); };
  const mode = compareMode(c);

  // Each result is stored with the configuration that produced it, so exports always
  // reproduce the run on screen, and the experiment reports busy until the shown run
  // matches the current controls (no setState in the effect body).
  const [run, setRun] = useState<{ r: RunResult; c: FlagshipConfig; key: string } | null>(null);
  const [compRun, setCompRun] = useState<{ key: string; rows: CompRow[] } | null>(null);
  const key = JSON.stringify(c);
  useEffect(() => {
    let alive = true;
    const cfg = c, k = key;
    trackEvent("experiment_start", { experiment_name: "eclipse-survival" });
    runSimulation(paramsFor(cfg)).then((r) => { if (alive) { setRun({ r, c: cfg, key: k }); trackEvent("experiment_complete", { experiment_name: "eclipse-survival", completion_status: "completed" }); } });
    if (mode !== "off") {
      const p0 = paramsFor(cfg);
      // Long comparison runs keep every n-th engine sample for the chart (≤ about 3000 points); metrics use the full run.
      const stride = Math.max(1, Math.ceil(p0.simulation.duration / p0.simulation.step / 3000));
      const variants = mode === "attitudes"
        ? COMPARE_ATTITUDES.map((a) => ({ id: a, label: ATT_LABEL[a], color: pal.att[a], params: paramsFor(cfg, { attitude: a }) }))
        : COMPARE_SCENARIOS.map((s) => ({ id: s, label: scenarioName(s), color: pal.scen[s] ?? "#94a3b8", params: paramsFor(cfg, { scenario: s }) }));
      Promise.all(variants.map((v) => runSimulation(v.params, stride))).then((rs) => {
        if (alive) setCompRun({ key: k, rows: variants.map((v, i) => ({ id: v.id, label: v.label, color: v.color, dash: pal.dash[i], r: rs[i]! })) });
      });
    }
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const main = run?.r ?? null;
  const comp = mode !== "off" ? compRun?.rows ?? [] : [];
  const busy = !run || run.key !== key || (mode !== "off" && compRun?.key !== key);

  const ref = useMemo(() => referenceMission(), []);
  const v = main ? verdict(main) : null;
  const hours = main ? main.params.simulation.duration / 3600 : 1;
  const xUnitDays = hours > 72;
  const socSeries = (r: SimulationResult, id: string, label: string, color: string, dash?: string) => socLine(r, id, label, color, xUnitDays, dash);
  const bands = main && hours <= 5 ? bandsOf(main) : undefined;
  const durationId = DURATIONS.find((d) => (d.days ? d.days === c.days : !c.days && d.orbits === c.orbits))?.id;
  const ecl = main ? firstEclipse(main) : null;

  const socChart = main && (
    <LineChart
      title="Battery state of charge over the run"
      xLabel={xUnitDays ? "days" : "hours"} yLabel="SOC %" yMin={0} yMax={100} xMax={xUnitDays ? hours / 24 : hours} bands={bands}
      height={stage ? stage.height : compact ? 190 : 260} fluid={stage ? stage.fluid : !compact}
      thresholds={[
        { y: main.params.operations.reserveSoc * 100, label: "reserve", color: "#fbbf24" },
        { y: main.params.operations.safeEntrySoc * 100, label: "safe-mode entry", color: "#f87171" },
      ]}
      series={mode !== "off" && comp.length
        ? comp.map((x) => socSeries(x.r, x.id, x.label, x.color, x.dash))
        : [socSeries(main, "soc", `${ATT_LABEL[main.params.operations.attitude]}`, ATT_COLORS[main.params.operations.attitude])]}
    />
  );

  if (layout === "workstation") return (
    <Pal.Provider value={WORK}>
      <Workstation c={c} set={set} onImport={(cfg) => { setTouched(true); onInteract?.(); setC(cfg); }} mode={mode} durationId={durationId}
        main={main} run={run} comp={comp} busy={busy} earth={earth} header={header} />
    </Pal.Provider>
  );

  if (stage) return (
    <div className="ctk-flagship stage" aria-busy={busy}>
      {stage.controls && (
        <div className="ctk-stage-mini" role="group" aria-label="Experiment parameters">
          <label>Attitude
            <select data-analytics-id="flagship-select-1" data-analytics-event="parameter_change" value={c.attitude} onChange={(e) => set({ attitude: e.target.value as AttitudeMode })}>
              {ATTITUDE_MODES.map((a) => <option key={a} value={a}>{ATT_LABEL[a]}</option>)}
            </select>
          </label>
          <label>Battery health <b>{(c.soh * 100).toFixed(0)} %</b><input data-analytics-id="flagship-input-1" data-analytics-event="parameter_change" type="range" min={RANGES.soh[0]} max={RANGES.soh[1]} step={0.05} value={c.soh} onChange={(e) => set({ soh: +e.target.value })} /></label>
        </div>
      )}
      {socChart ?? <p className="ctk-muted" role="status">Computing…</p>}
    </div>
  );

  return (
    <div className={`ctk-flagship${compact ? " compact" : ""}`} aria-busy={busy}>
      <div className="ctk-flag-controls" role="group" aria-label="Experiment parameters">
        <div className="ctk-seg" role="radiogroup" aria-label="Scenario preset">
          {REFERENCE_SCENARIOS.map((s) => (
            <button data-analytics-id="flagship-button-1" data-analytics-event="feature_use" key={s.id} role="radio" aria-checked={c.scenario === s.id} className={c.scenario === s.id ? "on" : ""}
              onClick={() => set({ ...presetConfig(s.id, c.orbits), days: c.days, compare: c.compare })}>{s.name}</button>
          ))}
        </div>
        <div className="ctk-seg" role="radiogroup" aria-label="Duration">
          {DURATIONS.filter((d) => !compact || !d.days).map((d) => (
            <button data-analytics-id="flagship-button-2" data-analytics-event="feature_use" key={d.id} role="radio" aria-checked={durationId === d.id} className={durationId === d.id ? "on" : ""} onClick={() => set({ orbits: d.orbits || c.orbits, days: d.days })}>{d.label}</button>
          ))}
        </div>
        <label>Attitude
          <select data-analytics-id="flagship-select-2" data-analytics-event="parameter_change" value={c.attitude} onChange={(e) => set({ attitude: e.target.value as AttitudeMode })} disabled={mode === "scenarios"}>
            {ATTITUDE_MODES.map((a) => <option key={a} value={a}>{ATT_LABEL[a]}</option>)}
          </select>
        </label>
        <label>Payload duty <b>{(c.payloadDuty * 100).toFixed(0)} %</b><input data-analytics-id="flagship-input-2" data-analytics-event="parameter_change" type="range" min={RANGES.payloadDuty[0]} max={RANGES.payloadDuty[1]} step={0.05} value={c.payloadDuty} onChange={(e) => set({ payloadDuty: +e.target.value })} /></label>
        <label>Battery state of health <b>{(c.soh * 100).toFixed(0)} %</b><input data-analytics-id="flagship-input-3" data-analytics-event="parameter_change" type="range" min={RANGES.soh[0]} max={RANGES.soh[1]} step={0.05} value={c.soh} onChange={(e) => set({ soh: +e.target.value })} /></label>
        {!compact && <>
          <label>Initial SOC <b>{(c.soc0 * 100).toFixed(0)} %</b><input data-analytics-id="flagship-input-4" data-analytics-event="parameter_change" type="range" min={RANGES.soc0[0]} max={RANGES.soc0[1]} step={0.05} value={c.soc0} onChange={(e) => set({ soc0: +e.target.value })} /></label>
          <label>Nominal capacity <b>{c.capacityWh.toFixed(0)} Wh</b><input data-analytics-id="flagship-input-5" data-analytics-event="parameter_change" type="range" min={RANGES.capacityWh[0]} max={RANGES.capacityWh[1]} step={1} value={c.capacityWh} onChange={(e) => set({ capacityWh: +e.target.value })} /></label>
          <label>Minimum reserve <b>{(c.reserve * 100).toFixed(0)} %</b><input data-analytics-id="flagship-input-6" data-analytics-event="parameter_change" type="range" min={RANGES.reserve[0]} max={RANGES.reserve[1]} step={0.01} value={c.reserve} onChange={(e) => set({ reserve: +e.target.value })} /></label>
          <label className="ctk-toggle"><input data-analytics-id="flagship-input-7" data-analytics-event="parameter_change" type="checkbox" checked={c.eclipseOverrideMin !== null} onChange={(e) => set({ eclipseOverrideMin: e.target.checked ? 40 : null })} /> Artificial eclipse override</label>
          {c.eclipseOverrideMin !== null && <label>Override duration <b>{c.eclipseOverrideMin} min</b> <Badge tone="gold">ARTIFICIAL</Badge><input data-analytics-id="flagship-input-8" data-analytics-event="parameter_change" type="range" min={RANGES.eclipseOverrideMin[0]} max={RANGES.eclipseOverrideMin[1]} step={1} value={c.eclipseOverrideMin} onChange={(e) => set({ eclipseOverrideMin: +e.target.value })} /></label>}
        </>}
        {compact
          ? <label className="ctk-toggle"><input data-analytics-id="flagship-input-9" data-analytics-event="parameter_change" type="checkbox" checked={mode === "attitudes"} onChange={(e) => set({ compare: e.target.checked ? "attitudes" : "off" })} /> Compare the four attitudes</label>
          : (
            <div className="ctk-seg" role="radiogroup" aria-label="Comparison">
              {([["off", "No comparison"], ["attitudes", "Compare four attitudes"], ["scenarios", "Compare four scenarios"]] as [CompareMode, string][]).map(([id, label]) => (
                <button data-analytics-id="flagship-button-3" data-analytics-event="feature_use" key={id} role="radio" aria-checked={mode === id} className={mode === id ? "on" : ""} onClick={() => set({ compare: id })}>{label}</button>
              ))}
            </div>
          )}
        {!compact && c.days && <p className="ctk-muted ctk-small ctk-span">A {c.days}-day run has about {Math.round((c.days * 86400) / 10).toLocaleString("en")} engine steps and takes a few seconds in the background.</p>}
      </div>

      {main && v && (
        <div className="ctk-flag-results">
          <div className={`ctk-verdict ${v.tone}`} role="status">{v.text}</div>
          {!compact && <Concepts r={main} />}
          <div className="ctk-kpis">
            <div><span>First eclipse costs</span><V v={(ecl?.dod ?? 0) * 100} unit="% SOC" d={1} src="ENGINE" m="firstEclipseDodPct" /></div>
            <div><span>Mean balance per orbit (all orbits, incl. safe mode)</span><V v={main.metrics.meanOrbitBalanceWh} unit="Wh" d={3} src="ENGINE" m="meanOrbitBalanceWh" /></div>
            <div><span>Orbit-average generation</span><V v={main.metrics.meanBusW} unit="W" src="ENGINE" m="meanBusW" /></div>
            <div><span>Mean load served</span><V v={main.metrics.meanServedW} unit="W" src="ENGINE" m="meanServedW" /></div>
            <div><span>Minimum SOC</span><V v={main.metrics.minSoc * 100} unit="%" d={1} src="ENGINE" m="minSocPct" /></div>
            <div><span>Safe-mode entries</span><V v={main.metrics.safeEntries} d={0} src="ENGINE" m="safeEntries" /></div>
            <div><span>Unmet demand</span><V v={main.metrics.unmetWh} unit="Wh" src="ENGINE" m="unmetWh" /></div>
            <div><span>Curtailed generation</span><V v={main.metrics.curtailedWh} unit="Wh" d={1} src="ENGINE" m="curtailedWh" /></div>
            <div><span>Node temperature (L1)</span><span className="ctk-v"><span className="ctk-v-num">{main.metrics.minTemperatureC.toFixed(1)} to {main.metrics.maxTemperatureC.toFixed(1)}</span><span className="ctk-v-unit"> °C</span><span className="ctk-src ctk-src-engine" aria-label="source: engine">ENGINE</span></span></div>
          </div>
          {socChart}
          {!compact && mode !== "off" && comp.length > 0 && <CompareTable rows={comp} mode={mode} />}
          {!compact && <InstantExplorer r={main} earth={earth} />}
          {!compact && <OrbitBalance r={main} />}
          {!compact && <CapacityAndThermal r={main} xUnitDays={xUnitDays} />}
          {!compact && (
            <details className="ctk-ledger">
              <summary data-analytics-id="flagship-summary-1" data-analytics-event="feature_open">Energy ledger, assumptions and provenance</summary>
              <table>
                <tbody>
                  <tr><th>Array output (cells)</th><td>{(main.ledger.pvJ / J_PER_WH).toFixed(3)} Wh</td></tr>
                  <tr><th>Array → bus (after conversion)</th><td>{(main.ledger.busJ / J_PER_WH).toFixed(3)} Wh</td></tr>
                  <tr><th>Converter heat</th><td>{(main.ledger.converterHeatJ / J_PER_WH).toFixed(3)} Wh</td></tr>
                  <tr><th>Load demand</th><td>{(main.ledger.loadDemandJ / J_PER_WH).toFixed(3)} Wh</td></tr>
                  <tr><th>Load served</th><td>{(main.ledger.servedJ / J_PER_WH).toFixed(3)} Wh</td></tr>
                  <tr><th>Curtailed (shunt)</th><td>{(main.ledger.curtailedJ / J_PER_WH).toFixed(3)} Wh</td></tr>
                  <tr><th>Unmet demand</th><td>{(main.ledger.unmetJ / J_PER_WH).toFixed(3)} Wh</td></tr>
                  <tr><th>Battery charge / discharge</th><td>{(main.ledger.chargeJ / J_PER_WH).toFixed(3)} / {(main.ledger.dischargeJ / J_PER_WH).toFixed(3)} Wh</td></tr>
                  <tr><th>Battery heat</th><td>{(main.ledger.batteryHeatJ / J_PER_WH).toFixed(3)} Wh</td></tr>
                  <tr><th>Stored energy, start → end</th><td>{(main.ledger.storedStartJ / J_PER_WH).toFixed(3)} → {(main.ledger.storedEndJ / J_PER_WH).toFixed(3)} Wh</td></tr>
                  <tr><th>Closure residual</th><td>{(main.ledger.electricalResidualJ / J_PER_WH).toExponential(2)} Wh</td></tr>
                </tbody>
              </table>
              <p className="ctk-muted ctk-small">
                Engine {main.provenance.engine} {main.provenance.coreVersion}, parameters {main.provenance.missionId} v{main.provenance.parameterVersion},
                Sun model “{main.provenance.sunModel}”, eclipse model “{main.provenance.eclipseModel}”. Origin: SIMULATED. Heater coupling is
                {main.params.thermal.heaterEnabled ? " on (illustration)" : " off (one-node limitation)"}. Reference cell efficiency {ref.solar.cellEfficiency}. A positive
                balance in this simplified model does not establish flight readiness.
              </p>
            </details>
          )}
          {!compact && run && <ExportImport c={run.c} r={run.r} onImport={(cfg) => { setTouched(true); onInteract?.(); setC(cfg); }} />}
        </div>
      )}
      {!main && <p className="ctk-muted" role="status">Computing…</p>}
      {main && busy && !compact && <p className="ctk-muted ctk-small" role="status">Updating…</p>}
    </div>
  );
}

type CompRow = { id: string; label: string; color: string; dash?: string; r: RunResult };

/** State of charge of a run as a chart series (at most ~900 points; the last sample always kept). */
function socLine(r: SimulationResult, id: string, label: string, color: string, xUnitDays: boolean, dash?: string) {
  return {
    id, label, color, dash,
    points: r.samples.filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 900)) === 0 || i === a.length - 1).map((s) => ({ x: s.t / (xUnitDays ? 86400 : 3600), y: s.soc * 100 })),
  };
}

/* ---------------------------------------------------------------- concepts */

/** The four ideas the experiment separates, each judged from this run's engine output. */
function Concepts({ r }: { r: SimulationResult }) {
  const p = r.params, m = r.metrics;
  const e = firstEclipse(r);
  const survived = e ? e.minSoc > p.operations.safeEntrySoc && e.unmetWh <= 1e-9 && !r.events.some((x) => x.kind === "safe-entry" && x.t <= e.end) : null;
  const balance = m.meanOrbitBalanceWh;
  const sustainable = Number.isFinite(balance) ? balance >= 0 : null;
  const reserveOk = m.minSoc >= p.operations.reserveSoc;
  const ops = m.safeEntries === 0 && m.unmetWh <= 1e-9 && sustainable === true && reserveOk;
  const tag = (ok: boolean | null) => (ok === null ? <span className="ctk-tag na">NOT SHOWN</span> : ok ? <span className="ctk-tag ok">YES</span> : <span className="ctk-tag no">NO</span>);
  return (
    <section data-analytics-section="flagship-section-1" className="ctk-concepts" aria-label="Four questions this run answers">
      <article className={survived === false ? "no" : survived ? "ok" : ""}>
        <h4>1 · Eclipse survival {tag(survived)}</h4>
        <p>Can the battery carry the load through one eclipse without reaching safe mode?</p>
        {e ? <p className="ctk-small">First eclipse ({((e.end - e.start) / 60).toFixed(1)} min) used <V v={e.dod * 100} unit="% of capacity" d={1} src="ENGINE" />; SOC fell to <V v={e.minSoc * 100} unit="%" d={1} src="ENGINE" /> (safe-mode entry at {(p.operations.safeEntrySoc * 100).toFixed(0)} %).</p>
          : <p className="ctk-small">No eclipse in this run (β or duration).</p>}
      </article>
      <article className={sustainable === false ? "no" : sustainable ? "ok" : ""}>
        <h4>2 · Long-term sustainability {tag(sustainable)}</h4>
        <p>Does each orbit put back at least what it takes out?</p>
        <p className="ctk-small">{Number.isFinite(balance)
          ? <>Mean balance per complete orbit <V v={balance} unit="Wh" d={3} src="ENGINE" />{balance < 0 ? ": every orbit ends with less energy than it started." : ": the energy budget closes."}</>
          : "Needs at least one complete orbit."}</p>
      </article>
      <article className={reserveOk ? "ok" : "no"}>
        <h4>3 · Battery reserve {tag(reserveOk)}</h4>
        <p>Does the charge stay above the operator’s reserve, the margin kept for anomalies?</p>
        <p className="ctk-small">Minimum SOC <V v={m.minSoc * 100} unit="%" d={1} src="ENGINE" /> against a reserve of {(p.operations.reserveSoc * 100).toFixed(0)} %{m.firstTimeBelowReserveS !== null ? <>; first below it at T+{hhmm(m.firstTimeBelowReserveS)}</> : null}.</p>
      </article>
      <article className={ops ? "ok" : "no"}>
        <h4>4 · Sustainable operations {tag(ops)}</h4>
        <p>All of the above for the whole run, with the planned payload duty and no safe mode.</p>
        <p className="ctk-small">Safe-mode entries <V v={m.safeEntries} d={0} src="ENGINE" />, unmet demand <V v={m.unmetWh} unit="Wh" src="ENGINE" />.</p>
      </article>
      <p className="ctk-concepts-note">Surviving one eclipse does not mean the energy budget closes: a spacecraft can pass question 1 and fail question 2. Run 1 orbit, then 50 orbits, to see the difference.</p>
    </section>
  );
}

/* ----------------------------------------------------------------- compare */

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th, 21st, 41st. */
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

function CompareTable({ rows, mode }: { rows: CompRow[]; mode: CompareMode }) {
  const stride = rows[0]?.r.sampleStride;
  // Rows drawn with dash patterns in the chart get a line swatch, so the table matches the legend.
  const lines = rows.some((x) => x.dash);
  return (
    <div className="ctk-table-wrap">
      <table className="ctk-compare" aria-label={mode === "attitudes" ? "Comparison of the four attitudes (engine)" : "Comparison of the four scenarios (engine)"}>
        <thead><tr><th>{mode === "attitudes" ? "Attitude" : "Scenario"}</th><th>Generation</th><th>Balance / orbit</th><th>Min SOC</th><th>Final SOC</th><th>Safe entries</th><th>Unmet</th><th>Curtailed</th>{mode === "scenarios" && <th>SOH</th>}</tr></thead>
        <tbody>
          {rows.map(({ id, label, color, dash, r }) => (
            <tr key={id}>
              <th>{lines
                ? <svg className="ctk-swatch" width="22" height="8" aria-hidden="true"><line x1="1" x2="21" y1="4" y2="4" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeDasharray={dash} /></svg>
                : <i style={{ background: color }} />}{label}</th>
              <td>{r.metrics.meanBusW.toFixed(2)} W</td>
              <td className={r.metrics.meanOrbitBalanceWh < 0 ? "neg" : ""}>{r.metrics.meanOrbitBalanceWh.toFixed(3)} Wh</td>
              <td>{(r.metrics.minSoc * 100).toFixed(1)} %</td>
              <td>{(r.metrics.finalSoc * 100).toFixed(1)} %</td>
              <td>{r.metrics.safeEntries}</td>
              <td>{r.metrics.unmetWh.toFixed(2)} Wh</td>
              <td>{r.metrics.curtailedWh.toFixed(1)} Wh</td>
              {mode === "scenarios" && <td>{(r.params.initial.soh * 100).toFixed(0)} %</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="ctk-muted ctk-small">All values computed by the engine from full-resolution runs{stride ? `; the chart above plots every ${ordinal(stride)} engine sample` : ""}.{mode === "scenarios" ? " Each scenario keeps its published settings; only duration and the eclipse override follow your controls." : ""}</p>
    </div>
  );
}

/* ----------------------------------------------------------------- instant */

/** Scrub through the run: orbit view, per-face incidence and power, power breakdown, power and mode timelines. */
function InstantExplorer({ r, earth }: { r: RunResult; earth: EarthTextures | null }) {
  const webgl = useWebGL();
  const reducedMotion = useReducedMotion();
  const end = r.samples.at(-1)!.t;
  const e = useMemo(() => firstEclipse(r), [r]);
  const [picked, setPicked] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [view, setView] = useState<"3d" | "2d">("3d");
  const t = Math.min(end, picked ?? (e ? e.start + Math.min(600, (e.end - e.start) / 2) : 0));
  const tRef = useRef(t);
  useEffect(() => { tRef.current = t; }, [t]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now();
    const speed = Math.max(60, r.metrics.periodS / 20); // one orbit in about 20 s
    const tick = (now: number) => {
      const next = tRef.current + Math.min(0.1, (now - last) / 1000) * speed; // a background tab never jumps
      last = now;
      setPicked(next > end ? 0 : next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, end, r.metrics.periodS]);

  const s = r.samples[sampleIndexAt(r.samples, t)]!;
  const safe = r.events.find((x) => x.kind === "safe-entry");
  const lowest = useMemo(() => r.samples.reduce((a, x) => (x.soc < a.soc ? x : a), r.samples[0]!), [r]);
  const jump = (x: number) => { setPlaying(false); setPicked(x); };
  const orbitSamples = useMemo(() => r.samples.filter((x) => x.orbit === s.orbit), [r, s.orbit]);
  const o0 = orbitSamples[0]?.t ?? 0;
  const show3d = webgl && view === "3d";
  return (
    <section data-analytics-section="flagship-section-2" className="ctk-instant" aria-label="Inside one instant of the run">
      <h3>Inside one instant</h3>
      <div className="ctk-scrub">
        <button data-analytics-id="flagship-button-4" data-analytics-event="feature_use" type="button" onClick={() => setPlaying((x) => !x)} aria-pressed={playing}>{playing ? "Pause" : "Play"}</button>
        <label>Time in run <b>T+{hhmm(t)}</b> · orbit {s.orbit} · {s.shadow ? "eclipse" : "sunlight"}
          <input data-analytics-id="flagship-input-10" data-analytics-event="parameter_change" type="range" min={0} max={end} step={Math.max(1, r.params.simulation.step)} value={t} onChange={(ev) => { setPlaying(false); setPicked(+ev.target.value); }} aria-label="Time in run" />
        </label>
        <div className="ctk-jumps" role="group" aria-label="Jump to">
          {e && <button data-analytics-id="flagship-button-5" data-analytics-event="feature_use" type="button" onClick={() => jump(e.start)}>First eclipse</button>}
          {e && <button data-analytics-id="flagship-button-6" data-analytics-event="feature_use" type="button" onClick={() => jump(e.end)}>Eclipse exit</button>}
          <button data-analytics-id="flagship-button-7" data-analytics-event="feature_use" type="button" onClick={() => jump(lowest.t)}>Lowest SOC</button>
          {safe && <button data-analytics-id="flagship-button-8" data-analytics-event="feature_use" type="button" onClick={() => jump(safe.t)}>First safe-mode entry</button>}
          <button data-analytics-id="flagship-button-9" data-analytics-event="feature_use" type="button" onClick={() => jump(end)}>End</button>
        </div>
      </div>
      <div className="ctk-instant-grid">
        <div className="ctk-instant-stage">
          {webgl && (
            <div className="ctk-seg ctk-seg-mini" role="radiogroup" aria-label="Orbit view type">
              <button data-analytics-id="flagship-button-10" data-analytics-event="view_mode_change" role="radio" aria-checked={view === "3d"} className={view === "3d" ? "on" : ""} onClick={() => setView("3d")}>3D orbit</button>
              <button data-analytics-id="flagship-button-11" data-analytics-event="view_mode_change" role="radio" aria-checked={view === "2d"} className={view === "2d" ? "on" : ""} onClick={() => setView("2d")}>Orbit-plane diagram</button>
            </div>
          )}
          <FullscreenFrame label="orbit view" className="ctk-orbit-frame">
            {show3d
              ? <OrbitStage result={r} t={t} earth={earth} reducedMotion={reducedMotion} quality="high"
                  label={`Orbit ${s.orbit}: CT-REF-3U ${s.shadow ? "in Earth's shadow" : "in sunlight"}, ${ATT_LABEL[s.attitude]} attitude, battery ${(s.soc * 100).toFixed(1)} percent.`} />
              : <OrbitSchematic r={r} t={t} />}
          </FullscreenFrame>
          {!webgl && <p className="ctk-muted ctk-small">3D is unavailable here; the diagram shows the same engine positions projected onto the orbit plane.</p>}
        </div>
        <InstantTable r={r} t={t} />
      </div>
      <OrbitPowerChart r={r} orbit={s.orbit} cursor={(t - o0) / 60} />
      <ModeTimeline r={r} t={t} onPick={jump} />
    </section>
  );
}

/** Power flows through one orbit (engine samples), with the eclipse shaded and a cursor at the shown instant. */
function OrbitPowerChart({ r, orbit, cursor, height = 240 }: { r: SimulationResult; orbit: number; cursor: number; height?: number }) {
  const pal = useContext(Pal);
  const series = useMemo(() => {
    const ss = r.samples.filter((x) => x.orbit === orbit);
    const o0 = ss[0]?.t ?? 0;
    const pts = (f: (x: SimulationResult["samples"][number]) => number) => ss.map((x) => ({ x: (x.t - o0) / 60, y: f(x) }));
    return {
      bands: bandsOf({ samples: ss }, 60, o0),
      lines: [
        { id: "pv", label: "Photovoltaic (cells)", color: pal.pv, dash: pal.page ? "6 4" : undefined, points: pts((x) => x.pvW) },
        { id: "bus", label: "Array → bus", color: pal.bus, points: pts((x) => x.busW) },
        { id: "load", label: "Load demand", color: pal.load, dashed: true, dash: pal.page ? "2 4" : undefined, points: pts((x) => x.loadW) },
        { id: "batt", label: "Battery (+ charge, − discharge)", color: pal.batt, points: pts((x) => x.chargeW - x.dischargeW) },
      ],
    };
  }, [r, orbit, pal]);
  return (
    <LineChart title={`Power during orbit ${orbit}`} xLabel="minutes into this orbit" yLabel="W" height={height} fluid cursor={cursor}
      bands={series.bands} series={series.lines} yUnit={pal.page ? "W" : undefined} xUnit={pal.page ? "min" : undefined} />
  );
}

function InstantTable({ r, t }: { r: SimulationResult; t: number }) {
  const s = r.samples[sampleIndexAt(r.samples, t)]!;
  const stat = s.attitudeIsStatistical;
  const row = (label: string, v: number, unit: string, d = 2, m?: string) => <tr><th>{label}</th><td><V v={v} unit={unit} d={d} src="ENGINE" m={m} /></td></tr>;
  return (
    <div className="ctk-instant-data">
      <table className="ctk-faces" aria-label="Per-face incidence and photovoltaic power at this instant (engine)">
        <thead><tr><th>Face</th><th>θ</th><th>{stat ? "⟨cos θ⟩" : "cos θ"}</th><th>P cells</th></tr></thead>
        <tbody>
          {FACE_IDS.slice(0, 4).map((id, i) => (
            <tr key={id}>
              <td className="ctk-mono">{id}</td>
              <td>{stat ? "avg" : `${s.faceIncidenceDeg[i]!.toFixed(0)}°`}</td>
              <td>{s.faceCos[i]!.toFixed(3)}</td>
              <td data-metric={`pvFace${id}`} data-value={s.pvPerFaceW[i]}>{s.pvPerFaceW[i]!.toFixed(2)} W</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="ctk-instant-power" aria-label="Power and battery state at this instant (engine)">
        <tbody>
          {row("Total photovoltaic", s.pvW, "W", 2, "instantPvW")}
          {row("Conversion loss", s.converterHeatW, "W", 2, "instantConversionLossW")}
          {row("Array → bus", s.busW, "W", 2, "instantBusW")}
          {row("Load demand", s.loadW, "W", 2, "instantLoadW")}
          {row("Load served", s.servedW, "W")}
          {row("Unmet", s.unmetW, "W")}
          {row("Curtailed", s.curtailedW, "W")}
          {row(s.chargeW >= s.dischargeW ? "Battery charging" : "Battery discharging", Math.max(s.chargeW, s.dischargeW), "W")}
          {row("State of charge", s.soc * 100, "%", 1, "instantSocPct")}
          {row("Stored energy", s.energyJ / J_PER_WH, "Wh", 2)}
          {row("Node temperature (L1, uniform)", s.temperatureK - 273.15, "°C", 1)}
          <tr><th>Mode · attitude</th><td className="ctk-mono">{s.mode} · {s.attitude}{stat ? " (statistical)" : ""}</td></tr>
        </tbody>
      </table>
      {stat && <p className="ctk-muted ctk-small">Tumbling is an orientation average (Cauchy: ⟨cos θ⟩ = 1/4 per face in sunlight); the 3D attitude shown is illustrative.</p>}
    </div>
  );
}

/** Mode over the whole run as a strip, with safe-mode transitions marked. Click to jump. */
function ModeTimeline({ r, t, onPick }: { r: SimulationResult; t: number; onPick: (t: number) => void }) {
  const MODE_COLORS = useContext(Pal).mode;
  const end = r.samples.at(-1)!.t;
  const segs = useMemo(() => {
    const out: { mode: string; from: number; to: number }[] = [];
    for (const s of r.samples) {
      const last = out.at(-1);
      if (last && last.mode === s.mode) last.to = s.t + s.dt;
      else out.push({ mode: s.mode, from: s.t, to: s.t + s.dt });
    }
    return out;
  }, [r]);
  const transitions = r.events.filter((e) => e.kind === "safe-entry" || e.kind === "safe-exit");
  const [box, W] = useElementWidth<HTMLElement>(true, 640);
  const H = 46, L = 8, R = 8;
  const x = (v: number) => L + (v / end) * (W - L - R);
  const present = [...new Set(segs.map((s) => s.mode))];
  return (
    <figure className="ctk-chart ctk-modes" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Operating mode over the run: ${r.metrics.safeEntries} safe-mode entries`} preserveAspectRatio="none"
        onClick={(ev) => { const b = (ev.currentTarget as SVGSVGElement).getBoundingClientRect(); onPick(Math.max(0, Math.min(end, ((ev.clientX - b.left) / b.width * W - L) / (W - L - R) * end))); }}>
        {segs.map((s, i) => <rect key={i} x={x(s.from)} y={10} width={Math.max(0.6, x(s.to) - x(s.from))} height={18} fill={MODE_COLORS[s.mode] ?? "#475569"} />)}
        {transitions.map((e, i) => <line key={i} x1={x(e.t)} x2={x(e.t)} y1={4} y2={34} stroke={e.kind === "safe-entry" ? "#fca5a5" : "#86efac"} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />)}
        <line x1={x(t)} x2={x(t)} y1={2} y2={36} stroke="#f8fafc" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        <text x={L} y={H - 2} className="ctk-axis">0 h</text>
        <text x={W - R} y={H - 2} textAnchor="end" className="ctk-axis">{(end / 3600).toFixed(1)} h</text>
      </svg>
      <figcaption className="ctk-legend">
        {present.map((m) => <span key={m}><i style={{ background: MODE_COLORS[m] ?? "#475569" }} />{m}</span>)}
        <span><i style={{ background: "#fca5a5" }} />safe-mode entry</span><span><i style={{ background: "#86efac" }} />recovery</span>
        <span>{transitions.length ? `${transitions.length} transition${transitions.length > 1 ? "s" : ""}` : "no safe-mode transitions"}</span>
      </figcaption>
    </figure>
  );
}

/** 2D orbit-plane diagram: the engine's positions projected onto the orbit plane (non-WebGL fallback and alternative view). */
function OrbitSchematic({ r, t }: { r: SimulationResult; t: number }) {
  const s = r.samples[sampleIndexAt(r.samples, t)]!;
  const pts = useMemo(() => r.samples.filter((x) => x.orbit === s.orbit), [r, s.orbit]);
  const basis = useMemo(() => {
    const a = pts[0]!.r, b = pts[Math.min(pts.length - 1, 5)]!.r;
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const nl = Math.hypot(n[0]!, n[1]!, n[2]!), al = Math.hypot(a[0], a[1], a[2]);
    const e1 = a.map((v) => v / al), nn = n.map((v) => v / nl);
    const e2 = [nn[1]! * e1[2]! - nn[2]! * e1[1]!, nn[2]! * e1[0]! - nn[0]! * e1[2]!, nn[0]! * e1[1]! - nn[1]! * e1[0]!];
    return { e1, e2 };
  }, [pts]);
  const R = 300, k = 120 / 7.2e6;
  const P = (v: readonly number[]) => [R + k * (v[0]! * basis.e1[0]! + v[1]! * basis.e1[1]! + v[2]! * basis.e1[2]!), R - k * (v[0]! * basis.e2[0]! + v[1]! * basis.e2[1]! + v[2]! * basis.e2[2]!)] as const;
  const sunIn = [s.sunDir[0] * basis.e1[0]! + s.sunDir[1] * basis.e1[1]! + s.sunDir[2] * basis.e1[2]!, s.sunDir[0] * basis.e2[0]! + s.sunDir[1] * basis.e2[1]! + s.sunDir[2] * basis.e2[2]!];
  const sunLen = Math.hypot(sunIn[0]!, sunIn[1]!);
  const here = P(s.r);
  const earthR = k * 6378137;
  return (
    <svg viewBox="0 0 600 600" className="ctk-orbit-svg" role="img" aria-label={`Orbit-plane diagram, orbit ${s.orbit}: spacecraft ${s.shadow ? "in eclipse" : "in sunlight"}.`}>
      <defs><radialGradient id="ctk-earth-g" cx="40%" cy="40%"><stop offset="0%" stopColor="#1d4ed8" /><stop offset="100%" stopColor="#0b1d4a" /></radialGradient></defs>
      <circle cx={R} cy={R} r={earthR} fill="url(#ctk-earth-g)" />
      {pts.slice(1).map((x, i) => { const a = P(pts[i]!.r), b = P(x.r); return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={x.shadow ? "#64748b" : "#22d3ee"} strokeWidth={x.shadow ? 2 : 3} strokeDasharray={x.shadow ? "6 5" : undefined} />; })}
      {sunLen > 0.05 && <g><line x1={R} y1={R} x2={R + 250 * sunIn[0]! / sunLen} y2={R - 250 * sunIn[1]! / sunLen} stroke="#fbbf24" strokeWidth={2} markerEnd="url(#ctk-arrow)" />
        <text x={R + 262 * sunIn[0]! / sunLen} y={R - 262 * sunIn[1]! / sunLen} fill="#fbbf24" fontSize={14} textAnchor="middle">Sun</text></g>}
      <defs><marker id="ctk-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#fbbf24" /></marker></defs>
      <circle cx={here[0]} cy={here[1]} r={8} fill={s.shadow ? "#94a3b8" : "#ffd166"} stroke="#02040a" strokeWidth={2} />
      <text x={16} y={24} fill="#a7b3c4" fontSize={13}>Orbit {s.orbit} · dashed: eclipse (engine shadow flag) · β = {s.betaDeg.toFixed(0)}°</text>
      {sunLen <= 0.05 && <text x={16} y={44} fill="#a7b3c4" fontSize={13}>The Sun is almost perpendicular to the orbit plane at this β.</text>}
    </svg>
  );
}

/* ------------------------------------------------------- capacity & thermal */

function CapacityAndThermal({ r, xUnitDays }: { r: SimulationResult; xUnitDays: boolean }) {
  const pal = useContext(Pal);
  const k = capacitySummary(r.params);
  const div = xUnitDays ? 86400 : 3600;
  const pts = r.samples.filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 900)) === 0 || i === a.length - 1);
  return (
    <div className="ctk-two-panels">
      <section data-analytics-section="flagship-section-3" className="ctk-capacity" aria-label="Battery capacity">
        <h3>Battery capacity</h3>
        <table>
          <tbody>
            <tr><th>Nominal capacity E<sub>nom</sub></th><td><V v={k.nominalWh} unit="Wh" d={1} src="SPEC" /></td></tr>
            <tr><th>State of health</th><td><V v={k.soh * 100} unit="%" d={0} src="SPEC" /></td></tr>
            <tr><th>Effective capacity E<sub>eff</sub> = E<sub>nom</sub> · SOH</th><td><V v={k.effectiveWh} unit="Wh" d={2} src="ENGINE" m="effectiveWh" /></td></tr>
            <tr><th>Usable window ({(k.socMin * 100).toFixed(0)}–{(k.socMax * 100).toFixed(0)} % SOC)</th><td><V v={k.usableWh} unit="Wh" d={2} src="ENGINE" /></td></tr>
            <tr><th>Above the reserve at start</th><td><V v={k.aboveReserveAtStartWh} unit="Wh" d={2} src="ENGINE" /></td></tr>
            <tr><th>Stored energy, start → end</th><td className="ctk-v">{(r.ledger.storedStartJ / J_PER_WH).toFixed(2)} → {(r.ledger.storedEndJ / J_PER_WH).toFixed(2)} Wh <span className="ctk-src ctk-src-engine">ENGINE</span></td></tr>
          </tbody>
        </table>
        <p className="ctk-muted ctk-small">L1 keeps state of health constant within a run (no ageing model). Capacity changes are studied by comparing runs: choose “Compare four scenarios” to see the 60 % health battery beside the nominal one.</p>
      </section>
      <section data-analytics-section="flagship-section-4" className="ctk-thermal" aria-label="Thermal state">
        <h3>Thermal state <Badge tone="gold">L1 · ONE NODE</Badge></h3>
        <LineChart title="Spacecraft node temperature over the run (one-node L1 model)" xLabel={xUnitDays ? "days" : "hours"} yLabel="°C" height={180} fluid
          series={[{ id: "temp", label: "node temperature (uniform)", color: pal.temp, points: pts.map((s) => ({ x: s.t / div, y: s.temperatureK - 273.15 })) }]} />
        <p className="ctk-muted ctk-small">One temperature for the whole spacecraft. Real panels, battery and boards differ by tens of degrees; a multi-node model (L2) is needed to resolve them. The heater is {r.params.thermal.heaterEnabled ? "coupled to the power budget" : "not coupled to the power budget in the reference mission"}.</p>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------ export/import */

function download(name: string, text: string, type: string) {
  trackEvent("experiment_export", { experiment_name: "eclipse-survival", file_type: type === "text/csv" ? "csv" : "json" });
  trackEvent("file_download", { feature_name: "eclipse-survival", file_type: type === "text/csv" ? "csv" : "json" });
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ExportImport({ c, r, onImport }: { c: FlagshipConfig; r: SimulationResult; onImport: (c: FlagshipConfig) => void }) {
  const [msg, setMsg] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const dur = c.days ? `${c.days}d` : `${c.orbits}orbits`;
  const stem = `cubetwin-flagship-${c.scenario}-${r.params.operations.attitude}-${dur}`;
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    let doc: unknown;
    try { doc = JSON.parse(await f.text()); } catch { setMsg({ ok: false, lines: [`${f.name} is not valid JSON.`] }); return; }
    const v = validateImport(doc);
    if (v.ok) { onImport(v.config); setMsg({ ok: true, lines: [`Imported ${f.name}: the experiment now runs with that configuration.`] }); }
    else setMsg({ ok: false, lines: v.errors });
  };
  return (
    <section data-analytics-section="flagship-section-5" className="ctk-export" aria-label="Export and import">
      <h3>Reproduce this run</h3>
      <div className="ctk-export-row">
        <button data-analytics-id="flagship-button-12" data-analytics-event="feature_use" type="button" onClick={() => download(`${stem}.csv`, samplesCsv(c, r), "text/csv")}>Download samples (CSV)</button>
        <button data-analytics-id="flagship-button-13" data-analytics-event="feature_use" type="button" onClick={() => download(`${stem}.json`, JSON.stringify(runExport(c, r), null, 2), "application/json")}>Download run (JSON)</button>
        <button data-analytics-id="flagship-button-14" data-analytics-event="feature_use" type="button" onClick={() => download(`${stem}.config.json`, JSON.stringify(configExport(c, r), null, 2), "application/json")}>Download configuration</button>
        <label className="ctk-file">Import configuration (JSON)<input data-analytics-id="flagship-input-11" data-analytics-event="feature_use" type="file" accept="application/json,.json" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} /></label>
      </div>
      {msg && (
        <div className={`ctk-import-msg ${msg.ok ? "ok" : "no"}`} role={msg.ok ? "status" : "alert"}>
          {msg.lines.length === 1 ? msg.lines[0] : <ul>{msg.lines.map((l) => <li key={l}>{l}</li>)}</ul>}
        </div>
      )}
      <p className="ctk-muted ctk-small">CSV: one row per engine sample ({r.samples.length.toLocaleString("en")} rows). JSON: configuration, resolved parameters, metrics, energy ledger, per-orbit summary and events. Origin: SIMULATED. Importing checks every field against the allowed ranges and rejects unknown fields.</p>
    </section>
  );
}

/* ---------------------------------------------------------------- helpers */

function bandsOf(r: Pick<SimulationResult, "samples">, unitS = 3600, offsetS = 0) {
  const out: { from: number; to: number }[] = [];
  let s0: number | null = null;
  for (const s of r.samples) {
    if (s.shadow && s0 === null) s0 = s.t;
    if (!s.shadow && s0 !== null) { out.push({ from: (s0 - offsetS) / unitS, to: (s.t - offsetS) / unitS }); s0 = null; }
  }
  const last = r.samples.at(-1);
  if (s0 !== null && last) out.push({ from: (s0 - offsetS) / unitS, to: (last.t + last.dt - offsetS) / unitS });
  return out;
}

function OrbitBalance({ r }: { r: SimulationResult }) {
  const pal = useContext(Pal);
  const orbits = r.orbits.filter((o) => o.endS - o.startS > r.metrics.periodS - 1e-6);
  const [box, W] = useElementWidth<HTMLElement>(true, 640);
  if (!orbits.length) return null;
  const max = Math.max(0.2, ...orbits.map((o) => Math.abs(o.balanceWh)));
  // Plot area right of the value labels (they never overlap a bar); bars at most 28 px wide, so one or a
  // few orbits read as bars rather than a filled band; a 2 px gap between neighbours (0.2 px past 120 orbits).
  const H = 140, mid = H / 2, L = 66, R = 10;
  const gap = orbits.length > 120 ? 0.2 : 2;
  const bw = Math.max(0.6, Math.min(28, (W - L - R) / orbits.length - gap));
  return (
    <figure className="ctk-chart" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Energy balance of each complete orbit (generation minus load served)">
        <line x1={L - 4} x2={W - R} y1={mid} y2={mid} stroke="rgba(148,163,184,0.4)" />
        {orbits.map((o, i) => {
          const h = (Math.abs(o.balanceWh) / max) * (mid - 8);
          return (
            <rect key={o.orbit} x={L + i * (bw + gap)} y={o.balanceWh >= 0 ? mid - h : mid} width={bw} height={Math.max(0.5, h)} fill={o.balanceWh >= 0 ? pal.surplus : pal.deficit} opacity={0.85} rx={bw >= 8 ? 2 : 0}>
              <title>{`Orbit ${o.orbit}: ${o.balanceWh >= 0 ? "+" : "−"}${Math.abs(o.balanceWh).toFixed(3)} Wh`}</title>
            </rect>
          );
        })}
        <text x={L - 8} y={14} textAnchor="end" className="ctk-axis">+{max.toFixed(2)} Wh</text>
        <text x={L - 8} y={mid + 4} textAnchor="end" className="ctk-axis">0</text>
        <text x={L - 8} y={H - 4} textAnchor="end" className="ctk-axis">−{max.toFixed(2)} Wh</text>
      </svg>
      <figcaption className="ctk-legend"><span><i style={{ background: pal.surplus }} />surplus orbit</span><span><i style={{ background: pal.deficit }} />deficit orbit</span><span>per complete orbit: generation − load served ({orbits.length} orbits)</span></figcaption>
    </figure>
  );
}

/* ------------------------------------------------------------- workstation */
// The experiment page (/experiment/eclipse-survival): the spacecraft view fills the first screen, with the
// experiment set-up on the left, the run's verdict and the engine's state at the shown instant on the right
// and the replay dock below; the results follow. Same engine runs, values and exports as the default
// layout; only the arrangement differs. The replay time lives in a clock store: the 3D view follows it every
// frame, the panels and charts at a capped rate (useSampleIndex), so playback never re-renders the page.

type View = "craft" | "orbit" | "plane";
const MODE_LABEL: Record<string, string> = { nominal: "Nominal", payload: "Payload on", downlink: "Downlink", safe: "Safe mode" };
const ATT_SHORT: Record<AttitudeMode, string> = { "sun-face": "Sun face", "sun-edge": "Sun edge", nadir: "Nadir", tumbling: "Tumbling", inertial: "Inertial" };
/** Replay speeds (simulated seconds per second): one orbit in about 20 s by default; a day in about a minute on long runs. */
const SPEEDS_SHORT = [60, 120, 300, 600] as const;
const SPEEDS_LONG = [600, 1800, 3600, 7200] as const;
const runTime = (t: number, days: boolean) => (days
  ? `T+${Math.floor(t / 86400)} d ${String(Math.floor((t % 86400) / 3600)).padStart(2, "0")} h`
  : `T+${hhmm(t)}`);
const pctTxt = (x: number) => `${(x * 100).toFixed(0)} %`;
/** What each view shows and at what scale (shown under the view switch; replaces the orbit view's own corner note). */
const VIEW_NOTE: Record<View, string> = {
  craft: "CT-REF-3U at true scale · Earth at its true distance and size",
  orbit: `Earth and orbit to scale · spacecraft enlarged ≈${(SPACECRAFT_ENLARGEMENT / 1e6).toFixed(1)} million × · dark cylinder: L1 cylindrical shadow`,
  plane: "Engine positions projected onto the orbit plane",
};

interface WorkstationProps {
  c: FlagshipConfig; set: (patch: Partial<FlagshipConfig>) => void; onImport: (c: FlagshipConfig) => void; mode: CompareMode; durationId: string | undefined;
  main: RunResult | null; run: { r: RunResult; c: FlagshipConfig } | null; comp: CompRow[]; busy: boolean; earth: EarthTextures | null; header?: ReactNode;
}

function Workstation({ c, set, onImport, mode, durationId, main, run, comp, busy, earth, header }: WorkstationProps) {
  const webgl = useWebGL();
  const reducedMotion = useReducedMotion();
  const end = main ? main.samples.at(-1)!.t : 1;
  const long = end > 3 * 86400;
  const speeds = long ? SPEEDS_LONG : SPEEDS_SHORT;
  const pb = usePlaybackClock(end, { initial: 0, speed: 300 });
  const { setSpeed, speed, clock } = pb;
  // A run that switches between orbits and days keeps a speed from its own list.
  useEffect(() => { if (!(speeds as readonly number[]).includes(speed)) setSpeed(long ? 1800 : 300); }, [long, speed, speeds, setSpeed]);
  // First run: start ten minutes before the first eclipse, so the first frame is sunlit and the eclipse is near.
  const placed = useRef(false);
  useEffect(() => {
    if (!main || placed.current) return;
    placed.current = true;
    const e = firstEclipse(main);
    clock.set(e ? Math.max(0, e.start - 600) : 0);
  }, [main, clock]);

  const [viewSel, setView] = useState<View>("craft");
  const view: View = webgl ? viewSel : "plane";
  const fs = useFullscreen();
  const stageRef = useRef<HTMLElement>(null);
  const inView = useInView(stageRef, "0px");
  const stacked = useMedia("(max-width: 1100px)"); // the HUD is shown on stacked layouts and in full screen only (experiment.css)
  const ecl = useMemo(() => (main ? firstEclipse(main) : null), [main]);
  const bands = useMemo(() => eclipseBands(main), [main]);
  const jumps = useMemo(() => {
    if (!main) return [];
    const lowest = main.samples.reduce((a, x) => (x.soc < a.soc ? x : a), main.samples[0]!);
    const safe = main.events.find((x) => x.kind === "safe-entry");
    return [
      ...(ecl ? [["First eclipse", ecl.start], ["Eclipse exit", ecl.end]] as const : []),
      ["Lowest SOC", lowest.t] as const,
      ...(safe ? [["First safe-mode entry", safe.t]] as const : []),
      ["End", main.samples.at(-1)!.t] as const,
    ];
  }, [main, ecl]);
  const jump = (x: number) => { pb.setPlaying(false); clock.set(x); };
  const v = main ? verdict(main) : null;
  const sc = REFERENCE_SCENARIOS.find((s) => s.id === c.scenario);

  return (
    <div className="ctk-flagship xp" aria-busy={busy}>
      <div className="xp-top">
        <div className="xp-left">
          {header}
          <XpSetup c={c} set={set} mode={mode} durationId={durationId} busy={busy} question={sc?.question} />
        </div>

        <section data-analytics-section="flagship-section-6" className="xp-stage ct-stage" ref={stageRef} aria-label="Spacecraft and orbit view">
          <FullscreenFrame label="experiment view" className="ctk-orbit-frame xp-frame" control={fs} button="fullscreen">
            {main
              ? <XpScene r={main} clock={clock} view={view} earth={earth} reducedMotion={reducedMotion} active={inView || fs.on} />
              : <div className="xp-loading" role="status">Running the engine…</div>}
            <div className="xp-vignette" aria-hidden="true" />
            {main && (stacked || fs.on) && <XpHud r={main} clock={clock} />}
            {!webgl && <p className="xp-nogl ct-small">3D is unavailable here; the diagram shows the same engine positions projected onto the orbit plane.</p>}
            {webgl && (
              <div className="ct-seg xp-views" role="radiogroup" aria-label="View">
                {([["craft", "Spacecraft"], ["orbit", "Orbit"], ["plane", "Orbit plane"]] as [View, string][]).map(([id, label]) => (
                  <button data-analytics-id="flagship-button-15" data-analytics-event="view_mode_change" key={id} type="button" role="radio" aria-checked={view === id} onClick={() => setView(id)}
                    title={VIEW_NOTE[id]}>{label}</button>
                ))}
              </div>
            )}
            <div className="xp-dock">
              {main && <p className="xp-view-note ct-micro">{VIEW_NOTE[view]}</p>}
              {main && (
                <div className="xp-jumps" role="group" aria-label="Jump to">
                  {jumps.map(([label, t]) => <button data-analytics-id="flagship-button-16" data-analytics-event="feature_use" key={label} type="button" onClick={() => jump(t)}>{label}</button>)}
                </div>
              )}
              {/* In full screen the frame's own corner button (bottom right) is the way out, as on every stage. */}
              {main && (
                <ClockTimeline pb={pb} bands={bands} step={long ? 3600 : 60} label="Time in run" reducedMotion={reducedMotion} speeds={speeds} format={(t) => runTime(t, long)}
                  after={fs.on ? undefined : <FullscreenButton control={fs} label="experiment view" className="ct-icon-btn" />} />
              )}
            </div>
          </FullscreenFrame>
        </section>

        <aside className="xp-right" aria-label="Run result and engine state">
          {v && main && (
            <section data-analytics-section="flagship-section-7" className={`xp-verdict ct-glass ${v.tone}`} aria-label="Verdict">
              <p className="ct-eyebrow">{v.tone === "good" ? "Energy-positive" : v.tone === "warn" ? "Energy-negative" : "Not sustainable"} · {DURATIONS.find((d) => d.id === durationId)?.label ?? `${main.metrics.orbits.toFixed(1)} orbits`}</p>
              <p className="xp-verdict-text" role="status">{v.text}</p>
            </section>
          )}
          {main && <XpEnergy r={main} clock={clock} active={inView} />}
          {main && <XpOrbit r={main} clock={clock} ecl={ecl} active={inView} />}
        </aside>
        <p className="xp-honest">Simulated data · research software · not flight software · <span title={MATURITY_STATEMENT}>maturity M2</span></p>
      </div>

      {main && run && <XpResults set={set} mode={mode} main={main} run={run} comp={comp} clock={clock} onImport={onImport} onPick={jump} />}
      {main && busy && <p className="xp-updating ct-micro" role="status">Updating…</p>}
    </div>
  );
}

/** The experiment set-up: scenario, duration, attitude, operating plan and battery; the rest behind "Advanced". */
function XpSetup({ c, set, mode, durationId, busy, question }: { c: FlagshipConfig; set: (p: Partial<FlagshipConfig>) => void; mode: CompareMode; durationId?: string; busy: boolean; question?: string }) {
  const id = useId();
  const range = (label: string, value: number, [lo, hi]: readonly [number, number], step: number, shown: string, on: (v: number) => void, extra?: ReactNode) => (
    <label className="ct-field xp-range">
      <span className="ct-field-head">{label}<output>{shown}{extra}</output></span>
      <input data-analytics-id="flagship-input-12" data-analytics-event="parameter_change" className="ct-range" type="range" min={lo} max={hi} step={step} value={value} onChange={(e) => on(+e.target.value)} style={{ ["--ct-fill" as string]: `${((value - lo) / (hi - lo || 1)) * 100}%` }} />
    </label>
  );
  return (
    <section data-analytics-section="flagship-section-8" className="xp-setup ct-glass" role="group" aria-label="Experiment parameters">
      <div className="ct-panel-head">
        <p className="ct-panel-title"><Icon.Flask /> Experiment</p>
        {busy ? <span className="ct-chip data"><i />Computing</span> : <span className="ct-chip">L1 engine</span>}
      </div>
      <div className="xp-group">
        <span className="xp-label" id={`${id}-s`}>Scenario</span>
        <div className="xp-scen" role="radiogroup" aria-labelledby={`${id}-s`}>
          {REFERENCE_SCENARIOS.map((s) => (
            <button data-analytics-id="flagship-button-17" data-analytics-event="feature_use" key={s.id} type="button" role="radio" aria-checked={c.scenario === s.id} title={s.question}
              onClick={() => set({ ...presetConfig(s.id, c.orbits), days: c.days, compare: c.compare })}>{s.name}</button>
          ))}
        </div>
        {question && <p className="xp-question">{question}</p>}
      </div>
      <div className="xp-group">
        <span className="xp-label" id={`${id}-d`}>Duration</span>
        <div className="ct-seg xp-seg" role="radiogroup" aria-labelledby={`${id}-d`}>
          {DURATIONS.map((d) => <button data-analytics-id="flagship-button-18" data-analytics-event="feature_use" key={d.id} type="button" role="radio" aria-checked={durationId === d.id} onClick={() => set({ orbits: d.orbits || c.orbits, days: d.days })}>{d.label}</button>)}
        </div>
      </div>
      <label className="ct-field">
        <span className="ct-field-head">Attitude{mode === "scenarios" && <output>per scenario</output>}</span>
        <select data-analytics-id="flagship-select-3" data-analytics-event="parameter_change" className="ct-select" value={c.attitude} onChange={(e) => set({ attitude: e.target.value as AttitudeMode })} disabled={mode === "scenarios"}>
          {ATTITUDE_MODES.map((a) => <option key={a} value={a}>{ATT_LABEL[a]}</option>)}
        </select>
      </label>
      {range("Payload duty", c.payloadDuty, RANGES.payloadDuty, 0.05, pctTxt(c.payloadDuty), (x) => set({ payloadDuty: x }))}
      {range("Battery state of health", c.soh, RANGES.soh, 0.05, pctTxt(c.soh), (x) => set({ soh: x }))}
      <details className="xp-adv">
        <summary data-analytics-id="flagship-summary-2" data-analytics-event="feature_open">Advanced parameters</summary>
        <div className="xp-adv-body">
          {range("Initial SOC", c.soc0, RANGES.soc0, 0.05, pctTxt(c.soc0), (x) => set({ soc0: x }))}
          {range("Nominal capacity", c.capacityWh, RANGES.capacityWh, 1, `${c.capacityWh.toFixed(0)} Wh`, (x) => set({ capacityWh: x }))}
          {range("Minimum reserve", c.reserve, RANGES.reserve, 0.01, pctTxt(c.reserve), (x) => set({ reserve: x }))}
          <label className="ct-check"><input data-analytics-id="flagship-input-13" data-analytics-event="parameter_change" type="checkbox" checked={c.eclipseOverrideMin !== null} onChange={(e) => set({ eclipseOverrideMin: e.target.checked ? 40 : null })} /> Artificial eclipse override</label>
          {c.eclipseOverrideMin !== null && range("Override duration", c.eclipseOverrideMin, RANGES.eclipseOverrideMin, 1, `${c.eclipseOverrideMin} min`, (x) => set({ eclipseOverrideMin: x }), <span className="ct-chip warning xp-art">Artificial</span>)}
        </div>
      </details>
      {c.days && <p className="xp-note">A {c.days}-day run has about {Math.round((c.days * 86400) / 10).toLocaleString("en")} engine steps and takes a few seconds in the background.</p>}
    </section>
  );
}

/** The 3D (or 2D) view at the clock's time: re-renders every frame while playing, and only this component. */
function XpScene({ r, clock, view, earth, reducedMotion, active }: { r: RunResult; clock: Clock; view: View; earth: EarthTextures | null; reducedMotion: boolean; active: boolean }) {
  const t = useClockTime(clock);
  const narrow = useMedia("(max-width: 700px)");
  const s = r.samples[sampleIndexAt(r.samples, t)]!;
  const label = `CT-REF-3U, orbit ${s.orbit}, ${s.shadow ? "in Earth's shadow" : "in sunlight"}, ${ATT_LABEL[s.attitude]} attitude, battery ${(s.soc * 100).toFixed(1)} percent.`;
  if (view === "plane") return <OrbitSchematic r={r} t={t} />;
  if (view === "orbit") return <OrbitStage result={r} t={t} earth={earth} reducedMotion={reducedMotion} quality="high" hideNote frameloop={active ? "always" : "never"} label={label} />;
  return <SpacecraftStage result={r} t={t} earth={earth} reducedMotion={reducedMotion} showSunVector showPowerFlow heroDistance={narrow ? 1.35 : 1.0} frameloop={active ? "always" : "never"} label={label} />;
}

/** State chips over the view (phones and full screen, where the side panels are not beside it). */
function XpHud({ r, clock }: { r: RunResult; clock: Clock }) {
  const idx = useSampleIndex(clock, r, 15);
  return <XpHudAt r={r} idx={idx} />;
}
const XpHudAt = memo(function XpHudAt({ r, idx }: { r: RunResult; idx: number }) {
  const s = r.samples[idx]!;
  const net = s.chargeW - s.dischargeW;
  return (
    <div className="xp-hud" aria-hidden="true">
      <span className={`ct-chip ${s.shadow ? "eclipse" : "solar"}`}><i />{s.shadow ? "Eclipse" : "Sunlight"}</span>
      <span className={`ct-chip ${s.mode === "safe" ? "fault" : "nominal"}`}><i />{MODE_LABEL[s.mode] ?? s.mode}</span>
      <span className="xp-hud-v">Orbit <b>{s.orbit}</b></span>
      <span className="xp-hud-v">SOC <b>{(s.soc * 100).toFixed(1)} %</b></span>
      <span className="xp-hud-v">Array → bus <b>{s.busW.toFixed(2)} W</b></span>
      <span className="xp-hud-v">Load <b>{s.loadW.toFixed(2)} W</b></span>
      <span className="xp-hud-v">Battery <b>{net >= 0 ? "+" : "−"}{Math.abs(net).toFixed(2)} W</b></span>
    </div>
  );
});

/** Energy at the shown instant: state of charge against the reserve and safe-mode thresholds, and the power flows. */
function XpEnergy({ r, clock, active }: { r: RunResult; clock: Clock; active: boolean }) {
  const idx = useSampleIndex(clock, r, r.samples.length > 20000 ? 8 : 20, active);
  return <XpEnergyAt r={r} idx={idx} />;
}
const XpEnergyAt = memo(function XpEnergyAt({ r, idx }: { r: RunResult; idx: number }) {
  const s = r.samples[idx]!, ops = r.params.operations;
  const net = s.chargeW - s.dischargeW;
  const tone = s.chargeW > 1e-6 ? "charge" : s.dischargeW > 1e-6 ? "discharge" : "idle";
  const stat = (label: string, dot: string, value: string, unit: string, m?: string, raw?: number) => (
    <div className="ct-stat sm">
      <span className="ct-stat-label"><i style={{ background: dot }} />{label}</span>
      <span className="ct-stat-value" data-metric={m} data-value={m ? String(raw) : undefined}>{value}<small>{unit}</small></span>
    </div>
  );
  return (
    <section data-analytics-section="flagship-section-9" className="xp-panel ct-glass" aria-label="Energy at the shown instant (engine)">
      <div className="ct-panel-head">
        <p className="ct-panel-title"><Icon.Battery /> Energy</p>
        <span className={`ct-chip ${s.mode === "safe" ? "fault" : "nominal"}`}><i />{MODE_LABEL[s.mode] ?? s.mode}</span>
      </div>
      <Gauge value={s.soc} label="Battery state of charge" tone={tone} state={tone === "charge" ? "Charging" : tone === "discharge" ? "Discharging" : "Idle"}
        markers={[{ at: ops.reserveSoc, label: `Reserve ${pctTxt(ops.reserveSoc)}` }, { at: ops.safeEntrySoc, label: `Safe-mode entry ${pctTxt(ops.safeEntrySoc)}` }]} />
      <div className="xp-stats">
        {stat("Array → bus", "var(--ct-solar)", s.busW.toFixed(2), "W", "instantBusW", s.busW)}
        {stat("Load demand", "var(--ct-power)", s.loadW.toFixed(2), "W", "instantLoadW", s.loadW)}
        {stat(net >= 0 ? "Battery charging" : "Battery discharging", net >= 0 ? "var(--ct-charge)" : "var(--ct-discharge)", `${net >= 0 ? "+" : "−"}${Math.abs(net).toFixed(2)}`, "W")}
        {stat("Stored energy", "var(--ct-ink-3)", (s.energyJ / J_PER_WH).toFixed(2), "Wh")}
      </div>
      <p className="xp-note">
        Reserve {pctTxt(ops.reserveSoc)} · safe-mode entry {pctTxt(ops.safeEntrySoc)} · safe mode {s.mode === "safe" ? <b className="xp-bad">active</b> : "not active"}
        {s.unmetW > 1e-9 && <> · <b className="xp-bad">unmet {s.unmetW.toFixed(2)} W</b></>} · {r.metrics.safeEntries} {r.metrics.safeEntries === 1 ? "entry" : "entries"} in this run
      </p>
    </section>
  );
});

/** Where the spacecraft is in its orbit at the shown instant (engine positions and shadow flags). */
function XpOrbit({ r, clock, ecl, active }: { r: RunResult; clock: Clock; ecl: ReturnType<typeof firstEclipse>; active: boolean }) {
  const idx = useSampleIndex(clock, r, r.samples.length > 20000 ? 5 : 20, active);
  return <XpOrbitAt r={r} idx={idx} ecl={ecl} />;
}
const XpOrbitAt = memo(function XpOrbitAt({ r, idx, ecl }: { r: RunResult; idx: number; ecl: ReturnType<typeof firstEclipse> }) {
  const s = r.samples[idx]!;
  return (
    <section data-analytics-section="flagship-section-10" className="xp-panel ct-glass" aria-label="Orbit at the shown instant (engine)">
      <div className="ct-panel-head">
        <p className="ct-panel-title"><Icon.Orbit /> Orbit</p>
        <span className={`ct-chip ${s.shadow ? "eclipse" : "solar"}`}><i />{s.shadow ? "Eclipse" : "Sunlight"}</span>
      </div>
      <div className="xp-orbit">
        <OrbitTracker result={r} t={s.t} size={132} />
        <dl>
          <dt>Orbit</dt><dd>{s.orbit} of {Math.ceil(r.metrics.orbits - 1e-6)}</dd>
          <dt>Attitude</dt><dd>{ATT_SHORT[s.attitude]}{s.attitudeIsStatistical ? " (avg.)" : ""}</dd>
          <dt>β angle</dt><dd>{s.betaDeg.toFixed(1)}°</dd>
          <dt>Period</dt><dd>{(r.metrics.periodS / 60).toFixed(1)} min</dd>
          <dt>Eclipse</dt><dd>{ecl ? `${((ecl.end - ecl.start) / 60).toFixed(1)} min` : "none"}</dd>
        </dl>
      </div>
    </section>
  );
});

/** Results of the run, below the first screen: the four questions, run metrics, charts, tables and exports. */
function XpResults({ set, mode, main, run, comp, clock, onImport, onPick }: {
  set: (p: Partial<FlagshipConfig>) => void; mode: CompareMode; main: RunResult; run: { r: RunResult; c: FlagshipConfig }; comp: CompRow[];
  clock: Clock; onImport: (c: FlagshipConfig) => void; onPick: (t: number) => void;
}) {
  const ecl = useMemo(() => firstEclipse(main), [main]);
  const ref = useMemo(() => referenceMission(), []);
  const m = main.metrics;
  const days = main.params.simulation.duration / 3600 > 72;
  const metric = (label: string, node: ReactNode, note?: string) => <div className="xp-metric"><dt>{label}{note && <small>{note}</small>}</dt><dd>{node}</dd></div>;
  return (
    <section data-analytics-section="flagship-section-11" className="xp-results ctk-flag-results" aria-labelledby="xp-results-h">
      <header className="xp-results-head">
        <p className="ct-eyebrow">Results · <b>{scenarioName(run.c.scenario)}</b> · {ATT_LABEL[main.params.operations.attitude]} · {m.orbits.toFixed(1)} orbits · {main.samples.length.toLocaleString("en")} engine samples</p>
        <h2 className="ct-h2" id="xp-results-h">What this run shows</h2>
        <p className="xp-lede">
          Surviving one eclipse is a question about the battery. Surviving fifty is a question about the energy budget. Run one orbit, then fifty,
          then two weeks, and compare attitudes and operating plans. Every number below is computed by the engine for the settings you choose.
        </p>
      </header>

      <Concepts r={main} />

      <section data-analytics-section="flagship-section-12" className="xp-card xp-metrics" aria-label="Run metrics (engine)">
        <div className="xp-card-head"><h3 className="ct-h3">Run metrics</h3><span className="ct-chip data"><i />Engine · simulated</span></div>
        <dl>
          {metric("First eclipse costs", <V v={(ecl?.dod ?? 0) * 100} unit="% SOC" d={1} src="ENGINE" m="firstEclipseDodPct" />)}
          {metric("Mean balance per orbit", <V v={m.meanOrbitBalanceWh} unit="Wh" d={3} src="ENGINE" m="meanOrbitBalanceWh" />, "all orbits, incl. safe mode")}
          {metric("Orbit-average generation", <V v={m.meanBusW} unit="W" src="ENGINE" m="meanBusW" />, "array → bus")}
          {metric("Mean load served", <V v={m.meanServedW} unit="W" src="ENGINE" m="meanServedW" />)}
          {metric("Minimum SOC", <V v={m.minSoc * 100} unit="%" d={1} src="ENGINE" m="minSocPct" />)}
          {metric("Safe-mode entries", <V v={m.safeEntries} d={0} src="ENGINE" m="safeEntries" />)}
          {metric("Unmet demand", <V v={m.unmetWh} unit="Wh" src="ENGINE" m="unmetWh" />)}
          {metric("Curtailed generation", <V v={m.curtailedWh} unit="Wh" d={1} src="ENGINE" m="curtailedWh" />)}
          {metric("Node temperature", <span className="ctk-v"><span className="ctk-v-num">{m.minTemperatureC.toFixed(1)} to {m.maxTemperatureC.toFixed(1)}</span><span className="ctk-v-unit"> °C</span><span className="ctk-src ctk-src-engine" aria-label="source: engine">ENGINE</span></span>, "L1 one-node model")}
        </dl>
      </section>

      <XpSocCard main={main} comp={comp} mode={mode} set={set} clock={clock} days={days} />

      <section data-analytics-section="flagship-section-13" className="xp-card" aria-label="Energy balance of each orbit">
        <div className="xp-card-head"><h3 className="ct-h3">Energy balance per orbit</h3><span className="ct-micro">Wh · generation − load served</span></div>
        {main.orbits.some((o) => o.endS - o.startS > m.periodS - 1e-6)
          ? <OrbitBalance r={main} />
          : <p className="ct-small">Needs at least one complete orbit.</p>}
      </section>

      <XpInstantCard r={main} clock={clock} onPick={onPick} />

      <CapacityAndThermal r={main} xUnitDays={days} />

      <div className="xp-grid">
        <ExportImport c={run.c} r={run.r} onImport={onImport} />
        <details className="ctk-ledger xp-card">
          <summary data-analytics-id="flagship-summary-3" data-analytics-event="feature_open">Energy ledger, assumptions and provenance</summary>
          <table>
            <tbody>
              <tr><th>Array output (cells)</th><td>{(main.ledger.pvJ / J_PER_WH).toFixed(3)} Wh</td></tr>
              <tr><th>Array → bus (after conversion)</th><td>{(main.ledger.busJ / J_PER_WH).toFixed(3)} Wh</td></tr>
              <tr><th>Converter heat</th><td>{(main.ledger.converterHeatJ / J_PER_WH).toFixed(3)} Wh</td></tr>
              <tr><th>Load demand</th><td>{(main.ledger.loadDemandJ / J_PER_WH).toFixed(3)} Wh</td></tr>
              <tr><th>Load served</th><td>{(main.ledger.servedJ / J_PER_WH).toFixed(3)} Wh</td></tr>
              <tr><th>Curtailed (shunt)</th><td>{(main.ledger.curtailedJ / J_PER_WH).toFixed(3)} Wh</td></tr>
              <tr><th>Unmet demand</th><td>{(main.ledger.unmetJ / J_PER_WH).toFixed(3)} Wh</td></tr>
              <tr><th>Battery charge / discharge</th><td>{(main.ledger.chargeJ / J_PER_WH).toFixed(3)} / {(main.ledger.dischargeJ / J_PER_WH).toFixed(3)} Wh</td></tr>
              <tr><th>Battery heat</th><td>{(main.ledger.batteryHeatJ / J_PER_WH).toFixed(3)} Wh</td></tr>
              <tr><th>Stored energy, start → end</th><td>{(main.ledger.storedStartJ / J_PER_WH).toFixed(3)} → {(main.ledger.storedEndJ / J_PER_WH).toFixed(3)} Wh</td></tr>
              <tr><th>Closure residual</th><td>{(main.ledger.electricalResidualJ / J_PER_WH).toExponential(2)} Wh</td></tr>
            </tbody>
          </table>
          <p className="ctk-muted ctk-small">
            Engine {main.provenance.engine} {main.provenance.coreVersion}, parameters {main.provenance.missionId} v{main.provenance.parameterVersion},
            Sun model “{main.provenance.sunModel}”, eclipse model “{main.provenance.eclipseModel}”. Origin: SIMULATED. Heater coupling is
            {main.params.thermal.heaterEnabled ? " on (illustration)" : " off (one-node limitation)"}. Reference cell efficiency {ref.solar.cellEfficiency}. A positive
            balance in this simplified model does not establish flight readiness.
          </p>
        </details>
      </div>
    </section>
  );
}

/** State of charge over the whole run (or the four compared runs), with the replay cursor and the comparison control. */
function XpSocCard({ main, comp, mode, set, clock, days }: { main: RunResult; comp: CompRow[]; mode: CompareMode; set: (p: Partial<FlagshipConfig>) => void; clock: Clock; days: boolean }) {
  const box = useRef<HTMLElement>(null);
  const idx = useSampleIndex(clock, main, 12, useInView(box, "100px"));
  const id = useId();
  const pal = useContext(Pal);
  const hours = main.params.simulation.duration / 3600;
  const series = useMemo(() => (mode !== "off" && comp.length
    ? comp.map((x) => socLine(x.r, x.id, x.label, x.color, days, x.dash))
    : [socLine(main, "soc", "State of charge", pal.socOne(main.params.operations.attitude), days)]), [mode, comp, main, days, pal]);
  const bands = useMemo(() => (hours <= 5 ? bandsOf(main) : undefined), [main, hours]);
  const t = main.samples[idx]!.t;
  return (
    <section data-analytics-section="flagship-section-14" className="xp-card xp-soc" ref={box} aria-label="Battery state of charge over the run">
      <div className="xp-card-head">
        <h3 className="ct-h3">Battery state of charge</h3>
        <div className="xp-compare">
          <span className="xp-label" id={`${id}-c`}>Compare</span>
          <div className="ct-seg xp-seg" role="radiogroup" aria-labelledby={`${id}-c`}>
            {([["off", "Off", undefined], ["attitudes", "Attitudes", "Compare four attitudes"], ["scenarios", "Scenarios", "Compare four scenarios"]] as [CompareMode, string, string | undefined][]).map(([cm, label, aria]) => (
              <button data-analytics-id="flagship-button-19" data-analytics-event="feature_use" key={cm} type="button" role="radio" aria-checked={mode === cm} aria-label={aria} title={aria ?? "No comparison"} onClick={() => set({ compare: cm })}>{label}</button>
            ))}
          </div>
        </div>
      </div>
      <LineChart title="Battery state of charge over the run" xLabel={days ? "days" : "hours"} yLabel="SOC %" yMin={0} yMax={100} xMax={days ? hours / 24 : hours}
        bands={bands} height={280} fluid cursor={t / (days ? 86400 : 3600)} yUnit="%" xUnit={days ? "d" : "h"}
        thresholds={[
          { y: main.params.operations.reserveSoc * 100, label: "reserve", color: pal.reserve },
          { y: main.params.operations.safeEntrySoc * 100, label: "safe-mode entry", color: pal.safe },
        ]}
        series={series} />
      <p className="xp-chart-note ct-micro">
        {bands ? <><i className="xp-eclipse-key" aria-hidden="true" />eclipse (engine shadow flag) · </> : null}
        dashed lines: operator reserve and safe-mode entry · white line: the instant shown above
      </p>
      {mode !== "off" && comp.length > 0 && <CompareTable rows={comp} mode={mode} />}
      {mode !== "off" && comp.length === 0 && <p className="ct-small" role="status">Computing the four runs…</p>}
    </section>
  );
}

/** Inside one instant: power through the shown orbit, the operating-mode strip, and the engine's state per face. */
function XpInstantCard({ r, clock, onPick }: { r: RunResult; clock: Clock; onPick: (t: number) => void }) {
  const box = useRef<HTMLElement>(null);
  const idx = useSampleIndex(clock, r, r.samples.length > 20000 ? 6 : 15, useInView(box, "100px"));
  return <XpInstantAt r={r} idx={idx} onPick={onPick} box={box} />;
}
const XpInstantAt = memo(function XpInstantAt({ r, idx, onPick, box }: { r: RunResult; idx: number; onPick: (t: number) => void; box: RefObject<HTMLElement | null> }) {
  const s = r.samples[idx]!;
  const o0 = useMemo(() => r.samples.find((x) => x.orbit === s.orbit)?.t ?? 0, [r, s.orbit]);
  return (
    <section data-analytics-section="flagship-section-15" className="ctk-instant xp-card" ref={box} aria-label="Inside one instant of the run">
      <div className="xp-card-head"><h3 className="ct-h3">Inside one instant</h3><span className="ct-micro">T+{hhmm(s.t)} · orbit {s.orbit} · {s.shadow ? "eclipse" : "sunlight"}</span></div>
      <div className="xp-instant-grid">
        <div className="xp-instant-plots">
          <OrbitPowerChart r={r} orbit={s.orbit} cursor={(s.t - o0) / 60} height={240} />
          <ModeTimeline r={r} t={s.t} onPick={onPick} />
        </div>
        <InstantTable r={r} t={s.t} />
      </div>
    </section>
  );
});
