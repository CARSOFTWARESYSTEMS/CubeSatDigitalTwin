// Errors that would otherwise empty the whole page. React removes its entire tree when a render error is
// not caught, so one failed optional part left visitors with a blank, dark screen (15 Dec 2026: the
// landing page's 3D hero, whose code is fetched after the page opens, failed to download and the home
// page went blank, header and all).
//
//  · Optional: around a part the page can do without (the landing page's live 3D hero). On an error it
//    shows its fallback (by default nothing, so the poster underneath stays) and the rest of the page stays.
//  · PageBoundary: around every page (root.tsx). Code that is no longer on the server (the site was
//    deployed again while this page was open, so its file names changed) reloads the page once, which
//    fetches the new version. Any other error, or the same one again, shows a short notice with Reload
//    instead of an empty screen.
import { Component, type ReactNode } from "react";

/** True for the error a browser gives when a module (a page's code, fetched on demand) cannot be loaded. */
export function isChunkLoadError(e: unknown): boolean {
  const m = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(m);
}

const RELOAD_KEY = "cubetwin.reload";
/** A second failure of the same page within this time shows the notice instead of reloading again. */
export const RELOAD_WINDOW_MS = 60_000;

/** Reloads the page, at most once per page and minute. False when it already did, or cannot remember that it did. */
export function reloadOnce(now = Date.now(), reload = () => window.location.reload()): boolean {
  try {
    const path = window.location.pathname;
    const last = JSON.parse(window.sessionStorage.getItem(RELOAD_KEY) ?? "null") as { path?: string; at?: number } | null;
    if (last && last.path === path && typeof last.at === "number" && now - last.at < RELOAD_WINDOW_MS) return false;
    window.sessionStorage.setItem(RELOAD_KEY, JSON.stringify({ path, at: now }));
  } catch {
    return false; // no session storage: a reload could repeat without end
  }
  reload();
  return true;
}

/** A part the page can do without: on an error it renders `fallback` (nothing by default) and tells `onError`. */
export class Optional extends Component<{ children: ReactNode; fallback?: ReactNode; onError?: (error: unknown) => void }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: unknown) { this.props.onError?.(error); }
  override render() { return this.state.failed ? (this.props.fallback ?? null) : this.props.children; }
}

/** Around every page: a page that fails to open reloads once (new deployment) or says so, never a blank screen. */
export class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean; reloading: boolean }> {
  override state = { failed: false, reloading: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: unknown) {
    if (isChunkLoadError(error) && reloadOnce()) this.setState({ reloading: true });
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    if (this.state.reloading) return <div style={{ minHeight: "100vh" }} />;
    return (
      <main className="ct-page-error" role="alert">
        <h1>This page did not open</h1>
        <p>Something stopped it while loading. Reload to try again.</p>
        <div>
          <button type="button" className="ct-btn primary" onClick={() => window.location.reload()} data-analytics-id="page-error-reload" data-analytics-event="feature_use">Reload</button>
          <a className="ct-btn" href="/">Home</a>
        </div>
      </main>
    );
  }
}
