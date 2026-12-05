# 16 · Performance report (R1)

Measured on 4 December 2026 on the only available machine. Nothing here is extrapolated to other hardware.

| | |
| --- | --- |
| Hardware | Apple M1 (8 cores, integrated GPU), macOS 26 (Darwin 25.6) |
| Browser | Chromium 151.0.7922.34 (Playwright, headless) with the GPU through ANGLE/Metal; WebGL renderer string "ANGLE Metal Renderer: Apple M1" |
| Build | Standalone app production build served by `vite preview` |
| Viewport | 1440 × 900 CSS px; device scale factor 1 unless stated |
| Quality | `quality="high"` (192-segment Earth, clouds, 4,500 stars); adaptive resolution: starts at min(devicePixelRatio, 1.5), steps down by 0.25 when the frame rate falls below the display's refresh bounds |
| Method | `scripts/measure-performance.mjs`: 5 s warm-up (plus 2.5 s after any UI setup), then 6 s of `requestAnimationFrame` timing; WebGL draw calls and triangles counted by wrapping the draw functions |
| Conditions | Load average 2–3 at the start; another session's headless Chromium was running at the same time |

## 1. Rendering

| Scene | DPR | Effective DPR | FPS | Mean frame (ms) | p95 frame (ms) | Draw calls / frame | Triangles / frame | JS heap (MB) | Canvases |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Lab view, assembled (`/platform`) | 1 | 1.00 | 60.1 | 16.63 | 18.70 | 270 | 139,900 | 36 | 1 |
| Lab view, orbit stage | 1 | 1.00 | 60.1 | 16.65 | 18.70 | 258 | 97,270 | 43 | 1 |
| Lab view, face normals + thermal view | 1 | 1.00 | 60.2 | 16.62 | 18.60 | 146 | 90,550 | 30 | 1 |
| Keynote slide 1, orbit opening (new) | 1 | 1.00 | 60.1 | 16.65 | 18.60 | 257 | 97,142 | 51 | 1 |
| Keynote slide 1, close-up (true-scale Earth) | 1 | 1.00 | 60.1 | 16.64 | 18.10 | 266 | 139,880 | 33 | 1 |
| Keynote slide 1, close-up, DPR 2 | 2 | 1.25 | 60.2 | 16.62 | 18.50 | 266 | 139,880 | 65 | 1 |
| Keynote slide 2, simulator state, animated (new) | 1 | 1.00 | 60.1 | 16.65 | 18.20 | 270 | 139,900 | 38 | 1 |
| Keynote slide 2, emulator state, x-ray (new) | 1 | 1.00 | 60.1 | 16.65 | 16.80 | 210 | 139,344 | 48 | 1 |
| Keynote slide 4, exploded + power flow | 1 | 1.00 | 60.1 | 16.65 | 16.80 | 205 | 139,324 | 38 | 1 |
| Keynote slide 5, assembly | 1 | 1.00 | 60.1 | 16.65 | 18.30 | 144 | 123,296 | 43 | 1 |
| Lesson (3D stage + flagship orbit view + charts) | 1 | 1.00 | 60.1 | 16.63 | 18.70 | 544 | 237,250 | 48 | 2 |
| Experiment page (orbit view + charts) | 1 | 1.00 | 60.1 | 16.65 | 18.60 | 258 | 97,282 | 18 | 1 |

Every measured scene ran at the display's 60 Hz on this machine. At DPR 2 the adaptive controller settled at an effective pixel ratio of 1.25 in this run; an earlier R1 run without a concurrent browser held 1.5 at 60 fps (`evidence/performance-dpr2-run1.json`, `-run2.json`). These are headless Chromium measurements; they do not establish 60 fps in other browsers, on other GPUs or on phones. Evidence: `evidence/performance-r1-final.json`.

## 2. Simulation runtime

Node v22.22.2 (`CUBETWIN_TIMING=1 npx vitest run scripts/time-simulation.test.ts`, median of repeated runs, base step 10 s). Evidence: `evidence/simulation-timing-r1-final.json`.

| Case | Samples | Median | Min–max |
| --- | --- | --- | --- |
| Nominal, 24 h | 8,716 | 47 ms | 46–66 ms |
| Increased demand (nadir), 24 h | 8,706 | 50 ms | 48–68 ms |
| Increased demand (nadir), 50 orbits | 28,593 | 166 ms | 164–191 ms |
| Nominal, 14 days | 122,042 | 714 ms | 685–782 ms |

CPython 3.12.12 (earlier R1 measurement, same engine version, `evidence/simulation-timing-python.json`): nominal 24 h 0.43 s; 50 orbits 1.53 s.

In the browser (a pool of min(4, cores − 1) Web Workers: four on this 8-core machine), the e2e run measured **3.5 s** from clicking "14 days" plus "Compare four scenarios" to the experiment reporting idle (one 14-day main run plus four 14-day comparison runs, production build). Before the worker pool, the same comparison took 14.6 s on one worker (development server).

## 3. Memory

- A 14-day result holds 122,042 samples (about 111 MB as JSON; structured clone from the worker about 1.2 s in Node). The result cache is therefore bounded by stored samples (400,000), not by the number of runs; comparison runs longer than about 3,000 samples keep every n-th engine sample for their charts, while their metrics come from the full run.
- JS heap after a 14-day run plus a four-scenario and a four-attitude comparison: 259 MB (Chromium, development server, measured in the app's browser pane).
