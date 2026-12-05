import type { RouteMeta } from "../../seo/routes";
import { engineFigures, num } from "../engine";
import { Article } from "../Layout";
import { Components, FailureModes, Facts, Figure, Interfaces, ModelCard, ModelEquations, Params, Refs, StatusPanel, Symbols, Table, Tex, TryIt } from "../ui";

export default function Eps({ meta }: { meta: RouteMeta }) {
  const f = engineFigures();
  const nominal = f.scenarios.find((s) => s.id === "nominal")!;
  return (
    <Article
      meta={meta}
      eyebrow="Documentation · Electrical power · EPS"
      h1="CubeSat electrical power system (EPS): power balance, loads and modes"
      model="eps.balance-modes.l1 v1.0.0"
      lead={<p>The electrical power system collects power from the solar array, regulates the bus, charges the battery and switches every load. CubeTwin models it as a power balance at a single regulated bus with scheduled loads and a safe-mode state machine.</p>}
      status={<StatusPanel
        implemented={["Single regulated bus: array power, loads, battery request", "Load sums per operating state (nominal, payload, downlink, safe)", "Safe-mode entry, recovery with dwell, payload deferral below reserve", "Energy ledger that closes to round-off", "Power-flow overlay in the 3D platform"]}
        experimental={["Battery heater coupling (off in the reference mission: a one-node thermal model cannot represent heater energy realistically)"]}
        planned={["Bus voltage and converter efficiency curves", "Geometric ground-station visibility instead of scheduled passes (R3)", "Avionics scheduler (R3)"]}
      />}
      facts={<Facts items={[
        ["Bus balance", <>P<sub>b</sub> = P<sub>load</sub> − P<sub>bus</sub> goes to the battery</>],
        ["Operating modes", "safe > downlink > payload > nominal (priority order)"],
        ["Safe-mode thresholds", "enter below 30 % SOC; leave after 10 min at or above 50 %"],
        ["Orbit-average load served, nominal plan", `${num(nominal.metrics.meanServedW)} W (engine)`],
      ]} />}
      figure={<Figure image="platform" priority />}
      sections={[
        {
          id: "definition", title: "Definition",
          body: <p>A spacecraft <strong>electrical power system (EPS)</strong> generates, stores, regulates and distributes electrical power. On a CubeSat it is usually one board with maximum power point tracking (MPPT) converters for the solar strings, a battery charger, regulated output rails and switches for each load, plus the battery itself. CubeTwin's L1 EPS model is the <strong>power balance</strong> of that system together with the <strong>operating modes</strong> that decide which loads run.</p>,
        },
        {
          id: "purpose", title: "Engineering purpose",
          body: <p>The EPS turns an energy budget into an operating plan: which loads may run, when the payload is deferred, and when the spacecraft must fall back to a sun-safe mode to protect the battery. Getting the balance wrong does not fail in one orbit; it drains the battery slowly until safe mode, which is why CubeTwin runs from one orbit to 14 days.</p>,
        },
        {
          id: "hardware", title: "Hardware architecture and components",
          body: <>
            <p>The power chain of CT-REF-3U: four body-mounted panels → harness → EPS board (MPPT, regulation, switched 3.3 V and 5 V rails) ↔ battery pack with protection electronics → loads (onboard computer, ADCS, UHF radio, payload, heater).</p>
            <Components ids={["eps", "battery", "bms", "harness"]} />
          </>,
        },
        {
          id: "principles", title: "Physical principles",
          body: <p>Energy conservation at the bus: at every instant, the power delivered by the array plus the power drawn from the battery equals the power served to the loads plus losses. DC–DC conversion loses a fraction of the power as heat (lumped into the array's conversion efficiency in L1). Power that can neither be used nor stored is dissipated by a shunt, and demand that cannot be met is recorded as unmet.</p>,
        },
        {
          id: "model", title: "Mathematical model and units",
          body: <>
            <ModelEquations id="eps.balance-modes.l1" />
            <p>Loads by state (W), with the switched terms in parentheses:</p>
            <Tex block tex="P_{load}^{\,\neg safe} = P_{obc} + P_{eps} + P_{adcs} + P_{rx}\ (+\,P_{payload})\ (+\,P_{tx}\text{ in a contact window})" />
            <Tex block tex="P_{load}^{\,safe} = P_{obc} + P_{eps} + P_{adcs,safe} + P_{rx} + d_{beacon}\,P_{tx}" />
            <p>A payload window is open when <Tex tex="\operatorname{frac}(t/T - \phi_{payload}) < d_{payload}" />; ground contacts are <Tex tex="n_{pass}" /> windows per day of fixed length. RF power that leaves the spacecraft is <Tex tex="P_{RF} = f_{RF}\,P_{tx,served}" />; the rest of the served power becomes heat.</p>
            <Symbols rows={[
              ["P_{bus}", "Array power delivered to the bus", "W"],
              ["P_{load},\\ P_{served}", "Load demand and the part actually served", "W"],
              ["P_b", "Request to the battery (positive = discharge)", "W"],
              ["T", "Orbital period", "s"],
              ["d_{payload},\\ \\phi_{payload}", "Payload duty and phase within the orbit", "–"],
              ["f_{RF},\\ d_{beacon}", "RF fraction of transmit power; safe-mode beacon duty", "–"],
            ]} />
          </>,
        },
        {
          id: "behaviour", title: "System behaviour and operating conditions",
          body: <>
            <p>Mode logic, evaluated at the start of every sub-step with transitions at located events:</p>
            <Table head={["Transition", "Condition"]} rows={[
              ["Enter safe mode", "SOC falls through the safe-entry threshold (located event), or starts below it"],
              ["Leave safe mode", "SOC rises through the recovery threshold and stays at or above it for the recovery dwell"],
              ["Defer payload", "Decided once when each payload window opens: deferred if SOC is below the reserve or safe mode is active"],
              ["Mode label", "safe > downlink (contact window) > payload (window open, not deferred) > nominal"],
            ]} />
            <p>Deciding payload go/no-go once per window avoids chattering at the reserve threshold. Over 24 hours the nominal plan has an orbit-average bus power of {num(nominal.metrics.meanBusW)} W against {num(nominal.metrics.meanServedW)} W served, a mean balance of {num(nominal.metrics.meanOrbitBalanceWh, 3)} Wh per orbit and {nominal.metrics.safeEntries} safe-mode entries (engine).</p>
            <Params rows={[["loads.obc", "Onboard computer"], ["loads.epsOverhead", "EPS overhead"], ["loads.adcsPointing", "ADCS, pointing"], ["loads.adcsSafe", "ADCS, safe mode"], ["loads.radioReceive", "Radio receive"], ["loads.radioTransmit", "Radio transmit (DC)"], ["loads.radioRfFraction", "RF fraction of transmit power"], ["loads.payload", "Payload"], ["operations.payloadDuty", "Payload duty"], ["operations.passesPerDay", "Ground contacts per day"], ["operations.passDuration", "Contact length"], ["operations.reserveSoc", "Reserve SOC"], ["operations.safeEntrySoc", "Safe-mode entry SOC"], ["operations.recoverySoc", "Recovery SOC"], ["operations.recoveryDwell", "Recovery dwell"]]} />
          </>,
        },
        {
          id: "interfaces", title: "Interfaces and dependencies",
          body: <>
            <p>Inputs: <Tex tex="P_{bus}" /> from the <a href="/docs/solar-array">solar array</a>, SOC threshold events from the <a href="/docs/battery">battery</a>, and the node temperature from the <a href="/docs/thermal-control">thermal model</a> (heater thermostat, sampled). Outputs: the battery request, the attitude to fly (normal or safe attitude, see <a href="/docs/attitude-control">attitude control</a>), and the heat and RF terms for the thermal balance.</p>
            <Interfaces ids={["eps"]} />
          </>,
        },
        {
          id: "failures", title: "Failure scenarios",
          body: <>
            <p>Simulated today: energy deficits that lead to safe mode, unmet load when the battery reaches its lower limit, and curtailment when it is full. The hardware failure modes below are catalogued, not injected. See <a href="/docs/fault-scenarios">fault scenarios</a>.</p>
            <FailureModes ids={["eps", "harness"]} />
          </>,
        },
        {
          id: "fidelity", title: "Model fidelity, assumptions and limitations",
          body: <ModelCard id="eps.balance-modes.l1" />,
        },
        {
          id: "evidence", title: "Verification and validation evidence",
          body: <p>Tests check the load sums in each state, safe-mode hysteresis and dwell, payload deferral below the reserve, and thermostat hysteresis. Electrical ledger closure is checked in every reference scenario, and the values the browser shows are re-computed in Node and compared bit for bit. No measured EPS telemetry has been used. See <a href="/docs/verification-and-validation">verification and validation</a>.</p>,
        },
        { id: "references", title: "References", body: <><p>The balance and mode logic are standard energy accounting and state-machine design; load values are documented educational assumptions. Mission life-cycle vocabulary follows:</p><Refs keys={["NASA SE Handbook"]} /></> },
        {
          id: "try", title: "Run it in CubeTwin",
          body: <TryIt links={[
            { href: "/experiment/eclipse-survival", label: "Eclipse-survival experiment", note: "Mode timeline, energy ledger and scenario comparison up to 14 days.", cta: "docs_eps_experiment" },
            { href: "/platform", label: "3D platform", note: "Power flow from the panels through the EPS board to the battery and loads.", cta: "docs_eps_platform" },
            { href: "/keynote#4", label: "Keynote slide 4", note: "Inside a CubeSat: power flow and the components.", cta: "docs_eps_keynote" },
          ]} />,
        },
      ]}
    />
  );
}
