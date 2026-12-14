"use client";
// Names, steps and values over the pictures that are not part of the battery's story. Every number is read from the
// engine's runs (data.ts) or from the spacecraft's definition; the words are the ones the voice uses.
import { useRef } from "react";
import { Vector3 } from "three";
import { cues } from "../../../../three/src/concept/cues";
import { LAYERS, PIXEL, REACH, ROAD, TRADE, WATER } from "../../../../three/src/concept/reach";
import { valueAt } from "../../../../three/src/concept/story";
import { clamp01, lerp } from "../../../../three/src/cinema/timeline";
import { Tex } from "../../ui/primitives";
import { At, during, show, useFrames } from "../frames";
import { at as point, Chart, Checks, Figures, Label, mark, Steps } from "../parts";
import { useStory } from "./story";

interface P { n: number }
const ICE = "#9cc9ea", WARM = "#ffc776", INK = "#f6f9fd", fixed = (x: number, y: number, z: number) => { const v = new Vector3(); return () => v.set(x, y, z); };

/** 7. One pass as a story of five steps; the map that ends it. */
export const Operations = ({ n }: P) => { const c = cues(n); return <><Steps n={n} a={1.2} items={[["Observe", c(1)], ["Store", c(1, 0.7)], ["Contact", c(2)], ["Downlink", c(2, 0.6)], ["Map", c(3)]]} /><MapNames n={n} a={c(3, 0.4)} /></>; };
const MapNames = ({ n, a }: P & { a: number }) => (
  <>
    <Label n={n} a={a} x={-420} y={-20} tx={-112} ty={-140} at={fixed(WATER[0], 0, WATER[1])} side="right" tside="mid">Water</Label>
    <Label n={n} a={a + 0.9} x={425} y={-40} tx={136} ty={-92} at={fixed(ROAD[0], 0, ROAD[1])} side="left" tside="mid" colour={WARM}>Road above the water</Label>
  </>
);

/** 8. The three measures, each with its number. */
export function Success({ n }: P) {
  const s = useStory(), c = cues(n);
  return <Figures n={n} a={c(1)} items={[{ name: "Strip of one pass", value: () => "3.4 km" }, { name: "One picture element", from: c(2), value: (f) => `${PIXEL(f.t) || 10} m` }, { name: "Wait for the next contact", from: c(3), value: () => `up to ${Math.round(24 / s.limits.passesPerDay)} h` }]} />;
}

/** 9. The parts arrive in the order of the needs. */
export const Needs = ({ n }: P) => { const c = cues(n); return <Steps n={n} a={c(0) + 0.5} items={[["Payload", c(0) + 0.5], ["Attitude", c(1, 0.24)], ["Computer", c(1, 0.8)], ["Power", c(2, 0.06)], ["Battery", c(2, 0.22)], ["Radio", c(2, 0.42)], ["Structure", c(2, 0.7)]]} />; };

/** 10. Four limits; then what a stronger payload leaves of each orbit's energy. */
export function Limits({ n }: P) {
  const s = useStory(), c = cues(n), T = s.expected.tempC.slice(0, 120), lo = Math.round(Math.min(...T)), hi = Math.round(Math.max(...T)), run = (t: number) => s.trade[Math.min(3, Math.round(TRADE(t) * 3))]!, bar = useRef<HTMLDivElement>(null), most = s.trade[0]!.balanceWh;
  useFrames(n, (f) => { const e = bar.current!, x = TRADE(f.t) * 3, i = Math.min(2, Math.floor(x)), v = lerp(s.trade[i]!.balanceWh, s.trade[i + 1]!.balanceWh, x - i); show(e, during(f.t, c(2) - 0.2)); (e.firstElementChild as HTMLElement).style.transform = `scaleX(${clamp01(v / most).toFixed(4)})`; (e.firstElementChild as HTMLElement).style.background = v < 0.7 ? WARM : ICE; });
  return (
    <>
      <Figures n={n} a={c(1)} b={c(2) - 0.2} className="grid" items={[{ name: "Sunlight in each orbit", value: () => `${Math.round(s.limits.sunMin)} min` }, { name: "Mass", from: c(1, 0.36), value: () => `${s.limits.massKg} kg` }, { name: "Temperature", from: c(1, 0.54), value: () => `${lo < 0 ? "−" : ""}${Math.abs(lo)} to ${hi} °C` }, { name: "Contact each day", from: c(1, 0.72), value: () => `${Math.round(s.limits.passesPerDay * s.limits.passMin)} min` }]} />
      <Figures n={n} a={c(2) - 0.2} className="raised" items={[{ name: "Payload", value: (f) => `${run(f.t).payloadW} W` }, { name: "Energy left after each orbit", value: (f) => `${run(f.t).balanceWh.toFixed(1)} Wh` }]} />
      <div ref={bar} className="cd-meter" style={{ opacity: 0 }}><i /></div>
    </>
  );
}

/** 11. From the camera to everything that it needs, and back to the valley. */
export function Thread({ n }: P) {
  const c = cues(n), end = c(3) - 0.5;
  return (
    <>
      <Label n={n} a={c(0)} b={end} at={point([0, -46, -150], "payload")} x={-470} y={270} tx={-130} ty={190} side="mid">Camera</Label>
      <Label n={n} a={c(1, 0.1)} b={end} at={point([-30, -30, -118], "wheels")} x={-250} y={270} tx={-60} ty={235} side="mid">Pointing</Label>
      <Label n={n} a={c(2, 0.16)} b={end} at={point([-30, -30, -42], "battery")} x={-20} y={270} tx={20} ty={190} side="mid">Power</Label>
      <Label n={n} a={c(2, 0.36)} b={end} at={point([-30, -30, -86], "obc")} x={-20} y={-250} tx={-40} ty={-190} side="mid">Software</Label>
      <Label n={n} a={c(2, 0.66)} b={end} at={point([46, -46, 90])} x={330} y={270} tx={120} ty={235} side="mid">Structure</Label>
    </>
  );
}

export const Digital = ({ n }: P) => { const c = cues(n); return <Steps n={n} a={c(0, 0.7)} className="short" items={[["Shape", c(1)], ["Connections", c(1, 0.3)], ["Behaviour", c(1, 0.68)]]} />; };

/** 14. A phenomenon, its equation, its meaning in words. */
const LAWS = [[String.raw`\ddot{\mathbf r}=-\frac{\mu}{r^{3}}\,\mathbf r`, "Gravity bends the path into an orbit."], [String.raw`P=\eta\,A\,G\cos\theta`, "Sunlight on a panel becomes power."], [String.raw`E(t)=E_0+\int\left(P_{\mathrm{in}}-P_{\mathrm{out}}\right)dt`, "The battery adds up what comes and goes."], [String.raw`m\,c\,\frac{dT}{dt}=\dot Q_{\mathrm{in}}-\dot Q_{\mathrm{out}}`, "Heat in and heat out set the temperature."], [String.raw`\mathbf I\,\dot{\boldsymbol\omega}+\boldsymbol\omega\times\mathbf I\,\boldsymbol\omega=\boldsymbol\tau`, "A torque changes the rotation."]] as const;
export const Laws = ({ n }: P) => { const c = cues(n); return <>{LAWS.map(([tex, why], i) => <At key={why} n={n} a={i ? c(i) + 0.15 : 0.5} b={i < 4 ? c(i + 1) - 0.1 : c(5) - 0.1} className="cd-law"><Tex>{tex}</Tex><p>{why}</p></At>)}</>; };

/** 15. Sizes and features of the closed spacecraft. */
export function Features({ n }: P) {
  const c = cues(n);
  return (
    <>
      <Label n={n} a={c(1)} b={c(1, 0.5)} at={point([36, -50.5, 168])} x={420} y={250} tx={110} ty={210} side="mid" small="340.5 mm">Length</Label>
      <Label n={n} a={c(1, 0.26)} b={c(1, 0.76)} at={point([-46, 0, 20], "solar-mx")} x={-60} y={280} tx={-50} ty={235} side="mid" small="On every long side">Solar panels</Label>
      <Label n={n} a={c(1, 0.5)} b={c(2)} at={point([0, 0, -170], "payload")} x={-430} y={250} tx={-120} ty={190} side="mid">Payload opening</Label>
      <Label n={n} a={c(1, 0.7)} b={c(2) + 1} at={point([0, 110, 169])} x={430} y={-250} tx={110} ty={-190} side="mid" small="170 mm each">Antennas</Label>
    </>
  );
}

export const Network = ({ n }: P) => { const c = cues(n); return <Steps n={n} a={c(1) - 0.4} className="short" items={[["Power", c(1)], ["Sensors and commands", c(2)], ["Payload data", c(3)]]} />; };

/** 18. Four states of one board, then three conditions. */
export function Machine({ n }: P) {
  const c = cues(n);
  return (
    <>
      <Steps n={n} a={c(0)} b={c(4)} items={[["Shape", c(1)], ["Circuit", c(2)], ["Board", c(2, 0.5)], ["Fit", c(3)]]} />
      <Label n={n} a={c(1, 0.3)} b={c(2)} at={point([47.9, -45, -87], "obc")} x={430} y={120} tx={100} ty={150} side="left" tside="mid" small="The PC/104 board outline">95.9 × 90.2 mm</Label>
      <Checks n={n} items={[["Mechanical", c(4, 0.48)], ["Electrical", c(4, 0.66)], ["Thermal", c(4, 0.8)]]} />
    </>
  );
}

/** 19. What is inside the pack; then one orbit of its charge, on the engine's clock. */
export function Energy({ n }: P) {
  const s = useStory(), c = cues(n);
  return (
    <>
      <Steps n={n} a={c(1) - 0.2} b={c(2) - 0.2} items={[["Two cells", c(1)], ["Fuse", c(1, 0.26)], ["Protection circuit", c(1, 0.42)], ["Sensors", c(1, 0.68)]]} />
      <Chart n={n} a={c(2)} x={[0.1, 1.34]} y={[0.8, 1.01]} bands={s.expected} from={["Battery charge, 80 to 100 %", "One orbit"]} lines={[{ id: "soc", trace: s.expected, colour: INK, width: 3, span: (t) => [0.1, REACH[19](t)], head: true }]} />
    </>
  );
}

export function Computer({ n }: P) {
  const c = cues(n);
  return (
    <>
      <Label n={n} a={c(1, 0.2)} at={point([-6, 12, -86], "obc")} x={20} y={290} tx={70} ty={235} side="mid" small="Runs the flight software">Processor</Label>
      <Label n={n} a={c(1, 0.38)} at={point([14.4, 24, -85], "obc")} x={-430} y={230} tx={-110} ty={195} side="mid" small="Keeps program and data">Memory</Label>
      <Label n={n} a={c(1, 0.62)} at={point([2, -42.4, -80], "obc")} x={470} y={-190} tx={110} ty={-190} side="mid" small="Joins the boards">Stack connector</Label>
    </>
  );
}

export const Loop = ({ n }: P) => { const c = cues(n); return <Steps n={n} a={c(0)} items={[["Sensor", c(1)], ["Interface", c(1, 0.5)], ["Driver", c(2)], ["Firmware", c(2, 0.5)], ["Flight software", c(3)], ["Command", c(3, 0.66)], ["Wheel", c(4)]]} />; };

/** 23. The battery crosses two limits; the rules answer. */
export function Autonomy({ n }: P) {
  const s = useStory(), c = cues(n), soc = (t: number) => valueAt(s.drain, "soc", REACH[23](t)), mode = (v: number) => (v < s.safeSoc ? "Safe mode" : v < s.reserve ? "Payload off" : "Normal"), pc = (v: number) => `${Math.round(v * 100)} %`;
  return (
    <>
      <Figures n={n} a={c(0)} b={c(2, 0.7)} items={[{ name: "Battery", value: (f) => pc(soc(f.t)) }, { name: "Mode", value: (f) => mode(soc(f.t)) }]} />
      <At n={n} a={c(2, 0.8)} className="cd-rules"><p><span>Below {pc(s.reserve)}</span>the payload is switched off</p><p><span>Below {pc(s.safeSoc)}</span>safe mode begins</p></At>
    </>
  );
}

/** 27 to 29. The command path. */
export function Stranger({ n }: P) { const c = cues(n); return <><Label n={n} a={c(1)} x={-470} y={225} tx={-190} ty={200} line={false} colour={ICE}>Ground station</Label><Label n={n} a={c(1, 0.62)} x={560} y={225} tx={196} ty={240} side="right" line={false} colour={WARM}>Unknown sender</Label></>; }
export function Gates({ n }: P) {
  const c = cues(n), b = c(2);
  return (
    <>
      <Label n={n} a={c(1)} b={b} at={mark("gate0")} x={-470} y={-190} tx={-130} ty={-210} side="mid">Who sent it?</Label>
      <Label n={n} a={c(1, 0.28)} b={b} at={mark("gate1")} x={-170} y={-230} tx={-20} ty={-250} side="mid">Was it changed?</Label>
      <Label n={n} a={c(1, 0.6)} b={b} at={mark("gate2")} x={130} y={-270} tx={100} ty={-210} side="mid">Allowed, now?</Label>
      <Label n={n} a={c(2, 0.36)} at={mark("gate0")} x={-420} y={-190} tx={-100} ty={-210} side="mid" colour={WARM} small="Nothing on board changes">The command stops here</Label>
    </>
  );
}
export const Layers = ({ n }: P) => <Steps n={n} a={LAYERS[0] - 0.6} items={[["Ground system", LAYERS[0]], ["Link", LAYERS[1]], ["Software", LAYERS[2]], ["Operations", LAYERS[3]], ["Monitoring", LAYERS[4]]]} />;

export function Evidence({ n }: P) { const c = cues(n); return <><Label n={n} a={c(1)} x={430} y={215} tx={190} ty={200} side="right" line={false} small="What to expect">Model</Label><Label n={n} a={c(1, 0.5)} x={-430} y={215} tx={-190} ty={200} line={false} small="What is true">Hardware</Label></>; }
export const Tests = ({ n }: P) => { const c = cues(n); return <Steps n={n} a={c(0)} items={[["Assembly", c(0)], ["Vibration", c(1)], ["Thermal vacuum", c(2)], ["Radio", c(3)], ["Comparison", c(4)]]} />; };
export const Reviews = ({ n }: P) => { const c = cues(n); return <Checks n={n} className="high" items={[["Concept review", c(0, 0.36)], ["Design review", c(0, 0.6)], ["Readiness review", c(0, 0.86)]]} />; };
export function Deployer({ n }: P) {
  const c = cues(n);
  return (
    <>
      <Label n={n} a={c(0, 0.55)} b={c(1)} at={mark("rail")} x={40} y={270} tx={40} ty={210} side="mid">Rails</Label>
      <Label n={n} a={c(0, 0.7)} b={c(1)} at={mark("spring")} x={-380} y={270} tx={-120} ty={210} side="mid">Spring</Label>
      <Label n={n} a={c(0, 0.85)} b={c(1)} at={mark("door")} x={440} y={-200} tx={120} ty={-160} side="mid">Door</Label>
    </>
  );
}

/** Speed of the reference orbit, from its period: v = (2πμ / T)^(1/3). */
const speed = (T: number) => Math.cbrt((2 * Math.PI * 398600.4418) / T);
export function Speed({ n }: P) { const s = useStory(), c = cues(n); return <Figures n={n} a={c(2) - 0.2} className="big" items={[{ name: "Speed of the orbit", value: () => `${speed(s.periodS).toFixed(1)} km/s` }]} />; }
export const Wake = ({ n }: P) => { const c = cues(n); return <Steps n={n} a={c(0)} items={[["Power", c(0)], ["Computer", c(0, 0.28)], ["Antennas", c(1)], ["Rotation stops", c(2)], ["Panels to the Sun", c(2, 0.7)]]} />; };

/** 38. The first values beside the predicted ones. */
export function Hello({ n }: P) {
  const s = useStory(), c = cues(n), text = (v: number, d: number, u: string) => `${v.toFixed(d).replace("-", "−")} ${u}`.replace(" °", u === "°" ? "°" : " °");
  return (
    <div className="cd-hello">
      <At n={n} a={c(2) - 0.2} className="ground"><span /></At>
      <At n={n} a={c(2)} className="row head"><span /><span>Received</span></At>
      <At n={n} a={c(3)} className="row head model"><span /><span>Predicted</span></At>
      {s.hello.map((h, i) => <div className="row" key={h.name}><At n={n} a={c(2, 0.3 + 0.22 * i)} as="span">{h.name}</At><At n={n} a={c(2, 0.3 + 0.22 * i) + 0.15} as="span" className="v">{text(h.received, h.digits, h.unit)}</At><At n={n} a={c(3, 0.15 + 0.1 * i)} as="span" className="v m">{text(h.predicted, h.digits, h.unit)}</At></div>)}
    </div>
  );
}

/** 39. One orbit of the battery and the temperature, drawn as the spacecraft flies it. */
export function Orbit({ n }: P) {
  const s = useStory(), c = cues(n), x = (t: number) => REACH[39](t), i = (t: number) => Math.round(x(t) / s.expected.dx), tr = s.expected;
  return (
    <>
      <Figures n={n} a={c(1) - 0.2} className="top" items={[{ name: "Now", value: (f) => (tr.contact[i(f.t)] ? "Contact" : tr.shadow[i(f.t)] ? "Shadow" : "Sunlight") }, { name: "Temperature", value: (f) => { const v = valueAt(tr, "tempC", x(f.t)); return `${v < -0.5 ? "−" : ""}${Math.abs(Math.round(v))} °C`; } }]} />
      <Chart n={n} a={c(1) - 0.2} x={[3.7, 5.32]} y={[0.8, 1.01]} bands={tr} from={["Battery charge, 80 to 100 %", "Time"]} lines={[{ id: "soc", trace: tr, colour: INK, width: 3, span: (t) => [3.7, x(t)], head: true }]} />
    </>
  );
}

export function Delivery({ n }: P) { const c = cues(n); return <><Steps n={n} a={c(1) - 0.2} b={c(3)} items={[["Light", c(1)], ["Image", c(1, 0.22)], ["Memory", c(1, 0.72)], ["Downlink", c(2)], ["Map", c(2, 0.36)]]} /><MapNames n={n} a={c(2, 0.62)} /></>; }
export function Around({ n }: P) {
  const c = cues(n);
  return <><Label n={n} a={c(2)} x={640} y={-90} tx={0} ty={-190} side="right" tside="mid" line={false} small="Low orbits, tracked from the ground">Satellites and debris</Label><Label n={n} a={c(3, 0.14)} x={640} y={60} tx={0} ty={210} side="right" tside="mid" line={false} small="Strongest far above this orbit">Radiation belts</Label></>;
}
export function Conjunction({ n }: P) {
  const c = cues(n), b = c(2, 0.6);
  return (
    <>
      <Label n={n} a={1.4} b={b} at={mark("craft")} x={430} y={110} tx={110} ty={160} side="left" tside="mid">This spacecraft</Label>
      <Label n={n} a={2.2} b={b} at={mark("other")} x={430} y={-250} tx={110} ty={-170} side="left" tside="mid">Tracked object</Label>
      <Label n={n} a={c(1, 0.2)} b={c(2)} x={-590} y={110} tx={0} ty={215} side="left" tside="mid" line={false} small="Smaller with every new measurement">Uncertainty of each position</Label>
      <Steps n={n} a={c(3) - 0.2} b={c(4) + 2} items={[["Share positions", c(3, 0.08)], ["Coordinate", c(3, 0.36)], ["Change attitude and drag", c(3, 0.56)], ["Prepare", c(3, 0.9)]]} />
    </>
  );
}
