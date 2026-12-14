"use client";
import { useAnalyticsEvent, useAnalyticsToggle } from "../../../analytics/src/react";
// CubeTwin Keynote controller. Independently implemented (decision D1).
//  - Ten chapters (the owner-approved titles), each a sequence of sub-slides with at most
//    three text items. Detail lives in the speaker notes (Presenter view, P).
//  - URL hash "#3" (chapter 3, its opener) or "#3.4" (its fourth sub-slide), mirrored with replaceState.
//  - Keys: → ↓ PageDown Space next · ← ↑ PageUp previous · Home/End · 1–9, 0 = chapter 10 ·
//    F full screen · S share · Esc closes overlays · O overview · D details · T transcript · C captions ·
//    N narration · K autoplay · P presenter window · ? keyboard shortcuts.
//  - A click on empty space advances; a horizontal swipe moves on touch screens.
//  - Autoplay pauses on any scientific interaction until resumed.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MODEL_REGISTRY, parameterAnnotation } from "@cubetwin/core";
import { CHAPTERS, n, sayFor, STEPS, words, type KeynoteFacts } from "./content";
import { computeFacts } from "./facts";
import { Ch1Visual, Ch2Visual, Ch3Visual, Ch4Visual, Ch5Visual } from "./slides-a";
import { Ch6Visual, Ch7Visual, Ch8Visual, Ch9Visual } from "./slides-b";
import { useScenario } from "../useSimulation";
import { Tex } from "../ui/primitives";
import { useOneVoice } from "../ui/one-voice";
import { FULLSCREEN_ICON, usePageFullscreen } from "../ui/page-fullscreen";
import ShareSheet, { SHARE_ICON } from "../ui/ShareSheet";
import { setHash, useHash, useMedia, useReducedMotion, useWebGL } from "../ui/capabilities";
import type { Chapter, ChapterVisualProps, KeynoteLinks, KeynoteProps, Scene, SlideCtx, Step } from "./types";

const VISUALS: (((p: ChapterVisualProps) => ReactNode) | null)[] = [Ch1Visual, Ch2Visual, Ch3Visual, Ch4Visual, Ch5Visual, Ch6Visual, Ch7Visual, Ch8Visual, Ch9Visual, null];
/** Sub-slides with no chapter visual ("none") keep the animated orbit from chapter 1 behind the words, dimmed. */
const BACKDROP = (p: ChapterVisualProps) => <Ch1Visual {...p} scene={{ ...p.scene, visual: "orbit" }} />;
const LAST = CHAPTERS.length - 1;
if (CHAPTERS.length !== 10 || VISUALS.length !== 10) throw new Error("The Keynote must have exactly 10 chapters.");

type Pos = { ch: number; step: number };
type Act = { type: "next" } | { type: "prev" } | { type: "goto"; ch: number; step?: number };
const lastStep = (c: number) => STEPS[c]!.length - 1;

function reducer(p: Pos, a: Act): Pos {
  switch (a.type) {
    case "next": return p.step < lastStep(p.ch) ? { ...p, step: p.step + 1 } : p.ch < LAST ? { ch: p.ch + 1, step: 0 } : p;
    case "prev": return p.step > 0 ? { ...p, step: p.step - 1 } : p.ch > 0 ? { ch: p.ch - 1, step: lastStep(p.ch - 1) } : p;
    case "goto": {
      const c = Math.max(0, Math.min(LAST, a.ch));
      const s = Math.max(0, Math.min(lastStep(c), a.step ?? 0));
      return c === p.ch && s === p.step ? p : { ch: c, step: s }; // same object: no echo between windows
    }
  }
}

function parseHash(h: string): Pos | null {
  const m = h.replace(/^#/, "").match(/^(\d{1,2})(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  return reducer({ ch: 0, step: 0 }, { type: "goto", ch: +m[1]! - 1, step: m[2] ? +m[2] - 1 : 0 });
}

const toHash = (p: Pos) => `#${p.ch + 1}${p.step ? `.${p.step + 1}` : ""}`;

const presenterUrl = () => `${window.location.pathname}?presenter=1${window.location.hash}`;

export default function Keynote({ earth, links, brand, siteNav, share, className }: KeynoteProps) {
  // The URL hash is the single source of truth for the position (an external store),
  // so deep links, reloads and the presenter window all agree without effects.
  const hash = useHash();
  const pos = useMemo(() => parseHash(hash) ?? { ch: 0, step: 0 }, [hash]);
  const posRef = useRef(pos);
  useEffect(() => { posRef.current = pos; }, [pos]);
  const [overlay, setOverlay] = useState<null | "overview" | "details" | "transcript" | "help" | "share">(null);
  const [more, setMore] = useState(false);
  // Captions duplicate the on-screen words, so they default off and turn on with narration.
  const [captions, setCaptions] = useState(false);
  const [narration, setNarration] = useState(false);
  const takeVoice = useOneVoice(useCallback(() => setNarration(false), []));
  const [autoplay, setAutoplay] = useState(false);
  const [pausedByInteraction, setPausedByInteraction] = useState(false);
  useAnalyticsToggle(autoplay && !pausedByInteraction, "animation_play", "animation_pause");
  const [idle, setIdle] = useState(false);
  const webgl = useWebGL();
  const reducedMotion = useReducedMotion();
  const narrow = useMedia("(max-width: 900px)");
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
    try { channelRef.current?.postMessage({ type: "pos2", ...next }); } catch { /* window closing */ }
  }, []);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel("cubetwin-keynote");
    ch.onmessage = (e: MessageEvent<{ type: string; ch: number; step: number }>) => {
      if (e.data.type !== "pos2") return;
      const next = reducer(posRef.current, { type: "goto", ch: e.data.ch, step: e.data.step });
      if (next !== posRef.current) { posRef.current = next; setHash(toHash(next)); } // no re-broadcast: no echo
    };
    channelRef.current = ch;
    return () => { channelRef.current = null; ch.close(); };
  }, []);

  const facts: KeynoteFacts | null = useMemo(() => (nominal && nadir ? computeFacts(nominal, nadir) : null), [nominal, nadir]);

  const C = CHAPTERS[pos.ch]!;
  const step = STEPS[pos.ch]![pos.step]!;
  const scene = C.scenes[step.scene]!;
  const say = facts ? sayFor(C, step, facts) : scene.kind === "opener" ? C.title : "";

  // Narration (browser speech synthesis, opt-in; starts only after a user gesture).
  useEffect(() => {
    if (!narration || !say || typeof speechSynthesis === "undefined") return;
    const u = new SpeechSynthesisUtterance(say);
    u.rate = 0.98;
    // A moment later, so that a narration in another window has stopped first.
    const id = window.setTimeout(() => { speechSynthesis.cancel(); speechSynthesis.speak(u); }, 150);
    return () => { window.clearTimeout(id); speechSynthesis.cancel(); };
  }, [narration, say]);
  useEffect(() => { if (narration) takeVoice(); }, [narration, takeVoice]);

  // Autoplay: advance after the words have had time to be read; paused by interaction.
  useEffect(() => {
    if (!autoplay || pausedByInteraction || overlay || !say) return;
    const ms = Math.max(4800, say.split(/\s+/).length * 420);
    const id = window.setTimeout(() => dispatch({ type: "next" }), ms);
    return () => window.clearTimeout(id);
  }, [autoplay, pausedByInteraction, overlay, say, pos, dispatch]);

  const onInteract = useCallback(() => { if (autoplay) setPausedByInteraction(true); }, [autoplay]);

  const { on: full, native: fullNative, notice, toggle: toggleFullscreen, leave: leaveFullscreen } = usePageFullscreen(rootRef);
  const openPresenter = useCallback(() => { window.open(presenterUrl(), "cubetwin-presenter", "width=1100,height=760"); }, []);
  const toggleAutoplay = () => { setAutoplay((a) => !a); setPausedByInteraction(false); };
  const toggleNarration = () => { setNarration((x) => !x); setCaptions(true); };

  // Keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("input, select, textarea") || (t.getAttribute("role") === "button" && (e.key === " " || e.key === "Enter")))) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown" || k === " ") { e.preventDefault(); dispatch({ type: "next" }); }
      else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp") { e.preventDefault(); dispatch({ type: "prev" }); }
      else if (k === "Home") dispatch({ type: "goto", ch: 0 });
      else if (k === "End") dispatch({ type: "goto", ch: LAST });
      else if (/^[0-9]$/.test(k)) dispatch({ type: "goto", ch: k === "0" ? 9 : +k - 1 });
      else if (k === "f" || k === "F") toggleFullscreen();
      else if (k === "Escape") { setOverlay(null); setMore(false); leaveFullscreen(); }
      else if (k === "o" || k === "O") setOverlay((o) => (o === "overview" ? null : "overview"));
      else if (k === "d" || k === "D") setOverlay((o) => (o === "details" ? null : "details"));
      else if (k === "t" || k === "T") setOverlay((o) => (o === "transcript" ? null : "transcript"));
      else if (k === "?") setOverlay((o) => (o === "help" ? null : "help"));
      else if ((k === "s" || k === "S") && share) setOverlay((o) => (o === "share" ? null : "share"));
      else if (k === "c" || k === "C") setCaptions((c) => !c);
      else if (k === "n" || k === "N") { setNarration((x) => !x); setCaptions(true); } // same as the Narration button
      else if (k === "k" || k === "K") { setAutoplay((a) => !a); setPausedByInteraction(false); }
      else if (k === "p" || k === "P") openPresenter();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleFullscreen, leaveFullscreen, dispatch, openPresenter, share]);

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

  // Click on empty space advances (not on controls, not after a drag, not inside an interactive scene's visual).
  const down = useRef<{ x: number; y: number } | null>(null);
  const onSlideClick = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    if (overlay || more) { setMore(false); return; }
    if (t.closest("button, a, input, select, textarea, label, summary, details, [role='button'], [data-interactive], .ctk-sheet")) return;
    if (scene.interactive && t.closest(".ctk-layer-visual")) return;
    const d = down.current;
    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
    if (window.getSelection()?.toString()) return;
    dispatch({ type: "next" });
  };

  // Hide chrome after 2.8 s without pointer movement or touch. A change of full screen shows it for a moment, so that the
  // way out is seen; a phone without full screen hides it instead, until the next touch.
  useEffect(() => {
    let id = 0;
    const wake = () => { setIdle(false); window.clearTimeout(id); id = window.setTimeout(() => setIdle(true), 2800); };
    if (full && !fullNative) setIdle(true); else wake();
    window.addEventListener("pointermove", wake);
    window.addEventListener("pointerdown", wake);
    return () => { window.removeEventListener("pointermove", wake); window.removeEventListener("pointerdown", wake); window.clearTimeout(id); };
  }, [full, fullNative]);

  useAnalyticsEvent("section_view", { section_name: `keynote-chapter-${pos.ch + 1}` });
  if (presenter) return <PresenterView pos={pos} facts={facts} dispatch={dispatch} links={links} />;

  const ctx: SlideCtx = { earth, webgl, reducedMotion, quality: "high", onInteract, links, narrow };
  const backdrop = scene.visual === "none" || !VISUALS[pos.ch];
  const Visual = backdrop ? BACKDROP : VISUALS[pos.ch]!;
  // A backdrop is always dimmed behind the words; it is decoration, so it is inert.
  const dim = backdrop ? "dim" : scene.dim;
  const steps = STEPS[pos.ch]!;

  return (
    <div ref={rootRef} className={`ctk-keynote ctk-deck${siteNav ? " ctk-has-sitenav" : ""}${idle ? " idle" : ""}${reducedMotion ? " reduced" : ""} ${className ?? ""}`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
      data-full={full ? "" : undefined} aria-roledescription="presentation">
      <a className="ctk-skip" href="#ctk-transcript-anchor" onClick={(e) => { e.preventDefault(); setOverlay("transcript"); }}>Skip to the text transcript</a>
      <section data-analytics-section="keynote-section-1" key={pos.ch} className="ctk-slide" aria-roledescription="slide" data-kind={scene.kind} data-scene={scene.id} data-steps={steps.length} data-ready={facts ? "" : undefined}
        aria-label={`Chapter ${pos.ch + 1} of 10: ${C.title}${/[.?!]$/.test(C.title) ? "" : "."} Part ${pos.step + 1} of ${steps.length}.`}
        onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY }; }} onClick={onSlideClick}>
        <div className="ctk-layer-visual" data-dim={dim ?? "none"} inert={dim !== undefined}>
          {facts && nominal ? <Visual key={backdrop ? "backdrop" : "chapter"} scene={scene} reveal={step.reveal} facts={facts} nominal={nominal} ctx={ctx} />
            : scene.kind !== "opener" && <div className="ctk-loading" role="status">Computing the reference mission…</div>}
        </div>
        <div className="ctk-layer-text" data-kind={scene.kind} data-visual={dim ?? "shown"} key={step.scene}>
          <SceneWords ch={C} scene={scene} reveal={step.reveal} facts={facts} links={links} />
        </div>
      </section>

      <div className="ctk-chrome">
        {siteNav ? <div className="ctk-sitenav">{siteNav}</div> : <div className="ctk-brand">{brand ?? <><b>CubeTwin</b> Digital Twin Research Platform</>}</div>}
        <div className="ctk-tools" role="toolbar" aria-label="Presentation controls">
          <button data-analytics-id="keynote-button-1" data-analytics-event="feature_use" onClick={toggleAutoplay} aria-pressed={autoplay}>{autoplay ? (pausedByInteraction ? "Resume" : "Pause") : "Autoplay"}</button>
          <button data-analytics-id="keynote-button-2" data-analytics-event="feature_use" onClick={() => setCaptions((c) => !c)} aria-pressed={captions}>Captions</button>
          <button data-analytics-id="keynote-button-3" data-analytics-event="feature_use" onClick={() => setOverlay("overview")}>Overview</button>
          <div className="ctk-more">
            <button data-analytics-id="keynote-button-4" data-analytics-event="feature_use" aria-expanded={more} aria-controls="ctk-more-menu" onClick={() => setMore((m) => !m)}>More</button>
            {more && (
              <div id="ctk-more-menu" className="ctk-more-menu" role="group" aria-label="More presentation controls" onClick={() => setMore(false)}>
                <button data-analytics-id="keynote-button-5" data-analytics-event="feature_use" onClick={() => dispatch({ type: "goto", ch: pos.ch, step: 0 })}>Replay chapter</button>
                <button data-analytics-id="keynote-button-6" data-analytics-event="feature_use" onClick={toggleNarration} aria-pressed={narration}>{narration ? "Narration on" : "Narration"}</button>
                <button data-analytics-id="keynote-button-7" data-analytics-event="feature_use" onClick={() => setOverlay("transcript")}>Transcript</button>
                <button data-analytics-id="keynote-button-8" data-analytics-event="feature_use" onClick={() => setOverlay("details")}>Scientific details</button>
                <button data-analytics-id="keynote-button-9" data-analytics-event="feature_use" className="ctk-tool-presenter" onClick={openPresenter}>Presenter view</button>
                <button data-analytics-id="keynote-button-10" data-analytics-event="feature_use" onClick={() => setOverlay("help")}>Keyboard shortcuts</button>
              </div>
            )}
          </div>
          {links.exit && !siteNav && <a href={links.exit} className="ctk-exit" aria-label="Leave the keynote">✕</a>}
        </div>
        {/* Bottom right beside the contact button; on a phone at the top right, beside the menu. */}
        <div className="ctk-view" role="group" aria-label="Share and full screen">
          {share && <button type="button" data-analytics-id="keynote-button-18" data-analytics-event="feature_use" onClick={() => setOverlay((o) => (o === "share" ? null : "share"))} aria-label="Share" title="Share" aria-pressed={overlay === "share"}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={SHARE_ICON} /></svg></button>}
          <button type="button" data-analytics-id="keynote-button-11" data-analytics-event="feature_use" onClick={toggleFullscreen} aria-label={full ? "Leave full screen" : "Full screen"} title={full ? "Leave full screen" : "Full screen"} aria-pressed={full}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={full ? FULLSCREEN_ICON.leave : FULLSCREEN_ICON.enter} /></svg></button>
        </div>
        {notice && <p className="ctk-notice" role="status">{notice === "hidden" ? "Controls hidden. Tap to show them." : <>This window does not allow full screen. <a href={window.location.href} target="_blank" rel="noopener">Open the Keynote in its own window</a></>}</p>}
        {captions && <div className="ctk-caption">{say}</div>}
        <nav className="ctk-nav" aria-label="Keynote navigation">
          <button data-analytics-id="keynote-button-12" data-analytics-event="feature_use" onClick={() => dispatch({ type: "prev" })} aria-label="Previous">‹</button>
          <div className="ctk-progress" aria-hidden="true">
            {CHAPTERS.map((c, i) => (
              <span key={c.id} title={`${i + 1}. ${c.title}`} className={i < pos.ch ? "done" : i === pos.ch ? "now" : ""} onClick={() => dispatch({ type: "goto", ch: i })}>
                <i style={{ transform: `scaleX(${i < pos.ch ? 1 : i === pos.ch ? (pos.step + 1) / steps.length : 0})` }} />
              </span>
            ))}
          </div>
          <button data-analytics-id="keynote-button-13" data-analytics-event="feature_use" onClick={() => dispatch({ type: "next" })} aria-label="Next">›</button>
        </nav>
        <p className="ctk-honest">Simulated data · Educational</p>
      </div>
      <div className="ctk-sr" aria-live="polite" aria-atomic="true">{scene.kind === "opener" ? `Chapter ${pos.ch + 1}: ${C.title}` : say}</div>

      {overlay && (
        <div className="ctk-overlay" role="dialog" aria-modal="true" aria-label={overlay}>
          <button data-analytics-id="keynote-button-14" data-analytics-event="feature_use" className="ctk-x" onClick={() => setOverlay(null)} aria-label="Close">×</button>
          {overlay === "overview" && (
            <div className="ctk-overview">
              {CHAPTERS.map((c, i) => (
                <button data-analytics-id="keynote-button-15" data-analytics-event="feature_use" key={c.id} className={i === pos.ch ? "on" : ""} onClick={() => { dispatch({ type: "goto", ch: i }); setOverlay(null); }}>
                  <span>{String(i + 1).padStart(2, "0")} · {STEPS[i]!.length} parts</span>{c.title}
                </button>
              ))}
            </div>
          )}
          {overlay === "details" && <Details ch={C} />}
          {overlay === "transcript" && facts && <Transcript facts={facts} />}
          {overlay === "share" && share && <div className="ctk-share"><ShareSheet info={share} here={pos.ch + pos.step > 0 ? { label: pos.step ? `Chapter ${pos.ch + 1}, part ${pos.step + 1}` : `Chapter ${pos.ch + 1}`, hash: toHash(pos) } : null} name="keynote" /></div>}
          {overlay === "help" && (
            <dl className="ctk-help">
              {[["→ / Space / click", "Next"], ["←", "Previous"], ["1–9, 0", "Go to chapter"], ["Home / End", "First / last chapter"], ["F", "Full screen"], ["O", "Overview"], ["D", "Scientific details"], ["T", "Transcript"], ["C", "Captions"], ["N", "Narration"], ["K", "Autoplay"], ["P", "Presenter window"], ...(share ? [["S", "Share"]] : []), ["Esc", "Close"]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          )}
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- words on screen */

function SceneWords({ ch, scene, reveal, facts, links }: { ch: Chapter; scene: Scene; reveal: number; facts: KeynoteFacts | null; links: KeynoteLinks }) {
  // The chapter title is always the slide's heading; it is visible only on the opener.
  // "Physics. Mathematics. Data." is set one sentence per line; the text itself is unchanged.
  const parts = ch.title.split(/(?<=\.)\s+/);
  const lines = parts.length > 1 && parts.every((x) => x.length <= 16);
  const title = (
    <h1 className={scene.kind === "opener" ? `ctk-opener${lines ? " lines" : ""}` : "ctk-sr"}>
      {lines && scene.kind === "opener" ? parts.map((x, i) => <span key={i} className="ctk-line">{x}{i < parts.length - 1 ? " " : ""}</span>) : ch.title}
    </h1>
  );
  if (scene.kind === "opener") return title;
  if (!facts) return title;
  const f = facts;
  switch (scene.kind) {
    case "caption":
      return <>{title}<div className="ctk-w ctk-w-caption"><p>{words(scene.text, f)}</p>{scene.tag && <span className="ctk-tagline">{scene.tag}</span>}</div></>;
    case "term":
      return <>{title}<div className="ctk-w ctk-w-term"><h2>{scene.term}</h2><p>{words(scene.line, f)}</p>{scene.tag && <span className="ctk-tagline">{scene.tag}</span>}</div></>;
    case "hero":
      return (
        <>{title}
          <div className={`ctk-w ctk-w-hero n${scene.values.length}`}>
            <div className="ctk-hero-values">
              {scene.values.map((v, i) => {
                const value = v.value(f);
                // Long values (e.g. 9.5 × 10⁻¹²) step down a size so they fit a phone screen.
                return (
                  <div key={i} className={`ctk-hero-v${value.length > 7 ? " long" : ""}`} title="Computed by the CubeTwin engine">
                    {v.label && <span className="ctk-hero-label">{v.label}</span>}
                    <span className="ctk-hero-num"><span className="ctk-hero-digits">{value}</span>{v.unit && <span className="ctk-hero-unit"> {v.unit}</span>}</span>
                  </div>
                );
              })}
            </div>
            <p className="ctk-hero-line">{words(scene.line, f)}</p>
          </div>
        </>
      );
    case "points":
      return (
        <>{title}
          <ol className="ctk-w ctk-w-points">
            {scene.points.map((p, i) => (
              <li key={i} className={i < reveal - 1 ? "on" : i === reveal - 1 ? "on now" : ""} aria-hidden={i >= reveal}>{words(p, f)}</li>
            ))}
          </ol>
        </>
      );
    case "statement":
      return <>{title}<div className="ctk-w ctk-w-statement"><p>{words(scene.text, f)}</p></div></>;
    case "closing": {
      const ctas = [
        links.lesson && { href: links.lesson, label: "Open the Research Study", primary: true },
        links.experiment && { href: links.experiment, label: "Run the experiment" },
        links.localPackage && { href: links.localPackage, label: "Download the lab package" },
        links.tutorial && { href: links.tutorial, label: "Explore Research" },
      ].filter(Boolean).slice(0, 3) as { href: string; label: string; primary?: boolean }[];
      return (
        <>{title}
          <div className="ctk-w ctk-w-closing">
            <p>{words(scene.text, f)}</p>
            {!!ctas.length && <div className="ctk-ctas">{ctas.map((c, i) => <a key={c.href} href={c.href} className={`ctk-cta${c.primary || (i === 0) ? " primary" : ""}`}>{c.label}</a>)}</div>}
          </div>
        </>
      );
    }
  }
}

/* --------------------------------------------------------------- overlays */

function Transcript({ facts }: { facts: KeynoteFacts }) {
  return (
    <div className="ctk-transcript" id="ctk-transcript-anchor">
      <h2>Transcript</h2>
      {CHAPTERS.map((c, i) => (
        <section data-analytics-section="keynote-section-2" key={c.id}>
          <h3>{i + 1}. {c.title}</h3>
          {c.scenes.map((s, j) => s.kind === "opener" ? null
            : s.kind === "points" ? <ul key={j}>{s.points.map((p, k) => <li key={k}>{words(p, facts)}</li>)}</ul>
            : <p key={j}>{sayFor(c, { scene: j, reveal: 1 }, facts)}</p>)}
        </section>
      ))}
    </div>
  );
}

function Details({ ch }: { ch: Chapter }) {
  const cards = MODEL_REGISTRY.filter((m) => ch.models.includes(m.id));
  return (
    <div className="ctk-details">
      <h2>Scientific details · {ch.title}</h2>
      {!cards.length && !ch.parameters.length && <p className="ctk-muted">This chapter makes no quantitative claim; see the notes.</p>}
      {cards.map((m) => (
        <section data-analytics-section="keynote-section-3" key={m.id}>
          <h3>{m.name} <span className="ctk-mono ctk-small">{m.id} v{m.version}</span></h3>
          {m.equations.map((q) => <Tex key={q} block>{q}</Tex>)}
          <p><b>Intended use.</b> {m.intendedUse}</p>
          <p><b>Assumptions.</b> {m.assumptions.join("; ")}.</p>
          <p><b>Limitations.</b> {m.limitations.join("; ")}.</p>
          <p className="ctk-small"><b>Verification:</b> {m.verification} · <b>Validation:</b> {m.validation} · spec <span className="ctk-mono">{m.spec}</span></p>
        </section>
      ))}
      {!!ch.parameters.length && (
        <section data-analytics-section="keynote-section-4">
          <h3>Parameters and provenance</h3>
          <table className="ctk-table">
            <tbody>
              {ch.parameters.map((k) => {
                const [sec, key] = k.split(".");
                const a = parameterAnnotation(sec!, key!);
                return <tr key={k}><th className="ctk-mono">{k}</th><td>{JSON.stringify(a?.value)} {a?.unit}</td><td>{a?.source}{a?.ref ? ` · ${a.ref}` : ""}</td><td className="ctk-small">{a?.note}</td></tr>;
              })}
            </tbody>
          </table>
        </section>
      )}
      <p className="ctk-small ctk-muted">Notes: {ch.notes}</p>
    </div>
  );
}

/* --------------------------------------------------------------- presenter */

function PresenterView({ pos, facts, dispatch, links }: { pos: Pos; facts: KeynoteFacts | null; dispatch: (a: Act) => void; links: KeynoteLinks }) {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  const c = CHAPTERS[pos.ch]!, steps = STEPS[pos.ch]!, step = steps[pos.step]!, scene = c.scenes[step.scene]!;
  const nextPos = reducer(pos, { type: "next" });
  const nextC = CHAPTERS[nextPos.ch]!, nextStep: Step = STEPS[nextPos.ch]![nextPos.step]!;
  const el = Math.floor((now - start) / 1000);
  const say = (ch: Chapter, s: Step) => (facts ? sayFor(ch, s, facts) : ch.title);
  return (
    <div className="ctk-presenter">
      <div className="ctk-mono ctk-presenter-head">
        <span>{String(Math.floor(el / 60)).padStart(2, "0")}:{String(el % 60).padStart(2, "0")}</span>
        <span>Chapter {pos.ch + 1}/10 · part {pos.step + 1}/{steps.length}</span>
      </div>
      <h1>{c.title}</h1>
      <h2>On screen</h2>
      <p className="ctk-now">{say(c, step)}</p>
      <h2>Notes</h2>
      <p className="ctk-notes">{facts ? words(scene.notes, facts) : ""}</p>
      <p className="ctk-notes ctk-muted">{c.notes}</p>
      {!!scene.docs?.length && (
        <>
          <h2>Go deeper</h2>
          <p className="ctk-docs">{scene.docs.map(([slug, label]) => links.docs
            ? <a key={slug} href={`${links.docs}/${slug}`} target="_blank" rel="noopener noreferrer">{label}</a>
            : <span key={slug}>{label}</span>)}</p>
        </>
      )}
      <h2>Next</h2>
      <p>{nextPos === pos ? "End of the keynote." : nextPos.ch !== pos.ch ? `Chapter ${nextPos.ch + 1}: ${nextC.title}` : say(nextC, nextStep)}</p>
      <div className="ctk-row"><button data-analytics-id="keynote-button-16" data-analytics-event="feature_use" onClick={() => dispatch({ type: "prev" })}>Previous</button><button data-analytics-id="keynote-button-17" data-analytics-event="feature_use" onClick={() => dispatch({ type: "next" })}>Next</button></div>
      {facts && <p className="ctk-small ctk-muted">Reference run: {n(facts.runHours, 0)} h, {facts.runOrbits} orbits, computed in this browser.</p>}
    </div>
  );
}
