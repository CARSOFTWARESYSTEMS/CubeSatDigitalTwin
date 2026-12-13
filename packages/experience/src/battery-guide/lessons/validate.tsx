"use client";
// Stage 06 · Validate: lessons 35–39, verification, validation, calibration, qualification and extension.
import type { ReactElement } from "react";
import { Callout, Cite, Eq, Excerpt, P, SrcRef, Step, useGuide } from "../parts";
import { EvidenceStep, ExperimentStep } from "./common";

const Pre = ({ children }: { children: string }) => <pre className="bg-pre">{children}</pre>;

function L35() {
  return <>
    <Step kind="hardware" concept={<P>Verification needs no hardware: it checks the code against the equations it claims to solve.</P>}>
      <P>Verification asks <i>are we solving the equations right?</i>; validation (next lesson) asks <i>are we solving the right equations?</i> <Cite k="NASA-STD-7009B" />.</P>
    </Step>
    <Step kind="principle" concept={<P>Test small functions against known answers, whole runs against conservation laws, and the same run twice for identical results.</P>}>
      <P><b>Unit tests</b> check functions (the cell step, the BMS). <b>Integration tests</b> check runs (pack, network, mission). <b>Reference cases</b>: closed-form solutions (the RC response). <b>Dimensional consistency</b>: units in every name (…V, …A, …J). <b>Charge</b> and <b>energy conservation</b>: ledgers close to rounding. <b>KCL/KVL residuals</b> of the network. <b>Numerical convergence</b>: results independent of the step size where the method is exact, converging where it is not. <b>Regression tests</b>: fixed results that must not change.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>A check passes when the deviation from the reference is within a tolerance chosen near rounding.</P>}>
      <Eq tex={String.raw`\varepsilon = \max_t |x_\text{code}(t) - x_\text{ref}(t)| \le \text{tol}`} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Passing these checks means the code does what the equations say. It does not mean the equations describe a real battery.</P>}>
      <P>The checks run in your browser; the automated suite runs them and many more on every change (<span className="ct-mono">npm test</span>).</P>
    </Step>
    <Step kind="code" concept={<P>The tests are part of the repository and of the download.</P>}>
      <P><SrcRef path="packages/core/src/battery-twin/battery-twin.test.ts" />, <SrcRef path="packages/core/src/battery-twin/network.test.ts" />, <SrcRef path="packages/core/src/battery-lab.test.ts" />, <SrcRef path="packages/core/src/ecm-estimation.test.ts" />, <SrcRef path="packages/core/src/battery-ageing.test.ts" />, <SrcRef path="packages/experience/src/battery-guide/battery-guide.test.ts" />.</P>
      <Pre>{`npm test     # every test of the package`}</Pre>
    </Step>
    <EvidenceStep items={["Numerical verification only; no experimental validation exists for CT-REF-3U."]} />
  </>;
}

function L36() {
  return <>
    <Step kind="hardware" concept={<P>Validation needs a physical battery, calibrated instruments and a documented test. None exists for CT-REF-3U: the lab uses a synthetic recording, and accepts your own file.</P>}>
      <P><b>Physical characterisation</b> (lesson 11) produces a <b>calibration dataset</b> to fit the parameters, and a separate <b>independent validation dataset</b> (different profile, temperature or cell) to test the calibrated model. Using the same data for both proves nothing.</P>
    </Step>
    <Step kind="principle" concept={<P>Replay the measured current through the model and compare voltages. State the error metrics and judge them against criteria agreed before the test.</P>}>
      <P>Compare <b>predicted vs measured</b> voltage (and SOC and temperature where measured). <b>RMSE</b> summarises typical error, <b>maximum absolute error</b> the worst case, the <b>mean residual</b> the bias. <b>Uncertainty</b> of the measurement bounds what can be claimed. <b>SOC error</b> needs a reference SOC (from a full discharge); <b>temperature error</b> needs a thermal model and sensors, neither available here.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>RMSE is the square root of the mean squared residual; the largest residual is the worst case.</P>}>
      <Eq tex={String.raw`r_i = y_i - \hat y(t_i), \qquad \text{RMSE} = \sqrt{\tfrac1n \textstyle\sum r_i^2}, \qquad \text{MAE} = \tfrac1n \textstyle\sum |r_i|, \qquad e_\text{max} = \max_i |r_i|`} symbols={[["y_i", "measured voltage at t_i", "V"], ["\\hat y", "model prediction (interpolated to t_i)", "V"]]} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>The reference model misses the hidden cell's larger resistances, so the residual peaks at every load step. That is what a validation finding looks like.</P>}>
      <P>The residuals concentrate where the current changes: the hidden cell has more resistance and a slower RC. Importing a recording (time s, current A positive in discharge, voltage V) replays it the same way; the file's own provenance line is shown and nothing is labelled experimentally validated.</P>
      <Callout kind="honest">Numerically verified simulations are not experimentally validated hardware. No CT-REF-3U measurement exists.</Callout>
    </Step>
    <Step kind="code" min="engineering" concept={<P>Metrics and the CSV reader.</P>}>
      <P><SrcRef path="packages/experience/src/battery-guide/metrics.ts" symbol="compare, parseTimeSeriesCsv" />. The replay steps the twin's cell model exactly between the recorded rows.</P>
      <Excerpt k="ecm-step" />
    </Step>
    <EvidenceStep evidence={["SYNTHETIC", "SIMULATED"]} items={["Pack-level voltage only; one temperature; one RC pair.", "Initial SOC inferred from the first voltage (assumes the record starts at rest)."]} />
  </>;
}

function L37() {
  return <>
    <Step kind="hardware" concept={<P>Calibration fits the model's parameters to measurements of one battery.</P>}>
      <P>The parameters to calibrate here are R0, R1 and τ of the cell model; capacity and the OCV table would come from their own tests (lesson 11).</P>
    </Step>
    <Step kind="principle" concept={<P>Fit on part of the data, test on the rest. If the error on the unseen part is much larger, the model is fitting noise (overfitting) or missing physics.</P>}>
      <P><b>Parameter fitting</b> minimises residuals. <b>Sensitivity</b>: how much the output changes per parameter; insensitive parameters are poorly identified. <b>Measurement noise</b> sets the floor. <b>Parameter uncertainty</b> from the fit's covariance. <b>Model uncertainty</b>: errors the model's structure cannot remove. <b>Overfitting</b>: low training error, high hold-out error. <b>Repeatability</b> (same setup, same result) and <b>reproducibility</b> (another lab, same result) are properties of the experiment as much as of the model. <b>Acceptance thresholds</b> come from mission requirements and experimental evidence: for example the voltage error that keeps a UV-margin prediction conservative.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>For a fixed τ the model is linear in R0 and R1, so least squares gives them directly, with standard errors.</P>}>
      <Eq tex={String.raw`\tfrac12 V - \text{OCV}(\text{SOC}) = -R_0\, I - R_1\, g_\tau(t), \qquad g_\tau(t_k) = I + \big(g_\tau(t_{k-1}) - I\big)e^{-\Delta t/\tau}`} />
      <Eq tex={String.raw`\hat\theta = \arg\min \|A\theta - y\|^2, \qquad \operatorname{Cov}(\hat\theta) = s^2 (A^\top A)^{-1}, \qquad s^2 = \frac{\|r\|^2}{m - p}`} symbols={[["\\theta", "[R0, R1]", "Ω"], ["m, p", "rows, fitted parameters (incl. τ)", "–"]]} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>More noise widens the intervals; less training data makes the hold-out error grow. The fit recovers the hidden values within its stated uncertainty when the model structure is right.</P>}>
      <P>The capacity is held at the reference value while the hidden cell has 4 % less, so a small structural error remains: it shows up as hold-out error larger than the noise floor.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The fit uses the engine's QR least squares.</P>}>
      <Excerpt k="lstsq" />
    </Step>
    <EvidenceStep evidence={["SYNTHETIC", "SIMULATED"]} items={["Intervals assume independent Gaussian noise; τ's uncertainty is not propagated.", "Synthetic data with a known answer."]} />
  </>;
}

function L38() {
  return <>
    <Step kind="hardware" concept={<P>Qualification is done on built hardware, in test facilities, against requirements.</P>}>
      <P>Battery hardware goes through engineering-model tests, environmental tests (vibration, shock, thermal vacuum), and the launch provider's safety review before flight acceptance <Cite k="GEVS" />.</P>
    </Step>
    <Step kind="principle" concept={<P>Numerical verification checks the code; laboratory validation checks the model against a battery; environmental tests check the hardware survives; qualification proves the design with margin; acceptance proves each flight unit.</P>}>
      <div className="bg-scroll" tabIndex={0}><table className="bg-table">
        <thead><tr><th scope="col">Activity</th><th scope="col">Question</th><th scope="col">Evidence</th></tr></thead>
        <tbody>
          <tr><th scope="row">Numerical verification</th><td>Does the code solve its equations?</td><td>tests, conservation, residuals (lesson 35)</td></tr>
          <tr><th scope="row">Laboratory validation</th><td>Does the model match a real battery?</td><td>calibrated tests, independent data (36–37)</td></tr>
          <tr><th scope="row">Engineering-model testing</th><td>Does the design work as built?</td><td>functional and performance tests of a representative unit</td></tr>
          <tr><th scope="row">Environmental testing</th><td>Does it survive launch and orbit?</td><td>vibration, shock, thermal vacuum, at specified levels</td></tr>
          <tr><th scope="row">Qualification</th><td>Does the design meet requirements with margin?</td><td>tests at qualification levels and durations</td></tr>
          <tr><th scope="row">Flight acceptance</th><td>Is this unit free of workmanship defects?</td><td>tests at acceptance levels on each flight unit</td></tr>
        </tbody>
      </table></div>
      <P>Battery-specific considerations: <b>vibration</b> (cell retention, weld integrity), <b>thermal vacuum</b> (operation and venting in vacuum, temperature extremes), <b>radiation</b> (total dose and single-event effects, mainly a concern for the BMS electronics), <b>electrical safety</b> (protection against over-charge, over-discharge, short circuit; inhibits during launch), <b>reliability</b> (single string, no redundancy in CT-REF-3U).</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>A model's role in qualification is to plan, interpret and extrapolate tests, with its credibility stated.</P>}>
      <P>Model credibility for use in decisions is assessed against a standard such as NASA-STD-7009B (verification, validation, input pedigree, uncertainty, robustness, use history) <Cite k="NASA-STD-7009B" />. CubeTwin's battery twin has numerical verification and no validation, use history or input pedigree from hardware.</P>
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Most qualification activities need physical tests; the twin helps with the electrical ones and with planning.</P>}>
      <P>The twin can plan protection tests, predict capacity and voltage margins for the reference parameters and show sensitivities; it cannot replace vibration, thermal vacuum, safety or acceptance testing.</P>
      <Callout kind="honest">No compliance, certification or flight qualification is claimed for CT-REF-3U or for CubeTwin.</Callout>
    </Step>
    <Step kind="code" min="research" concept={<P>No code: qualification is a process.</P>}>
      <P>Standards named for orientation: GSFC-STD-7000 (GEVS) <Cite k="GEVS" />, NASA-STD-7009B <Cite k="NASA-STD-7009B" />; CubeSat envelope and mass: CDS Rev. 14.1 <Cite k="CDS 14.1" />. Test levels come from the launch provider and the applicable standard, not from this guide.</P>
    </Step>
    <EvidenceStep items={["An orientation, not a test plan; no test levels are given.", "No test evidence exists for CT-REF-3U."]} />
  </>;
}

function L39() {
  const { inPackage } = useGuide();
  return <>
    <Step kind="hardware" concept={<P>To extend the twin to your own battery you need its parameters, its data and its limits; the engine stays the same.</P>}>
      <P>{inPackage ? "You are running the standalone package." : "Download the standalone package from the twin's header (Download)."} It contains the engine, the workspaces, the 3D stage, this guide, datasets, tests, documentation and the optional PyBaMM service.</P>
    </Step>
    <Step kind="principle" concept={<P>Replace parameters with measured ones, add models and experiments next to the existing ones, keep every result labelled with its provenance, and validate before you trust it.</P>}>
      <ol className="bg-ol">
        <li><b>Download</b> and unpack the release ZIP (<span className="ct-mono">CubeTwin-Battery-Digital-Twin-v<i>version</i>.zip</span>); check its SHA-256 against the release manifest.</li>
        <li><b>Install</b> Node.js 22 LTS (22.12 or later), then run <span className="ct-mono">npm ci</span> in the unpacked folder.</li>
        <li><b>Run</b> <span className="ct-mono">npm run dev</span>; <b>test</b> <span className="ct-mono">npm test</span>.</li>
        <li><b>Configure a different battery</b>: cell parameters in <span className="ct-mono">packages/core/src/eps/parameters.ts</span> (<span className="ct-mono">EPS_L2_PARAMETERS</span>: <span className="ct-mono">batteryCell</span>, <span className="ct-mono">pack</span> and <span className="ct-mono">bms</span>: capacity, R0, R1, C1, spread, BMS thresholds; <span className="ct-mono">spec/parameters/eps-l2.json</span> is its published copy, not an input) and the OCV table in <span className="ct-mono">spec/parameters/ocv-lgm50-chen2020.json</span>, each with its source.</li>
        <li><b>Import data</b>: CSV with time (s), current (A, + discharge), voltage (V) in the validation lesson; the twin's own CSV export reads back.</li>
        <li><b>Replace reference parameters</b> by calibrated ones (lesson 37) and record their provenance.</li>
        <li><b>Add a model</b>: a new function next to <span className="ct-mono">cellStep</span> with its own tests (conservation, closed forms), and a <span className="ct-mono">ModelDescriptor</span> in contract.ts.</li>
        <li><b>Add an experiment</b>: a new <span className="ct-mono">ProtocolStep</span> sequence; the runners need no change.</li>
        <li><b>Connect read-only telemetry</b> in future: implement the draft contract (lesson 23) in an adapter; never command the battery from the twin.</li>
        <li><b>Validate</b> with independent data (lesson 36).</li>
        <li><b>Package a release</b>: <span className="ct-mono">npm run release:battery</span> in the CubeTwin repository writes a versioned ZIP with a manifest and checksums.</li>
      </ol>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Your own cell is a parameter set for the same equations.</P>}>
      <Eq tex={String.raw`\theta = \{Q, R_0, R_1, C_1, \text{OCV}(\text{SOC})\}`} note="Every value with its source: measured (with uncertainty), datasheet (typical or minimum), or assumption." />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>The same engine closes its energy ledger for any parameters; whether the parameters describe your battery is a validation question.</P>}>
      <P>The parameter file view shows the record your extension would need; the “source” field is the one that matters most.</P>
    </Step>
    <Step kind="code" concept={<P>The verified commands of the standalone package.</P>}>
      <Pre>{`npm ci
npm test
npm run dev
npm run build && npm run preview`}</Pre>
      <P>Package README: <SrcRef path="standalone/battery/README.md" /> · release script (repository): <SrcRef path="scripts/build-battery-release.mjs" />.</P>
    </Step>
    <EvidenceStep evidence={["SIMULATED", "EDUCATIONAL CALCULATION"]} items={["User-defined parameters are research inputs, not data of a real part.", "No hardware integration exists; the telemetry contract is a draft."]} />
  </>;
}

export default { "scientific-software-verification": L35, "experimental-validation": L36, "model-calibration-and-uncertainty": L37, "spacecraft-qualification-considerations": L38, "extend-your-own-battery-digital-twin": L39 } as Record<string, () => ReactElement>;
