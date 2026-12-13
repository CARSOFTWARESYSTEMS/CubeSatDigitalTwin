"use client";
// Stage 03 · Model: lessons 11–18, the equations of the cell, pack and network and where their parameters come from.
import type { ReactElement } from "react";
import { REFERENCE_CELL_ECM } from "../../../../core/src/eps/battery-ecm";
import { REFERENCE_AGEING } from "../../../../core/src/battery-ageing";
import { LazyLab, NetworkSolveLab } from "../labs";
import { Callout, Cite, Eq, Excerpt, M, P, Show, SrcRef, Step } from "../parts";
import { EvidenceStep, ExperimentStep, TwinLinks } from "./common";

const C = REFERENCE_CELL_ECM;

function L11() {
  return <>
    <Step kind="hardware" concept={<P>Characterisation means measuring a real cell on a cycler: capacity, the open-circuit voltage curve and the resistances, at several temperatures. No CT-REF-3U cell has been characterised; the model's values are assumptions.</P>}>
      <P>A battery laboratory uses a <b>calibrated cycler</b> (programmable current, precise voltage and current measurement), a <b>temperature chamber</b>, thermocouples on the cell, and safety enclosures. For CT-REF-3U no datasheet or test exists: capacity {C.capacityAh} Ah, R0 {C.r0Ohm * 1000} mΩ, R1 {C.r1Ohm * 1000} mΩ and C1 {C.c1F} F are <b>stated assumptions</b>; the OCV–SOC curve is derived from a published parameter set <Cite k="Chen2020" />.</P>
      <Callout kind="warning">Lithium-ion testing follows the laboratory's approved safety procedures (enclosures, limits, supervision, fire response). Nothing in this guide replaces them.</Callout>
    </Step>
    <Step kind="principle" concept={<P>Capacity: discharge slowly from full to empty and count the charge. OCV curve: measure the voltage at rest at many SOC points. Resistance: apply a short pulse and watch how the voltage jumps and then sags.</P>}>
      <P><b>Datasheet interpretation</b>: rated capacity is defined at a stated current, temperature and cut-off; cycle life at a stated DoD and temperature; values are typical or minimum. <b>Capacity test</b>: CC/CV charge, rest, low-rate discharge to the cut-off, charge counted. <b>OCV–SOC</b>: pseudo-OCV (very low rate, averaging charge and discharge) or GITT/incremental pulses with long rests. <b>Pulse identification (HPPC-type)</b>: the instant voltage step gives R0; the slow part gives R1 and τ. <b>Temperature dependency</b>: repeat at several temperatures (resistance rises in the cold). <b>Efficiency</b>: charge (coulombic) and energy efficiency from charge/discharge cycles. <b>Ageing</b>: repeat the reference tests periodically during cycling. <b>Uncertainty</b>: instrument accuracy, temperature control and cell-to-cell spread are part of every result.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>The instant voltage step divided by the current step is R0; the relaxation after the pulse follows an exponential whose time constant is τ.</P>}>
      <Eq tex={String.raw`R_0 = \frac{\Delta V_\text{instant}}{\Delta I}, \qquad V(t) = V_\infty - \Delta V_1\, e^{-t/\tau}, \qquad R_1 = \frac{\Delta V_1}{I\,(1 - e^{-t_p/\tau})}`}
        symbols={[["\\Delta V_\\text{instant}", "voltage step at the current step", "V"], ["V_\\infty", "relaxed voltage after the pulse", "V"], ["\\tau", "time constant R1·C1", "s"], ["t_p", "pulse length", "s"]]} />
      <Eq tex={String.raw`\ln\!\big(V_\infty - V(t)\big) = \ln \Delta V_1 - \frac{t}{\tau}`} note="Linear in t: fitted by least squares. Noise near the end of the relaxation is excluded (the logarithm amplifies it)." />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>With little noise the identified values match the hidden true ones closely; with more noise the relaxation fit (R1, τ) suffers first, because the signal it fits is small.</P>}>
      <P>R0 comes from one voltage difference and is robust; R1 and τ come from a fit to a relaxation of a few tens of millivolts and are sensitive to noise and to where the fit window ends. Changing the SOC moves the pulse along the OCV curve: the model's R0 does not change with SOC (a simplification); a real cell's does. The downloadable CSV records its provenance (SYNTHETIC, generator, true parameters, noise, seed).</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The synthetic pulse is the model's exact response; the fit uses the engine's least-squares solver.</P>}>
      <Excerpt k="lstsq" caption="Least squares by Householder QR (no normal equations)." />
      <P>Response: <SrcRef path="packages/core/src/ecm-estimation.ts" symbol="profileResponse" /> · parameters <SrcRef path="packages/core/src/eps/parameters.ts" symbol="EPS_L2_PARAMETERS" />.</P>
    </Step>
    <EvidenceStep items={["Synthetic data from the model itself: the identification error is visible only because the truth is known.", "One RC pair; R0 constant with SOC and temperature.", "No measured CT-REF-3U data exists; the example datasets are labelled SYNTHETIC."]} />
  </>;
}

function L12() {
  return <>
    <Step kind="hardware" concept={<P>The quantities here are what the shunt, the cell-voltage taps and the BMS would measure: current, voltage, and from them charge and energy.</P>}>
      <P>Current through the shunt <span className="ct-mono">R1</span>, cell voltages at the sense nets <span className="ct-mono">CELL1</span>/<span className="ct-mono">CELL2</span>, pack voltage at <span className="ct-mono">VBAT</span>. The twin's <b>sign convention</b>: current and power at the pack terminals are <b>positive in discharge</b>.</P>
      <TwinLinks part="battery:R1" />
    </Step>
    <Step kind="principle" concept={<P>Charge is conserved: what leaves the cell is counted by integrating the current. Energy is conserved too: chemical energy released = energy at the terminals + heat + energy stored in the polarisation.</P>}>
      <P>Ohm's law relates the voltage across a resistance to the current through it. Power is the product of voltage and current; energy is its integral over time. <b>Coulomb counting</b> integrates the measured current to track the charge removed; dividing by the capacity gives the SOC change. <b>Charge conservation</b>: the charge counted at the terminals equals the change in stored charge (no side reactions in the model). <b>Energy conservation</b>: the ledger of every run closes to rounding.</P>
    </Step>
    <Step kind="model" concept={<P>The SOC falls by the charge drawn divided by the capacity; a constant sensor bias b adds an error b·t/Q.</P>}>
      <Eq tex={String.raw`V = I R, \qquad P = V I, \qquad E = \int_0^t V(s)\,I(s)\,ds`} symbols={[["V", "voltage", "V"], ["I", "current (+ discharge)", "A"], ["R", "resistance", "Ω"], ["P", "power", "W"], ["E", "energy", "J"]]} />
      <Eq tex={String.raw`\text{SOC}(t) = \text{SOC}_0 - \frac{1}{3600\,Q}\int_0^t I(s)\,ds`} symbols={[["Q", "capacity", "Ah"], ["3600", "seconds per hour: converts A·s to Ah", "s/h"]]} note="Charge-based SOC of one cell. 1 Ah = 3600 C; 1 Wh = 3600 J." />
      <Eq tex={String.raw`\Delta\text{SOC}_\text{error} = \frac{b\,t}{3600\,Q}`} symbols={[["b", "constant current-sensor bias", "A"], ["t", "elapsed time", "s"]]} />
      <Eq tex={String.raw`E_\text{chem} = E_\text{terminal} + Q_{R_0} + Q_{R_1} + \Delta E_{C_1}`} note="The energy ledger every run reports; its residual is checked by tests (lesson 35)." />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>The engine's SOC fall equals the closed form exactly; the biased counter drifts away linearly with time, which is why counting alone is not enough (lesson 14).</P>}>
      <P>The engine's SOC change matches <M>{String.raw`I t / 3600 Q`}</M> to rounding, because the cell step integrates the constant current exactly. The terminal energy is less than <M>{String.raw`V_\text{nom} I t`}</M> because the voltage falls along the OCV curve and by the resistive drop.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>Each step of the cell returns the charge, energy and heat of that step; runs add them up.</P>}>
      <Excerpt k="ecm-step" caption="cellStep returns chargeC, chemicalJ, terminalJ, heatR0J, heatR1J, rcStoredJ for one exact step." />
      <P>Definitions of every quantity (units, sign, which model computes it): <SrcRef path="packages/core/src/battery-twin/quantities.ts" symbol="quantityDefinitions" /> · <SrcRef path="spec/models/battery-quantities.md" />.</P>
    </Step>
    <EvidenceStep items={["Charge-based SOC (the circuit model) and energy-based SOC (the mission model) are different quantities; both are defined in battery-quantities.md.", "Constant capacity; no self-discharge or side reactions."]} />
  </>;
}

function L13() {
  return <>
    <Step kind="hardware" concept={<P>The circuit model stands for each cell B1 and B2.</P>}>
      <P>The Thévenin equivalent circuit is the electrical behaviour model of each cell (<span className="ct-mono">battery:B1</span>, <span className="ct-mono">battery:B2</span>) in every pack run of the twin: model <span className="ct-mono">battery.thevenin.l2</span>.</P>
      <TwinLinks part="battery:B1" />
    </Step>
    <Step kind="principle" concept={<P>When current flows the voltage drops at once (resistance of the materials), then keeps sagging for tens of seconds (charge-transfer and diffusion processes, lumped into one RC pair), and recovers when the current stops.</P>}>
      <P>The <b>open-circuit voltage</b> is the equilibrium voltage at the present SOC. The <b>ohmic resistance</b> R0 (electrolyte, contacts, collectors) gives an instant drop. The <b>RC pair</b> R1‖C1 lumps slower polarisation (charge transfer, double layer, short-time diffusion) into one time constant τ = R1·C1. The <b>terminal voltage</b> is OCV minus both drops. Real cells need several RC pairs and parameters that vary with SOC and temperature; the twin uses one pair and constant parameters.</P>
    </Step>
    <Step kind="model" concept={<P>Terminal voltage = OCV − instant drop − slow drop; the slow drop grows towards I·R1 with time constant τ.</P>}>
      <Eq tex={String.raw`V = \text{OCV}(\text{SOC}) - I R_0 - v_1, \qquad \frac{dv_1}{dt} = -\frac{v_1}{R_1 C_1} + \frac{I}{C_1}, \qquad \frac{d\,\text{SOC}}{dt} = -\frac{I}{3600\,Q}`}
        symbols={[["v_1", "voltage across the RC pair", "V"], ["R_0", `ohmic resistance (reference ${C.r0Ohm * 1000} mΩ)`, "Ω"], ["R_1", `polarisation resistance (reference ${C.r1Ohm * 1000} mΩ)`, "Ω"], ["C_1", `polarisation capacitance (reference ${C.c1F} F)`, "F"], ["Q", `capacity (reference ${C.capacityAh} Ah)`, "Ah"]]} />
      <Eq tex={String.raw`v_1(t + \Delta t) = I R_1 + \big(v_1(t) - I R_1\big)\, e^{-\Delta t/\tau}, \qquad \tau = R_1 C_1`} note="The exact solution at constant current over a step: the twin uses it instead of a numerical integrator, so the step size introduces no error." />
      <Show min="research"><Eq tex={String.raw`R_0(T) = R_{0,\text{ref}}\, \exp\!\Big(\frac{E_{a,R}}{R_g}\Big(\frac{1}{T} - \frac{1}{T_\text{ref}}\Big)\Big)`} note={`Temperature dependence as used by the ageing model (Eₐ,R = ${REFERENCE_AGEING.eaR / 1000} kJ/mol, representative). The circuit model itself is isothermal: R0 is constant in pack runs.`} /></Show>
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>R0 sets the jump, R1 how far the voltage keeps falling, τ how fast. The dashed textbook formula ignores that the OCV itself falls as charge is drawn.</P>}>
      <P>Raising R0 deepens the instant drop and the heat I²R0; raising R1 deepens the slow drop; raising τ makes the slow part take longer (and the recovery too). The engine's curve is lower than the constant-OCV formula by the OCV change during the pulse: the exact model keeps it, the formula does not. Negative current (charge) mirrors every drop into a rise.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The equations above are this function, line for line.</P>}>
      <Excerpt k="ecm-step" caption="The exact step: SOC, v1, terminal energy, heat in R0 and R1, energy stored in C1." />
    </Step>
    <EvidenceStep items={["One RC pair; parameters constant with SOC and temperature in the circuit model; no hysteresis.", "Parameters are representative assumptions (no characterisation of a CT-REF-3U cell).", "OCV table derived from the Chen 2020 parameter set (a different cell)."]} />
  </>;
}

function L14() {
  return <>
    <Step kind="hardware" concept={<P>The BMS can measure only voltage, current and temperature; SOC and SOH must be estimated from them.</P>}>
      <P>The measurements are the cell voltages, the shunt current and the thermistor temperatures (lesson 22); none of them is SOC or SOH. In CT-REF-3U no estimator runs on the hardware: estimation runs in the twin, on simulated measurements.</P>
    </Step>
    <Step kind="principle" concept={<P>Counting current is smooth but drifts; reading SOC off the voltage does not drift but is noisy and wrong under load. A Kalman filter uses the model to combine both, and tells you how sure it is.</P>}>
      <P><b>Coulomb counting</b> integrates current: smooth, but a wrong start and any sensor bias persist. <b>OCV-based estimation</b> inverts the OCV curve: absolute, but only valid at rest; under load the I·R and polarisation drops bias it. A <b>state observer</b> runs the model in parallel and corrects its state with the measured voltage; the <b>extended Kalman filter</b> chooses the correction gain from the stated noise of the process and the sensors and reports the covariance. <b>Capacity estimation</b> (SOH by capacity) compares charge counted with SOC change over a large window; <b>resistance-based</b> health indicators track R0 from voltage steps. <b>Model uncertainty</b> (wrong capacity, wrong OCV) biases every estimator.</P>
      <Callout kind="honest" title="Implemented and proposed">Implemented: Coulomb counting, OCV lookup and a two-state EKF (ecm-estimation.ts). Proposed research, not implemented: joint or dual estimation of capacity and resistance, sigma-point and particle filters, data-driven SOH estimators.</Callout>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Predict the state with the model, then correct it by the voltage error times a gain.</P>}>
      <Eq tex={String.raw`x = \begin{bmatrix}\text{SOC}\\ v_1\end{bmatrix}, \quad x_k^- = \begin{bmatrix} \text{SOC}_{k-1} - \frac{I\,\Delta t}{3600 Q} \\ a\,v_{1,k-1} + (1-a)R_1 I\end{bmatrix}, \quad a = e^{-\Delta t/\tau}`} />
      <Eq tex={String.raw`H = \begin{bmatrix}\frac{\partial \text{OCV}}{\partial\,\text{SOC}} & -1\end{bmatrix}, \quad K = P^- H^\top (H P^- H^\top + R)^{-1}, \quad x^+ = x^- + K\,(y - \hat y)`}
        symbols={[["P", "state covariance", "–"], ["R", "voltage noise variance", "V²"], ["y, \\hat y", "measured and predicted terminal voltage", "V"]]} />
      <Eq tex={String.raw`\text{SOH}_Q = \frac{Q_\text{now}}{Q_\text{new}}, \qquad \text{SOH}_R = \frac{R_{0,\text{new}}}{R_{0,\text{now}}}`} note="Two common health indicators; the twin's ageing model relates them (lesson 18)." />
      <Show min="research"><Eq tex={String.raw`\text{NEES}_k = e_k^\top P_k^{-1} e_k, \quad \mathbb{E}[\text{NEES}] = n_x = 2`} note="Normalised estimation error squared: a consistent filter averages about 2 for two states." /></Show>
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>The counter keeps the wrong start; the voltage lookup jumps with every load step; the EKF converges to the truth within minutes and its band says how far off it may still be.</P>}>
      <P>A wrong initial SOC is never corrected by counting; the EKF corrects it through the voltage residual, fastest where the OCV curve is steep. Raising the voltage noise slows the correction; raising the bias makes the counter drift. Lowering the true SOH without telling the filter (it still assumes the new capacity) produces a slow bias: model uncertainty, not noise.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>All three estimators run in one loop on the same noisy measurements.</P>}>
      <Excerpt k="ekf" caption="runEstimators: truth, sensors, Coulomb counting, OCV lookup and the EKF." />
    </Step>
    <EvidenceStep items={["Synthetic sensors (Gaussian noise, constant bias); no quantisation or temperature.", "The filter's model matches the truth's model except where you change SOH: real estimators face model error everywhere.", "No estimator runs on hardware in CT-REF-3U."]} />
  </>;
}

function L15() {
  return <>
    <Step kind="hardware" concept={<P>Inside a pack, cells are in series; on the bench, packs are in parallel. Both need a solver that respects Kirchhoff's laws.</P>}>
      <P>Series cells in each pack share the pack current; parallel packs on the bench share the bus voltage. The network solver joins them: a nonlinear branch model per pack, a common bus, and the BMS of each pack switching its branch in and out.</P>
      <TwinLinks packs={3} />
    </Step>
    <Step kind="principle" concept={<P>At every step the solver finds the one bus voltage at which the packs' currents add up to the load. When a BMS trips, it finds the moment and solves again without that pack.</P>}>
      <P><b>KCL</b>: currents into the bus node sum to zero. <b>KVL</b>: each connected branch's voltage equals the bus voltage. The branch voltage is nonlinear in its current (OCV curve, RC state), so the system is solved by <b>Newton's method</b>. <b>Time stepping</b>: currents are held over each step (zero-order hold) and each cell is stepped exactly. <b>Events</b> (a BMS threshold crossed inside a step) are located by bisection to 1 µs and the step is split there. <b>Convergence</b> is declared when the KVL residual is below 10⁻¹² V; residuals of every run are recorded.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Unknowns: the bus voltage and each branch current. Equations: each branch voltage equals the bus voltage, and the currents add up to the load.</P>}>
      <Eq tex={String.raw`F(I_1,\dots,I_n) = \begin{bmatrix} \bar V_1(I_1) - \bar V_n(I_n) \\ \vdots \\ \bar V_{n-1}(I_{n-1}) - \bar V_n(I_n) \\ \sum_k I_k - I_\text{bus} \end{bmatrix} = 0, \qquad J\,\Delta I = -F`}
        symbols={[["\\bar V_k(I)", "step-average terminal voltage of pack k at constant current I over the step", "V"], ["J", "Jacobian (slopes ∂V̄ₖ/∂Iₖ)", "Ω"], ["I_\\text{bus}", "requested bus current (+ to the load)", "A"]]} />
      <Eq tex={String.raw`\max_k |\bar V_k(I_k) - V_\text{bus}| \le 10^{-12}\,\text{V}, \qquad \Big|\sum_k I_k - I_\text{bus}\Big| \to \text{rounding}`} note="Convergence and the residuals recorded with every run." />
    </Step>
    <ExperimentStep after={<LazyLab C={NetworkSolveLab} />} />
    <Step kind="explain" concept={<P>The pack with the higher resistance carries less current; Newton reaches the answer in a few iterations, and the residuals are at rounding level.</P>}>
      <P>Raising R0 of one pack lowers its branch current: equal sharing would be wrong, and the solver never assumes it. For straight-line branches Newton converges in one iteration and matches the closed form to rounding (second lab); with the real OCV curve it needs a few iterations per step, reported as the maximum over the run.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The solver is a short function; the runner around it handles events, isolation and ledgers.</P>}>
      <Excerpt k="network-solve" caption="solveParallel: Newton on the bus equations." />
      <P>Runner, events and residuals: <SrcRef path="packages/core/src/battery-twin/network.ts" symbol="runNetwork, NETWORK_SOLVER" /> · specification <SrcRef path="spec/models/battery-network.md" /> · tests <SrcRef path="packages/core/src/battery-twin/network.test.ts" />.</P>
    </Step>
    <EvidenceStep evidence={["SIMULATED", "NUMERICALLY VERIFIED"]} items={["Zero interconnect resistance; ideal FETs (open or closed).", "Zero-order hold: the instantaneous cell voltages deviate slightly from the bus within a step (recorded as the instant deviation)."]} />
  </>;
}

function L16() {
  return <>
    <Step kind="hardware" concept={<P>The cells sit on the board under a heater film with a thermistor on each cell; the board is inside a spacecraft in vacuum.</P>}>
      <P>Thermal hardware of the pack: heater <span className="ct-mono">HTR1</span> bonded over the cells, thermistors <span className="ct-mono">RT1</span>/<span className="ct-mono">RT2</span> bonded to B1/B2, the cradles and the board as conduction paths. In orbit there is no air: heat leaves the pack only by <b>conduction</b> into the structure and <b>radiation</b>.</P>
      <TwinLinks part="battery:HTR1" />
    </Step>
    <Step kind="principle" concept={<P>Current through resistance makes heat. How warm the cell gets depends on how much heat it can store and how well it can pass the heat on. In vacuum there is no convection.</P>}>
      <P><b>Resistive (ohmic) heat</b> I²R0 and <b>polarisation heat</b> in R1 are irreversible. <b>Reversible (entropic) heat</b> −I·T·dU/dT can heat or cool depending on direction and SOC <Cite k="Bernardi1985" />; it is not computed here. <b>Thermal capacity</b> m·cₚ sets how fast temperature changes. <b>Conduction</b> to the board and structure and <b>radiation</b> to the surroundings remove heat; spacecraft vacuum removes the convection an ordinary bench test relies on, so a bench result cannot be transferred to orbit without a thermal model of the spacecraft <Cite k="Rickman2023" />. <b>Coupling</b>: temperature changes resistance and capacity, which change the heat.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Heat in = I²R0 + power in R1. Temperature rises by heat ÷ heat capacity, and falls by what flows away.</P>}>
      <Eq tex={String.raw`\dot Q_\text{irr} = I^2 R_0 + \frac{v_1^2}{R_1}, \qquad \dot Q_\text{rev} = -I\,T\,\frac{\partial U}{\partial T}\;(\text{not computed})`} symbols={[["\\dot Q", "heat generation", "W"], ["\\partial U/\\partial T", "entropic coefficient", "V/K"]]} />
      <Eq tex={String.raw`m c_p \frac{dT}{dt} = \dot Q - G\,(T - T_s) - \varepsilon \sigma A\,(T^4 - T_\text{env}^4)`}
        symbols={[["m", "cell mass (46 g, registry)", "kg"], ["c_p", "specific heat (your assumption)", "J/(kg·K)"], ["G", "conductance to the board (your assumption)", "W/K"], ["\\varepsilon\\sigma A", "radiation term (not used in the lab)", "W/K⁴"]]} note="The lab solves the linear part (no radiation) in closed form: ΔT(t) = (Q̇/G)(1 − e^{−tG/mcₚ})." />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Heat grows with the square of the current. With weak coupling to the board the cell keeps warming for a long time; the twin's circuit model stays at the temperature you set.</P>}>
      <P>Heat is computed exactly by the circuit model's ledger; the temperature rise is an educational calculation with your cₚ and G. The adiabatic rise is an upper bound for the period; the steady rise Q̇/G is reached after several thermal time constants. Temperature-dependent behaviour (higher R0 in the cold, lower capacity) enters the experiments through the ageing model's temperature factors (lesson 33).</P>
      <Callout kind="honest">No spacecraft thermal prediction is made for the battery: the circuit model is isothermal and the spacecraft thermal network treats the battery as part of a node.</Callout>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The heat terms are part of every cell step.</P>}>
      <P>Heat in R0 and R1 per step: <SrcRef path="packages/core/src/eps/battery-ecm.ts" symbol="cellStep (heatR0J, heatR1J)" />; spacecraft thermal network: <SrcRef path="packages/core/src/thermal-3u.ts" />.</P>
    </Step>
    <EvidenceStep items={["Isothermal circuit model; temperature is an input.", "cₚ and G are your assumptions; no thermal characterisation of the pack exists.", "Reversible heat and radiation are not computed."]} />
  </>;
}

function L17() {
  return <>
    <Step kind="hardware" concept={<P>Inside the jelly roll, lithium moves through particles and electrolyte. Physics-based models compute that; they need many parameters, which exist for published reference cells, not for CT-REF-3U.</P>}>
      <P>Electrochemical models resolve the <b>electrode particles</b>, the <b>electrolyte</b> and the <b>separator</b> of the jelly roll (lesson 4). The optional research service runs them on the <b>Chen 2020 LG M50</b> parameter set, a 21700 cell of about 5 Ah: a published reference cell, not the CT-REF-3U 18650 cell <Cite k="Chen2020" />.</P>
    </Step>
    <Step kind="principle" concept={<P>From simplest to most detailed: the equivalent circuit, the single particle model, the single particle model with electrolyte, and the Doyle–Fuller–Newman model. More detail costs parameters and computing time.</P>}>
      <div className="bg-scroll" tabIndex={0}><table className="bg-table">
        <thead><tr><th scope="col">Model</th><th scope="col">Physics</th><th scope="col">Compute</th><th scope="col">Parameters</th><th scope="col">Outputs</th><th scope="col">Use</th></tr></thead>
        <tbody>
          <tr><th scope="row">ECM</th><td>circuit analogue (OCV, R, RC)</td><td>trivial (closed form)</td><td>few, fitted</td><td>voltage, SOC, heat</td><td>BMS, mission energy, estimation</td></tr>
          <tr><th scope="row">SPM</th><td>one particle per electrode, solid diffusion</td><td>low</td><td>diffusivities, kinetics, OCPs</td><td>+ surface concentrations</td><td>moderate rates, control</td></tr>
          <tr><th scope="row">SPMe <Cite k="Marquis2019" /></th><td>SPM + electrolyte concentration and potential</td><td>low–moderate</td><td>+ electrolyte transport</td><td>+ electrolyte losses</td><td>higher rates at low cost</td></tr>
          <tr><th scope="row">DFN <Cite k="Doyle1993" /></th><td>porous electrodes, particles at every point (pseudo-2D)</td><td>high</td><td>full set (tens)</td><td>+ distributions through the cell</td><td>design, research, degradation physics</td></tr>
        </tbody>
      </table></div>
    </Step>
    <Step kind="model" min="research" concept={<P>Lithium diffuses inside each particle; the reaction at the particle surface follows Butler–Volmer kinetics; the cell voltage is the difference of the electrode potentials minus the overpotentials.</P>}>
      <Eq tex={String.raw`\frac{\partial c_s}{\partial t} = \frac{1}{r^2}\frac{\partial}{\partial r}\Big(r^2 D_s \frac{\partial c_s}{\partial r}\Big), \qquad j = 2 j_0 \sinh\!\Big(\frac{F \eta}{2 R_g T}\Big)`}
        symbols={[["c_s", "lithium concentration in the particle", "mol/m³"], ["D_s", "solid diffusivity", "m²/s"], ["j, j_0", "interfacial and exchange current density", "A/m²"], ["\\eta", "reaction overpotential", "V"]]} note="SPM: one such particle per electrode. DFN adds electrolyte diffusion and migration through the porous electrodes. Equations as implemented in PyBaMM." />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Without the local service no PyBaMM result is shown. With it, a discharge curve of the reference cell appears with its run record.</P>}>
      <P>PyBaMM is optional and runs in a separate Python environment with pinned dependencies; the hosted site never contacts it. Results are labelled <b>REFERENCE-CELL MODEL</b>: they show what the physics predicts for the published cell, not the CT-REF-3U battery. Using them for CT-REF-3U would need its own characterisation (lesson 11) <Cite k="Sulzer2021" /> <Cite k="PyBaMM-docs" />.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The service is a small Python program around PyBaMM; the twin talks to it with a versioned request format.</P>}>
      <P>Service <SrcRef path="python/battery_service/engine.py" /> and <SrcRef path="python/battery_service/server.py" />, pinned environment <SrcRef path="python/battery_service/requirements.txt" />, client <SrcRef path="packages/core/src/battery-twin/research-client.ts" symbol="runResearchExperiment" />.</P>
    </Step>
    <EvidenceStep items={["Reference-cell parameters (Chen 2020 LG M50), not CT-REF-3U.", "Optional, local-only service; nothing in the core twin depends on Python.", "Solver tolerances are reported with each run."]} />
  </>;
}

function L18() {
  return <>
    <Step kind="hardware" concept={<P>Every cell loses capacity and gains resistance as it ages, with time and with use, faster when hot.</P>}>
      <P>Ageing changes the cells B1 and B2: <b>capacity fade</b> (less charge between the voltage limits) and <b>resistance growth</b> (more drop and heat). The pack's usable energy falls; its BMS limits stay the same.</P>
    </Step>
    <Step kind="principle" concept={<P>Simple models are fast and need few parameters; detailed models need many and are slow. Ageing is modelled semi-empirically: a calendar part (time) and a cycle part (use), each sped up by temperature.</P>}>
      <P><b>Simplified models</b> (ECM, semi-empirical ageing) trade physical detail for speed and identifiability. <b>Parameter identification</b> fits them to tests (lesson 11). <b>Calendar ageing</b> (SEI growth) grows roughly with √t and faster at high SOC and temperature; <b>cycle ageing</b> grows with charge throughput and depth. Both raise resistance. <b>Uncertainty</b> in the coefficients dominates long-term predictions, so they are propagated (Monte Carlo). <b>Calibration</b> against ageing tests of the actual cell is required before a lifetime claim. <b>Model selection</b>: choose the simplest model that answers the question with stated uncertainty.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Health = 1 − calendar fade − cycle fade; resistance grows as health falls.</P>}>
      <Eq tex={String.raw`q_\text{cal} = a\, k_\text{cal}(T)\, (0.6 + 0.8\,\overline{\text{SOC}})\, \sqrt{t/\text{1 day}}, \qquad q_\text{cyc} = b\, k_\text{cyc}(T)\, \text{EFC}`}
        symbols={[["a", `calendar coefficient (${(REFERENCE_AGEING.aCal * 100).toFixed(3)} % per √day, representative)`, "–"], ["b", `cycle coefficient (${(REFERENCE_AGEING.bCyc * 100).toFixed(3)} % per EFC, representative)`, "–"], ["\\text{EFC}", "equivalent full cycles (throughput ÷ capacity)", "–"]]} />
      <Eq tex={String.raw`k(T) = \exp\!\Big(-\frac{E_a}{R_g}\Big(\frac{1}{T} - \frac{1}{T_\text{ref}}\Big)\Big), \qquad \text{SOH} = 1 - q_\text{cal} - q_\text{cyc}, \qquad R_0 = R_{0,\text{ref}}\, k_R(T)\,\big(1 + g\,(1 - \text{SOH})\big)`}
        symbols={[["E_a", `activation energy (calendar ${REFERENCE_AGEING.eaCal / 1000}, cycle ${REFERENCE_AGEING.eaCyc / 1000} kJ/mol)`, "J/mol"], ["T_\\text{ref}", "25 °C", "K"], ["g", `resistance growth per unit fade (${REFERENCE_AGEING.gR})`, "–"]]} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Heat and high average SOC speed up calendar fade; more cycles per day speed up cycle fade. The band shows how uncertain the coefficients make the answer.</P>}>
      <P>The calendar part dominates early (√t) and at low cycling; the cycle part dominates for many deep cycles. Raising temperature by 10 K raises the calendar rate by roughly exp(Eₐ/R·ΔT/T²) ≈ 1.9× with Eₐ = 50 kJ/mol. The 5–95 % band comes from a seeded Monte Carlo over the coefficients, temperature and initial capacity: it is the model's stated uncertainty, not a measured spread.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The ageing model is a few lines; the aged cell feeds the same circuit model.</P>}>
      <Excerpt k="ageing" caption="sohAfter, resistanceFactor and agedCell." />
    </Step>
    <EvidenceStep items={["Coefficients are representative, not fitted to any cell; the functional form follows the semi-empirical literature (the source named in the code could not be verified, so no coefficient is attributed to it).", "No lithium plating, no knee, no path dependence.", "Use for trends and sensitivities, not lifetime claims."]} />
  </>;
}

export default { "battery-characterization": L11, "battery-mathematical-fundamentals": L12, "equivalent-circuit-model": L13, "state-of-charge-and-health": L14, "electrical-network-solver": L15, "thermal-modelling": L16, "electrochemical-modelling-with-pybamm": L17, "model-fidelity-and-degradation": L18 } as Record<string, () => ReactElement>;
