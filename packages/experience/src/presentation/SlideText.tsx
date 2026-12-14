// The text templates: opening, chapter title, three points, LIVE DEMO and closing. One layout system, no slide-specific
// code; the words come from slides.ts.
import { BrandName } from "../design/BrandName";
import { chapterOf, DEMOS, EMAIL, FOUNDERS, PLACE, SITE, SPEAKER, SUBTITLE, TITLE, type Slide } from "./slides";

/** A name with the lines under it: the same block on the first and the last slide. */
const Person = ({ name, lines, phone }: { name: string; lines: readonly string[]; phone?: string }) => (
  <p className="ps-speaker">
    <b>{name}</b>{lines.map((l) => <span key={l}><BrandName>{l}</BrandName></span>)}
    {phone && (
      <a href={`tel:${phone.replace(/ /g, "")}`}>
        <svg viewBox="0 0 16 16" width="0.86em" height="0.86em" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true"><rect x="4" y="1" width="8" height="14" rx="1.8" /><path d="M7.2 12.6h1.6" /></svg>
        {phone}
      </a>
    )}
  </p>
);

export function SlideText({ slide, onDemo }: { slide: Slide; onDemo: (href: string, label: string) => void }) {
  const c = chapterOf(slide);
  switch (slide.kind) {
    case "opening":
      return (
        <div className="ps-opening">
          <div>
            <h1>{TITLE}</h1>
            <p className="ps-sub">{SUBTITLE}</p>
          </div>
          <Person name={SPEAKER.name} lines={[SPEAKER.role, SPEAKER.organisation]} />
        </div>
      );
    case "title":
      return (
        <div className="ps-title">
          <h1>{c!.title}</h1>
          <ul>{c!.lines.map((l) => <li key={l}>{l}</li>)}</ul>
        </div>
      );
    case "points":
      return (
        <div className="ps-points">
          <h1>{c!.title}</h1>
          <ul>{c!.points.map((l) => <li key={l}>{l}</li>)}</ul>
        </div>
      );
    case "demo":
      return (
        <div className="ps-demo">
          <h1>LIVE DEMO</h1>
          <nav aria-label="Open the platform">
            {DEMOS.map((d) => (
              <a key={d.href} href={d.href} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); onDemo(d.href, d.label); }}>{d.label}</a>
            ))}
          </nav>
        </div>
      );
    case "thanks":
      return (
        <div className="ps-thanks">
          <div>
            <h1>Thank you.</h1>
            <p className="ps-org"><BrandName>{SPEAKER.organisation}</BrandName></p>
            <p className="ps-site">
              <a href={SITE.href} target="_blank" rel="noopener noreferrer"><span>{SITE.prefix}</span>{SITE.label}</a><i aria-hidden="true">|</i>
              <a href={`mailto:${EMAIL}`}>{EMAIL}</a><i aria-hidden="true">|</i>
              <b>{PLACE}</b>
            </p>
          </div>
          <div className="ps-founders">{FOUNDERS.map((f) => <Person key={f.name} name={f.name} lines={[f.role]} phone={f.phone} />)}</div>
        </div>
      );
    case "visual":
      return null;
  }
}
