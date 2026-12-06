// The frame around every standalone page: the shared site navigation (one component, one link
// table) plus the navigation slot that full-screen stages use. Pages pass their own path, so the
// same markup is produced by the browser and by the build-time prerender.
import type { ReactNode } from "react";
import { ContinueLearning, NavProvider, SiteNav } from "@cubetwin/experience";

export interface PageShellProps {
  path: string;
  /** overlay: transparent over an immersive stage · solid: glass bar for reading pages. */
  variant?: "overlay" | "solid" | "auto";
  children: ReactNode;
  /** Small label after the wordmark (e.g. "Hardware · HW-A"). */
  context?: string;
  /** Extra in-page links for the menu. */
  extra?: { label: string; href: string }[];
  /** Pages with their own layout place the bar themselves (e.g. the Hardware Explorer grid). */
  placeNav?: "fixed" | "none";
  className?: string;
}

export function siteNav(path: string, opts: { variant?: "overlay" | "solid" | "auto"; compact?: boolean; context?: string; extra?: { label: string; href: string }[]; position?: "fixed" | "static" } = {}) {
  return <SiteNav path={path} variant={opts.variant} compact={opts.compact} context={opts.context} extra={opts.extra} position={opts.position} cta={<ContinueLearning />} />;
}

export default function PageShell({ path, variant = "solid", children, context, extra, placeNav = "fixed", className }: PageShellProps) {
  const render = (compact: boolean) => siteNav(path, { variant: compact ? "overlay" : variant, compact, context, extra });
  return (
    <NavProvider render={render}>
      <div className={`ct-page${className ? ` ${className}` : ""}`}>
        <a className="ct-skip" href="#main">Skip to content</a>
        {placeNav === "fixed" && render(false)}
        {children}
      </div>
    </NavProvider>
  );
}
