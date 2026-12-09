"use client";
// The Research Study shell. Every study is one component that owns its simulation state and
// renders eight <Stage>s inside this shell; the shell supplies everything that must behave
// identically in all 36 studies:
//
//   opening (cinematic hero + research question) → research objectives, evidence status, depth
//   → sticky study bar (stage rail, depth) → continuous journey (sticky visual | narrative)
//   → self-assessment → explicit completion → model fidelity and limitations (cards from the model
//   registry) → reproducibility → scientific references → previous / next study.
//
// The eight stages follow a research structure: research question, observation, scientific
// fundamentals, governing equations (physics and mathematical model), computational
// implementation, engineering experiment, verification, open questions. Stage ids stay as they
// were (wonder … research) so deep links and stored progress keep working.
// Depth levels (Concept, Engineering, Research) only change what is shown: study state lives in the
// study component, so switching level never resets a simulation or a chart.
// Deep links: /research/<slug>#<stage> (and the R1 form #stage-<n>). The URL follows the stage in
// view (replaceState), progress records the furthest stage reached, and Continue resumes there.
// The internal names (LessonShell, lesson, chapter) are kept; readers see Research Study and Module.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { MODEL_REGISTRY, MATURITY_STATEMENT } from "@cubetwin/core";
import { Icon } from "../design/icons";
import { Tex } from "../ui/primitives";
import { chapterOf, lessonHref, LESSONS, moduleLabel, neighbours, RESEARCH_HREF, studyLabel, type LessonInfo } from "./curriculum";
import { isComplete, progress, STAGE_IDS, useProgress, type StageId } from "./progress";
import { referenceByKey, type Reference } from "./references";

export type Level = "concept" | "engineering" | "research";
export const LEVELS: readonly Level[] = ["concept", "engineering", "research"];
const LEVEL_LABEL: Record<Level, string> = { concept: "Concept", engineering: "Engineering", research: "Research" };
const LEVEL_HINT: Record<Level, string> = {
  concept: "Intuition first: pictures, experiments, plain words",
  engineering: "Adds the equations, worked numbers and the real code",
  research: "Adds assumptions, uncertainty, verification and limits",
};
/** Each stage's place in the research structure (the stage kicker and the rail). */
export const STAGE_NAME: Record<StageId, string> = {
  wonder: "Research question", observe: "Observation", understand: "Scientific fundamentals", derive: "Governing equations",
  implement: "Computational implementation", experiment: "Engineering experiment", validate: "Verification", research: "Open questions",
};
/** The same, shortened for the sticky stage rail. */
export const STAGE_SHORT: Record<StageId, string> = {
  wonder: "Question", observe: "Observation", understand: "Fundamentals", derive: "Equations",
  implement: "Implementation", experiment: "Experiment", validate: "Verification", research: "Open questions",
};

/* ------------------------------------------------------------------ depth level (persisted, shared by all studies) */
const LEVEL_KEY = "cubetwin.level";
const levelListeners = new Set<() => void>();
function readLevel(): Level {
  try { const v = window.localStorage.getItem(LEVEL_KEY); return v === "concept" || v === "research" ? v : "engineering"; } catch { return "engineering"; }
}
function useLevel(): [Level, (l: Level) => void] {
  const level = useSyncExternalStore((cb) => { levelListeners.add(cb); return () => levelListeners.delete(cb); }, readLevel, () => "engineering" as Level);
  const set = useCallback((l: Level) => { try { window.localStorage.setItem(LEVEL_KEY, l); } catch { /* private mode */ } levelListeners.forEach((f) => f()); }, []);
  return [level, set];
}

/* ------------------------------------------------------------------ context */
interface LessonContext { level: Level; active: StageId; info: LessonInfo }
const Ctx = createContext<LessonContext | null>(null);
export function useLesson(): LessonContext {
  const c = useContext(Ctx);
  if (!c) throw new Error("useLesson() must be used inside a LessonShell.");
  return c;
}
const rank = (l: Level) => LEVELS.indexOf(l);

/** Content shown from a level upwards (e.g. equations from Engineering). */
export function AtLevel({ min, children }: { min: Level; children: ReactNode }) {
  const { level } = useLesson();
  return rank(level) >= rank(min) ? <>{children}</> : null;
}

/** Content shown at exactly one level (e.g. a Concept-level summary that Engineering replaces). */
export function OnlyAt({ level, children }: { level: Level; children: ReactNode }) {
  const c = useLesson();
  return c.level === level ? <>{children}</> : null;
}

/** One stage of the journey. The stage's name, number and anchor come from the shell. */
export function Stage({ id, title, lead, children }: { id: StageId; title: string; lead?: ReactNode; children: ReactNode }) {
  const n = STAGE_IDS.indexOf(id) + 1;
  return (
    <section data-analytics-section="lesson-shell-section-1" id={id} className="ct-st" data-stage={id} aria-labelledby={`${id}-title`}>
      <header className="ct-st-head">
        <p className="ct-st-kicker"><span>{String(n).padStart(2, "0")}</span>{STAGE_NAME[id]}</p>
        <h2 id={`${id}-title`} className="ct-h2">{title}</h2>
        {lead && <p className="ct-lede">{lead}</p>}
      </header>
      <div className="ct-st-body">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ knowledge check */
export interface Question {
  id: string;
  prompt: ReactNode;
  options: ReactNode[];
  answer: number;
  /** Why the right answer is right (shown after any answer). */
  explain: ReactNode;
}

function KnowledgeCheck({ slug, questions }: { slug: string; questions: Question[] }) {
  const p = useProgress();
  const answers = p.lessons[slug]?.answers ?? {};
  return (
    <ol className="ct-quiz">
      {questions.map((q, qi) => {
        const chosen = answers[q.id];
        const done = chosen !== undefined;
        const right = chosen === q.answer;
        return (
          <li key={q.id} className="ct-quiz-q">
            <p className="ct-quiz-prompt"><span>{qi + 1}</span>{q.prompt}</p>
            <div className="ct-quiz-options" role="radiogroup" aria-label={`Question ${qi + 1}`}>
              {q.options.map((o, oi) => {
                const state = !done ? "" : oi === q.answer ? (oi === chosen ? " right" : " key") : oi === chosen ? " wrong" : "";
                return (
                  <button data-analytics-id="lesson-shell-button-1" data-analytics-event="feature_use" key={oi} type="button" role="radio" aria-checked={chosen === oi} className={`ct-quiz-opt${state}`} onClick={() => progress.answer(slug, q.id, oi)}>
                    <i aria-hidden="true">{String.fromCharCode(65 + oi)}</i><span>{o}</span>
                    {state === " right" && <em>Correct</em>}{state === " wrong" && <em>Not quite</em>}{state === " key" && <em>Answer</em>}
                  </button>
                );
              })}
            </div>
            {done && <div className={`ct-quiz-explain ${right ? "right" : "wrong"}`} role="status"><b>{right ? "Correct." : "Look again."}</b> {q.explain}</div>}
          </li>
        );
      })}
    </ol>
  );
}

/* ------------------------------------------------------------------ models and references */
function ModelCards({ ids }: { ids: string[] }) {
  const cards = ids.map((id) => MODEL_REGISTRY.find((m) => m.id === id)).filter((m): m is (typeof MODEL_REGISTRY)[number] => !!m);
  if (!cards.length) return null;
  return (
    <div className="ct-models">
      {cards.map((m) => (
        <details key={m.id} className="ct-model">
          <summary data-analytics-id="lesson-shell-summary-1" data-analytics-event="feature_open">
            <span className="ct-mono">{m.id}</span><b>{m.name}</b>
            <span className="ct-chip data">v{m.version}</span><span className="ct-chip nominal"><i />{m.verification}</span><span className="ct-chip">validation: none</span>
          </summary>
          <div className="ct-model-body">
            <p><b>Intended use.</b> {m.intendedUse}</p>
            <div className="ct-model-eq">{m.equations.map((e) => <Tex key={e} block>{e}</Tex>)}</div>
            <div className="ct-grid-2">
              <div><h4>Assumptions</h4><ul>{m.assumptions.map((a) => <li key={a}>{a}</li>)}</ul></div>
              <div><h4>Limitations</h4><ul>{m.limitations.map((a) => <li key={a}>{a}</li>)}</ul></div>
            </div>
            <p className="ct-small">Specification <span className="ct-mono">{m.spec}</span> · TypeScript <span className="ct-mono">{m.sourceTs}</span> · Python <span className="ct-mono">{m.sourcePy}</span></p>
          </div>
        </details>
      ))}
    </div>
  );
}

export interface ExtraReference { key: string; citation: string; supports: string; status: "Verified" | "Partly verified" | "Not yet verified"; url?: string }

function References({ keys, extra }: { keys: string[]; extra?: ExtraReference[] }) {
  const list: (Reference | ExtraReference)[] = [...keys.map((k) => referenceByKey(k)).filter((r): r is Reference => !!r), ...(extra ?? [])];
  return (
    <ol className="ct-refs">
      {list.map((r) => (
        <li key={r.key}>
          <p>{r.url ? <a className="ct-link" href={r.url} target="_blank" rel="noopener noreferrer">{r.citation}</a> : r.citation}</p>
          <p className="ct-small">{r.supports} <span className={`ct-chip ${r.status === "Verified" ? "nominal" : "warning"}`}>{r.status}</span></p>
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------------------------ evidence status */
/** What this study's results are, and are not: computed from the model registry, never typed. */
function EvidenceStatus({ models }: { models: string[] }) {
  const cards = models.map((id) => MODEL_REGISTRY.find((m) => m.id === id)).filter((m): m is (typeof MODEL_REGISTRY)[number] => !!m);
  const verified = cards.filter((m) => m.verification !== "specified").length;
  const validated = cards.filter((m) => m.validation !== "none").length;
  return (
    <ul className="ct-evidence">
      <li data-state="yes"><Icon.Check /><span><b>Simulation-based investigation.</b> Every value is computed by the CubeTwin engine; all data are simulated.</span></li>
      {cards.length > 0 && <li data-state={verified === cards.length ? "yes" : "partial"}><Icon.Check /><span><b>Numerically verified models.</b> {verified} of {cards.length} engine models used here are verified against independent fixtures.</span></li>}
      <li data-state="no"><i aria-hidden="true" /><span><b>Experimentally validated: {validated ? `${validated} models` : "no"}.</b> No measured data from a physical spacecraft is compared here.</span></li>
      <li data-state="no"><i aria-hidden="true" /><span><b>Hardware-connected Digital Twin: no.</b> No physical spacecraft is connected (internal maturity M2).</span></li>
    </ul>
  );
}

/* ------------------------------------------------------------------ the shell */
export interface LessonShellProps {
  info: LessonInfo;
  /** The research objectives: what the reader will be able to do. */
  objectives: string[];
  /** One-paragraph promise under the question. */
  summary: ReactNode;
  /** The opening scene (full-bleed, cinematic). */
  hero: ReactNode;
  /** Interactive controls on the opening scene (the two attitude conditions etc.). */
  heroPanel?: ReactNode;
  /** The sticky visual of the journey, given the stage in view. */
  visual: (active: StageId) => ReactNode;
  /** The eight stages. */
  children: ReactNode;
  questions: Question[];
  models: string[];
  references: string[];
  extraReferences?: ExtraReference[];
  /** Typical time to complete. */
  duration: string;
}

export default function LessonShell({ info, objectives, summary, hero, heroPanel, visual, children, questions, models, references, extraReferences, duration }: LessonShellProps) {
  const [level, setLevel] = useLevel();
  const [active, setActive] = useState<StageId>("wonder");
  const p = useProgress();
  const lp = p.lessons[info.slug];
  const chapter = chapterOf(info);
  const { prev, next } = neighbours(info.n);
  const journey = useRef<HTMLDivElement>(null);
  const answered = questions.every((q) => lp?.answers[q.id] === q.answer);
  const complete = isComplete(p, info.slug);

  // Record the visit; open a deep-linked stage once the layout exists.
  useEffect(() => {
    progress.visit(info.slug);
    const h = window.location.hash.slice(1);
    const legacy = /^stage-(\d)$/.exec(h);
    const target = legacy ? STAGE_IDS[+legacy[1]! - 1] : (STAGE_IDS as readonly string[]).includes(h) || h === "check" ? h : null;
    if (target) requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({ block: "start" }));
  }, [info.slug]);

  // The stage in view drives the rail, the visual, the URL and progress.
  useEffect(() => {
    const root = journey.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      const id = hit?.target.getAttribute("data-stage") as StageId | null;
      if (!id) return;
      setActive(id);
      progress.reachStage(info.slug, id);
      if (window.location.hash !== `#${id}`) window.history.replaceState(null, "", `#${id}`);
    }, { rootMargin: window.matchMedia("(max-width: 1000px)").matches ? "-64% 0px -28% 0px" : "-38% 0px -55% 0px" }); // phones: below the sticky visual
    root.querySelectorAll("[data-stage]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [info.slug]);

  // Keep the active stage visible in the (horizontally scrolling) rail on narrow screens, without moving the page.
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    const r = rail.current, a = r?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!r || !a || r.scrollWidth <= r.clientWidth) return;
    r.scrollTo({ left: a.offsetLeft - (r.clientWidth - a.offsetWidth) / 2, behavior: "smooth" });
  }, [active]);

  const ctx = useMemo(() => ({ level, active, info }), [level, active, info]);
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });

  return (
    <Ctx.Provider value={ctx}>
      <article className="ct-lesson" data-level={level} aria-labelledby="ct-lesson-title">
        {/* ---------------- opening */}
        <section data-analytics-section="lesson-shell-section-2" className="ct-lesson-hero" aria-label="Opening">
          {/* The scrim sits inside the stage so the stage's own controls (full screen) stay above it. */}
          <div className="ct-lesson-hero-stage ct-stage">{hero}<div className="ct-lesson-hero-scrim" aria-hidden="true" /></div>
          <div className="ct-lesson-hero-copy">
            <p className="ct-eyebrow">{moduleLabel(chapter.n)} · {chapter.title} · <b>{studyLabel(info)}</b></p>
            <h1 id="ct-lesson-title" className="ct-hero-title">{info.question}</h1>
            <p className="ct-lede">{summary}</p>
            <div className="ct-row ct-hero-actions">
              <button data-analytics-id="lesson-shell-button-2" data-analytics-event="feature_use" type="button" className="ct-btn primary" onClick={() => go("wonder")}>Begin the study <Icon.Arrow /></button>
              <span className="ct-micro">{duration} · 8 stages · 3 depth levels</span>
            </div>
          </div>
          {heroPanel && <div className="ct-lesson-hero-panel">{heroPanel}</div>}
        </section>

        {/* ---------------- research objectives and evidence status */}
        <section data-analytics-section="lesson-shell-section-3" className="ct-lesson-brief ct-wrap" aria-label="Research objectives and evidence status">
          <div>
            <h2 className="ct-eyebrow">Research objectives</h2>
            <ol className="ct-objectives">{objectives.map((o) => <li key={o}>{o}</li>)}</ol>
            <h2 className="ct-eyebrow ct-evidence-title">Evidence status</h2>
            <EvidenceStatus models={models} />
          </div>
          <div className="ct-brief-side">
            {info.prerequisites.length > 0 && (
              <div><h2 className="ct-eyebrow">Builds on</h2>
                <ul className="ct-prereq">{info.prerequisites.map((n) => { const l = LESSONS.find((x) => x.n === n)!; return <li key={n}>{l.status === "available" ? <a className="ct-link" href={lessonHref(l)}>{l.id} · {l.title}</a> : <span>{l.id} · {l.title} <em className="ct-small">(planned)</em></span>}</li>; })}</ul>
              </div>
            )}
            <div><h2 className="ct-eyebrow">Choose your depth</h2>
              <div className="ct-levels" role="radiogroup" aria-label="Depth level">
                {LEVELS.map((l) => (
                  <button data-analytics-id="lesson-shell-button-3" data-analytics-event="feature_use" key={l} type="button" role="radio" aria-checked={level === l} onClick={() => setLevel(l)}>
                    <b>{LEVEL_LABEL[l]}</b><span>{LEVEL_HINT[l]}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ---------------- sticky study bar */}
        <div className="ct-lesson-bar">
          <div className="ct-lesson-bar-in">
            <a className="ct-lesson-bar-id" href="#ct-lesson-title" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }}><b>{info.id}</b><span>{info.title}</span></a>
            <nav className="ct-rail-stages" aria-label="Study stages" ref={rail}>
              {STAGE_IDS.map((id, i) => {
                const seen = lp?.seen.includes(id);
                return (
                  <a key={id} href={`#${id}`} aria-current={active === id ? "step" : undefined} className={seen ? "seen" : undefined} onClick={(e) => { e.preventDefault(); go(id); }}
                    aria-label={`Stage ${i + 1}: ${STAGE_NAME[id]}${seen ? " (visited)" : ""}`} title={STAGE_NAME[id]}>
                    <i aria-hidden="true">{seen && active !== id ? <Icon.Check /> : i + 1}</i><span aria-hidden="true">{STAGE_SHORT[id]}</span>
                  </a>
                );
              })}
            </nav>
            <div className="ct-seg ct-lesson-level" role="radiogroup" aria-label="Depth level">
              {LEVELS.map((l) => <button data-analytics-id="lesson-shell-button-4" data-analytics-event="feature_use" key={l} type="button" role="radio" aria-checked={level === l} onClick={() => setLevel(l)}>{LEVEL_LABEL[l]}</button>)}
            </div>
          </div>
        </div>

        {/* ---------------- the journey */}
        <div className="ct-journey" ref={journey}>
          <div className="ct-journey-visual"><div className="ct-journey-visual-in ct-stage">{visual(active)}</div></div>
          <div className="ct-journey-text" id="main">{children}</div>
        </div>

        {/* ---------------- check, completion, models, references, next */}
        <section data-analytics-section="lesson-shell-section-4" id="check" className="ct-lesson-end ct-wrap" aria-labelledby="check-title">
          <div className="ct-end-grid">
            <div>
              <p className="ct-st-kicker"><span>✓</span>Self-assessment</p>
              <h2 id="check-title" className="ct-h2">Check the reasoning</h2>
              <p className="ct-lede">Answer every question. Each one explains itself once you choose; you can change an answer at any time.</p>
              <KnowledgeCheck slug={info.slug} questions={questions} />
              <div className={`ct-complete${complete ? " done" : ""}`}>
                {complete ? (
                  <>
                    <p><Icon.Check /> <b>Study complete.</b> Completed {new Date(lp!.completedAt!).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}.</p>
                    <button data-analytics-id="lesson-shell-button-5" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => progress.reopen(info.slug)}>Mark as not complete</button>
                  </>
                ) : (
                  <>
                    <p>{answered ? "All answers are correct. Record the study as complete." : "Complete the study once every answer is correct."}</p>
                    <button data-analytics-id="lesson-shell-button-6" data-analytics-event="study_complete" type="button" className="ct-btn primary" disabled={!answered} aria-disabled={!answered} onClick={() => answered && progress.complete(info.slug)}>Mark study complete</button>
                  </>
                )}
              </div>
            </div>
            <aside className="ct-end-side">
              <h3 className="ct-eyebrow">Model fidelity and limitations</h3>
              <ModelCards ids={models} />
              <p className="ct-small">{MATURITY_STATEMENT}</p>
              <h3 className="ct-eyebrow ct-repro-title">Reproducibility</h3>
              <p className="ct-small">Every value in this study is computed in your browser by the deterministic CubeTwin engine from the parameters on the page: the same settings give the same numbers. Each engine model above names its specification and its TypeScript and Python sources.</p>
            </aside>
          </div>
          <div className="ct-end-refs">
            <h3 className="ct-eyebrow">Scientific references</h3>
            <References keys={references} extra={extraReferences} />
            <p className="ct-small">Verification status of every reference: documentation/11-REFERENCES.md. No reference is cited for a number it does not support.</p>
          </div>
          <nav className="ct-prevnext" aria-label="Research Studies">
            {prev ? <Neighbour l={prev} dir="Previous" /> : <span />}
            <a className="ct-prevnext-all" href={RESEARCH_HREF}>All Research Studies</a>
            {next ? <Neighbour l={next} dir="Next" /> : <span />}
          </nav>
        </section>
      </article>
    </Ctx.Provider>
  );
}

function Neighbour({ l, dir }: { l: LessonInfo; dir: "Previous" | "Next" }) {
  const body = <><small>{dir} Study · {l.id}</small><b>{l.title}</b></>;
  return l.status === "available"
    ? <a className={`ct-prevnext-l ${dir === "Next" ? "next" : ""}`} href={lessonHref(l)}>{body}</a>
    : <span className={`ct-prevnext-l planned ${dir === "Next" ? "next" : ""}`} aria-disabled="true">{body}<em>Planned</em></span>;
}
