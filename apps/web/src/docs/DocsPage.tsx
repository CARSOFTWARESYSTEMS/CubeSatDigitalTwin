// Documentation, about and 404 pages by path. In production these pages are prerendered to
// static HTML (entry-server.tsx); during development main.tsx renders them in the browser.
import type { ComponentType } from "react";
import { DOCS_PATH, routeMeta, type RouteMeta } from "../seo/routes";
import Privacy from "./pages/Privacy";
import About from "./pages/About";
import Architecture from "./pages/Architecture";
import Attitude from "./pages/Attitude";
import AvionicsComms from "./pages/AvionicsComms";
import Battery from "./pages/Battery";
import Contact from "./pages/Contact";
import Eps from "./pages/Eps";
import FaultScenarios from "./pages/FaultScenarios";
import Hub from "./pages/Hub";
import NotFound from "./pages/NotFound";
import OrbitEclipse from "./pages/OrbitEclipse";
import ReferencesPage from "./pages/ReferencesPage";
import SimulationEngine from "./pages/SimulationEngine";
import SolarArray from "./pages/SolarArray";
import Thermal from "./pages/Thermal";
import Verification from "./pages/Verification";

export const DOC_PAGES: Record<string, ComponentType<{ meta: RouteMeta }>> = {
  "/privacy": Privacy,
  [DOCS_PATH]: Hub,
  [`${DOCS_PATH}/cubesat-architecture`]: Architecture,
  [`${DOCS_PATH}/orbit-and-eclipse`]: OrbitEclipse,
  [`${DOCS_PATH}/solar-array`]: SolarArray,
  [`${DOCS_PATH}/battery`]: Battery,
  [`${DOCS_PATH}/electrical-power-system`]: Eps,
  [`${DOCS_PATH}/attitude-control`]: Attitude,
  [`${DOCS_PATH}/thermal-control`]: Thermal,
  [`${DOCS_PATH}/avionics-and-communications`]: AvionicsComms,
  [`${DOCS_PATH}/simulation-engine`]: SimulationEngine,
  [`${DOCS_PATH}/fault-scenarios`]: FaultScenarios,
  [`${DOCS_PATH}/verification-and-validation`]: Verification,
  [`${DOCS_PATH}/references`]: ReferencesPage,
  "/about": About,
  "/contact": Contact,
};

/** The page for a path, or the 404 page. */
export function DocsPage({ path }: { path: string }) {
  const p = path.replace(/\/+$/, "") || "/";
  const Page = DOC_PAGES[p];
  const meta = routeMeta(p);
  return Page && meta ? <Page meta={meta} /> : <NotFound />;
}

/** Browser entry for development: the page for the current location. */
export default function DocsPageForLocation() {
  return <DocsPage path={window.location.pathname} />;
}
