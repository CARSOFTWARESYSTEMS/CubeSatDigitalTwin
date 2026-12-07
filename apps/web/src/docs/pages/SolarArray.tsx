import type { RouteMeta } from "../../seo/routes";
import { engineFigures, num } from "../engine";
import { Article } from "../Layout";
import { Components, FailureModes, Facts, Figure, Interfaces, ModelCard, ModelEquations, Params, Refs, StatusPanel, Symbols, Table, Tex, TryIt } from "../ui";

const PANELS = ["solar-px", "solar-mx", "solar-py", "solar-my"];
const MODE_LABEL: Record<string, string> = { "sun-face": "Sun-face", "sun-edge": "Sun-edge", nadir: "Nadir", inertial: "Inertial", tumbling: "Tumbling (orientation average)" };

export default function SolarArray({ meta }: { meta: RouteMeta }) {
  const f = engineFigures();
  return (
    <Article
      meta={meta}
      eyebrow="Documentation · Electrical power · Solar array"
      h1="CubeSat solar array: body-mounted panels and the cosine law"
      model="solar.body-mounted.l1 v1.0.0"
      lead={<p>How much electrical power a CubeSat's body-mounted solar cells deliver depends on three things: the sunlight reaching each face, the angle between the face and the Sun, and the efficiency of the cells and the power converter. This page derives the model CubeTwin uses and shows its numbers for the CT-REF-3U reference spacecraft.</p>}
      status={<StatusPanel
        implemented={["Body-mounted array on the four long faces, per-face power from the cosine law", "Eclipse switching from the cylindrical-shadow model", "Orbit-average power for every attitude mode", "Face normals and cos θ overlay in the 3D platform"]}
        planned={["Cell temperature coefficient (L2)", "I–V curve and partial shading (L3)", "Albedo onto the cells", "Deployable arrays"]}
      />}
      facts={<Facts items={[
        ["Peak power, one face at normal incidence", `${num(f.faceNormalW)} W after conversion (engine)`],
        ["Active cell area", `${num(f.arrayCellAreaM2, 3)} m² on four faces; none on the end caps`],
        ["Solar irradiance used", `${f.irradiance} W/m² (Kopp & Lean 2011)`],
        ["Orbit-average bus power, sun-face", `${num(f.attitudeBusW.find((a) => a.mode === "sun-face")!.busW)} W at β = 0° (engine)`],
      ]} />}
      figure={<Figure image="faceNormals" priority />}
      sections={[
        {
          id: "definition", title: "Definition",
          body: <>
            <p>A <strong>body-mounted solar array</strong> is a set of photovoltaic cells bonded directly to the outer faces of the spacecraft structure, as opposed to deployable panels that unfold after launch. On a 3U CubeSat such as CT-REF-3U the cells cover the four long faces (about 100 × 340 mm each); the two end caps carry antennas and sensors instead.</p>
            <p>The <strong>incidence angle</strong> θ of a face is the angle between its outward normal and the direction to the Sun. A face with θ = 0° faces the Sun; a face with θ greater than 90° faces away and produces nothing.</p>
          </>,
        },
        {
          id: "purpose", title: "Engineering purpose",
          body: <p>The array is the spacecraft's only energy source in sunlight. It must cover the loads and recharge the battery before the next eclipse. Because body-mounted cells cannot be pointed independently, the whole spacecraft's <a href="/docs/attitude-control">attitude</a> decides how much power is available. That coupling between orientation and energy is the subject of the <a href="/research/orientation-energy-autonomy">CubeTwin Research Study on energy autonomy</a>.</p>,
        },
        {
          id: "hardware", title: "Hardware architecture and components",
          body: <>
            <p>Each long face carries one panel of eight cells (2 × 4) of 0.0022 m² each, about 0.018 m² of active area. The panel strings feed the maximum power point tracking (MPPT) input of the <a href="/docs/electrical-power-system">electrical power system board</a> through the harness.</p>
            <Components ids={[...PANELS, "harness"]} />
          </>,
        },
        {
          id: "principles", title: "Physical principles",
          body: <>
            <p>A multi-junction cell converts photons into electrical current (the photovoltaic effect). The power intercepted by a flat face is the irradiance times the face's <em>projected</em> area seen from the Sun, which is the face area times cos θ. The cell efficiency η<sub>cell</sub> gives the electrical output; the converter efficiency η<sub>conv</sub> (MPPT and regulation) gives the power that reaches the bus. The difference is heat in the converter.</p>
            <p>In eclipse the direct beam is zero, so every face produces zero regardless of its orientation.</p>
          </>,
        },
        {
          id: "model", title: "Mathematical model and units",
          body: <>
            <p>For each face <Tex tex="k" /> with outward unit normal <Tex tex="\hat n_k" /> (body normal rotated by the attitude matrix) and Sun unit vector <Tex tex="\hat s" />:</p>
            <Tex block tex="c_k = \max\left(0,\ \hat n_k \cdot \hat s\right) \qquad \theta_k = \arccos(\hat n_k\cdot\hat s)" />
            <ModelEquations id="solar.body-mounted.l1" />
            <Tex block tex="H_{conv} = P_{pv} - P_{bus}" />
            <p>In the statistical <em>tumbling</em> mode each face's direct-sun factor is <Tex tex="c_k = 1/4" /> (Cauchy's mean projected area of a convex body).</p>
            <Symbols rows={[
              ["S", "Solar irradiance at the spacecraft", "W/m²"],
              ["A_{cell,k}", "Active cell area of face k", "m²"],
              ["\\eta_{cell}", "Cell efficiency at reference temperature", "–"],
              ["\\eta_{conv}", "Array-to-bus conversion efficiency, including MPPT", "–"],
              ["\\text{shadow}", "1 in Earth's umbra, otherwise 0", "–"],
              ["P_{pv,k},\\ P_{pv}", "Photovoltaic output of face k and of the array", "W"],
              ["P_{bus}", "Power delivered to the bus", "W"],
              ["H_{conv}", "Heat dissipated in the converter", "W"],
            ]} />
            <p>With the reference values, one long face at normal incidence gives <Tex tex={`1361 \\times 0.018 \\times 0.28 \\times 0.90 \\approx ${num(f.faceNormalW)}\\ \\text{W}`} /> at the bus.</p>
          </>,
        },
        {
          id: "behaviour", title: "System behaviour and operating conditions",
          body: <>
            <p>Orbit-average bus power over one orbit of the reference mission (500 km, β = 0°), computed by the engine for each attitude mode:</p>
            <Table head={["Attitude mode", "Orbit-average bus power"]} rows={f.attitudeBusW.map((a) => [MODE_LABEL[a.mode] ?? a.mode, `${num(a.busW)} W`])} />
            <p>Sun-face pointing puts one face at normal incidence for the whole sunlit arc. Sun-edge pointing splits the Sun between two faces at 45°, so each gives cos 45° ≈ 0.71 of its peak and their sum is about 1.41 times one face. Nadir and inertial pointing let the incidence angles sweep through the orbit, and tumbling averages over all orientations.</p>
            <Params rows={[["solar.cellAreaPerLongFace", "Active cell area per long face"], ["solar.cellEfficiency", "Cell efficiency"], ["solar.conversionEfficiency", "Conversion efficiency"], ["environment.solarIrradiance", "Solar irradiance"], ["environment.scaleIrradianceWithDistance", "1/r² scaling with Sun distance"]]} />
          </>,
        },
        {
          id: "interfaces", title: "Interfaces and dependencies",
          body: <>
            <p>Inputs come from the <a href="/docs/orbit-and-eclipse">Sun and eclipse models</a> (Sun direction, irradiance, shadow) and the <a href="/docs/attitude-control">attitude model</a> (face normals). The output <Tex tex="P_{bus}" /> goes to the <a href="/docs/electrical-power-system">EPS balance</a>; the absorbed sunlight that is not converted feeds the <a href="/docs/thermal-control">thermal balance</a>.</p>
            <Interfaces ids={PANELS.slice(0, 1)} />
          </>,
        },
        {
          id: "failures", title: "Failure scenarios",
          body: <>
            <p>The component registry lists the failure modes below. They are catalogued for the Research Studies and for the planned fault-injection work; the L1 solar model does not inject them. See <a href="/docs/fault-scenarios">fault scenarios</a> for what is simulated today.</p>
            <FailureModes ids={PANELS.slice(0, 1)} />
          </>,
        },
        {
          id: "fidelity", title: "Model fidelity, assumptions and limitations",
          body: <>
            <p>L1 is a first-principles energy model for teaching and preliminary energy-balance studies. It is not an array-sizing tool for flight.</p>
            <ModelCard id="solar.body-mounted.l1" />
          </>,
        },
        {
          id: "evidence", title: "Verification and validation evidence",
          body: <>
            <p>The independent fixtures (generated by a script that imports neither implementation) check: a face normal to the Sun gives <Tex tex="S A \eta_{cell}" /> to relative 10⁻¹²; <Tex tex="P(\theta)/P(0) = \cos\theta" /> for 0–90° and zero beyond; zero in shadow; the orbit-average per attitude and β of 0°, 30° and 60° against a 2 × 10⁵-point quadrature to relative 10⁻⁶; and the tumbling average to relative 10⁻⁹. All pass in TypeScript and Python. There is no validation against a physical array. See <a href="/docs/verification-and-validation">verification and validation</a>.</p>
          </>,
        },
        { id: "references", title: "References", body: <Refs keys={["KoppLean2011", "SST-SoA"]} /> },
        {
          id: "try", title: "Run it in CubeTwin",
          body: <TryIt links={[
            { href: "/research/orientation-energy-autonomy", label: "Research Study: why orientation determines energy autonomy", note: "Incidence angle, face geometry and orbit averages, with an experiment and live checks.", cta: "docs_solar_lesson" },
            { href: "/platform", label: "3D platform", note: "Turn on “Face normals and cos θ” and change the attitude.", cta: "docs_solar_platform" },
            { href: "/keynote#3", label: "Keynote slide 3", note: "Physics, mathematics and data: the cosine law with live values.", cta: "docs_solar_keynote" },
          ]} />,
        },
      ]}
    />
  );
}
