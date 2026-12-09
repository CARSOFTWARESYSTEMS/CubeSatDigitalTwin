"use client";
// Study 23 · Thermal Engineering · "Lumped thermal models and multi-node networks"
//
// When is one temperature enough to describe a spacecraft? The engine's mission run carries ONE
// thermal node for CT-REF-3U (thermal.ts). This study splits it, with thermal-3u.ts, into the six
// faces, the frame and the inside, drives that network with the engine's own orbit, shadow,
// attitude and electrical run, and asks how far apart the nodes drift. The answer is set by the
// joints: the conductance between each face and the frame against the face's own radiation (a Biot
// number). The sum of the node equations is the engine's equation; the slowest of the network's
// natural modes is the engine's own time constant. Every number on the page is computed here.
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { STEFAN_BOLTZMANN as SIGMA, R_EARTH, applyOverrides, orbitalPeriod, scenarioParameters, semiMajorAxis, simulate, sphereViewFactorToEarth, xoshiro128ss, type SimulationResult } from "@cubetwin/core";
import { HardwareStage, THERMAL_GRADIENT_CSS, THERMAL_RANGE_C, temperatureColor, temperatureInk } from "@cubetwin/three";
import {
  BODY_NODES, DEFAULT_BODY, bodyEnvironment, bodyFlows, bodyNetwork, bodyView, capacityShares, faceBiot, plateViewFactorToSphere, runBody, thermalModes,
  type BodyNodeId, type BodyRun, type BodySpec,
} from "../../../core/src/thermal-3u";
import { steadyState } from "../../../core/src/thermal-network";
import { finishById } from "../../../core/src/thermal-optics";
import excerpts from "../generated/excerpts.json";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider } from "../learn/kit";
import { useBoxSize, useInView } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import CrossSection from "./l23/CrossSection";
import OrbitTraces from "./l23/OrbitTraces";
import Modes, { modeWords, tauText } from "./l23/Modes";
import Sweep, { type SweepPoint, type SweepSeries } from "./l23/Sweep";

const BASE = scenarioParameters("nominal");
const A_ORBIT = semiMajorAxis(BASE.orbit.altitude);
const PERIOD = orbitalPeriod(A_ORBIT);
const K = 273.15;
const FACES = ["+X", "-X", "+Y", "-Y", "+Z", "-Z"] as const;
type Face = (typeof FACES)[number];
const SHARES = capacityShares();

const ATTITUDES = [
  { id: "sun-face", label: "One face to the Sun", short: "Sun-facing" },
  { id: "sun-edge", label: "Edge to the Sun (two faces lit)", short: "Edge to Sun" },
  { id: "nadir", label: "One face to Earth (nadir)", short: "Nadir" },
  { id: "tumbling", label: "Tumbling (orientation average)", short: "Tumbling" },
] as const;
type Att = (typeof ATTITUDES)[number]["id"];
const ENDS = [
  { id: "engine", label: "As the engine: solar-cell α and ε", short: "Engine's" },
  { id: "clear-anodise", label: "Clear anodise", short: "Clear anodise" },
  { id: "black-anodise", label: "Black anodise", short: "Black anodise" },
  { id: "white-paint", label: "White paint", short: "White paint" },
  { id: "polished-al", label: "Polished aluminium", short: "Polished Al" },
] as const;
type Ends = (typeof ENDS)[number]["id"];
const SWEEP_G = [0.01, 0.03, 0.1, 0.3, 1, 3, 10, 30, 100, 1000];
const NAME: Record<BodyNodeId, string> = { "+X": "+X face", "-X": "−X face", "+Y": "+Y face", "-Y": "−Y face", "+Z": "+Z end (antenna)", "-Z": "−Z end (payload)", frame: "Rails and frame", inside: "Inside (boards, battery)" };
const id = (n: string) => n.replace("-", "−");
/** °C with a true minus sign and a no-break space (no "−0"). */
const c = (k: number, d = 0) => { const v = (k - K).toFixed(d); return `${Number(v) === 0 ? (0).toFixed(d) : v.replace(/^-/, "−")} °C`; };
const gTxt = (g: number) => (g >= 10 ? g.toFixed(0) : g >= 1 ? g.toFixed(g % 1 ? 1 : 0) : g.toPrecision(g < 0.1 ? 1 : 2));

interface Orbit { i0: number; t: number[]; T: Record<BodyNodeId, number[]>; engine: number[]; eclipse: [number, number][]; spread: number[] }

/** Engine temperature at t (linear between its samples). */
function engineAt(run: SimulationResult, t: number): number {
  const s = run.samples;
  let lo = 0, hi = s.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m]!.t <= t) lo = m; else hi = m; }
  const a = s[lo]!, b = s[hi]!;
  return a.temperatureK + ((b.temperatureK - a.temperatureK) * (t - a.t)) / Math.max(1e-9, b.t - a.t);
}

/** The last orbit of the run: records, the engine's one node at the same times, eclipse, spread. */
function lastOrbit(body: BodyRun, run: SimulationResult): Orbit {
  const tEnd = body.t.at(-1)!, t0 = tEnd - PERIOD;
  const i0 = body.t.findIndex((t) => t >= t0 - 1e-6);
  const t = body.t.slice(i0);
  const T = Object.fromEntries(BODY_NODES.map((n) => [n, body.T[n].slice(i0)])) as Record<BodyNodeId, number[]>;
  const engine = t.map((x) => engineAt(run, x));
  const eclipse: [number, number][] = [];
  let start: number | null = null;
  for (const s of run.samples) {
    if (s.t < t[0]! || s.t > tEnd) continue;
    if (s.shadow && start === null) start = s.t;
    if (!s.shadow && start !== null) { eclipse.push([start, s.t]); start = null; }
  }
  if (start !== null) eclipse.push([start, tEnd]);
  const spread = t.map((_, i) => { const v = BODY_NODES.map((n) => T[n][i]!); return Math.max(...v) - Math.min(...v); });
  return { i0, t, T, engine, eclipse, spread };
}
const orbitSpread = (body: BodyRun, run: SimulationResult) => Math.max(...lastOrbit(body, run).spread);

function verdictOf(ratio: number): { word: string; color: string } {
  if (ratio < 0.1) return { word: "One temperature is enough", color: "#45e0a8" };
  if (ratio < 0.5) return { word: "One temperature is a rough guide", color: "#ffc53d" };
  return { word: "One temperature misleads", color: "#ff5468" };
}

/** CT-REF-3U, every part in its node's colour, stepping through the last orbit (hero and Wonder). */
function NodeStage({ orbit, fixed, play, reduced, webgl, explode, label, insets, autoRotate, homeDistance, hud = true }: {
  orbit: Orbit; fixed: number; play: boolean; reduced: boolean; webgl: boolean; explode: number; label: string; insets: { top: number; bottom: number }; autoRotate: boolean; homeDistance?: number; hud?: boolean;
}) {
  const [k, setK] = useState(fixed);
  useEffect(() => {
    if (!play || reduced) return;
    const h = setInterval(() => setK((x) => (x + 1) % orbit.t.length), 250);
    return () => clearInterval(h);
  }, [play, reduced, orbit.t.length]);
  const i = play && !reduced ? k % orbit.t.length : fixed;
  const colors = useMemo(() => Object.fromEntries(BODY_NODES.map((n) => [n, temperatureColor(orbit.T[n][i]! - K)])) as Record<BodyNodeId, string>, [orbit, i]);
  const hot = FACES.reduce((a, f) => (orbit.T[f][i]! > orbit.T[a][i]! ? f : a), FACES[0] as Face);
  const cold = FACES.reduce((a, f) => (orbit.T[f][i]! < orbit.T[a][i]! ? f : a), FACES[0] as Face);
  const lit = !orbit.eclipse.some(([a, b]) => orbit.t[i]! >= a && orbit.t[i]! < b);
  // a short box (phones) frames the tall 3U from further away
  const [box, size] = useBoxSize<HTMLDivElement>({ w: 720, h: 720 });
  const dist = homeDistance === undefined ? undefined : size.h < 520 ? homeDistance * 1.45 : homeDistance;
  return <div ref={box} className="l23-stage">
    {webgl ? <HardwareStage label={label} className="ct-stage-fill" look="cinematic" nodeColors={colors} explode={explode} homeDistance={dist} reducedMotion={reduced} autoRotate={autoRotate && !reduced} insets={insets} /> : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the cross-section carries the study.</p></div>}
    {hud && <div className="l05-hud l23-hud" aria-live="off">
      <b>{`${((orbit.t[i]! - orbit.t[0]!) / 60).toFixed(0)} min · ${lit ? "sunlit" : "eclipse"}`}</b>
      <span><i style={{ color: temperatureInk(orbit.T[hot][i]! - K) }}>{`${id(hot)} ${c(orbit.T[hot][i]!)}`}</i> · <i style={{ color: temperatureInk(orbit.T[cold][i]! - K) }}>{`${id(cold)} ${c(orbit.T[cold][i]!)}`}</i> · <i style={{ color: temperatureInk(orbit.T.inside[i]! - K) }}>{`inside ${c(orbit.T.inside[i]!)}`}</i></span>
    </div>}
  </div>;
}

export default function L23LumpedNetworks({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [attitude, setAttitude] = useState<Att>("sun-face");
  const [lgJoint, setLgJoint] = useState(Math.log10(DEFAULT_BODY.jointWPerK));
  const [lgStack, setLgStack] = useState(Math.log10(DEFAULT_BODY.stackWPerK));
  const [epsIn, setEpsIn] = useState(DEFAULT_BODY.interiorEpsilon);
  const [earth, setEarth] = useState<BodySpec["earth"]>("faces");
  const [ends, setEnds] = useState<Ends>("engine");
  const [phaseIdx, setPhaseIdx] = useState<number | null>(null);
  const dJoint = useDeferredValue(lgJoint), dStack = useDeferredValue(lgStack), dEps = useDeferredValue(epsIn);

  const params = useMemo(() => applyOverrides(BASE, { operations: { attitude } }), [attitude]);
  const run = useMemo(() => simulate(params), [params]);
  const spec = useMemo<BodySpec>(() => {
    const f = ends === "engine" ? null : finishById(ends);
    return { jointWPerK: 10 ** dJoint, stackWPerK: 10 ** dStack, interiorEpsilon: dEps, earth, optics: f ? { "+Z": { alpha: f.alpha, epsilon: f.epsilon }, "-Z": { alpha: f.alpha, epsilon: f.epsilon } } : undefined };
  }, [dJoint, dStack, dEps, earth, ends]);
  const body = useMemo(() => runBody(params, spec, run, { dtS: 20, recordEveryS: 60 }), [params, spec, run]);
  const orbit = useMemo(() => lastOrbit(body, run), [body, run]);
  const env = useMemo(() => bodyEnvironment(params, spec, run, body.model), [params, spec, run, body.model]);

  // the orbit in numbers
  const stats = useMemo(() => {
    const per = Object.fromEntries(BODY_NODES.map((n) => { const v = orbit.T[n]; return [n, { min: Math.min(...v), max: Math.max(...v), mean: v.reduce((s, x) => s + x, 0) / v.length }]; })) as Record<BodyNodeId, { min: number; max: number; mean: number }>;
    const hot = FACES.reduce((a, f) => (per[f].max > per[a].max ? f : a), FACES[0] as Face);
    const cold = FACES.reduce((a, f) => (per[f].min < per[a].min ? f : a), FACES[0] as Face);
    const spreadMax = Math.max(...orbit.spread), iMax = orbit.spread.indexOf(spreadMax);
    const eng = { min: Math.min(...orbit.engine), max: Math.max(...orbit.engine), mean: orbit.engine.reduce((s, x) => s + x, 0) / orbit.engine.length };
    const swing = eng.max - eng.min;
    const meanNode = orbit.t.map((_, i) => BODY_NODES.reduce((s, n) => s + body.model.capacity[n] * orbit.T[n][i]!, 0) / BASE.thermal.heatCapacity);
    const meanGap = Math.max(...meanNode.map((m, i) => Math.abs(m - orbit.engine[i]!)));
    return { per, hot, cold, spreadMax, iMax, eng, swing, ratio: spreadMax / Math.max(1e-9, swing), meanGap };
  }, [orbit, body.model]);
  const v = verdictOf(stats.ratio);

  // the chosen moment (default: where the nodes are furthest apart)
  const iNow = phaseIdx === null ? stats.iMax : Math.min(orbit.t.length - 1, Math.max(0, Math.round(phaseIdx)));
  const tNow = orbit.t[iNow]!;
  const now = useMemo(() => {
    const T = Object.fromEntries(BODY_NODES.map((n) => [n, orbit.T[n][iNow]!])) as Record<BodyNodeId, number>;
    return { T, heat: env.at(tNow), flows: bodyFlows(body.model, T), view: bodyView(params, run, tNow) };
  }, [orbit, iNow, tNow, env, body.model, params, run]);
  const nowLit = !now.heat.shadow;

  // modes about the orbit-mean temperatures; the engine's one-node time constant at its own mean
  const modes = useMemo(() => thermalModes(body.model, Object.fromEntries(BODY_NODES.map((n) => [n, stats.per[n].mean])) as Record<BodyNodeId, number>), [body.model, stats]);
  const gRadTotal = FACES.reduce((s, f) => s + 4 * SIGMA * body.model.optics[f].epsilon * body.model.areaM2[f] * stats.eng.mean ** 3, 0);
  const oneNodeTau = BASE.thermal.heatCapacity / gRadTotal;
  const biot = faceBiot(body.model, spec, stats.eng.mean);
  const H = A_ORBIT / R_EARTH;
  const Fsphere = sphereViewFactorToEarth(A_ORBIT, R_EARTH), Fnadir = plateViewFactorToSphere(A_ORBIT, 0), Fedge = plateViewFactorToSphere(A_ORBIT, Math.PI / 2);

  // the sweep: one day-long run per joint conductance, a run per tick so the page stays responsive
  const sweepKey = `${attitude}|${dStack}|${dEps}|${earth}|${ends}`;
  const [sweep, setSweep] = useState<{ key: string; set: SweepPoint[]; stiff: SweepPoint[] }>({ key: "", set: [], stiff: [] });
  useEffect(() => {
    let cancelled = false, i = 0;
    const set: SweepPoint[] = [], stiff: SweepPoint[] = [];
    let timer = 0;
    const step = () => {
      if (cancelled) return;
      const g = SWEEP_G[i]!;
      set.push({ g, spreadK: orbitSpread(runBody(params, { ...spec, jointWPerK: g }, run, { dtS: 60, recordEveryS: 60 }), run) });
      stiff.push({ g, spreadK: orbitSpread(runBody(params, { ...spec, jointWPerK: g, stackWPerK: g }, run, { dtS: 60, recordEveryS: 60 }), run) });
      i++;
      if (i < SWEEP_G.length) timer = window.setTimeout(step, 0);
      else setSweep({ key: sweepKey, set, stiff });
    };
    timer = window.setTimeout(step, 400);
    return () => { cancelled = true; window.clearTimeout(timer); };
    // spec's joint is not part of the sweep: the key carries everything else
  }, [sweepKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const sweepPending = sweep.key !== sweepKey;
  const stackTxt = `${gTxt(10 ** dStack)} W/K`;
  const sweepSeries: SweepSeries[] = [
    { id: "set", label: `Stack mounting as set (${stackTxt})`, short: `stack ${stackTxt}`, points: sweep.set },
    { id: "stiff", label: "Stack as stiff as the joints", short: "stack = joints", points: sweep.stiff },
  ];
  const at = (pts: SweepPoint[], g: number) => pts.find((p) => Math.abs(p.g - g) < 1e-9)?.spreadK;

  // live checks: the cheap ones always, the long runs once the Validate stage is on screen
  const valRef = useRef<HTMLDivElement>(null);
  const valVisible = useInView(valRef, "300px");
  const heavyKey = `${sweepKey}|${dJoint}`;
  const [heavy, setHeavy] = useState<{ key: string; stepDiff: number; oneNodeGap: number; oneNodeSpread: number; mc: { lam: number; F: number; mc: number; sigma: number } } | null>(null);
  useEffect(() => {
    if (!valVisible || heavy?.key === heavyKey) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const fine = runBody(params, spec, run, { dtS: 10, recordEveryS: 60 });
      let stepDiff = 0;
      for (const n of BODY_NODES) fine.T[n].forEach((x, i) => { stepDiff = Math.max(stepDiff, Math.abs(x - body.T[n][i]!)); });
      const stiff = runBody(params, { ...spec, jointWPerK: 1e4, stackWPerK: 1e4, earth: "sphere", optics: undefined }, run, { dtS: 20, recordEveryS: 60 });
      let oneNodeGap = 0, oneNodeSpread = 0;
      stiff.t.forEach((t, i) => {
        oneNodeGap = Math.max(oneNodeGap, Math.abs(stiff.meanK[i]! - engineAt(run, t)));
        const vv = BODY_NODES.map((n) => stiff.T[n][i]!);
        oneNodeSpread = Math.max(oneNodeSpread, Math.max(...vv) - Math.min(...vv));
      });
      // the plate factor at the +X face's angle from nadir now, against cosine-weighted rays
      const lam = (now.heat.faces["+X"].nadirDeg * Math.PI) / 180, r = A_ORBIT, n = 100_000, rnd = xoshiro128ss(23);
      const nrm = [Math.sin(lam), 0, -Math.cos(lam)], t1 = [Math.cos(lam), 0, Math.sin(lam)];
      let hit = 0;
      for (let k = 0; k < n; k++) {
        const u = rnd(), w = rnd(), sr = Math.sqrt(u), ph = 2 * Math.PI * w, cz = Math.sqrt(1 - u);
        const d = [sr * Math.cos(ph) * t1[0]! + cz * nrm[0]!, sr * Math.sin(ph), sr * Math.cos(ph) * t1[2]! + cz * nrm[2]!];
        const pd = r * d[2]!;
        if (pd < 0 && r * r - pd * pd < R_EARTH * R_EARTH) hit++;
      }
      const F = plateViewFactorToSphere(r, lam);
      if (!cancelled) setHeavy({ key: heavyKey, stepDiff, oneNodeGap, oneNodeSpread, mc: { lam, F, mc: hit / n, sigma: Math.sqrt(Math.max(F * (1 - F), 1e-6) / n) } });
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [valVisible, heavyKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const heavyNow = heavy?.key === heavyKey ? heavy : null;

  const checks = useMemo(() => {
    const led = body.ledger;
    // orientation average of the plate factor (Simpson on the two smooth pieces)
    const lim = Math.acos(1 / H);
    const simpson = (a: number, b: number, m = 2000) => { const h = (b - a) / m; let s = 0; for (let k = 0; k <= m; k++) { const x = a + k * h; s += (k === 0 || k === m ? 1 : k % 2 ? 4 : 2) * plateViewFactorToSphere(A_ORBIT, x) * Math.sin(x); } return (s * h) / 3; };
    const avg = 0.5 * (simpson(0, lim) + simpson(lim, Math.PI - lim));
    const capSum = BODY_NODES.reduce((s, n) => s + body.model.capacity[n], 0);
    // trace of C⁻¹L at the orbit-mean temperatures against Σ 1/τ
    const Tm = Object.fromEntries(BODY_NODES.map((n) => [n, stats.per[n].mean])) as Record<BodyNodeId, number>;
    let trace = 0;
    for (const l of body.model.net.links) {
      const a = l.a === "space" ? null : (l.a as BodyNodeId), b = l.b === "space" ? null : (l.b as BodyNodeId);
      const g = l.kind === "conduction" ? l.conductanceWPerK : 4 * SIGMA * l.exchangeM2 * (a && b ? (Tm[a] + Tm[b]) / 2 : Tm[(a ?? b)!]) ** 3;
      if (a) trace += g / body.model.capacity[a];
      if (b) trace += g / body.model.capacity[b];
    }
    const invSum = modes.tauS.reduce((s, t) => s + 1 / t, 0);
    // Rayleigh: the slowest mode is never faster than the one-node model at the same temperatures
    const gRadMean = FACES.reduce((s, f) => s + 4 * SIGMA * body.model.optics[f].epsilon * body.model.areaM2[f] * Tm[f] ** 3, 0);
    const rayleigh = BASE.thermal.heatCapacity / gRadMean;
    // steady state for this moment's heat: every node balances
    const q = env.heat(tNow);
    const ss = steadyState(body.model.net, q, 280);
    const T = Object.fromEntries(BODY_NODES.map((n, j) => [n, ss.T[j]!])) as Record<BodyNodeId, number>;
    const fl = bodyFlows(body.model, T);
    const faceRes = Math.max(...FACES.map((f, j) => Math.abs(q[j]! - fl.toSpace[f] - fl.joint[f] - fl.toInside[f])));
    const insideRes = Math.abs(q[BODY_NODES.indexOf("inside")]! + FACES.reduce((s, f) => s + fl.toInside[f], 0) + fl.stack);
    const list = [
      { name: "The heat ledger closes", pass: Math.abs(led.closureJ) < 1e-9 * led.inJ, detail: `over the day: stored − (in − out) = ${led.closureJ.toExponential(1)} J of ${(led.inJ / 1e6).toFixed(2)} MJ in (TR-BDF2, steps cut at the engine's eclipse edges and switching)` },
      { name: "Capacities are the engine's, shared by mass", pass: Math.abs(capSum - BASE.thermal.heatCapacity) < 1e-9, detail: `Σ C = ${capSum.toFixed(6)} J/K, the engine's ${BASE.thermal.heatCapacity} J/K; shares from the registry's ${SHARES.totalG.toFixed(0)} g` },
      { name: "The plate factor averages to the sphere's", pass: Math.abs(avg - Fsphere) < 1e-9, detail: `½∫F(λ) sin λ dλ = ${avg.toFixed(9)} against the engine's sphere factor ${Fsphere.toFixed(9)}` },
      { name: "Every node balances at steady state", pass: ss.residualW < 1e-9 && faceRes < 1e-8 && insideRes < 1e-8, detail: `this moment's heat held fixed: Newton ${ss.iterations} iterations, residual ${ss.residualW.toExponential(1)} W; per-node flow balance ${Math.max(faceRes, insideRes).toExponential(1)} W` },
      { name: "Modes: the slowest is never faster than one node", pass: modes.tauS[0]! >= rayleigh * (1 - 1e-9) && Math.abs(invSum / trace - 1) < 1e-9, detail: `slowest τ ${tauText(modes.tauS[0]!)} ≥ C/Σ4εσAT³ = ${tauText(rayleigh)} at the faces' orbit-mean temperatures (Rayleigh); Σ1/τ = trace(C⁻¹L) to ${Math.abs(invSum / trace - 1).toExponential(1)}` },
    ];
    return list;
  }, [body, H, Fsphere, modes, stats, env, tNow]);
  const heavyChecks = heavyNow ? [
    { name: "Halving the step changes nothing that matters", pass: heavyNow.stepDiff < 0.02, detail: `20 s against 10 s steps over the day: no node moves by more than ${heavyNow.stepDiff.toFixed(4)} K` },
    { name: "Stiff joints give back the engine's one node", pass: heavyNow.oneNodeGap < 0.05 && heavyNow.oneNodeSpread < 0.05, detail: `10⁴ W/K everywhere and the engine's sphere factor: the mean follows the engine's own temperature to ${heavyNow.oneNodeGap.toFixed(4)} K; the nodes stay within ${heavyNow.oneNodeSpread.toFixed(4)} K of each other` },
    { name: "The plate factor against random rays", pass: Math.abs(heavyNow.mc.F - heavyNow.mc.mc) < 5 * heavyNow.mc.sigma, detail: `+X at ${((heavyNow.mc.lam * 180) / Math.PI).toFixed(1)}° from nadir now: closed form ${heavyNow.mc.F.toFixed(4)}, 100 000 cosine-weighted rays ${heavyNow.mc.mc.toFixed(4)} (±${heavyNow.mc.sigma.toFixed(4)})` },
  ] : null;

  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const att = ATTITUDES.find((a) => a.id === attitude)!;
  const attChips = (
    <div className="l21-chips" role="radiogroup" aria-label="Attitude">
      {ATTITUDES.map((a) => <button data-analytics-id="l23lumped-networks-button-1" data-analytics-event="feature_use" key={a.id} type="button" role="radio" aria-checked={attitude === a.id} className="l21-chip" onClick={() => { setAttitude(a.id); setPhaseIdx(null); }}>{a.short}</button>)}
    </div>
  );
  const jointTxt = `${gTxt(spec.jointWPerK)} W/K`;
  const label = `${att.short} · joints ${jointTxt}`;
  const moment = `${((tNow - orbit.t[0]!) / 60).toFixed(0)} min · ${nowLit ? "sunlit" : "eclipse"}`;
  const sectionProps = { T: now.T, faces: now.heat.faces, insideW: now.heat.insideW, flows: now.flows, sun: now.view.sun, nadir: now.view.nadir, shadow: now.view.shadow, statistical: now.view.statistical, dayBelow: now.view.dayBelow, moment, label };
  const tracesProps = { t: orbit.t, T: orbit.T, engine: orbit.engine, eclipse: orbit.eclipse, cursorS: tNow, onScrub: (t: number) => setPhaseIdx(orbit.t.reduce((b, x, k) => (Math.abs(x - t) < Math.abs(orbit.t[b]! - t) ? k : b), 0)), label };
  const longC = body.model.capacity["+X"], frameC = body.model.capacity.frame, insideC = body.model.capacity.inside;
  const gRadLong = 4 * SIGMA * body.model.optics["+X"].epsilon * body.model.areaM2["+X"] * stats.eng.mean ** 3;
  const hotF = stats.hot, coldF = stats.cold;

  const questions: Question[] = useMemo(() => [
    { id: "sum", prompt: "Add up the equations of every node in the network. What happens to the conduction terms between nodes?", options: ["They double", "They cancel in pairs: what one node gives, its neighbour receives", "They become radiation", "They set the mean temperature"], answer: 1,
      explain: <>G(T_a − T_b) leaves a and enters b. The sum keeps only the heat in and the radiation to space: with every node at one temperature, it is the engine&apos;s one-node equation, C dT/dt = Q − εσAT⁴.</> },
    { id: "nadir", prompt: `At ${(BASE.orbit.altitude / 1000).toFixed(0)} km, the face pointing straight down sees Earth with a view factor of about…`, options: [`${Fsphere.toFixed(2)}, like every face of a one-node body`, `${Fnadir.toFixed(2)}`, "1.00", `${Fedge.toFixed(2)}`], answer: 1,
      explain: <>A plate facing nadir sees (R/r)² = {Fnadir.toFixed(3)}; edge-on, {Fedge.toFixed(3)}; facing away, 0. Averaged over all orientations: {Fsphere.toFixed(3)}, the sphere factor the one-node engine gives every square metre.</> },
    { id: "joint", prompt: "The stack mounting stays at 0.3 W/K. Stiffen the joints between the faces and the frame from 1 to 1000 W/K. The largest difference between any two nodes…", options: ["Falls a thousandfold", "Falls, then levels off: the inside, on its weaker links, now sets it", "Grows", "Does not change"], answer: 1,
      explain: <>Each face&apos;s difference from the frame shrinks as 1/G once Bi = 4εσAT³/G is small, but the inside (a large heat capacity on a weak mounting and the cavity&apos;s radiation) still lags the shell. The weakest link sets the spread: the Experiment sweep shows both curves.</> },
    { id: "mode", prompt: "The slowest natural mode of the network is…", options: ["The sunlit face heating up", "Everything warming and cooling together, with the one-node model's time constant", "The inside against the shell", "Faster than an orbit"], answer: 1,
      explain: <>All nodes move together in that mode; its time constant is at least C/Σ4εσAT³ (Rayleigh) and equals it when the joints are stiff. The other modes are the differences, and they fade in minutes.</> },
  ], [Fsphere, Fnadir, Fedge]);

  const nodeRows = BODY_NODES.map((n) => ({ n, C: body.model.capacity[n], g: SHARES.massG[n], ...stats.per[n], now: now.T[n] }));

  return (
    <LessonShell
      info={info}
      duration="45–55 min"
      summary={`The engine gives CT-REF-3U one temperature. Split it into its six faces, its frame and its inside, and in the same moment of a sun-facing orbit the faces can be tens of kelvin apart. Whether one number is enough depends less on the Sun than on the joints between the parts.`}
      objectives={[
        "Build a lumped network: nodes with heat capacities, conduction and radiation links, heat in per node.",
        "Show that summing the node equations gives the one-node model, and what that sum hides.",
        "Compute each face's view of Earth (a flat plate to a sphere) and compare it with the one-node average.",
        "Use the face-to-joint Biot number and the network's natural modes to decide when one temperature is enough.",
        "Check the network against the engine's own temperature, an energy ledger, step halving and random rays.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="CT-REF-3U, every part at its node's temperature" className="l01-hero-fs">
            {heroVisible ? <NodeStage orbit={orbit} fixed={iNow} play reduced={reduced} webgl={webgl} explode={0} label={`CT-REF-3U as eight thermal nodes through the last orbit: ${att.label.toLowerCase()}, joints ${jointTxt}.`} insets={{ top: 0, bottom: 0 }} autoRotate hud={false} /> : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Sun /> One spacecraft, eight temperatures</p>
          {attChips}
          <div className="l10-hero-readouts">
            <div><span>Hottest face</span><b data-metric="l23-hero-hot" data-value={stats.per[hotF].max - K} style={{ color: temperatureInk(stats.per[hotF].max - K) }}>{c(stats.per[hotF].max)}</b></div>
            <div><span>Coldest face</span><b data-metric="l23-hero-cold" data-value={stats.per[coldF].min - K} style={{ color: temperatureInk(stats.per[coldF].min - K) }}>{c(stats.per[coldF].min)}</b></div>
            <div><span>Spread</span><b data-metric="l23-hero-spread" data-value={stats.spreadMax}>{stats.spreadMax.toFixed(0)}&nbsp;K</b></div>
          </div>
          <div className="l22-scale" aria-hidden="true"><i style={{ background: THERMAL_GRADIENT_CSS }} /><span>{THERMAL_RANGE_C[0]} °C</span><span>{THERMAL_RANGE_C[1]} °C</span></div>
          <p className="l01-def">The last orbit of a day-long run, four frames a second. Six faces, the rails and the inside each carry their own temperature; the engine&apos;s one node ranges {c(stats.eng.min)} to {c(stats.eng.max)} over the same orbit. Joints {jointTxt} (an assumption: Observe varies it).</p>
        </div>
      }
      visual={(active) => {
        if (active === "wonder" || active === "research") return (
          <div className="l01-visual"><FullscreenFrame label="CT-REF-3U, every part at its node's temperature" className="l01-fs">
            <NodeStage orbit={orbit} fixed={iNow} play={false} reduced={reduced} webgl={webgl} explode={0.4} homeDistance={1.15} label={`CT-REF-3U exploded, every part at its node's temperature, ${moment}.`} insets={{ top: 0, bottom: 56 }} autoRotate={false} />
          </FullscreenFrame></div>
        );
        if (active === "understand" || active === "derive") return (
          <div className="l01-visual"><FullscreenFrame label="every node through one orbit" className="l01-fs">
            <div className="l13-wrap"><OrbitTraces {...tracesProps} /></div>
          </FullscreenFrame></div>
        );
        if (active === "implement") return (
          <div className="l01-visual"><FullscreenFrame label="the network's natural modes" className="l01-fs">
            <div className="l13-wrap"><Modes tauS={modes.tauS} shapes={modes.shapes} oneNodeS={oneNodeTau} periodS={PERIOD} label={label} /></div>
          </FullscreenFrame></div>
        );
        if (active === "experiment" || active === "validate") return (
          <div className="l01-visual"><FullscreenFrame label="node spread against joint conductance" className="l01-fs">
            <div className="l13-wrap"><Sweep series={sweepSeries} gNow={spec.jointWPerK} spreadNow={stats.spreadMax} swingK={stats.swing} label={`${att.short} · ends ${ENDS.find((e) => e.id === ends)!.short.toLowerCase()}`} pending={sweepPending} /></div>
          </FullscreenFrame></div>
        );
        return (
          <div className="l01-visual"><FullscreenFrame label="the 3U body in cross-section" className="l01-fs">
            <div className="l13-wrap"><CrossSection {...sectionProps} /></div>
          </FullscreenFrame></div>
        );
      }}
      models={["thermal.one-node.l1", "environment.eclipse.cylindrical.l1", "attitude.kinematic.l1"]}
      references={["Rickman2023", "CDS 14.1"]}
      extraReferences={[
        { key: "gilmore", citation: "D. G. Gilmore (ed.), Spacecraft Thermal Control Handbook, Vol. I: Fundamental Technologies, 2nd ed., The Aerospace Press / AIAA, 2002.", supports: "Lumped-node thermal networks for spacecraft, conductive and radiative couplings, bolted-joint conductance and its spread, planetary view factors.", status: "Not yet verified" },
        { key: "incropera", citation: "F. P. Incropera, D. P. DeWitt, T. L. Bergman and A. S. Lavine, Fundamentals of Heat and Mass Transfer, 7th ed., Wiley, 2011, ch. 5 and 13.", supports: "The lumped-capacitance method and the Biot number; radiation exchange in a two-surface enclosure.", status: "Not yet verified" },
        { key: "howell", citation: "J. R. Howell, A Catalog of Radiation Heat Transfer Configuration Factors, 3rd ed., University of Texas at Austin (online), configuration B-33/B-34 family: differential planar element to a sphere.", supports: "The flat-plate-to-sphere view factor in its three cases (whole cap visible, plane cutting the sphere, sphere behind).", status: "Not yet verified" },
        { key: "hager", citation: "W. W. Hager, Applied Numerical Linear Algebra, Prentice Hall, 1988; and G. H. Golub and C. F. Van Loan, Matrix Computations, 4th ed., Johns Hopkins, 2013, §8.5 (Jacobi) and §8.7 (the symmetric-definite problem).", supports: "The generalised symmetric eigenproblem Lv = λCv, its reduction with C^−½, Jacobi rotations and the Rayleigh quotient bound.", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="One number for a whole spacecraft?" lead={`Since Study 1 the engine has carried CT-REF-3U's temperature as one number. Over its last orbit of the day that number runs from ${c(stats.eng.min)} to ${c(stats.eng.max)}. But a spacecraft is not one thing.`}>
        <p className="ct-body">Split the same 3U into its six outer faces, the rails that join them and everything inside, and drive each part with the same orbit, the same sunlight and the same electrical run. {attitude === "tumbling" ? "Tumbling, every face sees the same average sunlight, and" : `${att.label}, the ${id(hotF)} face climbs to ${c(stats.per[hotF].max)} while the ${id(coldF)} face falls to ${c(stats.per[coldF].min)};`} at one moment two parts are {stats.spreadMax.toFixed(0)} K apart. The exploded view shows every part in its node&apos;s colour at that moment. When does the one number tell the truth, and when does it hide this?</p>
      </Stage>

      <Stage id="observe" title="Watch eight nodes through an orbit." lead="The cross-section shows one moment: faces, rails and inside in their colours, the heat crossing the joints and the cavity. Move the moment; change the joints.">
        {attChips}
        <div className="l01-controls">
          <Slider label="Face-to-frame joints" value={lgJoint} min={-2} max={3} step={0.1} onChange={setLgJoint} format={(x) => `${gTxt(10 ** x)} W/K each`} hint="bolted panels: an assumption, not a measurement" />
          <Slider label="Frame to the inside (stack mounting)" value={lgStack} min={-2} max={2} step={0.1} onChange={setLgStack} format={(x) => `${gTxt(10 ** x)} W/K`} />
          <Slider label="Interior emittance (shell and boards)" value={epsIn} min={0.05} max={0.9} step={0.05} onChange={setEpsIn} format={(x) => x.toFixed(2)} />
          <Slider label="Moment in the last orbit" value={iNow} min={0} max={orbit.t.length - 1} step={1} onChange={(x) => setPhaseIdx(x)} format={(x) => `${((orbit.t[Math.round(x)]! - orbit.t[0]!) / 60).toFixed(0)} min`} />
        </div>
        <div className="l21-chips" role="radiogroup" aria-label="How the faces see Earth">
          <button data-analytics-id="l23lumped-networks-button-2" data-analytics-event="feature_use" type="button" role="radio" className="l21-chip" aria-checked={earth === "faces"} onClick={() => setEarth("faces")}>Earth face by face</button>
          <button data-analytics-id="l23lumped-networks-button-3" data-analytics-event="feature_use" type="button" role="radio" className="l21-chip" aria-checked={earth === "sphere"} onClick={() => setEarth("sphere")}>Earth as the engine sees it</button>
        </div>
        <p className="l21-verdict-line" style={{ ["--v" as string]: v.color }} data-metric="l23-verdict" data-value={v.word}><i aria-hidden="true" />{v.word}: {stats.spreadMax.toFixed(1)} K between nodes<span>against the one node&apos;s own swing of {stats.swing.toFixed(1)} K over the orbit (ratio {stats.ratio.toFixed(2)}; under 0.1 enough, over 0.5 misleading: a teaching criterion)</span></p>
        <div className="l14-readouts">
          <Readout label={`Hottest face (${id(hotF)}), orbit max`} value={stats.per[hotF].max - K} unit="°C" d={1} tone="solar" m="l23-hot" />
          <Readout label={`Coldest face (${id(coldF)}), orbit min`} value={stats.per[coldF].min - K} unit="°C" d={1} tone="data" m="l23-cold" />
          <Readout label="Inside, orbit range" value={stats.per.inside.max - stats.per.inside.min} unit="K" d={1} tone="power" m="l23-inside-swing" />
          <Readout label="Engine one node, orbit range" value={stats.swing} unit="K" d={1} tone="eclipse" m="l23-engine-swing" />
        </div>
        <div className="ct-table-wrap">
          <table className="ct-table l23-nodes">
            <caption className="ct-sr">Every node of the network over the last orbit, and at the chosen moment</caption>
            <thead><tr><th scope="col">Node</th><th scope="col">Mass</th><th scope="col">C</th><th scope="col">Min</th><th scope="col">Mean</th><th scope="col">Max</th><th scope="col">Now</th></tr></thead>
            <tbody>
              {nodeRows.map((r) => <tr key={r.n}>
                <th scope="row"><i className="l23-sw-chip" style={{ background: temperatureColor(r.now - K) }} aria-hidden="true" />{NAME[r.n]}</th>
                <td className="num">{r.g.toFixed(0)}&nbsp;g</td><td className="num">{r.C.toFixed(0)}&nbsp;J/K</td>
                <td className="num">{c(r.min, 1)}</td><td className="num">{c(r.mean, 1)}</td><td className="num">{c(r.max, 1)}</td>
                <td className="num" style={{ color: temperatureInk(r.now - K) }}>{c(r.now, 1)}</td>
              </tr>)}
              <tr className="l23-eng"><th scope="row">Engine, one node</th><td className="num">{SHARES.totalG.toFixed(0)}&nbsp;g</td><td className="num">{BASE.thermal.heatCapacity}&nbsp;J/K</td><td className="num">{c(stats.eng.min, 1)}</td><td className="num">{c(stats.eng.mean, 1)}</td><td className="num">{c(stats.eng.max, 1)}</td><td className="num">{c(engineAt(run, tNow), 1)}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="ct-small">Heat capacities: the engine&apos;s {BASE.thermal.heatCapacity} J/K shared in proportion to the hardware registry&apos;s masses (one specific heat for every material: stated). Point at the orbit chart in Understand to move the moment.</p>
        <Note kind="assumption" title="What is assumed">The joints (face to frame), the stack mounting and the interior emittance are assumptions with ranges, not measurements of CT-REF-3U. Everything else comes from the engine: the orbit, the eclipse edges it located, the attitude, each face&apos;s cells and their electrical output, the electronics&apos; dissipation and the battery&apos;s heat.</Note>
      </Stage>

      <Stage id="understand" title="Nodes, links and what one number hides." lead="Six ideas.">
        <Ideas items={[
          { key: "node", title: "A node is a lump", body: <p>A node is a piece of hardware assumed to be at one temperature, with a heat capacity C = m c. The engine uses one node for the whole spacecraft (C = {BASE.thermal.heatCapacity} J/K, the CubeSat mass limit at 900 J/(kg K)). Here there are eight: each long face {longC.toFixed(0)} J/K, the ends {body.model.capacity["+Z"].toFixed(0)} and {body.model.capacity["-Z"].toFixed(0)}, the rails {frameC.toFixed(0)}, the inside {insideC.toFixed(0)}.</p> },
          { key: "links", title: "Links carry heat", body: <p>A conduction link carries G (T_a − T_b): the bolted joint between a face and the frame ({jointTxt}), the stack mounting ({gTxt(spec.stackWPerK)} W/K). A radiation link carries σR(T_a⁴ − T_b⁴): each face to deep space, and the inside to the inner side of the faces (R = {(body.model.interiorExchangeM2 * 1e4).toFixed(0)} cm² over the cavity at ε {spec.interiorEpsilon.toFixed(2)}).</p> },
          { key: "faces", title: "Each face sees its own world", body: <p>A face absorbs the sunlight that falls on it, not a quarter of the total; and it sees Earth by its own angle: a face pointing straight down sees (R/r)² = {Fnadir.toFixed(3)} of its sky as Earth, edge-on {Fedge.toFixed(3)}, facing away none. A one-node body applies the average, {Fsphere.toFixed(3)}, to every square metre.</p> },
          { key: "biot", title: "The joint decides", body: <p>A face loses heat two ways: radiating to space, about 4εσAT³ = {gRadLong.toFixed(3)} W/K for a long face here, and through its joint, {jointTxt}. Their ratio is a Biot number: Bi = {biot["+X"].toFixed(biot["+X"] < 0.1 ? 3 : 2)}. When it is small, the joint carries the face&apos;s heat to the frame and the face stays near the frame: that difference shrinks as 1/G, until another weak link (the inside&apos;s mounting, {gTxt(spec.stackWPerK)} W/K) is all that is left.</p> },
          { key: "modes", title: "Fast differences, slow whole", body: <p>The network has eight natural modes. The slowest, {tauText(modes.tauS[0]!)}, is everything warming and cooling together: the one-node model&apos;s time constant ({tauText(oneNodeTau)}). The next is {tauText(modes.tauS[1]!)} ({modeWords(modes.shapes[1]!)}); the fastest {tauText(modes.tauS.at(-1)!)}. The differences between nodes settle much faster than an orbit when the joints are good.</p> },
          { key: "sum", title: "The sum is the engine", body: <p>Add every node&apos;s equation: what one node conducts, its neighbour receives, so the links cancel. What is left is the heat in and the radiation to space: the engine&apos;s own equation, if every node had one temperature. Over this orbit the capacity-weighted mean stays within {stats.meanGap.toFixed(1)} K of the engine{earth === "faces" ? " (the faces see Earth by their own angles, the engine by the average)" : ""}.</p> },
        ]} />
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">A spacecraft is made of parts that can each be warm or cold. If they are bolted together well, heat flows quickly between them and one temperature describes them all. If the joints are poor, the side in the Sun gets hot while the shaded side gets cold, and a single number hides that.</p></OnlyAt>
      </Stage>

      <Stage id="derive" title="From eight equations to one." lead="Five steps, with this network's numbers.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "\\begin{aligned} C_i \\frac{dT_i}{dt} = {} & Q_i - \\sum_j G_{ij}\\,(T_i - T_j) \\\\ & - \\sum_j R_{ij}\\,\\sigma\\,(T_i^4 - T_j^4) \\\\ & - \\varepsilon_i \\sigma A_i T_i^4 \\end{aligned}", say: <>One equation per node: heat in, conduction to neighbours, radiation to neighbours, radiation to space. For the {id(hotF)} face now: Q = {(now.heat.faces[hotF].solarW + now.heat.faces[hotF].albedoW + now.heat.faces[hotF].infraredW - now.heat.faces[hotF].electricalW).toFixed(2)} W in, {now.flows.toSpace[hotF].toFixed(2)} W to space, {now.flows.joint[hotF].toFixed(2)} W into the frame, {now.flows.toInside[hotF].toFixed(2)} W to the inside.</> },
            { tex: "\\begin{gathered} \\sum_i C_i \\frac{dT_i}{dt} = \\sum_i Q_i - \\sum_{k} \\varepsilon_k \\sigma A_k T_k^4 \\\\ T_i = T: \\quad C\\,\\frac{dT}{dt} = Q - \\varepsilon \\sigma A\\,T^4 \\end{gathered}", say: <>The links cancel in pairs. With every node at one temperature this is the engine&apos;s one-node model, C = Σ C_i = {BASE.thermal.heatCapacity} J/K, A = {(FACES.reduce((s, f) => s + body.model.areaM2[f], 0) * 1e4).toFixed(0)} cm².</> },
            { tex: "\\begin{gathered} F(\\lambda) = \\frac{\\cos\\lambda}{H^2}, \\quad \\lambda \\le \\arccos\\frac{1}{H} \\\\ \\frac{1}{2}\\int_0^{\\pi} F(\\lambda)\\,\\sin\\lambda\\,d\\lambda = \\frac{1 - \\sqrt{1 - 1/H^2}}{2} \\end{gathered}", say: <>A flat face at angle λ from nadir, H = r/R = {H.toFixed(4)}. Nadir: {Fnadir.toFixed(4)}; edge-on (the plane cuts Earth: a longer formula, in the code): {Fedge.toFixed(4)}; averaged over all orientations, the sphere&apos;s {Fsphere.toFixed(4)}.</> },
            { tex: "\\begin{gathered} \\mathrm{Bi} = \\frac{4\\varepsilon\\sigma A T^3}{G_{joint}} \\\\ T - T_{frame} \\approx \\frac{Q - \\varepsilon\\sigma A\\,T_{frame}^4}{G_{joint}\\,(1 + \\mathrm{Bi})} \\end{gathered}", say: <>Linearising a face&apos;s radiation about the frame&apos;s temperature. A long face here: Bi = {biot["+X"].toFixed(3)}; the ends {biot["+Z"].toFixed(3)}. Ten times the joint, about a tenth of the difference.</> },
            { tex: "\\begin{gathered} C\\,\\frac{d\\,\\delta T}{dt} = -L\\,\\delta T \\\\ L\\,v = \\lambda\\,C\\,v, \\quad \\tau = 1/\\lambda \\end{gathered}", say: <>Small departures from the orbit-mean temperatures decay in eight modes. Here: {modes.tauS.map((t) => tauText(t)).join(", ")}.</> },
          ]} />
          <AtLevel min="research">
            <Derivation label="Why the slowest mode is the one-node model" steps={[
              { tex: "\\begin{gathered} \\lambda_{min} = \\min_{v} \\frac{v^{T} L\\, v}{v^{T} C\\, v} \\le \\frac{\\mathbf{1}^{T} L\\,\\mathbf{1}}{\\mathbf{1}^{T} C\\,\\mathbf{1}} = \\frac{\\sum_k 4\\varepsilon_k\\sigma A_k T_k^3}{C} \\\\ \\tau_{slow} \\ge \\tau_{one\\ node} \\end{gathered}", say: <>The Rayleigh quotient with v = 1 (every node moving together): conduction drops out of 1ᵀL1, only radiation to space is left. Here τ_slow = {tauText(modes.tauS[0]!)} against {tauText(oneNodeTau)} at the engine&apos;s mean temperature; with stiff joints the two are equal (Validate).</> },
            ]} />
          </AtLevel>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">Each part keeps its own heat account: what comes in, what it passes to its neighbours, what it glows away. Add all the accounts and the passing between neighbours cancels: you are left with the spacecraft&apos;s single account, the one-temperature model.</p></OnlyAt>
      </Stage>

      <Stage id="implement" title="The network, in code." lead="A new engine module drives the Study 22 solver with the engine's own run.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts["body-network"].ts} extra={[
            { label: "Faces' heat", lang: "TypeScript", excerpt: excerpts["face-environment"].ts },
            { label: "View factor", lang: "TypeScript", excerpt: excerpts["plate-view-factor"].ts },
            { label: "Capacities", lang: "TypeScript", excerpt: excerpts["capacity-shares"].ts },
            { label: "Run", lang: "TypeScript", excerpt: excerpts["body-run"].ts },
            { label: "Modes", lang: "TypeScript", excerpt: excerpts["thermal-modes"].ts },
            { label: "Solver", lang: "TypeScript", excerpt: excerpts["network-run"].ts },
            { label: "Engine L1", lang: "TypeScript", excerpt: excerpts.thermal.ts },
          ]} />
          <div className="ct-table-wrap">
            <table className="ct-table l23-modes">
              <caption className="ct-sr">The network&apos;s natural modes at the orbit-mean temperatures</caption>
              <thead><tr><th scope="col">Mode</th><th scope="col">τ</th><th scope="col">What moves</th></tr></thead>
              <tbody>{modes.tauS.map((t, i) => <tr key={i}><td className="num">{i + 1}</td><td className="num">{tauText(t)}</td><td>{modeWords(modes.shapes[i]!)}</td></tr>)}</tbody>
            </table>
          </div>
          <Note kind="honest" title="What is new and how it is checked"><span className="ct-mono">thermal-3u.ts</span>: the flat-plate view factor to a sphere, the capacity shares, the network, each face&apos;s heat from the engine&apos;s run, the run itself and the modes. <span className="ct-mono">thermal-3u.test.ts</span> (9) checks the view factor against 200 000 random rays and its orientation average against the sphere factor, the capacities against the engine&apos;s, the nadir face&apos;s Earth, the one-node limit against the engine&apos;s own temperature, the ledger and step halving, steps cut only at jumps against steps on every engine sub-step, the flows&apos; balance and the modes. The solver (Study 22) gained one feature: steps that end exactly on the inputs&apos; jumps, which keeps TR-BDF2 second-order (a new test shows the difference). The mission run keeps its one node.</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">The code lists the parts, how strongly each is joined to the others, and how much heat each receives at every moment of the engine&apos;s orbit. Then it steps all their temperatures forward together, checking that no energy is created or lost.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="How good must the joints be?" lead="Each point on the chart is a full day of the network with a different joint; everything else as you set it.">
        {attChips}
        <div className="l01-controls">
          <Slider label="Face-to-frame joints" value={lgJoint} min={-2} max={3} step={0.1} onChange={setLgJoint} format={(x) => `${gTxt(10 ** x)} W/K each`} />
          <label className="ct-field"><span className="ct-field-head">End plates (±Z) finish</span>
            <select data-analytics-id="l23lumped-networks-select-1" data-analytics-event="parameter_change" className="ct-select" value={ends} onChange={(e) => setEnds(e.target.value as Ends)}>{ENDS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
          </label>
        </div>
        <div className="l21-chips" role="group" aria-label="Joint presets">
          {[{ g: 0.1, t: "Loose (0.1 W/K)" }, { g: 1, t: "Bolted (1 W/K)" }, { g: 10, t: "With filler (10 W/K)" }, { g: 1000, t: "Nearly rigid (1000 W/K)" }].map((p) => <button data-analytics-id="l23lumped-networks-button-4" data-analytics-event="feature_use" key={p.g} type="button" className="l21-chip" aria-pressed={Math.abs(spec.jointWPerK - p.g) < 1e-9} onClick={() => setLgJoint(Math.log10(p.g))}>{p.t}</button>)}
        </div>
        <p className="l21-verdict-line" style={{ ["--v" as string]: v.color }}><i aria-hidden="true" />{v.word}: {stats.spreadMax.toFixed(1)} K<span>{`joints ${jointTxt}; ends ${ENDS.find((e) => e.id === ends)!.short.toLowerCase()}; +Z ${c(stats.per["+Z"].min)} to ${c(stats.per["+Z"].max)}`}</span></p>
        {sweep.set.length > 0 && <p className="ct-body">{(() => {
          const a = at(sweep.set, 1), b = at(sweep.set, 10), c1 = at(sweep.stiff, 1), d = at(sweep.stiff, 10), top = at(sweep.set, 1000);
          return a !== undefined && b !== undefined && c1 !== undefined && d !== undefined && top !== undefined
            ? <>From 1 to 10 W/K the spread falls from {a.toFixed(1)} K to {b.toFixed(1)} K, and then stops falling: at 1000 W/K it is still {top.toFixed(1)} K. The faces have closed up on the frame; what is left is the inside, {insideC.toFixed(0)} J/K hung on {stackTxt} of mounting and the cavity&apos;s radiation. Stiffen the stack with the joints and the spread keeps falling ({c1.toFixed(1)} K → {d.toFixed(1)} K): the weakest link sets the spread.</>
            : null;
        })()}</p>}
        <details className="ctk-chart-table">
          <summary data-analytics-id="l23lumped-networks-summary-1" data-analytics-event="feature_open">The sweep as a table</summary>
          <div className="ct-table-wrap">
            <table className="ct-table l23-sweep">
              <caption className="ct-sr">Largest node-to-node difference over the last orbit for each joint conductance</caption>
              <thead><tr><th scope="col">Joint, W/K</th><th scope="col">{`Spread, stack ${stackTxt}`}</th><th scope="col">Spread, stack = joints</th></tr></thead>
              <tbody>{SWEEP_G.map((g) => { const a = at(sweep.set, g), b = at(sweep.stiff, g); return <tr key={g}><td className="num">{gTxt(g)}</td><td className="num">{a === undefined ? "…" : `${a.toFixed(a < 1 ? 2 : 1)} K`}</td><td className="num">{b === undefined ? "…" : `${b.toFixed(b < 1 ? 2 : 1)} K`}</td></tr>; })}</tbody>
            </table>
          </div>
        </details>
        <LineChart title="Every node through the last orbit" xLabel="minutes into the orbit" xUnit="min" yLabel="temperature" yUnit="°C" fluid table
          bands={orbit.eclipse.map(([a, b]) => ({ from: (a - orbit.t[0]!) / 60, to: (b - orbit.t[0]!) / 60 }))}
          series={[
            { id: "hot", label: `${id(hotF)} (hottest face)`, color: "#ffc53d", points: orbit.t.map((t, i) => ({ x: (t - orbit.t[0]!) / 60, y: orbit.T[hotF][i]! - K })) },
            ...(coldF !== hotF ? [{ id: "cold", label: `${id(coldF)} (coldest face)`, color: "#7cc8ff", points: orbit.t.map((t, i) => ({ x: (t - orbit.t[0]!) / 60, y: orbit.T[coldF][i]! - K })) }] : []),
            { id: "inside", label: "inside", color: "#e6e9ee", points: orbit.t.map((t, i) => ({ x: (t - orbit.t[0]!) / 60, y: orbit.T.inside[i]! - K })) },
            { id: "engine", label: "engine, one node", color: "#8a919c", dash: "6 4", points: orbit.t.map((t, i) => ({ x: (t - orbit.t[0]!) / 60, y: orbit.engine[i]! - K })) },
          ]} />
        <p className="ct-small">Try: loose joints (the faces part ways; the inside barely moves), nearly rigid (every line on the engine&apos;s), polished-aluminium ends (ε 0.05: they hardly radiate and follow the frame), the nadir attitude (the face toward Earth runs warm in eclipse from Earth&apos;s infrared).</p>
        <div className="ct-grid-2">
          <Launch href="/research/radiation-conduction-optical-properties" title="Study 22: radiation and finishes" kind="lesson">The finishes, the solver and the panel through its thickness.</Launch>
          <Launch href={links.hardware} title="Hardware explorer" kind="hardware">The panels, rails, end plates and boards whose masses set the capacities.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the network." lead="Run live on the network you set. The long runs start when this stage is on screen.">
        <div ref={valRef} className="l14-checks">
          {checks.map((x) => <div key={x.name} className={`ctk-check l14-check ${x.pass ? "pass" : "fail"}`}><span className={`ct-chip ${x.pass ? "nominal" : "fault"}`}><i />{x.pass ? "Pass" : "Fail"}</span><span><b>{x.name}</b><small>{x.detail}</small></span><span /></div>)}
          {heavyChecks ? heavyChecks.map((x) => <div key={x.name} className={`ctk-check l14-check ${x.pass ? "pass" : "fail"}`}><span className={`ct-chip ${x.pass ? "nominal" : "fault"}`}><i />{x.pass ? "Pass" : "Fail"}</span><span><b>{x.name}</b><small>{x.detail}</small></span><span /></div>)
            : <div className="ctk-check l14-check"><span className="ct-chip data"><i />Running</span><span><b>Step halving, the one-node limit, random rays</b><small>two more day-long runs and 100 000 rays</small></span><span /></div>}
        </div>
        <Note kind="limitation">Eight nodes: each face, the frame and the inside are isothermal (a real panel is warmer at its centre than at its bolts). The joint and mounting conductances and the interior emittance are assumptions, not measurements; contact conductance in vacuum varies several-fold with torque and flatness. Heat capacities share the engine&apos;s 3600 J/K by mass, with one specific heat. Earth is a uniform infrared emitter and albedo follows the engine&apos;s approximation; faces do not see each other (a convex box) and nothing outside is shaded. The battery is inside the inside node: its own temperature, and its effect on its capacity and resistance, are Study 24.</Note>
      </Stage>

      <Stage id="research" title="Beyond eight nodes." lead="Open questions.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Measure the joint</h3><p>Contact conductance in vacuum depends on bolt torque, surface flatness and any filler. A thermal-vacuum test of one panel and its rail would replace the assumed {jointTxt} with a number and a range.</p><span className="ct-chip warning">Data needed (thermal-vacuum test)</span></li>
          <li><h3 className="ct-h3">How many nodes are enough?</h3><p>Split each face into a grid and the inside into boards and battery. When does the hottest temperature stop changing? That is a convergence study, as for a time step.</p><span className="ct-chip warning">Model change (finer network)</span></li>
          <li><h3 className="ct-h3">The battery&apos;s own temperature</h3><p>Over this orbit the inside node runs {c(stats.per.inside.min)} to {c(stats.per.inside.max)}. Lithium-ion cells should not be charged below about 0 °C. With its own node and its own heat, how cold does the battery get in a long eclipse?</p><span className="ct-chip data">thermal-3u.ts → Study 24</span></li>
          <li><h3 className="ct-h3">Correlate with flight data</h3><p>Flight telemetry gives a few temperatures per spacecraft. Fit the joint conductances to them: which are identifiable from a sensor on the +X face and one on the battery?</p><span className="ct-chip warning">Data needed (flight telemetry)</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}
