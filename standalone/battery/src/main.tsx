// CubeTwin — Battery Digital Twin, the standalone package's entry. The same pages as the CubeTwin site, from the same
// source files (nothing is copied or forked): the twin at /subsystems/battery (Hardware and Operate workspaces, one to
// four packs), its engineering guide at /subsystems/battery/build, About / Contact Us at /about and the licence documents
// at /licence (bundled, so they open offline). No account, no
// network service, no analytics (the analytics helpers in packages/analytics are inert without the hosted site's
// analytics script, which is not part of this package), no Python unless the optional PyBaMM service is started.
import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import "katex/dist/katex.min.css";
import "@repo/packages/experience/src/experience.css";
// The design system loads last so its tokens re-point the older surfaces (as on the CubeTwin site).
import "@repo/packages/experience/src/design/system.css";
import "@repo/packages/experience/src/hardware/hardware.css";
import "./base.css";
import Footer from "./Footer";
import { LICENCE_PATH } from "./package-info";
import SiteNav, { NavProvider } from "@repo/packages/experience/src/design/SiteNav";
import type { NavLink } from "@repo/packages/experience/src/design/nav";
import { GUIDE_PATH, TWIN_PATH } from "@repo/packages/experience/src/battery-guide/curriculum";

const BatteryTwin = lazy(() => import("@repo/packages/experience/src/battery-twin/BatteryTwin"));
const BatteryGuide = lazy(() => import("@repo/packages/experience/src/battery-guide/BatteryGuide"));
const About = lazy(() => import("./About"));
const Licence = lazy(() => import("./Licence"));
const ABOUT_PATH = "/about";

// The package opens the twin: "/" becomes /subsystems/battery, the address the guide's links use.
const raw = window.location.pathname.replace(/\/+$/, "");
if (raw === "" || raw === "/index.html") window.history.replaceState(null, "", `${TWIN_PATH}${window.location.search}${window.location.hash}`);
const path = window.location.pathname.replace(/\/+$/, "");
const isGuide = path === GUIDE_PATH || path.startsWith(`${GUIDE_PATH}/`);
const isTwin = path === TWIN_PATH;
const isAbout = path === ABOUT_PATH;
const isLicence = path === LICENCE_PATH;

// Three destinations. SiteNav marks the current one by its key; the keys are the shared nav's, the labels this package's.
const LINKS: readonly NavLink[] = [
  { key: "platform", label: "Battery Digital Twin", href: TWIN_PATH, title: "Hardware and Operate workspaces, one to four packs", cta: "nav_battery_twin" },
  { key: "research", label: "How to build it", href: GUIDE_PATH, title: "How to build Battery Digital Twin for Satellite: 39 lessons in six stages", cta: "nav_battery_guide" },
  { key: "contact", label: "About / Contact Us", href: ABOUT_PATH, title: "Company, project, researcher and contact", cta: "nav_battery_about" },
];
// The licence documents belong to About / Contact Us, which links to them.
const navPath = isGuide ? "/research" : isTwin ? "/platform" : isAbout || isLicence ? "/contact" : path;
const nav = (compact: boolean, variant: "overlay" | "solid") => <SiteNav path={navPath} links={LINKS} context="Battery Digital Twin" compact={compact} variant={variant} />;

function NotFound() {
  return (
    <main className="bg-missing" id="main" style={{ paddingTop: "calc(var(--ct-nav-h) + 48px)" }}>
      <p className="ct-eyebrow">CubeTwin — Battery Digital Twin</p>
      <h1 className="ct-h2">Nothing at this address</h1>
      <p className="ct-lede">This package has four pages: the twin, its engineering guide, About / Contact Us and the licence.</p>
      <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><a className="ct-btn primary" href={TWIN_PATH}>Battery Digital Twin</a><a className="ct-btn" href={GUIDE_PATH}>How to build it</a><a className="ct-btn" href={ABOUT_PATH}>About / Contact Us</a><a className="ct-btn" href={LICENCE_PATH}>Licence</a></p>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <NavProvider render={(compact) => nav(compact, "overlay")}>
      {!isTwin && <a className="ct-skip" href="#main">Skip to content</a>}
      <Suspense fallback={<div style={{ minHeight: "100vh", background: "#03060b" }} />}>
        {isGuide ? <BatteryGuide nav={nav(false, "solid")} /> : isTwin ? <BatteryTwin nav={nav(false, "solid")} /> : isAbout ? <About nav={nav(false, "solid")} /> : isLicence ? <Licence nav={nav(false, "solid")} /> : <>{nav(false, "solid")}<NotFound /></>}
        <Footer />
      </Suspense>
    </NavProvider>
  </StrictMode>,
);
