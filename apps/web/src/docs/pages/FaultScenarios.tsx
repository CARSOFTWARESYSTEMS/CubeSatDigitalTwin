import { COMPONENTS } from "@cubetwin/core";
import type { RouteMeta } from "../../seo/routes";
import { engineFigures, num } from "../engine";
import { Article } from "../Layout";
import { Facts, Figure, Params, StatusPanel, subsystemName, Table, Tex, TryIt } from "../ui";

export default function FaultScenarios({ meta }: { meta: RouteMeta }) {
  const f = engineFigures();
  const hours = (s: number | null) => (s == null ? "not reached" : `${num(s / 3600, 1)} h`);
  const catalogued = COMPONENTS.reduce((n, c) => n + c.failureModes.length, 0);
  return (
    <Article
      meta={meta}
      eyebrow="Documentation · Fault simulation"
      h1="CubeSat fault scenarios: degraded battery, energy deficit and safe mode"
      lead={<p>What happens when a CubeSat's battery has aged, or its operating plan spends more energy than the array delivers? CubeTwin simulates these energy faults and the flight software's safe-mode response today. Hardware failure modes are catalogued for every component; injecting them, and detecting and isolating them, is planned research.</p>}
      status={<StatusPanel
        implemented={["Degraded battery through the state-of-health factor", "Energy deficit leading to reserve, payload deferral and safe mode", "Safe-mode entry, recovery with dwell, unmet and curtailed energy", "Artificial eclipse override for what-if studies (labelled)", `${catalogued} catalogued failure modes across ${COMPONENTS.length} components`]}
        experimental={["SOC estimation from synthetic noisy measurements (Kalman filter demonstration)"]}
        planned={["Fault injection for the catalogued failure modes (R5 research laboratory)", "Fault detection, isolation and recovery (FDIR) and prognostics (curriculum chapter 11)", "Fault propagation between subsystems (lesson 21)"]}
      />}
      facts={<Facts items={[
        ["Simulated fault types", "battery degradation (SOH), energy deficit, safe-mode cycles, unmet load"],
        ["Safe-mode logic", "enter when SOC falls through 30 %, leave after 10 min at or above 50 %"],
        ["Payload protection", "a payload window is deferred if SOC is below the 40 % reserve when it opens"],
        ["Hardware faults", "catalogued per component; not injected in R1"],
      ]} />}
      figure={<Figure image="experiment" priority />}
      sections={[
        {
          id: "definition", title: "Definition",
          body: <p>A <strong>fault</strong> is an abnormal condition of a component or of the system; a <strong>failure</strong> is the loss of a required function. <strong>Fault simulation</strong> runs the spacecraft model with a fault present to see how the system responds. In CubeTwin R1 the faults that can be simulated are those the energy models represent: reduced battery capacity, energy deficits and their consequences through the mode logic.</p>,
        },
        {
          id: "purpose", title: "Engineering purpose",
          body: <p>Energy faults are slow: a plan with a small deficit per orbit can look healthy for hours and then drive the spacecraft into safe mode. Simulating them over many orbits shows how much margin a plan has, how a degraded battery shortens that margin, and whether a reduced-power plan restores a positive balance.</p>,
        },
        {
          id: "hardware", title: "Hardware architecture and components",
          body: <p>The faults simulated today live in the <a href="/docs/battery">battery</a> (capacity, through state of health) and in the energy balance of the <a href="/docs/electrical-power-system">electrical power system</a>. The <a href="/docs/cubesat-architecture">architecture page</a> lists every component's catalogued failure modes.</p>,
        },
        {
          id: "principles", title: "Physical principles",
          body: <p>A Li-ion battery's usable capacity fades with age; with the same energy deficit per orbit a smaller capacity reaches any SOC threshold sooner. When the battery reaches its lower limit, demand that cannot be met is unmet; the flight software's safe mode sheds the payload, reduces ADCS power, keeps only a beacon and points to the Sun to recover.</p>,
        },
        {
          id: "model", title: "Mathematical model and units",
          body: <>
            <Tex block tex="E_{eff} = E_{nom}\,SOH,\qquad SOC = \frac{E}{E_{eff}}" />
            <Tex block tex="\text{safe} \leftarrow \text{true when } SOC \downarrow SOC_{safe};\qquad \text{safe} \leftarrow \text{false when } SOC \ge SOC_{rec} \text{ for } t_{dwell}" />
            <Tex block tex="\text{unmet} = P_b - P_{dis}\quad\text{when } E \text{ reaches } E_{min}" />
            <p>Threshold crossings are located exactly within the sub-step, so the time of safe-mode entry does not depend on the step size beyond the averaged-power approximation.</p>
          </>,
        },
        {
          id: "behaviour", title: "System behaviour: the reference scenarios",
          body: <>
            <p>Four scenarios of the reference mission over 24 hours (engine):</p>
            <Table head={["Scenario", "Question", "Min SOC", "First below reserve", "Safe-mode entries", "Unmet energy"]}
              rows={f.scenarios.map((s) => [s.name, s.question, `${num(s.metrics.minSoc * 100, 1)} %`, hours(s.metrics.firstTimeBelowReserveS), String(s.metrics.safeEntries), `${num(s.metrics.unmetWh, 2)} Wh`])} />
            <Params rows={[["initial.soh", "State of health (reference)"], ["operations.reserveSoc", "Reserve SOC"], ["operations.safeEntrySoc", "Safe-mode entry SOC"], ["operations.recoverySoc", "Recovery SOC"], ["operations.recoveryDwell", "Recovery dwell"], ["operations.safeAttitude", "Safe-mode attitude"], ["simulation.eclipseOverride", "Artificial eclipse override"]]} />
          </>,
        },
        {
          id: "interfaces", title: "Interfaces and dependencies",
          body: <p>Battery state of health → effective capacity → SOC events → EPS mode logic → loads and attitude → array power → battery. The loop closes through the <a href="/docs/simulation-engine">runtime</a>'s event handling.</p>,
        },
        {
          id: "failures", title: "Catalogued failure modes",
          body: <Table head={["Subsystem", "Component", "Failure modes (catalogued, not injected)"]} rows={COMPONENTS.map((c) => [subsystemName(c.subsystem), c.name, c.failureModes.join("; ")])} />,
        },
        {
          id: "fidelity", title: "Model fidelity, assumptions and limitations",
          body: <ul>
            <li>State of health is fixed within a run; there is no ageing model.</li>
            <li>No component-level fault is injected; there is no fault detection, isolation or recovery algorithm beyond the safe-mode state machine.</li>
            <li>Safe mode is an energy-protection behaviour; there is no attitude-loss, communication-loss or software-reset scenario.</li>
            <li>The Kalman estimator on Keynote slide 7 runs on synthetic measurements and demonstrates a method; it is not connected to hardware.</li>
          </ul>,
        },
        {
          id: "evidence", title: "Verification and validation evidence",
          body: <p>Safe-mode hysteresis and dwell, payload deferral below the reserve, and the state-of-health slider changing the effective capacity exactly are covered by engine tests and browser end-to-end checks. A 14-day, four-scenario comparison is part of the browser checks. No fault has been compared with flight or laboratory data.</p>,
        },
        { id: "references", title: "References", body: <p>Safe-mode thresholds and the degraded-battery scenario are documented teaching values in <code>spec/parameters/reference-3u.json</code> and <code>reference-3u.scenarios.json</code>. Fault-management references will be verified before the R5 fault-injection work.</p> },
        {
          id: "try", title: "Run it in CubeTwin",
          body: <TryIt links={[
            { href: "/experiment/eclipse-survival", label: "Eclipse-survival experiment", note: "Compare the four scenarios side by side for up to 14 days.", cta: "docs_faults_experiment" },
            { href: "/platform", label: "3D platform", note: "Choose the Degraded battery scenario; the inspector lists each component's failure modes.", cta: "docs_faults_platform" },
            { href: "/keynote#7", label: "Keynote slide 7", note: "Connect the model to reality: estimation on synthetic data.", cta: "docs_faults_keynote" },
          ]} />,
        },
      ]}
    />
  );
}
