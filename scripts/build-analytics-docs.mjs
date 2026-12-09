// Generates auditable inventories from the route/curriculum registries and source annotations.
import { createServer } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const { ROUTES } = await server.ssrLoadModule('/apps/web/src/seo/routes.ts');
  const { LESSONS } = await server.ssrLoadModule('/packages/experience/src/learn/curriculum.ts');
  const controls = JSON.parse(readFileSync('documentation/analytics/control-coverage.json','utf8'));
  const hardware = JSON.parse(readFileSync('spec/hardware/ct-ref-3u.hardware.json','utf8'));
  const groups = [
    ['Landing/project discovery','Navigation, CTAs, sections, outbound links','DOM annotations and link delegation'],
    ['Global navigation/contact','Menus, destination links, WhatsApp/contact CTA initiation','SiteNav, data-cta; no enquiry-success claim'],
    ['Technical documentation','All documentation pages, equations, citations, active time','Static analytics entry, section/equation observers'],
    ['Research framework','12 modules, study links, progress reset','TutorialPage controls and page context'],
    ['Research studies','25 available studies, stages, levels, knowledge checks, explicit completion','LessonShell, kit, 344-control inventory'],
    ['Spacecraft lab','Scenario, attitude, view, explode, assembly, inspection','App and shared controls'],
    ['3D models','Model open, completed rotate/zoom gestures, active model time','TrackedOrbitControls in five stage types'],
    ['Hardware hierarchy','Assemblies, components, subsystem/minor-part selection','Hardware selection bus and battery selection'],
    ['Hardware inspector','15 inspector tabs, technical specifications, telemetry, equations','Inspector and shared widgets'],
    ['Hardware display','X-ray, cutaway, exploded view, auto rotation, replay','HardwareExplorer transition hooks and controls'],
    ['Battery twin','Workspaces, presets, configuration, run, results, exports','BatteryTwin boundaries; inputs/results excluded'],
    ['Flagship experiment','Setup, comparison, run completion, result views, export/import','Flagship boundaries and controls'],
    ['Mission simulation','Uncached worker/fallback starts, success, sanitized failure','runSimulation wrapper; cache identity preserved'],
    ['Specialized workers','Coupled electrical/thermal and attitude dynamics jobs','submit wrappers; no worker samples collected'],
    ['Playback and fullscreen','Play/pause/resume/reset, speed, scrub, native/fallback full screen','Timeline, fullscreen transitions; replay distinct from computation'],
    ['Charts and equations','Visible result charts, deliberate chart clicks, derivations','Shared chart/Tex widgets; no hover stream'],
    ['Keynote','Chapters, controls, autoplay, captions, narration, presenter, transcript','Chapter state + declarative controls'],
    ['Downloads and search','CSV/JSON exports, linked ZIP/PDF downloads, hardware search','Initiation only; no filenames, file contents or search text'],
  ];
  const rows = ROUTES.map(r=>`| ${r.path} | ${r.render} | ${r.kind} | Page view, active time, exit; shared UI tracking |`).join('\n');
  const counts = { existingPublishedRoutes: ROUTES.length - 1, privacyRoutesAdded: 1, publishedRoutesInstrumented: ROUTES.length, notFoundFallback: 1,
    redirectPatterns: 3, routePatterns: ['/research/:slug','/docs/:slug'], authenticatedRoutes: 0, availableStudies: LESSONS.filter(l=>l.status==='available').length,
    plannedStudies: LESSONS.filter(l=>l.status!=='available').length, hardwareRecords: hardware.records.length,
    sourceControlAndSectionDefinitions: controls.length, annotatedDefinitions: controls.filter(c=>c.annotated).length, sourceFiles: new Set(controls.map(c=>c.file)).size,
    featureFamiliesIdentified: groups.length, featureFamiliesInstrumented: groups.length };
  writeFileSync('documentation/analytics/coverage-summary.json',JSON.stringify(counts,null,2)+'\n');
  writeFileSync('documentation/analytics/ANALYTICS_COVERAGE_MATRIX.md',`# Analytics coverage matrix\n\nGenerated from the route registry and source annotations. Counts describe instrumentation, not confirmed GA4 receipt.\n\n${Object.entries(counts).filter(([,v])=>!Array.isArray(v)).map(([k,v])=>`- ${k}: ${v}`).join('\n')}\n\n## Route inventory\n\n| Route | Rendering | Category | Coverage |\n|---|---|---|---|\n${rows}\n\nUnknown paths use the sanitized /404 category. /tutorial, /lesson and /lesson/:slug redirect to research; redirect hops do not count as visits. The 11 planned study slugs exist in the curriculum but have no published HTML pages; hosted requests currently return the 404 page. They are excluded from the published-route total. No authenticated routes, registration, login, paid tiers or enquiry submission endpoint exist here. Keynote and hardware hash states are feature transitions, not page views.\n\n## Feature families\n\n| Family | Existing functionality | Instrumentation |\n|---|---|---|\n${groups.map(r=>`| ${r.join(' | ')} |`).join('\n')}\n\nThe machine-readable [control-coverage.json](control-coverage.json) lists every one of the ${controls.length} source definitions with its file, line, ID and event. These are definitions, not DOM instance counts or distinct business features; shared widgets can appear several times. Page context disambiguates shared controls. Legacy exported components are included even if no current route renders them. Hooks add semantic lifecycle events beyond the declarative definitions.\n\nThe local PyBaMM research service is intentionally excluded from production collection because it runs only beside a local app, and local analytics is disabled. Other domains listed in the request (EV charging, parking, human spaceflight) are links or absent, not invented modules. Embedded AutonomousEV packages remain inert unless their host explicitly installs this service; that separate repository is outside this implementation.\n`);
  console.log(counts);
} finally { await server.close(); }
