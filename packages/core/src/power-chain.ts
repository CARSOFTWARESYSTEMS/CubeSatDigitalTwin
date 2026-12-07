// The power chain for chapter 7 lessons: where each watt goes between the cells and the loads.
//  · loadBreakdown: the engine's load power at a sample split into named loads, from the same
//    parameters and flags the engine uses (tested to sum to the engine's loadW at every sample);
//  · distribution: those loads routed through CT-REF-3U's EPS L2 parts (eps/regulator.ts 5 V and
//    3.3 V rails, eps/load-switch.ts channels LSW1–LSW6; both called unchanged), giving the rail
//    and switch losses that the L1 engine folds into its single array-to-bus efficiency.
import type { MissionParameters } from "./mission";
import type { Sample } from "./simulate";
import { LOAD_SWITCHES, type LswId } from "./eps/load-switch";
import { REFERENCE_REGULATORS, regulatorPoint, type RailId } from "./eps/regulator";

export interface LoadBreakdown { obcW: number; epsW: number; adcsW: number; radioW: number; payloadW: number; heaterW: number }

/** Named loads at an engine sample (same rules as simulate.ts; mode "downlink" = transmitting). */
// #region excerpt:loads
export function loadBreakdown(p: MissionParameters, s: Pick<Sample, "mode" | "payloadActive" | "heaterOn">): LoadBreakdown {
  const L = p.loads, safe = s.mode === "safe";
  const tx = s.mode === "downlink" ? L.radioTransmit : safe ? L.safeBeaconDuty * L.radioTransmit : 0;
  return {
    obcW: L.obc, epsW: L.epsOverhead, adcsW: safe ? L.adcsSafe : L.adcsPointing, radioW: L.radioReceive + tx,
    payloadW: s.payloadActive ? L.payload : 0, heaterW: s.heaterOn ? p.thermal.heaterPower : 0,
  };
}
// #endregion excerpt:loads

export const totalLoad = (b: LoadBreakdown) => b.obcW + b.epsW + b.adcsW + b.radioW + b.payloadW + b.heaterW;

export interface ChannelFlow { id: LswId; load: string; rail: "5V" | "3V3" | "VBAT"; loadW: number; currentA: number; switchLossW: number }
export interface RailFlow { id: RailId; outW: number; inW: number; lossW: number; efficiency: number }
export interface DistributionFlow { channels: ChannelFlow[]; rails: RailFlow[]; epsW: number; loadsW: number; busInW: number; lossW: number; efficiency: number }

/** Routes the loads through the L2 rails and switches at battery-bus voltage vBat. */
// #region excerpt:distribution
export function distribution(b: LoadBreakdown, vBat: number): DistributionFlow {
  const want: Record<LswId, number> = { LSW1: b.obcW, LSW2: b.adcsW, LSW3: b.payloadW, LSW4: b.radioW, LSW5: b.heaterW, LSW6: 0 };
  const railV = (r: "5V" | "3V3" | "VBAT") => (r === "VBAT" ? vBat : REFERENCE_REGULATORS[r].vOutV);
  const channels: ChannelFlow[] = (Object.keys(want) as LswId[]).map((id) => {
    const sw = LOAD_SWITCHES[id], v = railV(sw.rail), i = want[id] / v;
    return { id, load: sw.load, rail: sw.rail, loadW: want[id], currentA: i, switchLossW: i * i * sw.rOnOhm };
  });
  const rails: RailFlow[] = (["5V", "3V3"] as RailId[]).map((id) => {
    const out = channels.filter((c) => c.rail === id).reduce((a, c) => a + c.loadW + c.switchLossW, 0);
    const pt = regulatorPoint(REFERENCE_REGULATORS[id], vBat, out / REFERENCE_REGULATORS[id].vOutV);
    return { id, outW: out, inW: pt.pInW, lossW: pt.pInW - out, efficiency: out > 0 ? out / pt.pInW : 0 };
  });
  const vbatW = channels.filter((c) => c.rail === "VBAT").reduce((a, c) => a + c.loadW + c.switchLossW, 0);
  const loadsW = channels.reduce((a, c) => a + c.loadW, 0) + b.epsW;
  const busInW = rails.reduce((a, r) => a + r.inW, 0) + vbatW + b.epsW;
  return { channels, rails, epsW: b.epsW, loadsW, busInW, lossW: busInW - loadsW, efficiency: loadsW / busInW };
}
// #endregion excerpt:distribution
