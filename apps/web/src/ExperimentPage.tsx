// The flagship research experiment as its own page in the standalone app. The spacecraft view fills the
// first screen (the same composition as the Spacecraft Lab); the results follow below it.
import { MATURITY_STATEMENT } from "@cubetwin/core";
import { Flagship, REFERENCE_LESSON_HREF } from "@cubetwin/experience";
import "../../../packages/experience/src/flagship/experiment.css";
import { EARTH } from "./earth";
import PageShell from "./shell";

export default function ExperimentPage() {
  return (
    <PageShell path="/experiment/eclipse-survival" variant="auto" className="xp-page">
      <main id="main">
        <Flagship
          layout="workstation" preset={{ scenario: "nominal", orbits: 1 }} earth={EARTH}
          header={
            <header className="xp-title">
              <p className="ct-eyebrow">Experiment · <b>CT-REF-3U</b> · simulation</p>
              <h1 className="ct-h1">Eclipse Survival</h1>
              <p className="xp-sub">Spacecraft Energy Autonomy Research</p>
              <p className="xp-q">Will the spacecraft survive its next eclipse — and the next fifty?</p>
            </header>
          }
        />
        <footer className="xp-foot">
          <nav className="xp-related" aria-label="Related">
            <a href={REFERENCE_LESSON_HREF}>Research Study 14: why orientation determines energy autonomy</a>
            <a href="/keynote">Keynote</a>
            <a href="/platform">Spacecraft Lab</a>
          </nav>
          <p className="xp-maturity">{MATURITY_STATEMENT}</p>
        </footer>
      </main>
    </PageShell>
  );
}
