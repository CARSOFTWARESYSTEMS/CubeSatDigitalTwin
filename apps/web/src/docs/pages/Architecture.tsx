import { COMPONENTS, type ComponentSpec } from "@cubetwin/core";
import type { RouteMeta } from "../../seo/routes";
import { engineFigures } from "../engine";
import { Article } from "../Layout";
import { Facts, Figure, Params, Refs, StatusPanel, subsystemName, Table, TryIt } from "../ui";

const ORDER: ComponentSpec["subsystem"][] = ["structure", "power", "avionics", "adcs", "comms", "thermal", "payload"];
const LINKS: Partial<Record<ComponentSpec["subsystem"], string>> = {
  power: "/docs/electrical-power-system", avionics: "/docs/avionics-and-communications", adcs: "/docs/attitude-control",
  comms: "/docs/avionics-and-communications", thermal: "/docs/thermal-control", payload: "/docs/avionics-and-communications",
};

export default function Architecture({ meta }: { meta: RouteMeta }) {
  const f = engineFigures();
  const groups = ORDER.map((s) => ({ s, items: COMPONENTS.filter((c) => c.subsystem === s) })).filter((g) => g.items.length);
  const assembly = [...COMPONENTS].sort((a, b) => a.assemblyStep - b.assemblyStep);
  return (
    <Article
      meta={meta}
      eyebrow="Documentation · Spacecraft architecture"
      h1="3U CubeSat architecture: the CT-REF-3U reference spacecraft"
      lead={<p>CT-REF-3U is CubeTwin's fictional reference spacecraft: a 3U CubeSat in a 500 km orbit whose mission is to study energy autonomy and spacecraft health. This page lists its subsystems and every component in the engineering graph that links the 3D model, the parameter file, the simulated telemetry and the lessons.</p>}
      status={<StatusPanel
        implemented={[`${f.componentCount} components in ${f.subsystemCount} subsystems, each with purpose, principles, interfaces and failure modes`, "Procedural 3D model: assembled, exploded, x-ray and 16-step guided assembly", "Stable component IDs shared by the 3D model, parameters, telemetry and Research Studies"]}
        planned={["Visual subsystem builder and configurator with mass and power budgets (R3)", "Component mass roll-up and inertia from the parts (R3)", "Optional glTF export once implemented and tested"]}
      />}
      facts={<Facts items={[
        ["Form factor", "3U CubeSat, 100 × 100 × 340.5 mm (CubeSat Design Specification Rev. 14.1)"],
        ["Mass allocation", "4 kg (CDS Rev. 14.1 gives 6.00 kg as the typical 3U maximum)"],
        ["Subsystems", "structure, electrical power, avionics, attitude determination and control, communications, thermal control, payload"],
        ["Fidelity", "engineering-informed educational geometry, not a manufacturer's drawing"],
      ]} />}
      figure={<Figure image="exploded" priority />}
      sections={[
        {
          id: "definition", title: "Definition",
          body: <>
            <p>A <strong>CubeSat</strong> is a small satellite built from standard 10 × 10 cm units (U) that fits a standard deployer; a <strong>3U CubeSat</strong> is three units long. Its <strong>architecture</strong> is the set of subsystems, the components that implement them and the interfaces between them: mechanical, power, data, thermal and radio frequency (RF).</p>
            <p>A <strong>digital twin</strong> of a spacecraft needs that architecture as data, so that every part of the 3D model can be traced to its parameters, its models and its telemetry. CubeTwin keeps it as a component registry with stable identifiers. CubeTwin is at internal maturity M2 (integrated simulation): CT-REF-3U is fictional and no physical spacecraft is connected.</p>
          </>,
        },
        {
          id: "purpose", title: "Engineering purpose",
          body: <p>CT-REF-3U is designed for teaching and research on energy autonomy: body-mounted cells make power depend on attitude, a small battery makes eclipses matter, and a health-monitoring payload gives the mission a reason to watch its own state. Every value is an educational assumption, a derived value or a cited typical value with its source in the parameter file.</p>,
        },
        {
          id: "hardware", title: "Hardware architecture and components",
          body: <>
            <p>Components by subsystem, from the engineering graph (<code>packages/core/src/components.ts</code>):</p>
            {groups.map((g) => (
              <div key={g.s}>
                <h3>{subsystemName(g.s)}{LINKS[g.s] && <> · <a href={LINKS[g.s]}>details</a></>}</h3>
                <Table head={["Component", "Purpose", "Envelope (mm)"]} rows={g.items.map((c) => [<>{c.name} <code>{c.id}</code></>, c.purpose, c.envelopeMm.join(" × ")])} />
              </div>
            ))}
            <Figure image="subsystems" />
          </>,
        },
        {
          id: "principles", title: "Physical principles",
          body: <p>The structure carries launch loads through four rails that slide in the deployer (CubeSat Design Specification). The board stack is joined by standoffs; the solar panels are fastened to the frame. The body frame used by every model: origin at the geometric centre, +Z along the long axis towards the UHF antenna end cap, +X and +Y the outward normals of two adjacent long faces.</p>,
        },
        {
          id: "model", title: "Mathematical model and units",
          body: <>
            <p>The spacecraft is a box of 0.1 × 0.1 × 0.3405 m with six faces; the four long faces carry cells and the two end caps none. Face areas, normals and cell areas feed the <a href="/docs/solar-array">solar</a> and <a href="/docs/thermal-control">thermal</a> models. Mass and heat capacity are single values in L1.</p>
            <Params rows={[["structure.dimensions", "Envelope X × Y × Z"], ["structure.mass", "Mass allocation"], ["solar.cellAreaPerLongFace", "Cell area per long face"], ["thermal.heatCapacity", "Heat capacity"]]} />
          </>,
        },
        {
          id: "behaviour", title: "System behaviour and guided assembly",
          body: <>
            <p>The platform's guided assembly builds the spacecraft in the order below; each step adds the parts of that step.</p>
            <Table head={["Step", "Component", "Subsystem"]} rows={assembly.map((c) => [String(c.assemblyStep), c.name, subsystemName(c.subsystem)])} />
          </>,
        },
        {
          id: "interfaces", title: "Interfaces and dependencies",
          body: <Table head={["From", "Kind", "Interface", "To"]} rows={COMPONENTS.flatMap((c) => c.interfaces.map((i) => [c.name, i.kind.toUpperCase(), i.label, COMPONENTS.find((x) => x.id === i.to)?.name ?? i.to]))} />,
        },
        {
          id: "failures", title: "Failure scenarios",
          body: <><p>Catalogued failure modes for every component. They support the Research Studies and the planned fault-injection work; what the engine simulates today is on the <a href="/docs/fault-scenarios">fault scenarios</a> page.</p>
            <Table head={["Component", "Failure modes"]} rows={COMPONENTS.map((c) => [c.name, c.failureModes.join("; ")])} /></>,
        },
        {
          id: "fidelity", title: "Model fidelity, assumptions and limitations",
          body: <ul>
            <li>Geometry is procedural and parametric at premium visual quality; dimensions are engineering-informed educational values, not a manufacturer's design.</li>
            <li>Mass is an allocation, not a roll-up of component masses; inertia is not used by the L1 models (attitude is kinematic).</li>
            <li>The harness is a representative routing; conductor losses are lumped into the array conversion efficiency.</li>
            <li>Nothing here implies affiliation with or endorsement by any space agency or company.</li>
          </ul>,
        },
        {
          id: "evidence", title: "Verification and validation evidence",
          body: <p>The parameter file is validated against a versioned JSON Schema (2020-12): structural, unit and provenance violations and 21 out-of-range values are rejected in both the schema and the loader. The registry versions of the models must equal their specifications' front matter (tested). The geometry has no physical counterpart to validate against.</p>,
        },
        { id: "references", title: "References", body: <Refs keys={["CDS 14.1", "SST-SoA", "NASA SE Handbook"]} /> },
        {
          id: "try", title: "Run it in CubeTwin",
          body: <TryIt links={[
            { href: "/platform", label: "3D platform", note: "Exploded and x-ray views, guided assembly, and the inspector for every component.", cta: "docs_arch_platform" },
            { href: "/keynote#4", label: "Keynote slide 4", note: "Inside a CubeSat.", cta: "docs_arch_keynote" },
            { href: "/keynote#5", label: "Keynote slide 5", note: "How do we build it? The engineering life cycle.", cta: "docs_arch_keynote5" },
          ]} />,
        },
      ]}
    />
  );
}
