# Third-party notices — CubeTwin — Battery Digital Twin

The CubeTwin licence (`LICENSE`) covers only first-party material. Everything listed here keeps its own licence,
copyright notices and obligations. **No third-party code, font, image or 3D model is included in the ZIP**: `npm ci`
downloads the npm packages from the npm registry, and the optional Python service's packages are installed by
`pip`. A production build (`npm run build`) bundles parts of the runtime packages into `dist/`; if you pass a build
on, their licences and notices go with it.

## npm packages (from `package-lock.json`)

Every package the lockfile installs, with the licence its `package.json` declares. "development" packages are build
and test tools; they are not part of a production build. The table is generated from the lockfile by
`scripts/build-battery-release.mjs`, which refuses to build the package when the two differ.

Notable terms: **Apache-2.0** packages (`@dimforge/rapier3d-compat`, `@mediapipe/tasks-vision`, `draco3d`, `hls.js`,
`promise-worker-transferable`) are optional features of drei that this app does not use; if a build includes them,
keep their licence and NOTICE files. **MPL-2.0** (`lightningcss` and its platform binaries) is a development tool,
not bundled. `webgl-constants` declares no licence in its `package.json`; its `LICENSE` file is MIT (Tim van
Scherpenzeel, 2019).

<!-- npm-packages:begin -->
| Package | Version | Licence | Used for |
| --- | --- | --- | --- |
| @babel/runtime | 7.29.19 | MIT | runtime |
| @dimforge/rapier3d-compat | 0.12.0 | Apache-2.0 | runtime |
| @jridgewell/sourcemap-codec | 1.6.0 | MIT | development |
| @mediapipe/tasks-vision | 0.10.17 | Apache-2.0 | runtime |
| @monogrid/gainmap-js | 3.7.5 | MIT | runtime |
| @oxc-project/types | 0.160.0 | MIT | development |
| @react-three/drei | 10.7.9 | MIT | runtime |
| @react-three/fiber | 9.8.2 | MIT | runtime |
| @rolldown/binding-android-arm-eabi | 1.3.4 | MIT | development, optional |
| @rolldown/binding-android-arm64 | 1.3.4 | MIT | development, optional |
| @rolldown/binding-darwin-arm64 | 1.3.4 | MIT | development, optional |
| @rolldown/binding-darwin-x64 | 1.3.4 | MIT | development, optional |
| @rolldown/binding-freebsd-x64 | 1.3.4 | MIT | development, optional |
| @rolldown/binding-linux-arm-gnueabihf | 1.3.4 | MIT | development, optional |
| @rolldown/binding-linux-arm64-gnu | 1.3.4 | MIT | development, optional |
| @rolldown/binding-linux-arm64-musl | 1.3.4 | MIT | development, optional |
| @rolldown/binding-linux-ppc64-gnu | 1.3.4 | MIT | development, optional |
| @rolldown/binding-linux-s390x-gnu | 1.3.4 | MIT | development, optional |
| @rolldown/binding-linux-x64-gnu | 1.3.4 | MIT | development, optional |
| @rolldown/binding-linux-x64-musl | 1.3.4 | MIT | development, optional |
| @rolldown/binding-openharmony-arm64 | 1.3.4 | MIT | development, optional |
| @rolldown/binding-wasm32-wasi | 1.3.4 | MIT | development, optional |
| @rolldown/binding-win32-arm64-msvc | 1.3.4 | MIT | development, optional |
| @rolldown/binding-win32-x64-msvc | 1.3.4 | MIT | development, optional |
| @rolldown/pluginutils | 1.1.2 | MIT | development |
| @standard-schema/spec | 1.1.0 | MIT | development |
| @tweenjs/tween.js | 23.1.3 | MIT | runtime |
| @types/chai | 5.2.3 | MIT | development |
| @types/deep-eql | 4.0.2 | MIT | development |
| @types/draco3d | 1.4.10 | MIT | runtime |
| @types/estree | 1.0.11 | MIT | development |
| @types/node | 22.20.7 | MIT | development |
| @types/offscreencanvas | 2019.7.3 | MIT | runtime |
| @types/react | 19.3.3 | MIT | runtime |
| @types/react-dom | 19.3.0 | MIT | development |
| @types/react-reconciler | 0.28.9 | MIT | runtime |
| @types/stats.js | 0.17.4 | MIT | runtime |
| @types/three | 0.186.0 | MIT | runtime |
| @types/webxr | 0.5.24 | MIT | runtime |
| @use-gesture/core | 10.3.1 | MIT | runtime |
| @use-gesture/react | 10.3.1 | MIT | runtime |
| @vitejs/plugin-react | 6.3.1 | MIT | development |
| @vitest/expect | 4.1.10 | MIT | development |
| @vitest/mocker | 4.1.10 | MIT | development |
| @vitest/pretty-format | 4.1.10 | MIT | development |
| @vitest/runner | 4.1.10 | MIT | development |
| @vitest/snapshot | 4.1.10 | MIT | development |
| @vitest/spy | 4.1.10 | MIT | development |
| @vitest/utils | 4.1.10 | MIT | development |
| ajv | 8.20.0 | MIT | development |
| assertion-error | 2.0.1 | MIT | development |
| base64-js | 1.5.1 | MIT | runtime |
| bidi-js | 1.1.0 | MIT | runtime |
| buffer | 6.0.3 | MIT | runtime |
| camera-controls | 3.1.2 | MIT | runtime |
| chai | 6.3.0 | MIT | development |
| commander | 8.3.0 | MIT | runtime |
| convert-source-map | 2.0.0 | MIT | development |
| cross-env | 7.0.3 | MIT | runtime |
| cross-spawn | 7.1.2 | MIT | runtime |
| csstype | 3.2.4 | MIT | runtime |
| detect-gpu | 5.0.70 | MIT | runtime |
| detect-libc | 2.1.2 | Apache-2.0 | development |
| draco3d | 1.5.9 | Apache-2.0 | runtime |
| es-module-lexer | 2.3.2 | MIT | development |
| estree-walker | 3.0.3 | MIT | development |
| expect-type | 1.4.0 | Apache-2.0 | development |
| fast-deep-equal | 3.1.3 | MIT | development |
| fast-uri | 3.1.9 | BSD-3-Clause | development |
| fdir | 6.5.0 | MIT | development |
| fflate | 0.6.11 | MIT | runtime |
| fflate | 0.8.4 | MIT | runtime |
| fsevents | 2.3.3 | MIT | development, optional |
| glsl-noise | 0.0.0 | MIT | runtime |
| hls.js | 1.7.5 | Apache-2.0 | runtime |
| ieee754 | 1.2.1 | BSD-3-Clause | runtime |
| immediate | 3.0.6 | MIT | runtime |
| is-promise | 2.2.2 | MIT | runtime |
| isexe | 2.0.0 | ISC | runtime |
| its-fine | 2.1.1 | MIT | runtime |
| json-schema-traverse | 1.0.0 | MIT | development |
| katex | 0.16.47 | MIT | runtime |
| lie | 3.3.0 | MIT | runtime |
| lightningcss | 1.33.0 | MPL-2.0 | development |
| lightningcss-android-arm64 | 1.33.0 | MPL-2.0 | development, optional |
| lightningcss-darwin-arm64 | 1.33.0 | MPL-2.0 | development, optional |
| lightningcss-darwin-x64 | 1.33.0 | MPL-2.0 | development, optional |
| lightningcss-freebsd-x64 | 1.33.0 | MPL-2.0 | development, optional |
| lightningcss-linux-arm-gnueabihf | 1.33.0 | MPL-2.0 | development, optional |
| lightningcss-linux-arm64-gnu | 1.33.0 | MPL-2.0 | development, optional |
| lightningcss-linux-arm64-musl | 1.33.0 | MPL-2.0 | development, optional |
| lightningcss-linux-x64-gnu | 1.33.0 | MPL-2.0 | development, optional |
| lightningcss-linux-x64-musl | 1.33.0 | MPL-2.0 | development, optional |
| lightningcss-win32-arm64-msvc | 1.33.0 | MPL-2.0 | development, optional |
| lightningcss-win32-x64-msvc | 1.33.0 | MPL-2.0 | development, optional |
| maath | 0.10.8 | MIT | runtime |
| magic-string | 0.30.21 | MIT | development |
| meshline | 3.3.1 | MIT | runtime |
| meshoptimizer | 1.1.1 | MIT | runtime |
| nanoid | 3.3.20 | MIT | development |
| napi-windows-process-start-time | 0.1.0 | MIT | development, optional |
| obug | 2.2.1 | MIT | development |
| path-key | 3.1.1 | MIT | runtime |
| pathe | 2.0.3 | MIT | development |
| picocolors | 1.1.1 | ISC | development |
| picomatch | 4.0.7 | MIT | development |
| postcss | 8.5.35 | MIT | development |
| potpack | 1.0.2 | ISC | runtime |
| promise-worker-transferable | 1.0.4 | Apache-2.0 | runtime |
| react | 19.2.4 | MIT | runtime |
| react-dom | 19.2.4 | MIT | runtime |
| react-use-measure | 2.1.7 | MIT | runtime |
| require-from-string | 2.0.2 | MIT | runtime |
| rolldown | 1.3.4 | MIT | development |
| scheduler | 0.27.0 | MIT | runtime |
| scheduler | 0.28.0 | MIT | runtime |
| shebang-command | 2.0.0 | MIT | runtime |
| shebang-regex | 3.0.0 | MIT | runtime |
| siginfo | 2.0.0 | ISC | development |
| source-map-js | 1.3.0 | BSD-3-Clause | development |
| stackback | 0.0.2 | MIT | development |
| stats-gl | 2.4.2 | MIT | runtime |
| stats.js | 0.17.0 | MIT | runtime |
| std-env | 4.3.0 | MIT | development |
| suspend-react | 0.1.3 | MIT | runtime |
| three | 0.170.0 | MIT | runtime |
| three | 0.186.1 | MIT | runtime |
| three-mesh-bvh | 0.8.3 | MIT | runtime |
| three-stdlib | 2.36.1 | MIT | runtime |
| tinybench | 2.9.0 | MIT | development |
| tinyexec | 1.5.1 | MIT | development |
| tinyglobby | 0.2.17 | MIT | development |
| tinyrainbow | 3.2.1 | MIT | development |
| troika-three-text | 0.52.5 | MIT | runtime |
| troika-three-utils | 0.52.5 | MIT | runtime |
| troika-worker-utils | 0.52.0 | MIT | runtime |
| tunnel-rat | 0.1.2 | MIT | runtime |
| typescript | 5.9.3 | Apache-2.0 | development |
| undici-types | 6.21.0 | MIT | development |
| use-sync-external-store | 1.7.0 | MIT | runtime |
| utility-types | 3.11.0 | MIT | runtime |
| vite | 8.4.1 | MIT | development |
| vitest | 4.1.10 | MIT | development |
| webgl-constants | 1.1.1 | MIT (LICENSE file; none declared in package.json) | runtime |
| webgl-sdf-generator | 1.1.1 | MIT | runtime |
| which | 2.0.2 | ISC | runtime |
| why-is-node-running | 2.3.0 | MIT | development |
| zustand | 4.5.7 | MIT | runtime |
| zustand | 5.1.0 | MIT | runtime |
<!-- npm-packages:end -->

## Python packages (optional PyBaMM service, `python/battery_service/requirements.txt`)

Installed only if you set up the optional service; not in the ZIP. Licences as declared in each installed package's
metadata (checked 13 December 2026, Python 3.12).

| Package | Version | Licence |
| --- | --- | --- |
| pybamm | 26.11.0.1 | BSD-3-Clause |
| pybammsolvers | 0.13.0 | BSD-3-Clause |
| casadi | 3.8.1 | LGPL-3.0-or-later |
| numpy | 2.5.5 | BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0 |
| scipy | 1.18.1 | BSD-3-Clause |
| sympy | 1.14.0 | BSD-3-Clause |
| mpmath | 1.3.0 | BSD-3-Clause |
| anytree | 2.13.0 | Apache-2.0 |
| black | 26.10.1 | MIT |
| certifi | 2026.11.20 | MPL-2.0 |
| charset-normalizer | 3.5.3 | MIT |
| click | 8.5.1 | BSD-3-Clause |
| distro | 1.9.0 | Apache-2.0 |
| idna | 3.21 | BSD-3-Clause |
| mypy_extensions | 1.2.0 | MIT |
| packaging | 26.4 | Apache-2.0 OR BSD-2-Clause |
| pathspec | 1.1.1 | MPL-2.0 |
| platformdirs | 4.14.9 | MIT |
| pooch | 1.9.0 | BSD-3-Clause |
| posthog | 8.13.0 | MIT (PyBaMM's usage telemetry; the service starts with `PYBAMM_DISABLE_TELEMETRY=true`) |
| pytokens | 0.4.1 | MIT |
| PyYAML | 6.0.4 | MIT |
| requests | 2.34.2 | Apache-2.0 |
| typing_extensions | 4.16.0 | PSF-2.0 |
| urllib3 | 2.8.0 | MIT |

CasADi is LGPL-3.0-or-later: it is installed by you from PyPI and used unmodified through its public interface; the
package does not include or modify it.

## Data and references

| File | Provenance | Terms |
| --- | --- | --- |
| `spec/parameters/ocv-lgm50-chen2020.json` | Full-cell open-circuit voltage at 201 states of charge, computed by the repository's `scripts/generate_battery_fixtures.py` from PyBaMM's `Chen2020` parameter set (electrode potential functions `nmc_LGM50_ocp_Chen2020` and `graphite_LGM50_ocp_Chen2020`); the PyBaMM version, stoichiometry window and method are stored in the file. A representative Li-ion curve, not data of the reference design's cell | Derived numerical output of PyBaMM (BSD-3-Clause, © 2018 the PyBaMM team). The underlying fits are from C.-H. Chen et al., "Development of Experimental Techniques for Parameterization of Multi-scale Lithium-ion Battery Models", J. Electrochem. Soc. 167, 080534 (2020); the article (CC BY-NC-ND 4.0) is cited only, none of its text or figures is reproduced |
| Other parameters (cell resistances, BMS thresholds, orbit and eclipse inputs) | The repository's own reference values; external values are cited, not copied (`documentation/B1-PARAMETER-PROVENANCE-AND-DISCREPANCIES.md`) | First-party |

## Fonts, images and 3D models

The interface uses system fonts and KaTeX's own fonts (MIT, installed with KaTeX). The 3D geometry and textures are
generated by code from the hardware registry; no image, model or logo files from third parties are included.

## First-party material under other licences

The CT-REF-3U reference hardware design data in `packages/core/src/hardware/registry.ts` is declared CERN-OHL-P-2.0
(see `LICENSE-NOTICE.md`).
