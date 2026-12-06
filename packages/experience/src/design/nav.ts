// The one list of product destinations. Every page's navigation (landing, platform, hardware,
// tutorial, lessons, experiment, Keynote, documentation) renders from this table, so a link can
// never exist on one page and be missing or different on another.
// Hosts that embed the experience package (AutonomousEV) pass their own links and do not use it.

export type NavKey = "platform" | "hardware" | "tutorial" | "lesson" | "experiment" | "keynote" | "docs";

export interface NavLink {
  key: NavKey;
  label: string;
  href: string;
  /** Longer accessible description (title attribute and menu subtitle). */
  title: string;
  /** Analytics label (data-cta); the hosted site counts navigation clicks without personal data. */
  cta: string;
}

export const REFERENCE_LESSON_HREF = "/lesson/orientation-energy-autonomy";

export const SITE_LINKS: readonly NavLink[] = [
  { key: "platform", label: "Platform", href: "/platform", title: "Interactive 3D spacecraft, orbit and energy model", cta: "nav_platform" },
  { key: "hardware", label: "Hardware", href: "/hardware", title: "Every modelled part of CT-REF-3U in 3D", cta: "nav_hardware" },
  { key: "tutorial", label: "Tutorial", href: "/tutorial", title: "12 chapters, 36 lessons: from first principles to Digital Twins", cta: "nav_tutorial" },
  { key: "lesson", label: "Lesson", href: REFERENCE_LESSON_HREF, title: "Lesson 14: why does spacecraft orientation determine energy autonomy?", cta: "nav_lesson" },
  { key: "experiment", label: "Experiment", href: "/experiment/eclipse-survival", title: "Will the spacecraft survive its next eclipse, and the next fifty?", cta: "nav_experiment" },
  { key: "keynote", label: "Keynote", href: "/keynote", title: "From First Principles to Digital Twins: the 10-chapter keynote", cta: "nav_keynote" },
  { key: "docs", label: "Docs", href: "/docs", title: "Models, equations, verification and references", cta: "nav_docs" },
];

/** Which destination a pathname belongs to (trailing slashes ignored). */
export function navKeyFor(pathname: string): NavKey | null {
  const p = pathname.replace(/\/+$/, "") || "/";
  if (p === "/platform") return "platform";
  if (p === "/hardware" || p.startsWith("/hardware/")) return "hardware";
  if (p === "/tutorial") return "tutorial";
  if (p.startsWith("/lesson/")) return "lesson";
  if (p.startsWith("/experiment/")) return "experiment";
  if (p === "/keynote") return "keynote";
  if (p === "/docs" || p.startsWith("/docs/") || p === "/about") return "docs";
  return null;
}
