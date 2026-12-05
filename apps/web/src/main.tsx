import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "katex/dist/katex.min.css";
import "../../../packages/experience/src/experience.css";
import "./app.css";
import LandingPage from "./landing/LandingPage";
import { routeMeta } from "./seo";

// Route-level code splitting: the landing page loads first; the platform, Keynote,
// lessons and experiment (three.js, KaTeX, the experience package) load on demand.
const App = lazy(() => import("./App"));
const ExperimentPage = lazy(() => import("./ExperimentPage"));
const KeynotePage = lazy(() => import("./KeynotePage"));
const LessonPage = lazy(() => import("./KeynotePage").then((m) => ({ default: m.LessonPage })));
const TutorialPage = lazy(() => import("./KeynotePage").then((m) => ({ default: m.TutorialPage })));

// Inside a downloaded lab package the root opens the platform directly (the landing
// page and its images are not part of the package).
const IN_PACKAGE = import.meta.env.VITE_CUBETWIN_PACKAGE === "1";
const path = window.location.pathname.replace(/\/+$/, "");
const Page = path === "" ? (IN_PACKAGE ? App : LandingPage)
  : path === "/platform" ? App
  : path === "/keynote" ? KeynotePage
  : path === "/tutorial" ? TutorialPage
  : path.startsWith("/lesson/") ? LessonPage
  : path === "/experiment/eclipse-survival" ? ExperimentPage
  : App;

// Titles come from the same table as the build-time search and social metadata (seo.ts).
const title = (path === "" && IN_PACKAGE ? routeMeta("/platform") : routeMeta(path))?.title;
if (title) document.title = title;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Suspense fallback={<div style={{ minHeight: "100vh", background: "#03060b" }} />}>
      <Page />
    </Suspense>
  </StrictMode>,
);
