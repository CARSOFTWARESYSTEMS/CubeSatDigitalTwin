"use client";
// Stage 01 · Understand: lessons 1–5. The shell supplies "What are we learning?", "Why does it matter?" and the way
// on; each body supplies steps 3–10 of the lesson pattern, with its lab in the experiment step.
import type { ReactElement } from "react";
import { Callout, Cite, Eq, Excerpt, M, P, Show, SrcRef, Step } from "../parts";
import { EvidenceStep, ExperimentStep, TwinLinks } from "./common";

function L01() {
  return <>
    <Step kind="hardware" concept={<P>The physical battery here is the CT-REF-3U pack: two 18650 lithium-ion cells in series on a board with a battery management system (BMS). It exists as a documented reference design and a 3D model; no physical unit is connected.</P>}>
      <P>The physical battery of this guide is the <b>CT-REF-3U reference pack</b>: two 18650 cells in series (2S1P), a protection and balancing BMS, a current shunt, a fuse, two thermistors and a film heater on one board, connected to the spacecraft's EPS through a stack header. It is a <b>fictional, documented reference design</b>: every part has a registry record and 3D geometry, but no unit has been built or measured.</P>
      <TwinLinks part="battery" />
    </Step>
    <Step kind="principle" concept={<P>A <b>model</b> is the equations. A <b>simulation</b> runs them through time with assumed inputs. An <b>emulation</b> behaves like the device at its interfaces. A <b>digital shadow</b> is fed automatically by measurements of one real battery. A <b>digital twin</b> also sends its predictions back to decisions about that battery.</P>}>
      <P>The terms differ in the <b>data integration</b> between the physical asset and the virtual one <Cite k="Kritzinger2018" />: a <b>digital model</b> exchanges no data automatically; a <b>digital shadow</b> receives data from the asset automatically; a <b>digital twin</b> exchanges data automatically in both directions. A <b>simulation</b> is a model executed through time; an <b>emulation</b> imitates a device's external behaviour (its telemetry, timing and protocol) so other systems can be tested against it. The National Academies' report on digital twins stresses that the bidirectional flow and the <b>verification, validation and uncertainty quantification</b> of the virtual representation are what make a twin trustworthy <Cite k="NASEM2024" />.</P>
      <P><b>Model-based engineering</b> uses such models as the primary engineering artefact: requirements, design trades and verification refer to the model rather than to documents alone. A model can be <b>physics-based</b> (conservation laws and constitutive relations, parameters with physical meaning, extrapolates with care) or <b>data-driven</b> (fitted to measurements, accurate inside its data, unreliable outside it). CubeTwin's battery is physics-based throughout; data-driven estimators are named as future research.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Mathematically, a twin is a model that is corrected by measurements: it predicts, compares the prediction with what the sensor says, and nudges its state toward the measurement.</P>}>
      <Eq tex={String.raw`x_{k+1} = f(x_k, u_k; \theta), \qquad \hat y_k = h(x_k, u_k; \theta)`}
        symbols={[["x_k", "state at step k (SOC and RC voltage of each cell)", "–, V"], ["u_k", "input (pack current, temperature)", "A, °C"], ["\\theta", "parameters (capacity, resistances, OCV table)", "Ah, Ω, V"], ["\\hat y_k", "predicted measurement (terminal voltage)", "V"]]}
        note="A simulation stops here: inputs are assumed, nothing corrects the state." />
      <Eq tex={String.raw`\hat x_k^{+} = \hat x_k^{-} + K_k\,\big(y_k - \hat y_k\big)`}
        symbols={[["y_k", "measured terminal voltage of the identified battery", "V"], ["K_k", "gain (for example a Kalman gain, lesson 14)", "1/V"], ["\\hat x_k^{\\pm}", "state before and after the correction", "–, V"]]}
        note="A digital shadow adds this measurement update; a twin also feeds decisions back. Neither is possible here: y_k does not exist without a connected battery." />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Running the equations, however accurately, tells you about an assumed battery. Only measurements of one identified battery can make the model about <i>that</i> battery, and only comparison with independent measurements shows how good it is.</P>}>
      <P>Moving the selector shows that the equations do not change between levels: the <b>data paths</b> do. A simulation alone does not establish a validated, physically synchronised twin because (1) its inputs are assumptions, not the battery's actual load and temperature history; (2) its parameters are representative, not identified on that battery; (3) its state is never corrected, so errors accumulate; and (4) nothing has compared its predictions with independent measurements under stated acceptance criteria <Cite k="NASA-STD-7009B" />. CubeTwin's battery twin is therefore labelled <b>SIMULATED</b> and <b>PHYSICAL BATTERY NOT CONNECTED</b> wherever it shows a number.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>Every run of the twin carries a record that says it was simulated, which model and parameters produced it, and how it ended.</P>}>
      <P>The provenance vocabulary is part of the twin's data contract: <SrcRef path="packages/core/src/battery-twin/contract.ts" symbol="TelemetryProvenance" /> (SIMULATED, EMULATED, MEASURED, ESTIMATED, REPLAYED) and <SrcRef path="packages/core/src/battery-twin/contract.ts" symbol="ModelDescriptor" />. Each run record sets <span className="ct-mono">provenance: "SIMULATED"</span>:</P>
      <Excerpt k="pack-twin" caption="runPackTwin builds the run record (schema, run ID, provenance, model, parameters, solver) before it runs the pack." />
    </Step>
    <EvidenceStep items={[
      "The maturity levels follow the data-integration distinction of Kritzinger et al. (2018); other definitions exist and are not contradicted here.",
      "CubeTwin's battery twin is a simulation of a reference design. No physical battery, sensor, BMS or telemetry link is connected, so no result is a measurement or a state estimate of real hardware.",
      "The return path of a spacecraft twin is advisory: operators decide. No remote actuation, charge control or protection override is implemented or implied.",
    ]} />
  </>;
}

function L02() {
  return <>
    <Step kind="hardware" concept={<P>The spacecraft makes power with solar panels, stores it in the battery and distributes it to the computer, attitude control, radio and payload.</P>}>
      <P>The <b>electrical power subsystem (EPS)</b> of the reference 3U CubeSat has body-mounted solar panels, maximum-power-point converters, the battery on its own board and switched power rails to the loads: on-board computer (OBC), attitude determination and control (ADCS), radio and payload. Power flows from the array through the EPS to the bus; the battery charges from surplus and discharges when the loads exceed the array <Cite k="SST-SoA" />.</P>
      <TwinLinks part="battery" />
    </Step>
    <Step kind="principle" concept={<P>In low Earth orbit the spacecraft passes through Earth's shadow on most orbits. In shadow the array produces nothing and the battery carries every load. In sunlight the array must power the loads <i>and</i> recharge the battery.</P>}>
      <P>A circular low-Earth orbit at 500 km lasts about 94 minutes. Depending on the Sun's angle to the orbit plane (β), up to about 38 % of it (about 36 minutes, at β = 0°) is spent in Earth's shadow <Cite k="Rickman2023" />. The battery must deliver the eclipse energy, the array must replace it (plus charge losses) during sunlight, and a <b>reserve margin</b> must remain for anomalies: if the state of charge falls to the reserve, operations are reduced; at the safe-mode threshold the spacecraft sheds loads.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Energy in the battery rises with the surplus power and falls with the deficit, with an efficiency loss in each direction.</P>}>
      <Eq tex={String.raw`\frac{dE}{dt} = \begin{cases} \eta_c\,(P_\text{bus} - P_\text{load}) & P_\text{bus} > P_\text{load} \\ -\,(P_\text{load} - P_\text{bus})/\eta_d & \text{otherwise} \end{cases}`}
        symbols={[["E", "energy stored in the battery", "J"], ["P_\\text{bus}", "array power delivered to the bus", "W"], ["P_\\text{load}", "power drawn by the loads", "W"], ["\\eta_c, \\eta_d", "charge and discharge efficiency (0.95 each in the reference mission)", "–"]]}
        note="Charging is also limited by the battery's maximum charge power and stops at full; discharging stops at the minimum SOC (unmet load)." />
      <Eq tex={String.raw`f_\text{ecl} = \frac{1}{\pi}\arccos\!\left(\frac{\sqrt{h^2 + 2 R_E h}}{(R_E + h)\cos\beta}\right), \quad |\beta| < \beta^* = \arcsin\frac{R_E}{R_E + h}`}
        symbols={[["f_\\text{ecl}", "fraction of the orbit in eclipse (cylindrical shadow)", "–"], ["h", "altitude", "m"], ["R_E", "Earth's equatorial radius, 6 378 137 m (WGS 84)", "m"], ["\\beta", "angle between the Sun direction and the orbit plane", "°"]]}
        note="Above β* the orbit is in continuous sunlight. Lesson 29 uses the same function for any altitude." />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>At β = 0° the eclipse is longest and the battery works hardest. Pointing the panels at the Sun raises generation; pointing at Earth lowers it. The balance per orbit tells you whether the battery ends the orbit fuller or emptier than it started.</P>}>
      <P>Raising β shortens the eclipse (and above about 68° at 500 km removes it), so the battery's depth of discharge falls. The <b>attitude</b> changes which faces see the Sun: Sun-pointing maximises array power; Earth-pointing (nadir) lowers it. A negative <b>energy balance</b> per orbit means the battery is drained over successive orbits and the spacecraft eventually reaches its reserve; lesson 30 runs many orbits and lesson 34 every scenario.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The eclipse fraction is computed by a short function from the orbit's size and β.</P>}>
      <Excerpt k="eclipse" caption="Cylindrical-shadow eclipse fraction (spec/models/eclipse.md)." />
      <P>The full mission engine is <SrcRef path="packages/core/src/simulate.ts" symbol="simulate" />; the battery's energy reservoir is <SrcRef path="packages/core/src/battery.ts" symbol="batteryFlows" />.</P>
    </Step>
    <EvidenceStep items={[
      "Energy model only (battery.energy.l1): no voltage or current; constant loads per operating mode; the reference spacecraft and its loads are fictional.",
      "Cylindrical Earth shadow (no penumbra, no atmosphere); circular orbit; β constant over the run.",
      "The battery is not thermally coupled in this view; heater energy is off in the reference mission.",
    ]} />
  </>;
}

function L03() {
  return <>
    <Step kind="hardware" concept={<P>Each 18650 cell of the pack is rated 2.8 Ah and 3.6 V nominal; two in series give 7.2 V nominal and about 20 Wh.</P>}>
      <P>The reference cell is rated <b>2.8 Ah</b> at <b>3.6 V nominal</b> (registry record <span className="ct-mono">battery:B1</span>; an assumption, no part number). In series, the pack carries the same current through both cells and adds their voltages: 7.2 V nominal, <M>{String.raw`2 \times 3.6 \times 2.8 = 20.16`}</M> Wh nameplate.</P>
      <TwinLinks part="battery:B1" />
    </Step>
    <Step kind="principle" concept={<P><b>Charge</b> (Ah) is how much current flowed for how long. <b>Energy</b> (Wh) is charge times voltage. <b>Power</b> (W) is how fast energy flows. <b>Resistance</b> inside the cell turns some of it into heat, and makes the voltage sag under load.</P>}>
      <P>Voltage is energy per unit charge; current is charge per unit time. A cell's <b>capacity</b> is the charge it delivers between full and empty under stated conditions. The <b>C-rate</b> expresses current relative to capacity (1C empties a full cell in about an hour). <b>SOC</b> is the fraction of the capacity still available, <b>DoD</b> its complement, <b>SOH</b> the present capacity relative to new. Efficiency is the energy out over the energy in.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>The formulas are simple: power is voltage times current; energy is power times time; resistance losses grow with the square of the current.</P>}>
      <Eq tex={String.raw`P = V I, \qquad E = \int P\,dt, \qquad Q = \int I\,dt`} symbols={[["P", "power", "W"], ["V", "voltage", "V"], ["I", "current (positive in discharge)", "A"], ["E", "energy", "J (1 Wh = 3600 J)"], ["Q", "charge", "C (1 Ah = 3600 C)"]]} />
      <Eq tex={String.raw`C_\text{rate} = \frac{I}{Q_\text{nom}}, \quad \text{SOC} = \frac{Q_\text{avail}}{Q_\text{max}}, \quad \text{DoD} = 1 - \text{SOC}, \quad \text{SOH} = \frac{Q_\text{max}}{Q_\text{new}}`}
        symbols={[["Q_\\text{nom}", "rated capacity", "Ah"], ["Q_\\text{max}", "present full capacity", "Ah"], ["Q_\\text{avail}", "charge still deliverable", "Ah"]]} />
      <Eq tex={String.raw`V_\text{term} \approx V_\text{OC} - I R, \qquad P_\text{loss} = I^2 R, \qquad \eta = \frac{E_\text{out}}{E_\text{in}}`}
        symbols={[["V_\\text{OC}", "open-circuit voltage", "V"], ["R", "internal resistance", "Ω"], ["\\eta", "efficiency", "–"]]} note="The ‘≈’ is the point of lesson 13: the real drop has a fast and a slow part." />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Doubling the current doubles the voltage drop and quadruples the heat. More cells in series raise voltage and energy, not capacity in Ah.</P>}>
      <P>The calculator's <b>usable energy</b> multiplies nameplate energy by SOH, the SOC window above the lowest allowed SOC and the discharge efficiency. The engine cross-check runs the actual circuit model with your capacity and R0: its delivered charge to 3.0 V is below the nameplate because the I·R drop and the RC polarisation reach the cut-off before the cell is empty, more so at higher current.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The cross-check calls the circuit model's constant-current discharge.</P>}>
      <Excerpt k="cc-discharge" caption="Constant-current discharge to a cut-off with exact steps and an energy ledger." />
    </Step>
    <EvidenceStep items={[
      "The formulas are educational; the cross-check uses the representative OCV table and R1/C1 of the circuit model, so it is a model result, not a datasheet value.",
      "Capacity depends on current, temperature and age; one number is a simplification.",
    ]} />
  </>;
}

function L04() {
  return <>
    <Step kind="hardware" concept={<P>Inside each steel can is a long sandwich of electrodes and separator, wound into a roll.</P>}>
      <P>An 18650 cell is a wound <b>jelly roll</b> of a copper foil coated with the negative electrode, a porous separator, an aluminium foil coated with the positive electrode and a second separator, inside a nickel-plated steel can; the positive cap carries a safety vent. The registry models the can, the cap and the jelly roll; the layers inside are <b>conceptual</b> (not drawn to scale in 3D).</P>
      <TwinLinks part="battery:B1#jelly-roll" />
    </Step>
    <Step kind="principle" concept={<P>On discharge, lithium ions leave the negative electrode, cross the electrolyte through the separator and enter the positive electrode. Electrons cannot cross the separator, so they go the long way, through the external circuit: that is the current that powers the spacecraft. Charging reverses both.</P>}>
      <P><b>Anode</b> and <b>cathode</b> name the electrodes by reaction (oxidation, reduction), so they swap on charge; battery engineers usually say <b>negative</b> (graphite, often with silicon) and <b>positive</b> (a lithium metal oxide). The <b>electrolyte</b> (a lithium salt in organic solvents) conducts ions, not electrons. The <b>separator</b> is a porous polymer film that keeps the electrodes apart. The <b>current collectors</b> (copper on the negative side, aluminium on the positive) carry electrons to the terminals. The cell voltage is the difference of the two electrodes' equilibrium potentials, each a function of its lithium content <Cite k="Doyle1993" />.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>The open-circuit voltage is the positive electrode's potential minus the negative electrode's, each depending on how full of lithium it is.</P>}>
      <Eq tex={String.raw`\text{Li}_x\text{C}_6 \;\rightleftharpoons\; \text{C}_6 + x\,\text{Li}^+ + x\,e^- \qquad \text{Li}_{1-x}\text{MO}_2 + x\,\text{Li}^+ + x\,e^- \;\rightleftharpoons\; \text{LiMO}_2`}
        note="Left: negative electrode (graphite) during discharge; right: positive electrode (metal oxide, M = Ni, Mn, Co …). Charging runs both to the left." />
      <Eq tex={String.raw`V_\text{OC} = U_+(\theta_+) - U_-(\theta_-), \qquad Q = n F`}
        symbols={[["U_\\pm", "equilibrium potential of each electrode vs. Li/Li⁺", "V"], ["\\theta_\\pm", "lithium stoichiometry of each electrode", "–"], ["n", "moles of lithium cycled", "mol"], ["F", "Faraday constant, 96 485 C/mol", "C/mol"]]} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>As the cell discharges, the negative electrode empties and the positive fills, so the voltage falls along the OCV curve. The picture shows directions, not real speeds or concentrations.</P>}>
      <P>The OCV readout follows the twin's representative OCV–SOC table, derived from the Chen 2020 electrode fits <Cite k="Chen2020" />. The layer thicknesses are those of the Chen 2020 LG M50 parameterisation, drawn to relative scale: they illustrate a typical cylindrical cell, not the CT-REF-3U cell, whose chemistry the reference design does not specify. Concentrations inside the particles and the electrolyte need a physics-based model: lesson 17 runs one (PyBaMM) on the published reference cell.</P>
    </Step>
    <Step kind="code" min="research" concept={<P>The OCV table used everywhere in the twin is a data file with its source.</P>}>
      <P>OCV–SOC table: <SrcRef path="spec/parameters/ocv-lgm50-chen2020.json" />; read by <SrcRef path="packages/core/src/eps/battery-ecm.ts" symbol="REFERENCE_OCV, ocvAt" />.</P>
    </Step>
    <EvidenceStep items={[
      "The cross-section is a conceptual illustration with directions of ion and electron flow; it is not an electrochemical simulation.",
      "The OCV values come from the representative table (Chen 2020 parameter set), not from a measured CT-REF-3U cell.",
    ]} />
  </>;
}

function L05() {
  return <>
    <Step kind="hardware" concept={<P>The reference pack is small: two cells, about 20 Wh, a 139 g board assembly. Every requirement below is checked against these numbers.</P>}>
      <P>CT-REF-3U assumptions (from the registry and the circuit model's parameter file): <b>2S1P</b> of 18650 cells, 2.8 Ah and 3.6 V nominal each (no part number), <b>20.16 Wh</b> nameplate, about <b>139 g</b> for the board assembly (registry roll-up; each cell 46 g, typical), BMS thresholds as a research configuration (UV 2.8 V, OV 4.25 V per cell, CC/CV 1.4 A to 4.2 V), a 5 A fuse, a film heater, thermistors on the cells, no redundancy (one string). The mission model uses 20 Wh, 10 % minimum SOC and 95 % efficiencies.</P>
      <TwinLinks part="battery" />
    </Step>
    <Step kind="principle" concept={<P>Size the battery for the worst eclipse at the end of the mission, keep the depth of each cycle shallow so it survives thousands of cycles, and keep it in its temperature range.</P>}>
      <P>A spacecraft battery is sized by <b>energy</b> (the longest eclipse load plus margin), <b>power</b> (the highest load peak, lesson 31) and <b>life</b> (cycle count and depth: about 5 500 orbits a year in LEO). <b>Chemistry</b> selection weighs specific energy, cycle life, temperature range and heritage; lithium-ion dominates small satellites <Cite k="SST-SoA" />. <b>Configuration</b> (cells in series for voltage, in parallel for capacity and redundancy) sets mass and volume. <b>Temperature</b>: lithium-ion cells must not be charged below about 0 °C and age faster when hot, hence heaters and thermistors. <b>End-of-life</b> capacity must still carry the eclipse. <b>Mass and volume</b> are bounded by the 3U envelope (100 × 100 × 340.5 mm, 6.00 kg typical maximum) <Cite k="CDS 14.1" />. <b>Safety</b>: lithium-ion cells can vent and burn; launch providers impose protection and testing requirements (lesson 38).</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Nameplate energy needed = eclipse energy ÷ (allowed depth of discharge × efficiency × end-of-life health).</P>}>
      <Eq tex={String.raw`E_\text{nameplate} \ge \frac{P_\text{ecl}\, t_\text{ecl}}{\text{DoD}_\text{max}\; \eta_d\; \text{SOH}_\text{EOL}}`}
        symbols={[["P_\\text{ecl}", "mean load in eclipse", "W"], ["t_\\text{ecl}", "longest eclipse (β = 0°)", "h"], ["\\text{DoD}_\\text{max}", "allowed depth of discharge per cycle", "–"], ["\\eta_d", "discharge path efficiency", "–"], ["\\text{SOH}_\\text{EOL}", "state of health at end of life", "–"]]} />
      <Eq tex={String.raw`N_\text{cycles} \approx \frac{t_\text{mission}}{T_\text{orbit}}`} symbols={[["N_\\text{cycles}", "charge/discharge cycles (one per orbit with an eclipse)", "–"], ["T_\\text{orbit}", "orbital period", "s"]]} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Lower orbits have longer eclipses relative to the orbit and more cycles per year; a larger eclipse load or a shallower allowed DoD needs a bigger battery.</P>}>
      <P>The required nameplate grows linearly with eclipse energy and inversely with allowed DoD, efficiency and end-of-life health. The DoD the reference pack would see is shown at beginning and end of life: a shallow DoD is what lets a LEO battery survive tens of thousands of cycles. Raising β shortens the eclipse; at high β there is none and the battery only covers peaks.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The nameplate energy is computed from the circuit model's parameters.</P>}>
      <P><SrcRef path="packages/core/src/battery-twin/quantities.ts" symbol="nameplateEnergyWh" />; orbit and eclipse: <SrcRef path="packages/core/src/orbit.ts" symbol="orbitalPeriod" />, <SrcRef path="packages/core/src/eclipse.ts" symbol="eclipseFraction" />.</P>
      <Callout kind="assumption">The required DoD for a mission life is a design decision backed by cycle-life data of the chosen cell; the calculator does not supply it.</Callout>
    </Step>
    <EvidenceStep items={[
      "Sizing arithmetic is educational; orbit period and eclipse come from the engine.",
      "Cell mass and capacity are reference-design assumptions; no cell part number, datasheet or test data exists for CT-REF-3U.",
      "No redundancy analysis, radiation or reliability model is included.",
    ]} />
  </>;
}

export default { "what-is-a-battery-digital-twin": L01, "why-satellites-need-batteries": L02, "battery-fundamentals": L03, "lithium-ion-operation": L04, "satellite-battery-requirements": L05 } as Record<string, () => ReactElement>;
