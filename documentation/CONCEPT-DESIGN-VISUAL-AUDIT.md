# Concept Design: visual audit and redesign of the 49 scenes

14 December 2026. Page: `/concept-design`. Scene *n* is `/concept-design#n`. This report covers the brief "Complete Cinematic Visual
Quality Audit and Redesign".

**How the scenes were examined.** Every scene was opened in a browser and photographed at its beginning, middle and end, on a
desktop screen (1440 x 810) and on a phone-sized screen (390 x 844, touch), before and after the work: 4 x 147 pictures. All of
them were looked at. The "after" pictures were taken again from the final version. The sheets are in [`evidence/concept-design/`](evidence/concept-design/): `before-after-desktop-*.jpg` and
`before-after-phone-*.jpg`, before above and after below.

**About the scores.** They are the author's own estimate with the brief's weights, made from those pictures and the measurements
below. Nobody independent has checked them, and they are not a certificate. Photorealism cannot be measured with a tool. Speed points follow
a fixed rule (section 6). Scene 49 is words on a plain ground; its realism points only say that it is drawn cleanly.

## 1. Result

| | Before | After |
| --- | --- | --- |
| Average score | 75 | 89 |
| Lowest scene | 55 (scene 8) | 84 (scene 28) |
| Scenes with a critical defect | 9 | 0 |
| Scenes at 90 or more | 0 | 22 |

**The brief's release line of 90 points for every scene is not reached.** 22 of 49 scenes reach it, and the target of 95 is
reached by none. What still separates the others from 90 is in section 9.

The film's structure did not change: five acts, 49 scenes, narration, captions, theme and fonts. Notes and labels were corrected where
a picture now shows a real place. Changed at the owner's request: scene 49, smaller buttons, the Share panel and full screen (section 8).

## 2. Root causes

Nine causes explain the defects of all 49 scenes. Most were shared, so they were repaired once for every scene.

| Cause | What was wrong | Where | Repair |
| --- | --- | --- | --- |
| R1 | Hardware stood in an empty blue gradient. Metal and cell glass had nothing to mirror, so they looked like black plastic | the engine's studio (`cinema/stage.ts`, read only) | A clean integration room, rendered once as a full sphere, is mirrored in the hardware and stands out of focus behind it: `concept/room.ts`, `scripts/concept-plates/room.py` |
| R2 | The valley was drawn from simple shapes and computed noise colours | `concept/valley-field.ts`, `concept/scenes/valley.ts` (both removed) | Landscapes rendered in Blender with scanned plants and surfaces, cut into distance slices; water, rain, mist and wind move live in the browser: `concept/scenes/plate.ts`, `scripts/concept-plates/` |
| R3 | "Satellite images" and the flood map were inventions | the same files | Real Copernicus Sentinel-2 images of a real flood; the map is computed from them: `concept/scenes/satellite.ts`, `scripts/concept-plates/satellite.py` |
| R4 | The Earth was violet and pink: colour correction for air was applied before the blue of the air | `cinema/sky.ts` (read only) | Land and air colours corrected for the film alone: `concept/earth.ts` |
| R5 | Signals, gates and edges glowed like neon | effects made for lecture slides | Thin, pale and without glow: `concept/quiet.ts`, `concept/scenes/link.ts`, `concept/FilmCanvas.tsx` |
| R6 | Titles, labels and charts stood over the hardware | `concept/film.ts`, `draw/*.tsx` | Each shot can stand beside its words (`frame` in `concept/shots.ts`); labels cannot leave the screen (`concept/parts.tsx`) |
| R7 | Shots were joined by a blink to black, fast zooms had hard blocks, and the picture size jumped | `concept/shots.ts`, `FilmCanvas.tsx` | Shots dissolve into each other (`concept/dissolve.ts`); flights are smooth and have shutter blur; one frame rate per scene; the picture is made smaller only when that helps |
| R8 | The piece of debris was a low-polygon rock | `concept/scenes/space.ts` | Torn sheet metal |
| R9 | The spacecraft was too dark in orbit | shared light | More light from the Sun and from the Earth in orbit scenes |

## 3. Scores and defects, scene by scene

Points: realism 25, engineering accuracy 25, motion and physics 15, composition 10, data 10, speed 10, narration 5. The seven numbers
stand in this order. Severity is that of the defect found before.

| Scene | Title | Severity | Defect found | Cause | What was done | Before | After |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [1](/concept-design#1) | Opening title | minor | Earth's limb red and thin; button row fine | R4 | Earth recoloured | **87** (21 24 13 9 9 7 4) | **92** (22 24 13 9 9 10 5) |
| [2](/concept-design#2) | A satellite in orbit | major | Earth violet; spacecraft nearly black in the first seconds | R4 R9 | Earth recoloured; light on the spacecraft in orbit raised | **81** (18 22 13 8 9 7 4) | **91** (21 23 14 9 9 10 5) |
| [3](/concept-design#3) | It began on Earth | critical | Valley of smooth polygons, trees as dark balls, no village, painted-looking hills | R2 | New landscape rendered in Blender with real ground and plant scans; moving water, mist and wind in the browser | **64** (9 20 10 7 7 7 4) | **88** (21 23 13 9 9 8 5) |
| [4](/concept-design#4) | The problem | critical | Grey boxes as houses, flat grey water, rain hard to see | R2 | New village; water that rises, mirrors sky, trees and houses and carries rain rings. Second round: the rise runs clean from start to end; the camera starts nearer to the picture's own viewpoint, so the grass in front is not stretched | **62** (9 19 10 6 7 7 4) | **89** (21 23 13 9 9 9 5) |
| [5](/concept-design#5) | The bigger picture | critical | Flooded valley made of flat colours; trees as dots; then a violet Earth | R2 R4 | New view of the flood from the air, cloud, the same flood in a real satellite image, then Earth from orbit | **61** (9 19 10 6 7 6 4) | **88** (21 23 13 9 9 8 5) |
| [6](/concept-design#6) | An idea becomes a mission | major | Earth violet and over-sharp | R4 | Earth recoloured; numbers and orbit unchanged | **78** (17 22 13 6 9 7 4) | **90** (21 23 13 9 9 10 5) |
| [7](/concept-design#7) | Define the mission | critical | Invented river map in flat blue; black gap and flicker between shots | R3 R7 | Real Sentinel-2 image of a real flood, taken strip by strip; map made from the same image; shots dissolve | **59** (10 17 9 6 8 5 4) | **92** (22 23 13 9 10 10 5) |
| [8](/concept-design#8) | Define success | critical | Invented image from above; hard blocks flickered during the zoom (17-28 % of the pixels changed back between frames) | R3 R7 | Real Sentinel-2 image; picture elements of 80, 40, 20 and 10 m averaged from it; smooth flight with shutter blur | **55** (9 17 7 6 8 4 4) | **93** (23 23 13 9 10 10 5) |
| [9](/concept-design#9) | What must we build? | major | Boards float in front of a violet Earth; metal reflects nothing | R1 R4 | Earth recoloured; room light mirrored in metal | **81** (17 23 13 8 9 7 4) | **90** (20 24 13 9 9 10 5) |
| [10](/concept-design#10) | Analyse before designing | major | Spacecraft in an empty blue gradient | R1 | Integration room behind it and mirrored in it. Second round: the shell stays open once it has opened | **80** (16 23 13 8 9 7 4) | **90** (21 24 13 9 9 9 5) |
| [11](/concept-design#11) | Everything is connected | critical | Middle shot was an invented top view with a canal | R1 R3 | Dry-season Sentinel-2 image of the same place; room behind the hardware | **65** (12 18 11 7 7 6 4) | **90** (21 23 13 9 9 10 5) |
| [12](/concept-design#12) | Build it digitally first | major | Saturated blue model in an empty gradient; title touched the model | R1 R6 | Paler model, room behind it | **78** (15 23 13 7 9 7 4) | **88** (19 24 13 9 9 9 5) |
| [13](/concept-design#13) | CubeTwin | major | Empty gradient; bright blue edge | R1 R5 | Room; quiet edge | **81** (17 23 13 8 9 7 4) | **91** (21 24 13 9 9 10 5) |
| [14](/concept-design#14) | Physics. Mathematics. Data. | major | Earth violet; antennas black; formula close to the craft | R4 R6 R9 | Earth recoloured; craft lit and moved beside the words | **78** (17 22 13 7 9 6 4) | **88** (20 23 13 9 10 8 5) |
| [15](/concept-design#15) | One spacecraft | major | Black body on a blue gradient; cells look printed | R1 R9 | Room mirrored in cell glass and metal | **81** (17 23 13 8 9 7 4) | **91** (21 24 13 9 9 10 5) |
| [16](/concept-design#16) | Inside a CubeSat | major | Empty gradient; parts dark on their shadow side | R1 R9 | Room light on all parts. Second round: the lamp no longer turns the cells white | **81** (17 23 13 8 9 7 4) | **91** (21 24 13 9 9 10 5) |
| [17](/concept-design#17) | One interconnected system | major | Glowing cables | R1 R5 | Cable flow thin and without glow; room. Second round: the lamp no longer turns the cells white | **77** (15 22 12 8 9 7 4) | **88** (20 24 13 9 9 8 5) |
| [18](/concept-design#18) | From models to machines | major | Green board in empty space | R1 | Room behind and in the solder and metal | **80** (17 22 13 8 9 7 4) | **90** (21 23 13 9 9 10 5) |
| [19](/concept-design#19) | The energy of survival | major | Chart line over the craft; gradient | R1 R6 | Craft moved away from the chart; Earth recoloured. Second round: the grey field is named ("In shadow") | **78** (17 23 13 6 9 6 4) | **90** (21 24 13 8 10 9 5) |
| [20](/concept-design#20) | Engineering with confidence | major | Title over the stack; empty background | R1 R6 | Title and hardware stand apart; room | **74** (16 22 13 5 8 6 4) | **90** (21 23 13 9 9 10 5) |
| [21](/concept-design#21) | Hardware alone is not enough | major | Title over the stack | R1 R6 | Room; board seen closer | **79** (17 23 13 6 9 7 4) | **91** (21 24 13 9 9 10 5) |
| [22](/concept-design#22) | From sensors to software | major | Glowing cyan signal | R1 R5 | Thin pale signal; room | **77** (15 22 12 8 9 7 4) | **89** (20 23 13 9 9 10 5) |
| [23](/concept-design#23) | Sense. Decide. Act. | major | Glowing chip and cyan lines | R5 R6 | Quiet signal; craft moved from the title | **75** (15 22 12 7 9 6 4) | **88** (19 23 13 8 10 10 5) |
| [24](/concept-design#24) | The challenge of space | major | Earth violet; title over the Earth | R4 R6 | Earth recoloured and moved beside the title | **79** (17 22 13 7 9 7 4) | **90** (21 23 14 9 9 9 5) |
| [25](/concept-design#25) | Rehearse the mission | major | Earth pink; title over the craft | R4 R6 | Recoloured; craft moved to the right | **76** (15 22 13 6 9 7 4) | **88** (19 23 13 9 10 9 5) |
| [26](/concept-design#26) | The invisible failure | major | Title area and label over each other; saturated blue | R5 R6 | Label moved; colours calmer | **78** (15 23 13 6 10 7 4) | **87** (18 24 13 8 10 9 5) |
| [27](/concept-design#27) | Not every threat is physical | major | Broad cyan neon waves | R5 | Thin pale wavefronts | **72** (13 20 11 8 9 7 4) | **85** (18 22 12 9 9 10 5) |
| [28](/concept-design#28) | Protect the command path | major | Neon rings like a game | R5 | Pale thin gates; only the stopped command is amber | **68** (11 20 11 7 8 7 4) | **84** (17 22 12 9 9 10 5) |
| [29](/concept-design#29) | Security by design | major | Neon rings | R5 | As scene 28 | **68** (11 20 11 7 8 7 4) | **84** (17 22 12 9 9 10 5) |
| [30](/concept-design#30) | Simulation is not flight qualification | major | Bright glowing edge between hardware and model; gradient | R1 R5 | Quiet edge; room | **76** (14 22 12 8 9 7 4) | **89** (20 23 13 9 9 10 5) |
| [31](/concept-design#31) | Prove the spacecraft | major | Bench in an empty room | R1 | Integration room behind bench and chamber | **74** (16 21 12 7 8 6 4) | **87** (20 22 13 9 8 10 5) |
| [32](/concept-design#32) | Ready for launch | minor | Case in empty space | R1 | Room | **77** (17 21 12 8 8 7 4) | **87** (20 22 13 9 8 10 5) |
| [33](/concept-design#33) | The day has arrived | major | Deployer black in black | R1 R9 | Room light on the deployer | **74** (15 21 12 7 8 7 4) | **87** (20 22 13 9 8 10 5) |
| [34](/concept-design#34) | Beyond Earth | minor | Second half almost empty on the screen | R9 | Trail and limb brighter; speed from the engine | **79** (19 21 12 7 9 7 4) | **86** (19 22 13 8 9 10 5) |
| [35](/concept-design#35) | Deployment | major | Earth violet-pink | R4 | Earth recoloured | **81** (18 22 13 8 9 7 4) | **90** (21 23 13 9 9 10 5) |
| [36](/concept-design#36) | Alone in space | minor | Spacecraft dark, then very small (wanted: it is alone) | R9 | More light on the craft | **82** (18 23 13 8 9 7 4) | **89** (19 24 14 8 9 10 5) |
| [37](/concept-design#37) | Bringing the spacecraft to life | major | Earth violet | R4 | Earth recoloured | **79** (17 22 13 7 9 7 4) | **88** (20 23 14 9 9 8 5) |
| [38](/concept-design#38) | Hello, Earth | critical | Antenna as a black outline on an orange-green band; nothing of a place | R2 R4 | Dusk landscape with the engine's ground station in it; the antennas follow the computed pass | **66** (10 20 11 6 9 6 4) | **90** (21 23 13 9 9 10 5) |
| [39](/concept-design#39) | Life in orbit | minor | Earth violet at the start | R4 | Earth recoloured | **82** (18 23 13 7 10 7 4) | **91** (21 24 13 8 10 10 5) |
| [40](/concept-design#40) | Information from space | critical | Map of an invented place | R1 R3 | The same real flood map as in scene 7; room | **67** (13 18 11 7 8 6 4) | **90** (22 22 13 9 9 10 5) |
| [41](/concept-design#41) | Beyond one mission | major | Small satellites on a gradient; fields were invented | R1 R3 | Room; real dry-season image for farming | **72** (15 20 12 7 8 6 4) | **89** (21 22 13 9 9 10 5) |
| [42](/concept-design#42) | Something has gone wrong | major | Broad cyan rings over the chart | R5 | Thin pale wavefronts | **77** (15 22 12 7 10 7 4) | **88** (18 23 13 9 10 10 5) |
| [43](/concept-design#43) | What went wrong? | major | Title over the craft; saturated blue | R5 R6 | Craft moved to the right; calmer colours | **77** (15 22 13 6 10 7 4) | **87** (18 23 13 9 10 9 5) |
| [44](/concept-design#44) | Understand. Simulate. Recover. | major | Amber neon waves; title over the craft | R5 R6 | Thin wavefronts; craft moved | **74** (14 22 12 6 10 6 4) | **87** (19 23 13 8 10 9 5) |
| [45](/concept-design#45) | Space is not empty | major | Title over the Earth; dots like glitter; blue haze | R4 R5 R6 | Recoloured; smaller, paler dots | **75** (16 21 12 6 9 7 4) | **88** (20 22 13 9 9 10 5) |
| [46](/concept-design#46) | Protect the mission | major | Debris was a low-polygon rock; filled orange disc; title over it; on phones a straight cut in the clouds, where two satellite passes meet | R5 R6 R8 | Torn sheet metal; pale wire ellipsoids; moved from the title; Earth turned by 5 degrees, so the cut is out of view | **68** (12 19 12 5 9 7 4) | **87** (19 22 13 9 9 10 5) |
| [47](/concept-design#47) | Back to where it all began | critical | Valley with white boxes; trees as dots | R2 | New view after the flood with falling water; then Earth | **65** (10 19 11 7 8 6 4) | **88** (21 23 13 9 9 8 5) |
| [48](/concept-design#48) | Live demo | minor | None beyond the thin red limb | R4 | Earth recoloured | **87** (21 24 13 9 9 7 4) | **92** (22 24 13 9 9 10 5) |
| [49](/concept-design#49) | Thank you | minor | A different closing page from the Presentation's; on phones the numbers stood behind the progress line | owner's wish | The same Thank you page as slide 49 of the Presentation; on phones its lines stand above the controls | **87** (21 24 13 9 9 7 4) | **92** (22 24 13 9 9 10 5) |

## 4. Classes of scenes

The film shows in every scene what kind of truth it is. "Scientific details" names the class, the formulas and the limits.

| Class | Scenes |
| --- | --- |
| Real-world documentary imagery | 5, 7, 8, 11, 24, 40, 41 |
| Cinematic environment | 1, 3, 4, 5, 34, 38, 47, 48 |
| Spacecraft hardware | 2, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20, 21, 22, 23, 30, 31, 32, 33, 35, 36, 37, 40, 41 |
| Scientific diagram / engineering model | 9, 12, 13, 15, 16, 17, 18, 21, 22, 27, 28, 29, 30 |
| Physics-driven simulation | 6, 8, 10, 14, 19, 23, 25, 26, 34, 39, 42, 43, 44, 45, 46 |
| Earth and orbit (simulation and imagery) | 2, 6, 7, 14, 24, 25, 26, 35, 36, 37, 39, 45, 46, 47 |
| Operations and telemetry | 38, 42, 43, 44 |
| Closing page (words only) | 49 |

| What the film calls it | Scenes |
| --- | --- |
| Implemented |  |
| Simulated |  |
| Illustrative |  |
| Proposed |  |

Real satellite images carry their place, date and source on the screen. The landscapes of scenes 3, 4, 5, 38 and 47 carry
"Place made for the film". No picture is presented as an observation by CT-REF-3U, which has never flown.

## 5. Assets

The licence of every asset is in [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md).

| Asset | Size | Source | Licence | Used in |
| --- | --- | --- | --- | --- |
| `sat-flood.webp` | 2560 x 2560, 10 m per pixel | Sentinel-2, 28 May 2022 | Copernicus, free and open, credit shown | 5, 7, 8, 11, 40, 41 |
| `sat-dry.webp` | 2560 x 2560, 10 m per pixel | Sentinel-2, 15 February 2022 | the same | 11, 41 |
| `sat-map.webp` | 1280 x 1280 | water and road, computed from the two images | the same | 7, 8, 40 |
| `sat-wide.webp` | 1536 x 1536 | Sentinel-2, the region around it | the same | 5, 7, 8, 11, 40, 41 |
| `morning-*`, `flood-*`, `aerial-*`, `after-*`, `station-*` | 2560 wide, phones 1280 | our Blender scripts with Poly Haven scans | ours; scans CC0 | 3, 4, 5, 47, 38 |
| `room-light.webp`, `room-back.webp` | 1024 x 512, 2048 x 1024 | our Blender script | ours | every studio scene |
| Spacecraft | 475 parts | CT-REF-3U, the project's own reference design | MIT / CERN-OHL-P-2.0 | all hardware scenes |
| Earth | up to 4096 x 2048 and close-ups | NASA Earth Observatory | NASA, credit shown | all orbit scenes |

All new pictures together are 8.3 MB; a visitor loads only those of the scene being shown and the next one. The largest scene needs
less than 2.9 MB of pictures on a desktop and less than 1.5 MB on a phone; a test keeps it so.

## 6. Speed and flicker

Measured on an Apple M1 with 16 GB in Chrome 159, on the production build, 14 seconds of every scene played in real time. A sharp
("Retina") window is 1440 x 810 points, which is 2880 x 1620 pixels. The Mac was on battery and busy with its own file index during the
measurement, so these are cautious numbers. Sixteen scenes (14, 17, 19, 33 to 38, 40 to 45 and 47) had first been measured while other tests
ran on the same Mac; the table uses their second measurement, made alone.

| | Sharp screen, all 49 scenes | Ordinary screen, 8 of the heaviest |
| --- | --- | --- |
| Scenes at 58 to 60 pictures per second | 43 | 8 |
| Scenes at an even 30 | 6 (3, 5, 14, 17, 37, 47) | 0 |
| Lowest average | 30.0 | 59.9 |
| Longest single pause | 83 ms (scene 1) | 33 ms |
| Errors | 0 | 0 |

The picture is drawn somewhat smaller than the screen and then enlarged when a scene is heavy. The share of the full width and height is
0.61 to 0.95 on the sharp screen (lowest in scene 14). Words, charts and labels are always drawn at full sharpness.

Earlier measurements on the same day gave 27.5 to 30 pictures per second on the sharp screen. macOS Low Power Mode was on in several of
them and was off here, so the two cannot be compared. With Low Power Mode on, expect an even 30.

*Points for speed:* 10 for 58 or more pictures per second with at least three quarters of the full size; 9 for the same speed at a smaller
size; 8 for an even 30 or for 45 to 58; 7 from 28; 5 below.

**Flicker** was measured by playing a scene in steps of 1/60 s and counting the pixels that change and change back in the next picture.

| Scene | Before | After |
| --- | --- | --- |
| 7 | blink to black between shots | at most 2 % of the pixels, while the camera moves |
| 8 | 17 to 28 % of the pixels during the zoom | at most 6 %, for a moment in the fastest part of the zoom |


## 7. Checks

All on the final version, 14 December 2026, on the production build unless noted.

| Check | Result |
| --- | --- |
| Unit tests (`npx vitest run`) | 758 passed, 1 skipped |
| Type check (`npx tsc --noEmit`) | no errors |
| Production build | finishes without errors |
| Every scene, beginning, middle and end, desktop and phone size | 294 pictures, no errors in the browser's log; all looked at |
| Every control of the film: keys, buttons, panels, scene list, "Explore live", presenter window, swipe, drag, reduced motion | all pass |
| Narration: scenes 1 to 9 played as a film, every sound logged; two windows at once; fast changes of scene | one voice at a time, no scene spoken twice |
| Full screen in Chrome on a Mac: button, F key, Escape, two fast presses, refused, unanswered, phone without full screen; also in the Keynote and the Presentation | all pass; the picture fills the screen after each change |
| Share panel at 1440, 1024 and 390 points wide; also in the Keynote and the Presentation | links, copy and layout correct |
| Site navigation (`scripts/e2e-nav.mjs --quick`) | 330 of 330 |
| Search data (`scripts/seo-check.mjs`) | 54 of 54 |
| All internal pages, desktop and phone size | no errors, no broken pictures, no sideways scroll |

The Keynote and the Presentation were changed only for the Share panel, full screen and the Keynote's More menu on phones.


## 8. The player around the film

| Defect | Cause | Repair |
| --- | --- | --- |
| The narration was sometimes heard twice | two players could start for one scene | one player, one voice at a time (release 2162e82) |
| Full screen said "not allowed" although the Mac was still changing to it; on phones the button stayed in the wrong state | the page gave up after 0.9 seconds and kept its own idea of the state | the browser's own state is used; the wait is 2.6 seconds and a late yes still counts: `ui/page-fullscreen.ts`, shared with the Keynote and the Presentation |
| No way to share the film | missing | a Share panel: link to the beginning or to the scene on screen, copy, WhatsApp, LinkedIn, e-mail: `ui/ShareSheet.tsx` |
| Buttons and text of the first page too large | size | smaller buttons and type |
| On phones the founders' numbers in scene 49 stood behind the progress line | position | moved above the controls |


## 9. What remains

- **Scenes below 90:** 3, 4, 5, 12, 14, 17, 22, 23, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 36, 37, 41, 42, 43, 44, 45, 46, 47. The spacecraft is drawn live in the browser, so light does not bounce between its parts as in a
  film render, and its model is a reference design, not a scan of real hardware. Diagrams (27 to 29, 42 to 44) are meant to look drawn. The
  landscapes are rendered pictures: the camera can move only a little in them.
- A higher score would need filmed footage or an offline render of the hardware. Footage was not chosen by the owner.
- **Not tested:** a real iPhone, iPad or Android phone, the Safari app and Edge. Phone results are from Chrome at phone size.
- **Not reviewed by a person:** the pronunciation of the synthetic voice.
- CT-REF-3U is a reference design. It has not been built, qualified or flown. All telemetry is simulated, and the film says so.
- The flood in scenes 3, 4, 5 and 47 is made for the film. The satellite images of scenes 5, 7, 8, 11, 40 and 41 show
  a real flood in Assam, India. The two are different places, and each is labelled on the screen.
