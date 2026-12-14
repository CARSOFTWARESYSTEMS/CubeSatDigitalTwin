// The energy question of Q01 in the visitor's hands: four slots, 16 plans, and the battery that answers (plan.ts).
import { useState } from "react";
import { BASE_W, BATTERY_WH, BEST, ECLIPSE_MIN, EXAMPLE, PERIOD_MIN, PLANS, SUN_MIN, SUN_W, WORKING } from "./plan";

const W = 560, H = 132, LO = 0.3, HI = 0.7;
const x = (k: number) => Math.round(k * W * 10) / 10, y = (soc: number) => Math.round((H - ((soc - LO) / (HI - LO)) * H) * 10) / 10;
const pct = (v: number) => `${(v * 100).toFixed(1)} %`;

export default function OrbitPlan() {
  const [bits, setBits] = useState(BEST.bits);
  const plan = PLANS[bits]!, start = EXAMPLE.startSoc, sun = SUN_MIN / PERIOD_MIN;
  const path = plan.line.map((v, i) => `${i ? "L" : "M"}${x(i / (plan.line.length - 1))} ${y(v)}`).join("");
  const slots = plan.on.map((v, i) => (v ? i + 1 : 0)).filter(Boolean), names = slots.length ? `Payload on in slot ${slots.join(", ")}` : "Payload off for the whole orbit";
  return (
    <figure className="qu-plan" aria-labelledby="qu-plan-t">
      <div className="qu-plan-main">
        <figcaption id="qu-plan-t">One orbit, four slots. When may the payload run?</figcaption>
        <div className="qu-plan-bar" aria-hidden="true">
          <span className="sun" style={{ flexGrow: sun }}>Sunlight {SUN_MIN.toFixed(0)} min</span><span className="dark" style={{ flexGrow: 1 - sun }}>Eclipse {ECLIPSE_MIN.toFixed(0)} min</span>
        </div>
        <div className="qu-plan-chart">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            <rect className="shade" x={x(sun)} y={0} width={W - x(sun)} height={H} />
            {plan.on.map((v, i) => v && <rect key={i} className="slot" x={x(i / EXAMPLE.slots)} y={0} width={W / EXAMPLE.slots} height={H} />)}
            <path className="start" d={`M0 ${y(start)}H${W}`} vectorEffect="non-scaling-stroke" />
            <path className="soc" d={path} vectorEffect="non-scaling-stroke" />
          </svg>
          <span className="k">Battery charge</span>
          <span className="v" style={{ top: `${Math.min(86, Math.max(2, (y(plan.end) / H) * 100))}%` }}>{pct(plan.end)}</span>
        </div>
        <div className="qu-plan-slots" role="group" aria-label="Payload in each slot of the orbit">
          {plan.on.map((v, i) => (
            <button type="button" key={i} aria-pressed={v} data-analytics-id="quantum-plan-slot" data-analytics-event="feature_use" onClick={() => setBits(bits ^ (1 << i))}>
              <span>Slot {i + 1}</span><b>{v ? "On" : "Off"}</b>
            </button>
          ))}
        </div>
      </div>
      <div className="qu-plan-side">
        <p className="qu-plan-verdict" aria-live="polite">
          <span className="ct-sr">{names}. </span>
          <b>{plan.works ? "This plan works." : "This plan drains the battery."}</b>
          {plan.works ? `After one orbit the charge is ${pct(plan.end)}, not below the ${start * 100} % it began with.` : `After one orbit the charge is ${pct(plan.end)}. It began with ${start * 100} %, so the plan cannot repeat.`}
        </p>
        <div className="qu-plan-all" role="group" aria-label="All 16 plans">
          {PLANS.map((p) => (
            <button type="button" key={p.bits} aria-pressed={p.bits === bits} data-works={p.works ? "" : undefined} data-analytics-id="quantum-plan-pick" data-analytics-event="feature_use" onClick={() => setBits(p.bits)}
              aria-label={`Plan ${p.on.map((v) => (v ? "on" : "off")).join(", ")}: ${p.works ? "works" : "drains the battery"}`}>
              {p.on.map((v, i) => <i key={i} data-on={v ? "" : undefined} />)}
            </button>
          ))}
        </div>
        <p className="qu-plan-note"><b>{WORKING} of {PLANS.length} plans work.</b> An ordinary computer checks them in an instant. With 40 slots there are {(2 ** 40).toLocaleString("en-GB")} plans, and that is where the research begins.</p>
      </div>
      <p className="qu-plan-src">Simulation with the CubeTwin battery model: {SUN_W.toFixed(1)} W from the panels in sunlight, {BASE_W.toFixed(1)} W for the spacecraft, a {BATTERY_WH} Wh battery. Assumed for the example: a {EXAMPLE.payloadW} W payload and a battery at {start * 100} %. Calculated classically.</p>
    </figure>
  );
}
