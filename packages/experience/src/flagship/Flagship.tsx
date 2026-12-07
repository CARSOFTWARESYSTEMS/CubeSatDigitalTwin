"use client";
// Flagship experiment: "Will the spacecraft survive its next eclipse — and the next fifty?"
// Every number is computed by the engine (Web Worker) for the current controls; this
// file only selects, formats and plots engine output.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ATTITUDE_MODES, FACE_IDS, J_PER_WH, referenceMission, REFERENCE_SCENARIOS, sampleIndexAt,
  type AttitudeMode, type SimulationResult,
} from "@cubetwin/core";
import { OrbitStage, type EarthTextures } from "@cubetwin/three";
import { runSimulation } from "../useSimulation";
import type { RunResult } from "../decimate";
import { LineChart, V, Badge, FullscreenFrame, useElementWidth } from "../ui/primitives";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import {
  capacitySummary, COMPARE_ATTITUDES, COMPARE_SCENARIOS, compareMode, configExport, DURATIONS, paramsFor, presetConfig, RANGES, runExport,
  samplesCsv, validateImport, type CompareMode, type FlagshipConfig,
} from "./config";

export { presetConfig, paramsFor, type FlagshipConfig } from "./config";

const ATT_COLORS: Record<AttitudeMode, string> = { "sun-face": "#22d3ee", "sun-edge": "#a78bfa", nadir: "#fbbf24", tumbling: "#f472b6", inertial: "#94a3b8" };
const ATT_LABEL: Record<AttitudeMode, string> = { "sun-face": "Sun-pointing face", "sun-edge": "Sun-pointing edge", nadir: "Nadir-pointing", tumbling: "Tumbling (orientation average)", inertial: "Inertial" };
const SCEN_COLORS: Record<string, string> = { nominal: "#22d3ee", "degraded-battery": "#f87171", "nadir-science": "#fbbf24", "reduced-load": "#34d399" };
const MODE_COLORS: Record<string, string> = { nominal: "#0e7490", payload: "#7c3aed", downlink: "#059669", safe: "#dc2626" };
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

export default function Flagship({ preset, onInteract, compact, earth = null, stage }: {
  preset?: Partial<FlagshipConfig> & { scenario?: string }; onInteract?: () => void; compact?: boolean; earth?: EarthTextures | null;
  /** Keynote stage: only the live state-of-charge chart, optionally with the attitude and battery-health controls. */
  stage?: { controls: boolean; height: number; fluid: boolean };
}) {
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
  const [compRun, setCompRun] = useState<{ key: string; rows: { id: string; label: string; color: string; r: RunResult }[] } | null>(null);
  const key = JSON.stringify(c);
  useEffect(() => {
    let alive = true;
    const cfg = c, k = key;
    runSimulation(paramsFor(cfg)).then((r) => { if (alive) setRun({ r, c: cfg, key: k }); });
    if (mode !== "off") {
      const p0 = paramsFor(cfg);
      // Long comparison runs keep every n-th engine sample for the chart (≤ about 3000 points); metrics use the full run.
      const stride = Math.max(1, Math.ceil(p0.simulation.duration / p0.simulation.step / 3000));
      const variants = mode === "attitudes"
        ? COMPARE_ATTITUDES.map((a) => ({ id: a, label: ATT_LABEL[a], color: ATT_COLORS[a], params: paramsFor(cfg, { attitude: a }) }))
        : COMPARE_SCENARIOS.map((s) => ({ id: s, label: scenarioName(s), color: SCEN_COLORS[s] ?? "#94a3b8", params: paramsFor(cfg, { scenario: s }) }));
      Promise.all(variants.map((v) => runSimulation(v.params, stride))).then((rs) => {
        if (alive) setCompRun({ key: k, rows: variants.map((v, i) => ({ id: v.id, label: v.label, color: v.color, r: rs[i]! })) });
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
  const socSeries = (r: SimulationResult, id: string, label: string, color: string) => ({
    id, label, color,
    points: r.samples.filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 900)) === 0 || i === a.length - 1).map((s) => ({ x: s.t / (xUnitDays ? 86400 : 3600), y: s.soc * 100 })),
  });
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
        ? comp.map((x) => socSeries(x.r, x.id, x.label, x.color))
        : [socSeries(main, "soc", `${ATT_LABEL[main.params.operations.attitude]}`, ATT_COLORS[main.params.operations.attitude])]}
    />
  );

  if (stage) return (
    <div className="ctk-flagship stage" aria-busy={busy}>
      {stage.controls && (
        <div className="ctk-stage-mini" role="group" aria-label="Experiment parameters">
          <label>Attitude
            <select value={c.attitude} onChange={(e) => set({ attitude: e.target.value as AttitudeMode })}>
              {ATTITUDE_MODES.map((a) => <option key={a} value={a}>{ATT_LABEL[a]}</option>)}
            </select>
          </label>
          <label>Battery health <b>{(c.soh * 100).toFixed(0)} %</b><input type="range" min={RANGES.soh[0]} max={RANGES.soh[1]} step={0.05} value={c.soh} onChange={(e) => set({ soh: +e.target.value })} /></label>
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
            <button key={s.id} role="radio" aria-checked={c.scenario === s.id} className={c.scenario === s.id ? "on" : ""}
              onClick={() => set({ ...presetConfig(s.id, c.orbits), days: c.days, compare: c.compare })}>{s.name}</button>
          ))}
        </div>
        <div className="ctk-seg" role="radiogroup" aria-label="Duration">
          {DURATIONS.filter((d) => !compact || !d.days).map((d) => (
            <button key={d.id} role="radio" aria-checked={durationId === d.id} className={durationId === d.id ? "on" : ""} onClick={() => set({ orbits: d.orbits || c.orbits, days: d.days })}>{d.label}</button>
          ))}
        </div>
        <label>Attitude
          <select value={c.attitude} onChange={(e) => set({ attitude: e.target.value as AttitudeMode })} disabled={mode === "scenarios"}>
            {ATTITUDE_MODES.map((a) => <option key={a} value={a}>{ATT_LABEL[a]}</option>)}
          </select>
        </label>
        <label>Payload duty <b>{(c.payloadDuty * 100).toFixed(0)} %</b><input type="range" min={RANGES.payloadDuty[0]} max={RANGES.payloadDuty[1]} step={0.05} value={c.payloadDuty} onChange={(e) => set({ payloadDuty: +e.target.value })} /></label>
        <label>Battery state of health <b>{(c.soh * 100).toFixed(0)} %</b><input type="range" min={RANGES.soh[0]} max={RANGES.soh[1]} step={0.05} value={c.soh} onChange={(e) => set({ soh: +e.target.value })} /></label>
        {!compact && <>
          <label>Initial SOC <b>{(c.soc0 * 100).toFixed(0)} %</b><input type="range" min={RANGES.soc0[0]} max={RANGES.soc0[1]} step={0.05} value={c.soc0} onChange={(e) => set({ soc0: +e.target.value })} /></label>
          <label>Nominal capacity <b>{c.capacityWh.toFixed(0)} Wh</b><input type="range" min={RANGES.capacityWh[0]} max={RANGES.capacityWh[1]} step={1} value={c.capacityWh} onChange={(e) => set({ capacityWh: +e.target.value })} /></label>
          <label>Minimum reserve <b>{(c.reserve * 100).toFixed(0)} %</b><input type="range" min={RANGES.reserve[0]} max={RANGES.reserve[1]} step={0.01} value={c.reserve} onChange={(e) => set({ reserve: +e.target.value })} /></label>
          <label className="ctk-toggle"><input type="checkbox" checked={c.eclipseOverrideMin !== null} onChange={(e) => set({ eclipseOverrideMin: e.target.checked ? 40 : null })} /> Artificial eclipse override</label>
          {c.eclipseOverrideMin !== null && <label>Override duration <b>{c.eclipseOverrideMin} min</b> <Badge tone="gold">ARTIFICIAL</Badge><input type="range" min={RANGES.eclipseOverrideMin[0]} max={RANGES.eclipseOverrideMin[1]} step={1} value={c.eclipseOverrideMin} onChange={(e) => set({ eclipseOverrideMin: +e.target.value })} /></label>}
        </>}
        {compact
          ? <label className="ctk-toggle"><input type="checkbox" checked={mode === "attitudes"} onChange={(e) => set({ compare: e.target.checked ? "attitudes" : "off" })} /> Compare the four attitudes</label>
          : (
            <div className="ctk-seg" role="radiogroup" aria-label="Comparison">
              {([["off", "No comparison"], ["attitudes", "Compare four attitudes"], ["scenarios", "Compare four scenarios"]] as [CompareMode, string][]).map(([id, label]) => (
                <button key={id} role="radio" aria-checked={mode === id} className={mode === id ? "on" : ""} onClick={() => set({ compare: id })}>{label}</button>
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
              <summary>Energy ledger, assumptions and provenance</summary>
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
    <section className="ctk-concepts" aria-label="Four questions this run answers">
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

function CompareTable({ rows, mode }: { rows: { id: string; label: string; color: string; r: RunResult }[]; mode: CompareMode }) {
  const stride = rows[0]?.r.sampleStride;
  return (
    <div className="ctk-table-wrap">
      <table className="ctk-compare" aria-label={mode === "attitudes" ? "Comparison of the four attitudes (engine)" : "Comparison of the four scenarios (engine)"}>
        <thead><tr><th>{mode === "attitudes" ? "Attitude" : "Scenario"}</th><th>Generation</th><th>Balance / orbit</th><th>Min SOC</th><th>Final SOC</th><th>Safe entries</th><th>Unmet</th><th>Curtailed</th>{mode === "scenarios" && <th>SOH</th>}</tr></thead>
        <tbody>
          {rows.map(({ id, label, color, r }) => (
            <tr key={id}>
              <th><i style={{ background: color }} />{label}</th>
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
      <p className="ctk-muted ctk-small">All values computed by the engine from full-resolution runs{stride ? `; the chart above plots every ${stride}th engine sample` : ""}.{mode === "scenarios" ? " Each scenario keeps its published settings; only duration and the eclipse override follow your controls." : ""}</p>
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
    <section className="ctk-instant" aria-label="Inside one instant of the run">
      <h3>Inside one instant</h3>
      <div className="ctk-scrub">
        <button type="button" onClick={() => setPlaying((x) => !x)} aria-pressed={playing}>{playing ? "Pause" : "Play"}</button>
        <label>Time in run <b>T+{hhmm(t)}</b> · orbit {s.orbit} · {s.shadow ? "eclipse" : "sunlight"}
          <input type="range" min={0} max={end} step={Math.max(1, r.params.simulation.step)} value={t} onChange={(ev) => { setPlaying(false); setPicked(+ev.target.value); }} aria-label="Time in run" />
        </label>
        <div className="ctk-jumps" role="group" aria-label="Jump to">
          {e && <button type="button" onClick={() => jump(e.start)}>First eclipse</button>}
          {e && <button type="button" onClick={() => jump(e.end)}>Eclipse exit</button>}
          <button type="button" onClick={() => jump(lowest.t)}>Lowest SOC</button>
          {safe && <button type="button" onClick={() => jump(safe.t)}>First safe-mode entry</button>}
          <button type="button" onClick={() => jump(end)}>End</button>
        </div>
      </div>
      <div className="ctk-instant-grid">
        <div className="ctk-instant-stage">
          {webgl && (
            <div className="ctk-seg ctk-seg-mini" role="radiogroup" aria-label="Orbit view type">
              <button role="radio" aria-checked={view === "3d"} className={view === "3d" ? "on" : ""} onClick={() => setView("3d")}>3D orbit</button>
              <button role="radio" aria-checked={view === "2d"} className={view === "2d" ? "on" : ""} onClick={() => setView("2d")}>Orbit-plane diagram</button>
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
      <LineChart
        title={`Power during orbit ${s.orbit}`}
        xLabel="minutes into this orbit" yLabel="W" height={240} fluid cursor={(t - o0) / 60}
        bands={bandsOf({ ...r, samples: orbitSamples }, 60, o0)}
        series={[
          { id: "pv", label: "Photovoltaic (cells)", color: "#fbbf24", points: orbitSamples.map((x) => ({ x: (x.t - o0) / 60, y: x.pvW })) },
          { id: "bus", label: "Array → bus", color: "#22d3ee", points: orbitSamples.map((x) => ({ x: (x.t - o0) / 60, y: x.busW })) },
          { id: "load", label: "Load demand", color: "#e2e8f0", dashed: true, points: orbitSamples.map((x) => ({ x: (x.t - o0) / 60, y: x.loadW })) },
          { id: "batt", label: "Battery (+ charge, − discharge)", color: "#34d399", points: orbitSamples.map((x) => ({ x: (x.t - o0) / 60, y: x.chargeW - x.dischargeW })) },
        ]}
      />
      <ModeTimeline r={r} t={t} onPick={jump} />
    </section>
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
  const k = capacitySummary(r.params);
  const div = xUnitDays ? 86400 : 3600;
  const pts = r.samples.filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 900)) === 0 || i === a.length - 1);
  return (
    <div className="ctk-two-panels">
      <section className="ctk-capacity" aria-label="Battery capacity">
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
      <section className="ctk-thermal" aria-label="Thermal state">
        <h3>Thermal state <Badge tone="gold">L1 · ONE NODE</Badge></h3>
        <LineChart title="Spacecraft node temperature over the run (one-node L1 model)" xLabel={xUnitDays ? "days" : "hours"} yLabel="°C" height={180} fluid
          series={[{ id: "temp", label: "node temperature (uniform)", color: "#fb923c", points: pts.map((s) => ({ x: s.t / div, y: s.temperatureK - 273.15 })) }]} />
        <p className="ctk-muted ctk-small">One temperature for the whole spacecraft. Real panels, battery and boards differ by tens of degrees; a multi-node model (L2) is needed to resolve them. The heater is {r.params.thermal.heaterEnabled ? "coupled to the power budget" : "not coupled to the power budget in the reference mission"}.</p>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------ export/import */

function download(name: string, text: string, type: string) {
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
    <section className="ctk-export" aria-label="Export and import">
      <h3>Reproduce this run</h3>
      <div className="ctk-export-row">
        <button type="button" onClick={() => download(`${stem}.csv`, samplesCsv(c, r), "text/csv")}>Download samples (CSV)</button>
        <button type="button" onClick={() => download(`${stem}.json`, JSON.stringify(runExport(c, r), null, 2), "application/json")}>Download run (JSON)</button>
        <button type="button" onClick={() => download(`${stem}.config.json`, JSON.stringify(configExport(c, r), null, 2), "application/json")}>Download configuration</button>
        <label className="ctk-file">Import configuration (JSON)<input type="file" accept="application/json,.json" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} /></label>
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
  const orbits = r.orbits.filter((o) => o.endS - o.startS > r.metrics.periodS - 1e-6);
  const [box, W] = useElementWidth<HTMLElement>(true, 640);
  if (!orbits.length) return null;
  const max = Math.max(0.2, ...orbits.map((o) => Math.abs(o.balanceWh)));
  const H = 140, mid = H / 2, bw = Math.max(0.6, (W - 60) / orbits.length - (orbits.length > 120 ? 0.2 : 2));
  const gap = orbits.length > 120 ? 0.2 : 2;
  return (
    <figure className="ctk-chart" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Energy balance of each complete orbit (generation minus load served)">
        <line x1={50} x2={W - 10} y1={mid} y2={mid} stroke="rgba(148,163,184,0.4)" />
        {orbits.map((o, i) => {
          const h = (Math.abs(o.balanceWh) / max) * (mid - 8);
          return <rect key={o.orbit} x={52 + i * (bw + gap)} y={o.balanceWh >= 0 ? mid - h : mid} width={bw} height={h} fill={o.balanceWh >= 0 ? "#34d399" : "#f87171"} opacity={0.85} />;
        })}
        <text x={4} y={14} className="ctk-axis">+{max.toFixed(2)} Wh</text>
        <text x={4} y={H - 4} className="ctk-axis">−{max.toFixed(2)} Wh</text>
      </svg>
      <figcaption className="ctk-legend"><span><i style={{ background: "#34d399" }} />surplus orbit</span><span><i style={{ background: "#f87171" }} />deficit orbit</span><span>per complete orbit: generation − load served ({orbits.length} orbits)</span></figcaption>
    </figure>
  );
}
