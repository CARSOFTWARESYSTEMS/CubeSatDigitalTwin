// /research/<slug>: one Research Study. The slug is resolved against the Research Framework registry;
// only studies that are implemented and accepted ("available") open. A planned study's URL is
// stable but shows where it sits in the framework instead of an empty page.
import { lazy, Suspense, useMemo } from "react";
import { chapterOf, LESSON_LOADERS, LessonErrorBoundary, lessonBySlug, moduleLabel, RESEARCH_HREF, studyLabel } from "@cubetwin/experience";
import "../../../packages/experience/src/learn/learn.css";
import { EARTH } from "./earth";
import { PACKAGE_HREF } from "./KeynotePage";
import PageShell from "./shell";

const LINKS = { tutorial: RESEARCH_HREF, experiment: "/experiment/eclipse-survival", platform: "/platform", hardware: "/hardware", keynote: "/keynote", packageHref: PACKAGE_HREF };

export default function LessonPage() {
  const path = window.location.pathname.replace(/\/+$/, "");
  const slug = path.slice(RESEARCH_HREF.length + 1);
  const info = lessonBySlug(slug);
  // Development only: ?preview=1 opens a study that is implemented but not yet accepted, for the
  // completion gate's checks and screenshots. Production builds never take this branch.
  const preview = import.meta.env.DEV && new URLSearchParams(window.location.search).has("preview");
  const loader = info && (info.status === "available" || preview) ? LESSON_LOADERS[info.slug] : undefined;
  const Lesson = useMemo(() => (loader ? lazy(loader) : null), [loader]);
  return (
    <PageShell path={path} variant="auto">
      {Lesson && info ? (
        <LessonErrorBoundary lessonId={info.id}>
          <Suspense fallback={<div className="ct-lesson-loading" role="status">Loading {studyLabel(info)}…</div>}>
            <Lesson info={info} earth={EARTH} links={LINKS} />
          </Suspense>
        </LessonErrorBoundary>
      ) : (
        <main id="main" className="ct-lesson-missing ct-wrap ct-has-nav">
          {info ? (
            <>
              <p className="ct-eyebrow">{moduleLabel(info.chapter)} · {chapterOf(info).title} · {studyLabel(info)}</p>
              <h1 className="ct-h1">{info.title}</h1>
              <p className="ct-lede">This Research Study is planned and not yet available. Its address will not change when it is published. Every available study is listed on the Research page.</p>
            </>
          ) : (
            <>
              <p className="ct-eyebrow">Research Study not found</p>
              <h1 className="ct-h1">There is no Research Study at this address.</h1>
              <p className="ct-lede">The Research Framework lists all 36 Research Studies and opens every available one.</p>
            </>
          )}
          <p><a className="ct-btn primary" href={RESEARCH_HREF}>Open the Research Framework</a></p>
        </main>
      )}
    </PageShell>
  );
}
