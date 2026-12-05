// Connection diagram generated from the registry: the part as a block, its nets as pins
// (power and ground on the left, signals on the right) and, for each net, how many other
// parts share it. Interfaces leaving the part are drawn to their far endpoint.
// A generated view of the registry; not a manufacturing schematic.
import { hardwareById, type HardwareRecord, type InterfaceRecord } from "@cubetwin/core";
import { POWER_NET, partsOnNet, within } from "./model";

const ROW = 30, PAD = 18, BOX_W = 112, LEAD = 64;

export default function Schematic({ record, interfaces, onSelect }: { record: HardwareRecord; interfaces: InterfaceRecord[]; onSelect: (id: string) => void }) {
  const left = record.nets.filter((n) => POWER_NET.test(n));
  const right = record.nets.filter((n) => !POWER_NET.test(n));
  const ifs = interfaces.slice(0, 12);
  const rows = Math.max(left.length, right.length, 1);
  const boxH = rows * ROW + PAD;
  const W = 440, x0 = (W - BOX_W) / 2, y0 = 34;
  const ifTop = y0 + boxH + 36;
  const H = ifTop + (ifs.length ? ifs.length * 40 + 12 : 0);
  const pinY = (i: number, n: number) => y0 + PAD / 2 + ROW / 2 + i * ROW + ((rows - n) * ROW) / 2;
  const others = (net: string) => partsOnNet(net).filter((id) => !within(id, record.id)).length;
  const short = (s: string, n = 26) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  return (
    <figure className="ctk-hw-schematic">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Connection diagram of ${record.name}: ${record.nets.length} nets, ${interfaces.length} interfaces`}>
        <defs>
          <pattern id="ctk-hw-grid" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0V16" fill="none" stroke="rgba(148,163,184,0.07)" /></pattern>
        </defs>
        <rect width={W} height={H} fill="url(#ctk-hw-grid)" />
        <rect x={x0} y={y0} width={BOX_W} height={boxH} rx={6} className="ctk-sch-box" />
        <text x={W / 2} y={y0 - 12} textAnchor="middle" className="ctk-sch-ref">{short(record.id, 34)}</text>
        <text x={W / 2} y={y0 + boxH / 2 + 4} textAnchor="middle" className="ctk-sch-kind">{short(record.kind, 14)}</text>
        {left.map((n, i) => {
          const y = pinY(i, left.length);
          const k = others(n);
          return (
            <g key={n}>
              <line x1={x0 - LEAD} y1={y} x2={x0} y2={y} className={/GND/.test(n) ? "ctk-sch-gnd" : "ctk-sch-pwr"} />
              <circle cx={x0} cy={y} r={2.5} className="ctk-sch-pin" />
              <text x={x0 - LEAD - 4} y={y + 4} textAnchor="end" className="ctk-sch-net">{n}</text>
              {k > 0 && <text x={x0 - LEAD - 4} y={y + 16} textAnchor="end" className="ctk-sch-fan">+{k} parts</text>}
            </g>
          );
        })}
        {right.map((n, i) => {
          const y = pinY(i, right.length);
          const k = others(n);
          return (
            <g key={n}>
              <line x1={x0 + BOX_W} y1={y} x2={x0 + BOX_W + LEAD} y2={y} className="ctk-sch-sig" />
              <circle cx={x0 + BOX_W} cy={y} r={2.5} className="ctk-sch-pin" />
              <text x={x0 + BOX_W + LEAD + 4} y={y + 4} className="ctk-sch-net">{n}</text>
              {k > 0 && <text x={x0 + BOX_W + LEAD + 4} y={y + 16} className="ctk-sch-fan">+{k} parts</text>}
            </g>
          );
        })}
        {record.nets.length === 0 && <text x={W / 2} y={y0 + boxH + 18} textAnchor="middle" className="ctk-sch-fan">No electrical nets: mechanical or thermal part</text>}
        {ifs.length > 0 && <text x={16} y={ifTop - 8} className="ctk-sch-head">Interfaces</text>}
        {ifs.map((i, k) => {
          const y = ifTop + 10 + k * 40;
          const mine = within(i.from.component, record.id);
          const far = mine ? i.to.component : i.from.component;
          const farName = hardwareById(far)?.name ?? far;
          return (
            <g key={i.id} className="ctk-sch-if" onClick={() => onSelect(far)} role="link" tabIndex={0} aria-label={`${i.id} to ${farName}`}
              onKeyDown={(e) => { if (e.key === "Enter") onSelect(far); }}>
              <text x={12} y={y + 4} className={`ctk-sch-kindtag k-${i.kind.toLowerCase()}`}>{i.kind}</text>
              <text x={52} y={y + 4} className="ctk-sch-net">{i.id}</text>
              <line x1={146} y1={y} x2={226} y2={y} className={`ctk-sch-link k-${i.kind.toLowerCase()}`} />
              <text x={186} y={y + 17} textAnchor="middle" className="ctk-sch-fan">{short(i.net ?? i.name, 18)}</text>
              <text x={232} y={y + 4} className="ctk-sch-far">{short(farName, 28)}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="ctk-small ctk-muted">Generated from the registry's nets and interface table. A connection view for learning, not a manufacturing schematic. {interfaces.length > ifs.length ? `Showing 12 of ${interfaces.length} interfaces.` : ""}</figcaption>
    </figure>
  );
}
