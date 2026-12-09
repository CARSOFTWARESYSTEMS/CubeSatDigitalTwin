"use client";
// A runtime error inside one Research Study must not blank the page: the site navigation stays, and the
// reader gets a clear message, the error text and a way on (reload, Research). Brief §14:
// "clear loading and error states".
import { trackError } from "../../../analytics/src";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { RESEARCH_HREF } from "./curriculum";

export default class LessonErrorBoundary extends Component<{ lessonId: string; children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  override componentDidCatch(error: Error, info: ErrorInfo) { trackError("lesson_failed"); console.error(`Research Study ${this.props.lessonId} failed:`, error, info.componentStack); }
  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <main id="main" className="ct-lesson-missing ct-wrap ct-has-nav" role="alert">
        <p className="ct-eyebrow">Research Study {this.props.lessonId} · error</p>
        <h1 className="ct-h1">This study stopped working.</h1>
        <p className="ct-lede">Something in the study failed while it was running. Your progress is kept. Reload the study, or open another one from the Research page.</p>
        <p className="ct-small ct-mono">{this.state.error.message}</p>
        <p className="ct-row"><button data-analytics-id="lesson-error-boundary-button-1" data-analytics-event="feature_use" type="button" className="ct-btn primary" onClick={() => window.location.reload()}>Reload the study</button><a className="ct-btn" href={RESEARCH_HREF}>Open Research</a></p>
      </main>
    );
  }
}
