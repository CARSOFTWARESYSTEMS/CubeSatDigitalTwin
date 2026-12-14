// Line figures of the Quantum Lab page, drawn as SVG in the notation used in textbooks: gates are boxes on a wire per
// qubit, two dots joined by a line are a ZZ coupling, the dial is a measurement. Nothing here is a result.
import type { ReactNode } from "react";
import type { StageFigure } from "./content";

const WIRE = [24, 64, 104, 144] as const;

function Gate({ x, y, w = 30, children }: { x: number; y: number; w?: number; children: ReactNode }) {
  return <g className="qu-gate"><rect x={x - w / 2} y={y - 14} width={w} height={28} rx={6} /><text x={x} y={y + 4.5} textAnchor="middle">{children}</text></g>;
}
function Dial({ x, y }: { x: number; y: number }) {
  return <g className="qu-gate"><rect x={x - 15} y={y - 14} width={30} height={28} rx={6} /><path d={`M${x - 8} ${y + 6}a8 8 0 0 1 16 0M${x} ${y + 6}l5.5-9`} /></g>;
}

/**
 * One layer of QAOA for four yes-or-no choices: is the payload on in slot 1, 2, 3, 4 of an orbit? H prepares every plan,
 * Rz and ZZ with angle γ carry the energy rules, Rx with angle β mixes the plans, and the dials measure one plan. The
 * loop below is the classical part. An illustration of the method; CubeTwin has not run it.
 */
export function QaoaCircuit({ label }: { label: string }) {
  const part = (x0: number, x1: number, text: string) => (
    <g className="qu-part"><path d={`M${x0} 170v5h${x1 - x0}v-5`} /><text x={(x0 + x1) / 2} y={192} textAnchor="middle">{text}</text></g>
  );
  return (
    <svg className="qu-circuit" viewBox="0 0 440 246" role="img" aria-label={label}>
      {WIRE.map((y, i) => (
        <g key={y}>
          <text className="qu-slot" x={0} y={y + 4.5}>Slot {i + 1}</text>
          <path className="qu-wire" d={`M48 ${y}H334`} />
          <path className="qu-wire" d={`M334 ${y - 1.8}H384M334 ${y + 1.8}H384`} />
          <Gate x={74} y={y}>H</Gate>
          <Gate x={124} y={y} w={32}>Rz</Gate>
          <Gate x={270} y={y} w={32}>Rx</Gate>
          <Dial x={324} y={y} />
          <text className="qu-bit" x={390} y={y + 4.5}>on / off</text>
        </g>
      ))}
      {[[164, 0], [194, 1], [224, 2]].map(([x, i]) => (
        <g key={x} className="qu-zz"><path d={`M${x} ${WIRE[i!]}V${WIRE[i! + 1]}`} /><circle cx={x} cy={WIRE[i!]} r={4} /><circle cx={x} cy={WIRE[i! + 1]} r={4} /></g>
      ))}
      {part(59, 89, "All plans")}
      {part(108, 230, "Energy rules, angle γ")}
      {part(254, 286, "Mix, β")}
      {part(309, 339, "Measure")}
      <path className="qu-loop" d="M324 204v18H170v-13" />
      <path className="qu-loop-head" d="M170 203l-4.5 8h9z" />
      <text className="qu-loop-text" x={247} y={240} textAnchor="middle">A classical computer adjusts γ and β, then repeats</text>
    </svg>
  );
}

const S = ({ children }: { children: ReactNode }) => <svg className="qu-fig" viewBox="0 0 160 84" aria-hidden="true" focusable="false">{children}</svg>;
const wave = (a: number, k: number, y: number, sign = 1) => Array.from({ length: 61 }, (_, i) => `${i ? "L" : "M"}${(10 + (i * 140) / 60).toFixed(1)} ${(y - sign * a * Math.sin((i / 60) * Math.PI * 2 * k)).toFixed(2)}`).join("");

/** The picture of each stage of the learning path. */
export const FIGURES: Record<StageFigure, () => ReactNode> = {
  bit: () => <S><rect x={34} y={24} width={36} height={36} rx={8} /><text x={52} y={48} textAnchor="middle">0</text><rect className="on" x={90} y={24} width={36} height={36} rx={8} /><text className="inv" x={108} y={48} textAnchor="middle">1</text></S>,
  // Two equal waves in step add up; the dashed one is out of step and cancels.
  wave: () => <S><path className="dim" d={wave(11, 2, 42)} /><path className="dash" d={wave(11, 2, 42, -1)} /><path d={wave(24, 2, 42)} /></S>,
  // The state as an arrow on the Bloch sphere: 0 at the top, 1 at the bottom.
  qubit: () => <S><circle cx={80} cy={43} r={25} /><ellipse className="dim" cx={80} cy={43} rx={25} ry={8} /><path className="dim" d="M80 18v50" /><path className="arrow" d="M80 43l15-15" /><circle className="dot" cx={95} cy={28} r={3.4} /><text className="pole" x={80} y={12} textAnchor="middle">0</text><text className="pole" x={80} y={83} textAnchor="middle">1</text></S>,
  gate: () => <S><path d="M22 42h40M98 42h40" /><rect x={62} y={24} width={36} height={36} rx={8} /><text x={80} y={47.5} textAnchor="middle">H</text><text className="small" x={8} y={46}>0</text><text className="small" x={143} y={38}>0</text><text className="small" x={143} y={54}>1</text></S>,
  // H, then controlled-NOT: the textbook circuit that entangles two qubits.
  circuit: () => <S><path d="M14 26h24M66 26h80M14 60h132" /><rect x={38} y={12} width={28} height={28} rx={7} /><text x={52} y={31} textAnchor="middle">H</text><circle className="dot" cx={102} cy={26} r={4.5} /><circle cx={102} cy={60} r={10} /><path d="M102 26v44M92 60h20" /></S>,
  // Before and after: equal chances, then one answer more likely than the others.
  algorithm: () => <S><path className="dim" d="M10 70h58M92 70h58" />{[14, 28, 42, 56].map((x) => <rect key={x} className="bar" x={x} y={48} width={8} height={22} rx={2} />)}<path d="M73 45h12M81 40.5l5 4.5-5 4.5" />{[96, 110, 124, 138].map((x, i) => <rect key={x} className={i === 2 ? "bar on" : "bar"} x={x} y={i === 2 ? 14 : 62} width={8} height={i === 2 ? 56 : 8} rx={2} />)}</S>,
  hybrid: () => <S><rect x={4} y={26} width={62} height={32} rx={8} /><rect className="dashbox" x={94} y={26} width={62} height={32} rx={8} /><text className="small" x={35} y={46} textAnchor="middle">Classical</text><text className="small" x={125} y={46} textAnchor="middle">Quantum</text><path d="M60 18c8-8 32-8 40 0M96 12.5l4.5 5.5-7 1.5M100 66c-8 8-32 8-40 0M64 71.5l-4.5-5.5 7-1.5" /></S>,
  satellite: () => <S><path d="M66 18h22l8 6v36H74l-8-6zM66 18l8 6h22M74 24v36" /><path d="M74 36h22M74 48h22" /><path d="M66 24l-22-9M66 48l-22 9M96 30l22-9M96 54l22 9" /></S>,
};
