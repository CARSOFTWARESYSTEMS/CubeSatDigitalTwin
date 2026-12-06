"use client";
// The navigation's right-hand action: "Start learning" for a new visitor, "Continue · L14" for a
// returning learner (their last opened, available lesson, at the stage they reached).
import { Icon } from "../design/icons";
import { lessonBySlug, lessonHref } from "./curriculum";
import { useProgress } from "./progress";

export default function ContinueLearning({ tutorialHref = "/tutorial" }: { tutorialHref?: string }) {
  const p = useProgress();
  const last = p.last ? lessonBySlug(p.last) : null;
  if (last && last.status === "available") {
    const stage = p.lessons[last.slug]?.stage;
    return (
      <a className="ct-nav-cta" href={`${lessonHref(last)}${stage && stage !== "wonder" ? `#${stage}` : ""}`} data-cta="nav_continue" title={`Continue ${last.id}: ${last.title}`}>
        <i aria-hidden="true" /> <span>Continue</span> {last.id}
      </a>
    );
  }
  return (
    <a className="ct-nav-cta" href={tutorialHref} data-cta="nav_start">
      <Icon.Book /> <span>Start learning</span>
    </a>
  );
}
