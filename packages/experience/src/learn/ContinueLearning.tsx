"use client";
// The navigation's right-hand action: "Explore Research" for a new visitor, "Continue Research" for a
// returning reader (their last opened, available Research Study, at the stage they reached).
import { Icon } from "../design/icons";
import { lessonBySlug, lessonHref, RESEARCH_HREF, studyLabel } from "./curriculum";
import { useProgress } from "./progress";

export default function ContinueLearning({ tutorialHref = RESEARCH_HREF }: { tutorialHref?: string }) {
  const p = useProgress();
  const last = p.last ? lessonBySlug(p.last) : null;
  if (last && last.status === "available") {
    const stage = p.lessons[last.slug]?.stage;
    return (
      <a className="ct-nav-cta" href={`${lessonHref(last)}${stage && stage !== "wonder" ? `#${stage}` : ""}`} data-cta="nav_continue" title={`Continue ${studyLabel(last)}: ${last.title}`} aria-label={`Continue Research: ${studyLabel(last)}, ${last.title}`}>
        <i aria-hidden="true" /> <span>Continue Research</span>
      </a>
    );
  }
  return (
    <a className="ct-nav-cta" href={tutorialHref} data-cta="nav_start" aria-label="Explore Research">
      <Icon.Book /> <span>Explore Research</span>
    </a>
  );
}
