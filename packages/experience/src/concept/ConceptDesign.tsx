"use client";
// Concept Design: the film "Satellite Digital Engineering", 49 scenes told on one clock.
//  - Film: plays by itself with narration and captions. Pause it, turn the spacecraft, open the live tool, go on at the same moment.
//  - Presenter: the same scenes, one step at a time. The address (#1 … #49) is the position in both.
//  - Keys: → next · ← back · Home End · 14 ⏎ go to scene 14 · Space pause (film) or next (presenter) · M film or presenter ·
//    P pause · R replay · F full screen · C scenes · N notes · D details · T captions · V narration · E explore · W presenter window · ? keys.
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useAnalyticsEvent } from "../../../analytics/src/react";
import type { CinemaEarth } from "../../../three/src/cinema/sky";
import { FilmClock } from "../../../three/src/concept/clock";
import { captionAt, durationOf, leadOf } from "../../../three/src/concept/cues";
import type { FilmFrame, FilmStats } from "../../../three/src/concept/FilmCanvas";
import { useHash, useReducedMotion, useWebGL } from "../ui/capabilities";
import { BusContext, FrameBus } from "./frames";
import { ACTS, actOf, chapterOf, clampScene, DEMO, labelOf, LAST, parseHash, sceneOf, SCENES, spokenOf, TITLE } from "./manifest";
import { StoryContext } from "./draw/story";
import Overlays from "./Overlays";
import { DetailsPanel, NotesPanel } from "./Panels";
import { useOneVoice } from "../ui/one-voice";
import { Sound } from "./sound";
import { useFilmData } from "./useFilmData";
import "./concept.css";

const Film = lazy(() => import("../../../three/src/concept/FilmCanvas"));
const PresenterView = lazy(() => import("./PresenterView"));

export interface ConceptDesignProps {
  earth: { high: CinemaEarth; low: CinemaEarth };
  /** Folder of the narration and the score, and of the stills shown when WebGL is not available. */
  audio: string;
  stills: string;
}
type Panel = "notes" | "details" | "scenes" | "keys";
export type Mode = "presenter" | "movie";
const IDLE_MS = 2600, CHANNEL = "cubetwin-concept-design";
/** Scenes whose camera stands on the ground or far above it: it turns a little, not all the way round. */
const FIXED = new Set([1, 3, 4, 5, 8, 34, 47, 48, 49]);

type FullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => void };
type FullscreenDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
const fullElement = () => document.fullscreenElement ?? (document as FullscreenDocument).webkitFullscreenElement ?? null;
function deviceTier(): "high" | "medium" | "low" {
  if (!window.matchMedia("(pointer: coarse)").matches) return "high";
  return Math.min(window.innerWidth, window.innerHeight) < 560 ? "low" : "medium";
}
/** A step replaces the address; a jump adds one, so that Back returns to where the viewer was. */
function setAddress(n: number, jump: boolean) {
  const h = `#${n}`; if (window.location.hash === h) return;
  window.history[jump ? "pushState" : "replaceState"](null, "", h); window.dispatchEvent(new HashChangeEvent("hashchange"));
}

export default function ConceptDesign(props: ConceptDesignProps) {
  const presenter = useMemo(() => new URLSearchParams(window.location.search).get("presenter") === "1", []);
  const n = parseHash(useHash()) ?? 1, nRef = useRef(n);
  useLayoutEffect(() => { nRef.current = n; }, [n]);
  const channel = useRef<BroadcastChannel | null>(null);
  const go = useCallback((to: number, quiet = false) => {
    const x = clampScene(to); if (x === nRef.current && parseHash(window.location.hash)) return;
    const jump = Math.abs(x - nRef.current) > 1; nRef.current = x; setAddress(x, jump);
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
  return <Show n={n} go={go} {...props} />;
}

function Show({ n, go, earth, audio, stills }: { n: number; go: (n: number) => void } & ConceptDesignProps) {
  const info = sceneOf(n), chapter = chapterOf(n), act = actOf(n);
  const webgl = useWebGL(), reducedMotion = useReducedMotion(), root = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("presenter"), [playing, setPlaying] = useState(true), [voice, setVoice] = useState(false), [captions, setCaptions] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null), [live, setLive] = useState<readonly [string, string] | null>(null);
  const [idle, setIdle] = useState(false), [full, setFull] = useState(false), [immersive, setImmersive] = useState(false), [lost, setLost] = useState(false), [turning, setTurning] = useState(false);
  const [notice, setNotice] = useState<"window" | "hidden" | "look" | "sound" | "elsewhere" | null>(null);
  const [ready, setReady] = useState<ReadonlySet<number>>(() => new Set());
  const [tier] = useState(deviceTier);
  const [still, setStill] = useState(() => { const v = new URLSearchParams(window.location.search).get("still"); return v === null || v === "" ? null : Math.max(0, +v || 0); });
  const holds = still !== null;
  useEffect(() => { if (holds) Object.assign(window, { __cdSeek: setStill }); }, [holds]);
  const drawn = webgl && !lost, data = useFilmData();
  const clock = useMemo(() => new FilmClock(), []), bus = useMemo(() => new FrameBus(), []), sound = useMemo(() => new Sound(audio, clock, () => { setCaptions(true); setNotice("sound"); }), [audio, clock]);
  const look = useRef({ yaw: 0, pitch: 0, zoom: 1 }), held = useRef(false);
  const movie = mode === "movie", over = panel !== null || live !== null, runs = playing && !live;
  const heard = useRef(voice); useLayoutEffect(() => { heard.current = voice; }, [voice]);
  const now = useRef({ n, movie, runs }); useLayoutEffect(() => { now.current = { n, movie, runs }; });

  // A new scene starts at its beginning. Parent layout effects run after the canvas has taken the new scene, before the next frame.
  useLayoutEffect(() => { clock.seek(0); look.current = { yaw: 0, pitch: 0, zoom: 1 }; setPlaying(true); setNotice((x) => (x === "look" ? null : x)); }, [n, clock]);
  useLayoutEffect(() => { if (runs) { clock.play(); sound.resume(); } else { clock.pause(); sound.pause(); } }, [runs, clock, sound]);
  useEffect(() => { sound.scene(n, voice, n < LAST ? n + 1 : null); }, [n, voice, sound]);
  useEffect(() => { sound.music(movie && voice); }, [movie, voice, sound]);
  useEffect(() => () => sound.dispose(), [sound]);
  useEffect(() => {
    let was = false;
    const f = () => { if (document.hidden) { was = now.current.runs; if (was) { clock.pause(); sound.pause(); } } else if (was && now.current.runs) { clock.play(); sound.resume(); } };
    document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f);
  }, [clock, sound]);

  // The film plays in one window; another that shows the same page goes along without sound.
  const takeVoice = useOneVoice(useCallback(() => { if (!heard.current) return; setMode("presenter"); setVoice(false); setNotice("elsewhere"); }, []));
  const step = useCallback((d: 1 | -1) => go(nRefOf(now) + d), [go]);
  const watch = useCallback((from?: number) => {
    takeVoice(); sound.unlock(); setMode("movie"); setVoice(true); setCaptions(true); setPanel(null); setPlaying(true);
    const to = from ?? now.current.n; if (to !== now.current.n) go(to); else if (clock.t > leadOf(to) * 0.8) clock.seek(0);
  }, [clock, go, sound, takeVoice]);
  const present = useCallback(() => { setMode("presenter"); setVoice(false); }, []);
  const toggleVoice = useCallback(() => { if (!heard.current) { takeVoice(); clock.seek(0); } sound.unlock(); setVoice(!heard.current); }, [clock, sound, takeVoice]);
  const pause = useCallback(() => setPlaying((x) => { setNotice(x && !FIXED.has(now.current.n) ? "look" : null); return !x; }), []);
  const replay = useCallback(() => { clock.seek(0); setPlaying(true); setNotice(null); }, [clock]);
  const explore = useCallback((to?: readonly [string, string]) => { const x = to ?? sceneOf(now.current.n).explore; if (x) setLive(x); }, []);

  // Every drawn frame: the words follow the picture, and in the film the next scene follows this one.
  const line = useRef<HTMLDivElement>(null), caption = useRef<HTMLParagraphElement>(null), said = useRef(-2);
  const advance = useCallback((scene: number, t: number) => {
    const D = durationOf(scene); line.current?.style.setProperty("--k", Math.min(1, t / D).toFixed(4));
    const i = captionAt(scene, t), c = caption.current;
    if (c && said.current !== scene * 100 + i) { said.current = scene * 100 + i; c.textContent = i >= 0 ? spokenOf(scene)[i] ?? "" : ""; c.hidden = i < 0; }
    if (now.current.movie && now.current.runs && scene === now.current.n && scene < DEMO && t >= D - 0.02) go(scene + 1);
  }, [go]);
  const onFrame = useCallback((f: FilmFrame) => {
    if (!held.current && now.current.runs) { const l = look.current, k = Math.abs(l.yaw) + Math.abs(l.pitch) + Math.abs(l.zoom - 1); look.current = k < 0.002 ? { yaw: 0, pitch: 0, zoom: 1 } : { yaw: l.yaw * 0.9, pitch: l.pitch * 0.9, zoom: 1 + (l.zoom - 1) * 0.9 }; }
    bus.emit(f); advance(f.n, f.t);
  }, [bus, advance]);
  useEffect(() => { said.current = -2; }, [captions, n]);
  // Without WebGL the stills take the place of the canvas, and the page moves the clock itself.
  useEffect(() => {
    if (drawn) return; let id = 0;
    const f = (ts: number) => { advance(now.current.n, clock.advance(ts)); id = requestAnimationFrame(f); };
    id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
  }, [drawn, clock, advance]);
  // Reduced motion holds each scene's main moment; in the film the voice still runs, and the scenes follow it.
  useEffect(() => {
    if (!drawn || !reducedMotion) return; let id = 0;
    const f = (ts: number) => { advance(now.current.n, clock.advance(ts)); id = requestAnimationFrame(f); };
    id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
  }, [drawn, reducedMotion, clock, advance]);

  const toggleFull = useCallback(() => {
    const el = root.current as FullscreenElement | null, doc = document as FullscreenDocument; if (!el) return;
    setNotice(null);
    if (fullElement()) { void (doc.exitFullscreen ?? doc.webkitExitFullscreen)?.call(doc); return; }
    if (immersive) { setImmersive(false); return; }
    let done = false;
    const refused = () => { if (done || fullElement()) return; done = true; if (window.matchMedia("(pointer: coarse)").matches) { setImmersive(true); setIdle(true); setNotice("hidden"); } else setNotice("window"); };
    const ask = el.requestFullscreen ?? el.webkitRequestFullscreen;
    if (!ask || doc.fullscreenEnabled === false) { refused(); return; }
    window.setTimeout(refused, 900);
    try { (ask.call(el) as Promise<void> | undefined)?.catch?.(refused); } catch { refused(); }
  }, [immersive]);
  useEffect(() => { if (!notice) return; const id = window.setTimeout(() => setNotice(null), notice === "window" ? 9000 : 3600); return () => window.clearTimeout(id); }, [notice]);
  useEffect(() => {
    const f = () => { setFull(!!fullElement()); if (fullElement()) setNotice(null); };
    document.addEventListener("fullscreenchange", f); document.addEventListener("webkitfullscreenchange", f);
    return () => { document.removeEventListener("fullscreenchange", f); document.removeEventListener("webkitfullscreenchange", f); };
  }, []);
  const openPresenter = useCallback(() => { window.open(`${window.location.pathname}?presenter=1${window.location.hash || "#1"}`, "cubetwin-concept-design-presenter", "width=1180,height=820"); }, []);

  const timer = useRef(0);
  const wake = useCallback(() => { setIdle(false); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setIdle(true), IDLE_MS); }, []);
  useEffect(() => {
    timer.current = window.setTimeout(() => setIdle(true), IDLE_MS + 1200); let x = -1, y = -1;
    const move = (e: PointerEvent) => { if (e.pointerType === "mouse" && Math.hypot(e.clientX - x, e.clientY - y) > 3) { x = e.clientX; y = e.clientY; wake(); } };
    window.addEventListener("pointermove", move);
    return () => { window.removeEventListener("pointermove", move); window.clearTimeout(timer.current); };
  }, [wake]);

  const digits = useRef("");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (live) { if (e.key === "Escape") setLive(null); return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null, k = e.key, l = k.toLowerCase();
      if (el?.closest("input, select, textarea, dialog") || (el?.closest("button, a") && (k === " " || k === "Enter"))) return;
      if (/^[0-9]$/.test(k)) { digits.current = (digits.current + k).slice(-2); return; }
      const typed = digits.current; digits.current = ""; const toggle = (p: Panel) => setPanel((x) => (x === p ? null : p));
      if (k === "Enter" && typed) go(+typed);
      else if (k === " ") { e.preventDefault(); if (movie) pause(); else step(1); }
      else if (["ArrowRight", "ArrowDown", "PageDown", "Enter"].includes(k)) { e.preventDefault(); step(1); }
      else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(k)) { e.preventDefault(); step(-1); }
      else if (k === "Home") { e.preventDefault(); go(1); } else if (k === "End") { e.preventDefault(); go(LAST); }
      else if (k === "Escape") { setPanel(null); setImmersive(false); }
      else if (l === "f") toggleFull(); else if (l === "p" || l === "k") pause(); else if (l === "r") replay(); else if (l === "m") { if (movie) present(); else watch(); }
      else if (l === "n") toggle("notes"); else if (l === "d") toggle("details"); else if (l === "c") toggle("scenes"); else if (l === "t") setCaptions((x) => !x);
      else if (l === "v") toggleVoice(); else if (l === "e") explore(); else if (l === "w") openPresenter(); else if (k === "?") toggle("keys"); else return;
      if (idle && !movie) return; if (l === "p" || k === " ") wake();
    };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, [live, movie, idle, go, step, pause, replay, present, watch, toggleFull, toggleVoice, explore, openPresenter, wake]);

  // Reading stops the film; closing the page of notes lets it go on.
  const before = useRef(false);
  useEffect(() => { if (!movie || (panel !== "notes" && panel !== "details")) return; before.current = now.current.runs; setPlaying(false); return () => { if (before.current) setPlaying(true); }; }, [panel, movie]);

  // Mouse: a drag pauses and turns the picture, a click is the next scene (presenter) or pause (film).
  // Touch: a swipe changes the scene, a drag turns a paused picture, a tap shows or hides the controls.
  const down = useRef<{ x: number; y: number; type: string; yaw: number; pitch: number; moved: boolean; turn: boolean } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button, a, .cd-panel, .cd-bar, .cd-notice, .cd-live")) { down.current = null; return; }
    down.current = { x: e.clientX, y: e.clientY, type: e.pointerType, yaw: look.current.yaw, pitch: look.current.pitch, moved: false, turn: e.pointerType === "mouse" || !playing };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = down.current; if (!d || !d.turn || reducedMotion || !drawn) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 8) return;
    if (!d.moved) { d.moved = true; held.current = true; setPlaying(false); setTurning(true); setNotice(null); }
    const far = FIXED.has(n) ? 0.22 : 3.4, up = FIXED.has(n) ? 0.06 : 0.85, w = Math.max(400, window.innerWidth);
    look.current = { ...look.current, yaw: clamp(d.yaw - (dx / w) * 4.2, -far, far), pitch: clamp(d.pitch + (dy / w) * 3.4, -up, up) };
  };
  const onUp = (e: React.PointerEvent) => {
    const d = down.current; down.current = null; held.current = false; setTurning(false); if (!d || live) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y; if (d.moved) return;
    if (d.type !== "mouse" && Math.abs(dx) > 44 && Math.abs(dx) > 1.3 * Math.abs(dy)) { step(dx < 0 ? 1 : -1); return; }
    if (Math.hypot(dx, dy) > 8) return; if (panel) { setPanel(null); return; }
    if (d.type === "mouse") { if (e.button !== 0) return; if (movie) { pause(); wake(); } else if (!playing) setPlaying(true); else step(1); } else if (idle) wake(); else setIdle(true);
  };
  useEffect(() => {
    const el = root.current; if (!el) return;
    const f = (e: WheelEvent) => { if ((e.target as HTMLElement).closest(".cd-panel, .cd-live")) return; e.preventDefault(); if (now.current.runs || FIXED.has(now.current.n)) return; look.current = { ...look.current, zoom: clamp(look.current.zoom * Math.exp(e.deltaY * 0.0012), 0.55, 2.2) }; };
    el.addEventListener("wheel", f, { passive: false }); return () => el.removeEventListener("wheel", f);
  }, []);

  useAnalyticsEvent("section_view", { section_name: `concept-design-${chapter.n === 0 ? "opening" : chapter.n === 16 ? "closing" : `chapter-${chapter.n}`}` });
  const onReady = useCallback((x: number) => setReady((r) => (r.has(x) ? r : new Set(r).add(x))), []);
  const onStats = useCallback((x: FilmStats) => { (window as unknown as { __cdFilm?: FilmStats }).__cdFilm = x; }, []), onLost = useCallback(() => setLost(true), []);
  const loading = drawn && !(ready.has(n) && data), hidden = idle && !over && n !== 1 && n !== DEMO, next = n < LAST ? n + 1 : null;
  const bar = (
    <div className="cd-bar" role="toolbar" aria-label="Film controls" onFocus={wake}>
      <Timeline n={n} go={go} fill={line} />
      <div className="cd-row">
        <div className="cd-where"><b>{n}</b><span>/ {LAST}</span><em>{act.title} · {info.name}</em></div>
        <div className="cd-buttons">
          <Btn id={1} label="Previous scene" onClick={() => step(-1)} disabled={n === 1} d="M15 5l-7 7 7 7" />
          <Btn id={2} label={playing ? "Pause" : "Play"} onClick={pause} disabled={reducedMotion && !movie} d={playing ? "M9 6v12M15 6v12" : "M8 5.5v13l11-6.5z"} />
          <Btn id={3} label="Next scene" onClick={() => step(1)} disabled={n === LAST} d="M9 5l7 7-7 7" />
          <Btn id={4} label="Replay scene" onClick={replay} d="M5 12a7 7 0 1 0 2.3-5.2M5 4.5v4h4" wide />
          <button type="button" className="cd-mode" data-analytics-id="concept-design-button-5" data-analytics-event="feature_use" onClick={(e) => { e.currentTarget.blur(); if (movie) present(); else watch(); }} aria-label={movie ? "Change to presenter mode" : "Play as a film with narration"}><span className="cd-long">{movie ? "Presenter mode" : "Play as film"}</span><span className="cd-short">{movie ? "Present" : "Film"}</span></button>
          <Btn id={6} label={voice ? "Narration off" : "Narration on"} pressed={voice} onClick={toggleVoice} d={voice ? "M4 9.5v5h3.5L12 18V6L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" : "M4 9.5v5h3.5L12 18V6L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"} />
          <Btn id={7} label="Captions" pressed={captions} onClick={() => setCaptions((x) => !x)} d="M4 6h16v12H4zM7.5 11h4M7.5 14.5h6M14.5 11h2M16.5 14.5h.1" wide />
          <Btn id={8} label="Scenes" pressed={panel === "scenes"} onClick={() => setPanel((p) => (p === "scenes" ? null : "scenes"))} d="M5 7h14M5 12h14M5 17h9" />
          <Btn id={9} label={info.explore ? `Explore live: ${info.explore[1]}` : "Explore live"} onClick={() => explore()} disabled={!info.explore} d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5" wide />
          <Btn id={10} label="Presenter notes" pressed={panel === "notes"} onClick={() => setPanel((p) => (p === "notes" ? null : "notes"))} d="M6 4h9l4 4v12H6zM9 11h7M9 15h5" wide />
          <Btn id={11} label="Scientific details" pressed={panel === "details"} onClick={() => setPanel((p) => (p === "details" ? null : "details"))} d="M12 11v6M12 7.2v.1M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z" />
          <Btn id={12} label="Keyboard shortcuts and more" pressed={panel === "keys"} onClick={() => setPanel((p) => (p === "keys" ? null : "keys"))} d="M5 12h.1M12 12h.1M19 12h.1" />
          <Btn id={13} label={full || immersive ? "Leave full screen" : "Full screen"} pressed={full || immersive} onClick={toggleFull} d={full || immersive ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"} />
        </div>
      </div>
    </div>
  );

  return (
    <BusContext.Provider value={bus}>
      <div ref={root} className={`cd${hidden ? " idle" : ""}${reducedMotion ? " still" : ""}${panel ? " has-panel" : ""}`} data-scene={n} data-mode={mode} data-paused={!playing ? "" : undefined} data-turning={turning ? "" : undefined} data-caption={captions && spokenOf(n).length ? "" : undefined} data-ready={loading ? undefined : ""}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { down.current = null; held.current = false; setTurning(false); }} aria-roledescription="film" aria-label={TITLE}>
        {drawn && data && (
          <div className="cd-stage" data-on={!loading ? "" : undefined} aria-hidden="true">
            <Suspense fallback={null}>
              <Film n={n} next={next} data={data} earth={tier === "low" ? earth.low : earth.high} clock={clock} movie={movie} reducedMotion={reducedMotion} tier={tier} still={still} look={look} onReady={onReady} onFrame={onFrame} onStats={onStats} onLost={onLost} />
            </Suspense>
          </div>
        )}
        {!drawn && <img className="cd-still" src={`${stills}/${String(n).padStart(2, "0")}.webp`} alt={info.what} />}
        {loading && n !== 1 && <div className="cd-loading" role="status">Preparing the scene</div>}
        <StoryContext.Provider value={data?.story ?? null}><Overlays key={n} n={n} drawn={drawn} movie={movie} onWatch={watch} onPresent={() => { present(); go(2); }} onNext={() => step(1)} onExplore={explore} /></StoryContext.Provider>
        <div className="cd-sr" aria-live="polite" aria-atomic="true">{labelOf(info)}</div>
        <img className="cd-logo" src="/brand/gamyaa/gamyaa-logo-light.svg" alt="Gamyaa" width={2516} height={1968} draggable={false} />
        {captions && <p className="cd-caption" ref={caption} hidden />}
        {bar}
        {panel && (
          <aside className="cd-panel" role="dialog" aria-label={{ notes: "Presenter notes", details: "Scientific details", scenes: "Scenes", keys: "Keyboard shortcuts and more" }[panel]}>
            <button type="button" className="cd-x" data-analytics-id="concept-design-button-14" data-analytics-event="feature_use" onClick={() => setPanel(null)} aria-label="Close">×</button>
            {panel === "notes" && <NotesPanel n={n} />}
            {panel === "details" && <DetailsPanel n={n} onExplore={explore} />}
            {panel === "scenes" && <SceneList n={n} pick={(x) => { go(x); setPanel(null); }} />}
            {panel === "keys" && (
              <>
                <h2>Controls</h2>
                <div className="cd-actions">
                  <button type="button" data-analytics-id="concept-design-button-15" data-analytics-event="feature_use" onClick={() => watch(1)}>Watch from the beginning</button>
                  <button type="button" className="cd-large" data-analytics-id="concept-design-button-16" data-analytics-event="feature_use" onClick={openPresenter}>Open presenter window</button>
                  <button type="button" className="cd-small" aria-pressed={captions} data-analytics-id="concept-design-button-30" data-analytics-event="feature_use" onClick={() => setCaptions((x) => !x)}>{captions ? "Captions off" : "Captions on"}</button>
                  <button type="button" className="cd-small" data-analytics-id="concept-design-button-31" data-analytics-event="feature_use" onClick={() => setPanel("notes")}>Presenter notes</button>
                  <button type="button" className="cd-small" data-analytics-id="concept-design-button-32" data-analytics-event="feature_use" onClick={() => { setPanel(null); replay(); }}>Replay this scene</button>
                  {info.explore && <button type="button" className="cd-small" data-analytics-id="concept-design-button-33" data-analytics-event="feature_use" onClick={() => { setPanel(null); explore(); }}>Explore live: {info.explore[1]}</button>}
                </div>
                <dl className="cd-keys cd-touch">{TOUCH.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
                <dl className="cd-keys cd-typed">{KEYS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
                <p className="cd-credit">Narration by a synthetic voice. Music and sounds made for this film. Earth imagery: NASA. The valley is fictional.</p>
              </>
            )}
          </aside>
        )}
        {notice && <p className="cd-notice" role="status">{notice === "hidden" ? "Controls hidden. Tap to show them." : notice === "look" ? "Paused. Drag to look around; play to go on." : notice === "sound" ? "The narration could not be loaded. Captions are on." : notice === "elsewhere" ? "The film is playing in another window. This one follows it without sound." : <>This window does not allow full screen. <a href={window.location.href} target="_blank" rel="noopener">Open Concept Design in its own window</a></>}</p>}
        {live && (
          <div className="cd-live" role="dialog" aria-modal="true" aria-label={`Live: ${live[1]}`}>
            <iframe src={live[0]} title={live[1]} allow="fullscreen" onLoad={(e) => { try { e.currentTarget.contentWindow?.addEventListener("keydown", (k) => { if (k.key === "Escape" && !k.defaultPrevented) setLive(null); }); e.currentTarget.focus(); } catch { /* the button remains */ } }} />
            <button type="button" className="cd-return" data-analytics-id="concept-design-button-17" data-analytics-event="feature_use" onClick={() => setLive(null)} autoFocus>Return to scene {n}</button>
          </div>
        )}
      </div>
    </BusContext.Provider>
  );
}
const nRefOf = (r: { current: { n: number } }) => r.current.n, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const TOUCH: readonly (readonly [string, string])[] = [["Swipe", "Next or previous scene"], ["Tap", "Show or hide the controls"], ["Pause, then drag", "Look around"]];
const KEYS: readonly (readonly [string, string])[] = [["→", "Next scene"], ["←", "Previous scene"], ["Space", "Pause or play in the film; next scene when presenting"], ["M", "Film or presenter mode"], ["Home  End", "First, last scene"], ["1 4 Enter", "Go to scene 14"], ["P", "Pause or play"], ["R", "Replay the scene"], ["F", "Full screen"], ["C", "Scenes"], ["N", "Presenter notes"], ["D", "Scientific details"], ["T", "Captions"], ["V", "Narration"], ["E", "Explore the live tool of this scene"], ["W", "Presenter window"], ["Drag, wheel", "Look around while paused"], ["Esc", "Close, return to the scene"]];

/** One stroke per scene, in five acts; the width follows the scene's length. */
function Timeline({ n, go, fill }: { n: number; go: (n: number) => void; fill: React.RefObject<HTMLDivElement | null> }) {
  const [tip, setTip] = useState<{ n: number; x: number } | null>(null), box = useRef<HTMLDivElement>(null);
  const point = (x: number, e: { currentTarget: HTMLElement }) => { const r = e.currentTarget.getBoundingClientRect(), b = box.current!.getBoundingClientRect(); setTip({ n: x, x: clamp(r.left + r.width / 2 - b.left, 90, b.width - 90) }); };
  return (
    <div className="cd-line" ref={(e) => { box.current = e; fill.current = e; }} onPointerLeave={() => setTip(null)}>
      {ACTS.map((a) => (
        <div className="cd-act" key={a.n} role="group" aria-label={`Act ${a.n}: ${a.title}`} style={{ flex: `${SCENES.slice(a.from - 1, a.to).reduce((x, y) => x + Math.sqrt(durationOf(y.n)), 0)} 1 0` }}>
          {SCENES.slice(a.from - 1, a.to).map((x) => (
            <button type="button" key={x.n} tabIndex={x.n === n ? 0 : -1} data-analytics-id="concept-design-button-18" data-analytics-event="feature_use" data-past={x.n < n ? "" : undefined} aria-current={x.n === n ? "true" : undefined} aria-label={`Scene ${x.n}: ${x.name}`} style={{ flexGrow: Math.sqrt(durationOf(x.n)), ...(x.n === n ? {} : { "--k": 0 }) } as CSSProperties}
              onPointerEnter={(e) => point(x.n, e)} onFocus={(e) => point(x.n, e)} onBlur={() => setTip(null)} onClick={(e) => { if (e.detail > 0) e.currentTarget.blur(); go(x.n); }}><i /></button>
          ))}
        </div>
      ))}
      {tip && <span className="cd-tip" style={{ left: tip.x }}><b>{tip.n}</b>{SCENES[tip.n - 1]!.name}</span>}
    </div>
  );
}

function SceneList({ n, pick }: { n: number; pick: (n: number) => void }) {
  const at = useRef<HTMLButtonElement>(null); useEffect(() => { const e = at.current, page = e?.closest<HTMLElement>(".cd-panel"); if (e && page) page.scrollTop += e.getBoundingClientRect().top - page.getBoundingClientRect().top - page.clientHeight / 2; }, []);
  return (
    <nav className="cd-scenes" aria-label="Scenes">
      <h2>{TITLE}</h2>
      {ACTS.map((a) => (
        <div key={a.n}>
          <h3>Act {a.n}. {a.title}<span>{Math.round(SCENES.slice(a.from - 1, a.to).reduce((x, y) => x + (y.n >= DEMO ? 0 : durationOf(y.n)), 0) / 60)} min</span></h3>
          {SCENES.slice(a.from - 1, a.to).map((x) => <button type="button" key={x.n} ref={x.n === n ? at : undefined} data-analytics-id="concept-design-button-19" data-analytics-event="feature_use" aria-current={x.n === n ? "true" : undefined} onClick={() => pick(x.n)}><span>{x.n}</span>{x.name}</button>)}
        </div>
      ))}
    </nav>
  );
}

function Btn({ id, label, d, onClick, pressed, disabled, wide }: { id: number; label: string; d: string; onClick: () => void; pressed?: boolean; disabled?: boolean; /** Left out on a phone. */ wide?: boolean }) {
  return (
    <button type="button" data-analytics-id={`concept-design-button-${id}`} data-analytics-event="feature_use" data-wide={wide ? "" : undefined} aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={(e) => { if (e.detail > 0) e.currentTarget.blur(); onClick(); }}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
    </button>
  );
}
