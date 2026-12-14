"use client";
// What stands over each scene: its words, its labels and its drawings. One component per scene that has more than words.
import { useContext, useRef } from "react";
import type { FilmFrame } from "../../../three/src/concept/FilmCanvas";
import { At, during, show, useFrames } from "./frames";
import { BrandName } from "../design/BrandName";
import { DEMO, DEMOS, RESEARCHER, sceneOf, SUBTITLE, TITLE } from "./manifest";
import { MINUTES } from "./minutes";
import { StoryContext } from "./draw/story";
import { DRAWINGS } from "./drawings";

export interface OverlayProps { n: number; drawn: boolean; movie: boolean; onWatch: (from?: number) => void; onPresent: () => void; onNext: () => void; onExplore: (to: readonly [string, string]) => void }

const Play = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>;

export default function Overlays(p: OverlayProps) {
  const { n } = p, root = useRef<HTMLElement>(null), s = sceneOf(n), story = useContext(StoryContext), Drawing = story ? DRAWINGS[n] : undefined, closing = n === 1 || n >= DEMO;
  useFrames(n, (f: FilmFrame) => show(root.current, 1 - f.fade));
  // The opening and the closing pages have words and buttons of their own, which do not wait for the canvas.
  const words = n === 1 ? <Opening {...p} /> : n === DEMO ? <Demo {...p} /> : n === 49 ? <Bye /> : null;
  if (closing) return <main className="cd-over" style={{ opacity: 1 }}>{words}</main>;
  if (!p.drawn) return null; // the still carries them
  return (
    <main className="cd-over" ref={root}>
      {Drawing && <Drawing n={n} />}
      {s.text.length > 0 && n !== 13 && <h1 className={`cd-head${s.stack ? " stack" : ""}`}>{s.text.map(([x, at, to]) => <At key={x} n={n} a={at} {...(to ? { b: to } : {})} as="span" className={to ? "leaves" : x.startsWith(TITLE) ? "title" : undefined}>{x}</At>)}</h1>}
      {s.tag && <Tag n={n} text={s.tag} to={s.tagTo} />}
    </main>
  );
}
function Tag({ n, text, to }: { n: number; text: string; to?: number | undefined }) { const ref = useRef<HTMLParagraphElement>(null); useFrames(n, (f) => show(ref.current, 0.92 * during(f.t, 1.2, to))); return <p className="cd-tag" ref={ref}>{text}</p>; }

function Opening({ onWatch, onPresent }: OverlayProps) {
  return (
    <>
      <div className="cd-open"><h1>{TITLE}</h1><p className="cd-sub">{SUBTITLE}</p></div>
      <div className="cd-start">
        <button type="button" className="cd-btn primary" data-analytics-id="concept-design-button-26" data-analytics-event="feature_use" onClick={() => onWatch(1)}><Play />Watch the film <span>{MINUTES} min</span></button>
        <button type="button" className="cd-btn" data-analytics-id="concept-design-button-27" data-analytics-event="feature_use" onClick={onPresent}>Go scene by scene</button>
      </div>
      <div className="cd-who"><b>{RESEARCHER.name}</b><span>{RESEARCHER.role}</span><span><BrandName>{RESEARCHER.company}</BrandName></span></div>
    </>
  );
}
function Demo({ movie, onNext, onExplore }: OverlayProps) {
  return (
    <>
      <div className="cd-mid cd-demo"><h1>LIVE DEMO</h1></div>
      <div className="cd-links">
        {DEMOS.map(([href, label]) => <button type="button" key={href} className="cd-btn" data-analytics-id="concept-design-button-28" data-analytics-event="feature_use" onClick={() => onExplore([href, label])}>{label}</button>)}
        {movie && <button type="button" className="cd-btn primary" data-analytics-id="concept-design-button-29" data-analytics-event="feature_use" onClick={onNext}>Continue the film</button>}
      </div>
    </>
  );
}
const Bye = () => <div className="cd-mid cd-bye"><h1>Thank you.</h1><a href="https://gamyaa.in" target="_blank" rel="noopener noreferrer">gamyaa.in</a></div>;
