"use client";
// Stage 02 · Explore: lessons 6–10, on the registry hardware of the CT-REF-3U battery pack and the parallel bench.
import type { ReactElement } from "react";
import { BALANCING_OHM } from "../../../../core/src/battery-twin/pack-twin";
import { REFERENCE_BMS } from "../../../../core/src/eps/battery-ecm";
import { Callout, Eq, Excerpt, M, P, SrcRef, Step } from "../parts";
import { EvidenceStep, ExperimentStep, TwinLinks } from "./common";

function L06() {
  return <>
    <Step kind="hardware" concept={<P>Select the can, the jelly roll and the cap in the 3D model. Each has a registry record that says what is documented and what is conceptual.</P>}>
      <P>The two cells <span className="ct-mono">battery:B1</span> and <span className="ct-mono">battery:B2</span> are <b>18650</b> cells (18 mm diameter, 65 mm long), drawn from parametric geometry at their registry positions. Each has three sub-parts: the <b>nickel-plated steel can</b> (the negative terminal), the <b>jelly roll</b> (cathode, separator, anode and current collectors) and the <b>positive cap with safety vent</b>. The can and cap are reference geometry; the jelly roll is marked <b>conceptual</b>: its internal layers are not modelled to scale in 3D.</P>
    </Step>
    <Step kind="principle" concept={<P>The can holds everything and carries the negative terminal; the cap is the positive terminal and opens to release gas if the pressure rises too high.</P>}>
      <P>Winding a long, thin electrode stack gives a large electrode area in a small volume: high area means low resistance and high power. The <b>safety vent</b> in the cap opens at a set internal pressure (gas generation from overcharge or overheating) and in many cells also breaks the current path (a current-interrupt device). Thermistors <span className="ct-mono">RT1</span> and <span className="ct-mono">RT2</span> are bonded to the cells to measure their temperature.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Electrically, each cell is treated as a voltage source that depends on its charge, with resistances in series (lesson 13).</P>}>
      <Eq tex={String.raw`V_\text{cell} = \text{OCV}(\text{SOC}) - I R_0 - v_1`} symbols={[["\\text{OCV}", "open-circuit voltage at the state of charge", "V"], ["R_0", "ohmic resistance (reference 40 mΩ)", "Ω"], ["v_1", "polarisation voltage of the RC pair", "V"]]} note="The jelly roll's electrochemistry is behind these three terms; lesson 17 resolves it with PyBaMM on a reference cell." />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>What you see as the can and cap is placed and sized from the registry; the coloured layers of a cross-section are an illustration.</P>}>
      <P>Selecting a sub-part frames it and shows its registry record: role, geometry source (parametric or conceptual), fidelity grades and the principle it embodies. <b>Fidelity</b> V2 means a recognisable form at true size; behaviour B3 means the cell's behaviour is computed by the circuit model; B1 for the jelly roll means it is described, not simulated.</P>
      <TwinLinks part="battery:B1" />
    </Step>
    <Step kind="code" min="engineering" concept={<P>The registry is one file of records; the 3D stage draws the same records.</P>}>
      <P><SrcRef path="packages/core/src/hardware/registry.ts" symbol="hardwareById" /> · geometry <SrcRef path="packages/three/src/hardware/Assemblies.tsx" /> · stage <SrcRef path="packages/three/src/HardwareStage.tsx" />.</P>
    </Step>
    <EvidenceStep items={[
      "No cell part number, datasheet or manufacturer is specified; 2.8 Ah and 3.6 V are reference-design assumptions.",
      "Masses of the cells (46 g) are typical values, not weighed parts.",
      "Internal layers are conceptual; the vent pressure and any current-interrupt device are not specified.",
    ]} />
  </>;
}

function L07() {
  return <>
    <Step kind="hardware" concept={<P>Two cells lie in cradles on the battery board, joined in series by a nickel strip; the board carries the BMS, the connectors and a heater film.</P>}>
      <P>The pack is one <b>PCB</b> (the battery board) with: the two cells in <b>cell cradles</b> (<span className="ct-mono">holder-1</span>, <span className="ct-mono">holder-2</span>); three <b>nickel strips</b>: the series link B1+ → B2−, the pack negative (B1−) and the pack positive (B2+); the <b>BMS</b> electronics; the stack-through headers <span className="ct-mono">J901</span>/<span className="ct-mono">J902</span> that carry the battery bus and housekeeping to the EPS; the ground-test connector <span className="ct-mono">J1</span>; and the polyimide <b>film heater</b> <span className="ct-mono">HTR1</span> bonded over the cells. Use <b>Exploded view</b> to separate them.</P>
    </Step>
    <Step kind="principle" concept={<P>A cell is one electrochemical unit. A pack is cells plus wiring, protection and mounting. The laboratory bench (lesson 10) puts several complete packs side by side; that is not how the spacecraft is wired.</P>}>
      <P>Series connection adds voltages at the same current (<b>2S</b>: 7.2 V nominal); parallel connection adds capacities at the same voltage (<b>1P</b>: one string here, so no redundancy). The mechanical design (cradles, bonded heater, spot-welded strips) keeps the cells in place under launch loads and thermally coupled to the heater and thermistors.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>The pack voltage is the sum of the cell voltages; both cells carry the pack current.</P>}>
      <Eq tex={String.raw`V_\text{pack} = V_{B1} + V_{B2}, \qquad I_{B1} = I_{B2} = I_\text{pack} \;(\text{plus any balancing bleed})`} symbols={[["V_\\text{pack}", "pack terminal voltage", "V"], ["I_\\text{pack}", "pack current, positive in discharge", "A"]]} />
      <Eq tex={String.raw`E_\text{nameplate} = N_s\, V_\text{nom}\, Q = 2 \times 3.6\,\text{V} \times 2.8\,\text{Ah} = 20.16\,\text{Wh}`} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>The exploded view separates the parts along the board's axes so each can be selected; nothing is re-scaled.</P>}>
      <P>Isolating the battery hides the rest of the spacecraft; the <b>Hardware</b> workspace of the twin shows the same pack with its full tree and the engineering inspector, and with 2–4 packs the bench instances.</P>
      <TwinLinks part="battery" />
    </Step>
    <Step kind="code" min="engineering" concept={<P>Connections between parts are written down with their evidence: documented, inferred or unspecified.</P>}>
      <P>Mechanical and thermal links: <SrcRef path="packages/core/src/battery-twin/circuit.ts" symbol="MECHANICAL_LINKS, THERMAL_LINKS" />; the seeded cell spread of the pack: <SrcRef path="packages/core/src/eps/battery-ecm.ts" symbol="referencePack" />.</P>
      <Excerpt k="ecm-pack" caption="The reference pack: two cells with a seeded spread of capacity and resistance." />
    </Step>
    <EvidenceStep items={[
      "Strip and weld resistance are not specified (treated as zero).",
      "The board mass includes a computed FR-4 laminate; part masses are package estimates.",
      "The 3D pack is reference geometry, not a flight drawing.",
    ]} />
  </>;
}

function L08() {
  const b = REFERENCE_BMS;
  return <>
    <Step kind="hardware" concept={<P>The BMS is a controller chip, two power switches, a fuse, a current-sense resistor, two balancing circuits, thermistors and a heater. Select each one.</P>}>
      <P>Parts of the protection and monitoring electronics (all registry parts; nothing is added): <b>U1</b> BMS controller (TSSOP-16, part number not specified); <b>Q1/Q2</b> back-to-back protection MOSFETs (charge and discharge); <b>F1</b> 5 A chip fuse; <b>R1</b> 5 mΩ current-sense shunt; <b>R2/Q3</b> and <b>R3/Q4</b> passive balancing bleed resistor and switch per cell; <b>RT1/RT2</b> NTC thermistors bonded to the cells; <b>HTR1</b> film heater (powered from the EPS load switch LSW5); <b>C1/C2</b> decoupling and sense-filter capacitors; and the traces and nets that join them.</P>
    </Step>
    <Step kind="principle" concept={<P>The BMS watches each cell's voltage, the current and the temperature, and opens a switch before anything becomes unsafe. It also bleeds a little charge from the fuller cell so both stay level.</P>}>
      <P><b>Protection</b>: over-voltage opens the charge FET; under-voltage opens the discharge FET; over-current opens the FET of that direction and latches; over-temperature opens both; charging is blocked when cold. <b>Back-to-back FETs</b> let the BMS block one direction while still allowing the other. <b>Measurement</b>: the shunt converts current to a small voltage. <b>Balancing</b>: a cell above the balancing threshold is bled through its resistor. The <b>fuse</b> is the last line of defence for faults the BMS cannot stop.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Each protection is a threshold with a separate release threshold; balancing current is the cell voltage divided by the bleed resistance.</P>}>
      <Eq tex={String.raw`I_\text{bleed} = \frac{V_\text{cell}}{R_\text{bal}}, \qquad P_\text{bleed} = \frac{V_\text{cell}^2}{R_\text{bal}}`} symbols={[["R_\\text{bal}", `bleed resistance: ${BALANCING_OHM.model} Ω in the model (legacy), ${BALANCING_OHM.hardwareRecord} Ω in the hardware record — a recorded discrepancy`, "Ω"]]} note={`At 4.1 V and ${BALANCING_OHM.model} Ω: about ${(4.1 / BALANCING_OHM.model * 1000).toFixed(0)} mA and ${(4.1 ** 2 / BALANCING_OHM.model * 1000).toFixed(0)} mW.`} />
      <Eq tex={String.raw`V_\text{sense} = I\,R_1 = I \times 5\,\text{m}\Omega`} note="2.8 A gives 14 mV: small, so it is amplified before conversion (lesson 22)." />
      <P>Thresholds (research configuration): OV {b.ovV} V / release {b.ovReleaseV} V; UV {b.uvV} V / release {b.uvReleaseV} V under charge; OC {b.ocDischargeA} A discharge, {b.ocChargeA} A charge (latched); OT {b.otC} °C / {b.otReleaseC} °C; cold charge block at {b.utChargeC} °C / {b.utChargeReleaseC} °C.</P>
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Most BMS parts are tiny surface-mount packages; their size in the model is the package outline.</P>}>
      <P>The registry identifies each part by function and package (no manufacturer part numbers), and its fidelity record says which behaviour is computed: the FETs and balancing are switched by the model; the fuse curve, the IC's internal comparators and the FET ratings are <b>not specified</b>. Lesson 21 runs the state machine itself.</P>
      <TwinLinks part="bms" />
    </Step>
    <Step kind="code" min="engineering" concept={<P>The BMS logic is one function: thresholds in, switch states out.</P>}>
      <Excerpt k="bms" caption="bmsEvaluate: hysteresis, latching and the two FETs." />
    </Step>
    <EvidenceStep items={[
      "BMS thresholds are a research configuration, not data of a BMS IC; U1's part number and pin assignment are not specified.",
      "The two balancing resistances (47 Ω model, 39 Ω hardware record) are both assumptions; neither is verified hardware (recorded discrepancy BP-01).",
      "The flight sensing path of RT1/RT2 is not specified (they reach only the ground-test connector J1).",
    ]} />
  </>;
}

function L09() {
  return <>
    <Step kind="hardware" concept={<P>Follow the pack current: from pack negative through the switches and the shunt, through both cells and the fuse, to pack positive.</P>}>
      <P>The power loop, as documented and inferred from the registry nets: <M>{String.raw`\text{GND} \to Q_2 \to Q_1 \to R_1 \to \text{strip-2} \to B_1 \to \text{strip-1} \to B_2 \to \text{strip-3} \to F_1 \to V_\text{BAT}`}</M>; the EPS closes it through the stack header J901. Selection is synchronised between the component tree, the schematic, the 3D model (turn on the 3D view) and the inspector.</P>
    </Step>
    <Step kind="principle" concept={<P>Current flows only around a closed loop. Open any switch or blow the fuse and the whole pack current stops; the balancing bleed is a separate small loop across each cell.</P>}>
      <P>In a series loop every element carries the same current (Kirchhoff's current law at each node), and the voltages around the loop sum to zero (Kirchhoff's voltage law). The protection FETs are in the loop, so opening either interrupts it. Capacitors carry no DC current. Sense and control links carry information, not the pack current.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>The path is found by searching the graph of conducting parts, never drawn by hand.</P>}>
      <Eq tex={String.raw`\sum_\text{loop} V = 0: \quad V_\text{pack} = V_{B1} + V_{B2} - I\,(R_\text{shunt} + R_\text{FETs} + R_\text{fuse} + R_\text{strips})`} note="In the model the series resistances outside the cells are zero (not specified), so V_pack = V_B1 + V_B2." />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>When the BMS opens the discharge FET at the under-voltage limit, the current drops to zero and the arrows stop: the flow shown is the model's current, in its real direction.</P>}>
      <P>With switch states “from the circuit + BMS model” the lab replays a discharge from a low SOC: at the under-voltage trip, Q2 opens, the path becomes open and the current is zero. With “set by hand” you can open any element and watch the path search find no loop. Arrows are drawn only along parts that the graph search returns; no disconnected path is animated.</P>
      <TwinLinks part="battery:Q2" />
    </Step>
    <Step kind="code" min="engineering" concept={<P>The topology is a list of branches between registry nets, each with its evidence.</P>}>
      <P><SrcRef path="packages/core/src/battery-twin/circuit.ts" symbol="POWER_BRANCHES, currentPath, powerPathClosed" /> · view <SrcRef path="packages/experience/src/battery-twin/CircuitView.tsx" />.</P>
    </Step>
    <EvidenceStep items={[
      "Two strip connections are inferred from net names (marked inferred); body diodes and which FET blocks which direction are not specified.",
      "Fuse, FET, strip and shunt resistances are not modelled in the current solution.",
    ]} />
  </>;
}

function L10() {
  return <>
    <Step kind="hardware" concept={<P>On the virtual bench, 2 to 4 complete packs are connected in parallel. P1 is the spacecraft's pack; P2–P4 are copies of the same design.</P>}>
      <P>Inside each pack the two cells stay in <b>series</b>; between packs the bench connects complete packs in <b>parallel</b> on one common bus. <b>P1</b> is the CT-REF-3U spacecraft pack; <b>P2–P4</b> are further instances of the same reference design on a virtual laboratory bench. The bench is not spacecraft wiring and not an approved design: there is no interconnect resistance, precharge or current limiting, and series connection of packs is disabled.</P>
      <TwinLinks packs={3} />
    </Step>
    <Step kind="principle" concept={<P>Parallel packs share one voltage. A pack with a higher voltage or a lower resistance carries more of the current, so the sharing is not equal; at rest, a fuller pack charges an emptier one.</P>}>
      <P>All connected packs see the same bus voltage, so their currents adjust until each pack's terminal voltage equals it. Packs with different <b>state of charge</b> (different OCV) or <b>resistance</b> share unequally; at no load the difference drives a <b>circulating current</b> from the fuller to the emptier pack: energy moves between packs (internal transfer) and some is lost as heat. A pack whose BMS opens its FETs is <b>isolated</b>, and the others take its share.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>The bench solves two laws at every step: the currents add up to the load, and every pack's voltage equals the bus voltage.</P>}>
      <Eq tex={String.raw`\sum_k I_k = I_\text{bus}, \qquad \bar V_k(I_k) = V_\text{bus}\quad \forall k \text{ connected}`} symbols={[["I_k", "branch current of pack k, positive out of the pack", "A"], ["\\bar V_k(I_k)", "step-average terminal voltage of pack k at that current", "V"], ["V_\\text{bus}", "common bus voltage", "V"]]} />
      <Eq tex={String.raw`I_k \approx \frac{E_k - V_\text{bus}}{R_k}`} symbols={[["E_k", "pack open-circuit voltage", "V"], ["R_k", "sum of the cells' R0", "Ω"]]} note="A linearisation for intuition; the solver uses the full step-average branch model (lesson 15)." />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>The weaker pack starts at a lower SOC, so at rest current flows into it from the others; under load it supplies less.</P>}>
      <P>The branch-current chart shows the redistribution; the <b>pack-to-pack transfer</b> in the ledger counts energy that moved between packs through the bus, never delivered to the load. Equal sharing is a result to check, not an assumption: only identical packs at identical SOC share equally.</P>
      <Callout kind="honest">Virtual laboratory bench. Not flight wiring and not an approved design; P2–P4 do not exist in the spacecraft.</Callout>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The bench is the twin's network runner; the views are the twin's own.</P>}>
      <P><SrcRef path="packages/core/src/battery-twin/network.ts" symbol="runNetwork, BENCH_ASSUMPTIONS" /> · views <SrcRef path="packages/experience/src/battery-twin/BenchViews.tsx" /> · 3D <SrcRef path="packages/three/src/BatteryBench.tsx" />.</P>
      <Excerpt k="network-solve" caption="One bus solve: Newton on KCL/KVL." />
    </Step>
    <EvidenceStep items={[
      "Zero interconnect resistance; no precharge or current limiting; series packs rejected.",
      "Each pack's cells have their own seeded spread (seed + pack index), a documented assumption.",
      "An under-voltage-isolated pack cannot reconnect without charge current, which an isolated pack cannot receive.",
    ]} />
  </>;
}

export default { "battery-cell-anatomy": L06, "cubesat-battery-pack-architecture": L07, "battery-management-system": L08, "electrical-connections-and-current-flow": L09, "multi-pack-architecture": L10 } as Record<string, () => ReactElement>;
