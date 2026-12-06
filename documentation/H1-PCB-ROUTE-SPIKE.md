# H1 · PCB route spike: KiCad GLB export vs procedural generation

5 December 2026. One board (the EPS board, 131 placed parts) through both routes named in [H0-3D-ASSET-PIPELINE](H0-3D-ASSET-PIPELINE.md), measured on the same machine on the same day. Nothing here is extrapolated to other hardware.

## Method

| | KiCad route | Procedural route (current) |
| --- | --- | --- |
| Source | `spec/hardware/ct-ref-3u.hardware.json`: the same 131 parts, positions and rotations | Same registry |
| Build | `scripts/spike-kicad-board.mjs eps` writes `eps.kicad_pcb` with KiCad 10.0.8 library footprints at the registry positions (plus four M3 mounting holes and the board outline), then `kicad-cli pcb export glb --subst-models --include-pads --include-silkscreen --include-soldermask` | `packages/three/src/hardware/Board.tsx`: instanced packages, leads and pads; copper, mask and silkscreen drawn from the layout |
| Rendering | three.js 0.186.1 `GLTFLoader`, RoomEnvironment, ACES, 1440 × 900, DPR 1, headless Chromium 151 with ANGLE Metal; the board alone | The full `/hardware` scene (production build); the EPS board's meshes counted with the three.js devtools hook |
| Output | `.tools/spike/` (git-ignored); the KiCad library footprints and 3D models are CC BY-SA 4.0 with the design exception, so no derived file is committed | In the bundle |

Machine: Apple M1, macOS 26, load average 7–18 during the runs.

## Results

| Measure | KiCad GLB (EPS board alone) | Procedural (EPS board inside the full spacecraft) |
| --- | --- | --- |
| Download for the board | 12.4 MB GLB (12,392,224 bytes, no compression) | No board file: generated from the registry (the whole app's JS and assets are 10.9 MB uncompressed) |
| Export or generation time | 9.3 s (`kicad-cli`, offline step) | At page load (part of the scene build) |
| Meshes / primitives | 118 meshes, **16,895 primitives**, nothing instanced | 18 meshes, 14 of them instanced |
| Draw calls per frame | **16,897** (the board alone) | **29** for the board; 344 for the whole spacecraft |
| Triangles per frame | 275,403 | 96,966 for the board; 277,806 for the whole spacecraft |
| Frame rate | **30 fps** (board alone) | 60 fps (whole spacecraft, `/hardware`, see [performance-h1.json](evidence/performance-h1.json)) |
| JS heap | 150 MB | 33–38 MB (whole page) |
| Materials | 24 (`mat_0`…`mat_23`, colour only, no names) | Named PBR classes (copper ENIG, mask by colour, epoxy, ceramic, tin, …) |
| Naming fidelity | 113 of 131 parts carry their reference designator as the node name. The 18 missing are the 12 DFN-8 3 × 3 mm MOSFETs and 6 QFN-16 3 × 3 mm controllers: KiCad 10's library has the footprints but **no 3D bodies** for them, so they export as bare pads | 131 of 131 parts pickable by registry ID (`eps:U801`) |
| Colour fidelity | Solder mask came out grey although the stackup asks for black; KiCad library body colours (realistic per package) | Mask colour per board from the registry; package colours by class |
| Shape fidelity | Higher for connectors and sockets (JST GH housings, pin-socket cavities, tantalum polarity band from the library models) | Generic package outlines with leads and pads; connectors are simplified boxes with pins |

## Decision (per board class)

| Board class | Route | Why |
| --- | --- | --- |
| PC/104 stack boards (EPS, OBC, battery carrier, ADCS, UHF, payload) | **Procedural** | 29 draw calls against 16,897 for the same board, 60 fps against 30 fps, exact registry IDs for picking, inspector and telemetry. The KiCad GLB alone exceeds the whole-scene budget (≤ 400 draw calls) about 42 times |
| Solar-panel PCBs and the antenna deployer board | **Procedural** | Few parts; the cells and the deployer mechanism are not KiCad library parts |
| Connector and socket bodies | **Procedural, dimensioned from the KiCad library** | The library models are the better shape reference; their dimensions may inform the procedural bodies (facts, not files) |
| Manufacturing view (future, H2+) | KiCad as the design source; any GLB goes through an optimisation step before it reaches the browser | Not tested here: merging primitives by material (for example with glTF-Transform `join`/`instance`) would cut the draw calls, but per-part picking would then need IDs baked into a vertex attribute. That is a separate experiment |

The procedural route stays the default for H2. The KiCad route is kept as a script (`scripts/spike-kicad-board.mjs`) so the experiment can be repeated after a library or exporter update.

## Reproduce

```bash
node scripts/spike-kicad-board.mjs eps
```

Needs `.tools/KiCad.app` (see [H-TOOL-INSTALLS](H-TOOL-INSTALLS.md)). Prints the GLB statistics and writes `.tools/spike/eps.kicad_pcb`, `eps.glb` and `eps.glb.json`.
