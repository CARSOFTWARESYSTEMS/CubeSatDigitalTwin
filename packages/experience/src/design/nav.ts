// The one list of product destinations. Every page's navigation (landing, platform, hardware,
// research framework and studies, experiment, Keynote, Quantum Lab, documentation, contact) renders from this
// table, so a link can never exist on one page and be missing or different on another.
// Individual Research Studies are reached through Research (/research), not from the bar.
// Hosts that embed the experience package (AutonomousEV) pass their own links and do not use it.

export type NavKey = "platform" | "hardware" | "research" | "experiment" | "keynote" | "quantum" | "docs" | "contact";

export interface NavLink {
  key: NavKey;
  label: string;
  href: string;
  /** Longer accessible description (title attribute and menu subtitle). */
  title: string;
  /** Analytics label (data-cta); the hosted site counts navigation clicks without personal data. */
  cta: string;
}

/** The reference study (Research Study 14), the one the Keynote and the docs point to. */
export const REFERENCE_LESSON_HREF = "/research/orientation-energy-autonomy";

export const SITE_LINKS: readonly NavLink[] = [
  { key: "platform", label: "Platform", href: "/platform", title: "Interactive 3D spacecraft, orbit and energy model", cta: "nav_platform" },
  { key: "hardware", label: "Hardware", href: "/hardware", title: "Every modelled part of CT-REF-3U in 3D", cta: "nav_hardware" },
  { key: "research", label: "Research", href: "/research", title: "Research Framework: 12 Research Modules and 36 Research Studies, from first principles to Digital Twins", cta: "nav_research" },
  { key: "experiment", label: "Experiments", href: "/experiment/eclipse-survival", title: "Engineering experiment: will the spacecraft survive its next eclipse, and the next fifty?", cta: "nav_experiment" },
  { key: "keynote", label: "Keynote", href: "/keynote", title: "From First Principles to Digital Twins: the 10-chapter keynote", cta: "nav_keynote" },
  { key: "quantum", label: "Quantum Lab", href: "/quantum", title: "Quantum-assisted satellite engineering: ten proposed research projects, architecture and roadmap", cta: "nav_quantum" },
  { key: "docs", label: "Docs", href: "/docs", title: "Models, equations, verification and references", cta: "nav_docs" },
  { key: "contact", label: "Contact Us", href: "/contact", title: "Satellite Digital Twin consultation and collaboration with the researcher", cta: "nav_contact" },
];

/** Which destination a pathname belongs to (trailing slashes ignored). */
export function navKeyFor(pathname: string): NavKey | null {
  const p = pathname.replace(/\/+$/, "") || "/";
  if (p === "/platform") return "platform";
  if (p === "/hardware" || p.startsWith("/hardware/")) return "hardware";
  // Legacy /tutorial and /lesson/<slug> redirect to /research; they are matched here too.
  if (p === "/research" || p.startsWith("/research/") || p === "/tutorial" || p.startsWith("/lesson/")) return "research";
  if (p.startsWith("/experiment/")) return "experiment";
  if (p === "/keynote") return "keynote";
  if (p === "/quantum") return "quantum";
  if (p === "/docs" || p.startsWith("/docs/") || p === "/about") return "docs";
  if (p === "/contact") return "contact";
  return null;
}
