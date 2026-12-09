import { MATURITY_STATEMENT } from "@cubetwin/core";
import { DOCS_PATH, ROUTES, type RouteMeta } from "../../seo/routes";
import { AVAILABLE_LESSONS, LESSONS } from "../../../../../packages/experience/src/learn/curriculum";
import { engineFigures, num } from "../engine";
import { Shell } from "../Layout";
import { Badge, Facts, Figure, Table } from "../ui";

const GROUPS: { title: string; paths: string[] }[] = [
  { title: "Spacecraft", paths: ["cubesat-architecture"] },
  { title: "Environment and subsystems", paths: ["orbit-and-eclipse", "solar-array", "battery", "electrical-power-system", "attitude-control", "thermal-control", "avionics-and-communications"] },
  { title: "Methods and evidence", paths: ["simulation-engine", "fault-scenarios", "verification-and-validation", "references"] },
];

export default function Hub({ meta }: { meta: RouteMeta }) {
  const f = engineFigures();
  const route = (slug: string) => ROUTES.find((r) => r.path === `${DOCS_PATH}/${slug}`)!;
  return (
    <Shell meta={meta}>
      <article className="dx-article">
        <header className="dx-head">
          <p className="dx-eyebrow">Documentation</p>
          <h1>CubeSat digital twin documentation</h1>
          <div className="dx-lead">
            <p><strong>CubeTwin</strong> is an interactive spacecraft engineering and research platform built around a physics-based simulation of a 3U CubeSat, the fictional CT-REF-3U reference spacecraft. These pages document its architecture, each subsystem, the mathematical models and their units, the simulation engine, and the evidence behind every result, including what is not yet modelled or validated.</p>
          </div>
        </header>
        <Facts items={[
          ["Reference spacecraft", `3U CubeSat, ${f.componentCount} components in ${f.subsystemCount} subsystems`],
          ["Reference orbit", `${num(f.altitudeKm, 0)} km circular, period ${num(f.periodMin, 2)} min, eclipse up to ${num(f.eclipseMinBeta0, 1)} min`],
          ["Scientific models", `${f.modelCount} L1 models, all verified (G2), none validated`],
          ["Maturity", "M2, integrated simulation; no physical spacecraft connected"],
        ]} />
        {GROUPS.map((g) => (
          <section data-analytics-section="hub-section-1" key={g.title} className="dx-hub-group" aria-labelledby={`hub-${g.title.replace(/\W+/g, "-")}`}>
            <h2 id={`hub-${g.title.replace(/\W+/g, "-")}`}>{g.title}</h2>
            <ul className="dx-cards">
              {g.paths.map((slug) => { const r = route(slug); return (
                <li key={slug}><a href={r.path}><strong>{r.label}</strong><span>{r.description}</span></a></li>
              ); })}
            </ul>
          </section>
        ))}
        <section data-analytics-section="hub-section-2" className="dx-hub-group" aria-labelledby="hub-status">
          <h2 id="hub-status">Capability status</h2>
          <Table head={["Capability", "Status", "Release"]} rows={[
            ["Orbit, Sun, eclipse, attitude, solar, battery, EPS and thermal models (L1)", <Badge kind="implemented" />, "R1"],
            ["3D CT-REF-3U model with exploded, x-ray, assembly, power-flow, face-normal and thermal views", <Badge kind="implemented" />, "R1"],
            ["Keynote, reference Research Study and eclipse-survival engineering experiment", <Badge kind="implemented" />, "R1"],
            [`Research Framework: ${AVAILABLE_LESSONS.length} of ${LESSONS.length} Research Studies available, with study-level models (equivalent-circuit battery, numerical propagation, thermal networks, attitude dynamics)`, <Badge kind="implemented" />, "Studies"],
            ["Synthetic telemetry and SOC estimation (method demonstration)", <Badge kind="experimental" />, "R1"],
            ["Battery heater coupling (off in the reference mission)", <Badge kind="experimental" />, "R1"],
            ["Equivalent-circuit battery and numerical orbit in the L1 engine; lab packages in clean environments", <Badge kind="planned" />, "R2"],
            ["Thermal network and attitude dynamics in the L1 engine; link budget and ground-station visibility", <Badge kind="planned" />, "R3"],
            ["Telemetry ingestion, calibration and a physical laboratory demonstrator", <Badge kind="planned" />, "R4"],
            ["Sweeps, sensitivity, Monte Carlo and fault injection", <Badge kind="planned" />, "R5"],
          ]} />
          <p className="dx-note">{MATURITY_STATEMENT}</p>
        </section>
        <section data-analytics-section="hub-section-3" className="dx-hub-group" aria-labelledby="hub-tools">
          <h2 id="hub-tools">Interactive tools</h2>
          <ul className="dx-cards">
            {["/research", "/platform", "/hardware", "/keynote", "/research/orientation-energy-autonomy", "/experiment/eclipse-survival"].map((p) => { const r = ROUTES.find((x) => x.path === p)!; return (
              <li key={p}><a href={p} data-cta={`docs_hub_${r.label.split(/[:\s]/)[0]!.toLowerCase()}`}><strong>{r.label}</strong><span>{r.description}</span></a></li>
            ); })}
          </ul>
          <Figure image="subsystems" />
        </section>
      </article>
    </Shell>
  );
}
