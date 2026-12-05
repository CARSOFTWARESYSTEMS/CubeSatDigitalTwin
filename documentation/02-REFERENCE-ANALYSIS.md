# 02 · Reference analysis

Release R0 · 4 December 2026 · Status: draft for review

Each reference was opened in the desktop app's built-in browser on 4 December 2026. Optional cookies were declined each time. Where local source exists, the source was read as well. The question for each one: what does it do that CubeTwin should adopt, and what should CubeTwin deliberately not copy?

## Things Workshop — things-workshop.com

**Inspected:** home page and the full *How does a solar panel work?* explainer (text, controls, sources, model notes). three.js r185 (`window.__THREE__`), one canvas, no GLB/glTF/KTX2/HDR requests seen. The Performance API showed ≈280 KB transferred, but cross-origin sizes may read as zero, so treat that as a lower bound.

How the solar explainer works:

1. **The title is a question**, and one plain sentence answers it before any detail.
2. **A model-driven readout, honestly qualified.** The circuit card shows 216.2 W · 32.88 V · 6.58 A for three 20-cell strings into a fixed 5 Ω load, labelled "Ideal fixed-load operating point — not MPPT or a product rating."
3. **Few controls:** sunlight (W/m²), tilt, shade on one cell, bypass diodes on/off, part labels. Three model views: complete panel, layer stack, string circuit.
4. **Predict, then test.** A multiple-choice question asks what disabling the bypass diodes does, and the model answers it.
5. **"What this model leaves out"** states the equation (`V = Vt ln(1 + (Iph − I)/I0)`), the authored parameter values, and every omitted effect (series/shunt resistance, temperature, spectrum, reverse breakdown, hot spots…), followed by "Draft for review".
6. **Sources per claim** (DOE, NREL, OpenStax), with published and updated dates.
7. Understand / Step by step / Sources tabs beside the model; speed, pause, share-as-GIF, "view in your space".

**Adopt:** question titles; answer first, depth on demand; a short control set; model-view switching (assembled / layers / circuit ↔ assembled / exploded / power flow); predict-then-test; a per-model "what this leaves out" block containing the actual equation and parameter values; citations per claim; procedural geometry at small download size.

**Go beyond it:** Things Workshop stops at one component with an authored ideal model. CubeTwin's lesson goes on to Derive (with units, assumptions, validity), Implement (TS and Python side by side), Validate (analytical benchmarks visibly passing) and Research (downloadable, reproducible). It also couples subsystems: the panel's power changes the battery, which changes the mode.

## Blueprint — blueprint.io

**Inspected:** public landing page only. No account was created, so the design flow itself was not exercised.

What the page shows: a prompt ("Create a robotic arm") that produces Parts, Wiring and Mech tabs, a parts list "with real listings, real prices", and a community gallery with part counts (Desktop Robotic Arm, 19 parts; WiFi 3D Printer, 49 parts).

**Adopt:** the idea that one design yields linked views: requirements → parts (BOM) → wiring (interfaces) → mechanical layout. For CubeTwin those views already exist in the engineering graph: component, interfaces, budgets.

**Deliberately different:** CubeTwin does not generate designs from prompts. Its configurator (R3+) takes structured inputs, and every number comes from deterministic budget models: mass, power, energy, link, data. It flags missing or inconsistent inputs and never declares a mission feasible because one budget closes. Purchasing links are out of scope. The landing page shows no physics validation, but its internals could not be inspected.

## iTelematics Space Digital Twin — itelematics.com/?space_digital_twin=1

**Inspected live** (satellite scene started in full screen, screenshot taken) **and from source** (`iTelematicsWebApp/src/components/space-twin`, `src/lib/space-twin`).

- Scene tabs: Satellite · Orbital Constellation · Spacecraft · Space Station (plus Power & Energy, Solar System on the page). Each scene plays in stages, e.g. *Reveal → Explore → Health → Recovery*, with play / restart / skip.
- Subsystem chips (Solar arrays, Battery & EPS, Computer, Attitude, Thermal, Comms) and click-on-model selection.
- Every view states its limits: "Simplified engineering model … Simulated values, not flight data · 1 s on screen = 5 simulated minutes", plus "Model assumptions and limits".
- Visual language: gold MLI bus, dark-blue cell-grid wings, Earth limb with clouds and atmosphere, deep-navy UI, mono uppercase labels, cyan telemetry accents.
- A schematic orbit strip (Sun, state, solar W, load W, battery %, margin, link) shows the 6U reference case.

**Adopt:** the staged-playback grammar, the subsystem chips, the "1 s = N simulated minutes" time label, full screen and share, and the visual language as the quality bar. The owner's recorded preference (26 Nov 2026) is iTelematics' theme, "but better than it".

**Improve:** in the iTelematics scene the values are scripted per stage for a reference case. In CubeTwin every value on screen comes from the engine for the current parameters, and the presenter can change them.

## Gamyaa Keynote — gamyaa.in/aerosystems/keynote

**Inspected live** (opening slide) **and from source** (`gamyaa/src/components/keynote`).

- Six slides. Large left-aligned type (title, secondary line, one row of mono labels), a spacecraft illustration on the right, slide counter bottom-left, progress dashes, prev/next bottom-right, restart / full screen / close top-right.
- Controller (see 01-EXISTING-SYSTEM-AUDIT §5): builds per slide, URL hash, keyboard set, swipe, one mounted slide, 2.8 s idle hide.
- Content and logic are separate. The worked example is computed from the demo's own data and rules.

**Adopt:** the controller model (builds, hash URL, keyboard and swipe set, idle hide, one live slide), the typography scale and composition, and data-derived slide values.

**Extend:** 10 slides instead of 6; live R3F scenes instead of an illustration; a Scientific Details overlay; presenter notes; captions and transcript; optional narration; autoplay that pauses when a viewer interacts.

## Summary: what CubeTwin combines

| From | Take | CubeTwin's own addition |
| --- | --- | --- |
| Things Workshop | Question-first, minimal controls, honest model notes, per-claim sources | Derivation, code, validation and reproducible downloads per lesson; coupled subsystems |
| Blueprint | Linked requirement → parts → wiring → layout views | Deterministic budgets and consistency checks, no generative design |
| iTelematics | Cinematic staged 3D, subsystem chips, time-scale labels | Every value live from the engine and editable |
| Gamyaa Keynote | Presentation controller and typography | Live science on slides, details overlay, narration and captions |
