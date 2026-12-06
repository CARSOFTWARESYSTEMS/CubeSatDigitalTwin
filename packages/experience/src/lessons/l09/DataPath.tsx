"use client";
// Lesson 09's mission data path: the ground segment (operator, mission control, the twin check,
// the ground station), the RF link, and the spacecraft (radio, OBC command handler, EPS MCU, load
// switch, payload). The last command's verdict decides how far the packet travels and which
// onboard check stops it; hop times come from commandLatency (packages/core/src/flightsw.ts).
import { useEffect, useId, useRef, useState } from "react";
import { CHECK_ORDER, type CheckStage, type Hop, type Verdict } from "../../../../core/src/flightsw";

const CHECK_LABEL: Record<CheckStage, string> = { length: "length", header: "header", crc: "CRC", apid: "APID", sequence: "sequence", opcode: "opcode", range: "range", authorisation: "rules", executed: "execute" };
const fmtS = (s: number) => (s >= 1 ? `${s.toFixed(2)} s` : s >= 1e-3 ? `${(s * 1e3).toFixed(1)} ms` : `${(s * 1e6).toFixed(0)} µs`);

function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(560);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => { if (e) setW(e.contentRect.width); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function checkState(v: Verdict | null, c: CheckStage): "pass" | "fail" | "idle" {
  if (!v) return "idle";
  const at = CHECK_ORDER.indexOf(v.stage), i = CHECK_ORDER.indexOf(c);
  if (v.accepted) return "pass";
  return i < at ? "pass" : i === at ? "fail" : "idle";
}

export default function DataPath({ verdict, hops, nonce, reduced, commandLabel, twin, bytes }: { verdict: Verdict | null; hops: Hop[]; nonce: number; reduced: boolean; commandLabel: string; twin?: "go" | "no-go" | null; bytes?: Uint8Array }) {
  const uid = useId().replace(/:/g, "");
  const [ref, w] = useBox();
  const hop = (id: string) => hops.find((h) => h.id === id);
  const accepted = !!verdict?.accepted;

  if (w < 520) {
    // Phones: the onboard checks, which is what the stage text talks about.
    return (
      <div ref={ref} className="l09-dp-box">
        <div className="l09-checks-phone" role="img" aria-label={verdict ? `Last command ${commandLabel}: ${verdict.reason}` : "No command sent yet"}>
          <p className="l09-cp-title">OBC command handler · {commandLabel}</p>
          <ol>{CHECK_ORDER.map((c) => <li key={c} className={checkState(verdict, c)}><i aria-hidden="true" />{CHECK_LABEL[c]}</li>)}</ol>
          <p className={`l09-cp-verdict ${verdict ? (verdict.accepted ? "pass" : "fail") : ""}`}>{verdict ? verdict.reason : "Send a command from the console."}</p>
          {bytes && (
            <div className="l09-cp-bytes" aria-label={`Packet: ${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(" ")}`}>
              {Array.from(bytes, (b, i) => <span key={i} className={i < 6 ? "hdr" : i === 6 ? "op" : i >= bytes.length - 2 ? "crc" : "arg"}>{b.toString(16).toUpperCase().padStart(2, "0")}</span>)}
            </div>
          )}
          <p className="l09-cp-rt"><span>Round trip</span><b>{fmtS(hops.reduce((a, h) => a + h.expectedS, 0))}</b><small>expected · ≤ {fmtS(hops.reduce((a, h) => a + h.worstS, 0))}</small></p>
        </div>
      </div>
    );
  }

  const W = w > 900 ? 960 : 560;
  const up = hop("uplink"), pu = hop("prop-up"), disp = hop("dispatch"), i2c = hop("i2c"), sw = hop("switch"), hk = hop("hk"), dn = hop("downlink");
  const colW = W === 960 ? 330 : 236, gx = 16, sx = W - colW - 16, nh = 70;
  const ground = [
    { k: "Operator console", s: "chooses the command", y: 40 },
    { k: "Mission control", s: "command database · builds the packet", y: 140 },
    { k: "Twin check", s: twin === "no-go" ? "NO-GO: flight rule violated" : twin === "go" ? "GO: simulated 24 h within rules" : "simulates the effect before uplink", y: 240, tone: twin === "no-go" ? "fail" : twin === "go" ? "pass" : "" },
    { k: "Ground station", s: "UHF uplink and downlink", y: 340 },
  ];
  const space = [
    { k: "UHF radio", s: "radio-uhf:U1 · demodulates the frame", y: 40 },
    { k: "OBC command handler", s: `obc:U1 · dispatcher wait ≤ ${disp ? fmtS(disp.worstS) : "—"}`, y: 140, h: 172 },
    { k: "EPS microcontroller", s: `eps:U801 · I²C ${i2c ? fmtS(i2c.expectedS) : ""}`, y: 342 },
    { k: "Load switch LSW3", s: `eps:U603 · soft start ${sw ? fmtS(sw.expectedS) : ""}`, y: 442 },
    { k: "Payload", s: "LSW3 load", y: 542 },
  ];
  const H = 630;
  const reach = verdict ? (accepted ? 4 : 1) : -1; // last space node the packet reaches
  const gC = (i: number) => ({ x: gx + colW / 2, y: ground[i]!.y + nh / 2 });
  const sC = (i: number) => ({ x: sx + colW / 2, y: space[i]!.y + (space[i]!.h ?? nh) / 2 });
  const path = verdict ? [gC(0), gC(1), gC(2), gC(3), { x: gx + colW + 20, y: gC(3).y }, { x: sx - 20, y: sC(0).y }, sC(0), ...space.slice(1, reach + 1).map((_, i) => sC(i + 1))] : [];
  const d = path.map((p, i) => `${i ? "L" : "M"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");

  return (
    <div ref={ref} className="l09-dp-box">
      <svg className="l09-dp" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>Command path from the operator to the payload switch and telemetry back</title>
        <desc id={`${uid}-d`}>{verdict ? `${commandLabel}: ${verdict.accepted ? "accepted and executed" : `rejected at the ${CHECK_LABEL[verdict.stage]} check`}. ${verdict.reason}` : "No command sent yet."}</desc>
        <text x={gx} y={22} className="l09-col">GROUND SEGMENT</text>
        <text x={sx} y={22} className="l09-col">SPACECRAFT · CT-REF-3U</text>
        {/* RF link */}
        <path d={`M ${gx + colW} ${gC(3).y} C ${W / 2} ${gC(3).y}, ${W / 2} ${sC(0).y}, ${sx} ${sC(0).y}`} className="l09-rf" />
        <path d={`M ${sx} ${sC(0).y + 18} C ${W / 2 + 20} ${sC(0).y + 18}, ${W / 2 + 20} ${gC(3).y + 18}, ${gx + colW} ${gC(3).y + 18}`} className="l09-rf tm" />
        <g transform={`translate(${gx} 460)`} className="l09-linkinfo">
          <text x="0" y="0" className="l09-col">RF LINK · {fmtS((up?.expectedS ?? 0) + (pu?.expectedS ?? 0))} UP</text>
          <text x="0" y="22" className="l09-hop">uplink frame {up ? fmtS(up.expectedS) : ""} + light {pu ? fmtS(pu.expectedS) : ""}</text>
          <text x="0" y="42" className="l09-hop tm">telemetry: wait ≤ {hk ? fmtS(hk.worstS) : ""}, frame {dn ? fmtS(dn.expectedS) : ""}</text>
          <text x="0" y="70" className="l09-col">ROUND TRIP</text>
          <text x="0" y="96" className="l09-total">{fmtS(hops.reduce((a, h) => a + h.expectedS, 0))} <tspan className="l09-hop">expected · ≤ {fmtS(hops.reduce((a, h) => a + h.worstS, 0))}</tspan></text>
        </g>
        {ground.map((n, i) => (
          <g key={n.k} transform={`translate(${gx} ${n.y})`} className={`l09-node ${n.tone ?? ""} ${verdict ? "lit" : ""}`}>
            <rect width={colW} height={nh} rx="14" />
            <text x="16" y="28" className="k">{n.k}</text>
            <text x="16" y="50" className="s">{n.s}</text>
            {i < 3 && <line x1={colW / 2} y1={nh} x2={colW / 2} y2={nh + 30} className="l09-edge" />}
          </g>
        ))}
        {space.map((n, i) => {
          const h = n.h ?? nh;
          const lit = verdict && i <= reach;
          const dim = verdict && i > reach;
          return (
            <g key={n.k} transform={`translate(${sx} ${n.y})`} className={`l09-node ${lit ? "lit" : ""} ${dim ? "dim" : ""} ${i === 1 && verdict && !accepted ? "fail" : ""} ${i === 4 && accepted && verdict?.command === "EPS_SET_SWITCH" ? "pass" : ""}`}>
              <rect width={colW} height={h} rx="14" />
              <text x="16" y="28" className="k">{n.k}</text>
              <text x="16" y="50" className="s">{n.s}</text>
              {i === 1 && CHECK_ORDER.map((c, k) => {
                const cw = (colW - 32 - 2 * 6) / 3;
                return (
                  <g key={c} transform={`translate(${16 + (k % 3) * (cw + 6)} ${64 + Math.floor(k / 3) * 34})`} className={`l09-chk ${checkState(verdict, c)}`}>
                    <rect width={cw} height="26" rx="13" />
                    <text x={cw / 2} y="17" textAnchor="middle">{CHECK_LABEL[c]}</text>
                  </g>
                );
              })}
              {i < 4 && <line x1={colW / 2} y1={h} x2={colW / 2} y2={(space[i + 1]!.y - n.y)} className="l09-edge" />}
            </g>
          );
        })}
        {verdict && !reduced && (
          <circle key={nonce} r="6" className={`l09-packet ${accepted ? "" : "bad"}`}>
            <animateMotion dur={`${1.2 + 0.25 * path.length}s`} repeatCount="1" fill="freeze" path={d} />
          </circle>
        )}
        {verdict && reduced && path.length > 0 && <circle r="6" cx={path.at(-1)!.x} cy={path.at(-1)!.y} className={`l09-packet ${accepted ? "" : "bad"}`} />}
      </svg>
    </div>
  );
}
