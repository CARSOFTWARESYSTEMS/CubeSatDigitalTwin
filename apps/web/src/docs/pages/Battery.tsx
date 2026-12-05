import type { RouteMeta } from "../../seo/routes";
import { engineFigures, num, sci } from "../engine";
import { Article } from "../Layout";
import { Components, FailureModes, Facts, Figure, Interfaces, ModelCard, Params, Refs, StatusPanel, Symbols, Table, Tex, TryIt } from "../ui";

export default function Battery({ meta }: { meta: RouteMeta }) {
  const f = engineFigures();
  const nominal = f.scenarios.find((s) => s.id === "nominal")!;
  const nadir = f.scenarios.find((s) => s.id === "nadir-science")!;
  const degraded = f.scenarios.find((s) => s.id === "degraded-battery")!;
  const hours = (s: number | null) => (s == null ? "not reached in 24 h" : `${num(s / 3600, 1)} h`);
  return (
    <Article
      meta={meta}
      eyebrow="Documentation · Electrical power · Battery"
      h1="CubeSat battery model: energy, state of charge and state of health"
      model="battery.energy.l1 v1.0.0"
      lead={<p>The battery carries a CubeSat through every eclipse. CubeTwin models it as an energy reservoir with a usable window, charge and discharge efficiencies and power limits, and accounts for every joule that cannot be stored or delivered.</p>}
      status={<StatusPanel
        implemented={["Energy reservoir with SOC window, efficiencies and power limits", "State of health as a fixed capacity factor per run", "Exact integration with located window and threshold events", "Curtailed and unmet energy in the ledger"]}
        experimental={["SOC estimation with a one-state Kalman filter on synthetic measurements (Keynote slide 7)"]}
        planned={["Terminal voltage with a Thevenin equivalent circuit (L2)", "Temperature and rate effects", "Capacity fade during a run"]}
      />}
      facts={<Facts items={[
        ["Nominal energy", `${f.nominalWh} Wh (2S Li-ion, two 18650-format cells)`],
        ["Usable window at full health", `${num(f.usableWh, 1)} Wh (SOC 10–100 %)`],
        ["State of charge", <>SOC = stored energy ÷ (nominal energy × SOH)</>],
        ["Lowest SOC in 24 h, nominal plan", `${num(nominal.metrics.minSoc * 100, 1)} % (engine)`],
      ]} />}
      figure={<Figure image="experiment" priority />}
      sections={[
        {
          id: "definition", title: "Definition",
          body: <>
            <p>The <strong>battery</strong> of a spacecraft stores electrical energy when the solar array produces more than the loads use and returns it when they produce less, above all in eclipse. In CubeTwin's L1 model the battery is an <strong>energy reservoir</strong>: its state is the stored energy <Tex tex="E" />, not a voltage or a charge in ampere-hours.</p>
            <p>Five quantities are kept distinct: the <strong>nominal capacity</strong> <Tex tex="E_{nom}" />; the <strong>state of health</strong> (SOH, the usable fraction of nominal); the <strong>effective capacity</strong> <Tex tex="E_{eff} = E_{nom}\,SOH" />; the <strong>stored energy</strong> <Tex tex="E" />; and the <strong>state of charge</strong> <Tex tex="SOC = E/E_{eff}" />, which must stay inside the usable window <Tex tex="[SOC_{min}, SOC_{max}]" />.</p>
          </>,
        },
        {
          id: "purpose", title: "Engineering purpose",
          body: <p>The battery decides whether the spacecraft survives each eclipse and whether its operating plan is sustainable over many orbits. A plan that spends more energy per orbit than the array delivers drains the battery a little every orbit until the flight software enters safe mode. The <a href="/experiment/eclipse-survival">eclipse-survival experiment</a> asks exactly that question.</p>,
        },
        {
          id: "hardware", title: "Hardware architecture and components",
          body: <>
            <p>CT-REF-3U carries a generic two-series Li-ion pack on a PC/104-size carrier board, with protection and cell-monitoring electronics and a film heater bonded to the pack.</p>
            <Components ids={["battery", "bms", "thermal-heater-battery"]} />
          </>,
        },
        {
          id: "principles", title: "Physical principles",
          body: <p>Electrochemical cells store energy in chemical form. Charging and discharging lose a fraction of the energy as heat, represented by constant efficiencies <Tex tex="\eta_c" /> and <Tex tex="\eta_d" />. The protection electronics cap the charge and discharge power and keep the state of charge inside a window that protects the cells. Energy is conserved: every watt requested at the bus is either stored, delivered, curtailed (no room left) or unmet (nothing left), with the losses as heat.</p>,
        },
        {
          id: "model", title: "Mathematical model and units",
          body: <>
            <p>For a sub-step of length <Tex tex="\Delta t" /> with a constant bus request <Tex tex="P_b = P_{load} - P_{bus}" /> (positive means discharge):</p>
            <Tex block tex="\text{charging }(P_b<0):\quad P_{ch} = \min\!\left(-P_b,\ P_{ch,max},\ \frac{E_{max}-E}{\eta_c\,\Delta t}\right),\qquad \dot E = \eta_c P_{ch}" />
            <Tex block tex="\text{discharging }(P_b>0):\quad P_{dis} = \min\!\left(P_b,\ P_{dis,max},\ \frac{(E-E_{min})\,\eta_d}{\Delta t}\right),\qquad \dot E = -\frac{P_{dis}}{\eta_d}" />
            <Tex block tex="\text{curtailed} = -P_b - P_{ch},\qquad \text{unmet} = P_b - P_{dis},\qquad H_{batt} = (1-\eta_c)P_{ch} + \left(\tfrac{1}{\eta_d}-1\right)P_{dis}" />
            <p>If <Tex tex="E" /> would cross <Tex tex="E_{min}" />, <Tex tex="E_{max}" /> or an SOC threshold inside the sub-step, the runtime splits the step at the crossing time <Tex tex="t^* = (E_{lim}-E)/\dot E" />, so curtailment, unmet power and mode changes start at the located instant instead of being averaged over the step. The ledger closes exactly:</p>
            <Tex block tex="E_0 + \int P_{bus}\,dt - \int P_{served}\,dt - \int \text{curtailed}\,dt - \int H_{batt}\,dt - E_{end} = 0" />
            <Symbols rows={[
              ["E,\\ E_0,\\ E_{end}", "Stored energy (now, at start, at end)", "J (shown in Wh)"],
              ["E_{nom},\\ SOH,\\ E_{eff}", "Nominal capacity, state of health, effective capacity", "Wh, –, Wh"],
              ["SOC_{min},\\ SOC_{max}", "Usable window; E_{min} = SOC_{min}E_{eff}, E_{max} = SOC_{max}E_{eff}", "–"],
              ["\\eta_c,\\ \\eta_d", "Charge and discharge efficiency", "–"],
              ["P_{ch,max},\\ P_{dis,max}", "Charge and discharge power limits", "W"],
              ["P_b", "Bus request: load minus array power", "W"],
              ["H_{batt}", "Battery heat (to the thermal model)", "W"],
            ]} />
          </>,
        },
        {
          id: "behaviour", title: "System behaviour and operating conditions",
          body: <>
            <p>Over 24 hours of the reference scenarios (computed by the engine):</p>
            <Table
              head={["Scenario", "SOH", "Min SOC", "Final SOC", "First below 40 % reserve", "Safe-mode entries"]}
              rows={[nominal, nadir, degraded].map((s) => [s.name, s.id === "degraded-battery" ? "0.6" : "1.0", `${num(s.metrics.minSoc * 100, 1)} %`, `${num(s.metrics.finalSoc * 100, 1)} %`, hours(s.metrics.firstTimeBelowReserveS), String(s.metrics.safeEntries)])}
            />
            <p>The nadir-pointing plan with a doubled payload duty runs an energy deficit; with a battery at 60 % health the same deficit reaches the reserve sooner, because the same joules are a larger fraction of a smaller capacity.</p>
            <Params rows={[["battery.nominalEnergy", "Nominal energy"], ["battery.nominalVoltage", "Nominal voltage (display only)"], ["battery.socMin", "SOC window, lower"], ["battery.socMax", "SOC window, upper"], ["battery.chargeEfficiency", "Charge efficiency"], ["battery.dischargeEfficiency", "Discharge efficiency"], ["battery.maxChargePower", "Max charge power"], ["battery.maxDischargePower", "Max discharge power"], ["initial.soc", "Initial SOC"], ["initial.soh", "State of health"]]} />
          </>,
        },
        {
          id: "interfaces", title: "Interfaces and dependencies",
          body: <>
            <p>The request <Tex tex="P_b" /> comes from the <a href="/docs/electrical-power-system">EPS balance</a>. SOC threshold events go back to the EPS mode logic (reserve, safe-mode entry, recovery). Battery heat and the change in stored energy go to the <a href="/docs/thermal-control">thermal model</a>.</p>
            <Interfaces ids={["battery", "bms"]} />
          </>,
        },
        {
          id: "failures", title: "Failure scenarios",
          body: <>
            <p>Capacity fade is represented today through the state-of-health factor: the <em>Degraded battery</em> scenario runs at SOH 0.6. The other failure modes below are catalogued but not injected by the L1 model. See <a href="/docs/fault-scenarios">fault scenarios</a>.</p>
            <FailureModes ids={["battery", "bms"]} />
          </>,
        },
        {
          id: "fidelity", title: "Model fidelity, assumptions and limitations",
          body: <>
            <p>The reservoir model answers energy questions (will the energy last, how much is curtailed or unmet) and does not predict voltage, current or cell temperature. Its nominal voltage is for display only.</p>
            <ModelCard id="battery.energy.l1" />
          </>,
        },
        {
          id: "evidence", title: "Verification and validation evidence",
          body: <p>Independent fixtures check constant discharge against the closed form <Tex tex="E(t) = E_0 - Pt/\eta_d" /> until <Tex tex="E_{min}" /> at the located time <Tex tex="(E_0 - E_{min})\eta_d/P" /> (relative 10⁻¹²), the symmetric charge case, and ledger closure over 24 h within 10⁻⁹ Wh. Property-based tests over random valid missions confirm that SOC stays in its window and all flows are non-negative. In the 24-hour nominal run the engine reports an electrical residual of {sci(nominal.residualWh)} Wh. No cell or pack data has been used for validation. See <a href="/docs/verification-and-validation">verification and validation</a>.</p>,
        },
        { id: "references", title: "References", body: <p>The L1 energy model uses standard energy accounting and cites no external value; its parameters are documented educational assumptions. Equivalent-circuit work (L2) will need a verified battery-management reference before it starts.</p> },
        {
          id: "try", title: "Run it in CubeTwin",
          body: <TryIt links={[
            { href: "/experiment/eclipse-survival", label: "Eclipse-survival experiment", note: "Change state of health, attitude and plan; watch SOC over one orbit to 14 days.", cta: "docs_battery_experiment" },
            { href: "/keynote#8", label: "Keynote slide 8", note: "One eclipse versus fifty: depth of discharge and the energy budget.", cta: "docs_battery_keynote" },
            { href: "/platform", label: "3D platform", note: "Pick the Degraded battery scenario and read the run summary.", cta: "docs_battery_platform" },
          ]} />,
        },
      ]}
    />
  );
}
