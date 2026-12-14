"use client";
// The digital spacecraft and its parts: labels that name what the picture shows.
import { useRef } from "react";
import { cues } from "../../../../three/src/concept/cues";
import { lerp, seg } from "../../../../three/src/cinema/timeline";
import { at as point, Label } from "../parts";
import { during, show, useFrames } from "../frames";

/** The name stands in the middle first, then takes the headline's place. */
export function Twin({ n }: { n: number }) {
  const c = cues(n), ref = useRef<HTMLHeadingElement>(null);
  useFrames(n, (f) => {
    const e = ref.current!, k = seg(f.t, c(1) + 0.4, c(1) + 2), size = f.tall ? 74 : 148, small = f.tall ? 35 : 60, s = lerp(1, small / size, k); show(e, during(f.t, c(0) - 0.4, undefined, 1.1));
    const x0 = (f.W - e.offsetWidth) / 2, y0 = (f.H - e.offsetHeight) / 2, x1 = (f.tall ? 26 : 96) * f.u, y1 = (f.tall ? 30 : 60) * f.u;
    e.style.transform = `translate(${lerp(x0, x1, k).toFixed(1)}px, ${lerp(y0, y1, k).toFixed(1)}px) scale(${s.toFixed(4)})`;
  });
  return (
    <>
      <h1 ref={ref} className="cd-twin" style={{ position: "absolute", left: 0, top: 0, margin: 0, transformOrigin: "0 0", opacity: 0 }}>CubeTwin</h1>
      <Label n={n} a={c(2, 0.12)} b={c(3) + 1} x={-370} y={0} tx={-190} ty={250} side="right" small="Geometry, wiring, parts">Hardware</Label>
      <Label n={n} a={c(2, 0.4)} b={c(3) + 1} x={370} y={0} tx={190} ty={250} side="left" small="Orbit, power, heat, motion">Models</Label>
    </>
  );
}

/** Each part is named while the voice speaks of it. */
export function Inside({ n }: { n: number }) {
  const c = cues(n), a = (i: number, k = 0) => c(i, k) + 0.1;
  return (
    <>
      <Label n={n} a={a(1)} b={c(2) + 0.2} at={point([-46, -46, 60])} x={330} y={300} tx={90} ty={230} side="mid" small="Carries the load">Frame</Label>
      <Label n={n} a={a(2)} b={c(3) + 0.2} at={point([-34, -34, -72], "eps")} x={-190} y={300} tx={-120} ty={200} side="mid" small="Converts and shares energy">Power board</Label>
      <Label n={n} a={a(2, 0.38)} b={c(3) + 0.2} at={point([-34, -34, -88], "obc")} x={-480} y={300} tx={-110} ty={250} side="mid" small="Makes decisions">Computer</Label>
      <Label n={n} a={a(2, 0.7)} b={c(3) + 0.2} at={point([-34, -34, -24], "radio")} x={110} y={300} tx={110} ty={200} side="mid" small="Speaks to Earth">Radio</Label>
      <Label n={n} a={a(3)} b={c(4) + 0.2} at={point([-30, -30, -42], "battery")} x={0} y={300} tx={60} ty={220} side="mid" small="Two cells for the dark">Battery</Label>
      <Label n={n} a={a(4)} b={c(4, 0.85)} at={point([-28, -28, -128], "wheels")} x={-440} y={300} tx={-90} ty={240} side="mid" small="Turn the spacecraft from the inside">Reaction wheels</Label>
      <Label n={n} a={a(5, 0.3)} at={point([0, -40, -150], "payload")} x={-400} y={285} tx={-120} ty={200} side="mid" small="The reason for the flight">Payload</Label>
      <Label n={n} a={a(5, 0.6)} at={point([-40, 0, -90], "solar-mx")} x={-500} y={-250} tx={-120} ty={-250} side="mid" small="Sunlight into current">Solar panels</Label>
      <Label n={n} a={a(5, 0.9)} at={point([0, -40, 168], "antenna")} x={430} y={285} tx={130} ty={220} side="mid" small="Four tapes that open in orbit">Antennas</Label>
    </>
  );
}
