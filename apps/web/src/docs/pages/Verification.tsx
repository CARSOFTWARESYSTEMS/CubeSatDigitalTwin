import { MATURITY_STATEMENT, MODEL_REGISTRY } from "@cubetwin/core";
import type { RouteMeta } from "../../seo/routes";
import { engineFigures, sci } from "../engine";
import { Article } from "../Layout";
import { Facts, Figure, Refs, StatusPanel, Table, Tex, TryIt } from "../ui";

export default function Verification({ meta }: { meta: RouteMeta }) {
  const f = engineFigures();
  return (
    <Article
      meta={meta}
      eyebrow="Documentation · Verification and validation"
      h1="Digital twin verification and validation: CubeTwin's evidence"
      lead={<p>Verification asks whether the code solves the stated equations correctly. Validation asks whether the equations represent the real spacecraft for a stated purpose. CubeTwin's models are numerically verified; none is validated, because no measured data from an identified spacecraft exists yet. This page lists the evidence and what validation would still need.</p>}
      status={<StatusPanel
        implemented={["Independent fixtures generated from the specifications (imports neither implementation)", "Convergence and order-of-accuracy tests", "Property-based tests over random valid missions", "TypeScript–Python cross-runtime agreement", "Browser values re-computed in Node and compared bit for bit"]}
        experimental={["Validation workflow on synthetic observations (Keynote slide 9), labelled SYNTHETIC"]}
        planned={["Telemetry from an identified physical laboratory demonstrator (M3, R4)", "Calibration and validation for a stated purpose (M4)", "Independent reproduction by someone outside the team (G5) and specialist review (G6)"]}
      />}
      facts={<Facts items={[
        ["Internal maturity", "M2, integrated simulation (internal levels, not NASA TRLs)"],
        ["Model verification", `${MODEL_REGISTRY.length} of ${MODEL_REGISTRY.length} models verified (G2); 0 validated (G4)`],
        ["Recorded test evidence (4 Dec 2026)", "TypeScript 157 passed, 1 opt-in skip; Python 89 passed"],
        ["Energy closure, nominal 24 h", `${sci(f.scenarios[0]!.residualWh)} Wh (engine)`],
      ]} />}
      figure={<Figure image="platform" priority />}
      sections={[
        {
          id: "definition", title: "Definition",
          body: <>
            <p>NASA-STD-7009B defines <strong>verification</strong> as the process of determining that a model is compliant with its requirements and specifications, and <strong>validation</strong> as determining that it is an accurate representation of the real world from the perspective of its intended uses. CubeTwin uses these definitions; it does not claim compliance with the standard.</p>
            <p>The National Academies (2024) describe a <strong>digital twin</strong> as a set of virtual information constructs that mimics a physical system, is dynamically updated with data from its physical twin, has a predictive capability and informs decisions, with two-way interaction between the virtual and the physical at its centre; verification, validation and uncertainty quantification (VVUQ) run through every part of it. Kritzinger et al. (2018) separate a digital <em>model</em> (no automatic data flow), a digital <em>shadow</em> (data flows from the asset) and a digital <em>twin</em> (data flows both ways).</p>
          </>,
        },
        {
          id: "purpose", title: "Engineering purpose",
          body: <p>A simulation earns trust in steps. CubeTwin states where it stands at each step, so its results are used only for what they can support: teaching, preliminary energy studies and research on methods, not flight decisions.</p>,
        },
        {
          id: "hardware", title: "Maturity ladder",
          body: <>
            <Table head={["Level", "Meaning", "CubeTwin"]} rows={[
              ["M0 Digital geometry", "Interactive spacecraft geometry", "Done (3U model)"],
              ["M1 Physics-based model", "Independent subsystem models", "Done"],
              ["M2 Integrated simulation", "Coupled subsystem models with verification", "Current level"],
              ["M3 Data-connected prototype", "Telemetry from an identified physical laboratory asset", "Needs a physical demonstrator"],
              ["M4 Validated twin", "Validated for a stated purpose and range", "Needs M3 and independent validation data"],
              ["M5 Predictive twin", "Validated forecasting with uncertainty", "Research goal"],
            ]} />
            <p>{MATURITY_STATEMENT}</p>
          </>,
        },
        {
          id: "principles", title: "Model gates",
          body: <p>Each model passes gates in order: G0 specification reviewed → G1 implemented to the specification → G2 analytical and numerical verification (fixtures pass in TypeScript and Python) → G3 integrated (coupled scenario tests, closure) → G4 experimental validation (needs measured data; none exists) → G5 independent reproduction → G6 specialist review. All {MODEL_REGISTRY.length} L1 models are at G2, and their coupling is exercised by the integrated scenario tests.</p>,
        },
        {
          id: "model", title: "Verification methods",
          body: <>
            <ul>
              <li><strong>Independent fixtures.</strong> <code>scripts/generate_fixtures.py</code> computes expected values from the specifications without importing either implementation: closed forms, quadrature with 2 × 10⁵ points, brute-force eclipse scans.</li>
              <li><strong>Order of accuracy.</strong> RK4 must show order 4 ± 0.2, measured over one orbit for the orbit propagator and from the exact radiative-cooling solution for the thermal model.</li>
              <li><strong>Conservation and closure.</strong> The electrical ledger must close within 10⁻⁹ Wh per 24 h, and the thermal heat identity must hold on every sub-step to relative 10⁻¹².</li>
              <li><strong>Properties.</strong> Over 60 random valid missions: SOC stays in its window, flows are non-negative, ledgers close, events converge.</li>
              <li><strong>Cross-runtime agreement.</strong> Eight cases compared between TypeScript and Python at relative 10⁻⁹. This is agreement between two implementations of one specification, not independent verification; the fixtures are the independent check.</li>
              <li><strong>Traceability.</strong> Values shown in the browser are recorded and re-computed by the engine in Node.</li>
            </ul>
            <Tex block tex="E_0 + \int P_{bus}\,dt - \int P_{served}\,dt - \int \text{curtailed}\,dt - \int H_{batt}\,dt - E_{end} = 0" />
          </>,
        },
        {
          id: "behaviour", title: "Recorded evidence",
          body: <>
            <p>From the R1 verification report (Apple M1, Node 22, Python 3.12, 4 December 2026):</p>
            <Table head={["Check", "Result"]} rows={[
              ["TypeScript tests (Vitest)", "158 tests: 157 passed, 0 failed, 1 opt-in timing test skipped"],
              ["Python tests (pytest)", "89 passed; the same 89 pass in a clean environment built from the lab package with Python 3.10"],
              ["Cross-runtime agreement", "9 of 9 comparisons pass at relative 10⁻⁹"],
              ["Browser end-to-end checks (Chromium, production build)", "20 of 20 passed"],
              ["Displayed values vs engine re-run in Node", "11 recorded runs, 99 values, all bit-identical"],
              ["Parameter file vs JSON Schema", "Valid; 8 structural and 21 out-of-range violations rejected"],
            ]} />
            <p>The TypeScript suite was re-run for this documentation on 5 December 2026 with the same result (157 passed, 1 skipped).</p>
          </>,
        },
        {
          id: "interfaces", title: "What validation will need",
          body: <ul>
            <li>Telemetry from an identified physical asset, with time stamps, units and provenance (planned laboratory demonstrator, R4).</li>
            <li>A stated intended use and acceptance criteria for each model, then calibration on one data set and validation on another that calibration never saw.</li>
            <li>Uncertainty characterisation for inputs and outputs.</li>
          </ul>,
        },
        {
          id: "failures", title: "What was not verified",
          body: <ul>
            <li>Native Safari and real phones (only Playwright WebKit and Chromium emulation).</li>
            <li>The continuous-integration workflow has not run on GitHub; Windows has not been tested.</li>
            <li>Physical validation of any model.</li>
          </ul>,
        },
        {
          id: "fidelity", title: "Limitations of the evidence",
          body: <p>Passing verification shows the code matches its specification; it says nothing about whether a 3U CubeSat in orbit would behave as the specification predicts. Every result in CubeTwin is labelled as simulated, and synthetic observations are labelled SYNTHETIC.</p>,
        },
        { id: "references", title: "References", body: <Refs keys={["NASA-STD-7009B", "NASA-HDBK-7009", "NASEM2024", "Kritzinger2018"]} /> },
        {
          id: "try", title: "Run it in CubeTwin",
          body: <TryIt links={[
            { href: "/keynote#9", label: "Keynote slide 9", note: "How do we know the model is credible? Verification tiles, synthetic validation and the maturity ladder.", cta: "docs_vv_keynote" },
            { href: "/research/orientation-energy-autonomy#validate", label: "Research Study 14, stage 7", note: "Verification: live numerical checks against independently derived values.", cta: "docs_vv_lesson" },
            { href: "/platform", label: "3D platform", note: "The run summary shows the energy closure residual of every run.", cta: "docs_vv_platform" },
          ]} />,
        },
      ]}
    />
  );
}
