"use client";
// The presenter's own window: this scene's notes, the next scene, and the time. It follows the main window (and drives
// it) through a BroadcastChannel; nothing leaves the browser.
import { useEffect, useState } from "react";
import { DetailsPanel, NotesPanel } from "./Panels";
import { chapterOf, LAST, sceneOf, spoken } from "./manifest";
import "./concept.css";

export default function PresenterView({ n, go }: { n: number; go: (n: number) => void }) {
  const [start, setStart] = useState(() => Date.now()), [now, setNow] = useState(() => Date.now()), [details, setDetails] = useState(false);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(id); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) { e.preventDefault(); go(n + 1); } else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) { e.preventDefault(); go(n - 1); } else if (e.key === "Home") go(1); else if (e.key === "End") go(LAST);
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [n, go]);
  const s = sceneOf(n), next = n < LAST ? sceneOf(n + 1) : null, c = chapterOf(n), sec = Math.max(0, Math.floor((now - start) / 1000));
  return (
    <div className="cd-presenter cd-panel cd" style={{ position: "fixed" }}>
      <header>
        <b>{String(Math.floor(sec / 60)).padStart(2, "0")}:{String(sec % 60).padStart(2, "0")}</b>
        <div className="cd-actions" style={{ margin: 0 }}><button type="button" data-analytics-id="concept-design-button-21" data-analytics-event="feature_use" onClick={() => setStart(Date.now())}>Restart the clock</button></div>
        <span>Scene {n} of {LAST}{c.n > 0 && c.n < 16 ? ` · Chapter ${c.n}` : ""}</span>
        <div className="cd-actions" style={{ margin: 0 }}>
          <button type="button" data-analytics-id="concept-design-button-22" data-analytics-event="feature_use" onClick={() => go(n - 1)} disabled={n === 1}>Previous</button>
          <button type="button" data-analytics-id="concept-design-button-23" data-analytics-event="feature_use" onClick={() => go(n + 1)} disabled={n === LAST}>Next</button>
        </div>
      </header>
      <div className="cd-presenter-grid">
        <section data-analytics-section="concept-design-section-1"><h3>Now</h3><p className="cd-now">{s.text.map(([x]) => x).join(" ") || s.name}</p><p>{s.what}</p><h3>Next</h3><p>{next ? spoken(next) : "End of the film."}</p></section>
        <section data-analytics-section="concept-design-section-2">
          <div className="cd-actions"><button type="button" data-analytics-id="concept-design-button-24" data-analytics-event="feature_use" aria-pressed={!details} onClick={() => setDetails(false)}>Notes</button><button type="button" data-analytics-id="concept-design-button-25" data-analytics-event="feature_use" aria-pressed={details} onClick={() => setDetails(true)}>Scientific details</button></div>
          {details ? <DetailsPanel n={n} /> : <NotesPanel n={n} />}
        </section>
      </div>
    </div>
  );
}
