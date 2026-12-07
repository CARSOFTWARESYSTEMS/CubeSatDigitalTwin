"use client";
// The complete Research Framework (12 Research Modules, 36 Research Studies). Only available studies are links.
import { CURRICULUM } from "../curriculum";

export default function CurriculumMap({ hrefFor }: { hrefFor: (slug: string) => string }) {
  return (
    <div className="ctk-lesson ctk-curriculum">
      <header className="ctk-lesson-head">
        <div className="ctk-eyebrow">CubeTwin Research Framework · 12 Research Modules · 36 Research Studies</div>
        <h1>From first principles to Digital Twins.</h1>
        <p className="ctk-lede">The complete Research Framework. Available studies are linked; planned studies are labelled with their status and linked only once they exist.</p>
      </header>
      <ol className="ctk-chapters">
        {CURRICULUM.map((c) => (
          <li key={c.n}>
            <h2><span>{String(c.n).padStart(2, "0")}</span>{c.title}</h2>
            <ol>
              {c.lessons.map((l) => (
                <li key={l.n} className={l.status}>
                  <span className="ctk-mono">{String(l.n).padStart(2, "0")}</span>
                  {l.status === "available" && l.slug ? <a href={hrefFor(l.slug)}>{l.title}</a> : <span>{l.title}</span>}
                  <span className={`ctk-status ${l.status}`}>{l.status === "available" ? "Available" : "Planned"}</span>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ol>
    </div>
  );
}
