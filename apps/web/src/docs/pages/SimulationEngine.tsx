import { CORE_VERSION, MODEL_COUPLINGS, MODEL_REGISTRY } from "@cubetwin/core";
import type { RouteMeta } from "../../seo/routes";
import { engineFigures, sci } from "../engine";
import { Article } from "../Layout";
import { Facts, Figure, ModelCard, Refs, StatusPanel, Table, Tex, TryIt } from "../ui";

const name = (id: string) => MODEL_REGISTRY.find((m) => m.id === id)?.name ?? id;

export default function SimulationEngine({ meta }: { meta: RouteMeta }) {
  const f = engineFigures();
  return (
    <Article
      meta={meta}
      eyebrow="Documentation · Mathematical modelling and simulation"
      h1="The CubeTwin engine: physics-based simulation of a CubeSat"
      model={`runtime.hybrid.l1 v1.0.0 · core ${CORE_VERSION}`}
      lead={<p>CubeTwin's engine couples {f.modelCount} small, separately specified models (orbit, Sun, eclipse, attitude, solar array, battery, power system, thermal and the runtime itself) into one deterministic simulation with located events and an energy ledger that closes to round-off. It is written twice, in TypeScript and Python, from the same specifications.</p>}
      status={<StatusPanel
        implemented={[`${f.modelCount} L1 models, each specified, implemented and verified (G2)`, "Deterministic hybrid runtime with event location", "Electrical and thermal ledgers", "Independent Python reference implementation of the same specifications", "Runs in a Web Worker in the browser; up to 14 simulated days"]}
        experimental={["Synthetic telemetry (SYNTHETIC label) and a one-state Kalman SOC estimator as a method demonstration"]}
        planned={["L2 models: equivalent-circuit battery, numerical orbit, thermal network (R2–R3)", "Parameter sweeps, sensitivity, Monte Carlo and solver comparison (R5)", "Telemetry ingestion and calibration against a physical demonstrator (R4)"]}
      />}
      facts={<Facts items={[
        ["Integration", "fixed base step (10 s in the reference mission) split at located events"],
        ["Event location", "eclipse entry and exit bisected to 1 ms; battery limits and SOC thresholds solved exactly"],
        ["Determinism", "identical parameters give a bit-identical trajectory; no randomness in the runtime"],
        ["Energy closure, nominal 24 h", `${sci(f.scenarios[0]!.residualWh)} Wh electrical residual (engine)`],
      ]} />}
      figure={<Figure image="platform" priority />}
      sections={[
        {
          id: "definition", title: "Definition",
          body: <>
            <p><strong>Physics-based simulation</strong> computes a system's behaviour from equations derived from physical laws, rather than from fitted data alone. <strong>Mathematical modelling</strong> is the step before: choosing the variables, assumptions and equations, and stating where they are valid.</p>
            <p>In CubeTwin each model has a written <strong>specification</strong> (equations, symbols, units, assumptions, validity range, numerical method, verification cases) and a <strong>credibility card</strong>. The code follows the specification, and independent fixtures generated from the specification test the code.</p>
          </>,
        },
        {
          id: "purpose", title: "Engineering purpose",
          body: <p>A coupled simulation answers questions no single model can: whether a spacecraft in a given attitude and operating plan keeps a positive energy balance over many orbits, when it would enter safe mode, how much energy is curtailed or unmet, and how warm it runs. Because every number the 3D platform, the Keynote, the Research Studies and the experiment show comes from this engine, they always agree with each other.</p>,
        },
        {
          id: "hardware", title: "Architecture",
          body: <p>The engine (<code>packages/core</code>) has no React, no three.js and no DOM. The renderer (<code>packages/three</code>) reads engine state and computes no physics. The Python package (<code>python/cubesat_twin</code>) implements the same specifications with the standard library only. Parameters come from one provenance-annotated file validated by a JSON Schema.</p>,
        },
        {
          id: "principles", title: "Physical principles and model graph",
          body: <>
            <p>Each arrow is a quantity passed from one model to another, generated from the coupling table in the engine:</p>
            <Table head={["From", "Quantity", "To"]} rows={MODEL_COUPLINGS.map((c) => [name(c.from), c.quantity, name(c.to)])} />
          </>,
        },
        {
          id: "model", title: "Numerical method",
          body: <>
            <p>Simulation time advances on a base grid <Tex tex="t_k = k\,\Delta t" />, independent of wall-clock time and frame rate. Each sub-step <Tex tex="[t_0, t_1]" />:</p>
            <ol>
              <li>Evaluate the discrete state at <Tex tex="t_0" />: mode, heater, payload and contact windows, shadow, attitude, loads.</li>
              <li>Shorten <Tex tex="t_1" /> to the next known breakpoint (window edge, dwell completion, end of run).</li>
              <li>If the shadow state changes, bisect to 1 ms and end the sub-step there.</li>
              <li>Array power as a Simpson mean: <Tex tex="\bar P = (P_0 + 4P_m + P_1)/6" />.</li>
              <li>Battery request <Tex tex="P_b = P_{load} - \bar P_{bus}" />; if stored energy would cross a limit or threshold, end the sub-step at the crossing and redo 4–5.</li>
              <li>Integrate battery energy exactly and compute the electrical ledger terms.</li>
              <li>Thermal: classical RK4 from <Tex tex="t_0" /> to <Tex tex="t_1" /> with geometry evaluated at each stage.</li>
              <li>Record a sample (state, ledger rates, attitude quaternion, per-face values, provenance) and any events.</li>
            </ol>
            <Tex block tex="T_{n+1} = T_n + \tfrac{h}{6}\left(k_1 + 2k_2 + 2k_3 + k_4\right)" />
            <p>Coupling order within a sub-step: environment → attitude → solar → loads and modes → EPS → battery → thermal. Temperature affects the next sub-step's heater decision (sampled, delay ≤ Δt); state of charge affects the mode only through located threshold events.</p>
          </>,
        },
        {
          id: "behaviour", title: "System behaviour and operating conditions",
          body: <>
            <p>Outputs: the full trajectory, events, ledgers, metrics and provenance (engine and parameter versions). Seeking and scrubbing read stored samples, with linear interpolation of continuous states and zero-order hold of discrete ones; nothing is reconstructed by reversing an animation. Telemetry resampled for charts is labelled <code>origin: SIMULATED</code>.</p>
            <p>Limits: duration up to 14 days and at most 500 000 base steps.</p>
          </>,
        },
        {
          id: "interfaces", title: "Interfaces and dependencies",
          body: <p>Input: the parameter file <code>spec/parameters/reference-3u.json</code> plus scenario overrides. Output consumers: the 3D platform, the Keynote, the reference Research Study and the experiment (the last three run the engine in a Web Worker), CSV and JSON exports, and the cross-runtime reference fixtures.</p>,
        },
        {
          id: "failures", title: "Failure scenarios",
          body: <p>The engine reports its own numerical health: event iterations, unconverged event steps and threshold corrections are recorded as diagnostics with every run. Physical fault scenarios are on the <a href="/docs/fault-scenarios">fault scenarios</a> page.</p>,
        },
        {
          id: "fidelity", title: "Model fidelity, assumptions and limitations",
          body: <>
            <p>All models are L1: the simplest physically meaningful level. The models used by each subsystem page:</p>
            <Table head={["Model", "ID", "Version", "Verification", "Validation"]} rows={MODEL_REGISTRY.map((m) => [m.name, <code>{m.id}</code>, m.version, "Verified (G2)", "None"])} />
            <ModelCard id="runtime.hybrid.l1" />
          </>,
        },
        {
          id: "evidence", title: "Verification and validation evidence",
          body: <p>Two runs give bit-identical output; event times, final state of charge and ledgers converge as the base step halves (10, 5, 2.5 s); the electrical ledger closes within 10⁻⁹ Wh per 24 h; TypeScript and Python agree on eight reference cases at relative 10⁻⁹. Full evidence: <a href="/docs/verification-and-validation">verification and validation</a>.</p>,
        },
        { id: "references", title: "References", body: <Refs keys={["NASA-STD-7009B", "NASEM2024", "Kritzinger2018"]} /> },
        {
          id: "try", title: "Run it in CubeTwin",
          body: <TryIt links={[
            { href: "/keynote#6", label: "Keynote slide 6", note: "From physical laws to executable models: the model graph with equations and code.", cta: "docs_engine_keynote" },
            { href: "/experiment/eclipse-survival", label: "Eclipse-survival experiment", note: "Run the coupled engine up to 14 days and export the trajectory.", cta: "docs_engine_experiment" },
            { href: "/platform", label: "3D platform", note: "Scrub the stored trajectory and read the energy closure residual.", cta: "docs_engine_platform" },
          ]} />,
        },
      ]}
    />
  );
}
