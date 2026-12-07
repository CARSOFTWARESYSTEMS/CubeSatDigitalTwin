import type { RouteMeta } from "../../seo/routes";
import { engineFigures, num } from "../engine";
import { Article } from "../Layout";
import { Components, FailureModes, Facts, Figure, Interfaces, ModelCard, Params, StatusPanel, Symbols, Table, Tex, TryIt } from "../ui";

const ADCS = ["adcs-reaction-wheels", "adcs-magnetorquers", "adcs-sun-sensors"];

export default function Attitude({ meta }: { meta: RouteMeta }) {
  const f = engineFigures();
  const bus = (m: string) => num(f.attitudeBusW.find((a) => a.mode === m)!.busW);
  const best = f.attitudeBusW.reduce((a, b) => (b.busW > a.busW ? b : a));
  const ratio = f.attitudeBusW.find((a) => a.mode === best.mode)!.busW / f.attitudeBusW.find((a) => a.mode === "nadir")!.busW;
  return (
    <Article
      meta={meta}
      eyebrow="Documentation · Attitude determination and control"
      h1="CubeSat attitude determination and control (ADCS) and attitude modes"
      model="attitude.kinematic.l1 v1.0.0"
      lead={<p>Attitude is the orientation of the spacecraft in space. It decides which faces see the Sun, where the antenna and payload point, and how much heat the body absorbs. CubeTwin's L1 model prescribes the attitude by operating mode; the ADCS hardware is represented in 3D, and attitude dynamics are planned.</p>}
      status={<StatusPanel
        implemented={["Five kinematic attitude modes: sun-face, sun-edge, nadir, inertial, tumbling", "One attitude quaternion per sample, shared by power, thermal and rendering", "Safe-mode attitude switch from the EPS mode logic", "ADCS hardware in the 3D model and component registry"]}
        experimental={["Tumbling as a statistical orientation average (Cauchy), not a rigid-body rotation; the renderer's rotation is illustrative"]}
        planned={["Rigid-body attitude dynamics, quaternion kinematics with torques (R3)", "Reaction-wheel momentum and saturation, magnetorquer control", "Sensor models and attitude estimation"]}
      />}
      facts={<Facts items={[
        ["Attitude modes", "sun-face, sun-edge, nadir, inertial, tumbling"],
        ["Highest orbit-average power", `${best.mode}, ${num(best.busW)} W at β = 0° (engine)`],
        ["Sun-face / nadir pointing", `${bus("sun-face")} W / ${bus("nadir")} W orbit average at β = 0° (engine)`],
        ["Actuators and sensors", "three reaction wheels, two magnetorquer rods and an air-core coil, sun sensors on each long face"],
      ]} />}
      figure={<Figure image="faceNormals" priority />}
      sections={[
        {
          id: "definition", title: "Definition",
          body: <>
            <p>The <strong>attitude determination and control system (ADCS)</strong> measures the spacecraft's orientation with sensors and changes it with actuators. <strong>Attitude</strong> is described by a rotation from the body frame to an inertial frame, stored as a rotation matrix <Tex tex="R" /> or a unit quaternion.</p>
            <p>CubeTwin's body frame: origin at the geometric centre, <Tex tex="+Z" /> along the 340.5 mm long axis towards the UHF antenna end cap, <Tex tex="+X" /> and <Tex tex="+Y" /> the outward normals of two adjacent long faces, right-handed.</p>
          </>,
        },
        {
          id: "purpose", title: "Engineering purpose",
          body: <p>On a CubeSat with body-mounted cells the ADCS is also part of the power system: in the reference orbit the best Sun-pointing mode delivers {num(ratio, 1)} times the orbit-average power of nadir pointing (engine). The attitude chosen for science or communication therefore has a power cost that the energy budget must carry. In safe mode the spacecraft switches to a sun-safe attitude.</p>,
        },
        {
          id: "hardware", title: "Hardware architecture and components",
          body: <Components ids={ADCS} />,
        },
        {
          id: "principles", title: "Physical principles",
          body: <p>Reaction wheels exchange angular momentum with the body (conservation of angular momentum). Magnetorquers produce a magnetic dipole <Tex tex="\mathbf m" /> that experiences a torque <Tex tex="\boldsymbol\tau = \mathbf m \times \mathbf B" /> in Earth's field; they detumble the spacecraft and unload the wheels. Sun-sensor photodiodes give a current proportional to the cosine of the incidence angle. For a convex body in a uniformly random orientation, the mean projected area seen from any direction is a quarter of its total surface area (Cauchy's surface-area formula); CubeTwin uses this for the tumbling mode.</p>,
        },
        {
          id: "model", title: "Mathematical model and units",
          body: <>
            <p>The rotation matrix has the body axes as columns, <Tex tex="R_{b\to i} = [\hat x\ \hat y\ \hat z]" />, with <Tex tex="\operatorname{perp}(\mathbf a, \mathbf h) = \operatorname{unit}(\mathbf h - (\mathbf h\cdot\mathbf a)\,\mathbf a)" />:</p>
            <Table head={["Mode", "+X axis", "+Z axis", "+Y axis"]} rows={[
              ["sun-face", <Tex tex="\hat s" />, <Tex tex="\operatorname{perp}(\hat s, \hat h)" />, <Tex tex="\hat z\times\hat x" />],
              ["sun-edge", <Tex tex="(\hat s - \mathbf b)/\sqrt2,\ \mathbf b = \hat z\times\hat s" />, <Tex tex="\operatorname{perp}(\hat s, \hat h)" />, <Tex tex="(\hat s + \mathbf b)/\sqrt2" />],
              ["nadir", <Tex tex="-\hat r" />, <Tex tex="\operatorname{perp}(\hat x, \mathbf v)" />, <Tex tex="\hat z\times\hat x\ (=\hat h)" />],
              ["inertial", "[1, 0, 0]", "[0, 0, 1]", "[0, 1, 0]"],
              ["tumbling", "statistical", "statistical", "statistical"],
            ]} />
            <Tex block tex="\overline{A_{proj}} = \frac{A_{tot}}{4}\quad\Rightarrow\quad c_k = \tfrac14 \text{ for every face (tumbling)}" />
            <p>In sun-face and sun-edge modes the roll about the Sun line puts the long axis as close to the orbit normal as possible; in nadir mode the long axis follows the velocity. When the Sun is within 10⁻⁶ rad of the orbit normal, a fallback axis is used.</p>
            <Symbols rows={[
              ["R_{b\\to i}", "Rotation from body frame to inertial frame", "–"],
              ["\\hat s,\\ \\hat h,\\ \\hat r,\\ \\mathbf v", "Sun direction, orbit normal, radial direction, velocity", "–, –, –, m/s"],
              ["A_{tot},\\ \\overline{A_{proj}}", "Total surface area; mean projected area", "m²"],
              ["c_k", "Direct-sun factor of face k", "–"],
            ]} />
          </>,
        },
        {
          id: "behaviour", title: "System behaviour and operating conditions",
          body: <>
            <p>Slews between modes are instantaneous: the attitude switches when the EPS enters or leaves safe mode. Orbit-average bus power at β = 0° (engine): sun-face {bus("sun-face")} W, sun-edge {bus("sun-edge")} W, nadir {bus("nadir")} W, inertial {bus("inertial")} W, tumbling {bus("tumbling")} W.</p>
            <Params rows={[["operations.attitude", "Attitude"], ["operations.safeAttitude", "Safe-mode attitude"], ["loads.adcsPointing", "ADCS power, pointing"], ["loads.adcsSafe", "ADCS power, safe mode"]]} />
          </>,
        },
        {
          id: "interfaces", title: "Interfaces and dependencies",
          body: <>
            <p>Inputs: position and velocity from the <a href="/docs/orbit-and-eclipse">orbit</a>, the Sun direction, and the mode from the <a href="/docs/electrical-power-system">EPS</a>. Output: one attitude quaternion per sample, used by the <a href="/docs/solar-array">solar array</a>, the <a href="/docs/thermal-control">thermal model</a> and the 3D renderer (which computes no attitude of its own).</p>
            <Interfaces ids={ADCS} />
          </>,
        },
        {
          id: "failures", title: "Failure scenarios",
          body: <>
            <p>The kinematic model has no pointing error, slew time or wheel saturation, so ADCS faults are catalogued but not simulated. A tumbling spacecraft (for example after deployment or a control failure) can be studied as the statistical tumbling mode.</p>
            <FailureModes ids={ADCS} />
          </>,
        },
        { id: "fidelity", title: "Model fidelity, assumptions and limitations", body: <ModelCard id="attitude.kinematic.l1" /> },
        {
          id: "evidence", title: "Verification and validation evidence",
          body: <p>Tests check <Tex tex="R^\mathsf{T}R = I" /> and <Tex tex="\det R = +1" /> to 10⁻¹², each mode's axis definitions, <Tex tex="\hat x\cdot\hat s = \hat y\cdot\hat s = 1/\sqrt2" /> in sun-edge, and a Monte Carlo over 10⁶ seeded random orientations giving <Tex tex="A_{tot}/4" /> within three standard errors. No attitude telemetry has been used.</p>,
        },
        { id: "references", title: "References", body: <p>The attitude modes and Cauchy's formula are derived in the specification and verified numerically; no external value is used. Attitude dynamics (R3) will need a verified attitude-control reference before work starts.</p> },
        {
          id: "try", title: "Run it in CubeTwin",
          body: <TryIt links={[
            { href: "/research/orientation-energy-autonomy", label: "Research Study: orientation and energy autonomy", note: "Compare attitudes over one orbit and sweep β.", cta: "docs_adcs_lesson" },
            { href: "/platform", label: "3D platform", note: "Change the attitude and watch the face normals and power.", cta: "docs_adcs_platform" },
          ]} />,
        },
      ]}
    />
  );
}
