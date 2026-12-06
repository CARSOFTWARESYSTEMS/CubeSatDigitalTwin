// /lesson/<slug>: the learning engine. The slug is resolved against the curriculum registry;
// only lessons that are implemented and accepted ("available") open. A planned lesson's URL is
// stable but shows where it sits in the curriculum instead of an empty page.
import { lazy, Suspense, useMemo } from "react";
import { chapterOf, LESSON_LOADERS, LessonErrorBoundary, lessonBySlug } from "@cubetwin/experience";
import "../../../packages/experience/src/learn/learn.css";
import { EARTH } from "./earth";
import { PACKAGE_HREF } from "./KeynotePage";
import PageShell from "./shell";

const LINKS = { tutorial: "/tutorial", experiment: "/experiment/eclipse-survival", platform: "/platform", hardware: "/hardware", keynote: "/keynote", packageHref: PACKAGE_HREF };

export default function LessonPage() {
  const path = window.location.pathname.replace(/\/+$/, "");
  const slug = path.slice("/lesson/".length);
  const info = lessonBySlug(slug);
  // Development only: ?preview=1 opens a lesson that is implemented but not yet accepted, for the
  // completion gate's checks and screenshots. Production builds never take this branch.
  const preview = import.meta.env.DEV && new URLSearchParams(window.location.search).has("preview");
  const loader = info && (info.status === "available" || preview) ? LESSON_LOADERS[info.slug] : undefined;
  const Lesson = useMemo(() => (loader ? lazy(loader) : null), [loader]);
  return (
    <PageShell path={path} variant="auto">
      {Lesson && info ? (
        <LessonErrorBoundary lessonId={info.id}>
          <Suspense fallback={<div className="ct-lesson-loading" role="status">Loading lesson {info.n}…</div>}>
            <Lesson info={info} earth={EARTH} links={LINKS} />
          </Suspense>
        </LessonErrorBoundary>
      ) : (
        <main id="main" className="ct-lesson-missing ct-wrap ct-has-nav">
          {info ? (
            <>
              <p className="ct-eyebrow">Chapter {String(info.chapter).padStart(2, "0")} · {chapterOf(info).title} · Lesson {info.n}</p>
              <h1 className="ct-h1">{info.title}</h1>
              <p className="ct-lede">This lesson is planned and not yet available. Its address will not change when it ships. Every available lesson is listed in the tutorial.</p>
            </>
          ) : (
            <>
              <p className="ct-eyebrow">Lesson not found</p>
              <h1 className="ct-h1">There is no lesson at this address.</h1>
              <p className="ct-lede">The curriculum lists all 36 lessons and opens every available one.</p>
            </>
          )}
          <p><a className="ct-btn primary" href="/tutorial">Open the curriculum</a></p>
        </main>
      )}
    </PageShell>
  );
}
