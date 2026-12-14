"use client";
// The presenter's own window: the current slide's words and notes, the next slide, and the time. It follows the main
// window (and drives it) through a BroadcastChannel; nothing leaves the browser.
import { useEffect, useState } from "react";
import { DetailsPanel, NotesPanel } from "./Panels";
import { SCENE_NOTES } from "./scene-notes";
import { chapterOf, LAST_SLIDE, SLIDES, textOf, type Slide } from "./slides";
import "./presentation.css";

const words = (s: Slide) => (s.kind === "visual" ? `Animation: ${SCENE_NOTES[s.scene].what}` : textOf(s).join(" · "));

export default function PresenterView({ n, go }: { n: number; go: (n: number) => void }) {
  const [start, setStart] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [details, setDetails] = useState(false);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(id); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) { e.preventDefault(); go(n + 1); }
      else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) { e.preventDefault(); go(n - 1); }
      else if (e.key === "Home") go(1); else if (e.key === "End") go(LAST_SLIDE);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [n, go]);
  const s = SLIDES[n - 1]!, next = SLIDES[n] ?? null, c = chapterOf(s), sec = Math.max(0, Math.floor((now - start) / 1000));
  return (
    <div className="ps-presenter ps-panel">
      <header>
        <b>{String(Math.floor(sec / 60)).padStart(2, "0")}:{String(sec % 60).padStart(2, "0")}</b>
        <button type="button" data-analytics-id="presentation-button-15" data-analytics-event="feature_use" onClick={() => setStart(Date.now())}>Restart the clock</button>
        <span>Slide {n} of {LAST_SLIDE}{c ? ` · Chapter ${c.n}` : ""}</span>
        <button type="button" data-analytics-id="presentation-button-16" data-analytics-event="feature_use" onClick={() => go(n - 1)} disabled={n === 1}>Previous</button>
        <button type="button" data-analytics-id="presentation-button-17" data-analytics-event="feature_use" onClick={() => go(n + 1)} disabled={n === LAST_SLIDE}>Next</button>
      </header>
      <div className="ps-presenter-grid">
        <section data-analytics-section="presentation-section-2">
          <h3>Now</h3><p className="ps-now">{words(s)}</p>
          <h3>Next</h3><p>{next ? words(next) : "End of the presentation."}</p>
        </section>
        <section data-analytics-section="presentation-section-3">
          <div className="ps-actions">
            <button type="button" data-analytics-id="presentation-button-18" data-analytics-event="feature_use" aria-pressed={!details} onClick={() => setDetails(false)}>Notes</button>
            <button type="button" data-analytics-id="presentation-button-19" data-analytics-event="feature_use" aria-pressed={details} onClick={() => setDetails(true)}>Scientific details</button>
          </div>
          {details ? <DetailsPanel slide={s} /> : <NotesPanel slide={s} />}
        </section>
      </div>
    </div>
  );
}
