"use client";
// The battery's line, from the rehearsal to the recovery. Every line is a run of the engine (data.ts).
import { createContext, useContext, useRef } from "react";
import { cues } from "../../../../three/src/concept/cues";
import { REACH, REHEARSE } from "../../../../three/src/concept/reach";
import type { Story } from "../../../../three/src/concept/story";
import { seg } from "../../../../three/src/cinema/timeline";
import { At, during, show, useFrames } from "../frames";
import { Chart, Checks, type Line } from "../parts";

export const StoryContext = createContext<Story | null>(null);
export const useStory = () => useContext(StoryContext)!;
const INK = "#f6f9fd", ICE = "#9cc9ea", WARM = "#ffc776", DIM = "#8ea3bb", pc = (v: number) => `${Math.round(v * 100)} %`;

export function Rehearsal({ n }: { n: number }) {
  const s = useStory(), c = cues(n), passes = useRef<HTMLDivElement>(null);
  const lines: Line[] = [
    { id: "cold", trace: s.rehearsal.cold, colour: ICE, span: (t) => [0, REHEARSE.cold(t)], name: "Colder", nameAt: [3.02, 0.9], nameFrom: c(1, 0.4) },
    { id: "panel", trace: s.rehearsal.panel, colour: WARM, span: (t) => [0, REHEARSE.panel(t)], name: "Weak panel", nameAt: [3.02, 0.79], nameFrom: c(1, 0.64) },
    { id: "nominal", trace: s.expected, colour: INK, width: 3, span: (t) => [0, REHEARSE.nominal(t)], name: "Normal orbit", nameAt: [0.02, 0.915], nameFrom: c(1, 0.1) },
  ];
  const at = s.expected.contact.reduce<number[]>((a, v, i) => (v && !s.expected.contact[i - 1] ? [...a, i * s.expected.dx] : a), []).filter((x) => x < 5);
  useFrames(n, (f) => show(passes.current, during(f.t, c(1, 0.76))));
  return (
    <Chart n={n} a={c(1) - 0.3} x={[0, 5]} y={[0.7, 1.01]} lines={lines} bands={s.expected} className="with-passes" from={["Battery charge, 70 to 100 %", "Five orbits"]}>
      <div ref={passes} className="cd-passes" style={{ opacity: 0 }}>{at.map((x, i) => <span key={x} data-lost={i > 0 || undefined} style={{ left: `${x * 20}%` }}>{i > 0 ? "Contact missed" : "Contact"}</span>)}</div>
    </Chart>
  );
}

export function Failure({ n }: { n: number }) {
  const s = useStory(), c = cues(n), to = (t: number) => REACH[26](t);
  return (
    <Chart n={n} a={1.1} x={[0, 8]} y={[0.12, 1.03]} bands={s.drain} from={["Battery charge", "Orbits"]}
      limits={[{ soc: s.reserve, name: `${pc(s.reserve)}: the payload stops`, from: c(3, 0.2) }, { soc: s.safeSoc, name: `${pc(s.safeSoc)}: safe mode`, end: true, from: c(3, 0.6) }]}
      lines={[{ id: "exp", trace: s.expected, colour: DIM, span: (t) => [0, to(t)], name: "Expected", nameAt: [5.9, 0.89], nameFrom: c(2, 0.2) }, { id: "drain", trace: s.drain, colour: WARM, width: 3.4, span: (t) => [0, to(t)], head: true, name: `${s.extraW} W too much`, nameAt: [3.55, 0.74], nameFrom: c(2, 0.4) }]} />
  );
}

export function Differs({ n }: { n: number }) {
  const s = useStory(), c = cues(n);
  return (
    <Chart n={n} a={0.8} x={[0, 3.6]} y={[0.55, 1.03]} bands={s.expected} from={["Battery charge", "Orbits"]} dots={{ data: s.received, to: REACH[42] }}
      lines={[{ id: "exp", trace: s.expected, colour: INK, span: (t) => [0, Math.min(3.6, REACH[42](t) + 0.25)], name: "Predicted", nameAt: [2.02, 0.93], nameFrom: c(1) }, { id: "none", trace: s.drain, colour: WARM, span: () => [0, 0], name: "Received", nameAt: [2.62, 0.80], nameFrom: c(1, 0.5) }]} />
  );
}

const WHY = { sun: "Weaker sunlight?", age: "An ageing battery?", cold: "A colder battery?", sensor: "A sensor that is wrong?", load: "A load that should be off?" } as const;
export function Suspects({ n }: { n: number }) {
  const s = useStory(), c = cues(n), starts = [0, 0.18, 0.37, 0.53, 0.72].map((k) => c(2, k)), end = c(3), words = useRef<HTMLDivElement>(null);
  const strength = (i: number) => (t: number) => { const a = starts[i]!, b = starts[i + 1] ?? 1e9, last = i === 4; return last ? 1 : 1 - 0.78 * seg(t, b - 0.2, b + 0.3) - 0.12 * seg(t, end, end + 1) * (t > a ? 1 : 0); };
  useFrames(n, (f) => { const e = words.current!; const now = f.t < starts[0]! - 0.2 ? -1 : starts.findLastIndex((x) => f.t >= x - 0.2); show(e, during(f.t, starts[0]! - 0.2)); if (now >= 0 && e.dataset.now !== String(now)) { e.dataset.now = String(now); const h = s.hypotheses[now]!; e.children[0]!.textContent = WHY[h.id]; e.children[1]!.textContent = now === 4 ? `Within ${(h.rms * 100).toFixed(1)} points of every value` : `${Math.round(h.rms * 100)} points away`; } });
  return (
    <Chart n={n} a={0.8} x={[0, 3.6]} y={[0.55, 1.03]} bands={s.expected} from={["Battery charge", "Orbits"]} dots={{ data: s.received, to: () => s.now + 1e-6 }}
      lines={s.hypotheses.map((h, i) => ({ id: h.id, trace: h.trace, colour: i === 4 ? ICE : INK, width: i === 4 ? 3.4 : 2.4, span: (t: number) => [s.onset, s.onset + 2.6 * seg(t, starts[i]!, starts[i]! + 0.9)] as const, k: strength(i) }))}>
      <div ref={words} className="cd-why" style={{ opacity: 0 }}><b /><span /></div>
    </Chart>
  );
}

export function Recovery({ n }: { n: number }) {
  const s = useStory(), c = cues(n), [nothing, reduce, safe] = s.options as [Story["options"][0], Story["options"][0], Story["options"][0]], plan = (a: number) => (t: number) => [s.act, s.act + 4.5 * seg(t, a, a + 1.1)] as const, go = c(3);
  const off = (t: number) => 1 - 0.8 * seg(t, c(1, 0.6), c(1, 1)) - 0.2 * seg(t, go, go + 1);
  return (
    <>
      <Checks n={n} items={[["Limits checked", c(1)], ["Plan approved by a person", c(1, 0.6)], ["Command authenticated", c(2, 0.2)]]} b={c(3, 0.9)} />
      <Chart n={n} a={0.8} x={[2, 8.5]} y={[0.1, 1.03]} bands={s.drain} from={["Battery charge", "Orbits"]} dots={{ data: s.received.filter((r) => r.x >= 2), to: () => 9 }}
        limits={[{ soc: s.reserve, name: `${pc(s.reserve)} reserve` }]}
        lines={[
          { id: "nothing", trace: nothing.trace, colour: WARM, dash: "7 7", span: plan(c(0, 0.36)), k: off, name: "Do nothing", nameAt: [7.02, 0.19], nameFrom: c(0, 0.45) },
          { id: "reduce", trace: reduce.trace, colour: ICE, dash: "7 7", span: plan(c(0, 0.54)), name: "Reduce the load", nameAt: [5.05, 0.93], nameFrom: c(0, 0.6) },
          { id: "safe", trace: safe.trace, colour: INK, dash: "7 7", span: plan(c(0, 0.74)), k: off, name: "Safe mode", nameAt: [7.6, 0.53], nameFrom: c(0, 0.85) },
          { id: "real", trace: reduce.trace, colour: ICE, width: 4, span: (t) => [s.act, REACH[44](t)], head: true },
        ]} />
      <At n={n} a={c(5)} className="cd-aside">Closing the loop with a real spacecraft is our research.</At>
    </>
  );
}
