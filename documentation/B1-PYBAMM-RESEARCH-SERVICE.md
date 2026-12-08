# B1 · PyBaMM research service

Workstream B, gate B1 · 8 December 2026 · Decision D28 (BD-01): a **local** research service; the hosted site and its deployment are unchanged and keep working without it. Code: [python/battery_service/](../python/battery_service/). Interface: [spec/models/battery-subsystem.md](../spec/models/battery-subsystem.md).

## 1. Environment (verified 2026-12-08)

| Item | Value |
| --- | --- |
| Python | 3.12.12 |
| PyBaMM | 26.11.0.1 |
| Solvers | pybammsolvers 0.13.0 (IDAKLU), CasADi 3.8.1 |
| NumPy / SciPy | 2.5.5 / 1.18.1 |
| Operating system | macOS 26 on arm64 (tested); PyBaMM publishes wheels for Linux and Windows too (not tested here) |
| Pinned set | [python/battery_service/requirements.txt](../python/battery_service/requirements.txt) (the complete environment, 25 packages) |
| Telemetry | PyBaMM bundles a usage-telemetry client; the service sets `PYBAMM_DISABLE_TELEMETRY=true` before importing it |

The service itself uses only the Python standard library (`http.server`, `json`, `concurrent.futures`); no web framework is installed.

## 2. Install, start, stop

```bash
# once (network needed): the solver environment
python3.12 -m venv python/.venv-solvers
python/.venv-solvers/bin/pip install -r python/battery_service/requirements.txt

# start (local only, http://127.0.0.1:8765/v1/); Ctrl+C or SIGTERM stops it
npm run research:battery
#   = cd python && PYBAMM_DISABLE_TELEMETRY=true .venv-solvers/bin/python -m battery_service [--port 8765] [--allow-origin URL]

# tests (10, standard-library unittest, in the solver environment)
npm run test:battery-service
```

## 3. Workflow with the Battery Digital Twin

1. Open the twin from a **locally served** CubeTwin: the Mac app (`http://127.0.0.1:47180`), `npm run dev` (`http://localhost:5173`), `vite preview` (4173) or `node scripts/serve-dist.mjs` (4180).
2. Start the service.
3. In **Operate → Reference electrochemical cell · PyBaMM**, press *Connect to the local research service*, choose a model and a discharge rate, *Run reference cell*.

The page contacts the service only when asked (no request and no console error on an ordinary page load). Without the service, the panel says "Research service not connected" and shows no result.

## 4. Browser security evaluation

| Situation | What browsers do | Decision |
| --- | --- | --- |
| Hosted site (https) → `http://127.0.0.1:8765` | Mixed-content and local-network-access rules: blocked or behind a permission prompt, and it would reach into the visitor's machine | **Never attempted.** `researchServiceUrl()` returns no URL for https pages or non-loopback hosts (tested) |
| Locally served page (http on 127.0.0.1/localhost) → service | Same machine, loopback to loopback; a cross-origin request needing CORS | Allowed only for an explicit allowlist of local origins (5173, 4173, 4180, 47180 on localhost and 127.0.0.1; more with `--allow-origin`); no wildcard; other origins get 403 |
| Any web page the user visits → the service via DNS rebinding | A hostile page could resolve its own name to 127.0.0.1 | Requests whose Host header is not a loopback name get 421 (tested) |
| Network exposure | — | Binds 127.0.0.1 only; refuses to start on any other address (tested) |

No browser security setting is weakened; no proxy or tunnel is used.

## 5. Execution and limits

- Models: `ecm` (with `ECM_Example`), `spm`, `spme`, `dfn` (with `Chen2020`). Other combinations are refused with 422. Thermal options, degradation and pack simulation are listed as disabled in `/v1/capabilities` with the reason.
- Protocol steps: discharge or charge at a C-rate until a voltage (within the set's cut-offs) or for a duration; hold at a voltage until a C-rate; rest. At most 20 steps and 3 simulated days.
- Solver: IDAKLU, rtol 1e-6, atol 1e-8, output every 10 s; at most 2000 points returned (downsampled; the record states solver and returned point counts).
- One experiment at a time (429 when busy); 120 s timeout (504); solver errors return 500 with PyBaMM's message, never a substitute.
- Every result carries its run record (model and options, parameter set with its relation to the hardware, solver and tolerances, experiment, initial and boundary conditions, status, per-step terminations, runtime, versions, limitations) and the label **SIMULATED · pybamm-reference-cell**.

Measured here: SPM, SPMe and DFN 1 C discharges of `Chen2020` solve in about 0.05–0.21 s; the full test suite runs in about 2.5 s.

## 6. Known limitations

- A published reference cell is not the CT-REF-3U cell; results describe that cell. No parameter set is rescaled or guessed (D28, BD-08).
- Isothermal; no spacecraft thermal boundary yet.
- Single cell; pack behaviour uses the CubeTwin circuit and BMS model.
- Results are kept in memory for the session only (last 20).
