import { lazy } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import "katex/dist/katex.min.css";
import "../../../packages/experience/src/experience.css";
// The design system loads last so its tokens re-point the older surfaces (ctk-, lp-, dx-).
import "../../../packages/experience/src/design/system.css";
// The tutorial is prerendered and hydrated: its styles load with the page, not with its script.
import "./tutorial/tutorial.css";
import "./app.css";
import "./docs/docs.css";
import LandingPage from "./landing/LandingPage";
import { Root } from "./root";
import { routeMeta } from "./seo/routes";

// Route-level code splitting: the landing page loads first; the platform, Keynote,
// lessons and experiment (three.js, KaTeX, the experience package) load on demand.
const App = lazy(() => import("./App"));
const ExperimentPage = lazy(() => import("./ExperimentPage"));
const KeynotePage = lazy(() => import("./KeynotePage"));
const LessonPage = lazy(() => import("./LessonPage"));
const TutorialPage = lazy(() => import("./TutorialPage"));
const HardwarePage = lazy(() => import("./HardwarePage"));

// Inside a downloaded lab package the root opens the platform directly (the landing
// page, its images and the documentation are not part of the package).
const IN_PACKAGE = import.meta.env.VITE_CUBETWIN_PACKAGE === "1";
// Documentation, about and 404 pages are prerendered to static HTML without JavaScript in
// production (entry-server.tsx); this browser route is what the dev server shows.
const DocsPage = IN_PACKAGE ? null : lazy(() => import("./docs/DocsPage"));
const path = window.location.pathname.replace(/\/+$/, "");
const Page = path === "" ? (IN_PACKAGE ? App : LandingPage)
  : path === "/platform" ? App
  : path === "/hardware" ? HardwarePage
  : path === "/keynote" ? KeynotePage
  : path === "/tutorial" ? TutorialPage
  : path.startsWith("/lesson/") ? LessonPage
  : path === "/experiment/eclipse-survival" ? ExperimentPage
  : DocsPage && (path === "/docs" || path.startsWith("/docs/") || path === "/about") ? DocsPage
  : App;

// Titles come from the same table as the build-time search and social metadata (seo/routes.ts).
const title = (path === "" && IN_PACKAGE ? routeMeta("/platform") : routeMeta(path))?.title;
if (title) document.title = title;

// A page prerendered for hydration (the landing page) keeps its HTML and React attaches to it;
// every other page renders in the browser as before. Hydrate only the route that was prerendered:
// a server that falls back to the root index.html for other paths (vite preview) must not make
// React hydrate one page over another's markup.
const container = document.getElementById("root")!;
const tree = <Root><Page /></Root>;
if (container.dataset.prerender === "hydrate" && container.dataset.path === (path || "/")) hydrateRoot(container, tree);
else {
  if (container.dataset.prerender) container.replaceChildren();
  createRoot(container).render(tree);
}
