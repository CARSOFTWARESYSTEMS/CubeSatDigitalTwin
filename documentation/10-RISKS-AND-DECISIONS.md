# 10 · Decision register and risks

Updated 4 December 2026 for R1 (from the product owner's R1 authorization) and 5 December 2026 for workstream H (D19–D22). R0 recommendations that were changed are marked.

## 1. Decisions

| ID | Decision (R1) | Status |
| --- | --- | --- |
| D1 | CubeSatDigitalTwin stays public under MIT. **Changed from R0:** no AutonomousEV CubeTwin code is ported until copyright ownership and explicit authorization to release it under MIT are confirmed; shared GitHub account ownership is not treated as proof. Until then the scientific logic is implemented independently from the documented equations (what R1 does: `packages/core` and `python/cubesat_twin` are new code). The Gamyaa Python twin stays private and is used only as an authorized internal cross-check: no code, documentation, data or assets from it enter this repository. Gamyaa keynote and iTelematics interaction patterns are re-implemented independently. Every reused asset is recorded in `THIRD_PARTY_NOTICES.md`. | Decided. **Open:** MIT authorization for porting AutonomousEV CubeTwin code (not needed for R1). |
| D2 | `/space/cubesat/keynote` and `/space/cubesat/tutorial*` are **public**: no required login, no optional-login prompt. `/space/cubesat` keeps its current rule. The mirrored configuration in the login service (Interns2026) is inspected. If it needs a change, the dependency is documented rather than the other service being modified silently. | Decided (product owner, 4 Dec 2026) |
| D3 | New CubeTwin CTAs appear on every host that legitimately serves `/space` (autonomous.ev.engineer, aerospace.ev.engineer, aerospace.ishavasyam.org copy, aerospace.stellrspace.com copy). One shared Keynote implementation; no STELLR copy of the scientific code; host branding preserved. Each host's routing is tested. | Decided |
| D4 | 6378.137 km is the reference **spherical** Earth radius in the new engine. It is the WGS-84 equatorial semi-major axis used inside a simplified spherical model; L1 does not represent the WGS-84 ellipsoid. Legacy pages keep 6371 km until their approved migration (approved 5 Dec 2026, D21). | Decided |
| D5 | 20 Wh nominal capacity for CT-REF-3U. Existing CubeTwin defaults and presets unchanged. Nominal capacity, effective capacity, stored energy, usable window and SOH are distinct quantities (13-SCIENTIFIC-CORRECTIONS §13.3). | Decided |
| D6 | The integrated L1 power engine is in R1 (mandatory: the Keynote shows computed values). | Decided |
| D7 | GitHub Releases for eventual public downloads, subject to publishing approval. Local ZIPs are generated and tested in R1. | Decided |
| D8 | Captions, transcripts and optional browser speech synthesis. No paid voice service. | Decided |
| D9 | Procedural parametric geometry at premium quality; GLB export optional, only once implemented and tested. | Decided |
| D10 | 51.6° reference inclination; scientifically consistent β-angle scenarios (13.5). | Decided |
| D11 | uv with a committed lockfile, plus a plain pip alternative. No system-wide installs without approval: uv runs from a project-local tool environment. | Decided |
| D12 | Vite + React standalone app, offline after installation. | Decided |
| D13 | All work stays local: no commit, push, merge, release or deploy without explicit approval. CI workflows are written but never reported as passing until they have run. | Decided |
| D14 | Physical hardware integration is R4. R1 is an integrated simulation and Digital Twin research platform; no claim of operational twin maturity or physical validation. | Decided |
| D15 | Material is prepared for future independent review (orbital mechanics, battery/EPS, thermal, spacecraft systems). No claim that review has occurred. | Decided |
| D16 | Existing host-specific branding; one shared scientific and tutorial implementation. | Decided |
| D17 | **No GitHub repository link anywhere in the UI** (product owner, 4 Dec 2026, during R1). The /space CubeTwin row shows Explore CubeTwin and Keynote only; Keynote slide 10 and the lesson show no repository link. The standalone app offers the local lab package instead, and the website labels source download as planned with the public release. Repository metadata stays only in non-UI files (CITATION.cff, manifests). (The landing-page brief of 4 Dec 2026 briefly added a footer link to the repository; the product owner removed it again on 5 Dec 2026, so D17 holds everywhere, including the landing page.) | Decided, implemented |
| D18 | **Standalone app routes** (product owner's landing-page brief, 4 Dec 2026): `/` is the CubeSatDigitalTwin landing page (project, researcher, research projects, ecosystem); the interactive platform moved from `/` to `/platform`; `/keynote`, `/tutorial`, `/lesson/…` and `/experiment/eclipse-survival` are unchanged. Inside a lab package `/` still opens the platform and the landing images are excluded. AutonomousEV is not changed by this decision. | Decided, implemented |
| D19 | **HD1–HD11 approved as recommended** (product owner, 5 Dec 2026), as listed in [H0-REFERENCE-HARDWARE-ARCHITECTURE §8](H0-REFERENCE-HARDWARE-ARCHITECTURE.md): PC/104 outline and stack (HD1); six 4 × 8 cm cells per long face, 6S1P, area 0.018108 m² as a versioned change in H2 (HD2); 2S1P generic 18650, 2.8 Ah, 20.2 Wh (HD3); per-face buck MPPT → 2S bus → 5 V/3.3 V rails → load switches with the §5.7 inhibits (HD4); CERN-OHL-P-2.0 for hardware design files, MIT for code (HD5); own OBC design, PyCubed as study reference (HD6); 4 kg kept in L1 until the bottom-up mass exists (HD7); in-browser TypeScript circuit models, ngspice cross-check (HD8); rigid body + wheels as opt-in L2, tilted dipole first (HD9); V/B fidelity labels (HD10); LG M50 OCV shape from PyBaMM `Chen2020`, labelled representative (HD11). The owner also asked that every hardware item look like real hardware in realistic, interactive, animated 3D. | Decided; H1 started |
| D20 | **E6 installs approved, project-local** (5 Dec 2026): PyBaMM into `python/.venv`; ngspice and KiCad through Homebrew. Versions are recorded in `documentation/H-TOOL-INSTALLS.md`. The website never depends on them. | Decided |
| D21 | **Legacy `/space/cubesat` migrates to 6378.137 km** (5 Dec 2026), so it agrees with CubeTwin (94.6 min at 500 km). | Decided |
| D22 | NASA's original Blue Marble / Black Marble images may be downloaded to a scratch folder for the texture pixel match; nothing downloaded is committed (5 Dec 2026). | Decided |
| D23 | **PCB route per board class: procedural** (H1 spike, 5 Dec 2026). The EPS board as a KiCad 10 GLB export: 12.4 MB, 16,897 draw calls, 30 fps alone; procedurally: 29 draw calls inside a 60 fps scene, every part pickable by registry ID. KiCad stays the design source for H2 schematics and layouts; any KiCad GLB would need an optimisation step and baked part IDs first ([H1-PCB-ROUTE-SPIKE](H1-PCB-ROUTE-SPIKE.md)). | Recommended from measurement; the owner may reverse it |
| D24 | **Research terminology and `/research` routes** (product owner's "Global Research Terminology & Positioning Update" brief, 7 Dec 2026). Public wording: Tutorial → Research, Lesson → Research Study, Chapter → Research Module, Curriculum → Research Framework, Start/Continue Learning → Explore/Continue Research, Learning Objectives → Research Objectives, Practical Exercise → Engineering Experiment. `/research` and `/research/<slug>` are canonical; `/tutorial`, `/lesson` and `/lesson/<slug>` redirect permanently (308, query string and fragment kept). The navigation is Platform, Hardware, Research, Experiments, Keynote, Docs, plus Contact Us (kept from the owner's earlier contact brief). Each study and the Research page state the evidence level from the registries (simulation-based, numerically verified; not experimentally validated; not hardware-connected). Internal identifiers (`LESSONS`, `lessonHref`, `LessonShell`, `chapter`, CSS classes, the progress storage key) are unchanged, so saved progress survives. The Keynote keeps its "chapters" (it is a talk). D18's routes are superseded. | Decided, implemented |

## 2. Risk register

| # | Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- | --- |
| R1 | Scope: the full programme spans many releases | High | High | Quality-gated releases; the curriculum map labels planned lessons honestly |
| R2 | Licensing of code, assets, audio, fonts and data | Medium | High | D1; `THIRD_PARTY_NOTICES.md` and provenance per asset; only NASA Blue Marble (public domain) for Earth imagery |
| R3 | TS and Python drift apart | Medium | High | Independent fixtures plus cross-runtime agreement tests |
| R4 | Visual quality below the bar | Medium | High | Hero composition per slide; screenshots at three sizes; overlap and clipping audit |
| R5 | Parameters without citable sources | High | High | Provenance per value; cited values verified (11-REFERENCES); the rest labelled assumptions |
| R6 | Overclaiming | Medium | High | Maturity statement on every surface; synthetic data labelled in code |
| R7 | Frame or unit mixing | Medium | Medium | One physics frame; one render conversion; tests |
| R8 | Performance on low-end devices | Medium | Medium | Quality tiers, lazy 3D, posters; measured profiles |
| R9 | Auth and host complexity | Medium | Medium | D2/D3; host-mapped browser checks |
| R10 | Uncommitted work deployed by a mid-task commit to `main` | Medium | Medium | Keep AutonomousEV buildable at every pause; nothing linked before it renders |
| R11 | Next.js 16 API changes | Medium | Low | Read the bundled guides before route code |
| R12 | Vendored copy edited by hand | Low | Medium | Per-file checksum test against the manifest |
| R13 | References not accessible | Medium | Medium | Marked unverified in 11-REFERENCES; not presented as verified |
| R14 | React 19 + drei `<Html>` crash; R3F context loss on unmount | Known | Medium | DOM-overlay labels; ignore context loss after unmount |
| R15 | "Digital Twin" name misread as an operational twin | High | Medium | M2 statement; operational twin needs asset data, synchronization and validation |
| R16 | No J2 in L1, so β drifts unrealistically in multi-day ephemeris runs | Known | Medium | Reference scenarios use β mode; limitation stated in the orbit model card |
| R17 | npm 10.9.7 crashed resolving optional peer dependencies (`edgesOut` of null) | Known | Low | `.npmrc` sets `legacy-peer-deps=true`; peers are listed explicitly in `package.json` |
