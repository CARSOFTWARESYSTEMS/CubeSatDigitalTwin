import { lazy } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import "katex/dist/katex.min.css";
import "../../../packages/experience/src/experience.css";
// The design system loads last so its tokens re-point the older surfaces (ctk-, lp-, dx-).
import "../../../packages/experience/src/design/system.css";
// The Research page and the Quantum Lab are prerendered and hydrated: their styles load with the page, not with its script.
import "./tutorial/tutorial.css";
import "./quantum/quantum.css";
import "./app.css";
import "./docs/docs.css";
// The Contact Us page is static HTML too: its styles must be in the main stylesheet.
import "./contact/contact.css";
import LandingPage from "./landing/LandingPage";
import { AccessGate } from "./auth/AccessGate";
import { MembershipGate } from "./auth/MembershipGate";
import { gateFor, protectionFor } from "./auth/access";
import { Root } from "./root";
import { legacyRedirect, routeMeta } from "./seo/routes";

// Route-level code splitting: the landing page loads first; the platform, Keynote,
// research studies and experiment (three.js, KaTeX, the experience package) load on demand.
const App = lazy(() => import("./App"));
const ExperimentPage = lazy(() => import("./ExperimentPage"));
const KeynotePage = lazy(() => import("./KeynotePage"));
const PresentationPage = lazy(() => import("./PresentationPage"));
const ConceptDesignPage = lazy(() => import("./ConceptDesignPage"));
const QuantumLabPage = lazy(() => import("./QuantumLabPage"));
const LessonPage = lazy(() => import("./LessonPage"));
const TutorialPage = lazy(() => import("./TutorialPage"));
const HardwarePage = lazy(() => import("./HardwarePage"));
const BatteryTwinPage = lazy(() => import("./BatteryTwinPage"));
const BatteryGuidePage = lazy(() => import("./BatteryGuidePage"));

// Inside a downloaded lab package the root opens the platform directly (the landing
// page, its images and the documentation are not part of the package).
const IN_PACKAGE = import.meta.env.VITE_CUBETWIN_PACKAGE === "1";
// Documentation, about and 404 pages are prerendered to static HTML without JavaScript in
// production (entry-server.tsx); this browser route is what the dev server shows.
const DocsPage = IN_PACKAGE ? null : lazy(() => import("./docs/DocsPage"));
// Legacy addresses of the earlier tutorial-oriented site (/tutorial, /lesson/<slug>) answer with a
// permanent redirect on the hosted site (vercel.json); a server without redirects (the dev server)
// lands here, and the address is rewritten in place with its query and #stage kept.
const moved = legacyRedirect(window.location.pathname);
if (moved) window.history.replaceState(window.history.state, "", `${moved}${window.location.search}${window.location.hash}`);
const path = window.location.pathname.replace(/\/+$/, "");
const Page = path === "" ? (IN_PACKAGE ? App : LandingPage)
  : path === "/platform" ? App
  : path === "/hardware" ? HardwarePage
  : path === "/subsystems/battery" ? BatteryTwinPage
  : path === "/subsystems/battery/build" || path.startsWith("/subsystems/battery/build/") ? BatteryGuidePage
  : path === "/keynote" ? KeynotePage
  : path === "/presentation" ? PresentationPage
  : path === "/concept-design" ? ConceptDesignPage
  : path === "/quantum" ? QuantumLabPage
  : path === "/research" ? TutorialPage
  : path.startsWith("/research/") ? LessonPage
  : path === "/experiment/eclipse-survival" ? ExperimentPage
  : DocsPage && (path === "/docs" || path.startsWith("/docs/") || path === "/about" || path === "/contact" || path === "/privacy") ? DocsPage
  : App;

// Titles come from the same table as the build-time search and social metadata (seo/routes.ts).
const title = (path === "" && IN_PACKAGE ? routeMeta("/platform") : routeMeta(path))?.title;
if (title) document.title = title;

// A page prerendered for hydration (the landing page) keeps its HTML and React attaches to it;
// every other page renders in the browser as before. Hydrate only the route that was prerendered:
// a server that falls back to the root index.html for other paths (vite preview) must not make
// React hydrate one page over another's markup.
// On a host with sign-in (auth/access.ts), CubeTwin's pages open for members (MembershipGate: a two-minute
// preview, then Request access) and Keynote with demo access (AccessGate), as before; the public pages,
// previews, localhost and lab packages are unchanged. A hydrated page behind the membership gate renders
// as prerendered until the answer, so React attaches to the same markup.
const gate = IN_PACKAGE ? null : gateFor(window.location.hostname, path);
const protection = protectionFor(path);
const container = document.getElementById("root")!;
const hydrate = container.dataset.prerender === "hydrate" && container.dataset.path === (path || "/");
const tree = (
  <Root>
    {!gate ? <Page />
      : protection === "demo" ? <AccessGate site={gate} path={path}><Page /></AccessGate>
      : <MembershipGate site={gate} path={path} allowAnonymousPreview={protection === "members-open"} renderFirst={hydrate}><Page /></MembershipGate>}
  </Root>
);
if (hydrate) hydrateRoot(container, tree);
else {
  if (container.dataset.prerender) container.replaceChildren();
  createRoot(container).render(tree);
}
