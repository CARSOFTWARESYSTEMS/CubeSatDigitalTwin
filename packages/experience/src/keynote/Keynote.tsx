"use client";
// CubeTwin Keynote controller. Independently implemented (decision D1).
//  - Exactly 10 slides; Next reveals the next build before changing slide.
//  - URL hash "#3" or "#3.2" (1-based) mirrored with replaceState.
//  - Keys: → ↓ PageDown Space next · ← ↑ PageUp previous · Home/End · 1–9, 0 = slide 10 ·
//    F full screen · Esc closes overlays (the browser exits full screen) · O overview ·
//    D details · T transcript · C captions · N narration · K autoplay · P presenter window.
//  - Autoplay pauses on any scientific interaction until resumed.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  circularSpeed, J_PER_WH, MODEL_REGISTRY, orbitalPeriod, parameterAnnotation, referenceMission, semiMajorAxis, solarArray, boxFaces,
} from "@cubetwin/core";
import type { EarthTextures } from "@cubetwin/three";
import { SLIDES, type KeynoteFacts } from "./content";
import { SlideBuild, SlideDefinitions, SlideInside, SlidePhysics, SlideUnderstand } from "./slides-a";
import { SlideCredible, SlideLawsToCode, SlideReality, SlideReproduce, SlideSurvive } from "./slides-b";
import { useScenario } from "../useSimulation";
import { Tex } from "../ui/primitives";
import { setHash, useHash, useReducedMotion, useWebGL } from "../ui/capabilities";
import type { KeynoteLinks, SlideCtx, SlideProps } from "./types";

const RENDER: ((p: SlideProps) => ReactNode)[] = [SlideUnderstand, SlideDefinitions, SlidePhysics, SlideInside, SlideBuild, SlideLawsToCode, SlideReality, SlideSurvive, SlideCredible, SlideReproduce];
if (RENDER.length !== 10 || SLIDES.length !== 10) throw new Error("The Keynote must have exactly 10 slides.");

type Pos = { slide: number; build: number };
type Act = { type: "next" } | { type: "prev" } | { type: "goto"; slide: number; build?: number };
const lastBuild = (s: number) => SLIDES[s]!.builds.length - 1;

function reducer(p: Pos, a: Act): Pos {
  switch (a.type) {
    case "next": return p.build < lastBuild(p.slide) ? { ...p, build: p.build + 1 } : p.slide < 9 ? { slide: p.slide + 1, build: 0 } : p;
    case "prev": return p.build > 0 ? { ...p, build: p.build - 1 } : p.slide > 0 ? { slide: p.slide - 1, build: lastBuild(p.slide - 1) } : p;
    case "goto": {
      const s = Math.max(0, Math.min(9, a.slide));
      const b = Math.max(0, Math.min(lastBuild(s), a.build ?? 0));
      return s === p.slide && b === p.build ? p : { slide: s, build: b }; // same object: no echo between windows
    }
  }
}

function parseHash(h: string): Pos | null {
  const m = h.replace(/^#/, "").match(/^(\d{1,2})(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  return reducer({ slide: 0, build: 0 }, { type: "goto", slide: +m[1]! - 1, build: m[2] ? +m[2] - 1 : 0 });
}

const toHash = (p: Pos) => `#${p.slide + 1}${p.build ? `.${p.build + 1}` : ""}`;

export interface KeynoteProps {
  earth: EarthTextures | null;
  links: KeynoteLinks;
  /** Brand line shown in the corner (host branding is supplied by the host page). */
  brand?: ReactNode;
  className?: string;
}

export default function Keynote({ earth, links, brand, className }: KeynoteProps) {
  // The URL hash is the single source of truth for the position (an external store),
  // so deep links, reloads and the presenter window all agree without effects.
  const hash = useHash();
  const pos = useMemo(() => parseHash(hash) ?? { slide: 0, build: 0 }, [hash]);
  const posRef = useRef(pos);
  useEffect(() => { posRef.current = pos; }, [pos]);
  const [overlay, setOverlay] = useState<null | "overview" | "details" | "transcript" | "help">(null);
  // Captions duplicate the on-screen build text, so they default off and turn on with narration.
  const [captions, setCaptions] = useState(false);
  const [narration, setNarration] = useState(false);
  const [autoplay, setAutoplay] = useState(false);
  const [pausedByInteraction, setPausedByInteraction] = useState(false);
  const [idle, setIdle] = useState(false);
  const webgl = useWebGL();
  const reducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const presenter = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("presenter") === "1";
  // Presenter sync: the channel is owned by an effect so React's mount/unmount cycles never reuse a closed channel.
  const channelRef = useRef<BroadcastChannel | null>(null);

  const nominal = useScenario("nominal");
  const nadir = useScenario("nadir-science");

  const dispatch = useCallback((a: Act) => {
    const next = reducer(posRef.current, a);
    if (next === posRef.current) return;
    posRef.current = next;
    setHash(toHash(next));
    try { channelRef.current?.postMessage({ type: "pos", ...next }); } catch { /* window closing */ }
  }, []);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel("cubetwin-keynote");
    ch.onmessage = (e: MessageEvent<{ type: string; slide: number; build: number }>) => {
      if (e.data.type !== "pos") return;
      const next = reducer(posRef.current, { type: "goto", slide: e.data.slide, build: e.data.build });
      if (next !== posRef.current) { posRef.current = next; setHash(toHash(next)); } // no re-broadcast: no echo
    };
    channelRef.current = ch;
    return () => { channelRef.current = null; ch.close(); };
  }, []);

  const facts: KeynoteFacts | null = useMemo(() => {
    if (!nominal || !nadir) return null;
    const p = referenceMission();
    const a = semiMajorAxis(p.orbit.altitude);
    const faces = boxFaces(p.structure.dimensions, p.solar.cellAreaPerLongFace);
    const one = solarArray(faces, [1, 0, 0, 0, 0, 0], false, { irradianceWm2: p.environment.solarIrradiance, cellEfficiency: p.solar.cellEfficiency, conversionEfficiency: p.solar.conversionEfficiency });
    const o1 = nominal.orbits[0]!, n1 = nadir.orbits[0]!;
    let drop = 0, inside = false;
    for (const s of nominal.samples) { if (s.shadow) { inside = true; drop += -Math.min(0, s.storedW) * s.dt; } else if (inside) break; }
    return {
      altitudeKm: p.orbit.altitude / 1000, periodMin: orbitalPeriod(a) / 60, speedKmS: circularSpeed(a) / 1000, eclipseMin: o1.eclipseS / 60,
      betaDeg: nominal.samples[0]!.betaDeg, faceW: one.busW,
      sunFaceAvgW: (o1.generatedWh * J_PER_WH) / (o1.endS - o1.startS), nadirAvgW: (n1.generatedWh * J_PER_WH) / (n1.endS - n1.startS),
      loadAvgW: nominal.metrics.meanServedW, eclipseDod: drop / (p.battery.nominalEnergy * J_PER_WH * p.initial.soh), batteryWh: p.battery.nominalEnergy,
      irradianceWm2: p.environment.solarIrradiance, dimsCm: p.structure.dimensions.map((d) => d * 100) as [number, number, number],
    };
  }, [nominal, nadir]);

  const caption = facts ? SLIDES[pos.slide]!.builds[pos.build]!(facts) : "";

  // Narration (browser speech synthesis, opt-in; starts only after a user gesture).
  useEffect(() => {
    if (!narration || !caption || typeof speechSynthesis === "undefined") return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(caption);
    u.rate = 0.98;
    speechSynthesis.speak(u);
    return () => speechSynthesis.cancel();
  }, [narration, caption]);

  // Autoplay: advance after the caption has had time to be read; paused by interaction.
  useEffect(() => {
    if (!autoplay || pausedByInteraction || overlay || !caption) return;
    const ms = Math.max(5500, caption.split(/\s+/).length * 420);
    const id = window.setTimeout(() => dispatch({ type: "next" }), ms);
    return () => window.clearTimeout(id);
  }, [autoplay, pausedByInteraction, overlay, caption, pos, dispatch]);

  const onInteract = useCallback(() => { if (autoplay) setPausedByInteraction(true); }, [autoplay]);

  const toggleFullscreen = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.().catch(() => undefined);
  }, []);

  // Keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("input, select, textarea") || (t.getAttribute("role") === "button" && (e.key === " " || e.key === "Enter")))) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown" || k === " ") { e.preventDefault(); dispatch({ type: "next" }); }
      else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp") { e.preventDefault(); dispatch({ type: "prev" }); }
      else if (k === "Home") dispatch({ type: "goto", slide: 0 });
      else if (k === "End") dispatch({ type: "goto", slide: 9 });
      else if (/^[0-9]$/.test(k)) dispatch({ type: "goto", slide: k === "0" ? 9 : +k - 1 });
      else if (k === "f" || k === "F") toggleFullscreen();
      else if (k === "Escape") setOverlay(null);
      else if (k === "o" || k === "O") setOverlay((o) => (o === "overview" ? null : "overview"));
      else if (k === "d" || k === "D") setOverlay((o) => (o === "details" ? null : "details"));
      else if (k === "t" || k === "T") setOverlay((o) => (o === "transcript" ? null : "transcript"));
      else if (k === "?") setOverlay((o) => (o === "help" ? null : "help"));
      else if (k === "c" || k === "C") setCaptions((c) => !c);
      else if (k === "n" || k === "N") { setNarration((n) => !n); setCaptions(true); } // same as the Narration button
      else if (k === "k" || k === "K") { setAutoplay((a) => !a); setPausedByInteraction(false); }
      else if (k === "p" || k === "P") window.open(`${window.location.pathname}?presenter=1${window.location.hash}`, "cubetwin-presenter", "width=980,height=720");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleFullscreen, dispatch]);

  // Swipe (ignored when it starts on a canvas or a control, so 3D and sliders keep their gestures).
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.target as HTMLElement;
    touch.current = t.closest("canvas, input, select, button, a, [data-interactive]") ? null : { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (!touch.current) return;
    const dx = e.changedTouches[0]!.clientX - touch.current.x, dy = e.changedTouches[0]!.clientY - touch.current.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) dispatch({ type: dx < 0 ? "next" : "prev" });
    touch.current = null;
  };

  // Hide chrome after 2.8 s without pointer movement.
  useEffect(() => {
    let id = 0;
    const wake = () => { setIdle(false); window.clearTimeout(id); id = window.setTimeout(() => setIdle(true), 2800); };
    wake();
    window.addEventListener("pointermove", wake);
    return () => { window.removeEventListener("pointermove", wake); window.clearTimeout(id); };
  }, []);

  const ctx: SlideCtx = { earth, webgl, reducedMotion, quality: "high", onInteract, links };
  const S = SLIDES[pos.slide]!;
  const Render = RENDER[pos.slide]!;

  if (presenter) return <PresenterView pos={pos} facts={facts} dispatch={dispatch} />;

  return (
    <div ref={rootRef} className={`ctk-keynote${idle ? " idle" : ""}${reducedMotion ? " reduced" : ""} ${className ?? ""}`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
      aria-roledescription="presentation">
      <a className="ctk-skip" href="#ctk-transcript-anchor" onClick={(e) => { e.preventDefault(); setOverlay("transcript"); }}>Skip to the text transcript</a>
      <section key={pos.slide} className="ctk-slide" aria-roledescription="slide" aria-label={`Slide ${pos.slide + 1} of 10: ${S.title}`}>
        <div className="ctk-visual">{facts && nominal ? <Render build={pos.build} facts={facts} nominal={nominal} ctx={ctx} /> : <div className="ctk-loading" role="status">Computing the reference mission…</div>}</div>
        <header className="ctk-titleblock">
          <div className="ctk-eyebrow">{String(pos.slide + 1).padStart(2, "0")} / 10</div>
          <h1>{S.title}</h1>
          <ol className="ctk-builds">
            {/* Minimal text: the current build, with the previous one dimmed for context. */}
            {facts && S.builds.slice(0, pos.build + 1).map((b, i) => (i >= pos.build - 1 ? <li key={i} className={i === pos.build ? "now" : ""}>{b(facts)}</li> : null))}
          </ol>
        </header>
      </section>

      <div className="ctk-chrome">
        <div className="ctk-brand">{brand ?? <><b>CubeTwin</b> Digital Twin Research Platform</>}</div>
        <div className="ctk-tools" role="toolbar" aria-label="Presentation controls">
          <button onClick={() => { setAutoplay((a) => !a); setPausedByInteraction(false); }} aria-pressed={autoplay}>{autoplay ? (pausedByInteraction ? "Resume" : "Pause") : "Autoplay"}</button>
          <button onClick={() => dispatch({ type: "goto", slide: pos.slide, build: 0 })} aria-label="Replay this slide">Replay</button>
          <button onClick={() => { setNarration((n) => !n); setCaptions(true); }} aria-pressed={narration}>{narration ? "Narration on" : "Narration"}</button>
          <button onClick={() => setCaptions((c) => !c)} aria-pressed={captions}>Captions</button>
          <button onClick={() => setOverlay("transcript")}>Transcript</button>
          <button onClick={() => setOverlay("details")}>Scientific details</button>
          <button onClick={() => setOverlay("overview")}>Overview</button>
          <button className="ctk-tool-presenter" onClick={() => window.open(`${window.location.pathname}?presenter=1${window.location.hash}`, "cubetwin-presenter", "width=980,height=720")}>Presenter</button>
          <button onClick={toggleFullscreen} aria-label="Full screen">⛶</button>
          {links.exit && <a href={links.exit} className="ctk-exit" aria-label="Leave the keynote">✕</a>}
        </div>
        {captions && <div className="ctk-caption" aria-live="polite">{caption}</div>}
        <div className="ctk-nav">
          <button onClick={() => dispatch({ type: "prev" })} aria-label="Previous">‹</button>
          <div className="ctk-progress" aria-hidden="true">{SLIDES.map((_, i) => <span key={i} className={i < pos.slide ? "done" : i === pos.slide ? "now" : ""} />)}</div>
          <button onClick={() => dispatch({ type: "next" })} aria-label="Next">›</button>
        </div>
      </div>

      {overlay && (
        <div className="ctk-overlay" role="dialog" aria-modal="true" aria-label={overlay}>
          <button className="ctk-x" onClick={() => setOverlay(null)} aria-label="Close">×</button>
          {overlay === "overview" && (
            <div className="ctk-overview">
              {SLIDES.map((s, i) => (
                <button key={s.id} className={i === pos.slide ? "on" : ""} onClick={() => { dispatch({ type: "goto", slide: i }); setOverlay(null); }}>
                  <span>{String(i + 1).padStart(2, "0")}</span>{s.title}
                </button>
              ))}
            </div>
          )}
          {overlay === "details" && <Details slide={pos.slide} />}
          {overlay === "transcript" && facts && (
            <div className="ctk-transcript" id="ctk-transcript-anchor">
              <h2>Transcript</h2>
              {SLIDES.map((s, i) => (
                <section key={s.id}>
                  <h3>{i + 1}. {s.title}</h3>
                  {s.builds.map((b, j) => <p key={j}>{b(facts)}</p>)}
                </section>
              ))}
            </div>
          )}
          {overlay === "help" && (
            <dl className="ctk-help">
              {[["→ / Space", "Next"], ["←", "Previous"], ["1–9, 0", "Go to slide"], ["F", "Full screen"], ["O", "Overview"], ["D", "Scientific details"], ["T", "Transcript"], ["C", "Captions"], ["N", "Narration"], ["K", "Autoplay"], ["P", "Presenter window"], ["Esc", "Close"]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          )}
        </div>
      )}
    </div>
  );
}

function Details({ slide }: { slide: number }) {
  const s = SLIDES[slide]!;
  const cards = MODEL_REGISTRY.filter((m) => s.models.includes(m.id));
  return (
    <div className="ctk-details">
      <h2>Scientific details · {s.title}</h2>
      {!cards.length && !s.parameters.length && <p className="ctk-muted">This slide makes no quantitative claim; see the notes.</p>}
      {cards.map((m) => (
        <section key={m.id}>
          <h3>{m.name} <span className="ctk-mono ctk-small">{m.id} v{m.version}</span></h3>
          {m.equations.map((q) => <Tex key={q} block>{q}</Tex>)}
          <p><b>Intended use.</b> {m.intendedUse}</p>
          <p><b>Assumptions.</b> {m.assumptions.join("; ")}.</p>
          <p><b>Limitations.</b> {m.limitations.join("; ")}.</p>
          <p className="ctk-small"><b>Verification:</b> {m.verification} · <b>Validation:</b> {m.validation} · spec <span className="ctk-mono">{m.spec}</span></p>
        </section>
      ))}
      {!!s.parameters.length && (
        <section>
          <h3>Parameters and provenance</h3>
          <table className="ctk-table">
            <tbody>
              {s.parameters.map((k) => {
                const [sec, key] = k.split(".");
                const a = parameterAnnotation(sec!, key!);
                return <tr key={k}><th className="ctk-mono">{k}</th><td>{JSON.stringify(a?.value)} {a?.unit}</td><td>{a?.source}{a?.ref ? ` · ${a.ref}` : ""}</td><td className="ctk-small">{a?.note}</td></tr>;
              })}
            </tbody>
          </table>
        </section>
      )}
      <p className="ctk-small ctk-muted">Notes: {s.notes}</p>
    </div>
  );
}

function PresenterView({ pos, facts, dispatch }: { pos: Pos; facts: KeynoteFacts | null; dispatch: (a: Act) => void }) {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  const s = SLIDES[pos.slide]!, next = SLIDES[Math.min(9, pos.slide + 1)]!;
  const el = Math.floor((now - start) / 1000);
  return (
    <div className="ctk-presenter">
      <div className="ctk-mono">{String(Math.floor(el / 60)).padStart(2, "0")}:{String(el % 60).padStart(2, "0")} · slide {pos.slide + 1}/10 · build {pos.build + 1}/{s.builds.length}</div>
      <h1>{s.title}</h1>
      <p className="ctk-now">{facts ? s.builds[pos.build]!(facts) : ""}</p>
      <h2>Notes</h2>
      <p>{s.notes}</p>
      <h2>Next</h2>
      <p>{pos.build < s.builds.length - 1 && facts ? s.builds[pos.build + 1]!(facts) : next.title}</p>
      <div className="ctk-row"><button onClick={() => dispatch({ type: "prev" })}>Previous</button><button onClick={() => dispatch({ type: "next" })}>Next</button></div>
    </div>
  );
}
