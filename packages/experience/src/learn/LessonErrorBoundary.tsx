"use client";
// A runtime error inside one lesson must not blank the page: the site navigation stays, and the
// learner gets a clear message, the error text and a way on (reload, curriculum). Brief §14:
// "clear loading and error states".
import { Component, type ErrorInfo, type ReactNode } from "react";

export default class LessonErrorBoundary extends Component<{ lessonId: string; children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  override componentDidCatch(error: Error, info: ErrorInfo) { console.error(`Lesson ${this.props.lessonId} failed:`, error, info.componentStack); }
  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <main id="main" className="ct-lesson-missing ct-wrap ct-has-nav" role="alert">
        <p className="ct-eyebrow">Lesson {this.props.lessonId} · error</p>
        <h1 className="ct-h1">This lesson stopped working.</h1>
        <p className="ct-lede">Something in the lesson failed while it was running. Your progress is kept. Reload the lesson, or open another one from the curriculum.</p>
        <p className="ct-small ct-mono">{this.state.error.message}</p>
        <p className="ct-row"><button type="button" className="ct-btn primary" onClick={() => window.location.reload()}>Reload the lesson</button><a className="ct-btn" href="/tutorial">Open the curriculum</a></p>
      </main>
    );
  }
}
