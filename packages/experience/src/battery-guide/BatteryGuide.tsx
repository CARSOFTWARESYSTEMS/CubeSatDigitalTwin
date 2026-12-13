"use client";
// "How to build Battery Digital Twin for Satellite": the interactive engineering guide of the Battery Digital Twin
// (/subsystems/battery/build). An overview with the six stages, and a lesson page per lesson
// (/subsystems/battery/build/<slug>) laid out as navigation · lesson · lesson facts. Each lesson follows the same
// eleven steps: the shell renders 1–2 (what and why) and 11 (continue); the lesson body (lessons/<stage>.tsx,
// loaded per stage) renders 3–10 with its engine-backed experiment. Progress is kept in this browser only.
// Navigation between lessons stays in the page (history.pushState), so the reader's depth, the bench size
// (?packs=) and the scroll position of the navigation survive; a direct address opens the lesson.
import { Fragment, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type MouseEvent as ReactMouseEvent, type ReactElement, type ReactNode } from "react";
import { hardwareById } from "../../../core/src/hardware/registry";
import { ReleaseButton } from "../battery-twin/ReleaseDialog";
import { GUIDE_PATH, LESSONS, STAGES, lessonHref, lessonsOf, neighbours, routeOf, stageOf, twinHref, type Evidence, type LessonInfo, type StageId } from "./curriculum";
import { EvidenceTags, GuideProvider } from "./parts";
import { LEVELS, LEVEL_HINT, LEVEL_LABEL, useGuideProgress, useLevel, type Level } from "./progress";
import { guideReference } from "./references";
import "../learn/learn.css";
import "../battery-twin/battery-twin.css";
import "./battery-guide.css";

const IN_STANDALONE = import.meta.env.VITE_CUBETWIN_STANDALONE === "1";
const TITLE = "How to build a Battery Digital Twin for a satellite";

// ------------------------------------------------------------------ lesson bodies, one chunk per stage
type Bodies = Record<string, () => ReactElement>;
const LOADERS: Record<StageId, () => Promise<{ default: Bodies }>> = {
  understand: () => import("./lessons/understand"),
  explore: () => import("./lessons/explore"),
  model: () => import("./lessons/model"),
  build: () => import("./lessons/build"),
  experiment: () => import("./lessons/experiment"),
  validate: () => import("./lessons/validate"),
};
const stageBody = (id: StageId): ComponentType<{ slug: string }> => lazy(async () => {
  const m = await LOADERS[id]();
  return { default: function StageBody({ slug }: { slug: string }) { const B = m.default[slug]; return B ? <B /> : <p className="bg-error">This lesson's content is missing.</p>; } };
});
const BODY: Record<StageId, ComponentType<{ slug: string }>> = {
  understand: stageBody("understand"), explore: stageBody("explore"), model: stageBody("model"),
  build: stageBody("build"), experiment: stageBody("experiment"), validate: stageBody("validate"),
};

// ------------------------------------------------------------------ routing
function readPacks(): number | null {
  if (typeof window === "undefined") return null;
  const n = Number(new URLSearchParams(window.location.search).get("packs"));
  return Number.isInteger(n) && n >= 1 && n <= 4 ? n : null;
}
function usePath(): [string, (href: string) => void] {
  const [path, setPath] = useState(() => (typeof window === "undefined" ? GUIDE_PATH : window.location.pathname));
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const go = useCallback((href: string) => {
    const u = new URL(href, window.location.href);
    window.history.pushState(null, "", `${u.pathname}${u.search}${u.hash}`);
    setPath(u.pathname);
    if (u.hash) requestAnimationFrame(() => document.getElementById(decodeURIComponent(u.hash.slice(1)))?.scrollIntoView());
    else window.scrollTo({ top: 0 });
  }, []);
  return [path, go];
}

/** In-page navigation for every guide link (lesson bodies included); other links load normally. */
function onGuideClick(e: ReactMouseEvent, go: (href: string) => void) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
  if (!a || a.target || a.hasAttribute("download")) return;
  const u = new URL(a.href, window.location.href);
  if (u.origin !== window.location.origin) return;
  if (u.pathname !== GUIDE_PATH && !u.pathname.startsWith(`${GUIDE_PATH}/`)) return;
  if (u.pathname === window.location.pathname && u.hash) return; // an anchor on this page
  e.preventDefault();
  go(u.href);
}

/** Whether a media query matches, following changes (viewport resize, rotation). */
function useMedia(query: string): boolean {
  const [m, setM] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return m;
}

// ------------------------------------------------------------------ page
export default function BatteryGuide({ nav }: { nav?: ReactNode }) {
  const [path, go] = usePath();
  const route = useMemo(() => routeOf(path), [path]);
  const [packs] = useState(readPacks);
  const q = packs && packs > 1 ? `?packs=${packs}` : "";
  const [level, setLevel] = useLevel();
  const progress = useGuideProgress();

  useEffect(() => {
    document.title = route.kind === "lesson" ? `${route.lesson.n}. ${route.lesson.title} · Battery Digital Twin guide | CubeTwin` : `${TITLE} | CubeTwin`;
  }, [route]);

  return (
    <div className="bg" onClick={(e) => onGuideClick(e, go)}>
      {nav}
      {route.kind === "overview" && <Overview q={q} packs={packs} level={level} setLevel={setLevel} progress={progress} />}
      {route.kind === "missing" && (
        <main className="bg-missing" id="main">
          <p className="ct-eyebrow">Battery Digital Twin · engineering guide</p>
          <h1 className="ct-h2">No lesson at this address</h1>
          <p className="ct-lede">“{route.slug}” is not one of the guide's 39 lessons.</p>
          <p><a className="ct-btn primary" href={`${GUIDE_PATH}${q}`}>All lessons</a></p>
        </main>
      )}
      {route.kind === "lesson" && <LessonPage key={route.lesson.slug} lesson={route.lesson} q={q} packs={packs} level={level} setLevel={setLevel} progress={progress} />}
    </div>
  );
}

type Progress = ReturnType<typeof useGuideProgress>;

// ------------------------------------------------------------------ overview
const PATTERN: readonly [string, string][] = [
  ["01", "What are we learning?"], ["02", "Why it matters for a satellite"], ["03", "Explore the hardware"], ["04", "The physical principle"],
  ["05", "The mathematical model"], ["06", "Change the inputs"], ["07", "Observe the computed results"], ["08", "Why the results changed"],
  ["09", "The real implementation"], ["10", "Assumptions, limits and evidence"], ["11", "Continue to the next lesson"],
];
const ALL_EVIDENCE: readonly Evidence[] = ["SIMULATED", "NUMERICALLY VERIFIED", "REFERENCE-CELL MODEL", "SYNTHETIC", "EDUCATIONAL CALCULATION", "REPRESENTATIVE PARAMETERS", "CONCEPTUAL MODEL", "REGISTRY GEOMETRY", "FUTURE CONTRACT", "PHYSICAL BATTERY NOT CONNECTED"];

function LevelPicker({ level, setLevel, compact }: { level: Level; setLevel: (l: Level) => void; compact?: boolean }) {
  if (compact) {
    return (
      <div className="ct-seg bg-level" role="radiogroup" aria-label="Depth">
        {LEVELS.map((l) => <button data-analytics-id="battery-guide-button-1" data-analytics-event="feature_use" key={l} type="button" role="radio" aria-checked={level === l} title={LEVEL_HINT[l]} onClick={() => setLevel(l)}>{LEVEL_LABEL[l]}</button>)}
      </div>
    );
  }
  return (
    <div className="ct-levels" role="radiogroup" aria-label="Depth">
      {LEVELS.map((l) => <button data-analytics-id="battery-guide-button-2" data-analytics-event="feature_use" key={l} type="button" role="radio" aria-checked={level === l} onClick={() => setLevel(l)}><b>{LEVEL_LABEL[l]}</b><span>{LEVEL_HINT[l]}</span></button>)}
    </div>
  );
}

function ResetProgress({ progress }: { progress: Progress }) {
  const [ask, setAsk] = useState(false);
  const n = progress.progress.visited.length + progress.progress.done.length;
  if (!n) return null;
  return ask ? (
    <span className="bg-reset" role="group" aria-label="Reset progress">
      <span>Forget which lessons you opened and finished?</span>
      <button data-analytics-id="battery-guide-button-3" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => { progress.reset(); setAsk(false); }}>Reset</button>
      <button data-analytics-id="battery-guide-button-4" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => setAsk(false)}>Keep</button>
    </span>
  ) : <button data-analytics-id="battery-guide-button-5" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => setAsk(true)}>Reset progress</button>;
}

function Overview({ q, packs, level, setLevel, progress }: { q: string; packs: number | null; level: Level; setLevel: (l: Level) => void; progress: Progress }) {
  const p = progress.progress;
  const last = p.last ? LESSONS.find((l) => l.slug === p.last) ?? null : null;
  const first = LESSONS[0]!;
  return (
    <main className="bg-overview" id="main">
      <section data-analytics-section="battery-guide-section-1" className="bg-hero">
        <div className="bg-hero-copy">
          <p className="ct-eyebrow">Battery Digital Twin · engineering guide · 6 stages · {LESSONS.length} lessons</p>
          <h1 className="ct-h1 bg-hero-title">How to build a Battery Digital Twin for a satellite</h1>
          <p className="ct-lede">From the cells of the CT-REF-3U battery pack to a working digital twin: its hardware in 3D, the equations, the code that solves them, and experiments you run here with the same engine as the twin. Nothing is pre-recorded and nothing is presented as measured.</p>
          <div className="bg-hero-actions">
            {last ? <a className="ct-btn primary" href={lessonHref(last, q)}>Continue · {last.n}. {last.title}</a> : <a className="ct-btn primary" href={lessonHref(first, q)}>Start with lesson 1</a>}
            {last && <a className="ct-btn" href={lessonHref(first, q)}>Lesson 1</a>}
            <a className="ct-btn" href={twinHref("operate", packs)}>Open the twin</a>
            <ReleaseButton label="Download the package" small={false} />
          </div>
          <div className="bt-chips">
            <span className="ct-chip data"><i />Mode · Simulation</span>
            <span className="ct-chip"><i />Physical battery · not connected</span>
            <span className="ct-chip"><i />Runs in this browser</span>
          </div>
        </div>
        <aside className="bg-hero-side ct-glass" aria-label="Depth and progress">
          <p className="bg-side-k">Depth</p>
          <LevelPicker level={level} setLevel={setLevel} />
          <p className="bg-side-k">Your progress <span>· this browser only</span></p>
          <div className="bg-progress">
            <div className="bg-progress-bar" role="progressbar" aria-label="Lessons marked done" aria-valuemin={0} aria-valuemax={LESSONS.length} aria-valuenow={p.done.length}>
              <i style={{ width: `${(p.done.length / LESSONS.length) * 100}%` }} />
            </div>
            <p className="bg-small">{p.done.length} of {LESSONS.length} marked done · {p.visited.length} opened</p>
            <ResetProgress progress={progress} />
          </div>
        </aside>
      </section>

      <section data-analytics-section="battery-guide-section-2" className="bg-stages" aria-labelledby="bg-stages-h">
        <h2 className="ct-h2" id="bg-stages-h">Six stages</h2>
        <ol className="bg-stage-grid">
          {STAGES.map((s) => {
            const ls = lessonsOf(s.id);
            const done = ls.filter((l) => p.done.includes(l.slug)).length;
            return (
              <li key={s.id} className="bg-stage-card ct-glass">
                <p className="bg-stage-n ct-mono">Stage {s.n} · {done}/{ls.length} done</p>
                <h3 className="bg-stage-title">{s.title}</h3>
                <p className="bg-stage-q">{s.question}</p>
                <ol className="bg-stage-lessons">
                  {ls.map((l) => (
                    <li key={l.slug}>
                      <a href={lessonHref(l, q)} data-state={p.done.includes(l.slug) ? "done" : p.visited.includes(l.slug) ? "visited" : undefined}>
                        <span className="ct-mono">{String(l.n).padStart(2, "0")}</span><span>{l.title}</span>
                        {p.done.includes(l.slug) && <span className="ct-sr"> (done)</span>}
                      </a>
                    </li>
                  ))}
                </ol>
              </li>
            );
          })}
        </ol>
      </section>

      <section data-analytics-section="battery-guide-section-3" className="bg-about" aria-label="How every lesson works">
        <div>
          <h2 className="ct-h2">Every lesson, the same eleven steps</h2>
          <ol className="bg-pattern">{PATTERN.map(([n, t]) => <li key={n}><span className="ct-mono">{n}</span>{t}</li>)}</ol>
          <p className="bg-p bg-small">The depth you choose decides how much opens by default: Concept keeps equations and code folded, Research adds numerical methods and uncertainty. Every step can still be opened at any depth.</p>
        </div>
        <div>
          <h2 className="ct-h2">What the labels mean</h2>
          <EvidenceTags items={ALL_EVIDENCE} explain />
          <p className="bg-p bg-small">No result in this guide is labelled “experimentally validated”: no measurement of the CT-REF-3U battery exists. Lessons 35–37 show how such evidence would be produced.</p>
          <p className="bg-p bg-small">This is a guide, not a course: there are no accounts, exams or certificates.</p>
        </div>
      </section>
    </main>
  );
}

// ------------------------------------------------------------------ lesson page
function LessonNav({ current, q, progress, open, onToggle }: { current: LessonInfo; q: string; progress: Progress; open: boolean; onToggle: () => void }) {
  const p = progress.progress;
  const listRef = useRef<HTMLElement>(null);
  useEffect(() => { // keep the current lesson in view in the scrolling list
    const el = listRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (el && listRef.current && listRef.current.scrollHeight > listRef.current.clientHeight) {
      const box = listRef.current.getBoundingClientRect(), r = el.getBoundingClientRect();
      if (r.top < box.top || r.bottom > box.bottom) listRef.current.scrollTop += r.top - box.top - box.height / 3;
    }
  }, [current.slug]);
  return (
    <div className="bg-nav" data-open={open}>
      <button data-analytics-id="battery-guide-button-6" data-analytics-event="feature_use" type="button" className="bg-nav-toggle" aria-expanded={open} aria-controls="bg-nav-list" onClick={onToggle}>
        <span className="ct-mono">Stage {stageOf(current.stage).n} · Lesson {current.n} of {LESSONS.length}</span>
        <b>{open ? "Hide lessons" : "All lessons"}</b>
      </button>
      <nav id="bg-nav-list" className="bg-nav-list" aria-label="Lessons" ref={listRef}>
        <a className="bg-nav-home" href={`${GUIDE_PATH}${q}`}>Guide overview</a>
        {STAGES.map((s) => (
          <div key={s.id} className="bg-nav-stage">
            <p className="bg-nav-stage-t"><span className="ct-mono">{s.n}</span>{s.title}</p>
            <ol>
              {lessonsOf(s.id).map((l) => (
                <li key={l.slug}>
                  <a href={lessonHref(l, q)} aria-current={l.slug === current.slug ? "page" : undefined} data-state={p.done.includes(l.slug) ? "done" : p.visited.includes(l.slug) ? "visited" : undefined}>
                    <span className="ct-mono">{String(l.n).padStart(2, "0")}</span><span>{l.title}</span>{p.done.includes(l.slug) && <span className="ct-sr"> (done)</span>}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </nav>
    </div>
  );
}

function LessonFacts({ lesson, packs }: { lesson: LessonInfo; packs: number | null }) {
  return (
    <div className="bg-facts-panel">
      <section data-analytics-section="battery-guide-section-4">
        <h2 className="bg-side-k">Evidence</h2>
        <EvidenceTags items={lesson.evidence} />
      </section>
      {lesson.parts && lesson.parts.length > 0 && (
        <section data-analytics-section="battery-guide-section-5">
          <h2 className="bg-side-k">Hardware in this lesson</h2>
          <ul className="bg-facts-list">
            {lesson.parts.map((id) => {
              const short = id.replace(/^battery[:/]/, ""), name = hardwareById(id)?.name ?? id;
              return <li key={id}><a href={twinHref("hardware", packs, id)}>{name.startsWith(short) ? name : <><span className="ct-mono">{short}</span> {name}</>}</a></li>;
            })}
          </ul>
        </section>
      )}
      <section data-analytics-section="battery-guide-section-6">
        <h2 className="bg-side-k">Implementation</h2>
        <ul className="bg-facts-list">{lesson.sources.map((s) => <li key={s}><code className="ct-mono">{s.split("/").map((part, i) => <Fragment key={i}>{i ? "/" : ""}<wbr />{part}</Fragment>)}</code></li>)}</ul>
        <p className="bg-small">Paths are in the CubeTwin repository and, unchanged, in the downloadable package.</p>
      </section>
      {lesson.refs && lesson.refs.length > 0 && (
        <section data-analytics-section="battery-guide-section-7">
          <h2 className="bg-side-k">Sources</h2>
          <ul className="bg-facts-list">{lesson.refs.map((k) => <li key={k}><a href={`#ref-${k.replace(/\s/g, "")}`}>{k}</a></li>)}</ul>
        </section>
      )}
      <section data-analytics-section="battery-guide-section-8">
        <h2 className="bg-side-k">In the twin</h2>
        <p className="bg-facts-links">
          <a className="ct-btn small" href={twinHref("hardware", packs)}>Hardware</a>
          <a className="ct-btn small" href={twinHref("operate", packs)}>Operate{packs && packs > 1 ? ` · ${packs} packs` : ""}</a>
        </p>
      </section>
    </div>
  );
}

function References({ keys }: { keys: readonly string[] }) {
  if (!keys.length) return null;
  return (
    <section data-analytics-section="battery-guide-section-9" className="bg-step bg-refs" aria-labelledby="bg-refs-h" data-step="refs">
      <h2 className="bg-step-title" id="bg-refs-h">References</h2>
      <ol className="ct-refs">
        {keys.map((k) => {
          const r = guideReference(k);
          return (
            <li key={k} id={`ref-${k.replace(/\s/g, "")}`}>
              <p><b>[{k}]</b> {r ? r.citation : "Reference not found in the register."}
                {r && <span className={`ct-chip ${r.status === "Verified" ? "nominal" : "warning"}`}><i />{r.status}</span>}</p>
              {r && <p className="bg-small">Used for: {r.supports}{r.url && <> · <a href={r.url} target="_blank" rel="noreferrer">{r.url.replace(/^https?:\/\//, "")}</a></>}</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function LessonPage({ lesson, q, packs, level, setLevel, progress }: { lesson: LessonInfo; q: string; packs: number | null; level: Level; setLevel: (l: Level) => void; progress: Progress }) {
  const stage = stageOf(lesson.stage);
  const { prev, next } = neighbours(lesson.slug);
  const done = progress.progress.done.includes(lesson.slug);
  const [navOpen, setNavOpen] = useState(false);
  // Lesson facts: a third column where the viewport has room for it (1280 px and wider), otherwise a drawer
  // opened from the lesson header, so three fixed columns never squeeze the lesson.
  const wide = useMedia("(min-width: 1280px)");
  const [factsOpen, setFactsOpen] = useState(wide);
  useEffect(() => { setFactsOpen(wide); }, [wide]);
  const drawer = factsOpen && !wide;
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setFactsOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);
  const { visit } = progress;
  useEffect(() => { visit(lesson.slug); }, [lesson.slug, visit]);
  const Body = BODY[lesson.stage];
  const ctx = useMemo(() => ({ level, lesson, packs, inPackage: IN_STANDALONE }), [level, lesson, packs]);
  const n2 = (x: number) => String(x).padStart(2, "0");

  return (
    <div className="bg-lesson" data-facts={factsOpen && wide}>
      <LessonNav current={lesson} q={q} progress={progress} open={navOpen} onToggle={() => setNavOpen((v) => !v)} />
      <main className="bg-main" id="main">
        <header className="bg-lesson-head">
          <p className="ct-eyebrow"><a href={`${GUIDE_PATH}${q}`}>Engineering guide</a> · Stage {stage.n} · {stage.title} · Lesson {n2(lesson.n)} of {LESSONS.length}</p>
          <h1 className="bg-lesson-title">{lesson.title}</h1>
          <div className="bg-lesson-ctl">
            <LevelPicker level={level} setLevel={setLevel} compact />
            <button data-analytics-id="battery-guide-button-7" data-analytics-event="study_complete" type="button" className={`ct-btn small bg-done${done ? " on" : ""}`} aria-pressed={done} onClick={() => progress.toggleDone(lesson.slug)}>{done ? "Done ✓" : "Mark as done"}</button>
            <button data-analytics-id="battery-guide-button-8" data-analytics-event="feature_use" type="button" className="ct-btn small bg-facts-toggle" aria-expanded={factsOpen} aria-controls="bg-facts" onClick={() => setFactsOpen((v) => !v)}>{factsOpen ? "Hide lesson facts" : "Lesson facts"}</button>
          </div>
          <p className="bg-level-hint">{LEVEL_LABEL[level]} · {LEVEL_HINT[level]}</p>
        </header>

        <div className="bg-intro">
          <section data-analytics-section="battery-guide-section-10" className="bg-step" data-step="what" aria-labelledby="step-what-title">
            <h2 className="bg-step-title" id="step-what-title">What are we learning?</h2>
            <p className="bg-p bg-big">{lesson.objective}</p>
          </section>
          <section data-analytics-section="battery-guide-section-11" className="bg-step" data-step="why" aria-labelledby="step-why-title">
            <h2 className="bg-step-title" id="step-why-title">Why it matters for a satellite</h2>
            <p className="bg-p bg-big">{lesson.why}</p>
          </section>
        </div>

        <GuideProvider value={ctx}>
          <Suspense fallback={<div className="bg-lab bg-lab-wait" role="status">Loading the lesson…</div>}>
            <Body slug={lesson.slug} />
          </Suspense>
        </GuideProvider>

        <References keys={lesson.refs ?? []} />

        <section data-analytics-section="battery-guide-section-12" className="bg-step bg-continue" data-step="next" aria-labelledby="step-next-title">
          <h2 className="bg-step-title" id="step-next-title">Continue</h2>
          {!done && <p className="bg-p"><button data-analytics-id="battery-guide-button-9" data-analytics-event="study_complete" type="button" className="ct-btn small" onClick={() => progress.toggleDone(lesson.slug)}>Mark this lesson as done</button></p>}
          <nav className="ct-prevnext" aria-label="Previous and next lesson">
            {prev ? <a className="ct-prevnext-l" href={lessonHref(prev, q)}><small>Previous · {n2(prev.n)}</small><b>{prev.title}</b></a> : <span />}
            <a className="ct-prevnext-all" href={`${GUIDE_PATH}${q}`}>All lessons</a>
            {next ? <a className="ct-prevnext-l next" href={lessonHref(next, q)}><small>Next · {n2(next.n)}{next.stage !== lesson.stage ? ` · Stage ${stageOf(next.stage).n} ${stageOf(next.stage).title}` : ""}</small><b>{next.title}</b></a> : <span className="ct-prevnext-l next planned"><small>End of the guide</small><b>This was the last lesson.</b></span>}
          </nav>
        </section>
      </main>
      {drawer && <button data-analytics-id="battery-guide-button-10" data-analytics-event="feature_use" type="button" className="bg-scrim" aria-label="Close lesson facts" tabIndex={-1} onClick={() => setFactsOpen(false)} />}
      {factsOpen && (
        <aside className={`bg-facts-col${drawer ? " drawer" : ""}`} id="bg-facts" aria-label="Lesson facts">
          {drawer && <div className="bg-facts-head"><b>Lesson facts</b><button data-analytics-id="battery-guide-button-11" data-analytics-event="feature_use" type="button" className="ct-btn small" autoFocus onClick={() => setFactsOpen(false)}>Close</button></div>}
          <LessonFacts lesson={lesson} packs={packs} />
        </aside>
      )}
    </div>
  );
}
