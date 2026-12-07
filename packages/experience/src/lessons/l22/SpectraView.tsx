"use client";
// Two spectra, one surface (lesson 22). Sunlight (a 5772 K blackbody at 1 AU) and the surface's own
// emission at its equilibrium temperature, both drawn as λ·E_λ on a logarithmic wavelength axis, so
// that areas are powers. Each curve is scaled to its own peak (stated on the drawing); the surface's
// spectral emittance ε(λ) = α(λ) (Kirchhoff) is the dashed step, and the filled parts are what it
// absorbs of the sunlight (α) and what it emits of a blackbody's emission (ε). Below: the balance,
// absorbed = emitted, for the chosen body.
import { useId, useMemo } from "react";
import { STEFAN_BOLTZMANN } from "@cubetwin/core";
import { spectralIrradiance, T_SUN } from "../../../../core/src/solar-spectrum";
import { planckExitance, peakWavelength, type BalanceTerms, type Finish, type TwoBand } from "../../../../core/src/thermal-optics";
import { diagramLayout, diagramZoom, useBoxSize } from "../../learn/lab";
import { temperatureInk } from "@cubetwin/three";

const K = 273.15;
const L0 = Math.log10(0.1e-6), L1 = Math.log10(100e-6), N = 260;
interface G { W: number; H: number; X0: number; PW: number; PT: number; PB: number; BY: number; BW: number; side: number }
const GEOM: Record<"tall" | "wide" | "phone", G> = {
  tall: { W: 660, H: 586, X0: 40, PW: 560, PT: 76, PB: 330, BY: 446, BW: 440, side: 0 },
  wide: { W: 860, H: 330, X0: 30, PW: 500, PT: 54, PB: 240, BY: 0, BW: 230, side: 580 },
  phone: { W: 400, H: 290, X0: 14, PW: 372, PT: 42, PB: 172, BY: 222, BW: 250, side: 0 },
};

export default function SpectraView({ finish, band, terms, emittedW, attitudeLabel }: {
  finish: Finish; band: TwoBand; terms: BalanceTerms; emittedW: number; attitudeLabel: string;
}) {
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const g = GEOM[layout];
  const { W, H, X0, PW, PT, PB } = g;
  const phone = layout === "phone", wide = layout === "wide";
  const uid = useId().replace(/:/g, "");
  const T = terms.tK;
  const X = (lam: number) => X0 + ((Math.log10(lam) - L0) / (L1 - L0)) * PW;
  const Y = (v: number) => PB - v * (PB - PT);

  const { sunPath, irPath, absPath, emPath, epsPath } = useMemo(() => {
    const lams = Array.from({ length: N + 1 }, (_, i) => 10 ** (L0 + ((L1 - L0) * i) / N));
    const s = lams.map((l) => l * spectralIrradiance(l));
    const r = lams.map((l) => l * planckExitance(l, T));
    const sMax = Math.max(...s), rMax = Math.max(...r);
    const eps = (l: number) => (l < band.cutM ? band.short : band.long);
    const line = (v: number[]) => v.map((y, i) => `${i ? "L" : "M"}${X(lams[i]!).toFixed(1)},${Y(y).toFixed(1)}`).join("");
    const area = (v: number[]) => `${line(v)}L${X(lams[N]!).toFixed(1)},${PB}L${X(lams[0]!).toFixed(1)},${PB}Z`;
    const sn = s.map((y) => y / sMax), rn = r.map((y) => y / rMax);
    const xc = X(band.cutM);
    return {
      sunPath: line(sn), irPath: line(rn),
      absPath: area(sn.map((y, i) => y * eps(lams[i]!))),
      emPath: area(rn.map((y, i) => y * eps(lams[i]!))),
      epsPath: `M${X0},${Y(band.short).toFixed(1)}H${xc.toFixed(1)}V${Y(band.long).toFixed(1)}H${X0 + PW}`,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [T, band.cutM, band.short, band.long, X0, PW, PT, PB]);

  const lamSun = peakWavelength(T_SUN), lamT = peakWavelength(T);
  const blackW = STEFAN_BOLTZMANN * T ** 4;
  const tR = Math.round(T - K);
  const tC = `${tR < 0 ? `\u2212${-tR}` : tR} °C`;
  const zoom = layout === "tall" ? diagramZoom(box, W, H) : "";
  const ticks: [number, string][] = [[0.1e-6, "0.1"], [1e-6, "1"], [10e-6, "10"], [100e-6, "100"]];

  // the balance: two bars of equal length at equilibrium
  const inW = terms.inW;
  const bars = (x: number, y: number, w: number, h: number) => {
    const k = w / Math.max(inW, emittedW, 1e-9);
    let cx = x;
    const seg = (v: number, cls: string, key: string) => { const r = <rect key={key} x={cx} y={y} width={Math.max(0, v * k)} height={h} className={cls} />; cx += v * k; return r; };
    const inBar = [seg(terms.solarW, "l22-in-sun", "s"), seg(terms.earthIrW, "l22-in-ir", "i"), seg(terms.internalW, "l22-in-int", "q")];
    return <g>
      {inBar}
      <rect x={x} y={y + h + (phone ? 6 : 10)} width={emittedW * k} height={h} className="l22-out" />
    </g>;
  };

  return (
    <div ref={ref} className="l19-box">
      <svg className={`l22-sp ${layout}${zoom}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>Sunlight and the surface&apos;s own emission, with its spectral emittance</title>
        <desc id={`${uid}-d`}>{`${finish.label}. Sunlight peaks at ${(lamSun * 1e6).toFixed(2)} µm; the surface at ${tC} emits around ${(lamT * 1e6).toFixed(1)} µm. Its spectral emittance is ${band.short.toFixed(2)} below ${band.cutM * 1e6} µm and ${band.long.toFixed(2)} above, giving α ${finish.alpha} and ε ${finish.epsilon}. Absorbed ${inW.toFixed(2)} W, emitted ${emittedW.toFixed(2)} W.`}</desc>

        {!phone && <text x={X0} y={wide ? 18 : 26} className="l22-k">{wide ? "Two spectra · each scaled to its own peak" : "Two spectra, one surface · each curve scaled to its own peak"}</text>}
        {layout === "tall" && <text x={X0} y={52} className="l22-head" fill={temperatureInk(T - K)}>{finish.label} · {tC}</text>}
        {phone && <text x={X0} y={14} className="l22-k">sunlight and emission · own peaks</text>}

        {/* axis */}
        <line x1={X0} x2={X0 + PW} y1={PB} y2={PB} className="l22-frame" />
        {ticks.map(([l, txt], i) => <g key={txt}><line x1={X(l)} x2={X(l)} y1={PB} y2={PB + 5} className="l22-frame" /><text x={X(l)} y={PB + (phone ? 15 : 19)} textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"} className="l22-tk">{txt} µm</text></g>)}
        {/* band cut */}
        {/* band cut, labelled on the axis among the ticks */}
        <line x1={X(band.cutM)} x2={X(band.cutM)} y1={PT - 6} y2={PB + 5} className="l22-cut" />
        <text x={X(band.cutM)} y={PB + (phone ? 15 : 19)} textAnchor="middle" className="l22-tk cut">{band.cutM * 1e6} µm</text>

        {/* sunlight and what the surface absorbs */}
        <path d={absPath} className="l22-abs" />
        <path d={sunPath} className="l22-sun" />
        {/* a blackbody at T and what the surface emits */}
        <path d={emPath} className="l22-em" />
        <path d={irPath} className="l22-ir" />
        {/* ε(λ) = α(λ) */}
        <path d={epsPath} className="l22-eps" />
        <text x={X(band.cutM) + (phone ? 4 : 8)} y={Y(band.long) - 6} className="l22-epsl">{phone ? `ε(λ) ${band.long.toFixed(2)}` : `ε(λ) = α(λ) = ${band.long.toFixed(2)}`}</text>
        <text x={X0 + 4} y={Y(band.short) - 6} className="l22-epsl">{band.short.toFixed(2)}</text>

        {/* peaks */}
        <text x={X(lamSun)} y={Y(1) - 8} textAnchor="middle" className="l22-pk sun">{phone ? "Sun" : `Sun, 5772 K · ${(lamSun * 1e6).toFixed(2)} µm`}</text>
        <text x={Math.min(X(lamT), X0 + PW - (phone ? 30 : 70))} y={Y(1) - 8} textAnchor="middle" className="l22-pk ir">{phone ? tC : `surface, ${tC} · ${(lamT * 1e6).toFixed(1)} µm`}</text>

        {/* what the fills mean */}
        {/* under the axis, clear of the curves and of the ε(λ) step */}
        {!phone && <g transform={`translate(${X0} ${PB + (wide ? 44 : 46)})`}>
          <rect y={-10} width={14} height={10} className="l22-abs" /><text x={20} y={0} className="l22-v small">absorbed: α = {finish.alpha.toFixed(2)} of the sunlight</text>
          <rect y={wide ? 9 : 12} width={14} height={10} className="l22-em" /><text x={20} y={wide ? 19 : 22} className="l22-v small">emitted: ε = {finish.epsilon.toFixed(2)} of a blackbody at {tC}</text>
        </g>}

        {/* balance */}
        {layout === "tall" && <g>
          <text x={X0} y={g.BY - 22} className="l22-k">Balance · {attitudeLabel}</text>
          {bars(X0 + 90, g.BY, g.BW, 22)}
          <text x={X0} y={g.BY + 16} className="l22-v">absorbed</text>
          <text x={X0} y={g.BY + 48} className="l22-v">emitted</text>
          <text x={X0 + 96 + g.BW} y={g.BY + 16} className="l22-v">{inW.toFixed(2)} W</text>
          <text x={X0 + 96 + g.BW} y={g.BY + 48} className="l22-v">{emittedW.toFixed(2)} W</text>
          <g transform={`translate(${X0} ${g.BY + 86})`}>
            <rect y={-10} width={14} height={10} className="l22-in-sun" /><text x={20} y={0} className="l22-v small">sunlight {terms.solarW.toFixed(2)} W</text>
            <rect x={170} y={-10} width={14} height={10} className="l22-in-ir" /><text x={190} y={0} className="l22-v small">Earth IR {terms.earthIrW.toFixed(2)} W</text>
            <rect x={340} y={-10} width={14} height={10} className="l22-in-int" /><text x={360} y={0} className="l22-v small">internal {terms.internalW.toFixed(2)} W</text>
          </g>
          <text x={X0} y={g.BY + 122} className="l22-v small">A blackbody at {tC} emits {blackW.toFixed(0)} W/m²; sunlight brings 1361 W/m².</text>
        </g>}
        {wide && <g>
          <text x={g.side} y={26} className="l22-k">This surface</text>
          <text x={g.side} y={56} className="l22-head" fill={temperatureInk(T - K)}>{tC}</text>
          <text x={g.side} y={82} className="l22-v">{finish.label}</text>
          <text x={g.side} y={106} className="l22-v">α {finish.alpha.toFixed(2)} · ε {finish.epsilon.toFixed(2)}</text>
          <text x={g.side} y={146} className="l22-k">Balance</text>
          {bars(g.side, 158, g.BW, 16)}
          <text x={g.side} y={222} className="l22-v small">absorbed {inW.toFixed(2)} W (top)</text>
          <text x={g.side} y={242} className="l22-v small">emitted {emittedW.toFixed(2)} W (bottom)</text>
          <text x={g.side} y={270} className="l22-v small">{attitudeLabel}</text>
        </g>}
        {phone && <g>
          <text x={X0} y={g.BY - 10} className="l22-k">absorbed = emitted</text>
          {bars(X0, g.BY, g.BW, 12)}
          <text x={X0 + g.BW + 8} y={g.BY + 10} className="l22-v small">{inW.toFixed(2)} W</text>
          <text x={X0 + g.BW + 8} y={g.BY + 28} className="l22-v small">{emittedW.toFixed(2)} W</text>
        </g>}
      </svg>
    </div>
  );
}
