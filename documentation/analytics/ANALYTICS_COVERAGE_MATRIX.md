# Analytics coverage matrix

Generated from the route registry and source annotations. Counts describe instrumentation, not confirmed GA4 receipt.

- existingPublishedRoutes: 51
- privacyRoutesAdded: 1
- publishedRoutesInstrumented: 52
- notFoundFallback: 1
- redirectPatterns: 3
- authenticatedRoutes: 0
- availableStudies: 25
- plannedStudies: 11
- hardwareRecords: 518
- sourceControlAndSectionDefinitions: 507
- annotatedDefinitions: 507
- sourceFiles: 79
- featureFamiliesIdentified: 18
- featureFamiliesInstrumented: 18

## Route inventory

| Route | Rendering | Category | Coverage |
|---|---|---|---|
| / | hydrate | home | Page view, active time, exit; shared UI tracking |
| /platform | client | app | Page view, active time, exit; shared UI tracking |
| /hardware | client | app | Page view, active time, exit; shared UI tracking |
| /subsystems/battery | client | app | Page view, active time, exit; shared UI tracking |
| /subsystems/battery/build | client | learning | Page view, active time, exit; shared UI tracking |
| /keynote | client | learning | Page view, active time, exit; shared UI tracking |
| /presentation | client | learning | Page view, active time, exit; shared UI tracking |
| /concept-design | client | learning | Page view, active time, exit; shared UI tracking |
| /research/orientation-energy-autonomy | client | learning | Page view, active time, exit; shared UI tracking |
| /experiment/eclipse-survival | client | learning | Page view, active time, exit; shared UI tracking |
| /research | hydrate | research | Page view, active time, exit; shared UI tracking |
| /quantum | hydrate | initiative | Page view, active time, exit; shared UI tracking |
| /docs | static | docs-hub | Page view, active time, exit; shared UI tracking |
| /docs/cubesat-architecture | static | doc | Page view, active time, exit; shared UI tracking |
| /docs/orbit-and-eclipse | static | doc | Page view, active time, exit; shared UI tracking |
| /docs/solar-array | static | doc | Page view, active time, exit; shared UI tracking |
| /docs/battery | static | doc | Page view, active time, exit; shared UI tracking |
| /docs/electrical-power-system | static | doc | Page view, active time, exit; shared UI tracking |
| /docs/attitude-control | static | doc | Page view, active time, exit; shared UI tracking |
| /docs/thermal-control | static | doc | Page view, active time, exit; shared UI tracking |
| /docs/avionics-and-communications | static | doc | Page view, active time, exit; shared UI tracking |
| /docs/simulation-engine | static | doc | Page view, active time, exit; shared UI tracking |
| /docs/fault-scenarios | static | doc | Page view, active time, exit; shared UI tracking |
| /docs/verification-and-validation | static | doc | Page view, active time, exit; shared UI tracking |
| /docs/references | static | doc | Page view, active time, exit; shared UI tracking |
| /about | static | about | Page view, active time, exit; shared UI tracking |
| /contact | static | contact | Page view, active time, exit; shared UI tracking |
| /privacy | static | about | Page view, active time, exit; shared UI tracking |
| /research/what-is-a-digital-twin | client | learning | Page view, active time, exit; shared UI tracking |
| /research/model-simulator-emulator-twin | client | learning | Page view, active time, exit; shared UI tracking |
| /research/physics-data-hybrid-twins | client | learning | Page view, active time, exit; shared UI tracking |
| /research/what-is-a-satellite | client | learning | Page view, active time, exit; shared UI tracking |
| /research/cubesat-anatomy-interfaces | client | learning | Page view, active time, exit; shared UI tracking |
| /research/requirements-budgets-lifecycle | client | learning | Page view, active time, exit; shared UI tracking |
| /research/structure-hardware-bom | client | learning | Page view, active time, exit; shared UI tracking |
| /research/firmware-sensors-interfaces | client | learning | Page view, active time, exit; shared UI tracking |
| /research/flight-ground-software-verification | client | learning | Page view, active time, exit; shared UI tracking |
| /research/gravity-kepler-orbital-elements | client | learning | Page view, active time, exit; shared UI tracking |
| /research/frames-and-propagation | client | learning | Page view, active time, exit; shared UI tracking |
| /research/sunlight-eclipse-perturbations | client | learning | Page view, active time, exit; shared UI tracking |
| /research/solar-radiation-photovoltaics | client | learning | Page view, active time, exit; shared UI tracking |
| /research/mppt-solar-array-modelling | client | learning | Page view, active time, exit; shared UI tracking |
| /research/battery-capacity-energy-soc | client | learning | Page view, active time, exit; shared UI tracking |
| /research/equivalent-circuit-state-estimation | client | learning | Page view, active time, exit; shared UI tracking |
| /research/battery-temperature-ageing-uncertainty | client | learning | Page view, active time, exit; shared UI tracking |
| /research/power-generation-to-distribution | client | learning | Page view, active time, exit; shared UI tracking |
| /research/loads-modes-electrical-budgets | client | learning | Page view, active time, exit; shared UI tracking |
| /research/eclipse-survival-load-scheduling | client | learning | Page view, active time, exit; shared UI tracking |
| /research/radiation-conduction-optical-properties | client | learning | Page view, active time, exit; shared UI tracking |
| /research/lumped-thermal-networks | client | learning | Page view, active time, exit; shared UI tracking |
| /research/coupled-electrical-thermal | client | learning | Page view, active time, exit; shared UI tracking |
| /research/attitude-quaternions-sensors-actuators | client | learning | Page view, active time, exit; shared UI tracking |

Unknown paths use the sanitized /404 category. /tutorial, /lesson and /lesson/:slug redirect to research; redirect hops do not count as visits. The 11 planned study slugs exist in the curriculum but have no published HTML pages; hosted requests currently return the 404 page. They are excluded from the published-route total. No authenticated routes, registration, login, paid tiers or enquiry submission endpoint exist here. Keynote and hardware hash states are feature transitions, not page views.

## Feature families

| Family | Existing functionality | Instrumentation |
|---|---|---|
| Landing/project discovery | Navigation, CTAs, sections, outbound links | DOM annotations and link delegation |
| Global navigation/contact | Menus, destination links, WhatsApp/contact CTA initiation | SiteNav, data-cta; no enquiry-success claim |
| Technical documentation | All documentation pages, equations, citations, active time | Static analytics entry, section/equation observers |
| Research framework | 12 modules, study links, progress reset | TutorialPage controls and page context |
| Research studies | 25 available studies, stages, levels, knowledge checks, explicit completion | LessonShell, kit, 344-control inventory |
| Spacecraft lab | Scenario, attitude, view, explode, assembly, inspection | App and shared controls |
| 3D models | Model open, completed rotate/zoom gestures, active model time | TrackedOrbitControls in five stage types |
| Hardware hierarchy | Assemblies, components, subsystem/minor-part selection | Hardware selection bus and battery selection |
| Hardware inspector | 15 inspector tabs, technical specifications, telemetry, equations | Inspector and shared widgets |
| Hardware display | X-ray, cutaway, exploded view, auto rotation, replay | HardwareExplorer transition hooks and controls |
| Battery twin | Workspaces, presets, configuration, run, results, exports | BatteryTwin boundaries; inputs/results excluded |
| Flagship experiment | Setup, comparison, run completion, result views, export/import | Flagship boundaries and controls |
| Mission simulation | Uncached worker/fallback starts, success, sanitized failure | runSimulation wrapper; cache identity preserved |
| Specialized workers | Coupled electrical/thermal and attitude dynamics jobs | submit wrappers; no worker samples collected |
| Playback and fullscreen | Play/pause/resume/reset, speed, scrub, native/fallback full screen | Timeline, fullscreen transitions; replay distinct from computation |
| Charts and equations | Visible result charts, deliberate chart clicks, derivations | Shared chart/Tex widgets; no hover stream |
| Keynote | Chapters, controls, autoplay, captions, narration, presenter, transcript | Chapter state + declarative controls |
| Downloads and search | CSV/JSON exports, linked ZIP/PDF downloads, hardware search | Initiation only; no filenames, file contents or search text |

The machine-readable [control-coverage.json](control-coverage.json) lists every one of the 507 source definitions with its file, line, ID and event. These are definitions, not DOM instance counts or distinct business features; shared widgets can appear several times. Page context disambiguates shared controls. Legacy exported components are included even if no current route renders them. Hooks add semantic lifecycle events beyond the declarative definitions.

The local PyBaMM research service is intentionally excluded from production collection because it runs only beside a local app, and local analytics is disabled. Other domains listed in the request (EV charging, parking, human spaceflight) are links or absent, not invented modules. Embedded AutonomousEV packages remain inert unless their host explicitly installs this service; that separate repository is outside this implementation.
