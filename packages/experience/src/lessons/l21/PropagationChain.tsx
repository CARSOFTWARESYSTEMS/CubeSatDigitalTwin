"use client";
// Lesson 21's propagation chain: the fault's path from the device to the mission, one step per layer,
// each measured from the faulted engine run against the same plan without the fault (survival.ts).
import type { PropagationStep } from "../../../../core/src/survival";

const STATE_LABEL: Record<PropagationStep["state"], string> = { ok: "unaffected", degraded: "degraded", lost: "lost", contained: "contained by safe mode" };

export default function PropagationChain({ steps, barrier }: { steps: PropagationStep[]; barrier: string }) {
  return (
    <div className="l21-chain-wrap">
      <ol className="l21-chain" aria-label="How the fault propagates, layer by layer">
        {steps.map((s) => (
          <li key={s.layer} className={`l21-step ${s.state}`}>
            <span className="l21-step-dot" aria-hidden="true" />
            <span className="l21-step-k">{s.layer}</span>
            <span className="l21-step-v">{s.value}</span>
            <span className="l21-step-d">{s.delta}<em>{STATE_LABEL[s.state]}</em></span>
          </li>
        ))}
      </ol>
      <p className="ct-small l21-barrier"><b>Barrier.</b> {barrier}</p>
    </div>
  );
}
