"use client";
// Satellite Digital Engineering — the presentation's controller.
//  - 49 slides from slides.ts. The address (#1 … #49) is the only position, so links, reloads and the presenter window agree.
//  - One WebGL canvas for every animated slide; the next scene is built while its chapter is being introduced.
//  - Keys: → Space PageDown next · ← PageUp back · Home End · 14 ⏎ go to slide 14 · F full screen · P pause · R replay ·
//    N notes · D scientific details · C chapters · W presenter window · V narration · ? keys · Esc close.
//  - Controls appear on pointer, touch or focus and hide again; they never cover the logo.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useAnalyticsEvent } from "../../../analytics/src/react";
import type { SceneId } from "../../../three/src/cinema/scenes";
import type { CinemaProps, CinemaStats } from "../../../three/src/cinema/Cinema";
import type { ArchitectureFrame } from "./Architecture";
import type { CinemaEarth } from "../../../three/src/cinema/sky";
import { setHash, useHash, useReducedMotion, useWebGL } from "../ui/capabilities";
import { useOneVoice } from "../ui/one-voice";
import { GamyaaLogo } from "./Logo";
import { DetailsPanel, hasDetails, hasNotes, NotesPanel } from "./Panels";
import { SCENE_NOTES } from "./scene-notes";
import { SlideText } from "./SlideText";
import { CHAPTERS, chapterOf, firstSlideOf, LAST_SLIDE, parseSlideHash, slideNumber, SLIDES, textOf, TITLE, type Slide } from "./slides";
import { useCinemaData } from "./useCinemaData";
import "./presentation.css";

const Cinema = lazy(() => import("../../../three/src/cinema/Cinema"));
const Architecture = lazy(() => import("./Architecture"));
const PresenterView = lazy(() => import("./PresenterView"));

export interface PresentationProps {
  earth: { high: CinemaEarth; low: CinemaEarth };
  /** Folder of the static stills shown when WebGL is not available. */
  stills: string;
}
type Panel = "notes" | "details" | "chapters" | "keys";

const FADE_MS = 620, LEAVE_MS = 170, REST_MS = 1400, IDLE_MS = 2600, CHANNEL = "cubetwin-presentation";
const sceneOf = (s: Slide): SceneId | null => (s.kind === "visual" ? s.scene : null);
const nextScene = (n: number): SceneId | null => { for (const s of SLIDES.slice(n, n + 3)) if (s.kind === "visual") return s.scene; return null; };
export const slideLabel = (s: Slide): string => {
  const c = chapterOf(s);
  return `Slide ${s.n} of ${LAST_SLIDE}. ${s.kind === "visual" ? `${c ? `${c.title} ` : ""}${SCENE_NOTES[s.scene].what}` : textOf(s).join(" ")}`;
};

type FullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => void };
type FullscreenDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
const fullElement = () => document.fullscreenElement ?? (document as FullscreenDocument).webkitFullscreenElement ?? null;

/** Rendering tier from what the device says about itself; the canvas then measures what its GPU can do. */
function deviceTier(): "high" | "medium" | "low" {
  if (!window.matchMedia("(pointer: coarse)").matches) return "high";
  return Math.min(window.innerWidth, window.innerHeight) < 560 ? "low" : "medium";
}

export default function Presentation({ earth, stills }: PresentationProps) {
  const presenter = useMemo(() => new URLSearchParams(window.location.search).get("presenter") === "1", []);
  const hash = useHash();
  const n = parseSlideHash(hash) ?? 1;
  const nRef = useRef(n);
  useEffect(() => { nRef.current = n; }, [n]);
  const channel = useRef<BroadcastChannel | null>(null);
  const go = useCallback((to: number, quiet = false) => {
    const x = slideNumber(to);
    if (x === nRef.current && parseSlideHash(window.location.hash)) return;
    nRef.current = x;
    setHash(`#${x}`);
    if (!quiet) channel.current?.postMessage(x);
  }, []);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const c = new BroadcastChannel(CHANNEL);
    c.onmessage = (e: MessageEvent<unknown>) => { if (typeof e.data === "number") go(e.data, true); };
    channel.current = c;
    return () => { channel.current = null; c.close(); };
  }, [go]);
  if (presenter) return <Suspense fallback={null}><PresenterView n={n} go={go} /></Suspense>;
  return <Show n={n} go={go} earth={earth} stills={stills} />;
}

function Show({ n, go, earth, stills }: { n: number; go: (n: number) => void } & PresentationProps) {
  const slide = SLIDES[n - 1]!, chapter = chapterOf(slide), scene = sceneOf(slide);
  const webgl = useWebGL(), reducedMotion = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const [wanted, setPanel] = useState<Panel | null>(null);
  const panel = (wanted === "notes" && !hasNotes(slide)) || (wanted === "details" && !hasDetails(slide)) ? null : wanted; // it comes back with the next slide that has something to say
  const [demo, setDemo] = useState<{ href: string; label: string } | null>(null);
  const [playing, setPlaying] = useState(true);
  const [replay, setReplay] = useState(0);
  const [narration, setNarration] = useState(false);
  const takeVoice = useOneVoice(useCallback(() => setNarration(false), []));
  useEffect(() => { if (narration) takeVoice(); }, [narration, takeVoice]);
  const [idle, setIdle] = useState(false);
  const [full, setFull] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [lost, setLost] = useState(false);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState<ReadonlySet<SceneId>>(() => new Set());
  const [tier] = useState(deviceTier);
  const query = useMemo(() => new URLSearchParams(window.location.search), []);
  // ?still=<seconds> holds every animation at one moment (exact stills); __ctSeek moves that moment.
  const [still, setStill] = useState(() => { const v = query.get("still"); return v === null || v === "" ? null : Math.max(0, +v || 0); });
  const holds = still !== null;
  useEffect(() => { if (holds) (window as unknown as { __ctSeek?: (t: number) => void }).__ctSeek = setStill; }, [holds]);
  const live = webgl && !lost;
  const data = useCinemaData();

  // The text leaves before the next text arrives; the animated picture fades on its own layer and keeps drawing meanwhile.
  const [shown, setShown] = useState(n);
  useEffect(() => {
    if (shown === n) return;
    const id = window.setTimeout(() => setShown(n), reducedMotion ? 0 : LEAVE_MS);
    return () => window.clearTimeout(id);
  }, [n, shown, reducedMotion]);
  const [held, setHeld] = useState<SceneId | null>(scene);
  useEffect(() => {
    const id = window.setTimeout(() => setHeld(scene), scene ? 0 : FADE_MS + 80);
    return () => window.clearTimeout(id);
  }, [scene]);
  const onStage = scene ?? held;
  // The next picture is built while text is on the screen, once the words have come to rest: never beside a moving one.
  const [prepare, setPrepare] = useState<SceneId | null>(null);
  useEffect(() => {
    if (scene) { setPrepare(null); return; }
    const id = window.setTimeout(() => setPrepare(nextScene(n)), REST_MS);
    return () => window.clearTimeout(id);
  }, [n, scene]);
  useEffect(() => { setPlaying(true); setProgress(0); }, [n]);

  const step = useCallback((d: 1 | -1) => go(n + d), [go, n]);
  // Full screen, with two ways out when the browser refuses: an iPhone hides the controls instead (its page already fills
  // the view); an editor's or another page's preview pane offers the presentation in a window of its own.
  const [notice, setNotice] = useState<"window" | "hidden" | null>(null);
  const toggleFull = useCallback(() => {
    const el = root.current as FullscreenElement | null, doc = document as FullscreenDocument;
    if (!el) return;
    setNotice(null);
    if (fullElement()) { void (doc.exitFullscreen ?? doc.webkitExitFullscreen)?.call(doc); return; }
    if (immersive) { setImmersive(false); return; }
    let done = false;
    const refused = () => {
      if (done || fullElement()) return;
      done = true;
      if (window.matchMedia("(pointer: coarse)").matches) { setImmersive(true); setIdle(true); setNotice("hidden"); } else setNotice("window");
    };
    const ask = el.requestFullscreen ?? el.webkitRequestFullscreen;
    if (!ask || doc.fullscreenEnabled === false) { refused(); return; }
    window.setTimeout(refused, 900); // some panes neither accept nor refuse
    try { (ask.call(el) as Promise<void> | undefined)?.catch?.(refused); } catch { refused(); }
  }, [immersive]);
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), notice === "window" ? 9000 : 3200);
    return () => window.clearTimeout(id);
  }, [notice]);
  useEffect(() => {
    const f = () => { setFull(!!fullElement()); if (fullElement()) setNotice(null); };
    document.addEventListener("fullscreenchange", f); document.addEventListener("webkitfullscreenchange", f);
    return () => { document.removeEventListener("fullscreenchange", f); document.removeEventListener("webkitfullscreenchange", f); };
  }, []);
  const openPresenter = useCallback(() => { window.open(`${window.location.pathname}?presenter=1${window.location.hash || "#1"}`, "cubetwin-presentation-presenter", "width=1180,height=820"); }, []);
  const restart = useCallback(() => { setReplay((r) => r + 1); setPlaying(true); setProgress(0); }, []);

  // Controls: shown on pointer movement, touch or focus, hidden after a moment.
  const timer = useRef(0);
  const wake = useCallback(() => {
    setIdle(false);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setIdle(true), IDLE_MS);
  }, []);
  useEffect(() => {
    timer.current = window.setTimeout(() => setIdle(true), IDLE_MS);
    let x = -1, y = -1;
    const move = (e: PointerEvent) => { if (e.pointerType === "mouse" && Math.hypot(e.clientX - x, e.clientY - y) > 3) { x = e.clientX; y = e.clientY; wake(); } };
    window.addEventListener("pointermove", move);
    return () => { window.removeEventListener("pointermove", move); window.clearTimeout(timer.current); };
  }, [wake]);

  const digits = useRef("");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || demo) { if (demo && e.key === "Escape") setDemo(null); return; }
      const t = e.target as HTMLElement | null, k = e.key;
      if (t?.closest("input, select, textarea, dialog")) return;
      if (t?.closest("button, a") && (k === " " || k === "Enter")) return;
      if (/^[0-9]$/.test(k)) { digits.current = (digits.current + k).slice(-2); return; }
      const typed = digits.current; digits.current = "";
      const toggle = (p: Panel) => setPanel((x) => (x === p ? null : p));
      if (k === "Enter" && typed) go(+typed);
      else if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown" || k === " " || k === "Enter") { e.preventDefault(); step(1); }
      else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp") { e.preventDefault(); step(-1); }
      else if (k === "Home") { e.preventDefault(); go(1); }
      else if (k === "End") { e.preventDefault(); go(LAST_SLIDE); }
      else if (k === "Escape") { setPanel(null); setImmersive(false); }
      else if (k === "f" || k === "F") toggleFull();
      else if (k === "p" || k === "P") setPlaying((x) => !x);
      else if (k === "r" || k === "R") restart();
      else if (k === "n" || k === "N") toggle("notes");
      else if (k === "d" || k === "D") toggle("details");
      else if (k === "c" || k === "C") toggle("chapters");
      else if (k === "v" || k === "V") setNarration((x) => !x);
      else if (k === "w" || k === "W") openPresenter();
      else if (k === "?") toggle("keys");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [demo, go, step, toggleFull, restart, openPresenter]);

  useEffect(() => {
    if (!narration || typeof speechSynthesis === "undefined") return;
    const u = new SpeechSynthesisUtterance(slide.kind === "visual" ? SCENE_NOTES[slide.scene].what : textOf(slide).join(" "));
    u.lang = "en"; u.rate = 0.96;
    // A moment later, so that a narration in another window has stopped first.
    const id = window.setTimeout(() => { speechSynthesis.cancel(); speechSynthesis.speak(u); }, 150);
    return () => { window.clearTimeout(id); speechSynthesis.cancel(); };
  }, [narration, slide]);

  // Touch: a horizontal swipe changes the slide, a tap shows or hides the controls. Mouse: a click on the slide advances.
  const down = useRef<{ x: number; y: number; type: string } | null>(null);
  const onDown = (e: React.PointerEvent) => { down.current = (e.target as HTMLElement).closest("button, a, .ps-panel, .ps-bar, .ps-notice") ? null : { x: e.clientX, y: e.clientY, type: e.pointerType }; };
  const onUp = (e: React.PointerEvent) => {
    const d = down.current; down.current = null;
    if (!d || demo) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (d.type !== "mouse" && Math.abs(dx) > 44 && Math.abs(dx) > 1.3 * Math.abs(dy)) { step(dx < 0 ? 1 : -1); return; }
    if (Math.hypot(dx, dy) > 8) return;
    if (panel) { setPanel(null); return; }
    if (d.type === "mouse") { if (e.button === 0) step(1); } else if (idle) wake(); else setIdle(true);
  };

  useAnalyticsEvent("section_view", { section_name: `presentation-${slide.chapter === 0 ? "opening" : slide.chapter === 16 ? "closing" : `chapter-${slide.chapter}`}` });
  const onReady = useCallback((id: SceneId) => setReady((r) => (r.has(id) ? r : new Set(r).add(id))), []);
  const lastK = useRef(0);
  const onProgress = useCallback((k: number) => {
    if (Math.abs(k - lastK.current) > 0.01 || k >= 1) { lastK.current = k; setProgress(k); }
  }, []);
  const onStats = useCallback((s: CinemaStats) => { (window as unknown as { __ctPresentation?: CinemaStats }).__ctPresentation = s; }, []);
  const onLost = useCallback(() => setLost(true), []);
  const names = useRef<ArchitectureFrame | null>(null);
  const onFrame = useCallback<NonNullable<CinemaProps["onFrame"]>>((id, t, stage, size) => { if (id === "cubetwin") names.current?.(t, stage, size); }, []);

  const view = SLIDES[shown - 1]!, loading = scene !== null && live && !(ready.has(scene) && data);
  const hidden = idle && !panel, animated = scene !== null && live;
  const bar = (
    <div className="ps-bar" role="toolbar" aria-label="Presentation controls" onFocus={wake}>
      <div className="ps-where"><b>{n}</b><span>/ {LAST_SLIDE}</span>{chapter && <em>{chapter.name}</em>}</div>
      <div className="ps-buttons">
        <Btn id={1} label="Previous slide" onClick={() => step(-1)} disabled={n === 1} d="M15 5l-7 7 7 7" />
        <Btn id={2} label="Next slide" onClick={() => step(1)} disabled={n === LAST_SLIDE} d="M9 5l7 7-7 7" />
        {/* Always in place, so that no button moves between slides; without an animation these two are switched off. */}
        <Btn id={3} label={animated && !playing ? "Resume animation" : "Pause animation"} onClick={() => setPlaying((x) => !x)} disabled={!animated} d={animated && !playing ? "M8 5.5v13l11-6.5z" : "M9 6v12M15 6v12"} />
        <Btn id={4} label="Replay animation" onClick={restart} disabled={!animated} d="M5 12a7 7 0 1 0 2.3-5.2M5 4.5v4h4" />
        <Btn id={5} label="Chapters" pressed={panel === "chapters"} onClick={() => setPanel((p) => (p === "chapters" ? null : "chapters"))} d="M5 7h14M5 12h14M5 17h9" />
        <Btn id={6} label="Presenter notes" pressed={panel === "notes"} onClick={() => setPanel((p) => (p === "notes" ? null : "notes"))} disabled={!hasNotes(slide)} d="M6 4h9l4 4v12H6zM9 11h7M9 15h5" />
        <Btn id={7} label="Scientific details" pressed={panel === "details"} onClick={() => setPanel((p) => (p === "details" ? null : "details"))} disabled={!hasDetails(slide)} d="M12 11v6M12 7.2v.1M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z" />
        <Btn id={8} label="Keyboard shortcuts and more" pressed={panel === "keys"} onClick={() => setPanel((p) => (p === "keys" ? null : "keys"))} d="M5 12h.1M12 12h.1M19 12h.1" />
        <Btn id={9} label={full || immersive ? "Leave full screen" : "Full screen"} pressed={full || immersive} onClick={toggleFull} d={full || immersive ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"} />
      </div>
    </div>
  );

  return (
    <div ref={root} className={`ps${hidden ? " idle" : ""}${reducedMotion ? " still" : ""}${panel ? " has-panel" : ""}`} data-kind={slide.kind} data-slide={n} data-ready={loading ? undefined : ""}
      onPointerDown={onDown} onPointerUp={onUp} aria-roledescription="presentation" aria-label={TITLE}>
      {live && data && (
        <div className="ps-stage" data-on={scene && !loading ? "" : undefined} aria-hidden="true">
          <Suspense fallback={null}>
            <Cinema scene={onStage} prepare={prepare} data={data} earth={tier === "low" ? earth.low : earth.high} active={onStage !== null} playing={playing && !demo} replay={replay} reducedMotion={reducedMotion}
              tier={tier} still={still} onReady={onReady} onProgress={onProgress} onStats={onStats} onLost={onLost} onFrame={onFrame} />
          </Suspense>
        </div>
      )}
      {live && data && onStage === "cubetwin" && <Suspense fallback={null}><Architecture frame={names} /></Suspense>}
      {scene && !live && <img className="ps-still" src={`${stills}/${scene}.webp`} alt={SCENE_NOTES[scene].what} />}
      {loading && <div className="ps-loading" role="status"><span>Preparing the engineering model</span></div>}

      <main className="ps-slide" key={shown} data-kind={view.kind} data-leaving={shown !== n ? "" : undefined} aria-hidden={shown !== n}>
        <SlideText slide={view} onDemo={(href, label) => setDemo({ href, label })} />
      </main>
      <div className="ps-sr" aria-live="polite" aria-atomic="true">{slideLabel(slide)}</div>
      <GamyaaLogo />

      {bar}
      <div className="ps-track" aria-hidden="true" style={{ "--k": (n - 1 + (scene ? progress : 1)) / LAST_SLIDE } as CSSProperties} />

      {panel && (
        <aside className={`ps-panel ps-panel-${panel}`} role="dialog" aria-label={{ notes: "Presenter notes", details: "Scientific details", chapters: "Chapters", keys: "Keyboard shortcuts and more" }[panel]}>
          <button type="button" className="ps-x" data-analytics-id="presentation-button-10" data-analytics-event="feature_use" onClick={() => setPanel(null)} aria-label="Close">×</button>
          {panel === "notes" && <NotesPanel slide={slide} />}
          {panel === "details" && <DetailsPanel slide={slide} />}
          {panel === "chapters" && (
            <nav className="ps-chapters" aria-label="Chapters">
              {[{ n: 0, title: TITLE }, ...CHAPTERS, { n: 16, title: "Live demo" }].map((c) => (
                <button type="button" key={c.n} data-analytics-id="presentation-button-11" data-analytics-event="feature_use" aria-current={c.n === slide.chapter ? "true" : undefined} onClick={() => { go(firstSlideOf(c.n)); setPanel(null); }}>
                  <span>{c.n === 0 || c.n === 16 ? "" : c.n}</span>{c.title}
                </button>
              ))}
            </nav>
          )}
          {panel === "keys" && (
            <>
              <h2>Presenting</h2>
              <div className="ps-actions">
                <button type="button" data-analytics-id="presentation-button-12" data-analytics-event="feature_use" onClick={openPresenter}>Open presenter window</button>
                <button type="button" data-analytics-id="presentation-button-13" data-analytics-event="feature_use" aria-pressed={narration} onClick={() => setNarration((x) => !x)}>{narration ? "Narration on" : "Narration off"}</button>
              </div>
              <dl className="ps-keys">
                {[["→  Space  click", "Next slide"], ["←", "Previous slide"], ["Home  End", "First, last slide"], ["1 4 Enter", "Go to slide 14"], ["F", "Full screen"], ["P", "Pause or resume the animation"], ["R", "Replay the animation"], ["C", "Chapters"], ["N", "Presenter notes"], ["D", "Scientific details"], ["W", "Presenter window"], ["V", "Narration"], ["Esc", "Close, return from the demo"]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
            </>
          )}
        </aside>
      )}

      {notice && (
        <p className="ps-notice" role="status">
          {notice === "hidden" ? "Controls hidden. Tap to show them." : <>This window does not allow full screen. <a href={window.location.href} target="_blank" rel="noopener">Open the presentation in its own window</a></>}
        </p>
      )}

      {demo && (
        <div className="ps-live" role="dialog" aria-modal="true" aria-label={`Live demo: ${demo.label}`}>
          <iframe src={demo.href} title={demo.label} allow="fullscreen" onLoad={(e) => {
            // Same origin: Escape inside the demo also returns to the slide.
            try { e.currentTarget.contentWindow?.addEventListener("keydown", (k) => { if (k.key === "Escape" && !k.defaultPrevented) setDemo(null); }); e.currentTarget.focus(); } catch { /* a page that refuses access still has the button */ }
          }} />
          <button type="button" className="ps-return" data-analytics-id="presentation-button-14" data-analytics-event="feature_use" onClick={() => setDemo(null)} autoFocus>Return to presentation</button>
        </div>
      )}
    </div>
  );
}

function Btn({ id, label, d, onClick, pressed, disabled }: { id: number; label: string; d: string; onClick: () => void; pressed?: boolean; disabled?: boolean }) {
  return (
    <button type="button" data-analytics-id={`presentation-button-${id}`} data-analytics-event="feature_use" aria-label={label} title={label} aria-pressed={pressed} disabled={disabled}
      onClick={(e) => { if (e.detail > 0) e.currentTarget.blur(); onClick(); }}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
    </button>
  );
}
