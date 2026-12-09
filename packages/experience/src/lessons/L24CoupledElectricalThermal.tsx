"use client";
// Study 24 · Thermal Engineering · "Coupled electrical and thermal behaviour"
//
// How do power and temperature push on each other in orbit? The engine (simulate.ts) and the body
// network of Study 23, with the battery pack split out as its own node (thermal-coupled.ts), are
// stepped together. Three loops can be closed one by one: the cells follow their face's temperature,
// the heater's thermostat reads the battery instead of the engine's one node, and the battery's
// resistance follows its temperature. With every loop open the engine runs exactly as it does alone
// (checked bit for bit). Every number on the page is computed here, in Web Workers.
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AZUR_3G30_BOL, STEFAN_BOLTZMANN as SIGMA, massProperties, type AttitudeMode } from "@cubetwin/core";
import { HardwareStage, THERMAL_GRADIENT_CSS, THERMAL_RANGE_C, temperatureColor, temperatureInk } from "@cubetwin/three";
import { resistanceFactor, REFERENCE_AGEING, T_REF_C } from "../../../core/src/battery-ageing";
import { DEFAULT_BODY, bodyNetwork } from "../../../core/src/thermal-3u";
import { COUPLED_NODES, PACK_RESISTANCE_OHM, packExtraOhm, pvTemperatureFactor, type CoupledNodeId } from "../../../core/src/thermal-coupled";
import excerpts from "../generated/excerpts.json";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider } from "../learn/kit";
import { useBoxSize, useInView } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import { ALL_CLOSED, ALL_OPEN, BASE, HYSTERESIS_K, jobKey, submit, type HalvingResult, type IdentityResult, type Job, type Loops, type Setup, type Summary } from "./l24/coupled";
import LoopMap, { type BoxId, type BoxText } from "./l24/LoopMap";
import DayTraces from "./l24/DayTraces";
import Handshake from "./l24/Handshake";
import SetPointTrade, { type TradePoint, type TradeSeries } from "./l24/SetPointTrade";

const K = 273.15;
const ATTITUDES = [
  { id: "nadir", label: "One face to Earth (nadir)", short: "Nadir" },
  { id: "sun-face", label: "One face to the Sun", short: "Sun-facing" },
  { id: "sun-edge", label: "Edge to the Sun (two faces lit)", short: "Edge to Sun" },
  { id: "tumbling", label: "Tumbling (orientation average)", short: "Tumbling" },
] as const satisfies readonly { id: AttitudeMode; label: string; short: string }[];
type Att = (typeof ATTITUDES)[number]["id"];
const LOOPS: { id: keyof Loops; tag: string; name: string; short: string; what: string }[] = [
  { id: "pvTemperature", tag: "R1", name: "Cells follow their temperature", short: "cells", what: "each face's cells give the single-diode model's output at that face's temperature" },
  { id: "heaterOnBattery", tag: "B1", name: "Thermostat on the battery", short: "heater", what: "the heater's thermostat reads the battery node, not the engine's one node" },
  { id: "batteryResistance", tag: "B2", name: "Resistance follows temperature", short: "battery", what: "the pack's series resistance follows its temperature; the extra I²ΔR heats it" },
];
const SET_POINTS = [-10, -5, 0, 5, 10, 15];
const SAFE_SOC = BASE.operations.safeEntrySoc;
/** °C with a true minus sign and a no-break space (no "−0"). */
const c = (k: number, d = 0) => { const v = (k - K).toFixed(d); return `${Number(v) === 0 ? (0).toFixed(d) : v.replace(/^-/, "−")} °C`; };
const cc = (v: number, d = 0) => c(v + K, d);
const signed = (v: number, d = 1) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(d)}`;
/** A number with a true minus sign (also in an exponent). */
const m = (v: number, d = 2) => v.toFixed(d).replace(/-/g, "−");
const ex = (v: number) => v.toExponential(1).replace(/-/g, "−");
const kJ = (j: number) => `${(j / 1000).toFixed(1)} kJ`;
const hrs = (s: number) => `${(s / 3600).toFixed(1)} h`;
const round3 = (x: number) => Number(x.toPrecision(3));
const gTxt = (g: number) => (g >= 1 ? g.toFixed(g % 1 ? 1 : 0) : g.toPrecision(2).replace(/0+$/, ""));

/** A job's result; the last one stays on screen while the next is computed. */
function useJob<T>(job: Job | null): { data: T | null; pending: boolean } {
  const key = job ? jobKey(job) : "";
  const [st, setSt] = useState<{ key: string; data: T | null }>({ key: "", data: null });
  useEffect(() => {
    if (!job) return;
    let live = true;
    submit(job).then((r) => { if (live) setSt({ key, data: r as T }); }, () => {});
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data: st.data, pending: st.key !== key };
}

/** Index of the record nearest t. */
const nearest = (t: readonly number[], x: number) => { let lo = 0, hi = t.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m]! <= x) lo = m; else hi = m; } return Math.abs(t[hi]! - x) < Math.abs(t[lo]! - x) ? hi : lo; };

/** CT-REF-3U, every part in its node's colour (the battery pack its own), stepping through the last orbit. */
function CoupledStage({ s, fixed, play, reduced, webgl, explode, label, insets, autoRotate, homeDistance, hud = true, xray = true }: {
  s: Summary; fixed: number; play: boolean; reduced: boolean; webgl: boolean; explode: number; label: string; insets: { top: number; bottom: number }; autoRotate: boolean; homeDistance?: number; hud?: boolean; xray?: boolean;
}) {
  const i0 = useMemo(() => s.t.findIndex((t) => t >= s.t.at(-1)! - s.metrics.periodS - 1e-6), [s]);
  const n = s.t.length - i0;
  const [k, setK] = useState(0);
  useEffect(() => {
    if (!play || reduced) return;
    const h = setInterval(() => setK((x) => (x + 1) % n), 250);
    return () => clearInterval(h);
  }, [play, reduced, n]);
  const i = play && !reduced ? i0 + (k % n) : fixed;
  const colors = useMemo(() => Object.fromEntries(COUPLED_NODES.map((nd) => [nd, temperatureColor(s.T[nd][i]! - K)])) as Record<CoupledNodeId, string>, [s, i]);
  const lit = !s.shadow.some(([a, b]) => s.t[i]! >= a && s.t[i]! < b);
  const [box, size] = useBoxSize<HTMLDivElement>({ w: 720, h: 720 });
  // a short box (phones) frames from further away; the x-ray view frames the pack, so less so
  const dist = homeDistance === undefined ? undefined : size.h < 520 ? homeDistance * (xray ? 1.15 : 1.45) : homeDistance;
  const h = s.t[i]! / 3600;
  return <div ref={box} className="l23-stage">
    {webgl ? <HardwareStage label={label} className="ct-stage-fill" look="cinematic" nodeColors={colors} nodeXray={xray} explode={explode} homeDistance={dist} reducedMotion={reduced} autoRotate={autoRotate && !reduced} insets={insets} /> : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the diagrams carry the study.</p></div>}
    {hud && <div className="l05-hud l23-hud" aria-live="off">
      <b>{`${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, "0")} min · ${lit ? "sunlit" : "eclipse"}`}</b>
      <span><i style={{ color: temperatureInk(s.T.battery[i]! - K) }}>{`battery ${c(s.T.battery[i]!, 1)}`}</i> · {`heater ${s.heaterW[i]! > 0 ? "on" : "off"}`} · {`charge ${s.soc[i]!.toFixed(2)}`}</span>
    </div>}
  </div>;
}

export default function L24CoupledElectricalThermal({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [attitude, setAttitude] = useState<Att>("nadir");
  const [loops, setLoops] = useState<Loops>(ALL_CLOSED);
  const [setC, setSetC] = useState(BASE.thermal.heaterOnBelow);
  const [heaterW, setHeaterW] = useState(BASE.thermal.heaterPower);
  const [lgMount, setLgMount] = useState(Math.log10(0.2));
  const [cursor, setCursor] = useState<number | null>(null);
  const [win, setWin] = useState<"day" | "orbit">("day");
  const dSet = useDeferredValue(setC), dHeater = useDeferredValue(heaterW), dMount = useDeferredValue(lgMount);

  const setup: Setup = useMemo(() => ({ attitude, setC: dSet, heaterW: dHeater, mountWPerK: round3(10 ** dMount), loops }), [attitude, dSet, dHeater, dMount, loops]);
  const openSetup: Setup = useMemo(() => ({ ...setup, loops: ALL_OPEN }), [setup]);
  const same = !loops.pvTemperature && !loops.heaterOnBattery && !loops.batteryResistance;
  const main = useJob<Summary>({ kind: "run", setup });
  const ref0 = useJob<Summary>({ kind: "run", setup: openSetup });
  const a = main.data, b = ref0.data;
  // each loop alone, and all three (for the table); after the two runs on screen
  const ready = !!a && !!b;
  const single = (l: Partial<Loops>): Job | null => (ready ? { kind: "run", setup: { ...setup, loops: { ...ALL_OPEN, ...l } } } : null);
  const only = {
    pvTemperature: useJob<Summary>(single({ pvTemperature: true })),
    heaterOnBattery: useJob<Summary>(single({ heaterOnBattery: true })),
    batteryResistance: useJob<Summary>(single({ batteryResistance: true })),
    all: useJob<Summary>(single(ALL_CLOSED)),
  };

  // the set-point sweep: both thermostats, the other two loops as set
  const sweepJobs = useMemo(() => SET_POINTS.flatMap((sp) => [true, false].map((onBat) => ({ kind: "run", setup: { ...setup, setC: sp, loops: { ...loops, heaterOnBattery: onBat } } }) as Job)), [setup, loops]);
  const sweepKey = sweepJobs.map(jobKey).join("/");
  const [sweep, setSweep] = useState<{ key: string; battery: TradePoint[]; node: TradePoint[] }>({ key: "", battery: [], node: [] });
  useEffect(() => {
    if (!ready) return;
    let live = true;
    const t = window.setTimeout(() => {
      Promise.all(sweepJobs.map((j) => submit<Summary>(j))).then((rs) => {
        if (!live) return;
        const pt = (r: Summary, sp: number): TradePoint => ({ setC: sp, heaterKJ: r.energy.heaterJ / 1000, minC: r.battery.min - K, safeH: r.metrics.timeInSafeS / 3600 });
        setSweep({ key: sweepKey, battery: SET_POINTS.map((sp, i) => pt(rs[2 * i]!, sp)), node: SET_POINTS.map((sp, i) => pt(rs[2 * i + 1]!, sp)) });
      }, () => {});
    }, 600);
    return () => { live = false; window.clearTimeout(t); };
  }, [sweepKey, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const sweepPending = sweep.key !== sweepKey;


  // the body's face optics and areas (for the cells' loop gain)
  const body = useMemo(() => bodyNetwork(BASE, DEFAULT_BODY), []);
  const att = ATTITUDES.find((x) => x.id === attitude)!;
  const offC = setup.setC + HYSTERESIS_K;
  const label = `${att.short} · heater ${gTxt(setup.heaterW)} W, on below ${cc(setup.setC)}`;

  const attChips = (
    <div className="l21-chips" role="radiogroup" aria-label="Attitude">
      {ATTITUDES.map((x) => <button data-analytics-id="l24coupled-electrical-thermal-button-1" data-analytics-event="feature_use" key={x.id} type="button" role="radio" aria-checked={attitude === x.id} className="l21-chip" onClick={() => { setAttitude(x.id); setCursor(null); }}>{x.short}</button>)}
    </div>
  );

  if (!a || !b) {
    return (
      <LessonShell info={info} duration="45–55 min" summary="Power and temperature, stepped together." objectives={[]}
        hero={<div className="l01-hero"><div className="ct-stage-fill l14-poster" /></div>}
        heroPanel={<div className="l01-hero-panel ct-glass"><p className="ct-panel-title"><Icon.Sun /> Power and temperature, together</p><p className="l01-def" role="status">Running a day of orbit with the thermal network…</p></div>}
        visual={() => <div className="l01-visual"><div className="l13-wrap l24-wait" role="status">Running a day of orbit…</div></div>}
        models={[]} references={[]} questions={[]}>
        <Stage id="wonder" title="Which temperature does the heater read?" lead="Running a day of orbit with the thermal network…"><p className="ct-body">The page computes one day of CT-REF-3U, electrical and thermal together, before it shows a number.</p></Stage>
      </LessonShell>
    );
  }
  return <Body {...{ info, links, webgl, reduced, attitude, setAttitude, loops, setLoops, setC, setSetC, heaterW, setHeaterW, lgMount, setLgMount, cursor, setCursor, win, setWin, setup, same, a, b, pending: main.pending || ref0.pending, only, sweep, sweepPending, body, att, offC, label, attChips }} />;
}

type BodyProps = {
  info: LessonModuleProps["info"]; links: LessonModuleProps["links"]; webgl: boolean; reduced: boolean;
  attitude: Att; setAttitude: (a: Att) => void; loops: Loops; setLoops: (f: (l: Loops) => Loops) => void;
  setC: number; setSetC: (v: number) => void; heaterW: number; setHeaterW: (v: number) => void; lgMount: number; setLgMount: (v: number) => void;
  cursor: number | null; setCursor: (t: number | null) => void; win: "day" | "orbit"; setWin: (w: "day" | "orbit") => void;
  setup: Setup; same: boolean; a: Summary; b: Summary; pending: boolean;
  only: Record<keyof Loops | "all", { data: Summary | null; pending: boolean }>;
  sweep: { key: string; battery: TradePoint[]; node: TradePoint[] }; sweepPending: boolean;
  body: ReturnType<typeof bodyNetwork>; att: (typeof ATTITUDES)[number]; offC: number; label: string; attChips: ReactNode;
};

function Body(p: BodyProps) {
  const { info, links, webgl, reduced, attitude, loops, setLoops, setC, setSetC, heaterW, setHeaterW, lgMount, setLgMount, cursor, setCursor, win, setWin, setup, same, a, b, pending, only, sweep, sweepPending, body, att, offC, label, attChips } = p;
  // the observers belong to this component's elements (the loading page has its own)
  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  // checks that need extra runs: when the Validate stage comes on screen
  const valRef = useRef<HTMLDivElement>(null);
  const [valSeen, setValSeen] = useState(false);
  useEffect(() => {
    const el = valRef.current;
    if (!el || valSeen || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) setValSeen(true); }, { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [valSeen]);
  const idJob = useJob<IdentityResult>(valSeen ? { kind: "identity", setup } : null), hvJob = useJob<HalvingResult>(valSeen ? { kind: "halving", setup } : null);
  const identity = idJob.pending ? null : idJob.data, halving = hvJob.pending ? null : hvJob.data;
  const mount = setup.mountWPerK;

  // the moment: by default the battery's coldest record in the window
  const tEnd = a.t.at(-1)!, tWin0 = win === "day" ? 0 : tEnd - a.metrics.periodS;
  const coldest = useMemo(() => { let k = a.t.findIndex((t) => t >= tWin0 - 1e-6); for (let i = k; i < a.t.length; i++) if (a.T.battery[i]! < a.T.battery[k]!) k = i; return k; }, [a, tWin0]);
  const iNow = cursor === null ? coldest : nearest(a.t, Math.max(tWin0, cursor));
  const tNow = a.t[iNow]!;
  const hNow = tNow / 3600;
  const moment = `${Math.floor(hNow)} h ${String(Math.round((hNow % 1) * 60)).padStart(2, "0")} min`;
  const litNow = !a.shadow.some(([x, y]) => tNow >= x && tNow < y);
  const sensorK = (s: Summary, l: Loops, i: number) => (l.heaterOnBattery ? s.T.battery[i]! : s.engineK[i]!);

  // the three loops in numbers
  const g = useMemo(() => {
    const tCell = Number.isFinite(a.cellTempK) ? a.cellTempK : 301.15;
    const kC = pvTemperatureFactor(tCell - K), beta = (pvTemperatureFactor(tCell - K + 0.5) - pvTemperatureFactor(tCell - K - 0.5)) / kC;
    // the face that made the most energy: its mean output while lit
    const faces = (["+X", "-X", "+Y", "-Y"] as const).map((f) => { const w = a.face[f].w, lit = w.filter((x) => x > 0); return { f, e: w.reduce((s, x) => s + x, 0), litW: lit.length ? lit.reduce((s, x) => s + x, 0) / lit.length : 0 }; });
    const top = faces.reduce((x, y) => (y.e > x.e ? y : x));
    const gFace = 4 * SIGMA * body.optics["+X"].epsilon * body.areaM2["+X"] * tCell ** 3 + DEFAULT_BODY.jointWPerK;
    const cellsGain = (top.litW * Math.abs(beta)) / gFace;
    const tb = a.battery.mean - K, F = resistanceFactor(tb), dF = (resistanceFactor(tb + 0.5) - resistanceFactor(tb - 0.5));
    const batGain = (a.meanI2 * PACK_RESISTANCE_OHM * Math.abs(dF)) / mount;
    const lossW = a.energy.batteryHeatJ / 86400;
    const authority = (setup.heaterW + lossW) / mount;
    const tau = a.capacity.battery / mount;
    return { tCell, kC, beta, top, gFace, cellsGain, tb, F, dF, batGain, lossW, authority, tau };
  }, [a, body, mount, setup.heaterW]);

  const d = {
    heater: a.energy.heaterJ - b.energy.heaterJ, safe: a.metrics.timeInSafeS - b.metrics.timeInSafeS, pv: a.energy.pvJ - b.energy.pvJ,
    loss: a.energy.batteryHeatJ - b.energy.batteryHeatJ, minC: a.battery.min - b.battery.min,
  };

  // the loop map's boxes
  const boxes: Record<BoxId, BoxText> = {
    sun: { title: "Sun · Earth", value: "" },
    faces: { title: "Face temperatures", value: Number.isFinite(a.cellTempK) ? `cells at ${c(a.cellTempK)} when lit` : "no sunlight", short: ["Faces", Number.isFinite(a.cellTempK) ? `${c(a.cellTempK)} lit` : "dark"] },
    cells: { title: "Cell output", value: `${kJ(a.energy.pvJ)} · ×${a.cellGain.toFixed(3)}`, short: ["Cells", `×${a.cellGain.toFixed(3)}`] },
    soc: { title: "Battery charge", value: `min ${a.metrics.minSoc.toFixed(2)} · ${hrs(a.metrics.timeInSafeS)} safe`, short: ["Charge", `min ${a.metrics.minSoc.toFixed(2)}`] },
    inside: { title: "Inside temperature", value: `${c(a.inside.min)} to ${c(a.inside.max)}`, ink: temperatureInk(a.inside.min - K), short: ["Inside", `${m(a.inside.min - K, 0)} to ${c(a.inside.max)}`] },
    batT: { title: "Battery temperature", value: `${c(a.battery.min, 1)} to ${c(a.battery.max, 1)}`, ink: temperatureInk(a.battery.min - K), short: ["Battery", `${m(a.battery.min - K, 1)} to ${c(a.battery.max, 1)}`] },
    heater: { title: "Heater", value: `${kJ(a.energy.heaterJ)} · on ${(a.metrics.heaterDuty * 100).toFixed(0)} %`, short: ["Heater", kJ(a.energy.heaterJ)] },
    res: { title: "Battery resistance", value: `×${g.F.toFixed(2)} · ${signed(packExtraOhm(g.tb) * 1000, 0)} mΩ`, short: ["Resistance", `×${g.F.toFixed(2)}`] },
  };
  const loopText = {
    pvTemperature: { name: "cells: hotter cells give less", detail: `${m(g.beta * 100, 2)} %/K; loop gain ${g.cellsGain.toFixed(3)}, weak` },
    heaterOnBattery: { name: loops.heaterOnBattery ? "heater: thermostat on the battery" : "heater: thermostat on the engine's node", detail: `${gTxt(setup.heaterW)} W lifts the battery at most ${g.authority.toFixed(1)} K above the inside` },
    batteryResistance: { name: "battery: colder, more resistance, more heat", detail: `×${g.F.toFixed(2)} at ${cc(g.tb)}; loop gain ${g.batGain.toFixed(3)}, weak` },
  };

  // the handshake at the chosen moment
  const fNow = (["+X", "-X", "+Y", "-Y"] as const).filter((f) => a.face[f].w[iNow]! > 0);
  const sensorTxt = `${loops.heaterOnBattery ? "battery" : "one node"} ${c(sensorK(a, loops, iNow), 1)} → heater ${a.heaterW[iNow]! > 0 ? "on" : "off"}`;
  const cellsTxt = loops.pvTemperature ? (fNow.length ? `cells ${fNow.map((f) => `${f.replace("-", "−")} ×${a.face[f].k[iNow]!.toFixed(3)}`).join(", ")}` : "cells: none lit") : "cells: fixed (loop open)";
  const ohmTxt = loops.batteryResistance ? `pack resistance ${signed(a.extraOhm[iNow]! * 1000, 0)} mΩ` : "battery loss: fixed (loop open)";
  const hs = {
    read: { title: "the engine reads the network", lines: [sensorTxt, cellsTxt, ohmTxt],
      short: [sensorTxt, `${loops.pvTemperature && fNow.length ? `cells ×${a.face[fNow[0]!].k[iNow]!.toFixed(3)}` : "cells fixed"} · ${loops.batteryResistance ? `ΔR ${signed(a.extraOhm[iNow]! * 1000, 0)} mΩ` : "loss fixed"}`] },
    engine: { title: "the engine's sub-step", lines: [`cells ${a.pvW[iNow]!.toFixed(2)} W`, `loads ${a.loadW[iNow]!.toFixed(2)} W (heater ${a.heaterW[iNow]!.toFixed(2)})`, `charge ${a.soc[iNow]!.toFixed(3)} · ${litNow ? "sunlit" : "eclipse"}`],
      short: [`cells ${a.pvW[iNow]!.toFixed(2)} W · loads ${a.loadW[iNow]!.toFixed(2)} W`, `charge ${a.soc[iNow]!.toFixed(3)} · ${litNow ? "sunlit" : "eclipse"}`] },
    hand: { title: "it hands over the heat", lines: [`battery ${a.batteryW[iNow]!.toFixed(2)} W (its loss and the heater)`, "faces: sunlight, Earth, minus what the cells took", "inside: the electronics, minus the battery's share"],
      short: [`battery ${a.batteryW[iNow]!.toFixed(2)} W · faces · inside`] },
    net: { title: "the network steps", lines: ["TR-BDF2 to the same end time", "steps of 20 s at most", `battery now ${c(a.T.battery[iNow]!, 1)}`],
      short: ["TR-BDF2, steps of 20 s at most", `battery now ${c(a.T.battery[iNow]!, 1)}`] },
  };

  const questions: Question[] = useMemo(() => [
    { id: "where", prompt: "The heater film is bonded to the battery's cells. Its thermostat reads the engine's one node, the whole spacecraft's average. What happens on a cold attitude?", options: ["Nothing: an average is close enough", "The heater can run while the battery is already warm, spending energy the battery then lacks", "The heater never runs", "The battery overheats"], answer: 1,
      explain: <>The whole-spacecraft node includes the cold outer faces; the battery sits inside, near the electronics. In this study&apos;s {att.short.toLowerCase()} day the one-node thermostat runs the heater {(b.metrics.heaterDuty * 100).toFixed(0)} % of the time; reading the battery itself it runs {(only.heaterOnBattery.data ? only.heaterOnBattery.data.metrics.heaterDuty * 100 : a.metrics.heaterDuty * 100).toFixed(0)} %.</> },
    { id: "cells", prompt: "Cells at 10 °C, against the datasheet's 28 °C. Their power at the same sunlight is…", options: ["About 4 % higher", "About 4 % lower", "The same", "About 40 % higher"], answer: 0,
      explain: <>Their voltage rises as they cool: about {(Math.abs((pvTemperatureFactor(28.5) - pvTemperatureFactor(27.5)) * 100)).toFixed(2)} % per kelvin for these cells, so 18 K colder gives ×{pvTemperatureFactor(10).toFixed(3)}. Hot cells give less, which is why this loop reinforces: less electricity out of a face leaves more of its sunlight as heat.</> },
    { id: "cold", prompt: "A colder battery has a higher resistance. Its own heating then…", options: ["Falls, so it cools further", "Rises, which warms it: a balancing loop", "Stays the same", "Reverses sign"], answer: 1,
      explain: <>I²R grows with R. The loop balances (colder → more resistance → more heat → warmer), but here it is weak: gain {g.batGain.toFixed(3)}. It matters more for the energy lost than for the temperature.</> },
    { id: "authority", prompt: `A ${gTxt(setup.heaterW)} W heater on a battery mounted through ${gTxt(mount)} W/K. The inside is at −10 °C. The warmest it can hold the battery, in steady state, is about…`, options: [`${cc(-10)}: a heater only slows the cooling`, "+3 °C, its off threshold, always", cc(-10 + setup.heaterW / mount, setup.heaterW / mount < 3 ? 1 : 0), "Without limit: the heat keeps adding up"], answer: 2,
      explain: <>In steady state the heater&apos;s power leaves through the mounting: ΔT = P/G = {gTxt(setup.heaterW)} / {gTxt(mount)} = {(setup.heaterW / mount).toFixed(1)} K (a little more with the battery&apos;s own loss). If the inside is colder than the threshold minus that, no thermostat can hold the battery: the heater is too small or the mounting too good a conductor.</> },
  ], [b, a, att, only.heaterOnBattery.data, g.batGain, setup.heaterW, mount]);

  const loopCards = (
    <div className="l24-loops" role="group" aria-label="Couplings">
      {LOOPS.map((l) => <button data-analytics-id="l24coupled-electrical-thermal-button-2" data-analytics-event="feature_use" key={l.id} type="button" role="switch" aria-checked={loops[l.id]} className="l24-loop" onClick={() => { setLoops((x) => ({ ...x, [l.id]: !x[l.id] })); }}>
        <span className="l24-loop-tag">{l.tag}</span>
        <span className="l24-loop-name">{l.name}</span>
        <span className="l24-loop-state">{loops[l.id] ? "closed" : "open"}</span>
      </button>)}
    </div>
  );
  const verdict = Math.abs(d.heater) > 0.2 * Math.max(1, b.energy.heaterJ) || Math.abs(d.safe) > 1800
    ? { word: "The loops change the day", color: "#ffc53d" }
    : { word: "The loops barely change the day", color: "#45e0a8" };
  const tracesProps = { a, b, same, setC: setup.setC, offC, cursorS: tNow, onScrub: (t: number) => setCursor(t), win, onWin: (w: "day" | "orbit") => { setWin(w); setCursor(null); }, label };
  const loopMapProps = { boxes, loops, loopText, label };
  const tradeSeries: TradeSeries[] = [
    { id: "battery", label: "thermostat on the battery", points: sweep.battery },
    { id: "node", label: "thermostat on the engine's one node", points: sweep.node },
  ];
  const caps = a.capacity, totalG = massProperties().massKg * 1000;
  const ds = AZUR_3G30_BOL, approxBeta = ds.kVVperK / ds.vmpV + ds.kIAperK / ds.impA;
  const betaRef = (pvTemperatureFactor(ds.tRefC + 0.5) - pvTemperatureFactor(ds.tRefC - 0.5));

  // live checks
  const checks = useMemo(() => {
    const L = a.ledger, E = a.energy;
    const capSum = COUPLED_NODES.reduce((s, n) => s + caps[n], 0);
    let follow = 0, followed = 0;
    a.t.forEach((t, i) => { if (t === 0) return; if (sensorK(a, loops, i) - K < setup.setC - 0.05) { follow++; if (a.heaterW[i]! > 0) followed++; } });
    return [
      { name: "The heat ledger closes", pass: Math.abs(L.closureJ) < 1e-9 * L.inJ, detail: `nine nodes over the day: stored − (in − out) = ${ex(L.closureJ)} J of ${(L.inJ / 1e6).toFixed(2)} MJ in` },
      { name: "The electrical ledger closes, loops closed", pass: Math.abs(E.electricalResidualJ) < 1e-6 * E.busJ && E.heatIdentityMaxRelError < 1e-9, detail: `start + bus − served − curtailed − battery heat − end = ${ex(E.electricalResidualJ)} J of ${(E.busJ / 1e3).toFixed(0)} kJ on the bus; heat identity to ${ex(E.heatIdentityMaxRelError)}` },
      { name: "The battery node gets the engine's heat, exactly", pass: Math.abs(L.batteryInJ - (E.batteryHeatJ + E.heaterJ)) < 1e-9 * Math.max(1, L.batteryInJ), detail: `${kJ(L.batteryInJ)} into the battery node = the engine's battery loss ${kJ(E.batteryHeatJ)} + the heater's served ${kJ(E.heaterJ)}` },
      { name: "Capacities are the engine's, the battery's by mass", pass: Math.abs(capSum - BASE.thermal.heatCapacity) < 1e-9 && Math.abs(caps.battery / BASE.thermal.heatCapacity - a.batteryMassG / totalG) < 1e-12, detail: `Σ C = ${capSum.toFixed(6)} J/K; the pack ${a.batteryMassG.toFixed(1)} g of ${totalG.toFixed(0)} g → ${caps.battery.toFixed(1)} J/K` },
      { name: "The cells' factor is the single-diode cell's", pass: Math.abs(pvTemperatureFactor(ds.tRefC) - 1) < 1e-12 && Math.abs(betaRef - approxBeta) / Math.abs(approxBeta) < 0.3, detail: `1 at the datasheet's ${ds.tRefC} °C; slope ${m(betaRef * 100, 3)} %/K against the datasheet's first-order ${m(approxBeta * 100, 3)} %/K (dV/V + dI/I at the maximum-power point)` },
      { name: "The thermostat follows its sensor", pass: follow === 0 || followed === follow, detail: follow ? `${followed} of ${follow} minutes with the ${loops.heaterOnBattery ? "battery" : "engine's node"} below ${cc(setup.setC)}: heater on in all` : `the ${loops.heaterOnBattery ? "battery" : "engine's node"} never fell below ${cc(setup.setC)} today` },
    ];
  }, [a, caps, loops, setup.setC, totalG, betaRef, approxBeta]);
  const heavyChecks = identity && halving ? [
    { name: "All loops open: the engine's run is its own, bit for bit", pass: identity.maxEnergyDiffJ === 0 && identity.maxTempDiffK === 0 && identity.heaterMismatches === 0 && identity.maxNodeGapK < 0.01, detail: `${identity.samples} sub-steps: largest difference in stored energy ${identity.maxEnergyDiffJ} J, in the one-node temperature ${identity.maxTempDiffK} K, heater states ${identity.heaterMismatches} different; battery welded to the inside stays within ${identity.maxNodeGapK.toFixed(4)} K of it` },
    { name: "Halving both steps changes what matters by little", pass: halving.nodeDiffK < 0.05 || (Math.abs(halving.heaterJ[0] - halving.heaterJ[1]) <= 0.05 * Math.max(1, halving.heaterJ[0]) && Math.abs(halving.batteryMin[0] - halving.batteryMin[1]) < 0.3 && Math.abs(halving.batteryMax[0] - halving.batteryMax[1]) < 0.3), detail: halving.nodeDiffK < 0.05 ? `10 s / 10 s against 5 s / 5 s: no node moves by more than ${halving.nodeDiffK.toFixed(4)} K` : `the heater switches, so its edges move with the sampling (nodes up to ${halving.nodeDiffK.toFixed(2)} K apart at those moments); heater ${kJ(halving.heaterJ[0])} vs ${kJ(halving.heaterJ[1])}, battery ${c(halving.batteryMin[0], 2)} to ${c(halving.batteryMax[0], 2)} vs ${c(halving.batteryMin[1], 2)} to ${c(halving.batteryMax[1], 2)}` },
  ] : null;

  const rows: { id: keyof Loops | "all" | "open"; name: string }[] = [
    { id: "open", name: "All open (the engine alone)" },
    { id: "pvTemperature", name: "R1 cells only" },
    { id: "heaterOnBattery", name: "B1 thermostat only" },
    { id: "batteryResistance", name: "B2 resistance only" },
    { id: "all", name: "All three closed" },
  ];
  const rowData = (id: (typeof rows)[number]["id"]) => (id === "open" ? b : only[id].data);

  return (
    <LessonShell
      info={info}
      duration="45–55 min"
      summary={`Study 23 split CT-REF-3U into eight thermal nodes; here the battery pack gets its own, and the engine's power and the network's temperatures are stepped together. Three couplings can be closed one at a time. One of them, where the heater's thermostat sits, decides most of the day.`}
      objectives={[
        "Couple the electrical engine and a thermal network: what each model reads from the other, and when.",
        "Name the three loops (cells, heater, battery resistance), their signs, and whether each reinforces or balances.",
        "Size a heater: its authority over the battery (P/G) and the time the battery takes to respond (C/G).",
        "Choose a thermostat location and set point from the energy each costs and the battery temperature each buys.",
        "Check the coupled run: both ledgers, the bit-for-bit open-loop limit, and step halving with a switching heater.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="CT-REF-3U, every part at its node's temperature, the battery pack its own" className="l01-hero-fs">
            {heroVisible ? <CoupledStage s={a} fixed={iNow} play reduced={reduced} webgl={webgl} explode={0} label={`CT-REF-3U as nine thermal nodes through the last orbit, the shell translucent and the battery pack inside in its own colour: ${att.label.toLowerCase()}.`} insets={{ top: 0, bottom: 0 }} autoRotate hud={false} /> : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Sun /> Power and temperature, together</p>
          {attChips}
          <div className="l10-hero-readouts">
            <div><span>Heater, the day</span><b data-metric="l24-hero-heater" data-value={a.energy.heaterJ / 1000}>{kJ(a.energy.heaterJ)}</b></div>
            <div><span>Battery coldest</span><b data-metric="l24-hero-batmin" data-value={a.battery.min - K} style={{ color: temperatureInk(a.battery.min - K) }}>{c(a.battery.min, 1)}</b></div>
            <div><span>In safe mode</span><b data-metric="l24-hero-safe" data-value={a.metrics.timeInSafeS / 3600}>{hrs(a.metrics.timeInSafeS)}</b></div>
          </div>
          <div className="l22-scale" aria-hidden="true"><i style={{ background: THERMAL_GRADIENT_CSS }} /><span>{THERMAL_RANGE_C[0]} °C</span><span>{THERMAL_RANGE_C[1]} °C</span></div>
          <p className="l01-def">All three loops closed, heater {gTxt(setup.heaterW)} W on below {cc(setup.setC)}. The engine alone (loops open): heater {kJ(b.energy.heaterJ)}, {hrs(b.metrics.timeInSafeS)} in safe mode, battery down to {c(b.battery.min, 1)}.</p>
        </div>
      }
      visual={(active) => {
        if (active === "wonder" || active === "research") return (
          <div className="l01-visual"><FullscreenFrame label="CT-REF-3U, the battery pack at its own temperature" className="l01-fs">
            <CoupledStage s={a} fixed={iNow} play={false} reduced={reduced} webgl={webgl} explode={0} homeDistance={0.95} label={`CT-REF-3U with its shell translucent: the battery pack at its own temperature inside, every other part at its node's, at ${moment}.`} insets={{ top: 0, bottom: 56 }} autoRotate={false} />
          </FullscreenFrame></div>
        );
        if (active === "observe" || active === "understand") return (
          <div className="l01-visual"><FullscreenFrame label="the three loops between power and temperature" className="l01-fs">
            <div className="l13-wrap"><LoopMap {...loopMapProps} /></div>
          </FullscreenFrame></div>
        );
        if (active === "derive") return (
          <div className="l01-visual"><FullscreenFrame label="the battery through the day" className="l01-fs">
            <div className="l13-wrap"><DayTraces {...tracesProps} /></div>
          </FullscreenFrame></div>
        );
        if (active === "implement") return (
          <div className="l01-visual"><FullscreenFrame label="one exchange between the engine and the network" className="l01-fs">
            <div className="l13-wrap"><Handshake {...hs} moment={moment} label={label} /></div>
          </FullscreenFrame></div>
        );
        return (
          <div className="l01-visual"><FullscreenFrame label="heater energy against the battery's coldest temperature" className="l01-fs">
            <div className="l13-wrap"><SetPointTrade series={tradeSeries} now={{ heaterKJ: a.energy.heaterJ / 1000, minC: a.battery.min - K }} setC={setup.setC} label={label} pending={sweepPending} /></div>
          </FullscreenFrame></div>
        );
      }}
      models={["thermal.one-node.l1", "battery.energy.l1", "eps.balance-modes.l1", "solar.body-mounted.l1"]}
      references={["NASA SE Handbook"]}
      extraReferences={[
        { key: "gilmore", citation: "D. G. Gilmore (ed.), Spacecraft Thermal Control Handbook, Vol. I: Fundamental Technologies, 2nd ed., The Aerospace Press / AIAA, 2002, ch. 7 (heaters, thermostats and their control).", supports: "Film heaters, mechanical and electronic thermostats, set points and hysteresis, sensor placement on the controlled unit.", status: "Not yet verified" },
        { key: "azur", citation: "AZUR SPACE Solar Power GmbH, 30% Triple Junction GaAs Solar Cell, type TJ Solar Cell 3G30C-Advanced (80 µm), datasheet.", supports: "The temperature coefficients of Voc, Isc, Vmp and Imp behind the cells' factor (through the single-diode fit of Study 13).", status: "Partly verified" },
        { key: "hd3", citation: "CT-REF-3U decision HD3 and eps-l2.json: 2S1P pack, R0 40 mΩ and R1 20 mΩ per cell, representative values.", supports: "The pack's reference series resistance, 2 × (R0 + R1) = 120 mΩ (assumptions, not measurements).", status: "Not yet verified" },
        { key: "ageing-coeffs", citation: "CubeTwin representative ageing coefficients (battery-ageing.ts, Study 18): Eₐ 25 kJ/mol for the ohmic resistance.", supports: "The resistance's Arrhenius temperature dependence. Illustrative, not fitted to any CT-REF-3U cell.", status: "Not yet verified" },
        { key: "gomes", citation: "C. Gomes, C. Thule, D. Broman, P. G. Larsen and H. Vangheluwe, Co-simulation: a survey, ACM Computing Surveys 51(3), 49 (2018).", supports: "Coupling two simulators by exchanging values at communication steps; explicit (Jacobi / Gauss–Seidel) coupling and its first-order error.", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="Which temperature does the heater read?" lead={`The battery has a heater: a ${gTxt(setup.heaterW)} W film bonded to its cells. Its thermostat switches it on below ${cc(setup.setC)}. On what?`}>
        <p className="ct-body">Since Study 1 the engine&apos;s thermostat has read its one temperature, the whole spacecraft&apos;s. {att.label}, that node falls to {c(Math.min(...b.engineK), 1)} while the battery, inside and near the electronics, never goes below {c(b.battery.min, 1)}: the heater runs {(b.metrics.heaterDuty * 100).toFixed(0)} % of the day and uses {kJ(b.energy.heaterJ)}{b.metrics.timeInSafeS > 0 ? `, energy the battery then lacks: the spacecraft spends ${hrs(b.metrics.timeInSafeS)} in safe mode` : ""}. Move the thermostat to the battery, let the cells and the battery feel their own temperatures, and the same day becomes: heater {kJ(a.energy.heaterJ)}, {hrs(a.metrics.timeInSafeS)} in safe mode, the battery&apos;s coldest {c(a.battery.min, 1)}{Math.abs(d.minC) >= 0.05 ? ` (${Math.abs(d.minC).toFixed(1)} K ${d.minC < 0 ? "colder" : "warmer"} than with the engine alone)` : ""}. Power heats; temperature changes power. Which of these pushes matter, and what does each cost?</p>
      </Stage>

      <Stage id="observe" title="Close the loops one by one." lead="Each switch closes one coupling. The map shows what each changes; the day is rerun every time.">
        {attChips}
        {loopCards}
        <div className="l01-controls">
          <Slider label="Thermostat: heater on below" value={setC} min={-10} max={15} step={1} onChange={setSetC} format={(x) => `${cc(x)} (off ${HYSTERESIS_K} K above)`} />
          <Slider label="Heater power" value={heaterW} min={0.5} max={3} step={0.25} onChange={setHeaterW} format={(x) => `${x.toFixed(2)} W`} />
          <Slider label="Battery mounting to the inside" value={lgMount} min={-1.3} max={0.3} step={0.05} onChange={setLgMount} format={(x) => `${gTxt(round3(10 ** x))} W/K`} hint="cradles and carrier board: an assumption, not a measurement" />
        </div>
        <p className="l21-verdict-line" style={{ ["--v" as string]: verdict.color }} data-metric="l24-verdict" data-value={verdict.word}><i aria-hidden="true" />{verdict.word}{pending ? " · updating…" : ""}<span>{same ? "all loops open: the engine alone" : `heater ${signed(d.heater / 1000)} kJ, safe mode ${signed(d.safe / 3600)} h, battery's coldest ${signed(d.minC)} K, cells ${signed(d.pv / 1000)} kJ against the engine alone`}</span></p>
        <div className="l14-readouts">
          <Readout label="Heater energy, the day" value={a.energy.heaterJ / 1000} unit="kJ" d={1} tone="warning" m="l24-heater" />
          <Readout label="Battery, coldest" value={a.battery.min - K} unit="°C" d={1} tone="data" m="l24-batmin" />
          <Readout label="Time in safe mode" value={a.metrics.timeInSafeS / 3600} unit="h" d={1} tone="fault" m="l24-safe" />
          <Readout label="Cell energy, the day" value={a.energy.pvJ / 1000} unit="kJ" d={1} tone="solar" m="l24-pv" />
        </div>
        <div className="ct-table-wrap">
          <table className="ct-table l24-loops-t">
            <caption className="ct-sr">The day with each loop closed alone, against the engine alone and all three</caption>
            <thead><tr><th scope="col">Couplings</th><th scope="col">Heater</th><th scope="col">Safe mode</th><th scope="col">Battery, coldest</th><th scope="col">Battery loss</th><th scope="col">Cells</th></tr></thead>
            <tbody>
              {rows.map((r) => { const x = rowData(r.id); return <tr key={r.id} className={r.id === "open" ? "l24-ref-row" : undefined}>
                <th scope="row">{r.name}</th>
                {x ? <><td className="num">{kJ(x.energy.heaterJ)}</td><td className="num">{hrs(x.metrics.timeInSafeS)}</td><td className="num" style={{ color: temperatureInk(x.battery.min - K) }}>{c(x.battery.min, 1)}</td><td className="num">{kJ(x.energy.batteryHeatJ)}</td><td className="num">{kJ(x.energy.pvJ)}</td></> : <td colSpan={5} className="num">computing…</td>}
              </tr>; })}
            </tbody>
          </table>
        </div>
        <p className="ct-small">Heater on below the set point, off {HYSTERESIS_K} K above (the engine&apos;s own band). With the thermostat loop open, the heater still warms the battery: only its sensor moves to the engine&apos;s one node. The battery pack is {a.batteryMassG.toFixed(1)} g of the registry&apos;s {totalG.toFixed(0)} g: {caps.battery.toFixed(0)} J/K of the engine&apos;s {BASE.thermal.heatCapacity}.</p>
        <Note kind="assumption" title="What is assumed">The battery&apos;s mounting ({gTxt(mount)} W/K to the inside), the face joints and the stack mounting of Study 23, and that all of the heater&apos;s power reaches the cells. The cells&apos; temperature is their face&apos;s. Everything else is the engine&apos;s: the orbit, eclipses, attitude, loads, modes and the battery&apos;s efficiency.</Note>
      </Stage>

      <Stage id="understand" title="Three loops, and which one matters." lead="Six ideas, with this day's numbers.">
        <Ideas items={[
          { key: "loop", title: "A loop has a sign", body: <p>Follow the arrows round a loop and multiply the signs. Positive: a change comes back larger (reinforcing, R). Negative: it comes back opposed (balancing, B). The size of what comes back, per unit sent round, is the loop gain: near zero, the loop hardly matters.</p> },
          { key: "cells", title: "R1 · hot cells give less", body: <p>A cell&apos;s voltage falls as it warms: {m(g.beta * 100, 2)} %/K here. Less electricity out of a face leaves more of its sunlight as heat, so the face warms further: reinforcing, but with gain {g.cellsGain.toFixed(3)} (the {g.top.f.replace("-", "−")} face, {g.top.litW.toFixed(2)} W while lit, against its {g.gFace.toFixed(2)} W/K to space and frame). Today the cells work at {c(g.tCell)}: ×{a.cellGain.toFixed(3)} against their 28 °C rating.</p> },
          { key: "heater", title: "B1 · the thermostat's sensor", body: <p>A thermostat holds what it reads. On the engine&apos;s one node it reads the cold outer faces too, and heats a battery that may be warm already: {kJ(b.energy.heaterJ)} today. On the battery itself: {kJ(a.energy.heaterJ)}. That energy comes out of the battery{b.metrics.timeInSafeS > 0 || a.metrics.timeInSafeS > 0 ? `, and how much is left decides the time in safe mode (${hrs(b.metrics.timeInSafeS)} against ${hrs(a.metrics.timeInSafeS)})` : ""}.</p> },
          { key: "battery", title: "B2 · a cold battery warms itself", body: <p>The pack&apos;s resistance follows Arrhenius: ×{g.F.toFixed(2)} at its mean {cc(g.tb)}, {(PACK_RESISTANCE_OHM * 1000).toFixed(0)} mΩ at 25 °C. More resistance, more I²R heat: balancing, gain {g.batGain.toFixed(3)}. Its effect on energy is clearer than on temperature: {signed(d.loss / 1000)} kJ of loss over the day with all loops closed.</p> },
          { key: "authority", title: "A heater has an authority", body: <p>Everything the heater gives leaves through the mounting. In steady state it lifts the battery at most (P + loss) / G = ({gTxt(setup.heaterW)} + {g.lossW.toFixed(2)}) / {gTxt(mount)} = {g.authority.toFixed(1)} K above the inside. With the inside down to {c(a.inside.min)}, a set point of {cc(setup.setC)} {a.inside.min - K + g.authority < setup.setC ? "is out of reach at the coldest moments" : "is within reach"}. The battery answers in about C/G = {(g.tau / 60).toFixed(0)} min.</p> },
          { key: "co", title: "Two models, one clock", body: <p>The engine and the network take turns: at the start of each engine sub-step (10 s or less) the engine reads the network&apos;s temperatures, computes its power, then hands over the sub-step&apos;s heat, and the network catches up. Each holds the other&apos;s values for one sub-step: an error that halves when the step halves (Validate).</p> },
        ]} />
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">The spacecraft&apos;s electricity and its temperatures are tied together. Warm solar cells make a little less power; a cold battery wastes a little more as heat; and a heater uses power to keep the battery warm. The biggest effect here is the simplest: put the heater&apos;s thermometer on the battery it heats, not on the spacecraft as a whole.</p></OnlyAt>
      </Stage>

      <Stage id="derive" title="The battery node, the heater and the loops." lead="Five steps, with this day's numbers. Point at the chart to move the moment.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "\\begin{aligned} C_b \\frac{dT_b}{dt} = {} & P_{loss} + h\\,P_h \\\\ & - G_m\\,(T_b - T_{in}) \\end{aligned}", say: <>The battery node: its loss, the heater when on (h = 1), the mounting to the inside. C_b = {caps.battery.toFixed(0)} J/K (the pack&apos;s {a.batteryMassG.toFixed(1)} g share), G_m = {gTxt(mount)} W/K. At {moment}: {c(a.T.battery[iNow]!, 1)}, heater {a.heaterW[iNow]! > 0 ? "on" : "off"}, inside {c(a.T.inside[iNow]!, 1)}.</> },
            { tex: "\\begin{gathered} \\Delta T_{max} = \\frac{P_h + P_{loss}}{G_m}, \\quad \\tau_b = \\frac{C_b}{G_m} \\end{gathered}", say: <>The heater&apos;s authority and the battery&apos;s time constant: {g.authority.toFixed(1)} K and {(g.tau / 60).toFixed(0)} min. A better-conducting mounting shortens the lag but costs authority.</> },
            { tex: "\\begin{gathered} P_{cell}(T) = P_{ref}\\,k(T), \\quad k(T) \\approx 1 + \\beta\\,(T - 28\\,^{\\circ}\\mathrm{C}) \\end{gathered}", say: <>β = {m(g.beta * 100, 3)} %/K from the single-diode cell of Study 13 (the datasheet&apos;s coefficients give {m(approxBeta * 100, 3)} %/K to first order). At the cells&apos; working {c(g.tCell)}: k = {g.kC.toFixed(3)}.</> },
            { tex: "\\begin{gathered} R(T) = R_{25}\\,e^{\\frac{E_a}{R_g}\\left(\\frac{1}{T} - \\frac{1}{T_{25}}\\right)}, \\quad P_{extra} = I^2\\,(R - R_{25}) \\end{gathered}", say: <>R₂₅ = {(PACK_RESISTANCE_OHM * 1000).toFixed(0)} mΩ, Eₐ = {(REFERENCE_AGEING.eaR / 1000).toFixed(0)} kJ/mol; I = P / {BASE.battery.nominalVoltage} V. At {cc(g.tb)}: ×{g.F.toFixed(2)}, ΔR = {m(packExtraOhm(g.tb) * 1000, 0)} mΩ, with the day&apos;s mean I² = {a.meanI2.toFixed(3)} A².</> },
            { tex: "\\begin{gathered} L_{B2} = \\frac{\\overline{I^2}\\,R_{25}\\,|dF/dT|}{G_m}, \\quad \\delta T_{closed} = \\frac{\\delta T_{open}}{1 + L} \\end{gathered}", say: <>The battery loop&apos;s gain: {a.meanI2.toFixed(3)} × {(PACK_RESISTANCE_OHM).toFixed(2)} × {Math.abs(g.dF).toFixed(3)} / {gTxt(mount)} = {g.batGain.toFixed(4)}. A disturbance of the battery&apos;s temperature is reduced by {(100 * (1 - 1 / (1 + g.batGain))).toFixed(1)} %; the cells&apos; loop (R1, gain {g.cellsGain.toFixed(4)}) enlarges a face&apos;s by {(100 * (1 / (1 - g.cellsGain) - 1)).toFixed(1)} %.</> },
          ]} />
          <AtLevel min="research">
            <Derivation label="Why the exchange is first-order" steps={[
              { tex: "\\begin{gathered} x_{k+1} = \\Phi_h(x_k;\\,T_k), \\quad T_{k+1} = \\Psi_h(T_k;\\,q(x_k)) \\\\ \\lVert e \\rVert = O(h) \\end{gathered}", say: <>Each model holds the other&apos;s values over a sub-step of length h (explicit, Gauss–Seidel coupling). Each solver is accurate to its own order, but the exchange is first-order in h. Here h ≤ 10 s against the battery&apos;s {(g.tau / 60).toFixed(0)} min and the faces&apos; minutes: Validate halves both steps and compares.</> },
            ]} />
          </AtLevel>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">The battery&apos;s temperature rises with its own waste heat and with the heater, and falls as heat leaks to the colder inside. A heater can only lift it so far above its surroundings: its power divided by how well the battery is connected to them.</p></OnlyAt>
      </Stage>

      <Stage id="implement" title="Two models, stepped together, in code." lead="A new engine module couples the mission run and the thermal network without changing either's default.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts["coupled-run"].ts} extra={[
            { label: "Engine hooks", lang: "TypeScript", excerpt: excerpts.coupling.ts },
            { label: "Battery node", lang: "TypeScript", excerpt: excerpts["coupled-network"].ts },
            { label: "Cells' factor", lang: "TypeScript", excerpt: excerpts["pv-temperature"].ts },
            { label: "Network step", lang: "TypeScript", excerpt: excerpts["network-step"].ts },
          ]} />
          <Note kind="honest" title="What is new and how it is checked"><span className="ct-mono">thermal-coupled.ts</span>: the cells&apos; temperature factor (tabulated from the single-diode cell), the battery node, and the coupled run. <span className="ct-mono">simulate.ts</span> gained optional hooks, read at the start of each sub-step: the thermostat&apos;s temperature, a factor per face on the cells, the pack&apos;s extra resistance, and a call after each sub-step. Without them the run is unchanged: every existing engine test passes, and a new test compares the open-loop run with the engine bit for bit. <span className="ct-mono">thermal-network.ts</span> gained a stepper that takes one TR-BDF2 step at a time (tested equal to the whole-run solver). <span className="ct-mono">thermal-coupled.test.ts</span> (6) checks the factors, the stepper, the open-loop identity, both ledgers, step halving with and without the switching heater, and the direction of every loop.</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">The code runs two simulations side by side: one for electricity and one for heat. Every few seconds they swap notes (the temperatures one way, the heat the other) so each sees what the other has just done.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="Where to put the thermostat, and at what?" lead="Each point is a full coupled day at one set point; the ring is the day you set. Up and to the left is better.">
        {attChips}
        {loopCards}
        <div className="l01-controls">
          <Slider label="Thermostat: heater on below" value={setC} min={-10} max={15} step={1} onChange={setSetC} format={(x) => `${cc(x)} (off ${HYSTERESIS_K} K above)`} />
          <Slider label="Heater power" value={heaterW} min={0.5} max={3} step={0.25} onChange={setHeaterW} format={(x) => `${x.toFixed(2)} W`} />
          <Slider label="Battery mounting to the inside" value={lgMount} min={-1.3} max={0.3} step={0.05} onChange={setLgMount} format={(x) => `${gTxt(round3(10 ** x))} W/K`} />
        </div>
        {sweep.battery.length > 0 && (() => {
          const at = (s: TradePoint[], sp: number) => s.find((x) => x.setC === sp);
          const bat = at(sweep.battery, 0), node = at(sweep.node, 0);
          if (!bat || !node) return null;
          // the node's curve at the battery curve's coldest temperature (linear, along the curve)
          const byT = [...sweep.node].sort((p, q) => p.minC - q.minC);
          let eq: number | null = null;
          for (let i = 1; i < byT.length; i++) { const p = byT[i - 1]!, q = byT[i]!; if (bat.minC >= p.minC && bat.minC <= q.minC && q.minC > p.minC) eq = p.heaterKJ + ((bat.minC - p.minC) / (q.minC - p.minC)) * (q.heaterKJ - p.heaterKJ); }
          return <p className="ct-body">At a {cc(0)} set point: on the battery, {bat.heaterKJ.toFixed(1)} kJ buys a coldest {cc(bat.minC, 1)}; on the engine&apos;s node, {node.heaterKJ.toFixed(1)} kJ buys {cc(node.minC, 1)}{node.safeH > bat.safeH + 0.05 ? `, with ${node.safeH.toFixed(1)} h in safe mode against ${bat.safeH.toFixed(1)} h` : ""}. {eq !== null ? <>Compared at the same coldest battery temperature the two curves are close ({eq.toFixed(1)} kJ on the node&apos;s curve): the sensor does not change what warmth costs; it changes which point a set point buys, and whether the set point means what it says. </> : null}Raise the set point and the curves stop climbing where the heater&apos;s authority runs out: {gTxt(setup.heaterW)} W holds the battery at most {g.authority.toFixed(1)} K above an inside that falls to {c(a.inside.min)}.</p>;
        })()}
        <details className="ctk-chart-table">
          <summary data-analytics-id="l24coupled-electrical-thermal-summary-1" data-analytics-event="feature_open">The set points as a table</summary>
          <div className="ct-table-wrap">
            <table className="ct-table l24-trade">
              <caption className="ct-sr">Heater energy, the battery&apos;s coldest temperature and time in safe mode for each set point and thermostat location</caption>
              <thead><tr><th scope="col">Set point</th><th scope="col">On the battery</th><th scope="col">On the engine&apos;s node</th></tr></thead>
              <tbody>{SET_POINTS.map((sp) => { const x = sweep.battery.find((q) => q.setC === sp), y = sweep.node.find((q) => q.setC === sp); const f = (q?: TradePoint) => (q ? `${q.heaterKJ.toFixed(1)} kJ · ${cc(q.minC, 1)} · ${q.safeH.toFixed(1)} h safe` : "…"); return <tr key={sp}><td className="num">{cc(sp)}</td><td className="num">{f(x)}</td><td className="num">{f(y)}</td></tr>; })}</tbody>
            </table>
          </div>
        </details>
        <div className="l24-traces-inline"><DayTraces {...tracesProps} /></div>
        <p className="ct-small">Try: sun-facing (the engine&apos;s thermostat heats a battery that is already warm), a 2 W heater on a 0.1 W/K mounting (more authority, slower), the edge-to-Sun attitude (no heater needed at all), each loop alone in the table above.</p>
        <div className="ct-grid-2">
          <Launch href="/research/lumped-thermal-networks" title="Study 23: the thermal network" kind="lesson">The faces, frame and inside this study adds the battery to.</Launch>
          <Launch href="/research/eclipse-survival-load-scheduling" title="Study 21: surviving eclipse" kind="lesson">The safe-mode logic the heater&apos;s energy pushes on.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the coupled day." lead="Run live on the day you set. The two extra runs start when this stage is on screen.">
        <div ref={valRef} className="l14-checks">
          {checks.map((x) => <div key={x.name} className={`ctk-check l14-check ${x.pass ? "pass" : "fail"}`}><span className={`ct-chip ${x.pass ? "nominal" : "fault"}`}><i />{x.pass ? "Pass" : "Fail"}</span><span><b>{x.name}</b><small>{x.detail}</small></span><span /></div>)}
          {heavyChecks ? heavyChecks.map((x) => <div key={x.name} className={`ctk-check l14-check ${x.pass ? "pass" : "fail"}`}><span className={`ct-chip ${x.pass ? "nominal" : "fault"}`}><i />{x.pass ? "Pass" : "Fail"}</span><span><b>{x.name}</b><small>{x.detail}</small></span><span /></div>)
            : <div className="ctk-check l14-check"><span className="ct-chip data"><i />Running</span><span><b>The open-loop identity and step halving</b><small>the engine alone against the coupled run with every loop open; both steps halved</small></span><span /></div>}
        </div>
        <Note kind="limitation">The battery pack is one node: its cells, cradles, strips and heater film at one temperature (real cells have an internal gradient of a few kelvin under load). Its mounting conductance and the face and stack joints are assumptions. The engine&apos;s battery efficiency (95 % each way) stays; only the change of the pack&apos;s resistance from 25 °C is added, as I²ΔR at the nominal voltage. A cold battery also holds less charge (Study 18): not applied here. The cells&apos; factor is taken at the datasheet&apos;s irradiance; the cells are at their face&apos;s temperature. The thermostat is read at the start of each engine sub-step (10 s or less). Heater power reaches the cells in full.</Note>
      </Stage>

      <Stage id="research" title="Beyond three loops." lead="Open questions.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Where exactly is the sensor?</h3><p>A thermistor on a cell reads the cell; one on the cradle reads later and lower. Split the battery node in two and find the sensor position that keeps the cells above {cc(setup.setC)} for the least energy.</p><span className="ct-chip warning">Model change (two battery nodes)</span></li>
          <li><h3 className="ct-h3">On–off or proportional?</h3><p>A thermostat switches the full {gTxt(setup.heaterW)} W. A proportional controller (PWM) applies only what is needed. Does it save energy, or only smooth the temperature?</p><span className="ct-chip data">thermal-coupled.ts → a controller hook</span></li>
          <li><h3 className="ct-h3">A fourth loop: cold capacity</h3><p>Study 18&apos;s cells hold less charge when cold. Closing that loop links the battery&apos;s temperature to the time it reaches safe mode directly. How much does it change the {hrs(a.metrics.timeInSafeS)} here?</p><span className="ct-chip data">battery-ageing.ts → simulate.ts</span></li>
          <li><h3 className="ct-h3">Correlate with flight data</h3><p>Heater duty and battery temperature are in most CubeSat telemetry. Fit the battery&apos;s mounting conductance to them: is it identifiable from a day of heater cycles?</p><span className="ct-chip warning">Data needed (flight telemetry)</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}
