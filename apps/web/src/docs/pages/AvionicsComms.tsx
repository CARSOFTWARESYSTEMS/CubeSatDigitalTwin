import type { RouteMeta } from "../../seo/routes";
import { Article } from "../Layout";
import { Components, FailureModes, Facts, Figure, Interfaces, Params, StatusPanel, Table, Tex, TryIt } from "../ui";

const PARTS = ["obc", "radio-uhf", "antenna-uhf", "payload-hm"];

export default function AvionicsComms({ meta }: { meta: RouteMeta }) {
  return (
    <Article
      meta={meta}
      eyebrow="Documentation · Avionics and communications"
      h1="CubeSat onboard computer, UHF communications and payload"
      model="eps.balance-modes.l1 (loads and modes)"
      lead={<p>The onboard computer runs the flight software, the UHF radio links the spacecraft to the ground, and the payload does the mission's work. In CubeTwin R1 these parts are fully represented in the 3D model and the component registry; their behaviour is modelled through their power demand and the mission mode state machine. Link budgets, ground-station geometry and flight-software scheduling are planned.</p>}
      status={<StatusPanel
        implemented={["Mission mode state machine: nominal, payload, downlink, safe", "Power demand of computer, radio (receive, transmit, safe beacon) and payload", "Scheduled ground contacts and payload windows", "RF power leaving the spacecraft separated from heat", "Computer, radio, antenna and payload in the 3D model and inspector"]}
        planned={["Communication link budget and antenna pattern (R3)", "Ground-station visibility from geometry instead of a schedule (R3)", "Avionics scheduler and flight-software behaviour (R3)", "Telemetry ingestion and replay from a physical demonstrator (R4)"]}
      />}
      facts={<Facts items={[
        ["Radio", "UHF transceiver with a four-element turnstile tape antenna, each element about 0.17 m (a quarter wavelength at 437 MHz)"],
        ["Radio power (assumed)", "0.3 W receive; 4 W DC while transmitting, of which 25 % leaves as RF"],
        ["Contacts (assumed)", "4 scheduled passes per day, 600 s each"],
        ["Payload", "health-monitoring instrument board, 1.5 W, on for 30 % of each orbit"],
      ]} />}
      figure={<Figure image="subsystems" priority />}
      sections={[
        {
          id: "definition", title: "Definition",
          body: <>
            <p>The <strong>onboard computer (OBC)</strong> is the processor board that runs flight software: mode management, scheduling, housekeeping telemetry and fault detection. The <strong>communication subsystem</strong> is the radio transceiver and antenna that send telemetry and receive commands during ground-station passes. The <strong>payload</strong> is the instrument the mission exists for; CT-REF-3U carries a generic health-monitoring payload that samples bus voltages, currents and temperatures at a high rate.</p>
          </>,
        },
        {
          id: "purpose", title: "Engineering purpose",
          body: <p>These subsystems are the main consumers of power after the attitude system. The OBC's mode logic decides when they run, and the radio's transmit bursts are the largest single load on CT-REF-3U. Modelling them as loads and modes is enough to answer the energy questions CubeTwin asks today: can the spacecraft afford its payload duty and its passes, and what happens to them in safe mode.</p>,
        },
        {
          id: "hardware", title: "Hardware architecture and components",
          body: <>
            <p>The OBC, radio and payload are PC/104-size boards in the stack; the antenna is an end-cap board with four deployed tape-spring elements. Interfaces: UART between OBC and radio, SPI to the payload, SPI/I²C to the ADCS, I²C housekeeping to the EPS.</p>
            <Components ids={PARTS} />
          </>,
        },
        {
          id: "principles", title: "Physical principles",
          body: <p>Flight software is a set of discrete state machines supervised by a watchdog. A radio amplifies an RF signal; most of its DC input becomes heat inside the spacecraft and only a fraction leaves as radiated power. A quarter-wave monopole is resonant when its length is a quarter of the wavelength <Tex tex="\lambda = c/f" />; at 437 MHz that is about 0.17 m. Free-space propagation and the link budget are planned for R3 and not computed in R1.</p>,
        },
        {
          id: "model", title: "Mathematical model and units",
          body: <>
            <p>What R1 computes for these parts:</p>
            <Tex block tex="\text{mode} = \begin{cases}\text{safe} & \text{if safe mode is active}\\ \text{downlink} & \text{in a contact window}\\ \text{payload} & \text{payload window open and not deferred}\\ \text{nominal} & \text{otherwise}\end{cases}" />
            <Tex block tex="P_{radio} = P_{rx} + \begin{cases}P_{tx} & \text{downlink}\\ d_{beacon}P_{tx} & \text{safe}\\ 0 & \text{otherwise}\end{cases},\qquad P_{RF} = f_{RF}\,P_{tx,served}" />
            <p>Contact windows: <Tex tex="n_{pass}" /> windows per day of length <Tex tex="t_{pass}" />, the first at <Tex tex="t_{first}" />, spaced <Tex tex="86400/n_{pass}" /> s apart. All window edges are breakpoints of the simulation. The full load equations are on the <a href="/docs/electrical-power-system">EPS page</a>.</p>
          </>,
        },
        {
          id: "behaviour", title: "System behaviour and operating conditions",
          body: <>
            <Table head={["Mode", "Computer", "Radio", "Payload"]} rows={[
              ["nominal", "on", "receive", "off"],
              ["payload", "on", "receive", "on (window open, SOC above reserve)"],
              ["downlink", "on", "receive + transmit", "as scheduled"],
              ["safe", "on", "receive + 1 % beacon duty", "deferred"],
            ]} />
            <Params rows={[["loads.obc", "Onboard computer"], ["loads.radioReceive", "Radio receive"], ["loads.radioTransmit", "Radio transmit (DC)"], ["loads.radioRfFraction", "RF fraction"], ["loads.safeBeaconDuty", "Safe-mode beacon duty"], ["loads.payload", "Payload"], ["operations.payloadDuty", "Payload duty"], ["operations.passesPerDay", "Passes per day"], ["operations.passDuration", "Pass length"], ["operations.firstPassOffset", "First pass"]]} />
          </>,
        },
        { id: "interfaces", title: "Interfaces and dependencies", body: <Interfaces ids={PARTS} /> },
        {
          id: "failures", title: "Failure scenarios",
          body: <><p>Catalogued for the Research Studies and the planned fault-injection work; not simulated in R1:</p><FailureModes ids={PARTS} /></>,
        },
        {
          id: "fidelity", title: "Model fidelity, assumptions and limitations",
          body: <ul>
            <li>The 3D boards and antenna are generic, engineering-informed representations, not a manufacturer's design.</li>
            <li>Loads are constant powers per state; there is no bus voltage, current or duty-cycle model of the processor.</li>
            <li>Ground contacts are scheduled, not computed from station geometry; no link budget, data volume or packet loss is modelled.</li>
            <li>The mode labels describe the energy-relevant state of the flight software only.</li>
          </ul>,
        },
        {
          id: "evidence", title: "Verification and validation evidence",
          body: <p>Load sums per state, safe-mode hysteresis and dwell, and payload deferral are covered by the EPS tests; the values the experiment displays are re-computed in Node and compared bit for bit. There is no RF, link or flight-software validation. See <a href="/docs/verification-and-validation">verification and validation</a>.</p>,
        },
        { id: "references", title: "References", body: <p>No external source is used for these values; they are documented educational assumptions in <code>spec/parameters/reference-3u.json</code>. A link-budget reference will be verified before the R3 communication work.</p> },
        {
          id: "try", title: "Run it in CubeTwin",
          body: <TryIt links={[
            { href: "/platform", label: "3D platform", note: "Select the Onboard Computer, UHF transceiver or payload in the component list to inspect purpose, interfaces and failure modes.", cta: "docs_avionics_platform" },
            { href: "/experiment/eclipse-survival", label: "Eclipse-survival experiment", note: "Mode timeline with payload windows and contacts.", cta: "docs_avionics_experiment" },
            { href: "/keynote#4", label: "Keynote slide 4", note: "Inside a CubeSat: select any part to see its model and interfaces.", cta: "docs_avionics_keynote" },
          ]} />,
        },
      ]}
    />
  );
}
