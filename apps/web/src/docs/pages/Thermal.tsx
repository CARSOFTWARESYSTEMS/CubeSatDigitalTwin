import type { RouteMeta } from "../../seo/routes";
import { engineFigures, num } from "../engine";
import { Article } from "../Layout";
import { Components, FailureModes, Facts, Figure, Interfaces, ModelCard, ModelEquations, Params, Refs, StatusPanel, Symbols, Table, Tex, TryIt } from "../ui";

export default function Thermal({ meta }: { meta: RouteMeta }) {
  const f = engineFigures();
  const rows = f.scenarios.map((s) => [s.name, `${num(s.metrics.minTemperatureC, 1)} °C`, `${num(s.metrics.maxTemperatureC, 1)} °C`]);
  return (
    <Article
      meta={meta}
      eyebrow="Documentation · Thermal control"
      h1="CubeSat thermal control and the one-node thermal balance"
      model="thermal.one-node.l1 v1.0.0"
      lead={<p>A spacecraft's temperature is set by the heat it absorbs from the Sun and Earth, the heat its electronics dissipate, and the heat it radiates to deep space. CubeTwin's L1 thermal model treats the whole CubeSat as one isothermal node: a mean temperature, not a component temperature.</p>}
      status={<StatusPanel
        implemented={["One-node heat balance with direct sunlight, albedo, Earth infrared, internal dissipation and radiation", "Every heat term in a ledger; heat identity checked on every sub-step", "Thermal view in the 3D platform"]}
        experimental={["Battery heater with thermostat hysteresis (implemented, off in the reference mission)"]}
        planned={["Multi-node conduction and radiation network (L2, R3)", "Battery temperature separate from the structure", "Multi-layer insulation and radiator modelling"]}
      />}
      facts={<Facts items={[
        ["Model", "one isothermal node for the whole spacecraft"],
        ["Optical properties", "absorptivity 0.9, emissivity 0.85 (uniform, assumed)"],
        ["Heat capacity", "3600 J/K (4 kg at about 900 J/(kg·K))"],
        ["Nominal plan, 24 h", `${num(f.scenarios[0]!.metrics.minTemperatureC, 1)} to ${num(f.scenarios[0]!.metrics.maxTemperatureC, 1)} °C mean node temperature (engine, uncalibrated)`],
      ]} />}
      figure={<Figure image="thermal" priority />}
      sections={[
        {
          id: "definition", title: "Definition",
          body: <p><strong>Spacecraft thermal control</strong> keeps every component within its allowed temperature range using surface finishes, insulation, conduction paths, heaters and radiators. A <strong>one-node thermal model</strong> represents the whole spacecraft as a single body at one temperature, with one heat capacity and uniform surface properties. It answers "is the spacecraft broadly warm or cold, and how does that change around the orbit", not "how hot is the battery".</p>,
        },
        {
          id: "purpose", title: "Engineering purpose",
          body: <p>Batteries must not be charged below about 0 °C and electronics have operating limits, so thermal and electrical design are coupled: absorbed sunlight that is converted to electricity is not heat, heaters consume battery energy, and a radio dissipates most of its transmit power inside the spacecraft. The one-node model makes those couplings visible and keeps an exact heat ledger.</p>,
        },
        {
          id: "hardware", title: "Hardware architecture and components",
          body: <>
            <p>CT-REF-3U's thermal hardware is a polyimide film heater on the battery and small temperature sensors on the battery and panels. The outer surfaces (cells, anodised frame) set the optical properties.</p>
            <Components ids={["thermal-heater-battery", "thermal-sensors"]} />
          </>,
        },
        {
          id: "principles", title: "Physical principles",
          body: <p>In vacuum, heat leaves the spacecraft only by radiation, at a rate <Tex tex="\varepsilon\sigma A T^4" /> (Stefan–Boltzmann). Absorbed sunlight is <Tex tex="\alpha" /> times the incident flux on the sunlit faces. Earth adds reflected sunlight (albedo) and its own infrared emission, both scaled by the view factor from the spacecraft to Earth. Electrical power that is used inside the spacecraft ends up as heat; only the RF power that leaves through the antenna does not.</p>,
        },
        {
          id: "model", title: "Mathematical model and units",
          body: <>
            <Tex block tex="Q_{inc} = S\sum_k A_k c_k\,(1-\text{shadow}),\qquad Q_{abs} = \alpha\,Q_{inc}" />
            <Tex block tex="\bar F = \tfrac12\left(1 - \sqrt{1 - (R_E/r)^2}\right),\quad Q_{alb} = \alpha A_{tot}\bar F\, a\, S\max(0,\hat r\cdot\hat s)(1-\text{shadow}),\quad Q_{IR} = \varepsilon A_{tot}\bar F\, q_{IR}" />
            <ModelEquations id="thermal.one-node.l1" />
            <p>The internal heat <Tex tex="H" /> is the sum of the converter, shunt and battery losses, the served load minus the RF power, and the absorbed sunlight not converted to electricity; it equals <Tex tex="Q_{abs} + Q_{alb} + Q_{IR} - \dot E - P_{RF}" />, an identity the tests check on every sub-step. Temperatures are in kelvin in every radiation term. The model is valid for <Tex tex="\alpha \ge \eta_{cell}" /> and 100–400 K.</p>
            <Symbols rows={[
              ["C", "Heat capacity of the node", "J/K"],
              ["T", "Node temperature", "K"],
              ["\\alpha,\\ \\varepsilon", "Solar absorptivity, infrared emissivity", "–"],
              ["\\sigma", "Stefan–Boltzmann constant, 5.670374419 × 10⁻⁸", "W/(m²·K⁴)"],
              ["A_{tot}", "Total outer surface area", "m²"],
              ["\\bar F", "Sphere-averaged view factor to Earth", "–"],
              ["a,\\ q_{IR}", "Albedo; Earth infrared flux at Earth's surface", "–, W/m²"],
              ["\\dot E,\\ P_{RF}", "Rate of change of stored battery energy; RF power leaving the spacecraft", "W"],
            ]} />
          </>,
        },
        {
          id: "behaviour", title: "System behaviour and operating conditions",
          body: <>
            <p>Mean node temperature over 24 hours, by reference scenario (engine, uncalibrated):</p>
            <Table head={["Scenario", "Minimum", "Maximum"]} rows={rows} />
            <p>The temperature rises in sunlight and falls in eclipse; the heat capacity smooths the swing. The heater thermostat is sampled at each sub-step like a firmware control loop. It is off in the reference mission: with one node the thermostat would see the whole spacecraft's temperature, not the battery's, so its energy use would not be realistic.</p>
            <Params rows={[["thermal.absorptivity", "Absorptivity"], ["thermal.emissivity", "Emissivity"], ["thermal.heatCapacity", "Heat capacity"], ["thermal.initialTemperature", "Initial temperature"], ["environment.albedo", "Albedo"], ["environment.earthInfrared", "Earth infrared"], ["thermal.heaterEnabled", "Heater coupling"], ["thermal.heaterPower", "Heater power"], ["thermal.heaterOnBelow", "Heater on below"], ["thermal.heaterOffAbove", "Heater off above"]]} />
          </>,
        },
        {
          id: "interfaces", title: "Interfaces and dependencies",
          body: <>
            <p>Inputs: geometry (position, Sun direction, attitude, shadow) from the <a href="/docs/orbit-and-eclipse">orbit</a> and <a href="/docs/attitude-control">attitude</a> models, and the electrical ledger terms from the <a href="/docs/solar-array">array</a>, <a href="/docs/electrical-power-system">EPS</a> and <a href="/docs/battery">battery</a>. Output: the node temperature, used by the heater thermostat on the next sub-step.</p>
            <Interfaces ids={["thermal-heater-battery", "thermal-sensors"]} />
          </>,
        },
        {
          id: "failures", title: "Failure scenarios",
          body: <><p>Catalogued, not injected:</p><FailureModes ids={["thermal-heater-battery", "thermal-sensors"]} /><p>A battery charged below 0 °C is a failure mode of the battery (see <a href="/docs/battery">battery</a>); the one-node model cannot predict battery temperature, so CubeTwin does not claim to detect it.</p></>,
        },
        {
          id: "fidelity", title: "Model fidelity, assumptions and limitations",
          body: <><p>Every visualisation of this model carries the label: "One-node L1 thermal model: mean spacecraft temperature, uncalibrated. Not a component temperature or a finite-element result."</p><ModelCard id="thermal.one-node.l1" /></>,
        },
        {
          id: "evidence", title: "Verification and validation evidence",
          body: <p>Tests check the exact radiative-cooling solution <Tex tex="T(t) = (T_0^{-3} + 3\varepsilon\sigma A t/C)^{-1/3}" /> (relative 10⁻⁹, observed RK4 order 4 ± 0.2), the equilibrium temperature <Tex tex="(H/\varepsilon\sigma A)^{1/4}" /> within 10⁻⁶ K, the heat identity on every sub-step (relative 10⁻¹²), and convergence of thermal energy closure as the step halves. The model is uncalibrated: no thermal-vacuum or flight temperature data has been used.</p>,
        },
        { id: "references", title: "References", body: <Refs keys={["Rickman2023", "KoppLean2011"]} /> },
        {
          id: "try", title: "Run it in CubeTwin",
          body: <TryIt links={[
            { href: "/platform", label: "3D platform, thermal view", note: "Turn on “Thermal view (L1 one-node)” and scrub through eclipse.", cta: "docs_thermal_platform" },
            { href: "/research/orientation-energy-autonomy", label: "Research Study 14", note: "The one-node thermal view beside the power model.", cta: "docs_thermal_lesson" },
          ]} />,
        },
      ]}
    />
  );
}
