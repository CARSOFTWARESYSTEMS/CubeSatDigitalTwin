// Static summaries of the interactive pages, published inside <noscript> in each page's HTML:
// what a visitor without JavaScript sees, and what crawlers that do not run JavaScript can read.
// Every line is drawn from the same sources the apps use (slide titles, study stages, component
// registry, engine metrics); nothing here describes a feature the page does not have.
import type { ReactElement } from "react";
import { COMPONENTS, HARDWARE, REFERENCE_SCENARIOS } from "@cubetwin/core";
import { SLIDES } from "../../../../../packages/experience/src/keynote/content";
import { CHAPTERS as TALK } from "../../../../../packages/experience/src/presentation/slides";
import { ACTS as FILM, CHAPTERS as FILM_CHAPTERS } from "../../../../../packages/experience/src/concept/manifest";
import { routeMeta } from "../../seo/routes";
import { COMPANY, DIGITAL_ENGINEERING, PERSON } from "../../seo/site";
import { engineFigures, num } from "../engine";
import { Shell } from "../Layout";
import { chapterOf, lessonBySlug, lessonHref, moduleLabel, RESEARCH_HREF, studyLabel } from "../../../../../packages/experience/src/learn/curriculum";
import { LESSONS as GUIDE_LESSONS, STAGES as GUIDE_STAGES, lessonsOf as guideLessonsOf } from "../../../../../packages/experience/src/battery-guide/curriculum";

/** Who made the Presentation and the film, and what their subject is: the words of slide 1 and the shared definition. */
const SUBJECT = `${DIGITAL_ENGINEERING.definition} By ${PERSON.name}, ${PERSON.jobTitle}, ${COMPANY.name}.`;
const NEEDS = "This interactive page needs JavaScript; its 3D views also need WebGL.";

function Summary({ path, h1, intro, items, related }: { path: string; h1: string; intro: string; items: string[]; related: [string, string][] }) {
  const meta = routeMeta(path)!;
  return (
    <Shell meta={meta} crumbs={false}>
      <article className="dx-article">
        <header className="dx-head">
          <p className="dx-eyebrow">CubeTwin · {meta.label}</p>
          <h1>{h1}</h1>
          <div className="dx-lead"><p>{intro}</p><p className="dx-note">{NEEDS}</p></div>
        </header>
        <div className="dx-prose dx-prose-wide">
          <h2>On this page</h2>
          <ul>{items.map((x) => <li key={x}>{x}</li>)}</ul>
          <h2>Read more</h2>
          <ul>{related.map(([href, label]) => <li key={href}><a href={href}>{label}</a></li>)}</ul>
        </div>
      </article>
    </Shell>
  );
}

export function PlatformSummary() {
  const nominal = engineFigures().scenarios.find((s) => s.id === "nominal")!.metrics;
  return <Summary path="/platform" h1="CubeTwin platform: the CT-REF-3U CubeSat in 3D"
    intro={`An interactive 3D view of the CT-REF-3U reference 3U CubeSat, driven by the CubeTwin engine. In the nominal scenario the engine computes an orbit-average bus power of ${num(nominal.meanBusW)} W and a mean load of ${num(nominal.meanServedW)} W, with the battery between ${num(nominal.minSoc * 100, 1)} % and ${num(nominal.maxSoc * 100, 1)} % state of charge over 24 hours. Simulated data; not flight software.`}
    items={[
      `Scenarios: ${REFERENCE_SCENARIOS.map((s) => s.name).join(", ")}; attitude modes sun-face, sun-edge, nadir, inertial and tumbling`,
      "Close-up and orbit views; hero, top, side and front cameras; full screen",
      "Exploded and x-ray views and a 16-step guided assembly",
      "Power flow, face normals with cos θ, and a one-node thermal view",
      "Mission time playback and scrubbing over the stored trajectory",
      "Run summary: orbit-average bus power, load served, balance per orbit, SOC range, safe-mode entries, curtailed and unmet energy, energy closure residual",
      `Inspector for ${COMPONENTS.length} components: ${COMPONENTS.map((c) => c.name).join(", ")}`,
    ]}
    related={[["/docs/cubesat-architecture", "CubeSat architecture"], ["/docs/electrical-power-system", "Electrical power system"], ["/docs/simulation-engine", "Simulation engine"], ["/docs", "All documentation"]]} />;
}

export function KeynoteSummary() {
  return <Summary path="/keynote" h1="Can we understand a spacecraft without touching it?"
    intro="A ten-chapter interactive keynote on orbit, sunlight, eclipse and the energy balance of a CubeSat, told in short sub-slides with at most three points on screen. Every number is computed live by the CubeTwin engine."
    items={[
      ...SLIDES.map((s, i) => `Chapter ${i + 1}: ${s.title}`),
      "Keyboard, click and touch navigation, deep links to any chapter and sub-slide, captions, transcript, optional narration, Scientific Details and a presenter view with speaker notes",
    ]}
    related={[["/docs/orbit-and-eclipse", "Orbit and eclipse"], ["/docs/solar-array", "Solar array"], ["/docs/verification-and-validation", "Verification and validation"], [RESEARCH_HREF, "Research"]]} />;
}

export function PresentationSummary() {
  return <Summary path="/presentation" h1="Satellite Digital Engineering: From First Principles to Orbit"
    intro={`A 49-slide presentation on how a CubeSat is engineered, in 15 chapters. Sixteen animated 3D scenes show the CT-REF-3U reference spacecraft; orbit, sunlight, attitude, power, temperature and the computer's schedule come from the CubeTwin simulation engine. Each scene states what is computed and what is only an illustration. Simulated data; no physical spacecraft is connected and nothing is experimentally validated. ${SUBJECT}`}
    items={[
      ...TALK.map((c) => `Chapter ${c.n}: ${c.title}`),
      "Keyboard, click and touch navigation, a link to every slide, presenter notes, scientific details and full screen",
    ]}
    related={[["/keynote", "Keynote"], ["/hardware", "Hardware Explorer"], ["/docs/verification-and-validation", "Verification and validation"], [RESEARCH_HREF, "Research"]]} />;
}

export function ConceptDesignSummary() {
  return <Summary path="/concept-design" h1="Satellite Digital Engineering: From an Idea on Earth to a Mission in Space"
    intro={`A narrated 3D film in 49 scenes. A flood on Earth asks for a view from above; the film follows the idea through requirements, a digital spacecraft, hardware, tests, launch and a day in orbit, to a fault that engineers find by comparing telemetry with a model. The spacecraft is CT-REF-3U, a reference design: every number comes from the CubeTwin simulation, no physical spacecraft is connected and nothing is experimentally validated. ${SUBJECT}`}
    items={[
      ...FILM.map((a) => `Act ${a.n}: ${a.title}. ${a.question} Scenes ${a.from} to ${a.to}: ${FILM_CHAPTERS.filter((c) => c.from >= a.from && c.to <= a.to).map((c) => c.title).join(", ")}`),
      "Watch it as a film with narration and captions, or present it scene by scene; pause and turn the 3D view in either",
      "Presenter notes, scientific details with equations, assumptions and limits, references and a link to every scene",
    ]}
    related={[["/presentation", "Presentation"], ["/keynote", "Keynote"], ["/hardware", "Hardware Explorer"], ["/docs/verification-and-validation", "Verification and validation"]]} />;
}

export function LessonSummary() {
  return <Summary path="/research/orientation-energy-autonomy" h1="Why does spacecraft orientation determine energy autonomy?"
    intro="Research Study 14 on incidence angle, face geometry and orbit averages: why a CubeSat's attitude decides its energy budget, from the first question to equations, code, an experiment and numerical verification."
    items={[
      "Eight stages: Wonder, Observe, Understand, Derive, Implement, Experiment, Validate, Research",
      "Concept, Engineering and Research levels",
      "Attitude and β-angle controls with bus power over one orbit, face normals and a one-node thermal view",
      "TypeScript and Python code from the engine, live numerical checks, and open research questions",
    ]}
    related={[["/docs/solar-array", "Solar array model"], ["/docs/attitude-control", "Attitude modes"], ["/experiment/eclipse-survival", "Eclipse-survival experiment"], [RESEARCH_HREF, "All Research Studies"]]} />;
}

export function ExperimentSummary() {
  return <Summary path="/experiment/eclipse-survival" h1="Eclipse Survival"
    intro="Spacecraft energy autonomy research. Will the spacecraft survive its next eclipse — and the next fifty? Surviving one eclipse is a question about the battery. Surviving fifty is a question about the energy budget. Run one orbit, then fifty, then two weeks, and compare attitudes and operating plans; every number is computed by the engine for the settings you choose."
    items={[
      "Durations from one orbit to 14 days",
      "Attitude and scenario comparison, battery state of health and operating plan",
      ...REFERENCE_SCENARIOS.map((s) => `${s.name}: ${s.question}`),
      "Battery state of charge, safe mode, mode timeline, per-face power and an orbit view",
      "CSV and JSON export of every engine sample; validated JSON import",
    ]}
    related={[["/docs/battery", "Battery model"], ["/docs/fault-scenarios", "Fault scenarios and safe mode"], ["/docs/electrical-power-system", "Electrical power system"], ["/research/orientation-energy-autonomy", "Research Study 14"]]} />;
}

export function HardwareSummary() {
  const parts = HARDWARE.records.filter((r) => r.level >= 3 && !r.id.startsWith("phen:")).length;
  return <Summary path="/hardware" h1="CubeTwin Hardware Explorer: CT-REF-3U part by part"
    intro={`An interactive 3D model of the CT-REF-3U educational reference design (hardware revision HW-A), generated from its hardware registry: ${parts} modelled parts and construction features and ${HARDWARE.interfaces.length} interfaces. Not flight hardware; values are labelled cited, derived, estimate or assumption.`}
    items={[
      "Physical and functional hierarchy with search; selection synchronised between the tree, the 3D model and the inspector",
      "Exploded view, part lift, cutaway, x-ray, internals, isolate, ground configuration and a guided assembly sequence",
      "Component Engineering Inspector: overview, hardware, internal construction, specifications, interfaces, schematic, physics, mathematics, behaviour, firmware, telemetry, faults, source, verification and references",
    ]}
    related={[["/docs/cubesat-architecture", "CubeSat architecture"], ["/docs/electrical-power-system", "Electrical power system"], ["/platform", "Platform"]]} />;
}

export function BatteryTwinSummary() {
  return <Summary path="/subsystems/battery" h1="CubeTwin Battery Digital Twin: the CT-REF-3U battery pack"
    intro="The first Digital Twin subsystem of CubeTwin: the existing battery pack of the CT-REF-3U reference design (two 18650-format cells in series and their battery management electronics) operated by a numerically verified circuit and BMS model. Simulated data; no physical battery is connected and nothing is experimentally validated."
    items={[
      "Hardware: the pack's registry geometry, hierarchy and Engineering Inspector, with each component's simulated operating state",
      "Operate: constant-current discharge, CC/CV charge and pulse-load experiments on one pack, with per-cell voltage and state of charge, BMS state, events, an exact energy ledger and CSV/JSON export",
      "The corrected pack circuit (documented, inferred and unspecified connections); current is drawn only on conducting branches",
      "Virtual laboratory bench: one to four complete packs in parallel (P1 the spacecraft pack, P2–P4 further instances of the same design, not approved wiring), with unequal current sharing, per-pack protection and isolation, aggregate and per-pack energy ledgers, and network residuals",
      "PyBaMM reference-cell experiments (equivalent circuit, single particle, single particle with electrolyte, Doyle–Fuller–Newman) from a local research service, clearly marked as a published reference cell",
    ]}
    related={[["/hardware", "Hardware Explorer"], ["/docs/battery", "Battery model"], ["/experiment/eclipse-survival", "Eclipse Survival"]]} />;
}

export function BatteryGuideSummary() {
  return <Summary path="/subsystems/battery/build" h1="How to build a Battery Digital Twin for a satellite"
    intro={`The interactive engineering guide of the CubeTwin Battery Digital Twin: ${GUIDE_LESSONS.length} lessons in ${GUIDE_STAGES.length} stages, from the cells of the CT-REF-3U battery pack to a working digital twin. Every lesson explains the hardware, the physical principle, the equations and the real implementation, and runs an experiment with the same engine as the twin. Simulated data; no physical battery is connected and nothing is experimentally validated.`}
    items={GUIDE_STAGES.map((st) => `Stage ${st.n}, ${st.title}: ${st.question} (${guideLessonsOf(st.id).map((l) => l.title).join("; ")})`)}
    related={[["/subsystems/battery", "Battery Digital Twin"], ["/hardware", "Hardware Explorer"], ["/docs/battery", "Battery model"]]} />;
}

export const APP_SUMMARIES: Record<string, () => ReactElement> = {
  "/subsystems/battery": BatteryTwinSummary,
  "/subsystems/battery/build": BatteryGuideSummary,
  "/platform": PlatformSummary,
  "/hardware": HardwareSummary,
  "/keynote": KeynoteSummary,
  "/presentation": PresentationSummary,
  "/concept-design": ConceptDesignSummary,
  "/research/orientation-energy-autonomy": LessonSummary,
  "/experiment/eclipse-survival": ExperimentSummary,
};

/** No-JavaScript summary of any available Research Study, from the Research Framework registry. */
export function LessonNoscript({ slug }: { slug: string }) {
  const l = lessonBySlug(slug)!;
  const ch = chapterOf(l);
  return <Summary path={lessonHref(l)} h1={l.question}
    intro={`${studyLabel(l)} of the CubeTwin Research Framework, ${moduleLabel(ch.n)} (${ch.title}): ${l.title}. An interactive, simulation-based study in eight stages (research question, observation, scientific fundamentals, governing equations, computational implementation, engineering experiment, verification, open questions) at three depth levels, computed by the verified CT-REF-3U engine. Simulated data; numerically verified, not experimentally validated; internal maturity M2.`}
    items={[`${moduleLabel(ch.n)}: ${ch.promise}`, "A self-assessment, model fidelity and limitations (credibility cards), reproducibility and scientific references", ...(l.prerequisites.length ? [`Builds on Research Studies ${l.prerequisites.join(", ")}`] : [])]}
    related={[[RESEARCH_HREF, "All Research Studies"], ["/docs", "Documentation"], ["/platform", "Spacecraft platform"]]} />;
}
