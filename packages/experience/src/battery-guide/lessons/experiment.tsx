"use client";
// Stage 05 · Experiment: lessons 26–34, the experiments a battery engineer runs, on the twin's own runners.
import type { ReactElement } from "react";
import { REFERENCE_BMS } from "../../../../core/src/eps/battery-ecm";
import { Callout, Eq, Excerpt, P, SrcRef, Step } from "../parts";
import { EvidenceStep, ExperimentStep, TwinLinks } from "./common";

const B = REFERENCE_BMS;

function L26() {
  return <>
    <Step kind="hardware" concept={<P>The pack is discharged at a constant current through the EPS port until its BMS stops it.</P>}>
      <P>Current flows from the cells through the shunt, FETs and fuse to the load (lesson 9). The BMS watches the lowest cell and opens the discharge FET at {B.uvV} V.</P>
      <TwinLinks part="battery:Q2" />
    </Step>
    <Step kind="principle" concept={<P>At constant current the voltage falls as the cells empty, slowly in the middle and steeply near the end. Higher current reaches the cut-off sooner and delivers less charge.</P>}>
      <P>The terminal voltage follows the OCV curve, lowered by I·R0 and the polarisation. Near empty the OCV falls steeply and the lowest cell (the seeded spread makes the cells differ) reaches the cut-off first: the pack is limited by its weakest cell. After the trip the voltage recovers as the polarisation relaxes: the cell is not empty, it reached the voltage limit at that current.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Delivered charge = current × time to the cut-off; energy = ∫ V·I dt.</P>}>
      <Eq tex={String.raw`Q_\text{del} = I\, t_\text{cut}, \qquad E_\text{del} = \int_0^{t_\text{cut}} V_\text{pack}\, I\, dt, \qquad t_\text{cut}: \min_k V_k(t) = V_\text{UV}`} symbols={[["V_\\text{UV}", `under-voltage threshold (${B.uvV} V per cell)`, "V"]]} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Doubling the current more than doubles the losses and ends the discharge earlier with less charge delivered; the heat in R0 grows with the square of the current.</P>}>
      <P>Voltage, current, SOC, energy and heat all come from one run. The trip time is located inside the step to 1 µs. Repeat the run in the Operate workspace to see the 3D component states and the circuit at the same time t.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The lab and the Operate workspace call the same runner.</P>}>
      <Excerpt k="pack-twin" caption="runPackTwin." />
    </Step>
    <EvidenceStep items={["Isothermal; temperature only sets the BMS limits.", "Seeded cell spread; BMS thresholds are a research configuration."]} />
  </>;
}

function L27() {
  return <>
    <Step kind="hardware" concept={<P>The charger pushes current into the pack through the EPS; the BMS can block charging when a cell is too full, too hot or too cold.</P>}>
      <P>Charge current enters through J901 and the charge FET Q1. The BMS opens Q1 for over-voltage ({B.ovV} V), charge over-current ({B.ocChargeA} A), over-temperature and cold (≤ {B.utChargeC} °C).</P>
    </Step>
    <Step kind="principle" concept={<P>First constant current until the highest cell reaches 4.2 V, then constant voltage while the current falls; stop when the current is small.</P>}>
      <P><b>CC phase</b>: {B.chargeCurrentA} A until the highest cell reaches {B.chargeVoltageV} V. <b>CV phase</b>: the charger holds that cell at {B.chargeVoltageV} V; the current tapers as the polarisation relaxes and the OCV rises. <b>Termination</b> at {B.terminationCurrentA} A (C/20). The CV phase adds little charge but takes long. <b>BMS constraints</b>: below {B.utChargeC} °C the charge is blocked.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>In CV, the current is whatever keeps the highest cell at exactly 4.2 V.</P>}>
      <Eq tex={String.raw`I_\text{CV} = \max_k \frac{V_{\text{OC},k} - v_{1,k} - V_\text{CV}}{R_{0,k}}, \qquad \text{stop when } |I_\text{CV}| < I_\text{term}`} symbols={[["V_\\text{CV}", `charge voltage (${B.chargeVoltageV} V)`, "V"], ["I_\\text{term}", `termination current (${B.terminationCurrentA} A)`, "A"]]} note="Evaluated each 1 s sub-step of the CV phase (charging current is negative in the twin's convention)." />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>The higher cell reaches 4.2 V first and decides the switch to CV; balancing then bleeds it so the lower one can catch up.</P>}>
      <P>Starting lower lengthens the CC phase; the CV phase length depends on the RC time constant and the OCV slope near full. Try a cell temperature of −5 °C: the BMS blocks the charge.</P>
    </Step>
    <Step kind="code" min="research" concept={<P>The CV phase is part of the pack runner.</P>}>
      <Excerpt k="pack-run" caption="runPack (the CC/CV branch sets the current that holds the highest cell at the CV voltage)." />
    </Step>
    <EvidenceStep items={["Ideal charger (no ripple, no supply limit).", "Termination at C/20 as configured."]} />
  </>;
}

function L28() {
  return <>
    <Step kind="hardware" concept={<P>Radio transmissions and payload operations draw short, high currents from the pack.</P>}>
      <P>A transmitter burst or an actuator draws a current pulse through the same path as a steady load; the shunt sees it, the BMS checks it against the over-current threshold ({B.ocDischargeA} A).</P>
    </Step>
    <Step kind="principle" concept={<P>Each pulse drops the voltage instantly (R0) and then a little more (RC); in the rest it recovers, but the charge used is gone.</P>}>
      <P>The instant drop identifies the <b>internal resistance</b>; the slower sag and the <b>recovery</b> after the pulse are the <b>polarisation</b> charging and discharging with τ = R1·C1. Repeated pulses walk the SOC down while the voltage recovers between them.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Drop at the end of a pulse = I·R0 + I·R1·(1 − e^(−t/τ)).</P>}>
      <Eq tex={String.raw`\Delta V(t_p) = I R_0 + I R_1 \big(1 - e^{-t_p/\tau}\big), \qquad v_1(t_p + t_r) = v_1(t_p)\, e^{-t_r/\tau}`} symbols={[["t_p, t_r", "pulse and rest length", "s"]]} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Short rests do not let the polarisation relax, so it builds up from pulse to pulse.</P>}>
      <P>With rests shorter than about 3τ the RC voltage does not return to zero, and each pulse starts lower. Pulses above {B.ocDischargeA} A trip the over-current protection, which latches.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>A pulse train is a “profile” protocol step.</P>}>
      <P><SrcRef path="packages/core/src/battery-twin/pack-twin.ts" symbol="ProtocolStep (profile)" />.</P>
    </Step>
    <EvidenceStep items={["One RC pair; R0 constant with SOC.", "Seeded cell spread."]} />
  </>;
}

function L29() {
  return <>
    <Step kind="hardware" concept={<P>In eclipse the battery alone powers the spacecraft.</P>}>
      <P>With the array dark, every load (OBC, EPS overhead, ADCS, receiver, payload if scheduled) is served from the pack through the EPS converters.</P>
    </Step>
    <Step kind="principle" concept={<P>Energy needed = load × eclipse duration ÷ efficiency. It must fit between the SOC at eclipse entry and the reserve. The eclipse duration depends on altitude and β: there is no single eclipse length.</P>}>
      <P>Relationship: <b>capacity</b> and <b>initial SOC</b> set the available energy; <b>load</b> and <b>eclipse duration</b> set the demand; <b>conversion losses</b> (discharge efficiency) raise it; the <b>reserve margin</b> is what must remain. The eclipse fraction depends on altitude and β (lesson 2); assuming a fixed eclipse duration is wrong for most orbits.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>End SOC = start SOC − load × time ÷ (efficiency × capacity).</P>}>
      <Eq tex={String.raw`\Delta\text{SOC}_E = \frac{P_\text{load}\, t_\text{ecl}}{\eta_d\, E_\text{cap}}, \qquad \text{margin} = \text{SOC}_\text{entry} - \Delta\text{SOC}_E - \text{SOC}_\text{reserve}`}
        symbols={[["E_\\text{cap}", "capacity of the energy model (20 Wh × SOH)", "Wh"], ["\\eta_d", "discharge efficiency (0.95)", "–"], ["t_\\text{ecl}", "eclipse duration from altitude and β", "h"]]} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>The energy model says how much charge is left; the circuit model says whether the cell voltage stays above the protection limit at that current.</P>}>
      <P>Two models answer two questions: the mission energy model the SOC at eclipse exit, the circuit model the voltage margin. They use different SOC definitions (energy vs charge), so their numbers differ slightly by design.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>Both models are called through the twin's contract.</P>}>
      <P><SrcRef path="packages/core/src/battery-twin/pack-twin.ts" symbol="runMissionEnergy, runPackTwin" /> · <SrcRef path="packages/core/src/eclipse.ts" symbol="eclipseFraction" />.</P>
      <Excerpt k="eclipse" />
    </Step>
    <EvidenceStep evidence={["SIMULATED", "EDUCATIONAL CALCULATION"]} items={["Constant load through the eclipse; the circuit model runs at constant current, not constant power.", "Cylindrical shadow; circular orbit."]} />
  </>;
}

function L30() {
  return <>
    <Step kind="hardware" concept={<P>Orbit after orbit the array charges the battery through the EPS in sunlight and the battery discharges in eclipse.</P>}>
      <P>Body-mounted panels generate according to their angle to the Sun (attitude); the EPS charges the battery from the surplus, limited by the maximum charge power; loads vary with operating mode (payload windows, ground passes, safe mode).</P>
    </Step>
    <Step kind="principle" concept={<P>Each orbit is one shallow cycle. If the orbit's energy balance is positive the battery returns to full; if not, it drains a little every orbit.</P>}>
      <P>Generation depends on attitude and β; loads on the mission timeline; the result is a periodic SOC pattern. The cycle depth and count feed the ageing model: about 15 cycles a day at 500 km.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Equivalent full cycles per day = energy discharged per day ÷ nominal energy.</P>}>
      <Eq tex={String.raw`\text{EFC/day} = \frac{\int P_\text{dis}\,dt}{E_\text{nom}\; t_\text{days}}`} symbols={[["P_\\text{dis}", "battery discharge power", "W"], ["E_\\text{nom}", "nominal energy (20 Wh)", "Wh"]]} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Earth-pointing generates less than Sun-pointing; with the heavier nadir-science scenario the SOC trends down.</P>}>
      <P>Mission profiles are data: the scenarios are documented overrides of the reference mission file, run by the mission engine without any unrelated application module.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The mission engine and the scenario file.</P>}>
      <P><SrcRef path="packages/core/src/simulate.ts" symbol="simulate" /> · <SrcRef path="spec/parameters/reference-3u.scenarios.json" /> · <SrcRef path="packages/core/src/reference.ts" symbol="scenarioParameters" />.</P>
    </Step>
    <EvidenceStep evidence={["SIMULATED", "REPRESENTATIVE PARAMETERS"]} items={["Energy model only; β constant over the run.", "Ageing projection with representative coefficients at 20 °C."]} />
  </>;
}

function L31() {
  return <>
    <Step kind="hardware" concept={<P>Radio, attitude control and payload can all draw power at once; the battery delivers the peak.</P>}>
      <P>Reference loads: OBC 0.4 W, EPS overhead 0.2 W, ADCS 0.8 W, receiver 0.3 W, transmitter 4 W, payload 1.5 W (reference mission file): all at once 7.2 W, about 1.0 A at 7.2 V nominal. A more demanding payload, say 25 W, would draw about 3.5 A.</P>
    </Step>
    <Step kind="principle" concept={<P>A peak is short but deep: the voltage sags by current × resistance. The margin to the protection limits at the worst moment is what matters.</P>}>
      <P>Instantaneous power demand sets the current; the voltage sag grows with current and with low SOC (lower OCV) and cold (higher resistance). The BMS trips over-current above {B.ocDischargeA} A regardless of SOC.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Current ≈ power ÷ voltage; voltage ≈ OCV − I·R.</P>}>
      <Eq tex={String.raw`I \approx \frac{P}{V_\text{pack}}, \qquad V_\text{min} \approx \text{OCV}(\text{SOC}) - I\,(R_0 + R_1(1 - e^{-t/\tau}))\;\text{per cell}`} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Start the peak at a lower SOC and the margin to the under-voltage limit shrinks; push the peak above 4 A and the BMS cuts it off.</P>}>
      <P>The peak's energy is small; its voltage sag is what limits it. A latched over-current trip ends the experiment: in flight it would need a reset command.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>Loads come from the reference mission file.</P>}>
      <P><SrcRef path="spec/parameters/reference-3u.json" /> (loads) · <SrcRef path="packages/core/src/battery-twin/pack-twin.ts" symbol="configWarnings" />.</P>
    </Step>
    <EvidenceStep items={["Current profile, not a power profile.", "Isothermal."]} />
  </>;
}

function L32() {
  return <>
    <Step kind="hardware" concept={<P>Three packs on the bench; one cell of the third pack starts half empty.</P>}>
      <P>P1 (spacecraft pack) and bench instances P2 and P3. Cell B1 of P3 starts at 50 % SOC, every other cell at 90 %. Each pack has its own BMS.</P>
      <TwinLinks packs={3} />
    </Step>
    <Step kind="principle" concept={<P>Unequal packs share unequally; when the weakest one reaches its limit, its BMS isolates it and the others carry the whole load.</P>}>
      <P><b>Unequal cell behaviour</b>: within a pack, the lowest cell trips first. <b>Current sharing</b>: between packs, by OCV and resistance. <b>Balancing</b>: within a pack only, never between packs. <b>Protection events</b>: per pack. <b>Availability</b>: after isolation the bench has fewer packs; the remaining ones carry more current and empty faster.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>After isolation, the same bus current is divided by fewer packs.</P>}>
      <Eq tex={String.raw`I_k^\text{after} \approx I_k^\text{before}\, \frac{n}{n - 1}\quad(\text{similar packs})`} note="Only for similar packs; the solver computes the actual redistribution." />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>The isolation event appears in the chart as a step in the other packs' currents.</P>}>
      <P>With the defaults, P3's cell B1 reaches the 2.8 V under-voltage threshold at about 83 min and its BMS isolates P3; P1 and P2 then carry the whole 4.2 A. About five minutes later P1 reaches under-voltage, and P2, now alone with 4.2 A, trips on over-current: the bench has no pack left. Starting a whole pack low instead trips it at connection, before any discharge: the current the fuller packs push into it exceeds its 2 A charge limit.</P>
      <P>An under-voltage-isolated pack cannot reconnect: it would need charge current, which it cannot receive while isolated. This is a documented assumption of the bench.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>Isolation and reconnection are handled by the network runner.</P>}>
      <P><SrcRef path="packages/core/src/battery-twin/network.ts" symbol="runNetwork (isolated / reconnected events)" />.</P>
    </Step>
    <EvidenceStep items={["Virtual bench, not spacecraft wiring.", "Zero interconnect resistance."]} />
  </>;
}

function L33() {
  return <>
    <Step kind="hardware" concept={<P>The same pack, aged and cold, against a new pack at room temperature.</P>}>
      <P>Ageing and temperature change the cells' capacity and resistances; the pack's hardware and BMS limits stay the same.</P>
    </Step>
    <Step kind="principle" concept={<P>Cold raises resistance and reduces accessible capacity; ageing does both permanently. Heat speeds up ageing.</P>}>
      <P><b>Low temperature</b>: higher resistance (Arrhenius), lower accessible capacity, charging blocked below {B.utChargeC} °C. <b>High temperature</b>: lower resistance but faster ageing; the BMS opens both FETs at {B.otC} °C. <b>Capacity degradation</b> and <b>resistance growth</b> from the ageing model. <b>End-of-life margins</b>: the eclipse energy must still fit (lesson 29).</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>The aged cell has capacity × SOH × cold factor, and resistance × temperature factor × ageing factor.</P>}>
      <Eq tex={String.raw`Q = Q_0\,\text{SOH}\,\big(1 - c\,\max(0, 25 - T)\big), \qquad R_0 = R_{0,\text{ref}}\; k_R(T)\; \big(1 + g(1 - \text{SOH})\big)`} symbols={[["c", "cold capacity loss (0.6 %/K below 25 °C, representative)", "1/K"]]} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>The aged, cold pack reaches the cut-off much earlier: less capacity and more voltage drop.</P>}>
      <P>Both effects are representative: the ageing coefficients are not fitted to any cell. The lesson shows sensitivity, not a prediction.</P>
      <Callout kind="limitation">The circuit model stays isothermal: temperature enters only through these parameter factors and the BMS limits, never as a computed temperature.</Callout>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The aged parameters feed the network runner with one pack.</P>}>
      <Excerpt k="ageing" caption="agedCell." />
    </Step>
    <EvidenceStep items={["Representative ageing and temperature coefficients.", "R1 is aged too in agedCell but the bench override accepts capacity and R0 only: R1 stays at the reference value here."]} />
  </>;
}

function L34() {
  return <>
    <Step kind="hardware" concept={<P>The whole spacecraft, every scenario: does the battery have margin?</P>}>
      <P>The assessment runs the reference mission under each documented scenario: nominal, increased demand with nadir pointing, degraded battery and reduced load.</P>
    </Step>
    <Step kind="principle" concept={<P>Sufficiency means no unmet load, the lowest SOC above the reserve, peak currents within the protection limits, temperatures within limits, and all packs available.</P>}>
      <P><b>Energy sufficiency</b>: no unmet load over the period. <b>Minimum SOC</b> against the reserve and safe-mode thresholds. <b>Peak current</b> against {B.ocDischargeA} A (lesson 31). <b>Battery reserve</b> for anomalies. <b>Temperature limits</b>: not assessed for the battery (isothermal model). <b>Pack availability</b>: one pack, no redundancy. <b>Model limitations</b> decide what the verdict can mean.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Margin = lowest SOC − reserve SOC.</P>}>
      <Eq tex={String.raw`\text{margin} = \min_t \text{SOC}(t) - \text{SOC}_\text{reserve}, \qquad \text{verdict} = \begin{cases}\text{fails} & E_\text{unmet} > 0 \lor N_\text{safe} > 0 \\ \text{below reserve} & \text{margin} < 0 \\ \text{margin} & \text{otherwise}\end{cases}`} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Some scenarios have margin, some do not; the table says which and by how much.</P>}>
      <P>The assessment combines what the energy model can say. It is not a flight-readiness statement: it needs worst-case seasons, end-of-life degradation, measured loads and array data, and the peak-current and thermal checks of lessons 31 and 16.</P>
      <Callout kind="honest">No mission readiness or flight qualification is claimed.</Callout>
    </Step>
    <Step kind="code" min="engineering" concept={<P>Metrics come with every mission run.</P>}>
      <P><SrcRef path="packages/core/src/simulate.ts" symbol="Metrics (minSoc, unmetWh, safeEntries, meanOrbitBalanceWh)" />.</P>
    </Step>
    <EvidenceStep items={["Fictional reference spacecraft and scenarios.", "One β for the whole run; energy model only."]} />
  </>;
}

export default { "constant-current-discharge": L26, "cc-cv-charging": L27, "pulse-load-experiment": L28, "satellite-eclipse-survival": L29, "orbital-charge-discharge-cycling": L30, "payload-peak-load-operation": L31, "cell-imbalance-and-pack-isolation": L32, "thermal-and-ageing-scenarios": L33, "satellite-mission-energy-assessment": L34 } as Record<string, () => ReactElement>;
