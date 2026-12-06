"use client";
// Lesson 08's signal-chain view: one battery-temperature reading travelling from the thermistor to
// telemetry, drawn from the engine's sensor-chain model (packages/core/src/sensors.ts).
//   · the chain, with the live value at every stage and a sample travelling along it;
//   · the divider curve V(T) over −40…85 °C and the ADC staircase around the operating point;
//   · the I²C register read on the wire (SCL, SDA), its data bytes carrying the ADC code.
// Nothing here is decorative: every bit, step and voltage is computed from the chain parameters.
// Layout follows the space it is given: wide (full screen, landscape), tall (the journey column),
// or one panel at a time on phones (the panel the current stage talks about).
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { codeVoltage, dividerResistance, dividerVoltage, measureTemperature, ntcResistance, ntcTemperature, type ChainParams } from "../../../../core/src/sensors";

const K = 273.15;
/** Example 7-bit address: the hardware registry assigns no I²C addresses (stated on the figure). */
export const EXAMPLE_ADDRESS = 0x2a;
const REG = 0x00;

type Bit = { v: 0 | 1; role: "addr" | "rw" | "ack" | "reg" | "data" | "nack" };
interface Frame { label: string; bits: Bit[] }

/** The five-byte read (address+W, register, repeated start, address+R, MSB, LSB) as bits on SDA. */
export function i2cFrames(code: number): Frame[] {
  const byte = (x: number, role: Bit["role"]) => Array.from({ length: 8 }, (_, i) => ({ v: ((x >> (7 - i)) & 1) as 0 | 1, role }));
  const addrW = byte(EXAMPLE_ADDRESS << 1, "addr").map((b, i) => (i === 7 ? { ...b, role: "rw" as const } : b));
  const addrR = byte((EXAMPLE_ADDRESS << 1) | 1, "addr").map((b, i) => (i === 7 ? { ...b, role: "rw" as const } : b));
  const ack: Bit = { v: 0, role: "ack" }, nack: Bit = { v: 1, role: "nack" };
  return [
    { label: "address · W", bits: [...addrW, ack] },
    { label: "register", bits: [...byte(REG, "reg"), ack] },
    { label: "address · R", bits: [...addrR, ack] },
    { label: "data MSB", bits: [...byte(code >> 8, "data"), ack] },
    { label: "data LSB", bits: [...byte(code & 0xff, "data"), nack] },
  ];
}

export type ChainPanel = "chain" | "curves" | "wire";

function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [box, setBox] = useState({ w: 560, h: 760 });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => { if (e) setBox({ w: e.contentRect.width, h: e.contentRect.height }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box] as const;
}

export default function SignalChain({ p, tC, i2cS, fsclKHz, reduced, panel = "chain" }: { p: ChainParams; tC: number; i2cS: number; fsclKHz: number; reduced: boolean; panel?: ChainPanel }) {
  const uid = useId().replace(/:/g, "");
  const [ref, box] = useBox<HTMLDivElement>();
  const m = measureTemperature(tC + K, p);
  const layout: "wide" | "tall" | "phone" = box.w < 560 ? "phone" : box.w / Math.max(1, box.h) > 1.25 ? "wide" : "tall";

  /* ------------------------------------------------ panels, each drawn at an origin and size */
  const stages = [
    { k: "Temperature", v: `${tC.toFixed(1)} °C`, s: "battery cells" },
    { k: "Thermistor", v: `${(m.rOhm / 1000).toFixed(2)} kΩ`, s: "battery:RT1" },
    { k: "Divider", v: `${m.v.toFixed(3)} V`, s: `R_fix ${(p.rFixedOhm / 1000).toFixed(0)} kΩ` },
    { k: "ADC", v: `${m.code}`, s: `eps:U701 · ${p.adcBits} bit` },
    { k: "Driver", v: `${(m.tqK - K).toFixed(2)} °C`, s: "eps:U801" },
    { k: "Telemetry", v: `${(m.tqK - K).toFixed(2)} °C`, s: "obc:U1 via I²C" },
  ];
  function chain(x0: number, y0: number, w: number, cols: number): { el: ReactNode; h: number } {
    const rows = Math.ceil(stages.length / cols), gap = 12, bw = (w - gap * (cols - 1)) / cols, bh = 78;
    const at = (i: number) => ({ x: x0 + (i % cols) * (bw + gap), y: y0 + Math.floor(i / cols) * (bh + gap) });
    const centres = stages.map((_, i) => ({ x: at(i).x + bw / 2, y: at(i).y + bh / 2 }));
    const path = `M ${centres.map((c) => `${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" L ")}`;
    return {
      h: rows * bh + (rows - 1) * gap,
      el: (
        <g>
          <path d={path} className="l08-cv-link" />
          {stages.map((s, i) => (
            <g key={s.k} transform={`translate(${at(i).x} ${at(i).y})`} className="l08-cv-node">
              <rect width={bw} height={bh} rx="14" />
              <text x={bw / 2} y="21" textAnchor="middle" className="k">{s.k}</text>
              <text x={bw / 2} y="47" textAnchor="middle" className="v">{s.v}</text>
              <text x={bw / 2} y="66" textAnchor="middle" className="s">{s.s}</text>
            </g>
          ))}
          {!reduced && <circle r="5" className="l08-cv-pulse"><animateMotion dur="3.6s" repeatCount="indefinite" path={path} /></circle>}
        </g>
      ),
    };
  }

  function divider(x0: number, y0: number, w: number, h: number): ReactNode {
    const ax = x0 + 34, aw = w - 40;
    const tAxis = (t: number) => ax + ((t + 40) / 125) * aw;
    const vAxis = (v: number) => y0 + h - (v / p.vRefV) * h;
    const d = Array.from({ length: 126 }, (_, i) => -40 + i).map((t, i) => `${i ? "L" : "M"} ${tAxis(t).toFixed(1)} ${vAxis(dividerVoltage(ntcResistance(t + K, p), p)).toFixed(1)}`).join(" ");
    const tSweet = ntcTemperature(p.rFixedOhm, p) - K; // steepest where R(T) = R_fix
    return (
      <g className="l08-cv-axes">
        <text x={x0} y={y0 - 12} className="h">Divider voltage V(T) · {(p.rFixedOhm / 1000).toFixed(0)} kΩ fixed resistor</text>
        <line x1={ax} y1={y0 + h} x2={ax + aw} y2={y0 + h} /><line x1={ax} y1={y0} x2={ax} y2={y0 + h} />
        {[-40, 0, 40, 85].map((t) => <text key={t} x={tAxis(t)} y={y0 + h + 15} textAnchor="middle" className="t">{t} °C</text>)}
        {[0, p.vRefV].map((v) => <text key={v} x={ax - 5} y={vAxis(v) + 4} textAnchor="end" className="t">{v.toFixed(1)} V</text>)}
        {tSweet > -40 && tSweet < 85 && <><line x1={tAxis(tSweet)} y1={y0} x2={tAxis(tSweet)} y2={y0 + h} className="sweet" /><text x={tAxis(tSweet) + 5} y={y0 + 11} className="t">steepest · R = R_fix · {tSweet.toFixed(0)} °C</text></>}
        <path d={d} className="curve" />
        <circle cx={tAxis(tC)} cy={vAxis(m.v)} r="6" className="op" />
      </g>
    );
  }

  function stairs(x0: number, y0: number, w: number, h: number): ReactNode {
    const ax = x0 + 40, aw = w - 46;
    const codes = Array.from({ length: 11 }, (_, i) => m.code - 5 + i).filter((c) => c > 0 && c < 2 ** p.adcBits - 1);
    const tOf = (c: number) => ntcTemperature(dividerResistance(codeVoltage(c, p), p), p) - K; // reconstructed temperature of a code
    const tLo = Math.min(...codes.map(tOf)), tHi = Math.max(...codes.map(tOf)), span = Math.max(1e-6, tHi - tLo);
    const X = (t: number) => ax + ((t - tLo) / span) * aw;
    const cLo = codes[0] ?? 0, cHi = codes.at(-1) ?? 1;
    const Y = (c: number) => y0 + h - ((c - cLo) / Math.max(1, cHi - cLo)) * h;
    const tx = X(tC);
    return (
      <g className="l08-cv-axes">
        <text x={x0} y={y0 - 12} className="h">ADC codes near {tC.toFixed(0)} °C · one step = one code</text>
        <line x1={ax} y1={y0 + h} x2={ax + aw} y2={y0 + h} /><line x1={ax} y1={y0} x2={ax} y2={y0 + h} />
        {codes.map((c) => { const a = (tOf(c) + tOf(c - 1)) / 2, b = (tOf(c) + tOf(c + 1)) / 2; return <line key={c} x1={Math.max(ax, X(Math.min(a, b)))} x2={Math.min(ax + aw, X(Math.max(a, b)))} y1={Y(c)} y2={Y(c)} className={c === m.code ? "stair on" : "stair"} />; })}
        <line x1={tx} y1={y0} x2={tx} y2={y0 + h} className="truth" />
        <text x={ax} y={y0 + h + 15} className="t">{tLo.toFixed(2)} °C</text>
        <text x={ax + aw} y={y0 + h + 15} textAnchor="end" className="t">{tHi.toFixed(2)} °C</text>
        <text x={ax - 5} y={Y(m.code) + 4} textAnchor="end" className="t">{m.code}</text>
        <text x={tx > ax + aw - 110 ? tx - 5 : tx + 5} y={y0 + 11} className="t" textAnchor={tx > ax + aw - 110 ? "end" : "start"}>true {tC.toFixed(1)} °C</text>
      </g>
    );
  }

  function wire(x0: number, y0: number, w: number): { el: ReactNode; h: number } {
    const frames = i2cFrames(m.code);
    const nBits = frames.reduce((n, f) => n + f.bits.length, 0) + 3; // + start, repeated start, stop
    const ax = x0 + 34, bitW = (w - 34) / nBits, yScl = y0 + 26, ySda = y0 + 70, hi = 12;
    let x = ax;
    const segs: { x: number; w: number; frame?: string; bit?: Bit; cond?: "S" | "Sr" | "P" }[] = [];
    segs.push({ x, w: bitW, cond: "S" }); x += bitW;
    frames.forEach((f, fi) => {
      if (fi === 2) { segs.push({ x, w: bitW, cond: "Sr" }); x += bitW; }
      f.bits.forEach((b, bi) => { segs.push({ x, w: bitW, bit: b, frame: bi === 0 ? f.label : undefined }); x += bitW; });
    });
    segs.push({ x, w: bitW, cond: "P" });
    const sda = segs.map((s) => {
      if (s.cond === "S" || s.cond === "Sr") return `M ${s.x} ${ySda - hi} H ${s.x + s.w / 2} V ${ySda + hi} H ${s.x + s.w}`;
      if (s.cond === "P") return `M ${s.x} ${ySda + hi} H ${s.x + s.w / 2} V ${ySda - hi} H ${s.x + s.w}`;
      const y = s.bit!.v ? ySda - hi : ySda + hi;
      return `M ${s.x} ${y} H ${s.x + s.w}`;
    }).join(" ");
    const scl = segs.map((s) => s.cond ? `M ${s.x} ${yScl - hi} H ${s.x + s.w}` : `M ${s.x} ${yScl + hi} H ${s.x + s.w / 4} V ${yScl - hi} H ${s.x + (3 * s.w) / 4} V ${yScl + hi} H ${s.x + s.w}`).join(" ");
    const narrow = w < 500;
    return {
      h: 128,
      el: (
        <g className="l08-cv-wave">
          <text x={x0} y={y0 - 4} className="h">I²C read · {frames.length} bytes · {(i2cS * 1000).toFixed(2)} ms at {fsclKHz} kHz · example address 0x{EXAMPLE_ADDRESS.toString(16).toUpperCase()}</text>
          <text x={ax - 6} y={yScl + 4} textAnchor="end" className="t">SCL</text>
          <text x={ax - 6} y={ySda + 4} textAnchor="end" className="t">SDA</text>
          {segs.filter((s) => s.bit?.role === "data").map((s, i) => <rect key={i} x={s.x} y={ySda - hi - 4} width={s.w} height={hi * 2 + 8} className="databand" />)}
          <path d={scl} className="scl" />
          <path d={sda} className="sda" />
          {segs.filter((s) => s.cond).map((s, i) => <text key={`c${i}`} x={s.x + s.w / 2} y={ySda - hi - 7} textAnchor="middle" className="cond">{s.cond}</text>)}
          {segs.filter((s) => s.frame && (!narrow || s.bit?.role === "data")).map((s, i) => (
            <text key={`f${i}`} x={s.x + 1} y={ySda + hi + 18} className="t">{narrow ? s.frame!.replace("data ", "") : s.frame}</text>
          ))}
          <text x={x0} y={ySda + hi + 36} className="t">{narrow ? "Shaded" : "Shaded bits"}: ADC code {m.code} = 0x{m.code.toString(16).toUpperCase().padStart(4, "0")}{narrow ? ", MSB first" : ", most significant byte first"}</text>
        </g>
      ),
    };
  }

  /* ------------------------------------------------ layouts */
  let W: number, H: number, body: ReactNode;
  if (layout === "wide") {
    W = 960;
    const c = chain(20, 20, W - 40, 6);
    const yC = 20 + c.h + 50;
    const wv = wire(20, yC + 190, W - 40);
    H = yC + 190 + wv.h + 10;
    body = <>{c.el}{divider(20, yC, 440, 150)}{stairs(500, yC, 440, 150)}{wv.el}</>;
  } else if (layout === "tall") {
    W = 560;
    const c = chain(14, 14, W - 28, 3);
    let y = 14 + c.h + 46;
    const d = divider(14, y, W - 28, 150); y += 150 + 52;
    const s = stairs(14, y, W - 28, 130); y += 130 + 52;
    const wv = wire(14, y, W - 28);
    H = y + wv.h;
    body = <>{c.el}{d}{s}{wv.el}</>;
  } else {
    W = 420;
    if (panel === "chain") { const c = chain(8, 8, W - 16, 3); H = c.h + 16; body = c.el; }
    else if (panel === "curves") { H = 330; body = <>{divider(8, 24, W - 16, 110)}{stairs(8, 198, W - 16, 100)}</>; }
    else { const wv = wire(8, 22, W - 16); H = wv.h + 26; body = wv.el; }
  }

  return (
    <div ref={ref} className="l08-chainviz-box">
      <svg className={`l08-chainviz ${layout}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>One battery temperature reading through the CT-REF-3U measurement chain</title>
        <desc id={`${uid}-d`}>{`At ${tC.toFixed(1)} °C the thermistor reads ${(m.rOhm / 1000).toFixed(2)} kΩ, the divider ${m.v.toFixed(3)} V, the ${p.adcBits}-bit ADC code ${m.code}, reconstructed as ${(m.tqK - K).toFixed(2)} °C (error ${(m.errorK * 1000).toFixed(0)} mK). The I²C read of five bytes takes ${(i2cS * 1000).toFixed(2)} ms at ${fsclKHz} kHz.`}</desc>
        {body}
      </svg>
    </div>
  );
}
