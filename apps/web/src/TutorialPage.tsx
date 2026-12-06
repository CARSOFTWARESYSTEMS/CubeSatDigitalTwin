// /tutorial — the learning journey. Prerendered (readable and indexable without JavaScript: every
// chapter and lesson is in the HTML) and hydrated: progress, Continue learning, chapter expansion,
// reset and the live 3D hero then come alive. Only lessons that passed the completion gate are links.
import { lazy, Suspense, useState, useSyncExternalStore } from "react";
import { COMPONENTS, HARDWARE, MODEL_REGISTRY, orbitalPeriod, referenceMission, semiMajorAxis, solarArray, boxFaces, circularSpeed } from "@cubetwin/core";
import { AVAILABLE_LESSONS, CHAPTERS, Icon, isComplete, LESSONS, lessonByNumber, lessonHref, progress, useProgress, useReducedMotion, type ChapterInfo, type LessonInfo } from "@cubetwin/experience";
import PageShell from "./shell";

const TutorialHero = lazy(() => import("./tutorial/TutorialHero"));
const noop = () => () => {};
/** False during the prerender and hydration, true afterwards (the 3D hero and per-learner state wait for it). */
const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

// One fact per chapter, from the engine or the registries (never typed by hand).
const REF = referenceMission();
const A = semiMajorAxis(REF.orbit.altitude);
const PFACE = solarArray(boxFaces(REF.structure.dimensions, REF.solar.cellAreaPerLongFace), [1, 0, 0, 0, 0, 0], false, { irradianceWm2: REF.environment.solarIrradiance, cellEfficiency: REF.solar.cellEfficiency, conversionEfficiency: REF.solar.conversionEfficiency }).busW;
const PARTS = HARDWARE.records.filter((r) => r.level >= 3 && !r.id.startsWith("phen:")).length;
const FACT: Record<number, { icon: keyof typeof Icon; value: string; label: string }> = {
  1: { icon: "Spark", value: "M2", label: "CubeTwin's own maturity: integrated simulation, not yet a telemetry-connected twin" },
  2: { icon: "Cube", value: String(COMPONENTS.length), label: "components of CT-REF-3U, each with its interfaces and failure modes" },
  3: { icon: "Layers", value: String(PARTS), label: "modelled parts in the hardware registry, assembled in 16 steps" },
  4: { icon: "Orbit", value: `${(orbitalPeriod(A) / 60).toFixed(1)} min`, label: `one orbit at ${REF.orbit.altitude / 1000} km, at ${(circularSpeed(A) / 1000).toFixed(2)} km/s` },
  5: { icon: "Sun", value: `${PFACE.toFixed(2)} W`, label: "bus power of one face square to the Sun" },
  6: { icon: "Battery", value: `${REF.battery.nominalEnergy} Wh`, label: "nominal battery energy; usable, effective and stored energy all differ" },
  7: { icon: "Bolt", value: "4", label: "operating modes, with safe-mode hysteresis, in the energy budget" },
  8: { icon: "Thermal", value: `${REF.environment.earthInfrared} W/m²`, label: "Earth infrared on the spacecraft, with albedo and sunlight" },
  9: { icon: "Signal", value: "5", label: "attitude modes, from Sun-pointing to tumbling" },
  10: { icon: "Gauge", value: "3", label: "provenance fields on every value: origin, delivery, quality" },
  11: { icon: "Alert", value: String(COMPONENTS.reduce((n, c) => n + c.failureModes.length, 0)), label: "catalogued failure modes across the spacecraft" },
  12: { icon: "Check", value: String(MODEL_REGISTRY.length), label: "models, each verified against independent fixtures in two languages" },
};

type LState = "complete" | "started" | "available" | "planned";

export default function TutorialPage() {
  const hydrated = useHydrated();
  const reduced = useReducedMotion();
  const p = useProgress();
  const live = hydrated ? p : { v: 1 as const, lessons: {} };
  const last = live.last ? LESSONS.find((l) => l.slug === live.last) ?? null : null;
  const current = last ?? AVAILABLE_LESSONS[0] ?? LESSONS[0]!;
  const [open, setOpen] = useState<number | null>(null);
  const openChapter = open ?? current.chapter;
  const done = LESSONS.filter((l) => isComplete(live, l.slug)).length;
  const state = (l: LessonInfo): LState => (l.status !== "available" ? "planned" : isComplete(live, l.slug) ? "complete" : live.lessons[l.slug] ? "started" : "available");
  const resume = last && last.status === "available" ? `${lessonHref(last)}${live.lessons[last.slug]?.stage && live.lessons[last.slug]!.stage !== "wonder" ? `#${live.lessons[last.slug]!.stage}` : ""}` : null;
  const start = AVAILABLE_LESSONS[0];
  const go = (n: number) => { setOpen(n); requestAnimationFrame(() => document.getElementById("journey")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" })); };

  return (
    <PageShell path="/tutorial" variant="auto">
      <main id="main" className="tu">
        {/* ---------------- hero */}
        <section className="tu-hero" aria-labelledby="tu-title">
          <div className="tu-hero-stage ct-stage">
            {hydrated && <Suspense fallback={null}><TutorialHero reducedMotion={reduced} onChapter={go} /></Suspense>}
            <div className="tu-hero-scrim" aria-hidden="true" />
          </div>
          <div className="tu-hero-copy">
            <p className="ct-eyebrow">CubeTwin tutorial · <b>12 chapters</b> · <b>36 lessons</b></p>
            <h1 id="tu-title" className="ct-hero-title">From First Principles to Digital Twins.</h1>
            <p className="ct-lede">Learn spacecraft engineering by exploring, experimenting and building your own CubeSat Digital Twin.</p>
            <div className="ct-row tu-ctas">
              {resume ? (
                <a className="ct-btn primary" href={resume} data-cta="tutorial_continue">Continue learning <span className="ct-micro">{last!.id}</span> <Icon.Arrow /></a>
              ) : start ? (
                <a className="ct-btn primary" href={lessonHref(start)} data-cta="tutorial_start">Start Learning <Icon.Arrow /></a>
              ) : null}
              <a className="ct-btn" href="/hardware" data-cta="tutorial_explore">Explore CubeSat <Icon.Cube /></a>
            </div>
            <dl className="tu-stats">
              <div><dt>Available now</dt><dd>{AVAILABLE_LESSONS.length}<small> of 36</small></dd></div>
              <div><dt>Completed</dt><dd>{done}<small> of 36</small></dd></div>
              <div><dt>Stages per lesson</dt><dd>8</dd></div>
              <div><dt>Depth levels</dt><dd>3</dd></div>
            </dl>
          </div>
        </section>

        {/* ---------------- the journey */}
        <section id="journey" className="tu-journey ct-wrap" aria-labelledby="tu-journey-title">
          <header className="tu-journey-head">
            <div>
              <p className="ct-eyebrow">The journey</p>
              <h2 id="tu-journey-title" className="ct-h1">Twelve chapters, one spacecraft.</h2>
            </div>
            <p className="ct-lede">Each chapter builds on the last, from what a Digital Twin is to building and defending your own. Every lesson uses the same CT-REF-3U and the same verified engine.</p>
          </header>
          <div className="tu-progress" aria-label="Your progress">
            <div><span>Current chapter</span><b>{String(current.chapter).padStart(2, "0")} · {CHAPTERS[current.chapter - 1]!.short}</b></div>
            <div><span>Completed</span><b>{done} / 36</b></div>
            <div><span>Available</span><b>{AVAILABLE_LESSONS.length}</b></div>
            <div><span>Remaining</span><b>{36 - done}</b></div>
            <div className="tu-progress-meter" aria-hidden="true"><i style={{ width: `${(done / 36) * 100}%` }} /></div>
          </div>

          <ol className="tu-path" aria-label="Chapters">
            {CHAPTERS.map((c) => {
              const avail = c.lessons.filter((l) => l.status === "available").length;
              const comp = c.lessons.filter((l) => isComplete(live, l.slug)).length;
              const isOpen = hydrated && openChapter === c.n;
              return (
                <li key={c.n} data-chapter={c.n} className={`${isOpen ? "open" : ""}${avail ? " has-available" : ""}${c.n === current.chapter ? " current" : ""}`}>
                  <button type="button" aria-expanded={isOpen} aria-controls={`tu-ch-${c.n}`} onClick={() => setOpen(c.n)}>
                    <span className="tu-stop-n">{String(c.n).padStart(2, "0")}</span>
                    <span className="tu-stop-name">{c.short}</span>
                    <span className="tu-stop-meta">{comp ? `${comp}/3 done` : avail ? `${avail} available` : "planned"}</span>
                    <span className="tu-stop-dots" aria-hidden="true">{c.lessons.map((l) => <i key={l.n} data-state={state(l)} />)}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          {CHAPTERS.map((c) => (
            <Chapter key={c.n} c={c} hidden={hydrated && openChapter !== c.n} state={state} live={live} />
          ))}
        </section>

        {/* ---------------- laboratory */}
        <section className="tu-labs ct-wrap" aria-labelledby="tu-labs-title">
          <p className="ct-eyebrow">Laboratory</p>
          <h2 id="tu-labs-title" className="ct-h2">Open the instruments the lessons use.</h2>
          <div className="tu-labs-grid">
            {[
              { href: "/platform", icon: <Icon.Spacecraft />, t: "Spacecraft Lab", d: "Fly CT-REF-3U through any reference scenario: exploded, x-ray, power flow, orbit and thermal views." },
              { href: "/hardware", icon: <Icon.Cube />, t: "Hardware Explorer", d: `Every one of the ${PARTS} modelled parts in 3D, with interfaces, equations and engine telemetry.` },
              { href: "/experiment/eclipse-survival", icon: <Icon.Flask />, t: "Eclipse-survival experiment", d: "One orbit to fourteen days of battery, safe mode and energy balance, with CSV and JSON export." },
              { href: "/keynote", icon: <Icon.Eye />, t: "Keynote", d: "From First Principles to Digital Twins in ten chapters, with live engine values." },
            ].map((x) => (
              <a key={x.href} className="tu-lab ct-glass" href={x.href}><span className="tu-lab-icon">{x.icon}</span><b>{x.t}</b><span>{x.d}</span><Icon.ArrowUpRight /></a>
            ))}
          </div>
        </section>

        <section className="tu-foot ct-wrap" aria-label="About the curriculum and your progress">
          <div>
            <h2 className="ct-h3">How lessons are published</h2>
            <p className="ct-body">A lesson opens only after it passes the completion gate: complete content, a working interactive experience, verified calculations, responsive layouts, tested links and progress, and inspected screenshots. Until then it is listed here as planned, and nothing links to it.</p>
          </div>
          <div>
            <h2 className="ct-h3">Your progress stays on this device</h2>
            <p className="ct-body">CubeTwin stores which lessons you opened, the stage you reached, your knowledge-check answers and your completions in this browser only. No account, no server.</p>
            <button type="button" className="ct-btn small" disabled={!hydrated || Object.keys(live.lessons).length === 0}
              onClick={() => { if (window.confirm("Reset all learning progress on this device? This cannot be undone.")) progress.reset(); }}>Reset progress</button>
          </div>
        </section>
      </main>
    </PageShell>
  );
}

function Chapter({ c, hidden, state, live }: { c: ChapterInfo; hidden: boolean; state: (l: LessonInfo) => LState; live: ReturnType<typeof useProgress> }) {
  const f = FACT[c.n]!;
  const FactIcon = Icon[f.icon];
  return (
    <section id={`tu-ch-${c.n}`} className="tu-chapter ct-fade-in" hidden={hidden} aria-labelledby={`tu-ch-${c.n}-t`}>
      <div className="tu-chapter-intro">
        <p className="ct-eyebrow">Chapter {String(c.n).padStart(2, "0")}</p>
        <h3 id={`tu-ch-${c.n}-t`} className="ct-h2">{c.title}</h3>
        <p className="ct-lede">{c.promise}</p>
        <div className="tu-fact"><span className="tu-fact-icon"><FactIcon /></span><b>{f.value}</b><span>{f.label}</span></div>
      </div>
      <ol className="tu-lessons">
        {c.lessons.map((l) => {
          const s = state(l);
          const pre = l.prerequisites.map((n) => lessonByNumber(n)!.id).join(", ");
          const stage = live.lessons[l.slug]?.stage;
          const body = (
            <>
              <span className="tu-lesson-n">{l.id}</span>
              <span className="tu-lesson-main">
                <b>{l.title}</b>
                <span>{l.question === l.title ? "" : l.question}</span>
                {pre && <small>Builds on {pre}</small>}
              </span>
              <span className={`tu-lesson-state ${s}`}>
                {s === "complete" ? <><Icon.Check /> Completed</> : s === "started" ? <>In progress{stage ? ` · ${stage}` : ""}</> : s === "available" ? <>Available <Icon.Arrow /></> : "Planned"}
              </span>
            </>
          );
          return <li key={l.n}>{l.status === "available" ? <a className={`tu-lesson ${s}`} href={lessonHref(l)}>{body}</a> : <div className={`tu-lesson ${s}`} aria-disabled="true">{body}</div>}</li>;
        })}
      </ol>
    </section>
  );
}
