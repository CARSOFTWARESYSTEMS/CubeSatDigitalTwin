// The flagship research experiment as its own page in the standalone app.
import { MATURITY_STATEMENT } from "@cubetwin/core";
import { Flagship, REFERENCE_LESSON_HREF } from "@cubetwin/experience";
import { EARTH } from "./earth";
import PageShell from "./shell";

export default function ExperimentPage() {
  return (
    <PageShell path="/experiment/eclipse-survival" variant="solid">
      <div className="ctk-lesson experiment-page ct-has-nav">
        <header className="ctk-lesson-head">
          <div className="ctk-eyebrow">Engineering experiment · simulation-based · CT-REF-3U · L1 engine</div>
          <h1>Will the spacecraft survive its next eclipse — and the next fifty?</h1>
          <p className="ctk-lede">
            Surviving one eclipse is a question about the battery. Surviving fifty is a question about the energy budget. Run one orbit, then fifty,
            then two weeks, and compare attitudes and operating plans. Every number below is computed by the engine for the settings you choose.
          </p>
          <nav className="ctk-stages" aria-label="Related">
            <a href={REFERENCE_LESSON_HREF}><span>S14</span>Research Study: why orientation determines energy autonomy</a>
            <a href="/keynote"><span>8</span>Keynote slide</a>
            <a href="/platform"><span>3D</span>Spacecraft platform</a>
          </nav>
        </header>
        <main id="main" className="experiment-body">
          <Flagship preset={{ scenario: "nominal", orbits: 1 }} earth={EARTH} />
          <p className="ctk-muted ctk-small">{MATURITY_STATEMENT}</p>
        </main>
      </div>
    </PageShell>
  );
}
