import type { RouteMeta } from "../../seo/routes";
import { Shell } from "../Layout";
import { REFERENCES } from "../references";
import { Refs } from "../ui";

export default function ReferencesPage({ meta }: { meta: RouteMeta }) {
  return (
    <Shell meta={meta}>
      <article className="dx-article">
        <header className="dx-head">
          <p className="dx-eyebrow">Documentation · Research</p>
          <h1>Scientific references behind the CubeTwin models</h1>
          <div className="dx-lead">
            <p>Every external number in CubeTwin's models comes from one of the sources below. Each entry says what CubeTwin uses it for and how far it was verified on 4 December 2026: <em>Verified</em> means the bibliographic facts and the specific claim were seen in the source; <em>Partly verified</em> means the source exists but one detail could not be seen, and it is then not used for any number.</p>
          </div>
        </header>
        <div className="dx-prose dx-prose-wide">
          <section data-analytics-section="references-page-section-1" aria-labelledby="ref-std"><h2 id="ref-std">Standards, handbooks and specifications</h2><Refs keys={REFERENCES.filter((r) => r.group === "standard").map((r) => r.key)} /></section>
          <section data-analytics-section="references-page-section-2" aria-labelledby="ref-sci"><h2 id="ref-sci">Scientific sources</h2><Refs keys={REFERENCES.filter((r) => r.group === "science").map((r) => r.key)} /></section>
          <section data-analytics-section="references-page-section-3" aria-labelledby="ref-derived">
            <h2 id="ref-derived">Results derived in the specifications</h2>
            <p>These standard results are derived in CubeTwin's own specifications and checked by independent numerical tests rather than by citation: the circular two-body period <code>2π√(a³/μ)</code>; the cylindrical-shadow eclipse fraction (checked against a brute-force shadow scan); Cauchy's mean projected area of a convex body, one quarter of its surface area (checked by Monte Carlo); and the exact solution of radiative cooling.</p>
          </section>
          <section data-analytics-section="references-page-section-4" aria-labelledby="ref-not">
            <h2 id="ref-not">Not used</h2>
            <p>Textbooks on spacecraft thermal control, battery management, attitude determination and satellite orbits that could not be opened for verification are not used to support any number. They will be verified before the work that needs them (equivalent-circuit battery, attitude dynamics, numerical orbit propagation).</p>
          </section>
        </div>
      </article>
    </Shell>
  );
}
