import { DOCS_PATH, NOT_FOUND } from "../../seo/routes";
import { Shell } from "../Layout";

export default function NotFound() {
  return (
    <Shell meta={NOT_FOUND} crumbs={false}>
      <article className="dx-article dx-404">
        <header className="dx-head">
          <p className="dx-eyebrow">404</p>
          <h1>This page does not exist</h1>
          <div className="dx-lead"><p>The address may be mistyped, or the page may have moved. These pages do exist:</p></div>
        </header>
        <ul className="dx-cards">
          <li><a href="/"><strong>Home</strong><span>CubeTwin, CubeSat Digital Twin</span></a></li>
          <li><a href="/platform"><strong>Platform</strong><span>The CT-REF-3U CubeSat in 3D</span></a></li>
          <li><a href="/keynote"><strong>Keynote</strong><span>Can we understand a spacecraft without touching it?</span></a></li>
          <li><a href={DOCS_PATH}><strong>Documentation</strong><span>Architecture, subsystems, models and evidence</span></a></li>
        </ul>
      </article>
    </Shell>
  );
}
