# H0 · 3D asset pipeline

Companion documents: [H0-HARDWARE-FIDELITY-AUDIT](H0-HARDWARE-FIDELITY-AUDIT.md) (reference keys in brackets are defined in its §8), [H0-REFERENCE-HARDWARE-ARCHITECTURE](H0-REFERENCE-HARDWARE-ARCHITECTURE.md), [H0-COMPONENT-REGISTRY](H0-COMPONENT-REGISTRY.md), [H0-BEHAVIORAL-MODEL-STRATEGY](H0-BEHAVIORAL-MODEL-STRATEGY.md), [H0-3D-ASSET-PIPELINE](H0-3D-ASSET-PIPELINE.md), [H0-IMPLEMENTATION-PLAN](H0-IMPLEMENTATION-PLAN.md).

4 December 2026 · Status: proposal for review. How CT-REF-3U geometry is produced so that every visible part is traceable to the reference design, licensable, fast enough to explore, and testable.

## 1. Hybrid sources

| Geometry class | Source | Why | Examples |
| --- | --- | --- | --- |
| Configurable structure | Parametric TypeScript (as today), driven by the registry and CDS values | Dimensions are parameters; mass and CoM come from the same definition | Rails, frames, ribs, end plates, panel substrates, stack rods and spacers |
| Electronic boards | Generated from each board's own KiCad project (schematic + layout) | The board the user sees **is** the schematic's layout: same parts, same nets, same reference designators | EPS, battery carrier, OBC, ADCS, UHF, payload, panel PCBs |
| Mechanically detailed parts | Our own CAD (CadQuery or FreeCAD scripts) exported to STEP (archive/download) and GLB (viewer) | Revolved and machined shapes, cutaways | Reaction-wheel housing and rotor, torque rods, antenna release, deployment switch, cell holders |
| Standard parts | Parametric generators | Thousands of identical parts must be instanced | ISO metric screws, nuts, spacers, 18650 cells, SMD packages |
| Internal physics | Conceptual geometry in a distinct visual style, always labelled CONCEPTUAL | Shows mechanisms without implying proprietary knowledge | Cell jelly roll, MOSFET cross-section, motor field, inductor flux |

Third-party CAD or PCB files are used only where the licence allows (see §6); the default is our own designs.

## 2. PCB pipeline

```mermaid
flowchart LR
  SCH["KiCad schematic<br/>(hardware/boards/BOARD/)"] --> NET["Netlist export<br/>(nets, refdes, pins)"]
  SCH --> SVG["Schematic SVG export<br/>(symbols keyed by refdes)"]
  PCB["KiCad layout<br/>(.kicad_pcb)"] --> GLB["3D export<br/>(kicad-cli pcb export glb)"]
  PCB --> POS["Position export<br/>(refdes, x, y, rotation, side)"]
  PCB --> PARSE["Layout parser<br/>(s-expression: outline, pads, tracks, zones, silkscreen)"]
  GLB --> POST["Post-process<br/>node naming, instancing, compression"]
  PARSE --> GEN["Procedural board generator<br/>(copper, mask, silkscreen textures; package meshes)"]
  POST --> CHOOSE{"H1 spike<br/>chooses per board"}
  GEN --> CHOOSE
  NET --> REG["Registry + interface table"]
  POS --> REG
  CHOOSE --> SCENE["three.js scene<br/>(nodes = registry IDs)"]
  SVG --> INSPECT["Inspector schematic view"]
  REG --> SCENE
  REG --> INSPECT
```

Two routes produce the same named nodes; the H1 spike measures both on the EPS board and chooses per board:

- **A. KiCad 3D export.** `kicad-cli pcb export glb` (KiCad 9 or newer [KICAD-CLI]; the flags `--include-tracks`, `--include-pads`, `--include-zones`, `--subst-models` appear in a KiCad packaging issue (kicad-cli-docker #8) and must be confirmed on the installed version). Then: name nodes by reference designator (from the export or by matching the position file), deduplicate identical packages into instances, compress (meshopt or Draco), bake copper/mask/silkscreen into KTX2 textures. Strength: exact 3D models from the libraries. Risk: node naming, colours (a Docker build was reported to drop colours), size.
- **B. Procedural generation from the layout file.** Parse the open `.kicad_pcb` s-expression format: board outline (Edge.Cuts), pads, tracks, zones, drills, silkscreen; render copper/mask/silkscreen textures from the real layout; build package bodies parametrically (SOIC, QFN, DFN, 0402–1210, inductors, connectors) from footprint dimensions. Strength: full control, small, instanced, exact layout textures. Risk: parser maintenance.

Either way the textures show the board's actual copper and silkscreen; the random-trace texture (`pcbTexture()`) is retired.

**Selection sync.** The schematic SVG from `kicad-cli sch export svg` carries symbol references; the inspector maps refdes ↔ SVG group ↔ 3D node ↔ registry record ↔ model card ↔ telemetry channel ↔ source file. Selecting `eps:L101` in any view highlights it in all of them.

**Board banner.** Every CT-REF-3U board carries the silkscreen text "CT-REF-3U · EDUCATIONAL REFERENCE DESIGN · NOT FOR FLIGHT".

## 3. Mechanical pipeline

- Parametric TypeScript stays for the structure because it already shares parameters with the engine. H1 adds rounded rails (≥ 1 mm), end standoffs, ribs, tapped holes, fasteners (instanced), deployment-switch pockets, spring plungers and the RBF feature.
- Detailed parts are authored as scripts (CadQuery, Apache-2.0, or FreeCAD, LGPL-2.1 [TOOLS]) so that sources are text, diffable and reproducible. Each script exports STEP (for download and for engineering review) and a GLB (for the viewer). The exported GLB is a build artefact, regenerated in CI.
- Units: metres in glTF; the body frame (+Z long axis, ±X/±Y long faces) is the scene frame of every asset, so assets drop in without per-asset rotation fixes.

## 4. Scene organisation and semantic zoom

| Level | Camera distance (typical) | Loaded content | Notes |
| --- | --- | --- | --- |
| L0 spacecraft | 0.4–4 m | Structure, panels, board outlines with low-detail parts | Default view; must stay at the measured R1 frame rate |
| L2 assembly / board | 0.08–0.4 m | Full board GLB (lazy-loaded), harness routes, connectors | One board at a time at full detail |
| L3 component | 5–40 mm | The component's package mesh, pins, nearby nets highlighted | Camera focus with damped transition (instant under reduced motion) |
| L4 internal | 0.5–10 mm (conceptual scale) | Cutaway or conceptual model | Distinct "conceptual" material and label |
| L5 phenomenon | — | Diagram and live model plot, not geometry | Shown in the inspector |

Technique already in place and reused: logarithmic depth buffer (true-scale Earth and millimetre parts in one scene), adaptive DPR with a 1.5 cap. New: per-node level of detail, lazy board loading, instancing, clipping planes for cutaways, ghosting (selective transparency) of occluders, hierarchical explode vectors derived from the assembly graph (each node explodes relative to its parent), and a local explode control on the selected assembly.

## 5. Materials and look

- PBR parameters per material class: solder mask (per-board colour), ENIG pads, tinned copper, FR-4 edge, silkscreen, anodised aluminium (colour by alloy finish), stainless fasteners, nickel strip, Kapton, coverglass with AR coating, ferrite, copper winding.
- Lighting stays physically motivated (Sun, Earth albedo fill, environment map). No bloom, no emissive decoration, no holographic effects. Power-flow overlays are thin, labelled and driven by model currents.
- Conceptual geometry uses a deliberately different, flat style so it cannot be mistaken for hardware.

## 6. Licensing rules for assets

| Source | Licence | Allowed use | Obligations |
| --- | --- | --- | --- |
| CT-REF-3U boards and CAD (ours) | Proposed CERN-OHL-P-2.0 (HD5) | All | Notice and licence file in each package |
| PyCubed hardware [PYCUBED] | CC BY-SA 4.0 (hardware), MIT (software) | Study; derivation only if HD6 chooses it | Attribution; derived hardware files must be CC BY-SA 4.0 |
| UPSat hardware [UPSAT] | Per repository: `upsat-eps-hardware`, `upsat-adcs-hardware`, `upsat-comms-hardware` CERN OHL v1.2; software repositories GPLv3; others to verify | Study; derivation only from a repository whose licence has been confirmed | CERN OHL v1.2 reciprocal obligations for modified designs |
| KiCad library footprints and 3D models [KICAD-LIB] | CC BY-SA 4.0 with an exception waiving article 3 for designs and generated files that use the libraries | Use in our boards and in the exported board geometry | Keep the library licence on any redistributed library collection (we do not redistribute the libraries themselves) |
| AZUR SPACE data sheet and STEP [AZUR-3G30-4x8] | © AZUR SPACE; STEP "on request" | Cite published dimensions and electrical values; build our own parametric cell | Do not redistribute the PDF or any STEP file |
| ISISPACE data and STEP [ISIS-ICEPS2] | All rights reserved | Benchmark in paraphrase only | Never copy values, figures or files |
| NASA Blue Marble / Black Marble | Public domain (NASA) | Earth textures (existing) | Credit; record provenance |

Build tools are used, not shipped: CadQuery (Apache-2.0), FreeCAD (LGPL-2.1), glTF-Transform (MIT) and meshoptimizer (MIT) [TOOLS]; ngspice (Modified BSD with per-file exceptions [NGSPICE]) runs locally only. If any tool is ever bundled (e.g. a WebAssembly ngspice through EEcircuit-engine), its licence files ship with it.

Every asset gets an entry in `THIRD_PARTY_NOTICES.md` (or "ours, CERN-OHL-P-2.0") and a provenance field in the registry. A test fails if a GLB node or texture has no provenance.

## 7. Performance budgets (to be measured, not assumed)

Per the R1 rule "profile before attributing performance", targets are set now and verified with measurements on the reference machine (Apple M1, Chromium with ANGLE Metal, DPR 2 with the 1.5 cap) at 1440 × 900, 768 × 1024 and 390 × 844:

| Metric | Target | How measured |
| --- | --- | --- |
| Frame rate, L0 assembled view | ≥ 60 fps (as R1) | `scripts/measure-performance.mjs` extended |
| Frame rate, EPS board at L2 with all parts | ≥ 60 fps | Same, scripted camera path |
| Draw calls at L0 | ≤ 400 | `renderer.info.render.calls` |
| Triangles at L0 / at board zoom | ≤ 1.5 M / ≤ 3 M | `renderer.info.render.triangles` |
| Board GLB, compressed | ≤ 3 MB each | File size in CI |
| Initial download added by H1 | ≤ 5 MB before any board is opened | Network log |
| Selection sync latency (3D → schematic highlight) | ≤ 100 ms | Performance marks in the e2e script |

If a target is missed, the report states the measured value and the cause found by profiling; targets are not silently relaxed.

## 8. Geometry verification

| Test | Checks |
| --- | --- |
| Registry coverage | Every mesh and wire has a registry ID; every registry record with geometry has a node |
| Envelope | Assembled spacecraft within 100 × 100 × 340.5 mm plus allowed protrusions ≤ 6.5 mm on side faces (CDS 2.2.3) |
| Rails | Width ≥ 8.5 mm to first protrusion; end contact ≥ 6.5 × 6.5 mm |
| Boards | Outline within ±0.1 mm of the PC/104 outline; holes on the verified pattern |
| PCB consistency | Parts in the scene = parts in the layout = parts in the BOM; nets on visible wires = nets in the netlist |
| Interference | No interpenetration between assemblies in the assembled state (bounding-volume overlap test) |
| Mass properties | Bottom-up mass ≤ 6.00 kg; CoM within CDS Table 2 |
| Visual review | Screenshots at three sizes, assembled / exploded / x-ray / cutaway, checked into `documentation/evidence/` with each milestone |

## 9. Downloads

Each hardware laboratory package (from H2) contains the board's KiCad project, schematic PDF, BOM (generic parts), STEP of our own parts, the component and subsystem model sources (TypeScript and Python), notebooks, fixtures, verification results, licence files and a README stating: *educational reference design, not manufacturing-ready, not flight hardware*. No proprietary file is included.
